import { Body, Controller, Get, Param, ParseUUIDPipe, Post, UseGuards } from '@nestjs/common';
import { AuthGuard } from '../auth/auth.guard';
import { CurrentUser } from '../auth/current-user.decorator';
import { AuthUser } from '../auth/auth-user';
import { requireRole } from '../common/require-role';
import { parseBody } from '../common/zod-body';
import { createProjectSchema } from './projects.dto';
import { ProjectsService } from './projects.service';

@Controller('projects')
@UseGuards(AuthGuard)
export class ProjectsController {
  constructor(private readonly projects: ProjectsService) {}

  @Get()
  list(@CurrentUser() user: AuthUser) {
    return this.projects.list(user.tenantId);
  }

  @Post()
  create(@CurrentUser() user: AuthUser, @Body() body: unknown) {
    requireRole(user, ['OWNER', 'ADMIN']);
    return this.projects.create(user.tenantId, parseBody(createProjectSchema, body));
  }

  @Get(':id')
  get(@CurrentUser() user: AuthUser, @Param('id', ParseUUIDPipe) id: string) {
    return this.projects.getOwned(user.tenantId, id);
  }
}
