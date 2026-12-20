import type {
  CoupleRecord,
  DevicePlatform,
  DeviceView,
  UpdateProfileBody,
  UserProfile,
} from "@couple-os/shared";

export class DeviceLimitError extends Error {
  constructor() {
    super("Device limit reached for this account");
    this.name = "DeviceLimitError";
  }
}

export class DeviceNotFoundError extends Error {
  constructor() {
    super("Device not found");
    this.name = "DeviceNotFoundError";
  }
}

/** Invite is unknown, tampered, expired, revoked, or already consumed. */
export class InviteInvalidError extends Error {
  constructor() {
    super("Invite code is invalid or expired");
    this.name = "InviteInvalidError";
  }
}

export class InviteSelfAcceptError extends Error {
  constructor() {
    super("You cannot accept your own invite");
    this.name = "InviteSelfAcceptError";
  }
}

export interface EnsureUserInput {
  id: string;
  authProvider: string;
  authSubject: string;
  displayName?: string | null;
}

export interface RegisterDeviceInput {
  id: string;
  userId: string;
  installationId: string;
  name: string;
  platform: DevicePlatform;
  publicKey?: string;
}

export interface CreateInviteInput {
  id: string;
  inviterUserId: string;
  /** SHA-256 hex of the normalized plaintext code. Plaintext never stored. */
  codeHash: string;
  expiresAt: string;
}

export interface InviteRecord {
  id: string;
  inviterUserId: string;
  expiresAt: string;
  consumedAt: string | null;
  revokedAt: string | null;
  coupleId: string | null;
  createdAt: string;
}

/**
 * Persistence boundary for Milestone 1 connection core: user profiles,
 * registered devices (max enforced by caller via MAX_DEVICES_PER_ACCOUNT
 * plus store check), and single-use pairing invites.
 *
 * `acceptInvite` is the pairing transaction: it validates the invite
 * (exists, unexpired, unconsumed, unrevoked, not self-accept, neither side
 * already in a PENDING/ACTIVE couple — third-user rejection), creates the
 * ACTIVE couple, and consumes the invite atomically where the backend
 * supports transactions.
 */
export interface ConnectionStore {
  /** Lazy-provision the user row on first authenticated request. Idempotent. */
  ensureUser(input: EnsureUserInput): Promise<UserProfile>;
  getUser(userId: string): Promise<UserProfile | null>;
  updateProfile(userId: string, patch: UpdateProfileBody): Promise<UserProfile>;
  registerDevice(input: RegisterDeviceInput): Promise<DeviceView>;
  listDevices(userId: string): Promise<DeviceView[]>;
  /**
   * One of the user's own non-revoked devices, or null when the id is
   * unknown, foreign, or revoked. Backs realtime handshake device binding
   * and push-token device validation (Milestone 2).
   */
  getActiveDevice(userId: string, deviceId: string): Promise<DeviceView | null>;
  /** Revokes one of the caller's own devices; foreign ids look missing. */
  revokeDevice(userId: string, deviceId: string): Promise<DeviceView>;
  createInvite(input: CreateInviteInput): Promise<InviteRecord>;
  /** Revokes all still-pending invites created by the user. Returns count. */
  revokePendingInvites(userId: string): Promise<number>;
  acceptInvite(input: {
    codeHash: string;
    accepterUserId: string;
    coupleId: string;
    now: string;
  }): Promise<CoupleRecord>;
}
