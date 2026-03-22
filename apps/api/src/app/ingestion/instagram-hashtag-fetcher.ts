export interface HashtagMediaCandidate {
  sourcePostUrl: string;
  creatorHandle: string;
  caption?: string | null;
}

export interface HashtagFetchResult {
  posts: HashtagMediaCandidate[];
  nextCursor: string | null;
}

export interface InstagramHashtagFetcher {
  fetchByHashtag(
    hashtag: string,
    limit: number,
    after?: string,
  ): Promise<HashtagFetchResult>;
}

export const INSTAGRAM_HASHTAG_FETCHER = Symbol('INSTAGRAM_HASHTAG_FETCHER');
