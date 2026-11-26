import { MembershipRole } from '@prisma/client';

export interface AuthUser {
  userId: string;
  tenantId: string;
  role: MembershipRole;
}
