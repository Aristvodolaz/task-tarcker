import {
  Body,
  Controller,
  Get,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import { AuthGuard } from '../auth/auth.guard';
import { AuthUser } from '../auth/auth-user';
import { CurrentUser } from '../auth/current-user.decorator';
import { parseBody } from '../common/zod-body';
import { createIssueSchema, listIssuesQuerySchema, updateIssueSchema } from './issues.dto';
import { IssuesService } from './issues.service';

@Controller()
@UseGuards(AuthGuard)
export class IssuesController {
  constructor(private readonly issues: IssuesService) {}

  @Get('projects/:projectId/issues')
  list(
    @CurrentUser() user: AuthUser,
    @Param('projectId', ParseUUIDPipe) projectId: string,
    @Query() query: unknown,
  ) {
    const { status } = parseBody(listIssuesQuerySchema, query);
    return this.issues.list(user.tenantId, projectId, status);
  }

  @Post('projects/:projectId/issues')
  create(
    @CurrentUser() user: AuthUser,
    @Param('projectId', ParseUUIDPipe) projectId: string,
    @Body() body: unknown,
  ) {
    return this.issues.create(
      user.tenantId,
      user.userId,
      projectId,
      parseBody(createIssueSchema, body),
    );
  }

  @Get('issues/:id')
  get(@CurrentUser() user: AuthUser, @Param('id', ParseUUIDPipe) id: string) {
    return this.issues.get(user.tenantId, id);
  }

  @Patch('issues/:id')
  update(
    @CurrentUser() user: AuthUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: unknown,
  ) {
    return this.issues.update(user.tenantId, id, parseBody(updateIssueSchema, body));
  }
}
