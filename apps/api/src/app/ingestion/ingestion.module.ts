import { Module } from '@nestjs/common';
import { UgcWorkflowModule } from '../ugc-workflow/ugc-workflow.module';
import { IngestionController } from './ingestion.controller';
import { IngestionService } from './ingestion.service';
import { InstagramGraphHashtagFetcherService } from './instagram-graph-hashtag-fetcher.service';
import { INSTAGRAM_HASHTAG_FETCHER } from './instagram-hashtag-fetcher';

@Module({
  imports: [UgcWorkflowModule],
  controllers: [IngestionController],
  providers: [
    IngestionService,
    InstagramGraphHashtagFetcherService,
    {
      provide: INSTAGRAM_HASHTAG_FETCHER,
      useExisting: InstagramGraphHashtagFetcherService,
    },
  ],
  exports: [IngestionService],
})
export class IngestionModule {}
