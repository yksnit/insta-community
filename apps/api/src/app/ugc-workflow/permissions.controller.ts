import { Body, Controller, Get, Param, Post } from '@nestjs/common';
import type { ApprovePermissionDto } from './dto/approve-permission.dto';
import type { RejectPermissionDto } from './dto/reject-permission.dto';
import type { RequestPermissionDto } from './dto/request-permission.dto';
import { UgcWorkflowService } from './ugc-workflow.service';

@Controller('permissions')
export class PermissionsController {
  constructor(private readonly workflowService: UgcWorkflowService) {}

  @Get('pending')
  listPending() {
    return this.workflowService.listPending();
  }

  @Get('approved-ready')
  listApprovedReady() {
    return this.workflowService.listApprovedReady();
  }

  @Get(':id/media')
  getPermissionMedia(@Param('id') permissionId: string) {
    return this.workflowService.getPermissionMedia(permissionId);
  }

  @Post(':id/request')
  requestPermission(
    @Param('id') permissionId: string,
    @Body() body: RequestPermissionDto,
  ) {
    return this.workflowService.requestPermission(permissionId, body);
  }

  @Post(':id/approve')
  approvePermission(
    @Param('id') permissionId: string,
    @Body() body: ApprovePermissionDto,
  ) {
    return this.workflowService.approvePermission(permissionId, body);
  }

  @Post(':id/reject')
  rejectPermission(
    @Param('id') permissionId: string,
    @Body() body: RejectPermissionDto,
  ) {
    return this.workflowService.rejectPermission(permissionId, body);
  }
}
