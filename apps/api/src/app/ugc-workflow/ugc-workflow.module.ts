import { Module } from '@nestjs/common';
import { CandidatesController } from './candidates.controller';
import { PermissionsController } from './permissions.controller';
import { UgcWorkflowService } from './ugc-workflow.service';

@Module({
  controllers: [CandidatesController, PermissionsController],
  providers: [UgcWorkflowService],
  exports: [UgcWorkflowService],
})
export class UgcWorkflowModule {}
