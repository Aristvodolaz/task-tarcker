import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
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
import { pageQuerySchema } from '../issues/issues.dto';
import { createSavedViewSchema, updateSavedViewSchema } from './saved-views.dto';
import { SavedViewsService } from './saved-views.service';

@Controller('saved-views')
@UseGuards(AuthGuard)
export class SavedViewsController {
  constructor(private readonly views: SavedViewsService) {}

  @Get()
  list(@CurrentUser() user: AuthUser) {
    return this.views.list(user.tenantId, user.userId);
  }

  @Post()
  create(@CurrentUser() user: AuthUser, @Body() body: unknown) {
    return this.views.create(user.tenantId, user.userId, parseBody(createSavedViewSchema, body));
  }

  @Get(':id/issues')
  issues(@CurrentUser() user: AuthUser, @Param('id', ParseUUIDPipe) id: string, @Query() query: unknown) {
    return this.views.listIssues(user.tenantId, user.userId, id, parseBody(pageQuerySchema, query));
  }

  @Get(':id')
  get(@CurrentUser() user: AuthUser, @Param('id', ParseUUIDPipe) id: string) {
    return this.views.get(user.tenantId, user.userId, id);
  }

  @Patch(':id')
  update(@CurrentUser() user: AuthUser, @Param('id', ParseUUIDPipe) id: string, @Body() body: unknown) {
    return this.views.update(user.tenantId, user.userId, id, parseBody(updateSavedViewSchema, body));
  }

  @Delete(':id')
  @HttpCode(204)
  remove(@CurrentUser() user: AuthUser, @Param('id', ParseUUIDPipe) id: string) {
    return this.views.remove(user.tenantId, user.userId, id);
  }

  @Post(':id/copy')
  copy(@CurrentUser() user: AuthUser, @Param('id', ParseUUIDPipe) id: string) {
    return this.views.copy(user.tenantId, user.userId, id);
  }

  @Post(':id/favorite')
  @HttpCode(200)
  favorite(@CurrentUser() user: AuthUser, @Param('id', ParseUUIDPipe) id: string) {
    return this.views.favorite(user.tenantId, user.userId, id);
  }

  @Delete(':id/favorite')
  @HttpCode(204)
  unfavorite(@CurrentUser() user: AuthUser, @Param('id', ParseUUIDPipe) id: string) {
    return this.views.unfavorite(user.tenantId, user.userId, id);
  }
}
