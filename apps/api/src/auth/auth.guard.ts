import { CanActivate, ExecutionContext, Injectable, UnauthorizedException } from '@nestjs/common';
import { Request } from 'express';
import { PrismaService } from '../prisma/prisma.service';
import { AuthUser } from './auth-user';
import { verifyAccessToken } from './tokens';

// Verifies the bearer token AND that the user still holds membership in the token's tenant.
// Every protected route therefore runs with a server-verified (userId, tenantId) pair.
@Injectable()
export class AuthGuard implements CanActivate {
  constructor(private readonly prisma: PrismaService) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const req = context.switchToHttp().getRequest<Request & { user?: AuthUser }>();
    const header = req.headers.authorization ?? '';
    const token = header.startsWith('Bearer ') ? header.slice(7) : '';
    if (!token) throw new UnauthorizedException();

    let claims;
    try {
      claims = await verifyAccessToken(token, process.env.JWT_SECRET ?? '');
    } catch {
      throw new UnauthorizedException();
    }

    const membership = await this.prisma.membership.findUnique({
      where: { tenantId_userId: { tenantId: claims.tid, userId: claims.sub } },
      select: { role: true },
    });
    if (!membership) throw new UnauthorizedException();

    req.user = { userId: claims.sub, tenantId: claims.tid, role: membership.role };
    return true;
  }
}
