import { Injectable, Logger } from '@nestjs/common';
import axios from 'axios';
import type {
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
  private warnedForMissingCredentials = false;

  async fetchByHashtag(
    hashtag: string,
    limit: number,
  ): Promise<HashtagMediaCandidate[]> {
    if (!this.userId || !this.accessToken) {
      if (!this.warnedForMissingCredentials) {
        this.warnedForMissingCredentials = true;
        this.logger.warn(
          'Instagram credentials are missing. Set INSTAGRAM_USER_ID and INSTAGRAM_ACCESS_TOKEN to enable ingestion.',
        );
      }
      return [];
    }

    const normalizedHashtag = hashtag.replace(/^#+/, '').trim().toLowerCase();
    if (!normalizedHashtag) {
      return [];
    }

    const hashtagId = await this.lookupHashtagId(normalizedHashtag);
    if (!hashtagId) {
      return [];
    }

    const response = await axios.get<RecentMediaResponse>(
      `${this.baseUrl}/${hashtagId}/recent_media`,
      {
        params: {
          user_id: this.userId,
          fields: 'id,caption,permalink,username',
          limit,
          access_token: this.accessToken,
        },
      },
    );

    const rows = response.data.data ?? [];
    return rows.flatMap((row) => {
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
  }

  private async lookupHashtagId(hashtag: string): Promise<string | null> {
    const response = await axios.get<HashtagSearchResponse>(
      `${this.baseUrl}/ig_hashtag_search`,
      {
        params: {
          user_id: this.userId,
          q: hashtag,
          access_token: this.accessToken,
        },
      },
    );

    const hashtagId = response.data.data?.[0]?.id;
    return typeof hashtagId === 'string' && hashtagId.length > 0
      ? hashtagId
      : null;
  }
}
