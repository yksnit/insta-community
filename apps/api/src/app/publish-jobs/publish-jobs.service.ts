import { Injectable, Logger, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { PermissionStatus, PublishJobStatus, type Prisma } from '@prisma/client';
import type { PublishJobItem } from '@nx-bootstrap/shared-types';
import { PrismaService } from '../prisma/prisma.service';

type PublishJobWithRelations = Prisma.PublishJobGetPayload<{
  include: {
    permission: {
      include: {
        post: {
          include: {
            creator: true;
          };
        };
      };
    };
  };
}>;

@Injectable()
export class PublishJobsService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(PublishJobsService.name);
  private publishTimer: NodeJS.Timeout | null = null;
  private isProcessing = false;

  constructor(private readonly prisma: PrismaService) {}

  onModuleInit() {
    this.publishTimer = setInterval(() => {
      void this.processDueJobs();
    }, 15000);
    void this.processDueJobs();
  }

  onModuleDestroy() {
    if (this.publishTimer) {
      clearInterval(this.publishTimer);
      this.publishTimer = null;
    }
  }

  async listJobs(limit = 50): Promise<PublishJobItem[]> {
    const jobs = await this.prisma.publishJob.findMany({
      include: {
        permission: {
          include: {
            post: {
              include: {
                creator: true,
              },
            },
          },
        },
      },
      orderBy: {
        createdAt: 'desc',
      },
      take: limit,
    });

    return jobs.map((job) => this.toJobItem(job));
  }

  async processNow(): Promise<{ processed: boolean }> {
    const processed = await this.processDueJobs();
    return { processed };
  }

  private async processDueJobs(): Promise<boolean> {
    if (this.isProcessing) {
      return false;
    }

    this.isProcessing = true;
    try {
      const queuedJob = await this.prisma.publishJob.findFirst({
        where: {
          status: PublishJobStatus.QUEUED,
          scheduledFor: {
            lte: new Date(),
          },
        },
        orderBy: {
          scheduledFor: 'asc',
        },
      });

      if (!queuedJob) {
        return false;
      }

      const transition = await this.prisma.publishJob.updateMany({
        where: {
          id: queuedJob.id,
          status: PublishJobStatus.QUEUED,
        },
        data: {
          status: PublishJobStatus.PROCESSING,
          startedAt: new Date(),
        },
      });

      if (transition.count === 0) {
        return false;
      }

      const processingJob = await this.prisma.publishJob.findUnique({
        where: { id: queuedJob.id },
        include: {
          permission: {
            include: {
              post: {
                include: {
                  creator: true,
                },
              },
            },
          },
        },
      });

      if (!processingJob) {
        return false;
      }

      try {
        const publishedPostUrl = this.publishToInstagramMock(processingJob);
        const completedAt = new Date();

        await this.prisma.$transaction(async (tx) => {
          await tx.publishJob.update({
            where: { id: processingJob.id },
            data: {
              status: PublishJobStatus.PUBLISHED,
              completedAt,
              publishedPostUrl,
              failureReason: null,
              failedAt: null,
            },
          });

          await tx.permission.update({
            where: { id: processingJob.permissionId },
            data: {
              status: PermissionStatus.PUBLISHED,
              publishedAt: completedAt,
              publishedPostUrl,
            },
          });

          await tx.auditLog.create({
            data: {
              action: 'PUBLISH_COMPLETED',
              postId: processingJob.permission.post.id,
              permissionId: processingJob.permissionId,
              metadata: {
                publishJobId: processingJob.id,
                publishedPostUrl,
                completedAt: completedAt.toISOString(),
              },
            },
          });
        });

        this.logger.log(
          `Published permission ${processingJob.permissionId} via job ${processingJob.id}`,
        );
        return true;
      } catch (error) {
        const message =
          error instanceof Error ? error.message : 'Unknown publish error';
        const failedAt = new Date();

        await this.prisma.$transaction(async (tx) => {
          await tx.publishJob.update({
            where: { id: processingJob.id },
            data: {
              status: PublishJobStatus.FAILED,
              failedAt,
              failureReason: message,
            },
          });

          await tx.auditLog.create({
            data: {
              action: 'PUBLISH_FAILED',
              postId: processingJob.permission.post.id,
              permissionId: processingJob.permissionId,
              metadata: {
                publishJobId: processingJob.id,
                failedAt: failedAt.toISOString(),
                failureReason: message,
              },
            },
          });
        });

        this.logger.error(
          `Publish failed for permission ${processingJob.permissionId}: ${message}`,
        );
        return true;
      }
    } finally {
      this.isProcessing = false;
    }
  }

  private publishToInstagramMock(job: PublishJobWithRelations): string {
    const mockId = job.id.slice(-8);
    return `https://instagram.com/p/mock-${mockId}`;
  }

  private toJobItem(job: PublishJobWithRelations): PublishJobItem {
    return {
      publishJobId: job.id,
      permissionId: job.permissionId,
      status: job.status,
      scheduledFor: job.scheduledFor.toISOString(),
      startedAt: job.startedAt?.toISOString() ?? null,
      completedAt: job.completedAt?.toISOString() ?? null,
      failedAt: job.failedAt?.toISOString() ?? null,
      failureReason: job.failureReason,
      publishedPostUrl: job.publishedPostUrl,
      sourcePostUrl: job.permission.post.sourcePostUrl,
      creatorHandle: job.permission.post.creator.handle,
    };
  }
}
