import { Controller, Get, Post, Query } from '@nestjs/common';
import { PublishJobsService } from './publish-jobs.service';

@Controller('publish-jobs')
export class PublishJobsController {
  constructor(private readonly publishJobsService: PublishJobsService) {}

  @Get()
  listJobs(@Query('limit') limit?: string) {
    const parsedLimit = Number(limit);
    if (Number.isFinite(parsedLimit) && parsedLimit > 0) {
      return this.publishJobsService.listJobs(parsedLimit);
    }
    return this.publishJobsService.listJobs();
  }

  @Post('process-now')
  processNow() {
    return this.publishJobsService.processNow();
  }
}
