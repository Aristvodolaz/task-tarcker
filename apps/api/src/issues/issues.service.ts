import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { IssueStatus, Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { PageQuery, SearchIssuesQuery, CreateIssueInput, UpdateIssueInput } from './issues.dto';
import { pageActivity, pageComments, parseIssueKey, searchIssues } from './issue-search';
import { dayOf, isOverdue, zonedToday } from './due-date';

const issueSelect = {
  id: true,
  number: true,
  title: true,
  description: true,
  status: true,
  priority: true,
  assigneeId: true,
  dueDate: true,
  creatorId: true,
  version: true,
  projectId: true,
  createdAt: true,
  updatedAt: true,
} as const;

const commentSelect = {
  id: true,
  body: true,
  createdAt: true,
  author: { select: { id: true, name: true } },
} as const;

type IssueRow = Prisma.IssueGetPayload<{ select: typeof issueSelect }>;

// Ответ API: срок как YYYY-MM-DD, признак просрочки вычислен на сервере в поясе бизнеса.
type IssueView = Omit<IssueRow, 'dueDate'> & { dueDate: string | null; isOverdue: boolean };

function present(row: IssueRow, today: Date): IssueView {
  return { ...row, dueDate: dayOf(row.dueDate), isOverdue: isOverdue(row.dueDate, row.status, today) };
}

// Срок приходит как YYYY-MM-DD (уже проверен DTO); полночь UTC — то, что хранит колонка @db.Date.
const toDay = (day: string | null) => (day ? new Date(`${day}T00:00:00.000Z`) : null);

@Injectable()
export class IssuesService {
  constructor(private readonly prisma: PrismaService) {}

  // A null assignee is always allowed. A non-null one must be a member of the same tenant.
  private async assertAssignable(tenantId: string, assigneeId: string | null | undefined) {
    if (!assigneeId) return;
    const member = await this.prisma.membership.findUnique({
      where: { tenantId_userId: { tenantId, userId: assigneeId } },
      select: { userId: true },
    });
    if (!member) throw new BadRequestException('Assignee is not a member of this workspace');
  }

  // Просрочка: срок раньше сегодняшней даты в поясе бизнеса и задача не закрыта. Срок «сегодня» не просрочен.
  async list(tenantId: string, projectId: string, filter: { status?: IssueStatus; overdue?: boolean } = {}) {
    await this.assertProject(tenantId, projectId);
    const today = zonedToday(new Date());
    // Условия складываются через AND: статус и просрочка не перезаписывают друг друга.
    const conditions: Prisma.IssueWhereInput[] = [];
    if (filter.status) conditions.push({ status: filter.status });
    if (filter.overdue) conditions.push({ dueDate: { lt: today } }, { status: { not: 'DONE' } });
    const rows = await this.prisma.issue.findMany({
      where: { tenantId, projectId, AND: conditions },
      orderBy: { number: 'asc' },
      select: issueSelect,
    });
    return rows.map((r) => present(r, today));
  }

  // The issue number and the CREATED activity are written in the same transaction as the row,
  // so concurrent creates cannot collide on (projectId, number) and no issue lacks history.
  async create(tenantId: string, creatorId: string, projectId: string, input: CreateIssueInput) {
    await this.assertProject(tenantId, projectId);
    await this.assertAssignable(tenantId, input.assigneeId);
    return this.prisma.$transaction(async (tx) => {
      if (input.assigneeId && !(await lockMembership(tx, tenantId, input.assigneeId))) {
        throw new BadRequestException('Assignee is not a member of this workspace');
      }
      const number = await takeIssueNumber(tx, tenantId, projectId);
      const issue = await tx.issue.create({
        data: {
          tenantId,
          projectId,
          creatorId,
          number,
          title: input.title,
          description: input.description,
          status: input.status,
          priority: input.priority,
          assigneeId: input.assigneeId ?? null,
          dueDate: toDay(input.dueDate ?? null),
        },
        select: issueSelect,
      });
      await tx.activity.create({
        data: { tenantId, issueId: issue.id, actorId: creatorId, kind: 'CREATED' },
      });
      return present(issue, zonedToday(new Date()));
    });
  }

  async get(tenantId: string, issueId: string): Promise<IssueView> {
    const issue = await this.prisma.issue.findFirst({
      where: { id: issueId, tenantId },
      select: issueSelect,
    });
    if (!issue) throw new NotFoundException('Issue not found');
    return present(issue, zonedToday(new Date()));
  }

  // KEY-number unique per tenant via (tenantId, project.key) + (projectId, number). Same 404 for missing, malformed, and foreign keys.
  async getByKey(tenantId: string, issueKey: string): Promise<IssueView> {
    const parsed = parseIssueKey(issueKey);
    if (!parsed) throw new NotFoundException('Issue not found');
    const issue = await this.prisma.issue.findFirst({
      where: {
        tenantId,
        number: parsed.number,
        project: { tenantId, key: parsed.projectKey },
      },
      select: issueSelect,
    });
    if (!issue) throw new NotFoundException('Issue not found');
    return present(issue, zonedToday(new Date()));
  }

  // Records only fields whose value really changed; a no-op update writes no activity.
  // Сравнение идёт в представлении API (срок как YYYY-MM-DD), поэтому before и input совместимы.
  async update(tenantId: string, actorId: string, issueId: string, input: UpdateIssueInput) {
    const { expectedVersion, ...fields } = input;
    const before = await this.get(tenantId, issueId);
    if (before.version !== expectedVersion) throw this.conflict(before);

    const changes: Record<string, { from: unknown; to: unknown }> = {};
    for (const key of Object.keys(fields) as (keyof typeof fields)[]) {
      if (fields[key] !== undefined && fields[key] !== before[key as keyof IssueView]) {
        changes[key] = { from: before[key as keyof IssueView], to: fields[key] };
      }
    }
    if (Object.keys(changes).length === 0) return before;

    const { dueDate, ...rest } = fields;
    const data = {
      ...rest,
      ...(dueDate !== undefined ? { dueDate: toDay(dueDate) } : {}),
      version: { increment: 1 },
    };

    return this.prisma.$transaction(async (tx) => {
      if (fields.assigneeId && !(await lockMembership(tx, tenantId, fields.assigneeId))) {
        throw new BadRequestException('Assignee is not a member of this workspace');
      }
      const updated = await tx.issue.updateMany({
        where: { id: issueId, tenantId, version: expectedVersion },
        data,
      });
      if (updated.count !== 1) {
        const fresh = await tx.issue.findFirst({ where: { id: issueId, tenantId }, select: issueSelect });
        if (!fresh) throw new NotFoundException('Issue not found');
        throw this.conflict(present(fresh, zonedToday(new Date())));
      }
      const issue = await tx.issue.findFirstOrThrow({
        where: { id: issueId, tenantId },
        select: issueSelect,
      });
      await tx.activity.create({
        data: {
          tenantId,
          issueId,
          actorId,
          kind: 'UPDATED',
          changes: changes as Prisma.InputJsonObject,
        },
      });
      return present(issue, zonedToday(new Date()));
    });
  }

  private conflict(issue: IssueView): ConflictException {
    return new ConflictException({ message: 'Issue was updated by someone else', issue });
  }

  // One page of issues for the tenant. A project id from another tenant is 404, same as a missing project.
  // Presets replace the user filter with the id from the token.
  async search(tenantId: string, userId: string, query: SearchIssuesQuery) {
    const applied = applyPreset(query, userId);
    if (applied.projectId) await this.assertProject(tenantId, applied.projectId);
    return searchIssues(this.prisma, tenantId, applied);
  }

  async listComments(tenantId: string, issueId: string, page: PageQuery) {
    await this.get(tenantId, issueId);
    return pageComments(this.prisma, tenantId, issueId, page);
  }

  async addComment(tenantId: string, authorId: string, issueId: string, body: string) {
    await this.get(tenantId, issueId);
    return this.prisma.comment.create({
      data: { tenantId, issueId, authorId, body },
      select: commentSelect,
    });
  }

  async listActivity(tenantId: string, issueId: string, page: PageQuery) {
    await this.get(tenantId, issueId);
    return pageActivity(this.prisma, tenantId, issueId, page);
  }

  private async assertProject(tenantId: string, projectId: string) {
    const project = await this.prisma.project.findFirst({
      where: { id: projectId, tenantId },
      select: { id: true },
    });
    if (!project) throw new NotFoundException('Project not found');
  }
}

function applyPreset(query: SearchIssuesQuery, userId: string): SearchIssuesQuery {
  if (query.view === 'assigned') return { ...query, assigneeId: userId };
  if (query.view === 'created') return { ...query, creatorId: userId };
  if (query.view === 'unassigned') return { ...query, assigneeId: 'none' };
  if (query.view === 'overdue') return { ...query, overdue: 'true' };
  return query;
}

type Tx = Prisma.TransactionClient;

// Locks the membership row so a removal cannot land between the check and the write.
async function lockMembership(tx: Tx, tenantId: string, userId: string): Promise<boolean> {
  const rows = await tx.$queryRaw<Array<{ userId: string }>>(
    Prisma.sql`SELECT "userId" FROM "Membership" WHERE "tenantId" = ${tenantId}::uuid AND "userId" = ${userId}::uuid FOR UPDATE`,
  );
  return rows.length > 0;
}

// Increments the project counter only when the project belongs to this tenant, and returns the issued number.
async function takeIssueNumber(tx: Tx, tenantId: string, projectId: string): Promise<number> {
  const rows = await tx.$queryRaw<Array<{ nextNumber: number }>>(
    Prisma.sql`UPDATE "Project" SET "nextNumber" = "nextNumber" + 1 WHERE "id" = ${projectId}::uuid AND "tenantId" = ${tenantId}::uuid RETURNING "nextNumber"`,
  );
  const next = rows[0]?.nextNumber;
  if (next === undefined) throw new NotFoundException('Project not found');
  return next - 1;
}

