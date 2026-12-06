import type { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { createApp } from '../src/main';
import { PrismaService } from '../src/prisma/prisma.service';

// Реальная PostgreSQL и реальный HTTP-конвейер. Без моков.
let app: INestApplication;
let prisma: PrismaService;

const password = 'correct-horse-battery';
const auth = (token: string) => ({ Authorization: `Bearer ${token}` });
const http = () => request(app.getHttpServer());

async function registerWorkspace(workspaceName: string, email: string) {
  const res = await http()
    .post('/api/auth/register')
    .send({ workspaceName, name: 'Владелец', email, password })
    .expect(201);
  return res.body as { accessToken: string; user: { id: string }; tenant: { id: string } };
}

// Приглашает человека и принимает приглашение: возвращает его сессию.
async function joinAs(ownerToken: string, email: string, role: 'ADMIN' | 'MEMBER') {
  const inv = await http()
    .post('/api/invitations')
    .set(auth(ownerToken))
    .send({ email, role })
    .expect(201);
  const res = await http()
    .post('/api/invitations/accept')
    .send({ token: inv.body.token, name: email.split('@')[0], password })
    .expect(200);
  return res.body as { accessToken: string; user: { id: string } };
}

async function makeIssue(token: string) {
  const project = await http()
    .post('/api/projects')
    .set(auth(token))
    .send({ key: 'RL', name: 'Роли' })
    .expect(201);
  const issue = await http()
    .post(`/api/projects/${project.body.id}/issues`)
    .set(auth(token))
    .send({ title: 'Задача' })
    .expect(201);
  return { projectId: project.body.id as string, issue: issue.body as { id: string; version: number } };
}

beforeAll(async () => {
  const created = await createApp();
  app = created.app;
  await app.init();
  prisma = app.get(PrismaService);
});

beforeEach(async () => {
  await prisma.$executeRawUnsafe(
    'TRUNCATE "Activity", "Comment", "Invitation", "Issue", "Project", "Membership", "User", "Tenant" RESTART IDENTITY CASCADE',
  );
});

afterAll(async () => {
  await app?.close();
});

describe('роли при создании проекта', () => {
  it('участник не может создать проект, администратор может', async () => {
    const owner = await registerWorkspace('Проекты', 'owner@proj.test');
    const member = await joinAs(owner.accessToken, 'member@proj.test', 'MEMBER');
    const admin = await joinAs(owner.accessToken, 'admin@proj.test', 'ADMIN');

    await http()
      .post('/api/projects')
      .set(auth(member.accessToken))
      .send({ key: 'NOP', name: 'Нельзя' })
      .expect(403);
    await http()
      .post('/api/projects')
      .set(auth(admin.accessToken))
      .send({ key: 'YES', name: 'Можно' })
      .expect(201);
  });
});

describe('смена роли участника', () => {
  it('владелец повышает участника до администратора', async () => {
    const owner = await registerWorkspace('Смена', 'owner@change.test');
    const member = await joinAs(owner.accessToken, 'm@change.test', 'MEMBER');
    const res = await http()
      .patch(`/api/members/${member.user.id}`)
      .set(auth(owner.accessToken))
      .send({ role: 'ADMIN' })
      .expect(200);
    expect(res.body.role).toBe('ADMIN');
  });

  it('администратор не может выдать роль администратора и не трогает другого администратора', async () => {
    const owner = await registerWorkspace('Иерархия', 'owner@hier.test');
    const admin = await joinAs(owner.accessToken, 'a1@hier.test', 'ADMIN');
    const other = await joinAs(owner.accessToken, 'a2@hier.test', 'ADMIN');
    const member = await joinAs(owner.accessToken, 'm@hier.test', 'MEMBER');

    await http()
      .patch(`/api/members/${other.user.id}`)
      .set(auth(admin.accessToken))
      .send({ role: 'MEMBER' })
      .expect(403);
    await http()
      .patch(`/api/members/${member.user.id}`)
      .set(auth(admin.accessToken))
      .send({ role: 'ADMIN' })
      .expect(403);
    // Понижать участника до MEMBER администратор может.
    await http()
      .patch(`/api/members/${member.user.id}`)
      .set(auth(admin.accessToken))
      .send({ role: 'MEMBER' })
      .expect(200);
  });

  it('никто не меняет роль владельца и собственную роль', async () => {
    const owner = await registerWorkspace('Владелец', 'owner@self.test');
    const admin = await joinAs(owner.accessToken, 'a@self.test', 'ADMIN');
    await http()
      .patch(`/api/members/${owner.user.id}`)
      .set(auth(admin.accessToken))
      .send({ role: 'MEMBER' })
      .expect(403);
    await http()
      .patch(`/api/members/${owner.user.id}`)
      .set(auth(owner.accessToken))
      .send({ role: 'ADMIN' })
      .expect(403);
  });

  it('роль участника должна быть ADMIN или MEMBER', async () => {
    const owner = await registerWorkspace('Валидация', 'owner@val.test');
    const member = await joinAs(owner.accessToken, 'm@val.test', 'MEMBER');
    await http()
      .patch(`/api/members/${member.user.id}`)
      .set(auth(owner.accessToken))
      .send({ role: 'OWNER' })
      .expect(400);
  });
});

describe('удаление участника', () => {
  it('удалённый участник теряет доступ, его задачи становятся свободными', async () => {
    const owner = await registerWorkspace('Удаление', 'owner@rm.test');
    const member = await joinAs(owner.accessToken, 'm@rm.test', 'MEMBER');
    const { projectId, issue } = await makeIssue(owner.accessToken);
    await http()
      .patch(`/api/issues/${issue.id}`)
      .set(auth(owner.accessToken))
      .send({ assigneeId: member.user.id, expectedVersion: issue.version })
      .expect(200);

    await http()
      .delete(`/api/members/${member.user.id}`)
      .set(auth(owner.accessToken))
      .expect(204);

    await http().get('/api/projects').set(auth(member.accessToken)).expect(401);
    const after = await http().get(`/api/issues/${issue.id}`).set(auth(owner.accessToken)).expect(200);
    expect(after.body.assigneeId).toBeNull();
    expect(projectId).toBeTruthy();
  });

  it('администратор удаляет участника, но не администратора и не владельца', async () => {
    const owner = await registerWorkspace('Права', 'owner@rmrole.test');
    const admin = await joinAs(owner.accessToken, 'a@rmrole.test', 'ADMIN');
    const other = await joinAs(owner.accessToken, 'b@rmrole.test', 'ADMIN');
    const member = await joinAs(owner.accessToken, 'm@rmrole.test', 'MEMBER');

    await http().delete(`/api/members/${other.user.id}`).set(auth(admin.accessToken)).expect(403);
    await http().delete(`/api/members/${owner.user.id}`).set(auth(admin.accessToken)).expect(403);
    await http().delete(`/api/members/${member.user.id}`).set(auth(admin.accessToken)).expect(204);
  });

  it('нельзя удалить себя', async () => {
    const owner = await registerWorkspace('Себя', 'owner@self-rm.test');
    await http().delete(`/api/members/${owner.user.id}`).set(auth(owner.accessToken)).expect(403);
  });
});

describe('журнал активности', () => {
  it('фиксирует создание и реальные изменения, без пустых записей', async () => {
    const owner = await registerWorkspace('Журнал', 'owner@act.test');
    const { issue } = await makeIssue(owner.accessToken);

    const changed = await http()
      .patch(`/api/issues/${issue.id}`)
      .set(auth(owner.accessToken))
      .send({ status: 'DONE', expectedVersion: issue.version })
      .expect(200);
    // Тот же статус повторно: изменения нет, записи быть не должно.
    await http()
      .patch(`/api/issues/${issue.id}`)
      .set(auth(owner.accessToken))
      .send({ status: 'DONE', expectedVersion: changed.body.version })
      .expect(200);

    const res = await http()
      .get(`/api/issues/${issue.id}/activity`)
      .set(auth(owner.accessToken))
      .expect(200);
    expect(res.body.items.map((a: { kind: string }) => a.kind)).toEqual(['CREATED', 'UPDATED']);
    expect(res.body.items[1].changes).toEqual({ status: { from: 'TODO', to: 'DONE' } });
    expect(res.body.items[1].actor.name).toBe('Владелец');
  });

  it('не отдаёт журнал чужого тенанта', async () => {
    const a = await registerWorkspace('Журнал А', 'a@act.test');
    const b = await registerWorkspace('Журнал Б', 'b@act.test');
    const { issue } = await makeIssue(a.accessToken);
    await http().get(`/api/issues/${issue.id}/activity`).set(auth(b.accessToken)).expect(404);
  });
});

describe('комментарии', () => {
  it('добавляет комментарии и отдаёт их по порядку создания', async () => {
    const owner = await registerWorkspace('Комментарии', 'owner@com.test');
    const { issue } = await makeIssue(owner.accessToken);
    await http()
      .post(`/api/issues/${issue.id}/comments`)
      .set(auth(owner.accessToken))
      .send({ body: 'Первый' })
      .expect(201);
    await http()
      .post(`/api/issues/${issue.id}/comments`)
      .set(auth(owner.accessToken))
      .send({ body: 'Второй' })
      .expect(201);

    const res = await http()
      .get(`/api/issues/${issue.id}/comments`)
      .set(auth(owner.accessToken))
      .expect(200);
    expect(res.body.items.map((c: { body: string }) => c.body)).toEqual(['Первый', 'Второй']);
    expect(res.body.items[0].author.name).toBe('Владелец');
  });

  it('отклоняет пустой комментарий', async () => {
    const owner = await registerWorkspace('Пустой', 'owner@empty.test');
    const { issue } = await makeIssue(owner.accessToken);
    await http()
      .post(`/api/issues/${issue.id}/comments`)
      .set(auth(owner.accessToken))
      .send({ body: '   ' })
      .expect(400);
  });

  it('не даёт читать и писать комментарии в чужом тенанте', async () => {
    const a = await registerWorkspace('Ком А', 'a@com.test');
    const b = await registerWorkspace('Ком Б', 'b@com.test');
    const { issue } = await makeIssue(a.accessToken);
    await http()
      .post(`/api/issues/${issue.id}/comments`)
      .set(auth(b.accessToken))
      .send({ body: 'Чужой' })
      .expect(404);
    await http().get(`/api/issues/${issue.id}/comments`).set(auth(b.accessToken)).expect(404);
  });
});

describe('редактирование карточки', () => {
  it('сохраняет название, описание и приоритет и пишет каждое изменение в журнал', async () => {
    const owner = await registerWorkspace('Карточка', 'owner@card.test');
    const { issue } = await makeIssue(owner.accessToken);

    await http()
      .patch(`/api/issues/${issue.id}`)
      .set(auth(owner.accessToken))
      .send({ title: 'Новое название', description: 'Подробности\nвторая строка', priority: 'URGENT', expectedVersion: issue.version })
      .expect(200);

    const got = await http().get(`/api/issues/${issue.id}`).set(auth(owner.accessToken)).expect(200);
    expect(got.body).toMatchObject({
      title: 'Новое название',
      description: 'Подробности\nвторая строка',
      priority: 'URGENT',
    });

    const activity = await http()
      .get(`/api/issues/${issue.id}/activity`)
      .set(auth(owner.accessToken))
      .expect(200);
    expect(activity.body.items[1].changes).toEqual({
      title: { from: 'Задача', to: 'Новое название' },
      description: { from: '', to: 'Подробности\nвторая строка' },
      priority: { from: 'MEDIUM', to: 'URGENT' },
    });
  });

  it('отклоняет пустое название и не меняет задачу', async () => {
    const owner = await registerWorkspace('Карточка Б', 'owner@card-b.test');
    const { issue } = await makeIssue(owner.accessToken);

    await http()
      .patch(`/api/issues/${issue.id}`)
      .set(auth(owner.accessToken))
      .send({ title: '   ', expectedVersion: issue.version })
      .expect(400);

    const got = await http().get(`/api/issues/${issue.id}`).set(auth(owner.accessToken)).expect(200);
    expect(got.body.title).toBe('Задача');
  });
});

describe('срок задачи', () => {
  const dayOffset = (days: number) => {
    const d = new Date(Date.now() + days * 86_400_000);
    return new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Moscow' }).format(d);
  };

  it('фильтр overdue отдаёт только незакрытые задачи со сроком раньше сегодня', async () => {
    const owner = await registerWorkspace('Срок', 'owner@due.test');
    const { projectId } = await makeIssue(owner.accessToken);
    const create = (title: string, body: object) =>
      http().post(`/api/projects/${projectId}/issues`).set(auth(owner.accessToken)).send({ title, ...body }).expect(201);

    await create('Вчера открыта', { dueDate: dayOffset(-1) });
    await create('Вчера закрыта', { dueDate: dayOffset(-1), status: 'DONE' });
    await create('Сегодня', { dueDate: dayOffset(0) });
    await create('Завтра', { dueDate: dayOffset(1) });
    await create('Без срока', {});

    const res = await http()
      .get(`/api/projects/${projectId}/issues?overdue=true`)
      .set(auth(owner.accessToken))
      .expect(200);
    expect(res.body.map((i: { title: string }) => i.title)).toEqual(['Вчера открыта']);
    expect(res.body[0]).toMatchObject({ dueDate: dayOffset(-1), isOverdue: true });

    const all = await http().get(`/api/projects/${projectId}/issues`).set(auth(owner.accessToken)).expect(200);
    expect(all.body.find((i: { title: string }) => i.title === 'Сегодня')).toMatchObject({ isOverdue: false });
  });

  it('статус и просрочка сочетаются: DONE + overdue даёт пусто, TODO + overdue — только просроченные TODO', async () => {
    const owner = await registerWorkspace('Срок матрица', 'owner@due-m.test');
    const { projectId } = await makeIssue(owner.accessToken);
    const create = (title: string, body: object) =>
      http().post(`/api/projects/${projectId}/issues`).set(auth(owner.accessToken)).send({ title, ...body }).expect(201);
    await create('Просрочена TODO', { dueDate: dayOffset(-1), status: 'TODO' });
    await create('Просрочена DONE', { dueDate: dayOffset(-1), status: 'DONE' });
    await create('Просрочена IN_PROGRESS', { dueDate: dayOffset(-2), status: 'IN_PROGRESS' });
    await create('Не просрочена TODO', { dueDate: dayOffset(3), status: 'TODO' });

    const list = async (q: string) =>
      (await http().get(`/api/projects/${projectId}/issues${q}`).set(auth(owner.accessToken)).expect(200)).body.map(
        (i: { title: string }) => i.title,
      );
    expect(await list('?overdue=true&status=DONE')).toEqual([]);
    expect(await list('?overdue=true&status=TODO')).toEqual(['Просрочена TODO']);
    expect(await list('?overdue=true&status=IN_PROGRESS')).toEqual(['Просрочена IN_PROGRESS']);
    // «Задача» — стартовая задача из makeIssue, тоже TODO.
    expect(await list('?status=TODO')).toEqual(['Задача', 'Просрочена TODO', 'Не просрочена TODO']);
  });

  it('отклоняет несуществующую дату (месяц 13) с 400 и не меняет задачу', async () => {
    const owner = await registerWorkspace('Срок невалидная', 'owner@due-bad.test');
    const { issue } = await makeIssue(owner.accessToken);
    const bad = await http()
      .patch(`/api/issues/${issue.id}`)
      .set(auth(owner.accessToken))
      .send({ dueDate: '2026-13-01', expectedVersion: issue.version })
      .expect(400);
    // Web translates this key at its boundary (ADR-0010); the API keeps English.
    expect(JSON.stringify(bad.body)).toContain('Invalid date');
    const got = await http().get(`/api/issues/${issue.id}`).set(auth(owner.accessToken)).expect(200);
    expect(got.body.dueDate).toBeNull();
  });

  it('устанавливает и очищает срок, пишет изменение в журнал; некорректная дата отклоняется', async () => {
    const owner = await registerWorkspace('Срок Б', 'owner@due-b.test');
    const { issue } = await makeIssue(owner.accessToken);

    const set = await http()
      .patch(`/api/issues/${issue.id}`)
      .set(auth(owner.accessToken))
      .send({ dueDate: '2030-03-15', expectedVersion: issue.version })
      .expect(200);
    await http()
      .patch(`/api/issues/${issue.id}`)
      .set(auth(owner.accessToken))
      .send({ dueDate: '2030-02-30', expectedVersion: set.body.version })
      .expect(400);
    await http()
      .patch(`/api/issues/${issue.id}`)
      .set(auth(owner.accessToken))
      .send({ dueDate: null, expectedVersion: set.body.version })
      .expect(200);

    const got = await http().get(`/api/issues/${issue.id}`).set(auth(owner.accessToken)).expect(200);
    expect(got.body.dueDate).toBeNull();

    const activity = await http()
      .get(`/api/issues/${issue.id}/activity`)
      .set(auth(owner.accessToken))
      .expect(200);
    expect(activity.body.items.slice(1).map((a: { changes: object }) => a.changes)).toEqual([
      { dueDate: { from: null, to: '2030-03-15' } },
      { dueDate: { from: '2030-03-15', to: null } },
    ]);
  });
});

describe('версия задачи', () => {
  it('из двух одновременных правок одной версии проходит ровно одна', async () => {
    const owner = await registerWorkspace('Версия', 'owner@version.test');
    const { issue } = await makeIssue(owner.accessToken);
    expect(issue.version).toBe(1);

    const [first, second] = await Promise.all([
      http().patch(`/api/issues/${issue.id}`).set(auth(owner.accessToken)).send({ title: 'Первая', expectedVersion: 1 }),
      http().patch(`/api/issues/${issue.id}`).set(auth(owner.accessToken)).send({ title: 'Вторая', expectedVersion: 1 }),
    ]);
    const codes = [first.status, second.status].sort();
    expect(codes).toEqual([200, 409]);
    const winner = first.status === 200 ? first : second;
    const loser = first.status === 409 ? first : second;
    expect(loser.body.message).toBe('Issue was updated by someone else');
    expect(loser.body.issue).toMatchObject({ id: issue.id, title: winner.body.title, version: 2 });
    expect(loser.body.issue.tenantId).toBeUndefined();

    const activity = await http().get(`/api/issues/${issue.id}/activity`).set(auth(owner.accessToken)).expect(200);
    const updates = activity.body.items.filter((a: { kind: string }) => a.kind === 'UPDATED');
    expect(updates).toHaveLength(1);
    expect(updates[0].changes.title.to).toBe(winner.body.title);

    const repeat = await http()
      .patch(`/api/issues/${issue.id}`)
      .set(auth(owner.accessToken))
      .send({ title: winner.body.title, expectedVersion: 2 })
      .expect(200);
    expect(repeat.body.version).toBe(2);
    const after = await http().get(`/api/issues/${issue.id}/activity`).set(auth(owner.accessToken)).expect(200);
    expect(after.body.items.filter((a: { kind: string }) => a.kind === 'UPDATED')).toHaveLength(1);

    await http()
      .patch(`/api/issues/${issue.id}`)
      .set(auth(owner.accessToken))
      .send({ title: 'Устарело', expectedVersion: 1 })
      .expect(409);
  });
});
