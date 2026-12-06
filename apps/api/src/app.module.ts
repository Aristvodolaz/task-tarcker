import { Module } from '@nestjs/common';
import { AuthModule } from './auth/auth.module';
import { HealthController } from './health/health.controller';
import { InvitationsModule } from './invitations/invitations.module';
import { IssuesController } from './issues/issues.controller';
import { MembersModule } from './members/members.module';
import { IssuesService } from './issues/issues.service';
import { SavedViewsController } from './saved-views/saved-views.controller';
import { SavedViewsService } from './saved-views/saved-views.service';
import { PrismaModule } from './prisma/prisma.module';
import { ProjectsController } from './projects/projects.controller';
import { ProjectsService } from './projects/projects.service';

@Module({
  imports: [PrismaModule, AuthModule, MembersModule, InvitationsModule],
  controllers: [HealthController, ProjectsController, IssuesController, SavedViewsController],
  providers: [ProjectsService, IssuesService, SavedViewsService],
})
export class AppModule {}
