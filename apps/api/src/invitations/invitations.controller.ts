import { Body, Controller, Get, HttpCode, Param, Post, UseGuards } from '@nestjs/common';
import { AuthGuard } from '../auth/auth.guard';
import { AuthUser } from '../auth/auth-user';
import { CurrentUser } from '../auth/current-user.decorator';
import { parseBody } from '../common/zod-body';
import { acceptInvitationSchema, createInvitationSchema } from './invitations.dto';
import { InvitationsService } from './invitations.service';

@Controller('invitations')
export class InvitationsController {
  constructor(private readonly invitations: InvitationsService) {}

  @Post()
  @UseGuards(AuthGuard)
  create(@CurrentUser() user: AuthUser, @Body() body: unknown) {
    return this.invitations.create(user, parseBody(createInvitationSchema, body));
  }

  @Get()
  @UseGuards(AuthGuard)
  list(@CurrentUser() user: AuthUser) {
    return this.invitations.listPending(user);
  }

  @Get('by-token/:token')
  preview(@Param('token') token: string) {
    return this.invitations.preview(token);
  }

  @Post('accept')
  @HttpCode(200)
  accept(@Body() body: unknown) {
    return this.invitations.accept(parseBody(acceptInvitationSchema, body));
  }
}
