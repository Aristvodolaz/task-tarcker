import { ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { MembershipRole, Prisma } from '@prisma/client';
import { AuthUser } from '../auth/auth-user';
import { PrismaService } from '../prisma/prisma.service';

// OWNER may manage anyone except another OWNER. ADMIN may manage MEMBERs only.
// Nobody manages their own membership here, so the last OWNER cannot be removed or demoted.
@Injectable()
export class MembersService {
  constructor(private readonly prisma: PrismaService) {}

  private async assertCanManage(actor: AuthUser, targetUserId: string): Promise<MembershipRole> {
    if (targetUserId === actor.userId) throw new ForbiddenException('You cannot change your own membership');
    const target = await this.prisma.membership.findUnique({
      where: { tenantId_userId: { tenantId: actor.tenantId, userId: targetUserId } },
      select: { role: true },
    });
    if (!target) throw new NotFoundException('Member not found');
    const allowed =
      actor.role === 'OWNER' ? target.role !== 'OWNER' : actor.role === 'ADMIN' && target.role === 'MEMBER';
    if (!allowed) throw new ForbiddenException('Insufficient role to manage this member');
    return target.role;
  }

  async changeRole(actor: AuthUser, targetUserId: string, role: 'ADMIN' | 'MEMBER') {
    await this.assertCanManage(actor, targetUserId);
    // ADMIN cannot promote to ADMIN; only OWNER can grant that.
    if (role === 'ADMIN' && actor.role !== 'OWNER') throw new ForbiddenException('Only the owner can grant admin');
    const m = await this.prisma.membership.update({
      where: { tenantId_userId: { tenantId: actor.tenantId, userId: targetUserId } },
      data: { role },
      select: { role: true, user: { select: { id: true, name: true, email: true } } },
    });
    return { userId: m.user.id, name: m.user.name, email: m.user.email, role: m.role };
  }

  // Removes access and clears the member's issue assignments in this workspace, in one transaction.
  async remove(actor: AuthUser, targetUserId: string): Promise<void> {
    await this.assertCanManage(actor, targetUserId);
    await this.prisma.$transaction(async (tx) => {
      const rows = await tx.$queryRaw<Array<{ role: MembershipRole }>>(
        Prisma.sql`SELECT "role" FROM "Membership" WHERE "tenantId" = ${actor.tenantId}::uuid AND "userId" = ${targetUserId}::uuid FOR UPDATE`,
      );
      const role = rows[0]?.role;
      if (!role) throw new NotFoundException('Member not found');
      const allowed = actor.role === 'OWNER' ? role !== 'OWNER' : actor.role === 'ADMIN' && role === 'MEMBER';
      if (!allowed) throw new ForbiddenException('Insufficient role to manage this member');
      await tx.issue.updateMany({
        where: { tenantId: actor.tenantId, assigneeId: targetUserId },
        data: { assigneeId: null },
      });
      await tx.membership.delete({
        where: { tenantId_userId: { tenantId: actor.tenantId, userId: targetUserId } },
      });
    });
  }
}
