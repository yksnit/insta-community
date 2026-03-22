import { Controller, Get, Post, Query } from '@nestjs/common';
import { IngestionService } from './ingestion.service';

@Controller('ingestion')
export class IngestionController {
  constructor(private readonly ingestionService: IngestionService) {}

  @Post('process-now')
  processNow() {
    return this.ingestionService.processNow();
  }

  @Get('runs')
  listRuns(@Query('limit') limit?: string) {
    const parsedLimit = Number(limit);
    if (Number.isFinite(parsedLimit) && parsedLimit > 0) {
      return this.ingestionService.listRuns(parsedLimit);
    }

    return this.ingestionService.listRuns();
  }

  @Get('posts')
  fetchPosts(
    @Query('hashtag') hashtag?: string,
    @Query('limit') limit?: string,
    @Query('after') after?: string,
  ) {
    return this.ingestionService.fetchDebugPosts(
      hashtag ?? 'abudhabi',
      Number(limit ?? '1'),
      after,
    );
  }
}
