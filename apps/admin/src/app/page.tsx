'use client';

import { FormEvent, useEffect, useMemo, useState } from 'react';
import type {
  CreateCandidateInput,
  PermissionMediaPreview,
  PermissionQueueItem,
  PublishJobItem,
} from '@nx-bootstrap/shared-types';

type TransitionAction = 'request' | 'approve' | 'reject';

const initialForm: CreateCandidateInput = {
  sourcePostUrl: '',
  creatorHandle: '',
  matchedHashtag: '#abudhabi',
  caption: '',
};

function permissionBadge(status: PermissionQueueItem['status']): string {
  switch (status) {
    case 'DISCOVERED':
      return 'bg-slate-800 text-slate-200';
    case 'PERMISSION_REQUESTED':
      return 'bg-amber-300 text-amber-950';
    case 'APPROVED':
      return 'bg-emerald-300 text-emerald-950';
    case 'REJECTED':
      return 'bg-rose-300 text-rose-950';
    case 'PUBLISHED':
      return 'bg-cyan-300 text-cyan-950';
    default:
      return 'bg-slate-800 text-slate-200';
  }
}

function publishBadge(status: PublishJobItem['status']): string {
  switch (status) {
    case 'QUEUED':
      return 'bg-slate-800 text-slate-200';
    case 'PROCESSING':
      return 'bg-amber-300 text-amber-950';
    case 'PUBLISHED':
      return 'bg-emerald-300 text-emerald-950';
    case 'FAILED':
      return 'bg-rose-300 text-rose-950';
    default:
      return 'bg-slate-800 text-slate-200';
  }
}

