import { BadRequestException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { Prisma, SavedView } from '@prisma/client';
import { parseBody } from '../common/zod-body';
import { PageQuery, SearchIssuesQuery } from '../issues/issues.dto';
import { IssuesService } from '../issues/issues.service';
import { PrismaService } from '../prisma/prisma.service';
import {
  columnsSchema,
  CreateSavedViewInput,
  UpdateSavedViewInput,
  viewFilterSchema,
} from './saved-views.dto';

const SORTS = ['number', 'title', 'priority', 'dueDate', 'status', 'createdAt'] as const;
type SortName = (typeof SORTS)[number];

type ViewRow = SavedView & { favorites?: { viewId: string }[] };

@Injectable()
export class SavedViewsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly issueSearch: IssuesService,
  ) {}

  // Own views plus shared views of this tenant. Someone else's personal view is not listed.
  async list(tenantId: string, userId: string) {
    const views = await this.prisma.savedView.findMany({
      where: { tenantId, OR: [{ ownerId: userId }, { visibility: 'SHARED' }] },
      include: { favorites: { where: { tenantId, userId }, select: { viewId: true } } },
    });
    return views
      .map((view) => present(view, userId, view.favorites.length > 0))
      .sort((a, b) => Number(b.favorite) - Number(a.favorite) || a.name.localeCompare(b.name, 'ru'));
  }

  async get(tenantId: string, userId: string, viewId: string) {
    const view = await this.readable(tenantId, userId, viewId);
    return present(view, userId, await this.isFavorite(tenantId, userId, view.id));
  }

  async create(tenantId: string, userId: string, input: CreateSavedViewInput) {
    const view = await this.prisma.savedView.create({
      data: {
        tenantId,
        ownerId: userId,
        name: input.name,
        visibility: input.visibility,
        filterVersion: 1,
        filter: input.filter as Prisma.InputJsonValue,
        sort: input.sort,
        dir: input.dir,
        columns: input.columns,
      },
    });
    return present(view, userId, false);
  }

  async update(tenantId: string, userId: string, viewId: string, input: UpdateSavedViewInput) {
    await this.owned(tenantId, userId, viewId);
    const updated = await this.prisma.savedView.updateMany({
      where: { id: viewId, tenantId, ownerId: userId },
      data: {
        ...(input.name !== undefined ? { name: input.name } : {}),
        ...(input.visibility !== undefined ? { visibility: input.visibility } : {}),
        ...(input.filter !== undefined ? { filter: input.filter as Prisma.InputJsonValue, filterVersion: 1 } : {}),
        ...(input.sort !== undefined ? { sort: input.sort } : {}),
        ...(input.dir !== undefined ? { dir: input.dir } : {}),
        ...(input.columns !== undefined ? { columns: input.columns } : {}),
      },
    });
    if (updated.count !== 1) throw new NotFoundException('View not found');
    return this.get(tenantId, userId, viewId);
  }

  async remove(tenantId: string, userId: string, viewId: string) {
    await this.owned(tenantId, userId, viewId);
    const removed = await this.prisma.savedView.deleteMany({ where: { id: viewId, tenantId, ownerId: userId } });
    if (removed.count !== 1) throw new NotFoundException('View not found');
  }

  // A copy belongs to the person who copies it and starts personal, even if the source is shared.
  async copy(tenantId: string, userId: string, viewId: string) {
    const source = await this.readable(tenantId, userId, viewId);
    if (source.filterVersion !== 1) throw new BadRequestException('Unsupported view');
    return this.create(tenantId, userId, {
      name: copyName(source.name),
      visibility: 'PERSONAL',
      filter: parseBody(viewFilterSchema, source.filter),
      sort: sortOf(source),
      dir: source.dir === 'desc' ? 'desc' : 'asc',
      columns: parseBody(columnsSchema, source.columns),
    });
  }

  async favorite(tenantId: string, userId: string, viewId: string) {
    const view = await this.readable(tenantId, userId, viewId);
    await this.prisma.savedViewFavorite.upsert({
      where: { tenantId_userId_viewId: { tenantId, userId, viewId: view.id } },
      create: { tenantId, userId, viewId: view.id },
      update: {},
    });
    return present(view, userId, true);
  }

  async unfavorite(tenantId: string, userId: string, viewId: string) {
    await this.readable(tenantId, userId, viewId);
    await this.prisma.savedViewFavorite.deleteMany({ where: { tenantId, userId, viewId } });
  }

  // Opens the stored filter with the caller's tenant. A saved project id is checked again here.
  async listIssues(tenantId: string, userId: string, viewId: string, page: PageQuery) {
    const view = await this.readable(tenantId, userId, viewId);
    if (view.filterVersion !== 1) throw new BadRequestException('Unsupported view');
    const { overdue, ...rest } = parseBody(viewFilterSchema, view.filter);
    const query: SearchIssuesQuery = {
      ...rest,
      ...(overdue ? { overdue: 'true' } : {}),
      sort: sortOf(view),
      dir: view.dir === 'desc' ? 'desc' : 'asc',
      cursor: page.cursor,
      limit: page.limit,
    };
    return this.issueSearch.search(tenantId, userId, query);
  }

  private async readable(tenantId: string, userId: string, viewId: string) {
    const view = await this.prisma.savedView.findFirst({ where: { id: viewId, tenantId } });
    if (!view || (view.visibility === 'PERSONAL' && view.ownerId !== userId)) {
      throw new NotFoundException('View not found');
    }
    return view;
  }

  private async owned(tenantId: string, userId: string, viewId: string) {
    const view = await this.readable(tenantId, userId, viewId);
    if (view.ownerId !== userId) throw new ForbiddenException('Only the owner can change this view');
    return view;
  }

  private async isFavorite(tenantId: string, userId: string, viewId: string) {
    const row = await this.prisma.savedViewFavorite.findUnique({
      where: { tenantId_userId_viewId: { tenantId, userId, viewId } },
      select: { viewId: true },
    });
    return Boolean(row);
  }
}

function present(view: ViewRow, userId: string, favorite: boolean) {
  return {
    id: view.id,
    name: view.name,
    visibility: view.visibility,
    filterVersion: view.filterVersion,
    filter: view.filter,
    sort: view.sort,
    dir: view.dir,
    columns: view.columns,
    ownerId: view.ownerId,
    canEdit: view.ownerId === userId,
    favorite,
    createdAt: view.createdAt,
    updatedAt: view.updatedAt,
  };
}

function copyName(name: string): string {
  const prefixed = `Копия: ${name}`;
  return prefixed.length <= 80 ? prefixed : prefixed.slice(0, 80);
}

function sortOf(view: SavedView): SortName {
  if (!SORTS.includes(view.sort as SortName)) throw new BadRequestException('Unsupported view');
  return view.sort as SortName;
}
