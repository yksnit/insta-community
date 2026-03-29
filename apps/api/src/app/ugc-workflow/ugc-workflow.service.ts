import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { PermissionStatus, Prisma, PublishJobStatus } from '@prisma/client';
import type {
  PermissionMediaPreview,
  PermissionQueueItem,
} from '@nx-bootstrap/shared-types';
import { PrismaService } from '../prisma/prisma.service';
import type { ApprovePermissionDto } from './dto/approve-permission.dto';
import type { CreateCandidateDto } from './dto/create-candidate.dto';
import type { RejectPermissionDto } from './dto/reject-permission.dto';
import type { RequestPermissionDto } from './dto/request-permission.dto';

type PrismaExecutor = PrismaService | Prisma.TransactionClient;
type PermissionWithRelations = Prisma.PermissionGetPayload<{
  include: {
    post: {
      include: {
        creator: true;
      };
    };
  };
}>;

@Injectable()
export class UgcWorkflowService {
  constructor(private readonly prisma: PrismaService) {}

  async createCandidate(input: CreateCandidateDto): Promise<PermissionQueueItem> {
    const sourcePostUrl = this.normalizeUrl(input.sourcePostUrl);
    const creatorHandle = this.normalizeHandle(input.creatorHandle);
    const matchedHashtag = this.normalizeHashtag(input.matchedHashtag);
    const caption = this.normalizeOptional(input.caption);

    const existingPost = await this.prisma.post.findUnique({
      where: { sourcePostUrl },
      select: { id: true },
    });

    if (existingPost) {
      throw new ConflictException('Candidate already exists for this source URL.');
    }

    return this.prisma.$transaction(async (tx) => {
      const creator = await tx.creator.upsert({
        where: { handle: creatorHandle },
        update: {},
        create: { handle: creatorHandle },
      });

      const post = await tx.post.create({
        data: {
          sourcePostUrl,
          matchedHashtag,
          caption,
          creatorId: creator.id,
        },
      });

      const permission = await tx.permission.create({
        data: {
          postId: post.id,
          status: PermissionStatus.DISCOVERED,
        },
      });

      await tx.auditLog.create({
        data: {
          action: 'CANDIDATE_DISCOVERED',
          postId: post.id,
          permissionId: permission.id,
          metadata: {
            sourcePostUrl,
            creatorHandle,
            matchedHashtag,
          },
        },
      });

      const hydrated = await this.findPermissionById(permission.id, tx);
      return this.toQueueItem(hydrated);
    });
  }

  async listPending(): Promise<PermissionQueueItem[]> {
    const permissions = await this.prisma.permission.findMany({
      where: {
        status: {
          in: [
            PermissionStatus.DISCOVERED,
            PermissionStatus.PERMISSION_REQUESTED,
          ],
        },
      },
      include: {
        post: {
          include: {
            creator: true,
          },
        },
      },
      orderBy: {
        createdAt: 'desc',
      },
    });

    return permissions.map((permission) => this.toQueueItem(permission));
  }

  async listApprovedReady(): Promise<PermissionQueueItem[]> {
    const permissions = await this.prisma.permission.findMany({
      where: {
        status: PermissionStatus.APPROVED,
      },
      include: {
        post: {
          include: {
            creator: true,
          },
        },
      },
      orderBy: {
        approvedAt: 'asc',
      },
    });

    return permissions.map((permission) => this.toQueueItem(permission));
  }

  async requestPermission(
    permissionId: string,
    input: RequestPermissionDto,
  ): Promise<PermissionQueueItem> {
    return this.prisma.$transaction(async (tx) => {
      const permission = await this.findPermissionById(permissionId, tx);
      if (permission.status !== PermissionStatus.DISCOVERED) {
        throw new BadRequestException(
          'Permission can be requested only from DISCOVERED status.',
        );
      }

      const next = await tx.permission.update({
        where: { id: permission.id },
        data: {
          status: PermissionStatus.PERMISSION_REQUESTED,
          requestMessage: this.normalizeOptional(input.requestMessage),
          requestedAt: new Date(),
        },
        include: {
          post: {
            include: {
              creator: true,
            },
          },
        },
      });

      await tx.auditLog.create({
        data: {
          action: 'PERMISSION_REQUESTED',
          postId: permission.postId,
          permissionId: permission.id,
          metadata: {
            requestMessage: next.requestMessage,
          },
        },
      });

      return this.toQueueItem(next);
    });
  }

  async approvePermission(
    permissionId: string,
    input: ApprovePermissionDto,
  ): Promise<PermissionQueueItem> {
    const consentProofText = this.requireNonEmpty(
      input.consentProofText,
      'consentProofText',
    );

    return this.prisma.$transaction(async (tx) => {
      const permission = await this.findPermissionById(permissionId, tx);
      if (permission.status !== PermissionStatus.PERMISSION_REQUESTED) {
        throw new BadRequestException(
          'Permission can be approved only from PERMISSION_REQUESTED status.',
        );
      }

      const now = new Date();
      const next = await tx.permission.update({
        where: { id: permission.id },
        data: {
          status: PermissionStatus.APPROVED,
          approvedAt: now,
          consentProofText,
          consentProofCapturedAt: now,
        },
        include: {
          post: {
            include: {
              creator: true,
            },
          },
        },
      });

      await tx.auditLog.create({
        data: {
          action: 'PERMISSION_APPROVED',
          postId: permission.postId,
          permissionId: permission.id,
          metadata: {
            consentProofText,
          },
        },
      });

      const publishJob = await tx.publishJob.create({
        data: {
          permissionId: permission.id,
          status: PublishJobStatus.QUEUED,
          scheduledFor: now,
        },
      });

      await tx.auditLog.create({
        data: {
          action: 'PUBLISH_JOB_QUEUED',
          postId: permission.postId,
          permissionId: permission.id,
          metadata: {
            publishJobId: publishJob.id,
            scheduledFor: publishJob.scheduledFor.toISOString(),
          },
        },
      });

      return this.toQueueItem(next);
    });
  }

