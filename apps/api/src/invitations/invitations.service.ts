import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
  UnauthorizedException,
} from '@nestjs/common';
import * as argon2 from 'argon2';
import { createHash, randomBytes } from 'node:crypto';
import { AuthUser } from '../auth/auth-user';
import { AuthService } from '../auth/auth.service';
import { requireRole } from '../common/require-role';
import { PrismaService } from '../prisma/prisma.service';
import { AcceptInvitationInput, CreateInvitationInput } from './invitations.dto';

const TTL_MS = 7 * 24 * 60 * 60 * 1000;

const hashToken = (token: string) => createHash('sha256').update(token).digest('hex');

// An invitation is usable only while unaccepted and unexpired.
const usable = (token: string) => ({
  tokenHash: hashToken(token),
  acceptedAt: null,
  expiresAt: { gt: new Date() },
});

@Injectable()
export class InvitationsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly auth: AuthService,
  ) {}

  async create(user: AuthUser, input: CreateInvitationInput) {
    requireRole(user, ['OWNER', 'ADMIN']);
    const already = await this.prisma.membership.findFirst({
      where: { tenantId: user.tenantId, user: { email: input.email } },
      select: { userId: true },
    });
    if (already) throw new ConflictException('This person is already a member');

    // The raw token is returned once and never stored, so a database leak yields no usable links.
    const token = randomBytes(32).toString('base64url');
    const invitation = await this.prisma.invitation.create({
      data: {
        tenantId: user.tenantId,
        email: input.email,
        role: input.role,
        tokenHash: hashToken(token),
        expiresAt: new Date(Date.now() + TTL_MS),
        createdById: user.userId,
      },
      select: { id: true, email: true, role: true, expiresAt: true },
    });
    return { ...invitation, token };
  }

  async listPending(user: AuthUser) {
    requireRole(user, ['OWNER', 'ADMIN']);
    return this.prisma.invitation.findMany({
      where: { tenantId: user.tenantId, acceptedAt: null, expiresAt: { gt: new Date() } },
      orderBy: { createdAt: 'desc' },
      select: { id: true, email: true, role: true, expiresAt: true },
    });
  }

  // Public: shows the invitee what they are joining. Only reveals data for a valid token.
  async preview(token: string) {
    const inv = await this.prisma.invitation.findFirst({
      where: usable(token),
      select: { email: true, role: true, tenant: { select: { name: true } } },
    });
    if (!inv) throw new NotFoundException('Invitation not found or expired');
    return { email: inv.email, role: inv.role, workspaceName: inv.tenant.name };
  }

  // Public. Claims the invitation and creates the membership in one transaction, so a
  // wrong password or a duplicate membership leaves the invitation usable.
  async accept(input: AcceptInvitationInput) {
    return this.prisma.$transaction(async (tx) => {
      const inv = await tx.invitation.findFirst({
        where: usable(input.token),
        select: { id: true, email: true, role: true, tenant: { select: { id: true, slug: true } } },
      });
      if (!inv) throw new NotFoundException('Invitation not found or expired');

      const claimed = await tx.invitation.updateMany({
        where: { id: inv.id, acceptedAt: null },
        data: { acceptedAt: new Date() },
      });
      if (claimed.count !== 1) throw new NotFoundException('Invitation not found or expired');

      let user = await tx.user.findUnique({ where: { email: inv.email } });
      if (user) {
        const ok = await argon2.verify(user.passwordHash, input.password).catch(() => false);
        if (!ok) throw new UnauthorizedException('Invalid credentials');
      } else {
        if (!input.name) {
          throw new BadRequestException([{ path: 'name', message: 'Name is required for a new account' }]);
        }
        if (input.password.length < 10) {
          throw new BadRequestException([
            { path: 'password', message: 'Password must be at least 10 characters' },
          ]);
        }
        user = await tx.user.create({
          data: {
            email: inv.email,
            name: input.name,
            passwordHash: await argon2.hash(input.password, { type: argon2.argon2id }),
          },
        });
      }

      const existing = await tx.membership.findUnique({
        where: { tenantId_userId: { tenantId: inv.tenant.id, userId: user.id } },
      });
      if (existing) throw new ConflictException('You are already a member of this workspace');

      await tx.membership.create({
        data: { tenantId: inv.tenant.id, userId: user.id, role: inv.role },
      });
      return this.auth.session(user, inv.tenant.id, inv.tenant.slug);
    });
  }
}
