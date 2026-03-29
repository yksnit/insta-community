import React from 'react';
import { fireEvent, render, screen } from '@testing-library/react';
import type { PermissionQueueItem } from '@nx-bootstrap/shared-types';
import Page from '../src/app/page';

function jsonResponse(body: unknown, status = 200): Response {
  return {
    ok: status >= 200 && status < 300,
    status,
    json: async () => body,
    text: async () => JSON.stringify(body),
  } as Response;
}

function buildPendingItem(sourcePostUrl: string): PermissionQueueItem {
  return {
    permissionId: 'perm_1',
    status: 'DISCOVERED',
    sourcePostUrl,
    matchedHashtag: '#abudhabi',
    caption: 'A test caption',
    creatorHandle: 'creator_handle',
    discoveredAt: new Date('2026-03-14T00:00:00.000Z').toISOString(),
    requestedAt: null,
    approvedAt: null,
    rejectedAt: null,
    requestMessage: null,
    consentProofText: null,
    rejectionReason: null,
    publishedAt: null,
    publishedPostUrl: null,
  };
}

describe('Page', () => {
  let pendingItems: PermissionQueueItem[];
  const originalFetch = globalThis.fetch;

  beforeEach(() => {
    pendingItems = [];

    globalThis.fetch = jest.fn(
      (input: RequestInfo | URL): Promise<Response> => {
        const url =
          typeof input === 'string'
            ? input
            : input instanceof URL
              ? input.toString()
              : input.url;

        if (url.endsWith('/permissions/pending')) {
          return Promise.resolve(jsonResponse(pendingItems));
        }

        if (url.endsWith('/permissions/approved-ready')) {
          return Promise.resolve(jsonResponse([]));
        }

        if (url.includes('/publish-jobs')) {
          return Promise.resolve(jsonResponse([]));
        }

        if (url.endsWith('/permissions/perm_1/media')) {
          return Promise.resolve(
            jsonResponse({
              permissionId: 'perm_1',
              sourcePostUrl:
                'https://www.instagram.com/p/ABCdef12345/?img_index=1',
              creatorHandle: 'creator_handle',
              caption: 'A test caption',
              embedUrl: 'https://www.instagram.com/p/ABCdef12345/embed',
            }),
          );
        }

        return Promise.resolve(jsonResponse({ message: 'Not found' }, 404));
      },
    ) as typeof fetch;
  });

  afterEach(() => {
    jest.restoreAllMocks();
    globalThis.fetch = originalFetch;
  });

  it('should render successfully', async () => {
    const { baseElement } = render(<Page />);
    expect(baseElement).toBeTruthy();
    await screen.findByText('No candidates waiting for review.');
  });

  it('loads media only after clicking "Show Media" and reuses cached media', async () => {
    pendingItems = [
      buildPendingItem('https://www.instagram.com/p/ABCdef12345/?img_index=1'),
    ];

    render(<Page />);

    const showMediaButton = await screen.findByRole('button', {
      name: 'Show Media',
    });
    expect(showMediaButton).toBeTruthy();
    expect(
      screen.queryByTitle('Instagram preview for @creator_handle'),
    ).toBeNull();

    fireEvent.click(showMediaButton);

    const previewFrame = await screen.findByTitle(
      'Instagram preview for @creator_handle',
    );

    expect(previewFrame).toBeTruthy();
    expect(previewFrame.getAttribute('src')).toBe(
      'https://www.instagram.com/p/ABCdef12345/embed',
    );

    fireEvent.click(screen.getByRole('button', { name: 'Refresh' }));
    await screen.findByTitle('Instagram preview for @creator_handle');

    const mediaCalls = (globalThis.fetch as jest.Mock).mock.calls.filter(
      (call) => {
        const input = call[0] as RequestInfo | URL;
        const url =
          typeof input === 'string'
            ? input
            : input instanceof URL
              ? input.toString()
              : input.url;
        return url.endsWith('/permissions/perm_1/media');
      },
    );

    expect(mediaCalls).toHaveLength(1);
  });
});
