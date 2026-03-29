export type PermissionStatus =
  | 'DISCOVERED'
  | 'PERMISSION_REQUESTED'
  | 'APPROVED'
  | 'REJECTED'
  | 'REVOKED'
  | 'PUBLISHED';

export type PublishJobStatus =
  | 'QUEUED'
  | 'PROCESSING'
  | 'PUBLISHED'
  | 'FAILED';

export type IngestionRunStatus = 'STARTED' | 'COMPLETED' | 'FAILED';
export type IngestionProcessStatus = IngestionRunStatus | 'SKIPPED';

export const PENDING_PERMISSION_STATUSES: PermissionStatus[] = [
  'DISCOVERED',
  'PERMISSION_REQUESTED',
];

export interface CreateCandidateInput {
  sourcePostUrl: string;
  creatorHandle: string;
  matchedHashtag: string;
  caption?: string;
}

export interface RequestPermissionInput {
  requestMessage?: string;
}

export interface ApprovePermissionInput {
  consentProofText: string;
}

export interface RejectPermissionInput {
  reason?: string;
}

export interface SchedulePublishInput {
  scheduledFor?: string;
}

export interface PermissionQueueItem {
  permissionId: string;
  status: PermissionStatus;
  sourcePostUrl: string;
  matchedHashtag: string;
  caption: string | null;
  creatorHandle: string;
  discoveredAt: string;
  requestedAt: string | null;
  approvedAt: string | null;
  rejectedAt: string | null;
  requestMessage: string | null;
  consentProofText: string | null;
  rejectionReason: string | null;
  publishedAt: string | null;
  publishedPostUrl: string | null;
}

export interface PermissionMediaPreview {
  permissionId: string;
  sourcePostUrl: string;
  creatorHandle: string;
  caption: string | null;
  embedUrl: string | null;
}

export interface PublishJobItem {
  publishJobId: string;
  permissionId: string;
  status: PublishJobStatus;
  scheduledFor: string;
  startedAt: string | null;
  completedAt: string | null;
  failedAt: string | null;
  failureReason: string | null;
  publishedPostUrl: string | null;
  sourcePostUrl: string;
  creatorHandle: string;
}

export interface IngestionRunItem {
  runId: string;
  status: IngestionRunStatus;
  hashtags: string[];
  fetchedCount: number;
  insertedCount: number;
  duplicateCount: number;
  invalidCount: number;
  failedCount: number;
  startedAt: string;
  completedAt: string | null;
  errorMessage: string | null;
}

export interface IngestionProcessResult {
  runId: string | null;
  status: IngestionProcessStatus;
  hashtags: string[];
  fetchedCount: number;
  insertedCount: number;
  duplicateCount: number;
  invalidCount: number;
  failedCount: number;
  startedAt: string;
  completedAt: string | null;
  errorMessage: string | null;
}

export interface DebugHashtagPost {
  sourcePostUrl: string;
  creatorHandle: string;
  caption: string | null;
}

export interface DebugHashtagPostsResult {
  hashtag: string;
  limit: number;
  count: number;
  fetchedAt: string;
  nextCursor: string | null;
  posts: DebugHashtagPost[];
}
