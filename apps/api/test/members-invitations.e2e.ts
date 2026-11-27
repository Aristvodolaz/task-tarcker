import { createHash } from 'node:crypto';
import type { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { createApp } from '../src/main';
import { PrismaService } from '../src/prisma/prisma.service';

// Real PostgreSQL and real HTTP pipeline. No mocks.
let app: INestApplication;
let prisma: PrismaService;

const password = 'correct-horse-battery';
const auth = (token: string) => ({ Authorization: `Bearer ${token}` });
const http = () => request(app.getHttpServer());
const sha256 = (s: string) => createHash('sha256').update(s).digest('hex');

async function registerWorkspace(workspaceName: string, email: string) {
  const res = await http()
    .post('/api/auth/register')
    .send({ workspaceName, name: 'Owner', email, password })
    .expect(201);
  return res.body as { accessToken: string; user: { id: string }; tenant: { id: string; slug: string } };
}

async function invite(token: string, email: string, role?: 'ADMIN' | 'MEMBER') {
  const res = await http()
    .post('/api/invitations')
    .set(auth(token))
    .send(role ? { email, role } : { email })
    .expect(201);
  return res.body as { id: string; token: string; role: string };
}

beforeAll(async () => {
  const created = await createApp();
  app = created.app;
  await app.init();
  prisma = app.get(PrismaService);
});

beforeEach(async () => {
  await prisma.$executeRawUnsafe(
    'TRUNCATE "Invitation", "Issue", "Project", "Membership", "User", "Tenant" RESTART IDENTITY CASCADE',
  );
});

afterAll(async () => {
  await app?.close();
});

describe('members', () => {
  it('lists the workspace members with roles, for any member', async () => {
    const owner = await registerWorkspace('Members Co', 'owner@members.test');
    const list = await http().get('/api/members').set(auth(owner.accessToken)).expect(200);
    expect(list.body).toEqual([
      expect.objectContaining({ userId: owner.user.id, email: 'owner@members.test', role: 'OWNER' }),
    ]);
  });

  it('does not list members of another workspace', async () => {
    const a = await registerWorkspace('Alpha', 'a@members.test');
    const b = await registerWorkspace('Beta', 'b@members.test');
    const res = await http().get('/api/members').set(auth(b.accessToken)).expect(200);
    expect(res.body.map((m: { userId: string }) => m.userId)).not.toContain(a.user.id);
  });
});

describe('invitations', () => {
  it('stores only a hash of the token and returns the raw token once', async () => {
    const owner = await registerWorkspace('Hash Co', 'owner@hash.test');
    const inv = await invite(owner.accessToken, 'new@hash.test');
    const row = await prisma.invitation.findUniqueOrThrow({ where: { id: inv.id } });
    expect(row.tokenHash).toBe(sha256(inv.token));
    expect(row.tokenHash).not.toBe(inv.token);
  });

  it('previews the workspace for a valid token and accepts it once', async () => {
    const owner = await registerWorkspace('Preview Co', 'owner@preview.test');
    const inv = await invite(owner.accessToken, 'invitee@preview.test', 'ADMIN');

    const preview = await http().get(`/api/invitations/by-token/${inv.token}`).expect(200);
    expect(preview.body).toEqual({
      email: 'invitee@preview.test',
      role: 'ADMIN',
      workspaceName: 'Preview Co',
    });

    const accepted = await http()
      .post('/api/invitations/accept')
      .send({ token: inv.token, name: 'Invitee', password })
      .expect(200);
    expect(accepted.body.tenant.id).toBe(owner.tenant.id);

    const membership = await prisma.membership.findFirstOrThrow({
      where: { userId: accepted.body.user.id },
    });
    expect(membership.role).toBe('ADMIN');

    // Single use: the same link cannot be claimed twice.
    await http()
      .post('/api/invitations/accept')
      .send({ token: inv.token, name: 'Invitee', password })
      .expect(404);
    await http().get(`/api/invitations/by-token/${inv.token}`).expect(404);
  });

  it('rejects an expired invitation', async () => {
    const owner = await registerWorkspace('Expiry Co', 'owner@expiry.test');
    const inv = await invite(owner.accessToken, 'late@expiry.test');
    await prisma.invitation.update({
      where: { id: inv.id },
      data: { expiresAt: new Date(Date.now() - 1000) },
    });
    await http()
      .post('/api/invitations/accept')
      .send({ token: inv.token, name: 'Late', password })
      .expect(404);
  });

  it('requires a name when the invitee has no account yet', async () => {
    const owner = await registerWorkspace('Name Co', 'owner@name.test');
    const inv = await invite(owner.accessToken, 'noname@name.test');
    await http()
      .post('/api/invitations/accept')
      .send({ token: inv.token, password })
      .expect(400);
    // The failed attempt must not consume the invitation.
    await http()
      .post('/api/invitations/accept')
      .send({ token: inv.token, name: 'Now Named', password })
      .expect(200);
  });

  it('lets an existing account join only with its own password, and keeps the invite usable after a wrong one', async () => {
    const a = await registerWorkspace('Host Co', 'owner@host.test');
    const b = await registerWorkspace('Guest Co', 'guest@host.test');
    const inv = await invite(a.accessToken, 'guest@host.test');

    await http()
      .post('/api/invitations/accept')
      .send({ token: inv.token, password: 'not-the-password' })
      .expect(401);

    const ok = await http()
      .post('/api/invitations/accept')
      .send({ token: inv.token, password })
      .expect(200);
    expect(ok.body.user.id).toBe(b.user.id);
    expect(ok.body.tenant.id).toBe(a.tenant.id);

    // Joined workspace A, and still belongs to workspace B.
    const projects = await http().get('/api/projects').set(auth(ok.body.accessToken)).expect(200);
    expect(projects.body).toEqual([]);
    const memberships = await prisma.membership.count({ where: { userId: b.user.id } });
    expect(memberships).toBe(2);
  });

  it('refuses to invite someone who is already a member', async () => {
    const owner = await registerWorkspace('Dup Co', 'owner@dup.test');
    await http()
      .post('/api/invitations')
      .set(auth(owner.accessToken))
      .send({ email: 'owner@dup.test' })
      .expect(409);
  });

  it('lets only OWNER and ADMIN invite or list invitations', async () => {
    const owner = await registerWorkspace('Roles Co', 'owner@roles.test');
    const member = await invite(owner.accessToken, 'member@roles.test', 'MEMBER');
    const joined = await http()
      .post('/api/invitations/accept')
      .send({ token: member.token, name: 'Member', password })
      .expect(200);

    await http()
      .post('/api/invitations')
      .set(auth(joined.body.accessToken))
      .send({ email: 'third@roles.test' })
      .expect(403);
    await http().get('/api/invitations').set(auth(joined.body.accessToken)).expect(403);

    // Members can still read the member list and use the workspace.
    await http().get('/api/members').set(auth(joined.body.accessToken)).expect(200);
    const pending = await http().get('/api/invitations').set(auth(owner.accessToken)).expect(200);
    expect(pending.body).toEqual([]);
  });

  it('keeps tenant boundaries: a token only grants its own workspace', async () => {
    const a = await registerWorkspace('Boundary A', 'a@boundary.test');
    await registerWorkspace('Boundary B', 'b@boundary.test');
    const inv = await invite(a.accessToken, 'new@boundary.test');
    const joined = await http()
      .post('/api/invitations/accept')
      .send({ token: inv.token, name: 'New', password })
      .expect(200);
    const list = await http().get('/api/members').set(auth(joined.body.accessToken)).expect(200);
    expect(list.body.map((m: { userId: string }) => m.userId)).toContain(a.user.id);
    expect(list.body.every((m: { email: string }) => m.email.endsWith('@boundary.test'))).toBe(true);
    const bRow = await prisma.tenant.findUniqueOrThrow({ where: { slug: 'boundary-b' } });
    expect(bRow.id).not.toBe(a.tenant.id);
  });
});
