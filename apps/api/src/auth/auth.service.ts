import { ConflictException, Injectable, UnauthorizedException } from '@nestjs/common';
import * as argon2 from 'argon2';
import { PrismaService } from '../prisma/prisma.service';
import { LoginInput, RegisterInput } from './auth.dto';
import { signAccessToken } from './tokens';

function slugify(name: string): string {
  const base = name
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 60);
  return base || 'workspace';
}

interface SessionUser {
  id: string;
  email: string;
  name: string;
}

@Injectable()
export class AuthService {
  constructor(private readonly prisma: PrismaService) {}

  // Creates a workspace (tenant), its first user and an OWNER membership in one transaction.
  async register(input: RegisterInput) {
    const existing = await this.prisma.user.findUnique({ where: { email: input.email } });
    if (existing) throw new ConflictException('Email is already registered');

    const passwordHash = await argon2.hash(input.password, { type: argon2.argon2id });
    const baseSlug = slugify(input.workspaceName);

    const { tenant, user } = await this.prisma.$transaction(async (tx) => {
      let slug = baseSlug;
      for (let i = 2; await tx.tenant.findUnique({ where: { slug } }); i++) {
        slug = `${baseSlug}-${i}`;
      }
      const tenant = await tx.tenant.create({ data: { name: input.workspaceName, slug } });
      const user = await tx.user.create({
        data: { email: input.email, name: input.name, passwordHash },
      });
      await tx.membership.create({ data: { tenantId: tenant.id, userId: user.id, role: 'OWNER' } });
      return { tenant, user };
    });

    return this.session(user, tenant.id, tenant.slug);
  }

  async login(input: LoginInput) {
    const tenant = await this.prisma.tenant.findUnique({ where: { slug: input.workspaceSlug } });
    const user = await this.prisma.user.findUnique({ where: { email: input.email } });
    // One error for unknown workspace, unknown user, bad password, or no membership: no enumeration.
    const passwordOk = user
      ? await argon2.verify(user.passwordHash, input.password).catch(() => false)
      : false;
    if (!tenant || !user || !passwordOk) throw new UnauthorizedException('Invalid credentials');

    const membership = await this.prisma.membership.findUnique({
      where: { tenantId_userId: { tenantId: tenant.id, userId: user.id } },
    });
    if (!membership) throw new UnauthorizedException('Invalid credentials');

    return this.session(user, tenant.id, tenant.slug);
  }

  private async session(user: SessionUser, tenantId: string, tenantSlug: string) {
    const accessToken = await signAccessToken(
      { sub: user.id, tid: tenantId },
      process.env.JWT_SECRET ?? '',
    );
    return {
      accessToken,
      user: { id: user.id, email: user.email, name: user.name },
      tenant: { id: tenantId, slug: tenantSlug },
    };
  }
}
