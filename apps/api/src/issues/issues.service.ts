import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { IssueStatus, Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { CreateIssueInput, UpdateIssueInput } from './issues.dto';

const issueSelect = {
  id: true,
  number: true,
  title: true,
  description: true,
  status: true,
  priority: true,
  assigneeId: true,
  creatorId: true,
  projectId: true,
  createdAt: true,
  updatedAt: true,
} as const;

type IssueRow = Prisma.IssueGetPayload<{ select: typeof issueSelect }>;

@Injectable()
export class IssuesService {
  constructor(private readonly prisma: PrismaService) {}

  // A null assignee is always allowed. A non-null one must be a member of the same tenant.
  private async assertAssignable(tenantId: string, assigneeId: string | null | undefined) {
    if (!assigneeId) return;
    const member = await this.prisma.membership.findUnique({
      where: { tenantId_userId: { tenantId, userId: assigneeId } },
      select: { userId: true },
    });
    if (!member) throw new BadRequestException('Assignee is not a member of this workspace');
  }

  async list(tenantId: string, projectId: string, status?: IssueStatus) {
    await this.assertProject(tenantId, projectId);
    return this.prisma.issue.findMany({
      where: { tenantId, projectId, ...(status ? { status } : {}) },
      orderBy: { number: 'asc' },
      select: issueSelect,
    });
  }

  // The issue number and the CREATED activity are written in the same transaction as the row,
  // so concurrent creates cannot collide on (projectId, number) and no issue lacks history.
  async create(tenantId: string, creatorId: string, projectId: string, input: CreateIssueInput) {
    await this.assertProject(tenantId, projectId);
    await this.assertAssignable(tenantId, input.assigneeId);
    return this.prisma.$transaction(async (tx) => {
      const project = await tx.project.update({
        where: { id: projectId },
        data: { nextNumber: { increment: 1 } },
        select: { nextNumber: true },
      });
      const issue = await tx.issue.create({
        data: {
          tenantId,
          projectId,
          creatorId,
          number: project.nextNumber - 1,
          title: input.title,
          description: input.description,
          status: input.status,
          priority: input.priority,
          assigneeId: input.assigneeId ?? null,
        },
        select: issueSelect,
      });
      await tx.activity.create({
        data: { tenantId, issueId: issue.id, actorId: creatorId, kind: 'CREATED' },
      });
      return issue;
    });
  }

  async get(tenantId: string, issueId: string): Promise<IssueRow> {
    const issue = await this.prisma.issue.findFirst({
      where: { id: issueId, tenantId },
      select: issueSelect,
    });
    if (!issue) throw new NotFoundException('Issue not found');
    return issue;
  }

  // Records only fields whose value really changed; a no-op update writes no activity.
  async update(tenantId: string, actorId: string, issueId: string, input: UpdateIssueInput) {
    const before = await this.get(tenantId, issueId);
    await this.assertAssignable(tenantId, input.assigneeId);

    const changes: Record<string, { from: unknown; to: unknown }> = {};
    for (const key of Object.keys(input) as (keyof UpdateIssueInput)[]) {
      if (input[key] !== undefined && input[key] !== before[key]) {
        changes[key] = { from: before[key], to: input[key] };
      }
    }
    if (Object.keys(changes).length === 0) return before;

    return this.prisma.$transaction(async (tx) => {
      const issue = await tx.issue.update({ where: { id: issueId }, data: input, select: issueSelect });
      await tx.activity.create({
        data: {
          tenantId,
          issueId,
          actorId,
          kind: 'UPDATED',
          changes: changes as Prisma.InputJsonObject,
        },
      });
      return issue;
    });
  }

  async listComments(tenantId: string, issueId: string) {
    await this.get(tenantId, issueId);
    return this.prisma.comment.findMany({
      where: { tenantId, issueId },
      orderBy: { createdAt: 'asc' },
      select: commentSelect,
    });
  }

  async addComment(tenantId: string, authorId: string, issueId: string, body: string) {
    await this.get(tenantId, issueId);
    return this.prisma.comment.create({
      data: { tenantId, issueId, authorId, body },
      select: commentSelect,
    });
  }

  async listActivity(tenantId: string, issueId: string) {
    await this.get(tenantId, issueId);
    return this.prisma.activity.findMany({
      where: { tenantId, issueId },
      orderBy: { createdAt: 'asc' },
      select: { id: true, kind: true, changes: true, createdAt: true, actor: { select: { name: true } } },
    });
  }

  private async assertProject(tenantId: string, projectId: string) {
    const project = await this.prisma.project.findFirst({
      where: { id: projectId, tenantId },
      select: { id: true },
    });
    if (!project) throw new NotFoundException('Project not found');
  }
}

const commentSelect = {
  id: true,
  body: true,
  createdAt: true,
  author: { select: { id: true, name: true } },
} as const;