export default function Index() {
  const apiUrl = useMemo(
    () => process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:3333/api',
    [],
  );

  const [form, setForm] = useState<CreateCandidateInput>(initialForm);
  const [pendingQueue, setPendingQueue] = useState<PermissionQueueItem[]>([]);
  const [approvedQueue, setApprovedQueue] = useState<PermissionQueueItem[]>([]);
  const [publishJobs, setPublishJobs] = useState<PublishJobItem[]>([]);
  const [mediaCache, setMediaCache] = useState<
    Record<string, PermissionMediaPreview>
  >({});
  const [mediaLoadingById, setMediaLoadingById] = useState<
    Record<string, boolean>
  >({});
  const [mediaErrorById, setMediaErrorById] = useState<
    Record<string, string | null>
  >({});
  const [isLoading, setIsLoading] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const refreshAll = async () => {
    setIsLoading(true);
    setError(null);

    try {
      const [pendingRes, approvedRes, jobsRes] = await Promise.all([
        fetch(`${apiUrl}/permissions/pending`),
        fetch(`${apiUrl}/permissions/approved-ready`),
        fetch(`${apiUrl}/publish-jobs?limit=20`),
      ]);

      if (!pendingRes.ok || !approvedRes.ok || !jobsRes.ok) {
        const message = await pendingRes.text();
        throw new Error(message || 'Unable to load workflow data.');
      }

      const [pending, approved, jobs] = (await Promise.all([
        pendingRes.json(),
        approvedRes.json(),
        jobsRes.json(),
      ])) as [PermissionQueueItem[], PermissionQueueItem[], PublishJobItem[]];

      setPendingQueue(pending);
      setApprovedQueue(approved);
      setPublishJobs(jobs);
    } catch (caughtError) {
      const message =
        caughtError instanceof Error ? caughtError.message : 'Unknown error';
      setError(message);
    } finally {
      setIsLoading(false);
    }
  };

  const loadMediaPreview = async (permissionId: string) => {
    if (mediaCache[permissionId] || mediaLoadingById[permissionId]) {
      return;
    }

    setMediaLoadingById((previous) => ({ ...previous, [permissionId]: true }));
    setMediaErrorById((previous) => ({ ...previous, [permissionId]: null }));

    try {
      const response = await fetch(`${apiUrl}/permissions/${permissionId}/media`);
      if (!response.ok) {
        const message = await response.text();
        throw new Error(message || 'Unable to load media preview.');
      }

      const mediaPreview = (await response.json()) as PermissionMediaPreview;
      setMediaCache((previous) => ({ ...previous, [permissionId]: mediaPreview }));
      if (!mediaPreview.embedUrl) {
        setMediaErrorById((previous) => ({
          ...previous,
          [permissionId]: 'Preview unavailable for this URL.',
        }));
      }
    } catch (caughtError) {
      const message =
        caughtError instanceof Error ? caughtError.message : 'Unknown error';
      setMediaErrorById((previous) => ({ ...previous, [permissionId]: message }));
    } finally {
      setMediaLoadingById((previous) => ({ ...previous, [permissionId]: false }));
    }
  };

  useEffect(() => {
    void refreshAll();
    const intervalId = setInterval(() => {
      void refreshAll();
    }, 10000);
    return () => clearInterval(intervalId);
  }, [apiUrl]);

  const createCandidate = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setIsSaving(true);
    setError(null);
    try {
      const response = await fetch(`${apiUrl}/candidates`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(form),
      });

      if (!response.ok) {
        const message = await response.text();
        throw new Error(message || 'Unable to create candidate.');
      }

      setForm(initialForm);
      await refreshAll();
    } catch (caughtError) {
      const message =
        caughtError instanceof Error ? caughtError.message : 'Unknown error';
      setError(message);
    } finally {
      setIsSaving(false);
    }
  };

  const runTransition = async (
    permission: PermissionQueueItem,
    action: TransitionAction,
  ) => {
    let endpoint = '';
    let payload: Record<string, string> = {};

    if (action === 'request') {
      endpoint = 'request';
      const requestMessage =
        window.prompt(
          'Request message (optional):',
          'Hi! May we repost this on @i.love.abudhabi with credit? Reply YES to approve.',
        ) ?? '';
      payload = { requestMessage };
    }

    if (action === 'approve') {
      endpoint = 'approve';
      const consentProofText = window.prompt(
        'Consent proof text (required):',
        'Creator replied YES in DM',
      );
      if (!consentProofText || consentProofText.trim().length === 0) {
        return;
      }
      payload = { consentProofText };
    }

    if (action === 'reject') {
      endpoint = 'reject';
      const reason = window.prompt('Rejection reason (optional):', '') ?? '';
      payload = { reason };
    }

    setIsSaving(true);
    setError(null);

    try {
      const response = await fetch(
        `${apiUrl}/permissions/${permission.permissionId}/${endpoint}`,
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
          },
          body: JSON.stringify(payload),
        },
      );

      if (!response.ok) {
        const message = await response.text();
        throw new Error(message || 'Unable to update permission.');
      }

      await refreshAll();
    } catch (caughtError) {
      const message =
        caughtError instanceof Error ? caughtError.message : 'Unknown error';
      setError(message);
    } finally {
      setIsSaving(false);
    }
  };

  const processPublishNow = async () => {
    setIsSaving(true);
    setError(null);
    try {
      const response = await fetch(`${apiUrl}/publish-jobs/process-now`, {
        method: 'POST',
      });
      if (!response.ok) {
        const message = await response.text();
        throw new Error(message || 'Unable to trigger publish processor.');
      }
      await refreshAll();
    } catch (caughtError) {
      const message =
        caughtError instanceof Error ? caughtError.message : 'Unknown error';
      setError(message);
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <main className="min-h-screen bg-slate-950 px-6 py-10 text-slate-100">
      <section className="mx-auto flex w-full max-w-6xl flex-col gap-8">
        <header className="space-y-2">
          <p className="text-xs uppercase tracking-[0.28em] text-cyan-300">
            i.love.abudhabi
          </p>
          <h1 className="text-4xl font-semibold tracking-tight">
            Auto-Publish Workflow
          </h1>
          <p className="text-slate-300">
            Flow: discover -&gt; request permission -&gt; approve -&gt; auto
            publish.
          </p>
        </header>

        {error ? (
          <div className="rounded-lg border border-rose-400/60 bg-rose-500/10 px-4 py-3 text-sm text-rose-200">
            {error}
          </div>
        ) : null}

        <form
          onSubmit={createCandidate}
          className="grid gap-3 rounded-2xl border border-slate-800 bg-slate-900/70 p-5 sm:grid-cols-2"
        >
          <input
            required
            value={form.sourcePostUrl}
            onChange={(event) =>
              setForm((prev) => ({ ...prev, sourcePostUrl: event.target.value }))
            }
            placeholder="https://instagram.com/p/..."
            className="rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm outline-none ring-cyan-300 transition focus:ring-2"
          />
          <input
            required
            value={form.creatorHandle}
            onChange={(event) =>
              setForm((prev) => ({ ...prev, creatorHandle: event.target.value }))
            }
            placeholder="@creator_handle"
            className="rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm outline-none ring-cyan-300 transition focus:ring-2"
          />
          <input
            required
            value={form.matchedHashtag}
            onChange={(event) =>
              setForm((prev) => ({ ...prev, matchedHashtag: event.target.value }))
            }
            placeholder="#abudhabi"
            className="rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm outline-none ring-cyan-300 transition focus:ring-2"
          />
          <input
            value={form.caption ?? ''}
            onChange={(event) =>
              setForm((prev) => ({ ...prev, caption: event.target.value }))
            }
            placeholder="caption (optional)"
            className="rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm outline-none ring-cyan-300 transition focus:ring-2"
          />
          <button
            type="submit"
            disabled={isSaving}
            className="sm:col-span-2 rounded-lg bg-cyan-300 px-4 py-2 text-sm font-semibold text-slate-900 transition hover:bg-cyan-200 disabled:cursor-not-allowed disabled:opacity-70"
          >
            {isSaving ? 'Saving...' : 'Add Candidate'}
          </button>
        </form>

        <section className="space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-2xl font-semibold">Pending Review Queue</h2>
            <button
              type="button"
              onClick={() => void refreshAll()}
              disabled={isLoading}
              className="rounded-lg border border-slate-700 px-3 py-1.5 text-sm transition hover:border-slate-500 disabled:cursor-not-allowed disabled:opacity-70"
            >
              Refresh
            </button>
          </div>

          {pendingQueue.length === 0 ? (
            <p className="rounded-lg border border-slate-800 bg-slate-900/60 px-4 py-3 text-sm text-slate-400">
              No candidates waiting for review.
            </p>
          ) : null}

          <div className="grid gap-3">
            {pendingQueue.map((permission) => {
              const permissionMedia = mediaCache[permission.permissionId];
              const isMediaLoading = mediaLoadingById[permission.permissionId];
              const mediaError = mediaErrorById[permission.permissionId];

              return (
                <article
                  key={permission.permissionId}
                  className="rounded-xl border border-slate-800 bg-slate-900/60 p-4"
                >
                  <div className="mb-2 flex flex-wrap items-center gap-2">
                    <span
                      className={`rounded-full px-2.5 py-1 text-xs font-semibold ${permissionBadge(permission.status)}`}
                    >
                      {permission.status}
                    </span>
                    <span className="text-xs text-slate-400">
                      @{permission.creatorHandle}
                    </span>
                    <span className="text-xs text-slate-500">
                      {permission.matchedHashtag}
                    </span>
                  </div>

                  <a
                    href={permission.sourcePostUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="line-clamp-1 text-sm text-cyan-300 underline decoration-dotted underline-offset-4"
                  >
                    {permission.sourcePostUrl}
                  </a>

                  {!permissionMedia ? (
                    <button
                      type="button"
                      onClick={() => void loadMediaPreview(permission.permissionId)}
                      disabled={Boolean(isMediaLoading)}
                      className="mt-3 rounded-md border border-cyan-500/60 px-3 py-1.5 text-xs font-semibold text-cyan-200 transition hover:border-cyan-300 hover:text-cyan-100 disabled:cursor-not-allowed disabled:opacity-70"
                    >
                      {isMediaLoading ? 'Loading Media...' : 'Show Media'}
                    </button>
                  ) : null}

                  {permissionMedia?.embedUrl ? (
                    <div className="mt-3 overflow-hidden rounded-lg border border-slate-800 bg-slate-950/70">
                      <iframe
                        src={permissionMedia.embedUrl}
                        title={`Instagram preview for @${permission.creatorHandle}`}
                        className="h-[520px] w-full"
                        loading="lazy"
                        allow="encrypted-media"
                      />
                    </div>
                  ) : null}

                  {mediaError ? (
                    <p className="mt-2 text-xs text-slate-500">
                      {mediaError}
                    </p>
                  ) : null}

                  {permission.caption ? (
                    <p className="mt-2 text-sm text-slate-300">
                      {permission.caption}
                    </p>
                  ) : null}

                  <div className="mt-3 flex flex-wrap gap-2">
                    {permission.status === 'DISCOVERED' ? (
                      <button
                        type="button"
                        onClick={() => void runTransition(permission, 'request')}
                        disabled={isSaving}
                        className="rounded-md bg-amber-300 px-3 py-1.5 text-xs font-semibold text-amber-950 transition hover:bg-amber-200 disabled:cursor-not-allowed disabled:opacity-70"
                      >
                        Request Permission
                      </button>
                    ) : null}

                    {permission.status === 'PERMISSION_REQUESTED' ? (
                      <>
                        <button
                          type="button"
                          onClick={() => void runTransition(permission, 'approve')}
                          disabled={isSaving}
                          className="rounded-md bg-emerald-300 px-3 py-1.5 text-xs font-semibold text-emerald-950 transition hover:bg-emerald-200 disabled:cursor-not-allowed disabled:opacity-70"
                        >
                          Approve (Auto Queue)
                        </button>
                        <button
                          type="button"
                          onClick={() => void runTransition(permission, 'reject')}
                          disabled={isSaving}
                          className="rounded-md bg-rose-300 px-3 py-1.5 text-xs font-semibold text-rose-950 transition hover:bg-rose-200 disabled:cursor-not-allowed disabled:opacity-70"
                        >
                          Reject
                        </button>
                      </>
                    ) : null}
                  </div>
                </article>
              );
            })}
          </div>
        </section>

        <section className="space-y-3">
          <h2 className="text-2xl font-semibold">Approved Waiting to Publish</h2>
          {approvedQueue.length === 0 ? (
            <p className="rounded-lg border border-slate-800 bg-slate-900/60 px-4 py-3 text-sm text-slate-400">
              No approved items waiting.
            </p>
          ) : null}
          <div className="grid gap-3">
            {approvedQueue.map((permission) => (
              <article
                key={permission.permissionId}
                className="rounded-xl border border-slate-800 bg-slate-900/60 p-4"
              >
                <div className="mb-2 flex flex-wrap items-center gap-2">
                  <span
                    className={`rounded-full px-2.5 py-1 text-xs font-semibold ${permissionBadge(permission.status)}`}
                  >
                    {permission.status}
                  </span>
                  <span className="text-xs text-slate-400">
                    @{permission.creatorHandle}
                  </span>
                  <span className="text-xs text-slate-500">
                    Consent captured
                  </span>
                </div>
                <p className="line-clamp-1 text-sm text-slate-200">
                  {permission.sourcePostUrl}
                </p>
              </article>
            ))}
          </div>
        </section>

        <section className="space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-2xl font-semibold">Publish Jobs</h2>
            <button
              type="button"
              onClick={() => void processPublishNow()}
              disabled={isSaving}
              className="rounded-lg border border-cyan-500/60 px-3 py-1.5 text-sm text-cyan-200 transition hover:border-cyan-300 hover:text-cyan-100 disabled:cursor-not-allowed disabled:opacity-70"
            >
              Process Now
            </button>
          </div>
          {publishJobs.length === 0 ? (
            <p className="rounded-lg border border-slate-800 bg-slate-900/60 px-4 py-3 text-sm text-slate-400">
              No publish jobs yet.
            </p>
          ) : null}
          <div className="grid gap-3">
            {publishJobs.map((job) => (
              <article
                key={job.publishJobId}
                className="rounded-xl border border-slate-800 bg-slate-900/60 p-4"
              >
                <div className="mb-2 flex flex-wrap items-center gap-2">
                  <span
                    className={`rounded-full px-2.5 py-1 text-xs font-semibold ${publishBadge(job.status)}`}
                  >
                    {job.status}
                  </span>
                  <span className="text-xs text-slate-400">@{job.creatorHandle}</span>
                  <span className="text-xs text-slate-500">
                    scheduled {new Date(job.scheduledFor).toLocaleString()}
                  </span>
                </div>
                <p className="line-clamp-1 text-sm text-slate-200">{job.sourcePostUrl}</p>
                {job.publishedPostUrl ? (
                  <a
                    href={job.publishedPostUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="mt-2 inline-block text-xs text-cyan-300 underline decoration-dotted underline-offset-4"
                  >
                    {job.publishedPostUrl}
                  </a>
                ) : null}
                {job.failureReason ? (
                  <p className="mt-2 text-xs text-rose-300">{job.failureReason}</p>
                ) : null}
              </article>
            ))}
          </div>
        </section>
      </section>
    </main>
  );
}
