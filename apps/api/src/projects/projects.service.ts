import { ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { CreateProjectInput } from './projects.dto';

@Injectable()
export class ProjectsService {
  constructor(private readonly prisma: PrismaService) {}

  list(tenantId: string) {
    return this.prisma.project.findMany({
      where: { tenantId },
      orderBy: { createdAt: 'asc' },
      select: { id: true, key: true, name: true, createdAt: true },
    });
  }

  async create(tenantId: string, input: CreateProjectInput) {
    const clash = await this.prisma.project.findUnique({
      where: { tenantId_key: { tenantId, key: input.key } },
    });
    if (clash) throw new ConflictException(`Project key ${input.key} already exists`);
    return this.prisma.project.create({
      data: { tenantId, key: input.key, name: input.name },
      select: { id: true, key: true, name: true, createdAt: true },
    });
  }

  // Lookups always include tenantId, so a project id from another tenant reads as "not found".
  async getOwned(tenantId: string, projectId: string) {
    const project = await this.prisma.project.findFirst({
      where: { id: projectId, tenantId },
      select: { id: true, key: true, name: true, createdAt: true },
    });
    if (!project) throw new NotFoundException('Project not found');
    return project;
  }
}
