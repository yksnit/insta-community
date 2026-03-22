import React from 'react';
import { fireEvent, render, screen } from '@testing-library/react';
import PostsPage from '../src/app/posts/page';

function jsonResponse(body: unknown, status = 200): Response {
  return {
    ok: status >= 200 && status < 300,
    status,
    json: async () => body,
    text: async () => JSON.stringify(body),
  } as Response;
}

describe('Posts Debug Page', () => {
  const originalFetch = globalThis.fetch;

  beforeEach(() => {
    globalThis.fetch = jest.fn((input: RequestInfo | URL) => {
      const rawUrl =
        typeof input === 'string'
          ? input
          : input instanceof URL
            ? input.toString()
            : input.url;
      const url = new URL(rawUrl);
      const after = url.searchParams.get('after');

      if (after === 'cursor-1') {
        return Promise.resolve(
          jsonResponse({
            hashtag: '#abudhabi',
            limit: 1,
            count: 1,
            fetchedAt: '2026-03-14T01:00:00.000Z',
            nextCursor: null,
            posts: [
              {
                sourcePostUrl: 'https://instagram.com/p/SECOND222',
                creatorHandle: 'creator2',
                caption: 'Second post',
              },
            ],
          }),
        );
      }

      return Promise.resolve(
        jsonResponse({
          hashtag: '#abudhabi',
          limit: 1,
          count: 1,
          fetchedAt: '2026-03-14T00:00:00.000Z',
          nextCursor: 'cursor-1',
          posts: [
            {
              sourcePostUrl: 'https://instagram.com/p/FIRST111',
              creatorHandle: 'creator1',
              caption: 'First post',
            },
          ],
        }),
      );
    }) as typeof fetch;
  });

  afterEach(() => {
    jest.restoreAllMocks();
    globalThis.fetch = originalFetch;
  });

  it('loads one post first and fetches the next post on button click', async () => {
    render(<PostsPage />);

    await screen.findByText('Count: 1');
    expect(screen.getByText('https://instagram.com/p/FIRST111')).toBeTruthy();

    const fetchMoreButton = screen.getByRole('button', {
      name: 'Fetch next post',
    });

    fireEvent.click(fetchMoreButton);

    await screen.findByText('Count: 2');
    expect(screen.getByText('https://instagram.com/p/SECOND222')).toBeTruthy();

    expect(globalThis.fetch).toHaveBeenNthCalledWith(
      1,
      expect.stringContaining('limit=1'),
    );
    expect(globalThis.fetch).toHaveBeenNthCalledWith(
      2,
      expect.stringContaining('after=cursor-1'),
    );
  });
});
