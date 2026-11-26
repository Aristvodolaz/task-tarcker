import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { IssueStatus } from '@prisma/client';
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

  // The issue number is allocated inside the same transaction that creates the row, so
  // concurrent creates in one project cannot collide on (projectId, number).
  async create(tenantId: string, creatorId: string, projectId: string, input: CreateIssueInput) {
    await this.assertProject(tenantId, projectId);
    await this.assertAssignable(tenantId, input.assigneeId);
    return this.prisma.$transaction(async (tx) => {
      const project = await tx.project.update({
        where: { id: projectId },
        data: { nextNumber: { increment: 1 } },
        select: { nextNumber: true },
      });
      return tx.issue.create({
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
    });
  }

  async get(tenantId: string, issueId: string) {
    const issue = await this.prisma.issue.findFirst({
      where: { id: issueId, tenantId },
      select: issueSelect,
    });
    if (!issue) throw new NotFoundException('Issue not found');
    return issue;
  }

  async update(tenantId: string, issueId: string, input: UpdateIssueInput) {
    await this.get(tenantId, issueId);
    await this.assertAssignable(tenantId, input.assigneeId);
    return this.prisma.issue.update({
      where: { id: issueId },
      data: input,
      select: issueSelect,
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