  async rejectPermission(
    permissionId: string,
    input: RejectPermissionDto,
  ): Promise<PermissionQueueItem> {
    return this.prisma.$transaction(async (tx) => {
      const permission = await this.findPermissionById(permissionId, tx);
      if (
        permission.status !== PermissionStatus.DISCOVERED &&
        permission.status !== PermissionStatus.PERMISSION_REQUESTED
      ) {
        throw new BadRequestException(
          'Permission can be rejected only from DISCOVERED or PERMISSION_REQUESTED status.',
        );
      }

      const next = await tx.permission.update({
        where: { id: permission.id },
        data: {
          status: PermissionStatus.REJECTED,
          rejectedAt: new Date(),
          rejectionReason: this.normalizeOptional(input.reason),
        },
        include: {
          post: {
            include: {
              creator: true,
            },
          },
        },
      });

      await tx.auditLog.create({
        data: {
          action: 'PERMISSION_REJECTED',
          postId: permission.postId,
          permissionId: permission.id,
          metadata: {
            reason: next.rejectionReason,
          },
        },
      });

      return this.toQueueItem(next);
    });
  }

  async getPermissionMedia(
    permissionId: string,
  ): Promise<PermissionMediaPreview> {
    const permission = await this.findPermissionById(permissionId);

    return {
      permissionId: permission.id,
      sourcePostUrl: permission.post.sourcePostUrl,
      creatorHandle: permission.post.creator.handle,
      caption: permission.post.caption,
      embedUrl: this.buildInstagramEmbedUrl(permission.post.sourcePostUrl),
    };
  }

  private async findPermissionById(
    permissionId: string,
    db: PrismaExecutor = this.prisma,
  ): Promise<PermissionWithRelations> {
    const permission = await db.permission.findUnique({
      where: { id: permissionId },
      include: {
        post: {
          include: {
            creator: true,
          },
        },
      },
    });

    if (!permission) {
      throw new NotFoundException(`Permission ${permissionId} was not found.`);
    }

    return permission;
  }

  private toQueueItem(permission: PermissionWithRelations): PermissionQueueItem {
    return {
      permissionId: permission.id,
      status: permission.status,
      sourcePostUrl: permission.post.sourcePostUrl,
      matchedHashtag: permission.post.matchedHashtag,
      caption: permission.post.caption,
      creatorHandle: permission.post.creator.handle,
      discoveredAt: permission.post.discoveredAt.toISOString(),
      requestedAt: permission.requestedAt?.toISOString() ?? null,
      approvedAt: permission.approvedAt?.toISOString() ?? null,
      rejectedAt: permission.rejectedAt?.toISOString() ?? null,
      requestMessage: permission.requestMessage,
      consentProofText: permission.consentProofText,
      rejectionReason: permission.rejectionReason,
      publishedAt: permission.publishedAt?.toISOString() ?? null,
      publishedPostUrl: permission.publishedPostUrl,
    };
  }

  private buildInstagramEmbedUrl(sourcePostUrl: string): string | null {
    try {
      const parsedUrl = new URL(sourcePostUrl);
      const hostname = parsedUrl.hostname.toLowerCase();
      const isInstagramHost =
        hostname === 'instagram.com' || hostname.endsWith('.instagram.com');

      if (!isInstagramHost) {
        return null;
      }

      const [pathType, shortcode] = parsedUrl.pathname
        .split('/')
        .filter((segment) => segment.length > 0);

      if (!pathType || !shortcode) {
        return null;
      }

      const normalizedPathType = pathType.toLowerCase();
      if (
        normalizedPathType !== 'p' &&
        normalizedPathType !== 'reel' &&
        normalizedPathType !== 'tv'
      ) {
        return null;
      }

      return `https://www.instagram.com/${normalizedPathType}/${shortcode}/embed`;
    } catch {
      return null;
    }
  }

  private normalizeHandle(rawValue: string | undefined): string {
    const value = this.requireNonEmpty(rawValue, 'creatorHandle');
    return value.replace(/^@+/, '').toLowerCase();
  }

  private normalizeHashtag(rawValue: string | undefined): string {
    const value = this.requireNonEmpty(rawValue, 'matchedHashtag')
      .replace(/^#+/, '')
      .toLowerCase();
    return `#${value}`;
  }

  private normalizeUrl(rawValue: string | undefined): string {
    const value = this.requireNonEmpty(rawValue, 'sourcePostUrl');
    try {
      return new URL(value).toString();
    } catch {
      throw new BadRequestException('sourcePostUrl must be a valid URL.');
    }
  }

  private normalizeOptional(value?: string): string | null {
    if (typeof value !== 'string') {
      return null;
    }

    const trimmed = value.trim();
    return trimmed.length > 0 ? trimmed : null;
  }

  private requireNonEmpty(value: string | undefined, fieldName: string): string {
    if (typeof value !== 'string' || value.trim().length === 0) {
      throw new BadRequestException(`${fieldName} is required.`);
    }
    return value.trim();
  }
}
