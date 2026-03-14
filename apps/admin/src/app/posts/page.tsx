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

  const loadPosts = async () => {
    setIsLoading(true);
    setError(null);

    try {
      const response = await fetch(
        `${apiUrl}/ingestion/posts?hashtag=abudhabi&limit=10`,
      );

      if (!response.ok) {
        const message = await response.text();
        throw new Error(message || 'Failed to fetch debug posts.');
      }

      const nextData = (await response.json()) as DebugHashtagPostsResult;
      setData(nextData);
    } catch (caughtError) {
      const message =
        caughtError instanceof Error ? caughtError.message : 'Unknown error';
      setError(message);
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    void loadPosts();
  }, []);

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
              className="rounded-lg border border-cyan-300/50 bg-cyan-500/10 px-4 py-2 text-sm font-medium text-cyan-200 transition hover:bg-cyan-500/20"
            >
              Refresh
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
              <span>Limit: {data?.limit ?? 10}</span>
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
