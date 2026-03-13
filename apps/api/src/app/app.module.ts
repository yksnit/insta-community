import { Module } from '@nestjs/common';
import { AppController } from './app.controller';
import { PublishJobsModule } from './publish-jobs/publish-jobs.module';
import { PrismaModule } from './prisma/prisma.module';
import { AppService } from './app.service';
import { UgcWorkflowModule } from './ugc-workflow/ugc-workflow.module';

@Module({
  imports: [PrismaModule, UgcWorkflowModule, PublishJobsModule],
  controllers: [AppController],
  providers: [AppService],
})
export class AppModule {}
