import axios from 'axios';
import { InstagramGraphHashtagFetcherService } from './instagram-graph-hashtag-fetcher.service';

jest.mock('axios');

const mockedAxios = axios as jest.Mocked<typeof axios>;

describe('InstagramGraphHashtagFetcherService', () => {
  const originalEnv = process.env;

  beforeEach(() => {
    jest.resetAllMocks();
    mockedAxios.isAxiosError.mockImplementation(
      (value) => Boolean((value as { isAxiosError?: boolean })?.isAxiosError),
    );
    process.env = {
      ...originalEnv,
      INSTAGRAM_GRAPH_BASE_URL: 'https://graph.facebook.com/v25.0',
      INSTAGRAM_USER_ID: '17841444880410657',
      INSTAGRAM_ACCESS_TOKEN: 'test-token',
    };
  });

  afterAll(() => {
    process.env = originalEnv;
  });

  it('returns posts and pagination cursor for recent_media requests', async () => {
    mockedAxios.get
      .mockResolvedValueOnce({
        data: {
          data: [{ id: '17841563092118539' }],
        },
      } as never)
      .mockResolvedValueOnce({
        data: {
          data: [
            {
              permalink: 'https://www.instagram.com/reel/DV3zbwNjeYd/',
              caption: 'caption',
            },
          ],
          paging: {
            cursors: {
              after: 'cursor-after-1',
            },
          },
        },
      } as never);

    const service = new InstagramGraphHashtagFetcherService();
    const result = await service.fetchByHashtag('abudhabi', 1, 'cursor-before-1');

    expect(result).toEqual({
      nextCursor: 'cursor-after-1',
      posts: [
        {
          sourcePostUrl: 'https://www.instagram.com/reel/DV3zbwNjeYd/',
          creatorHandle: 'unknown',
          caption: 'caption',
        },
      ],
    });

    const recentMediaRequestConfig = mockedAxios.get.mock.calls[1]?.[1] as {
      params: { fields: string; limit: number; after: string };
    };
    expect(recentMediaRequestConfig.params.fields).toBe('id,caption,permalink');
    expect(recentMediaRequestConfig.params.limit).toBe(1);
    expect(recentMediaRequestConfig.params.after).toBe('cursor-before-1');
  });

  it('retries transient app rate limit errors and eventually succeeds', async () => {
    process.env.INSTAGRAM_GRAPH_RETRY_BASE_MS = '1';
    mockedAxios.get
      .mockRejectedValueOnce({
        isAxiosError: true,
        message: 'Request failed with status code 400',
        response: {
          data: {
            error: {
              message: '(#4) Application request limit reached',
              code: 4,
              is_transient: true,
            },
          },
        },
      } as never)
      .mockResolvedValueOnce({
        data: {
          data: [{ id: '17841563092118539' }],
        },
      } as never)
      .mockResolvedValueOnce({
        data: {
          data: [
            {
              permalink: 'https://www.instagram.com/reel/DV3zbwNjeYd/',
              caption: 'caption',
            },
          ],
        },
      } as never);

    const service = new InstagramGraphHashtagFetcherService();
    const result = await service.fetchByHashtag('abudhabi', 1);

    expect(result.posts).toHaveLength(1);
    expect(mockedAxios.get).toHaveBeenCalledTimes(3);
    const hashtagLookupCalls = mockedAxios.get.mock.calls.filter((call) =>
      String(call[0]).includes('/ig_hashtag_search'),
    );
    expect(hashtagLookupCalls).toHaveLength(2);
  });

  it('reuses cached hashtag ids to reduce API calls', async () => {
    mockedAxios.get
      .mockResolvedValueOnce({
        data: {
          data: [{ id: '17841563092118539' }],
        },
      } as never)
      .mockResolvedValueOnce({
        data: {
          data: [
            {
              permalink: 'https://www.instagram.com/reel/AAA111/',
            },
          ],
        },
      } as never)
      .mockResolvedValueOnce({
        data: {
          data: [
            {
              permalink: 'https://www.instagram.com/reel/BBB222/',
            },
          ],
        },
      } as never);

    const service = new InstagramGraphHashtagFetcherService();
    await service.fetchByHashtag('abudhabi', 1);
    await service.fetchByHashtag('abudhabi', 1);

    const hashtagLookupCalls = mockedAxios.get.mock.calls.filter((call) =>
      String(call[0]).includes('/ig_hashtag_search'),
    );
    expect(hashtagLookupCalls).toHaveLength(1);
    expect(mockedAxios.get).toHaveBeenCalledTimes(3);
  });
});
