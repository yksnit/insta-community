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

  it('requests supported recent_media fields only (no username)', async () => {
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
        },
      } as never);

    const service = new InstagramGraphHashtagFetcherService();
    const posts = await service.fetchByHashtag('abudhabi', 10);

    expect(posts).toEqual([
      {
        sourcePostUrl: 'https://www.instagram.com/reel/DV3zbwNjeYd/',
        creatorHandle: 'unknown',
        caption: 'caption',
      },
    ]);

    const recentMediaRequestConfig = mockedAxios.get.mock.calls[1]?.[1] as {
      params: { fields: string };
    };
    expect(recentMediaRequestConfig.params.fields).toBe('id,caption,permalink');
  });
});
