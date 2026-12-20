import type { DevicePlatform } from "@couple-os/shared";

/**
 * Milestone 2 — Realtime Networking Core persistence boundary.
 *
 * Two concerns share this store because both are couple-realtime plumbing:
 *
 * 1. The append-only couple event log. `appendEvent` assigns the next
 *    per-couple `seq` atomically and is idempotent on
 *    `(coupleId, actorUserId, clientEventId)`: a client retry after a lost
 *    ack returns the original entry with `created: false` instead of
 *    appending a duplicate. `listEventsAfter` + `seqBounds` back bounded
 *    reconnect replay with explicit gap detection.
 * 2. Expo push registrations. One row per token; re-registering reassigns
 *    the token to the registering user/device and clears revocation.
 *    Device revocation and Expo `DeviceNotRegistered` receipts revoke.
 *
 * Authorization (couple membership, device ownership) is enforced by the
 * server before calling this store; identity is never taken from payloads.
 */

export interface CoupleEventRecord {
  id: string;
  coupleId: string;
  /** Per-couple monotonic sequence, starting at 1. */
  seq: number;
  type: string;
  actorUserId: string;
  payload: Record<string, unknown>;
  clientEventId: string | null;
  createdAt: string;
}

export interface AppendCoupleEventInput {
  id: string;
  coupleId: string;
  type: string;
  actorUserId: string;
  payload: Record<string, unknown>;
  clientEventId?: string;
  /** ISO timestamp; defaults to now. Injectable for tests. */
  createdAt?: string;
}

export interface AppendCoupleEventResult {
  event: CoupleEventRecord;
  /** False when an idempotent resend returned the existing entry. */
  created: boolean;
}

export interface CoupleEventSeqBounds {
  /** Lowest retained seq, or null when the log is empty. */
  earliest: number | null;
  /** Highest assigned seq, or 0 when the log is empty. */
  latest: number;
}

export interface PushRegistrationRecord {
  id: string;
  userId: string;
  deviceId: string | null;
  token: string;
  platform: DevicePlatform;
  createdAt: string;
  updatedAt: string;
  revokedAt: string | null;
}

export interface RegisterPushTokenInput {
  id: string;
  userId: string;
  deviceId?: string | null;
  token: string;
  platform: DevicePlatform;
}

export interface RealtimeStore {
  appendEvent(input: AppendCoupleEventInput): Promise<AppendCoupleEventResult>;
  /** Events with `seq > afterSeq`, ascending, at most `limit`. */
  listEventsAfter(
    coupleId: string,
    afterSeq: number,
    limit: number,
  ): Promise<CoupleEventRecord[]>;
  seqBounds(coupleId: string): Promise<CoupleEventSeqBounds>;
  /** Upserts by token: reassigns to this user/device, clears revocation. */
  registerPushToken(input: RegisterPushTokenInput): Promise<PushRegistrationRecord>;
  /** Non-revoked registrations for a user (push dispatch targets). */
  listActivePushTokens(userId: string): Promise<PushRegistrationRecord[]>;
  /** Revokes every active token bound to a device. Returns count. */
  revokePushTokensForDevice(deviceId: string): Promise<number>;
  /** Revokes one of the user's own tokens. False if unknown/foreign. */
  revokePushToken(userId: string, token: string): Promise<boolean>;
}
