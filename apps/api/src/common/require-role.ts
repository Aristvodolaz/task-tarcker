import { ForbiddenException } from '@nestjs/common';
import { MembershipRole } from '@prisma/client';
import { AuthUser } from '../auth/auth-user';

// Role check for actions beyond "any member". Tenant scoping is separate (ADR-0005).
export function requireRole(user: AuthUser, roles: MembershipRole[]): void {
  if (!roles.includes(user.role)) throw new ForbiddenException('Insufficient role for this action');
}
