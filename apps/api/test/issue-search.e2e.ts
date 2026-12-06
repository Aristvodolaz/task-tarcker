import type { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { createApp } from '../src/main';
import { PrismaService } from '../src/prisma/prisma.service';

// GET /issues plus comment and activity pages. Real PostgreSQL, no mocks.
let app: INestApplication;
let prisma: PrismaService;

const password = 'correct-horse-battery';
const auth = (token: string) => ({ Authorization: `Bearer ${token}` });
const http = () => request(app.getHttpServer());

type IssuePage = {
  items: Array<{ id: string; number: number; title: string; dueDate: string | null; assigneeId: string | null }>;
  nextCursor: string | null;
  matchCount: number;
  countCapped: boolean;
};

async function registerWorkspace(workspaceName: string, email: string) {
  const res = await http()
    .post('/api/auth/register')
    .send({ workspaceName, name: 'Владелец', email, password })
    .expect(201);
  return res.body as { accessToken: string; user: { id: string }; tenant: { id: string } };
}

async function makeProject(token: string, key: string) {
  const res = await http().post('/api/projects').set(auth(token)).send({ key, name: key }).expect(201);
  return res.body as { id: string; key: string };
}

async function makeIssue(token: string, projectId: string, title: string, extra: object = {}) {
  const res = await http()
    .post(`/api/projects/${projectId}/issues`)
    .set(auth(token))
    .send({ title, ...extra })
    .expect(201);
  return res.body as { id: string; number: number; version: number };
}

function search(token: string, query: Record<string, string | number>) {
  return http().get('/api/issues').query(query).set(auth(token));
}

const dayOffset = (days: number) => {
  const d = new Date(Date.now() + days * 86_400_000);
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Moscow' }).format(d);
};

beforeAll(async () => {
  const created = await createApp();
  app = created.app;
  await app.init();
  prisma = app.get(PrismaService);
});

beforeEach(async () => {
  await prisma.$executeRawUnsafe(
    'TRUNCATE "Issue", "Project", "Membership", "User", "Tenant" RESTART IDENTITY CASCADE',
  );
});

afterAll(async () => {
  await app?.close();
});

describe('поиск задач', () => {
  it('отдаёт 0 и 1 задачу и отклоняет limit 0, 101 и чужую сортировку', async () => {
    const owner = await registerWorkspace('Поиск', 'owner@search.test');
    const project = await makeProject(owner.accessToken, 'SRCH');

    const empty = await search(owner.accessToken, { projectId: project.id }).expect(200);
    expect(empty.body).toMatchObject({ items: [], nextCursor: null, matchCount: 0, countCapped: false });

    await makeIssue(owner.accessToken, project.id, 'Одна');
    const one = await search(owner.accessToken, { projectId: project.id }).expect(200);
    expect(one.body.items).toHaveLength(1);
    expect(one.body.matchCount).toBe(1);
    expect(one.body.nextCursor).toBeNull();

    await search(owner.accessToken, { limit: 0 }).expect(400);
    await search(owner.accessToken, { limit: 101 }).expect(400);
    await search(owner.accessToken, { sort: 'title;drop' }).expect(400);
    await search(owner.accessToken, { cursor: '%%%' }).expect(400);
  });

  it('листает 100 и 101 без пропусков и дублей и ограничивает подсчёт', async () => {
    const owner = await registerWorkspace('Страницы', 'owner@pages.test');
    const project = await makeProject(owner.accessToken, 'PAGE');
    await prisma.issue.createMany({
      data: Array.from({ length: 100 }, (_, i) => ({
        tenantId: owner.tenant.id,
        projectId: project.id,
        creatorId: owner.user.id,
        number: i + 1,
        title: `Пакет ${String(i + 1).padStart(4, '0')}`,
      })),
    });
    await prisma.project.update({ where: { id: project.id }, data: { nextNumber: 101 } });

    const full = (await search(owner.accessToken, { projectId: project.id, limit: 100 }).expect(200)).body as IssuePage;
    expect(full.items).toHaveLength(100);
    expect(full.nextCursor).toBeNull();
    expect(full.matchCount).toBe(100);
    expect(full.countCapped).toBe(false);

    await makeIssue(owner.accessToken, project.id, 'Сто первая');
    const first = (await search(owner.accessToken, { projectId: project.id, limit: 100 }).expect(200)).body as IssuePage;
    expect(first.items).toHaveLength(100);
    expect(first.nextCursor).toBeTruthy();
    expect(first.matchCount).toBe(101);
    const second = (
      await search(owner.accessToken, { projectId: project.id, limit: 100, cursor: first.nextCursor ?? '' }).expect(200)
    ).body as IssuePage;
    expect(second.items).toHaveLength(1);
    expect(second.items[0]?.number).toBe(101);
    expect(second.nextCursor).toBeNull();
    const ids = new Set([...first.items, ...second.items].map((item) => item.id));
    expect(ids.size).toBe(101);

    await prisma.issue.createMany({
      data: Array.from({ length: 900 }, (_, i) => ({
        tenantId: owner.tenant.id,
        projectId: project.id,
        creatorId: owner.user.id,
        number: 102 + i,
        title: `Хвост ${i}`,
      })),
    });
    const capped = (await search(owner.accessToken, { projectId: project.id, limit: 1 }).expect(200)).body as IssuePage;
    expect(capped.matchCount).toBe(1000);
    expect(capped.countCapped).toBe(true);
  });

  it('находит ключ, русскую форму, короткое слово и описание и не падает на спецсимволах', async () => {
    const owner = await registerWorkspace('Текст', 'owner@text.test');
    const project = await makeProject(owner.accessToken, 'TEXT');
    const keyed = await makeIssue(owner.accessToken, project.id, 'Другая', { description: 'уникальноеописание' });
    await makeIssue(owner.accessToken, project.id, 'Задачи команды');

    const byKey = (await search(owner.accessToken, { q: 'text-1', projectId: project.id }).expect(200)).body as IssuePage;
    expect(byKey.items.map((item) => item.id)).toEqual([keyed.id]);

    const stemmed = (await search(owner.accessToken, { q: 'задача', projectId: project.id }).expect(200)).body as IssuePage;
    expect(stemmed.items.map((item) => item.title)).toContain('Задачи команды');

    const short = (await search(owner.accessToken, { q: 'за', projectId: project.id }).expect(200)).body as IssuePage;
    expect(short.items.map((item) => item.title)).toContain('Задачи команды');

    const described = (await search(owner.accessToken, { q: 'уникальноеописание', projectId: project.id }).expect(200)).body as IssuePage;
    expect(described.items.map((item) => item.id)).toEqual([keyed.id]);

    await search(owner.accessToken, { q: '100%', projectId: project.id }).expect(200);
    await search(owner.accessToken, { q: "'", projectId: project.id }).expect(200);
  });

  it('держит одинаковые сроки без дублей, null в конце, и складывает фильтры', async () => {
    const owner = await registerWorkspace('Фильтры', 'owner@filters.test');
    const project = await makeProject(owner.accessToken, 'FILT');
    const day = '2031-05-05';
    await makeIssue(owner.accessToken, project.id, 'Со сроком А', { dueDate: day, priority: 'HIGH', status: 'TODO' });
    await makeIssue(owner.accessToken, project.id, 'Со сроком Б', { dueDate: day, priority: 'LOW', status: 'DONE' });
    await makeIssue(owner.accessToken, project.id, 'Без срока', { priority: 'HIGH', status: 'TODO', assigneeId: owner.user.id });
    await makeIssue(owner.accessToken, project.id, 'Раньше', { dueDate: '2031-05-01' });
    await makeIssue(owner.accessToken, project.id, 'Позже', { dueDate: '2031-05-09' });

    const page1 = (await search(owner.accessToken, { projectId: project.id, sort: 'dueDate', limit: 1 }).expect(200)).body as IssuePage;
    const page2 = (
      await search(owner.accessToken, { projectId: project.id, sort: 'dueDate', limit: 1, cursor: page1.nextCursor ?? '' }).expect(200)
    ).body as IssuePage;
    const page3 = (
      await search(owner.accessToken, { projectId: project.id, sort: 'dueDate', limit: 1, cursor: page2.nextCursor ?? '' }).expect(200)
    ).body as IssuePage;
    expect(page1.items[0]?.dueDate).toBe('2031-05-01');
    expect(new Set([page1.items[0]?.id, page2.items[0]?.id, page3.items[0]?.id]).size).toBe(3);

    const same = (await search(owner.accessToken, { projectId: project.id, dueFrom: day, dueTo: day, sort: 'dueDate', limit: 1 }).expect(200)).body as IssuePage;
    const sameNext = (
      await search(owner.accessToken, {
        projectId: project.id,
        dueFrom: day,
        dueTo: day,
        sort: 'dueDate',
        limit: 1,
        cursor: same.nextCursor ?? '',
      }).expect(200)
    ).body as IssuePage;
    expect(same.items[0]?.dueDate).toBe(day);
    expect(sameNext.items[0]?.dueDate).toBe(day);
    expect(same.items[0]?.id).not.toBe(sameNext.items[0]?.id);
    expect(sameNext.nextCursor).toBeNull();

    const highOpen = (await search(owner.accessToken, { projectId: project.id, status: 'TODO', priority: 'HIGH' }).expect(200)).body as IssuePage;
    expect(highOpen.items.map((item) => item.title).sort()).toEqual(['Без срока', 'Со сроком А']);

    const unassigned = (await search(owner.accessToken, { projectId: project.id, assigneeId: 'none' }).expect(200)).body as IssuePage;
    expect(unassigned.items.every((item) => item.assigneeId === null)).toBe(true);
    expect(unassigned.items.map((item) => item.title)).not.toContain('Без срока');

    const mine = (await search(owner.accessToken, { projectId: project.id, assigneeId: owner.user.id }).expect(200)).body as IssuePage;
    expect(mine.items.map((item) => item.title)).toEqual(['Без срока']);

    await makeIssue(owner.accessToken, project.id, 'Просрочена', { dueDate: dayOffset(-1), status: 'TODO' });
    await makeIssue(owner.accessToken, project.id, 'Закрытая просрочка', { dueDate: dayOffset(-1), status: 'DONE' });
    const overdueAfter = (await search(owner.accessToken, { projectId: project.id, overdue: 'true' }).expect(200)).body as IssuePage;
    expect(overdueAfter.items.map((item) => item.title)).toEqual(['Просрочена']);
  });

  it('не повторяет id первой страницы, если во время обхода добавили задачу', async () => {
    const owner = await registerWorkspace('Вставка', 'owner@insert.test');
    const project = await makeProject(owner.accessToken, 'INS');
    const first = await makeIssue(owner.accessToken, project.id, 'Первая');
    const second = await makeIssue(owner.accessToken, project.id, 'Вторая');
    const page1 = (await search(owner.accessToken, { projectId: project.id, limit: 1 }).expect(200)).body as IssuePage;
    expect(page1.items[0]?.id).toBe(first.id);
    await makeIssue(owner.accessToken, project.id, 'Третья');
    const page2 = (
      await search(owner.accessToken, { projectId: project.id, limit: 1, cursor: page1.nextCursor ?? '' }).expect(200)
    ).body as IssuePage;
    expect(page2.items[0]?.id).toBe(second.id);
    const page3 = (
      await search(owner.accessToken, { projectId: project.id, limit: 1, cursor: page2.nextCursor ?? '' }).expect(200)
    ).body as IssuePage;
    expect(page3.items[0]?.title).toBe('Третья');
    expect(page3.items[0]?.id).not.toBe(first.id);
  });

  it('не показывает задачи чужого tenant и отвечает 404 на чужой проект', async () => {
    const a = await registerWorkspace('Альфа', 'a@tenant.test');
    const b = await registerWorkspace('Бета', 'b@tenant.test');
    const project = await makeProject(a.accessToken, 'HIDE');
    await makeIssue(a.accessToken, project.id, 'СекретныйМаркерУникальный');

    const hidden = (await search(b.accessToken, { q: 'СекретныйМаркерУникальный' }).expect(200)).body as IssuePage;
    expect(hidden.items).toEqual([]);
    await search(b.accessToken, { projectId: project.id }).expect(404);
  });

  it('держит индекс полнотекстового поиска', async () => {
    const indexes = await prisma.$queryRaw<Array<{ indexname: string }>>`
      SELECT indexname FROM pg_indexes WHERE indexname = 'Issue_search_fts'
    `;
    expect(indexes).toHaveLength(1);
    const plan = await prisma.$queryRawUnsafe<unknown[]>(
      `EXPLAIN SELECT "id" FROM "Issue" WHERE to_tsvector('russian', "title" || ' ' || "description") @@ plainto_tsquery('russian', 'задача')`,
    );
    expect(plan.length).toBeGreaterThan(0);
  });
});

describe('страницы комментариев и истории', () => {
  it('листает комментарии и историю по курсору без повторов', async () => {
    const owner = await registerWorkspace('Лента', 'owner@feed.test');
    const project = await makeProject(owner.accessToken, 'FEED');
    const issue = await makeIssue(owner.accessToken, project.id, 'Задача');
    for (const body of ['Раз', 'Два', 'Три']) {
      await http().post(`/api/issues/${issue.id}/comments`).set(auth(owner.accessToken)).send({ body }).expect(201);
    }
    const first = await http().get(`/api/issues/${issue.id}/comments`).query({ limit: 2 }).set(auth(owner.accessToken)).expect(200);
    expect(first.body.items).toHaveLength(2);
    const second = await http()
      .get(`/api/issues/${issue.id}/comments`)
      .query({ limit: 2, cursor: first.body.nextCursor })
      .set(auth(owner.accessToken))
      .expect(200);
    expect(second.body.items).toHaveLength(1);
    expect(second.body.nextCursor).toBeNull();
    const commentIds = [...first.body.items, ...second.body.items].map((item: { id: string }) => item.id);
    expect(new Set(commentIds).size).toBe(3);
    await http().get(`/api/issues/${issue.id}/comments`).query({ cursor: '%%%' }).set(auth(owner.accessToken)).expect(400);

    await http().patch(`/api/issues/${issue.id}`).set(auth(owner.accessToken)).send({ title: 'Раз', expectedVersion: issue.version }).expect(200);
    const renamed = await http().get(`/api/issues/${issue.id}`).set(auth(owner.accessToken)).expect(200);
    await http()
      .patch(`/api/issues/${issue.id}`)
      .set(auth(owner.accessToken))
      .send({ title: 'Два', expectedVersion: renamed.body.version })
      .expect(200);

    const history1 = await http().get(`/api/issues/${issue.id}/activity`).query({ limit: 1 }).set(auth(owner.accessToken)).expect(200);
    expect(history1.body.items).toHaveLength(1);
    expect(history1.body.items[0].kind).toBe('CREATED');
    const history2 = await http()
      .get(`/api/issues/${issue.id}/activity`)
      .query({ limit: 2, cursor: history1.body.nextCursor })
      .set(auth(owner.accessToken))
      .expect(200);
    expect(history2.body.items.map((item: { kind: string }) => item.kind)).toEqual(['UPDATED', 'UPDATED']);
    const activityIds = [history1.body.items[0].id, ...history2.body.items.map((item: { id: string }) => item.id)];
    expect(new Set(activityIds).size).toBe(3);
  });
});
