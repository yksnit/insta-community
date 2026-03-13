import { Body, Controller, Post } from '@nestjs/common';
import type { CreateCandidateDto } from './dto/create-candidate.dto';
import { UgcWorkflowService } from './ugc-workflow.service';

@Controller('candidates')
export class CandidatesController {
  constructor(private readonly workflowService: UgcWorkflowService) {}

  @Post()
  createCandidate(@Body() body: CreateCandidateDto) {
    return this.workflowService.createCandidate(body);
  }
}
