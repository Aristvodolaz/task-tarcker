import { Module } from '@nestjs/common';
import { AuthModule } from './auth/auth.module';
import { HealthController } from './health/health.controller';
import { IssuesController } from './issues/issues.controller';
import { IssuesService } from './issues/issues.service';
import { PrismaModule } from './prisma/prisma.module';
import { ProjectsController } from './projects/projects.controller';
import { ProjectsService } from './projects/projects.service';

@Module({
  imports: [PrismaModule, AuthModule],
  controllers: [HealthController, ProjectsController, IssuesController],
  providers: [ProjectsService, IssuesService],
})
export class AppModule {}
