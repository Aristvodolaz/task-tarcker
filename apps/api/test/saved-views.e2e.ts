import type { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { createApp } from '../src/main';
import { PrismaService } from '../src/prisma/prisma.service';

// Personal queue and saved views. Real PostgreSQL, no mocks.
let app: INestApplication;
let prisma: PrismaService;

const password = 'correct-horse-battery';
const auth = (token: string) => ({ Authorization: `Bearer ${token}` });
const http = () => request(app.getHttpServer());

type IssuePage = {
  items: Array<{ id: string; title: string; assigneeId: string | null; projectKey: string }>;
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

async function joinAs(ownerToken: string, email: string) {
  const inv = await http().post('/api/invitations').set(auth(ownerToken)).send({ email, role: 'MEMBER' }).expect(201);
  const res = await http()
    .post('/api/invitations/accept')
    .send({ token: inv.body.token, name: 'Участник', password })
    .expect(200);
  return res.body as { accessToken: string; user: { id: string } };
}

async function makeProject(token: string, key: string) {
  const res = await http().post('/api/projects').set(auth(token)).send({ key, name: key }).expect(201);
  return res.body as { id: string };
}

async function makeIssue(token: string, projectId: string, title: string, extra: object = {}) {
  const res = await http().post(`/api/projects/${projectId}/issues`).set(auth(token)).send({ title, ...extra }).expect(201);
  return res.body as { id: string; version: number; title: string };
}

function search(token: string, query: Record<string, string>) {
  return http().get('/api/issues').query(query).set(auth(token));
}

const yesterday = () => {
  const d = new Date(Date.now() - 86_400_000);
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
    'TRUNCATE "SavedView", "Issue", "Project", "Membership", "User", "Tenant" RESTART IDENTITY CASCADE',
  );
});

afterAll(async () => {
  await app?.close();
});

