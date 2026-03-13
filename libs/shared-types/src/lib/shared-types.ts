export type PermissionStatus =
  | 'DISCOVERED'
  | 'PERMISSION_REQUESTED'
  | 'APPROVED'
  | 'REJECTED'
  | 'REVOKED'
  | 'PUBLISHED';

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
}
