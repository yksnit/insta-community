import axios from 'axios';
import { InstagramGraphHashtagFetcherService } from './instagram-graph-hashtag-fetcher.service';

jest.mock('axios');

const mockedAxios = axios as jest.Mocked<typeof axios>;

describe('InstagramGraphHashtagFetcherService', () => {
  const originalEnv = process.env;

  beforeEach(() => {
    jest.resetAllMocks();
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
});
