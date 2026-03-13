import { Module } from '@nestjs/common';
import { PublishJobsController } from './publish-jobs.controller';
import { PublishJobsService } from './publish-jobs.service';

@Module({
  controllers: [PublishJobsController],
  providers: [PublishJobsService],
  exports: [PublishJobsService],
})
export class PublishJobsModule {}
