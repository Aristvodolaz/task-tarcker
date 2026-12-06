import { BadRequestException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import type { PrismaService } from '../prisma/prisma.service';
import { isValidDay, isOverdue, zonedToday } from './due-date';
import type { PageQuery, SearchIssuesQuery } from './issues.dto';

// Whitelist only. Sort names never become SQL identifiers from the request.
const SORTS = ['number', 'title', 'priority', 'dueDate', 'status', 'createdAt'] as const;
type SortKey = (typeof SORTS)[number];

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const COUNT_CAP = 1000;

type SearchRow = {
  id: string;
  number: number;
  title: string;
  description: string;
  status: 'TODO' | 'IN_PROGRESS' | 'DONE';
  priority: 'LOW' | 'MEDIUM' | 'HIGH' | 'URGENT';
  assigneeId: string | null;
  dueDate: string | null;
  creatorId: string;
  version: number;
  projectId: string;
  projectKey: string;
  createdAt: Date;
  updatedAt: Date;
};

// Project key is 2-10 uppercase chars; the number fits a 32-bit integer and has no leading zeros.
export function parseIssueKey(raw: string): { projectKey: string; number: number } | null {
  const match = raw.trim().toUpperCase().match(/^([A-Z][A-Z0-9]{1,9})-([1-9]\d*)$/);
  if (!match?.[1] || !match[2]) return null;
  const number = Number(match[2]);
  if (!Number.isSafeInteger(number) || number > 2_147_483_647) return null;
  return { projectKey: match[1], number };
}

function sortColumn(sort: SortKey): Prisma.Sql {
  switch (sort) {
    case 'number':
      return Prisma.sql`i."number"`;
    case 'title':
      return Prisma.sql`i."title"`;
    case 'dueDate':
      return Prisma.sql`i."dueDate"`;
    case 'createdAt':
      return Prisma.sql`date_trunc('milliseconds', i."createdAt")`;
    case 'priority':
      return Prisma.sql`CASE i."priority" WHEN 'LOW' THEN 1 WHEN 'MEDIUM' THEN 2 WHEN 'HIGH' THEN 3 ELSE 4 END`;
    case 'status':
      return Prisma.sql`CASE i."status" WHEN 'TODO' THEN 1 WHEN 'IN_PROGRESS' THEN 2 ELSE 3 END`;
  }
}

function sortValue(row: SearchRow, sort: SortKey): string | null {
  switch (sort) {
    case 'number':
      return String(row.number);
    case 'title':
      return row.title;
    case 'dueDate':
      return row.dueDate;
    case 'createdAt':
      return row.createdAt.toISOString();
    case 'priority':
      return String({ LOW: 1, MEDIUM: 2, HIGH: 3, URGENT: 4 }[row.priority]);
    case 'status':
      return String({ TODO: 1, IN_PROGRESS: 2, DONE: 3 }[row.status]);
  }
}

function bound(sort: SortKey, value: string): Prisma.Sql {
  if (sort === 'number' || sort === 'priority' || sort === 'status') return Prisma.sql`${Number(value)}`;
  if (sort === 'dueDate') return Prisma.sql`${value}::date`;
  if (sort === 'createdAt') return Prisma.sql`${value}::timestamptz`;
  return Prisma.sql`${value}`;
}

// Opaque cursor. v is the sort key (null means the row's sort column is null); id breaks ties.
function encodeCursor(row: SearchRow, sort: SortKey): string {
  return Buffer.from(JSON.stringify({ v: sortValue(row, sort), id: row.id })).toString('base64url');
}

function decodeCursor(raw: string, sort: SortKey): { v: string | null; id: string } {
  try {
    const parsed = JSON.parse(Buffer.from(raw, 'base64url').toString('utf8')) as { v?: unknown; id?: unknown };
    if (typeof parsed.id !== 'string' || !UUID.test(parsed.id)) throw new Error('id');
    if (parsed.v === null) return { v: null, id: parsed.id };
    if (typeof parsed.v !== 'string') throw new Error('v');
    if ((sort === 'number' || sort === 'priority' || sort === 'status') && !/^\d+$/.test(parsed.v)) throw new Error('v');
    if (sort === 'dueDate' && !isValidDay(parsed.v)) throw new Error('v');
    if (sort === 'createdAt' && Number.isNaN(Date.parse(parsed.v))) throw new Error('v');
    return { v: parsed.v, id: parsed.id };
  } catch {
    throw new BadRequestException('Invalid cursor');
  }
}

// Keyset on (sort value, id ASC). Nulls stay last in both directions. A returned id is not repeated.
function afterCursor(col: Prisma.Sql, dir: 'asc' | 'desc', cursor: { v: string | null; id: string }, sort: SortKey): Prisma.Sql {
  const id = Prisma.sql`${cursor.id}::uuid`;
  if (cursor.v === null) return Prisma.sql`(${col} IS NULL AND i."id" > ${id})`;
  const value = bound(sort, cursor.v);
  const cmp = dir === 'asc' ? Prisma.sql`${col} > ${value}` : Prisma.sql`${col} < ${value}`;
  return Prisma.sql`(
    (${col} IS NOT NULL AND (${cmp}))
    OR (${col} IS NOT NULL AND ${col} = ${value} AND i."id" > ${id})
    OR ${col} IS NULL
  )`;
}

// Case-fold with an ICU collation so a short query matches Cyrillic regardless of the database locale.
function literalMatch(q: string): Prisma.Sql {
  return Prisma.sql`(
    strpos(lower(i."title" COLLATE "ru-RU-x-icu"), lower(${q} COLLATE "ru-RU-x-icu")) > 0
    OR strpos(lower(i."description" COLLATE "ru-RU-x-icu"), lower(${q} COLLATE "ru-RU-x-icu")) > 0
  )`;
}

// Exact KEY-N, or a literal match for short/empty queries, or Russian full text for the rest.
function searchClause(q: string): Prisma.Sql {
  const parsed = parseIssueKey(q);
  const key = parsed
    ? Prisma.sql`(p."key" = ${parsed.projectKey} AND i."number" = ${parsed.number})`
    : Prisma.sql`FALSE`;
  const literal = literalMatch(q);
  return Prisma.sql`(
    ${key}
    OR (char_length(${q}) < 3 AND ${literal})
    OR (
      char_length(${q}) >= 3
      AND to_tsvector('russian', i."title" || ' ' || i."description") @@ plainto_tsquery('russian', ${q})
    )
    OR (char_length(${q}) >= 3 AND plainto_tsquery('russian', ${q})::text = '' AND ${literal})
  )`;
}

function present(row: SearchRow, today: Date) {
  const due = row.dueDate ? new Date(`${row.dueDate}T00:00:00.000Z`) : null;
  return { ...row, dueDate: row.dueDate, isOverdue: isOverdue(due, row.status, today) };
}

// Reads one page and a capped count. Inserts that sort after the cursor show up later; already returned ids do not.
export async function searchIssues(prisma: PrismaService, tenantId: string, query: SearchIssuesQuery) {
  const sort = query.sort;
  const today = zonedToday(new Date());
  const todayText = today.toISOString().slice(0, 10);
  const filters: Prisma.Sql[] = [Prisma.sql`i."tenantId" = ${tenantId}::uuid`];
  if (query.projectId) filters.push(Prisma.sql`i."projectId" = ${query.projectId}::uuid`);
  if (query.assigneeId === 'none') filters.push(Prisma.sql`i."assigneeId" IS NULL`);
  else if (query.assigneeId) filters.push(Prisma.sql`i."assigneeId" = ${query.assigneeId}::uuid`);
  if (query.creatorId) filters.push(Prisma.sql`i."creatorId" = ${query.creatorId}::uuid`);
  if (query.status) filters.push(Prisma.sql`i."status" = ${query.status}::"IssueStatus"`);
  if (query.priority) filters.push(Prisma.sql`i."priority" = ${query.priority}::"IssuePriority"`);
  if (query.dueFrom) filters.push(Prisma.sql`i."dueDate" >= ${query.dueFrom}::date`);
  if (query.dueTo) filters.push(Prisma.sql`i."dueDate" <= ${query.dueTo}::date`);
  if (query.overdue === 'true') {
    filters.push(Prisma.sql`i."dueDate" < ${todayText}::date AND i."status" <> 'DONE'`);
  }
  if (query.q) filters.push(searchClause(query.q));

  const where = Prisma.join(filters, ' AND ');
  const from = Prisma.sql`
    FROM "Issue" i
    JOIN "Project" p ON p."id" = i."projectId" AND p."tenantId" = i."tenantId"
    WHERE ${where}
  `;
  const counted = await prisma.$queryRaw<Array<{ count: number }>>(Prisma.sql`
    SELECT count(*)::int AS "count" FROM (SELECT 1 ${from} LIMIT ${COUNT_CAP + 1}) capped
  `);
  const rawCount = Number(counted[0]?.count ?? 0);

  const listed = [...filters];
  if (query.cursor) listed.push(afterCursor(sortColumn(sort), query.dir, decodeCursor(query.cursor, sort), sort));
  const direction = query.dir === 'desc' ? Prisma.sql`DESC` : Prisma.sql`ASC`;
  const rows = await prisma.$queryRaw<SearchRow[]>(Prisma.sql`
    SELECT
      i."id", i."number", i."title", i."description",
      i."status"::text AS "status", i."priority"::text AS "priority",
      i."assigneeId", to_char(i."dueDate", 'YYYY-MM-DD') AS "dueDate",
      i."creatorId", i."version", i."projectId", p."key" AS "projectKey",
      date_trunc('milliseconds', i."createdAt") AS "createdAt",
      date_trunc('milliseconds', i."updatedAt") AS "updatedAt"
    FROM "Issue" i
    JOIN "Project" p ON p."id" = i."projectId" AND p."tenantId" = i."tenantId"
    WHERE ${Prisma.join(listed, ' AND ')}
    ORDER BY ${sortColumn(sort)} ${direction} NULLS LAST, i."id" ASC
    LIMIT ${query.limit + 1}
  `);
  const hasMore = rows.length > query.limit;
  const page = hasMore ? rows.slice(0, query.limit) : rows;
  const last = page[page.length - 1];
  return {
    items: page.map((row) => present(row, today)),
    nextCursor: hasMore && last ? encodeCursor(last, sort) : null,
    matchCount: Math.min(rawCount, COUNT_CAP),
    countCapped: rawCount > COUNT_CAP,
  };
}

function encodeTimeCursor(id: string, createdAt: Date): string {
  return Buffer.from(JSON.stringify({ t: createdAt.toISOString(), id })).toString('base64url');
}

function decodeTimeCursor(raw: string): string {
  try {
    const parsed = JSON.parse(Buffer.from(raw, 'base64url').toString('utf8')) as { id?: unknown };
    if (typeof parsed.id === 'string' && UUID.test(parsed.id)) return parsed.id;
  } catch {
    // Fall through to the same 400 as a malformed payload.
  }
  throw new BadRequestException('Invalid cursor');
}

type TimeRow = { id: string; createdAt: Date };

// Pages comments or activity by the stored (createdAt, id). The cursor id is checked in this issue.
async function pageByTime<T extends TimeRow>(
  prisma: PrismaService,
  table: 'Comment' | 'Activity',
  select: Prisma.Sql,
  tenantId: string,
  issueId: string,
  page: PageQuery,
): Promise<{ rows: T[]; nextCursor: string | null }> {
  const cursorId = page.cursor ? decodeTimeCursor(page.cursor) : null;
  if (cursorId) {
    const found = await prisma.$queryRaw<Array<{ ok: boolean }>>(Prisma.sql`
      SELECT EXISTS(
        SELECT 1 FROM ${Prisma.raw(`"${table}"`)}
        WHERE "id" = ${cursorId}::uuid AND "tenantId" = ${tenantId}::uuid AND "issueId" = ${issueId}::uuid
      ) AS ok
    `);
    if (!found[0]?.ok) throw new BadRequestException('Invalid cursor');
  }
  const after = cursorId
    ? Prisma.sql`AND (row."createdAt", row."id") > (
        SELECT anchor."createdAt", anchor."id" FROM ${Prisma.raw(`"${table}"`)} anchor
        WHERE anchor."id" = ${cursorId}::uuid AND anchor."tenantId" = ${tenantId}::uuid AND anchor."issueId" = ${issueId}::uuid
      )`
    : Prisma.empty;
  const actorColumn = table === 'Comment' ? Prisma.sql`row."authorId"` : Prisma.sql`row."actorId"`;
  const rows = await prisma.$queryRaw<T[]>(Prisma.sql`
    SELECT ${select}
    FROM ${Prisma.raw(`"${table}"`)} row
    JOIN "User" u ON u."id" = ${actorColumn}
    WHERE row."tenantId" = ${tenantId}::uuid AND row."issueId" = ${issueId}::uuid
    ${after}
    ORDER BY row."createdAt" ASC, row."id" ASC
    LIMIT ${page.limit + 1}
  `);
  const hasMore = rows.length > page.limit;
  const items = hasMore ? rows.slice(0, page.limit) : rows;
  const last = items[items.length - 1];
  return { rows: items, nextCursor: hasMore && last ? encodeTimeCursor(last.id, last.createdAt) : null };
}

// Returns the page of comments for one issue. Caller has already checked the issue belongs to the tenant.
export async function pageComments(prisma: PrismaService, tenantId: string, issueId: string, page: PageQuery) {
  const { rows, nextCursor } = await pageByTime<{
    id: string;
    body: string;
    createdAt: Date;
    authorId: string;
    authorName: string;
  }>(
    prisma,
    'Comment',
    Prisma.sql`row."id", row."body", row."createdAt", u."id" AS "authorId", u."name" AS "authorName"`,
    tenantId,
    issueId,
    page,
  );
  return {
    items: rows.map((row) => ({
      id: row.id,
      body: row.body,
      createdAt: row.createdAt,
      author: { id: row.authorId, name: row.authorName },
    })),
    nextCursor,
  };
}

// Returns the page of activity for one issue, oldest first, with the actor's name.
export async function pageActivity(prisma: PrismaService, tenantId: string, issueId: string, page: PageQuery) {
  const { rows, nextCursor } = await pageByTime<{
    id: string;
    kind: 'CREATED' | 'UPDATED';
    changes: Record<string, unknown> | null;
    createdAt: Date;
    actorName: string;
  }>(
    prisma,
    'Activity',
    Prisma.sql`row."id", row."kind"::text AS "kind", row."changes", row."createdAt", u."name" AS "actorName"`,
    tenantId,
    issueId,
    page,
  );
  return {
    items: rows.map((row) => ({
      id: row.id,
      kind: row.kind,
      changes: row.changes ?? {},
      createdAt: row.createdAt,
      actor: { name: row.actorName },
    })),
    nextCursor,
  };
}
