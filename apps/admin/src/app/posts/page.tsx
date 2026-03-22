'use client';

import Link from 'next/link';
import { useEffect, useMemo, useState } from 'react';
import type { DebugHashtagPostsResult } from '@nx-bootstrap/shared-types';

export default function PostsDebugPage() {
  const apiUrl = useMemo(
    () => process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:3333/api',
    [],
  );

  const [data, setData] = useState<DebugHashtagPostsResult | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [isFetchingMore, setIsFetchingMore] = useState(false);

  const loadPosts = async (options?: { after?: string; append?: boolean }) => {
    const append = options?.append ?? false;
    const after = options?.after;

    if (append) {
      setIsFetchingMore(true);
    } else {
      setIsLoading(true);
    }
    setError(null);

    try {
      const params = new URLSearchParams({
        hashtag: 'abudhabi',
        limit: '1',
      });
      if (after) {
        params.set('after', after);
      }

      const response = await fetch(`${apiUrl}/ingestion/posts?${params}`);

      if (!response.ok) {
        const message = await response.text();
        throw new Error(message || 'Failed to fetch debug posts.');
      }

      const nextData = (await response.json()) as DebugHashtagPostsResult;
      setData((currentData) => {
        if (!append || !currentData) {
          return nextData;
        }

        const mergedPosts = [...currentData.posts, ...nextData.posts];
        return {
          ...nextData,
          count: mergedPosts.length,
          posts: mergedPosts,
        };
      });
    } catch (caughtError) {
      const message =
        caughtError instanceof Error ? caughtError.message : 'Unknown error';
      setError(message);
    } finally {
      if (append) {
        setIsFetchingMore(false);
      } else {
        setIsLoading(false);
      }
    }
  };

  useEffect(() => {
    void loadPosts();
  }, [apiUrl]);

  return (
    <main className="min-h-screen bg-slate-950 px-6 py-10 text-slate-100">
      <section className="mx-auto flex w-full max-w-5xl flex-col gap-6">
        <header className="space-y-2">
          <p className="text-xs uppercase tracking-[0.28em] text-cyan-300">
            Debug Route
          </p>
          <h1 className="text-4xl font-semibold tracking-tight">
            {data?.hashtag ?? '#abudhabi'} Posts
          </h1>
          <p className="text-slate-300">
            Latest fetched media for debugging the ingestion token and hashtag
            query.
          </p>
          <div className="flex gap-3 pt-2">
            <button
              type="button"
              onClick={() => {
                void loadPosts();
              }}
              disabled={isLoading || isFetchingMore}
              className="rounded-lg border border-cyan-300/50 bg-cyan-500/10 px-4 py-2 text-sm font-medium text-cyan-200 transition hover:bg-cyan-500/20"
            >
              Refresh
            </button>
            <button
              type="button"
              onClick={() => {
                if (!data?.nextCursor) {
                  return;
                }
                void loadPosts({ after: data.nextCursor, append: true });
              }}
              disabled={isLoading || isFetchingMore || !data?.nextCursor}
              className="rounded-lg border border-emerald-300/50 bg-emerald-500/10 px-4 py-2 text-sm font-medium text-emerald-200 transition hover:bg-emerald-500/20 disabled:cursor-not-allowed disabled:opacity-40"
            >
              {isFetchingMore ? 'Fetching...' : 'Fetch next post'}
            </button>
            <Link
              href="/"
              className="rounded-lg border border-slate-700 bg-slate-900 px-4 py-2 text-sm text-slate-200 transition hover:bg-slate-800"
            >
              Back to Dashboard
            </Link>
          </div>
        </header>

        {isLoading ? (
          <div className="rounded-xl border border-slate-800 bg-slate-900/70 px-4 py-3 text-sm text-slate-300">
            Loading posts...
          </div>
        ) : null}

        {error ? (
          <div className="rounded-xl border border-rose-400/60 bg-rose-500/10 px-4 py-3 text-sm text-rose-200">
            {error}
          </div>
        ) : null}

        {!isLoading && !error ? (
          <div className="rounded-2xl border border-slate-800 bg-slate-900/70 p-4">
            <div className="mb-4 flex flex-wrap items-center gap-4 text-sm text-slate-300">
              <span>Fetched: {data?.fetchedAt ?? '-'}</span>
              <span>Count: {data?.count ?? 0}</span>
              <span>Limit: {data?.limit ?? 1}</span>
            </div>

            <ul className="space-y-3">
              {(data?.posts ?? []).map((post) => (
                <li
                  key={post.sourcePostUrl}
                  className="rounded-xl border border-slate-800 bg-slate-950/70 p-4"
                >
                  <p className="text-sm text-cyan-300">@{post.creatorHandle}</p>
                  <a
                    href={post.sourcePostUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="mt-1 block break-all text-sm text-slate-100 underline underline-offset-2"
                  >
                    {post.sourcePostUrl}
                  </a>
                  {post.caption ? (
                    <p className="mt-2 text-sm text-slate-300">{post.caption}</p>
                  ) : (
                    <p className="mt-2 text-sm text-slate-500">No caption</p>
                  )}
                </li>
              ))}
            </ul>
          </div>
        ) : null}
      </section>
    </main>
  );
}
