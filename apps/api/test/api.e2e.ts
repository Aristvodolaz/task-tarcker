import type { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { createApp } from '../src/main';
import { PrismaService } from '../src/prisma/prisma.service';

// Real PostgreSQL, real Nest pipeline, real JWT. No mocks.
let app: INestApplication;
let prisma: PrismaService;

const password = 'correct-horse-battery';

async function registerWorkspace(workspaceName: string, email: string) {
  const res = await request(app.getHttpServer())
    .post('/api/auth/register')
    .send({ workspaceName, name: 'Test User', email, password })
    .expect(201);
  return res.body as { accessToken: string; user: { id: string }; tenant: { slug: string } };
}

const auth = (token: string) => ({ Authorization: `Bearer ${token}` });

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

describe('health', () => {
  it('reports database connectivity', async () => {
    await request(app.getHttpServer()).get('/health').expect(200, { status: 'ok', database: 'ok' });
  });
});

describe('auth', () => {
  it('registers a workspace with an owner and returns a session', async () => {
    const s = await registerWorkspace('Acme Corp', 'owner@acme.test');
    expect(s.accessToken.split('.')).toHaveLength(3);
    expect(s.tenant.slug).toBe('acme-corp');
    const membership = await prisma.membership.findFirstOrThrow({ where: { userId: s.user.id } });
    expect(membership.role).toBe('OWNER');
  });

  it('gives a second workspace with the same name a unique slug', async () => {
    await registerWorkspace('Acme', 'a@acme.test');
    const second = await registerWorkspace('Acme', 'b@acme.test');
    expect(second.tenant.slug).toBe('acme-2');
  });

  it('rejects duplicate email with 409', async () => {
    await registerWorkspace('One', 'dup@x.test');
    await request(app.getHttpServer())
      .post('/api/auth/register')
      .send({ workspaceName: 'Two', name: 'X', email: 'dup@x.test', password })
      .expect(409);
  });

  it('logs in with the right password and rejects wrong ones identically', async () => {
    const s = await registerWorkspace('Login Co', 'login@x.test');
    await request(app.getHttpServer())
      .post('/api/auth/login')
      .send({ workspaceSlug: s.tenant.slug, email: 'login@x.test', password })
      .expect(200);
    const bad = await request(app.getHttpServer())
      .post('/api/auth/login')
      .send({ workspaceSlug: s.tenant.slug, email: 'login@x.test', password: 'wrong-password-1' })
      .expect(401);
    const unknown = await request(app.getHttpServer())
      .post('/api/auth/login')
      .send({ workspaceSlug: s.tenant.slug, email: 'nobody@x.test', password })
      .expect(401);
    expect(bad.body.message).toBe(unknown.body.message);
  });

  it('validates registration input', async () => {
    await request(app.getHttpServer())
      .post('/api/auth/register')
      .send({ workspaceName: 'X', name: '', email: 'not-an-email', password: 'short' })
      .expect(400);
  });
});

describe('projects and issues', () => {
  it('creates projects and issues with per-project sequential numbers', async () => {
    const s = await registerWorkspace('Seq', 'seq@x.test');
    const p = await request(app.getHttpServer())
      .post('/api/projects')
      .set(auth(s.accessToken))
      .send({ key: 'kms', name: 'Komus' })
      .expect(201);
    expect(p.body.key).toBe('KMS');

    const created = await Promise.all(
      [1, 2, 3].map((i) =>
        request(app.getHttpServer())
          .post(`/api/projects/${p.body.id}/issues`)
          .set(auth(s.accessToken))
          .send({ title: `Issue ${i}` })
          .expect(201),
      ),
    );
    const numbers = created.map((r) => r.body.number).sort();
    expect(numbers).toEqual([1, 2, 3]);

    const list = await request(app.getHttpServer())
      .get(`/api/projects/${p.body.id}/issues?status=TODO`)
      .set(auth(s.accessToken))
      .expect(200);
    expect(list.body).toHaveLength(3);
  });

  it('updates an issue and filters the list by status', async () => {
    const s = await registerWorkspace('Upd', 'upd@x.test');
    const p = await request(app.getHttpServer())
      .post('/api/projects')
      .set(auth(s.accessToken))
      .send({ key: 'UPD', name: 'Upd' });
    const issue = await request(app.getHttpServer())
      .post(`/api/projects/${p.body.id}/issues`)
      .set(auth(s.accessToken))
      .send({ title: 'Fix login' });
    await request(app.getHttpServer())
      .patch(`/api/issues/${issue.body.id}`)
      .set(auth(s.accessToken))
      .send({ status: 'DONE', expectedVersion: issue.body.version })
      .expect(200);
    const done = await request(app.getHttpServer())
      .get(`/api/projects/${p.body.id}/issues?status=DONE`)
      .set(auth(s.accessToken));
    expect(done.body).toHaveLength(1);
    await request(app.getHttpServer())
      .patch(`/api/issues/${issue.body.id}`)
      .set(auth(s.accessToken))
      .send({})
      .expect(400);
  });
});

describe('tenant isolation', () => {
  it('hides another tenant\'s projects and issues behind 404', async () => {
    const a = await registerWorkspace('Tenant A', 'a@iso.test');
    const b = await registerWorkspace('Tenant B', 'b@iso.test');
    const project = await request(app.getHttpServer())
      .post('/api/projects')
      .set(auth(a.accessToken))
      .send({ key: 'AAA', name: 'A project' })
      .expect(201);
    const issue = await request(app.getHttpServer())
      .post(`/api/projects/${project.body.id}/issues`)
      .set(auth(a.accessToken))
      .send({ title: 'A secret' })
      .expect(201);

    await request(app.getHttpServer())
      .get(`/api/projects/${project.body.id}`)
      .set(auth(b.accessToken))
      .expect(404);
    await request(app.getHttpServer())
      .get(`/api/projects/${project.body.id}/issues`)
      .set(auth(b.accessToken))
      .expect(404);
    await request(app.getHttpServer())
      .get(`/api/issues/${issue.body.id}`)
      .set(auth(b.accessToken))
      .expect(404);
    await request(app.getHttpServer())
      .patch(`/api/issues/${issue.body.id}`)
      .set(auth(b.accessToken))
      .send({ title: 'hijacked', expectedVersion: 1 })
      .expect(404);

    const own = await request(app.getHttpServer())
      .get('/api/issues/by-key/AAA-1')
      .set(auth(a.accessToken))
      .expect(200);
    expect(own.body.id).toBe(issue.body.id);
    expect(own.body.title).toBe('A secret');

    await request(app.getHttpServer())
      .get('/api/issues/by-key/AAA-1')
      .set(auth(b.accessToken))
      .expect(404);
    await request(app.getHttpServer())
      .get('/api/issues/by-key/AAA-99')
      .set(auth(a.accessToken))
      .expect(404);
    await request(app.getHttpServer())
      .get('/api/issues/by-key/not-a-key')
      .set(auth(a.accessToken))
      .expect(404);

    const bList = await request(app.getHttpServer()).get('/api/projects').set(auth(b.accessToken));
    expect(bList.body).toEqual([]);
  });

  it('refuses an assignee who is not a member of the same workspace', async () => {
    const a = await registerWorkspace('Assign A', 'a@assign.test');
    const b = await registerWorkspace('Assign B', 'b@assign.test');
    const project = await request(app.getHttpServer())
      .post('/api/projects')
      .set(auth(a.accessToken))
      .send({ key: 'ASG', name: 'Assign' });
    await request(app.getHttpServer())
      .post(`/api/projects/${project.body.id}/issues`)
      .set(auth(a.accessToken))
      .send({ title: 'x', assigneeId: b.user.id })
      .expect(400);
  });

  it('rejects tokens without a live membership', async () => {
    const a = await registerWorkspace('Token A', 'a@tok.test');
    const b = await registerWorkspace('Token B', 'b@tok.test');
    // Token for user B presented with tenant A's claims is impossible without the secret;
    // a valid B token against tenant B works, while a removed membership is rejected.
    await prisma.membership.deleteMany({ where: { userId: b.user.id } });
    await request(app.getHttpServer()).get('/api/projects').set(auth(b.accessToken)).expect(401);
    await request(app.getHttpServer()).get('/api/projects').set(auth(a.accessToken)).expect(200);
  });

  it('requires a bearer token', async () => {
    await request(app.getHttpServer()).get('/api/projects').expect(401);
    await request(app.getHttpServer())
      .get('/api/projects')
      .set(auth('not-a-jwt'))
      .expect(401);
  });
});
