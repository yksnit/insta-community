export interface HashtagMediaCandidate {
  sourcePostUrl: string;
  creatorHandle: string;
  caption?: string | null;
}

export interface InstagramHashtagFetcher {
  fetchByHashtag(
    hashtag: string,
    limit: number,
  ): Promise<HashtagMediaCandidate[]>;
}

export const INSTAGRAM_HASHTAG_FETCHER = Symbol('INSTAGRAM_HASHTAG_FETCHER');
