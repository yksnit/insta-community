import { Injectable, Logger } from '@nestjs/common';
import axios from 'axios';
import type {
  HashtagFetchResult,
  HashtagMediaCandidate,
  InstagramHashtagFetcher,
} from './instagram-hashtag-fetcher';

type HashtagSearchResponse = {
  data?: Array<{ id?: string }>;
};

type RecentMediaResponse = {
  data?: Array<{
    permalink?: string;
    caption?: string;
    username?: string;
  }>;
  paging?: {
    cursors?: {
      after?: string;
    };
  };
};

type GraphApiError = {
  message?: string;
  code?: number;
  is_transient?: boolean;
};

@Injectable()
export class InstagramGraphHashtagFetcherService
  implements InstagramHashtagFetcher
{
  private readonly logger = new Logger(InstagramGraphHashtagFetcherService.name);
  private readonly baseUrl =
    process.env.INSTAGRAM_GRAPH_BASE_URL ?? 'https://graph.facebook.com/v22.0';
  private readonly userId = process.env.INSTAGRAM_USER_ID?.trim() ?? '';
  private readonly accessToken =
    process.env.INSTAGRAM_ACCESS_TOKEN?.trim() ?? '';
  private readonly retryBaseMs = this.parsePositiveNumber(
    process.env.INSTAGRAM_GRAPH_RETRY_BASE_MS,
    2_000,
  );
  private readonly retryMaxAttempts = this.parsePositiveNumber(
    process.env.INSTAGRAM_GRAPH_RETRY_MAX_ATTEMPTS,
    3,
  );
  private readonly hashtagIdCache = new Map<string, string>();
  private warnedForMissingCredentials = false;

  async fetchByHashtag(
    hashtag: string,
    limit: number,
    after?: string,
  ): Promise<HashtagFetchResult> {
    if (!this.userId || !this.accessToken) {
      if (!this.warnedForMissingCredentials) {
        this.warnedForMissingCredentials = true;
        this.logger.warn(
          'Instagram credentials are missing. Set INSTAGRAM_USER_ID and INSTAGRAM_ACCESS_TOKEN to enable ingestion.',
        );
      }
      return { posts: [], nextCursor: null };
    }

    const normalizedHashtag = hashtag.replace(/^#+/, '').trim().toLowerCase();
    if (!normalizedHashtag) {
      return { posts: [], nextCursor: null };
    }

    const hashtagId = await this.lookupHashtagId(normalizedHashtag);
    if (!hashtagId) {
      return { posts: [], nextCursor: null };
    }

    const response = await this.requestWithRetry(
      () =>
        axios.get<RecentMediaResponse>(`${this.baseUrl}/${hashtagId}/recent_media`, {
          params: {
            user_id: this.userId,
            fields: 'id,caption,permalink',
            limit,
            ...(after ? { after } : {}),
            access_token: this.accessToken,
          },
        }),
      `recent_media #${normalizedHashtag}`,
    );

    const rows = response.data.data ?? [];
    const posts = rows.flatMap((row) => {
      const permalink = row.permalink?.trim();
      if (!permalink) {
        return [];
      }

      const creatorHandle = row.username?.trim() || 'unknown';
      return [
        {
          sourcePostUrl: permalink,
          creatorHandle,
          caption: row.caption ?? null,
        },
      ];
    });
    const nextCursor = response.data.paging?.cursors?.after ?? null;
    return { posts, nextCursor };
  }

  private async lookupHashtagId(hashtag: string): Promise<string | null> {
    const cachedId = this.hashtagIdCache.get(hashtag);
    if (cachedId) {
      return cachedId;
    }

    const response = await this.requestWithRetry(
      () =>
        axios.get<HashtagSearchResponse>(`${this.baseUrl}/ig_hashtag_search`, {
          params: {
            user_id: this.userId,
            q: hashtag,
            access_token: this.accessToken,
          },
        }),
      `ig_hashtag_search #${hashtag}`,
    );

    const hashtagId = response.data.data?.[0]?.id;
    if (typeof hashtagId === 'string' && hashtagId.length > 0) {
      this.hashtagIdCache.set(hashtag, hashtagId);
      return hashtagId;
    }

    return null;
  }

  private async requestWithRetry<T>(
    request: () => Promise<T>,
    operation: string,
  ): Promise<T> {
    let attempt = 1;
    for (;;) {
      try {
        return await request();
      } catch (error) {
        if (!this.shouldRetry(error, attempt)) {
          throw error;
        }

        const waitMs = this.retryBaseMs * 2 ** (attempt - 1);
        this.logger.warn(
          `Transient Instagram API error during ${operation} (attempt ${attempt}/${this.retryMaxAttempts}): ${this.errorMessage(error)}. Retrying in ${waitMs}ms.`,
        );
        attempt += 1;
        await this.sleep(waitMs);
      }
    }
  }

  private shouldRetry(error: unknown, attempt: number): boolean {
    if (attempt >= this.retryMaxAttempts) {
      return false;
    }

    if (!axios.isAxiosError(error)) {
      return false;
    }

    const graphError = this.extractGraphApiError(error.response?.data);
    if (!graphError) {
      return false;
    }

    return graphError.code === 4 || graphError.is_transient === true;
  }

  private extractGraphApiError(data: unknown): GraphApiError | null {
    if (!data || typeof data !== 'object') {
      return null;
    }

    const rawError = (data as { error?: unknown }).error;
    if (!rawError || typeof rawError !== 'object') {
      return null;
    }

    const graphError = rawError as GraphApiError;
    const hasMessage = typeof graphError.message === 'string';
    const hasCode = typeof graphError.code === 'number';
    const hasTransient = typeof graphError.is_transient === 'boolean';
    if (!hasMessage && !hasCode && !hasTransient) {
      return null;
    }

    return graphError;
  }

  private errorMessage(error: unknown): string {
    if (axios.isAxiosError(error)) {
      const graphError = this.extractGraphApiError(error.response?.data);
      if (graphError?.message) {
        return graphError.message;
      }
      return error.message;
    }

    if (error instanceof Error) {
      return error.message;
    }

    return 'Unknown error';
  }

  private parsePositiveNumber(value: string | undefined, fallback: number): number {
    const parsed = Number(value);
    if (!Number.isFinite(parsed) || parsed <= 0) {
      return fallback;
    }
    return Math.floor(parsed);
  }

  private sleep(ms: number): Promise<void> {
    return new Promise((resolve) => setTimeout(resolve, ms));
  }
}
