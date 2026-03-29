import {
  ConflictException,
  Inject,
  Injectable,
  Logger,
  OnModuleDestroy,
  OnModuleInit,
} from '@nestjs/common';
import axios from 'axios';
import { IngestionRunStatus } from '@prisma/client';
import type {
  DebugHashtagPostsResult,
  IngestionProcessResult,
  IngestionRunItem,
} from '@nx-bootstrap/shared-types';
import { PrismaService } from '../prisma/prisma.service';
import { UgcWorkflowService } from '../ugc-workflow/ugc-workflow.service';
import {
  INSTAGRAM_HASHTAG_FETCHER,
  type InstagramHashtagFetcher,
} from './instagram-hashtag-fetcher';

@Injectable()
export class IngestionService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(IngestionService.name);
  private ingestionTimer: NodeJS.Timeout | null = null;
  private isProcessing = false;

  private readonly enabled = this.parseBoolean(
    process.env.INGESTION_ENABLED,
    true,
  );
  private readonly hashtags = this.parseHashtags(process.env.INGESTION_HASHTAGS);
  private readonly batchSize = this.parsePositiveNumber(
    process.env.INGESTION_BATCH_SIZE,
    20,
  );
  private readonly pollMs = this.parsePositiveNumber(
    process.env.INGESTION_POLL_MS,
    60_000,
  );

  constructor(
    private readonly prisma: PrismaService,
    private readonly workflowService: UgcWorkflowService,
    @Inject(INSTAGRAM_HASHTAG_FETCHER)
    private readonly hashtagFetcher: InstagramHashtagFetcher,
  ) {}

  onModuleInit() {
    if (!this.enabled) {
      this.logger.log('Ingestion worker is disabled via INGESTION_ENABLED.');
      return;
    }

    if (this.hashtags.length === 0) {
      this.logger.warn(
        'Ingestion worker is enabled but no hashtags are configured in INGESTION_HASHTAGS.',
      );
      return;
    }

    this.ingestionTimer = setInterval(() => {
      void this.processNow();
    }, this.pollMs);

    void this.processNow();
  }

  onModuleDestroy() {
    if (this.ingestionTimer) {
      clearInterval(this.ingestionTimer);
      this.ingestionTimer = null;
    }
  }

  async processNow(): Promise<IngestionProcessResult> {
    if (!this.enabled || this.hashtags.length === 0) {
      return this.skippedResult();
    }

    if (this.isProcessing) {
      return this.skippedResult();
    }

    this.isProcessing = true;
    const startedAt = new Date();

    const run = await this.prisma.ingestionRun.create({
      data: {
        status: IngestionRunStatus.STARTED,
        hashtags: this.hashtags,
      },
    });

    const seenUrls = new Set<string>();
    let fetchedCount = 0;
    let insertedCount = 0;
    let duplicateCount = 0;
    let invalidCount = 0;
    let failedCount = 0;

    try {
      for (const hashtag of this.hashtags) {
        let media;
        try {
          media = await this.hashtagFetcher.fetchByHashtag(
            hashtag,
            this.batchSize,
          );
        } catch (error) {
          failedCount += 1;
          this.logger.warn(
            `Failed to fetch hashtag #${hashtag}: ${this.errorMessage(error)}`,
          );
          continue;
        }

        fetchedCount += media.posts.length;

        for (const post of media.posts) {
          const normalizedUrl = this.normalizeUrl(post.sourcePostUrl);
          if (!normalizedUrl) {
            invalidCount += 1;
            continue;
          }

          if (seenUrls.has(normalizedUrl)) {
            duplicateCount += 1;
            continue;
          }
          seenUrls.add(normalizedUrl);

          try {
            await this.workflowService.createCandidate({
              sourcePostUrl: normalizedUrl,
              creatorHandle: post.creatorHandle,
              matchedHashtag: `#${hashtag}`,
              caption: post.caption ?? undefined,
            });
            insertedCount += 1;
          } catch (error) {
            if (error instanceof ConflictException) {
              duplicateCount += 1;
              continue;
            }

            failedCount += 1;
            this.logger.warn(
              `Failed to ingest ${normalizedUrl}: ${this.errorMessage(error)}`,
            );
          }
        }
      }

      const completedAt = new Date();
      await this.prisma.ingestionRun.update({
        where: { id: run.id },
        data: {
          status: IngestionRunStatus.COMPLETED,
          completedAt,
          errorMessage: null,
          fetchedCount,
          insertedCount,
          duplicateCount,
          invalidCount,
          failedCount,
        },
      });

      return {
        runId: run.id,
        status: 'COMPLETED',
        hashtags: this.hashtags,
        fetchedCount,
        insertedCount,
        duplicateCount,
        invalidCount,
        failedCount,
        startedAt: startedAt.toISOString(),
        completedAt: completedAt.toISOString(),
        errorMessage: null,
      };
    } catch (error) {
      const failedAt = new Date();
      const errorMessage = this.errorMessage(error);

      await this.prisma.ingestionRun.update({
        where: { id: run.id },
        data: {
          status: IngestionRunStatus.FAILED,
          failedAt,
          errorMessage,
          fetchedCount,
          insertedCount,
          duplicateCount,
          invalidCount,
          failedCount,
        },
      });

      this.logger.error(`Ingestion run ${run.id} failed: ${errorMessage}`);
      return {
        runId: run.id,
        status: 'FAILED',
        hashtags: this.hashtags,
        fetchedCount,
        insertedCount,
        duplicateCount,
        invalidCount,
        failedCount,
        startedAt: startedAt.toISOString(),
        completedAt: null,
        errorMessage,
      };
    } finally {
      this.isProcessing = false;
    }
  }

  async listRuns(limit = 20): Promise<IngestionRunItem[]> {
    const safeLimit =
      Number.isFinite(limit) && limit > 0 ? Math.min(limit, 200) : 20;

    const runs = await this.prisma.ingestionRun.findMany({
      orderBy: { startedAt: 'desc' },
      take: safeLimit,
    });

    return runs.map((run) => ({
      runId: run.id,
      status: run.status,
      hashtags: run.hashtags,
      fetchedCount: run.fetchedCount,
      insertedCount: run.insertedCount,
      duplicateCount: run.duplicateCount,
      invalidCount: run.invalidCount,
      failedCount: run.failedCount,
      startedAt: run.startedAt.toISOString(),
      completedAt: run.completedAt?.toISOString() ?? null,
      errorMessage: run.errorMessage,
    }));
  }

  async fetchDebugPosts(
    rawHashtag = 'abudhabi',
    rawLimit = 10,
    rawAfter?: string,
  ): Promise<DebugHashtagPostsResult> {
    const hashtag = this.normalizeHashtag(rawHashtag);
    const limit = this.normalizeLimit(rawLimit, 10, 1, 50);
    const after =
      typeof rawAfter === 'string' && rawAfter.trim().length > 0
        ? rawAfter.trim()
        : undefined;
    const result = await this.hashtagFetcher.fetchByHashtag(hashtag, limit, after);

    return {
      hashtag: `#${hashtag}`,
      limit,
      count: result.posts.length,
      nextCursor: result.nextCursor,
      fetchedAt: new Date().toISOString(),
      posts: result.posts.map((post) => ({
        sourcePostUrl: post.sourcePostUrl,
        creatorHandle: post.creatorHandle,
        caption: post.caption ?? null,
      })),
    };
  }

  private skippedResult(): IngestionProcessResult {
    return {
      runId: null,
      status: 'SKIPPED',
      hashtags: this.hashtags,
      fetchedCount: 0,
      insertedCount: 0,
      duplicateCount: 0,
      invalidCount: 0,
      failedCount: 0,
      startedAt: new Date().toISOString(),
      completedAt: null,
      errorMessage: null,
    };
  }

  private parseHashtags(rawHashtags: string | undefined): string[] {
    const normalized = (rawHashtags ?? '#abudhabi')
      .split(',')
      .map((value) => value.trim().replace(/^#+/, '').toLowerCase())
      .filter((value) => value.length > 0);
    return [...new Set(normalized)];
  }

  private normalizeHashtag(rawHashtag: string): string {
    const value = rawHashtag.trim().replace(/^#+/, '').toLowerCase();
    return value.length > 0 ? value : 'abudhabi';
  }

  private normalizeLimit(
    value: number,
    fallback: number,
    min: number,
    max: number,
  ): number {
    if (!Number.isFinite(value)) {
      return fallback;
    }
    const normalized = Math.floor(value);
    return Math.max(min, Math.min(max, normalized));
  }

  private parsePositiveNumber(
    value: string | undefined,
    fallback: number,
  ): number {
    const parsed = Number(value);
    if (!Number.isFinite(parsed) || parsed <= 0) {
      return fallback;
    }
    return Math.floor(parsed);
  }

  private parseBoolean(value: string | undefined, fallback: boolean): boolean {
    if (typeof value !== 'string') {
      return fallback;
    }
    const normalized = value.trim().toLowerCase();
    if (['true', '1', 'yes', 'on'].includes(normalized)) {
      return true;
    }
    if (['false', '0', 'no', 'off'].includes(normalized)) {
      return false;
    }
    return fallback;
  }

  private normalizeUrl(rawValue: string | undefined): string | null {
    if (typeof rawValue !== 'string' || rawValue.trim().length === 0) {
      return null;
    }

    try {
      return new URL(rawValue).toString();
    } catch {
      return null;
    }
  }

  private errorMessage(error: unknown): string {
    if (axios.isAxiosError(error)) {
      const graphApiError = this.extractGraphApiError(error.response?.data);
      if (graphApiError) {
        return graphApiError;
      }
      return error.message;
    }

    if (error instanceof Error) {
      return error.message;
    }
    return 'Unknown error';
  }

  private extractGraphApiError(data: unknown): string | null {
    if (!data || typeof data !== 'object') {
      return null;
    }

    const rawError = (data as { error?: unknown }).error;
    if (!rawError || typeof rawError !== 'object') {
      return null;
    }

    const details = rawError as {
      message?: unknown;
      code?: unknown;
      error_subcode?: unknown;
    };

    const message =
      typeof details.message === 'string' ? details.message : undefined;
    const code = typeof details.code === 'number' ? details.code : undefined;
    const subcode =
      typeof details.error_subcode === 'number'
        ? details.error_subcode
        : undefined;

    if (!message && typeof code === 'undefined' && typeof subcode === 'undefined') {
      return null;
    }

    const codeParts = [
      typeof code === 'number' ? `code=${code}` : null,
      typeof subcode === 'number' ? `subcode=${subcode}` : null,
    ].filter((value): value is string => Boolean(value));
    const suffix = codeParts.length > 0 ? ` (${codeParts.join(', ')})` : '';

    return `${message ?? 'Graph API error'}${suffix}`;
  }
}