describe('очередь и сохранённые виды', () => {
  it('пресеты берут пользователя из токена и не отдают чужой tenant', async () => {
    const owner = await registerWorkspace('Очередь', 'owner@queue.test');
    const member = await joinAs(owner.accessToken, 'member@queue.test');
    const other = await registerWorkspace('Чужое', 'other@queue.test');
    const project = await makeProject(owner.accessToken, 'QUE');
    const mine = await makeIssue(owner.accessToken, project.id, 'Моя', { assigneeId: owner.user.id });
    await makeIssue(owner.accessToken, project.id, 'Чужая', { assigneeId: member.user.id });
    await makeIssue(owner.accessToken, project.id, 'Свободная');
    const late = await makeIssue(owner.accessToken, project.id, 'Просрочена', { dueDate: yesterday() });
    const byMember = await makeIssue(member.accessToken, project.id, 'От участника');

    const assigned = await search(owner.accessToken, { view: 'assigned', assigneeId: member.user.id }).expect(200);
    expect(assigned.body.items.map((item: { id: string }) => item.id)).toEqual([mine.id]);

    const created = await search(member.accessToken, { view: 'created', creatorId: owner.user.id }).expect(200);
    expect(created.body.items.map((item: { title: string }) => item.title)).toEqual(['От участника']);
    expect(created.body.items[0].id).toBe(byMember.id);

    const free = await search(owner.accessToken, { view: 'unassigned' }).expect(200);
    expect(free.body.items.map((item: { title: string }) => item.title).sort()).toEqual([
      'От участника',
      'Просрочена',
      'Свободная',
    ]);

    const overdue = await search(owner.accessToken, { view: 'overdue' }).expect(200);
    expect(overdue.body.items.map((item: { id: string }) => item.id)).toEqual([late.id]);

    const foreign = await search(other.accessToken, { view: 'assigned' }).expect(200);
    expect(foreign.body.items).toEqual([]);

    const byCreator = await search(owner.accessToken, { creatorId: member.user.id }).expect(200);
    expect(byCreator.body.items.map((item: { id: string }) => item.id)).toEqual([byMember.id]);
    expect(assigned.body.items[0].projectKey).toBe('QUE');
  });

  it('личный вид скрыт, общий исполняется без права правки и не расширяет tenant', async () => {
    const owner = await registerWorkspace('Виды', 'owner@views.test');
    const member = await joinAs(owner.accessToken, 'member@views.test');
    const other = await registerWorkspace('Другое', 'other@views.test');
    const project = await makeProject(owner.accessToken, 'VIEW');
    const secretProject = await makeProject(other.accessToken, 'HIDE');
    await makeIssue(other.accessToken, secretProject.id, 'Секрет');
    const alpha = await makeIssue(owner.accessToken, project.id, 'Alpha');
    await makeIssue(owner.accessToken, project.id, 'Gamma');

    await http()
      .post('/api/saved-views')
      .set(auth(owner.accessToken))
      .send({ name: 'Чужой проект', filter: { projectId: secretProject.id, tenantId: other.tenant.id } })
      .expect(400);

    const leaked = await http()
      .post('/api/saved-views')
      .set(auth(owner.accessToken))
      .send({ name: 'Чужой проект', filter: { projectId: secretProject.id } })
      .expect(201);
    const leakedRun = await http().get(`/api/saved-views/${leaked.body.id}/issues`).set(auth(owner.accessToken));
    expect(leakedRun.status).toBe(404);
    expect(JSON.stringify(leakedRun.body)).not.toContain('Секрет');

    const personal = await http()
      .post('/api/saved-views')
      .set(auth(owner.accessToken))
      .send({ name: 'Только я', filter: { assigneeId: 'none' } })
      .expect(201);
    await http().get(`/api/saved-views/${personal.body.id}`).set(auth(member.accessToken)).expect(404);
    await http().get(`/api/saved-views/${personal.body.id}`).set(auth(other.accessToken)).expect(404);
    const memberList = await http().get('/api/saved-views').set(auth(member.accessToken)).expect(200);
    expect(memberList.body.map((view: { id: string }) => view.id)).not.toContain(personal.body.id);

    const shared = await http()
      .post('/api/saved-views')
      .set(auth(owner.accessToken))
      .send({
        name: 'Общий',
        visibility: 'SHARED',
        filter: {},
        sort: 'title',
        dir: 'desc',
        columns: ['title', 'status'],
      })
      .expect(201);
    const seen = await http().get(`/api/saved-views/${shared.body.id}`).set(auth(member.accessToken)).expect(200);
    expect(seen.body).toMatchObject({ canEdit: false, columns: ['title', 'status'] });
    const page = await http().get(`/api/saved-views/${shared.body.id}/issues`).set(auth(member.accessToken)).expect(200);
    const titles = (page.body as IssuePage).items.map((item) => item.title);
    expect(titles).toEqual(['Gamma', 'Alpha']);
    expect(page.body.matchCount).toBe(titles.length);
    expect(page.body.countCapped).toBe(false);
    expect(titles).not.toContain('Секрет');

    await http().patch(`/api/saved-views/${shared.body.id}`).set(auth(member.accessToken)).send({ name: 'Нет' }).expect(403);
    await http().delete(`/api/saved-views/${shared.body.id}`).set(auth(member.accessToken)).expect(403);
    await http().get(`/api/saved-views/${shared.body.id}`).set(auth(other.accessToken)).expect(404);

    const copy = await http().post(`/api/saved-views/${shared.body.id}/copy`).set(auth(member.accessToken)).expect(201);
    expect(copy.body).toMatchObject({ visibility: 'PERSONAL', canEdit: true, name: 'Копия: Общий' });
    const ownerList = await http().get('/api/saved-views').set(auth(owner.accessToken)).expect(200);
    expect(ownerList.body.map((view: { id: string }) => view.id)).not.toContain(copy.body.id);

    await http().post(`/api/saved-views/${shared.body.id}/favorite`).set(auth(member.accessToken)).expect(200);
    await http().delete(`/api/saved-views/${shared.body.id}/favorite`).set(auth(member.accessToken)).expect(204);
    await http().delete(`/api/saved-views/${shared.body.id}/favorite`).set(auth(member.accessToken)).expect(204);
    const ownerView = await http().get(`/api/saved-views/${shared.body.id}`).set(auth(owner.accessToken)).expect(200);
    expect(ownerView.body.favorite).toBe(false);

    await http().delete(`/api/saved-views/${personal.body.id}`).set(auth(owner.accessToken)).expect(204);
    await http().get(`/api/saved-views/${personal.body.id}`).set(auth(member.accessToken)).expect(404);

    await prisma.savedView.update({ where: { id: shared.body.id }, data: { filterVersion: 2 } });
    await http().get(`/api/saved-views/${shared.body.id}/issues`).set(auth(owner.accessToken)).expect(400);
    expect(alpha.id).toBeTruthy();
  });
});
