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
import {
  createCommentSchema,
  createIssueSchema,
  listIssuesQuerySchema,
  updateIssueSchema,
} from './issues.dto';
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
    const { status, overdue } = parseBody(listIssuesQuerySchema, query);
    return this.issues.list(user.tenantId, projectId, { status, overdue: overdue === 'true' });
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
    return this.issues.update(user.tenantId, user.userId, id, parseBody(updateIssueSchema, body));
  }

  @Get('issues/:id/comments')
  listComments(@CurrentUser() user: AuthUser, @Param('id', ParseUUIDPipe) id: string) {
    return this.issues.listComments(user.tenantId, id);
  }

  @Post('issues/:id/comments')
  addComment(
    @CurrentUser() user: AuthUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: unknown,
  ) {
    const { body: text } = parseBody(createCommentSchema, body);
    return this.issues.addComment(user.tenantId, user.userId, id, text);
  }

  @Get('issues/:id/activity')
  listActivity(@CurrentUser() user: AuthUser, @Param('id', ParseUUIDPipe) id: string) {
    return this.issues.listActivity(user.tenantId, id);
  }
}
