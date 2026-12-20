import {
  MAX_DEVICES_PER_ACCOUNT,
  nowIso,
  type CoupleRecord,
  type DeviceView,
  type UpdateProfileBody,
  type UserProfile,
} from "@couple-os/shared";
import type { CoupleStore } from "../couples/store";
import { UserAlreadyInCoupleError } from "../couples/store";
import {
  DeviceLimitError,
  DeviceNotFoundError,
  InviteInvalidError,
  InviteSelfAcceptError,
  type ConnectionStore,
  type CreateInviteInput,
  type EnsureUserInput,
  type InviteRecord,
  type RegisterDeviceInput,
} from "./store";

interface DeviceRecord extends DeviceView {
  userId: string;
  installationId: string;
  publicKey: string | null;
}

interface InviteInternal extends InviteRecord {
  codeHash: string;
  consumedByUserId: string | null;
}

/**
 * Non-persistent connection store for dev/tests (never claims durability).
 * Shares the couple store instance so invite acceptance and couple
 * membership can never diverge. A promise-chain mutex serializes invite
 * acceptance so concurrent accepts cannot both consume one code.
 */
export class InMemoryConnectionStore implements ConnectionStore {
  private readonly users = new Map<string, UserProfile & { authProvider: string }>();
  private readonly devices = new Map<string, DeviceRecord>();
  private readonly invites = new Map<string, InviteInternal>();
  private acceptChain: Promise<unknown> = Promise.resolve();

  constructor(private readonly couples: CoupleStore) {}

  async ensureUser(input: EnsureUserInput): Promise<UserProfile> {
    const existing = this.users.get(input.id);
    if (existing !== undefined) {
      return toProfile(existing);
    }
    const now = nowIso();
    const user = {
      id: input.id,
      authProvider: input.authProvider,
      displayName: input.displayName ?? null,
      avatarUrl: null,
      timezone: null,
      createdAt: now,
      updatedAt: now,
    };
    this.users.set(input.id, user);
    return toProfile(user);
  }

  async getUser(userId: string): Promise<UserProfile | null> {
    const user = this.users.get(userId);
    return user === undefined ? null : toProfile(user);
  }

  async updateProfile(userId: string, patch: UpdateProfileBody): Promise<UserProfile> {
    const user = this.users.get(userId);
    if (user === undefined) {
      throw new Error("User not found");
    }
    const updated = { ...user, ...patch, updatedAt: nowIso() };
    this.users.set(userId, updated);
    return toProfile(updated);
  }

  async registerDevice(input: RegisterDeviceInput): Promise<DeviceView> {
    const now = nowIso();
    for (const device of this.devices.values()) {
      if (device.userId === input.userId && device.installationId === input.installationId) {
        const refreshed: DeviceRecord = {
          ...device,
          name: input.name,
          platform: input.platform,
          publicKey: input.publicKey ?? device.publicKey,
          hasPublicKey: (input.publicKey ?? device.publicKey) !== null,
          lastSeenAt: now,
          revokedAt: null,
        };
        this.devices.set(device.id, refreshed);
        return toDeviceView(refreshed);
      }
    }
    const active = [...this.devices.values()].filter(
      (device) => device.userId === input.userId && device.revokedAt === null,
    );
    if (active.length >= MAX_DEVICES_PER_ACCOUNT) {
      throw new DeviceLimitError();
    }
    const record: DeviceRecord = {
      id: input.id,
      userId: input.userId,
      installationId: input.installationId,
      name: input.name,
      platform: input.platform,
      publicKey: input.publicKey ?? null,
      hasPublicKey: input.publicKey !== undefined,
      createdAt: now,
      lastSeenAt: now,
      revokedAt: null,
    };
    this.devices.set(record.id, record);
    return toDeviceView(record);
  }

  async listDevices(userId: string): Promise<DeviceView[]> {
    return [...this.devices.values()]
      .filter((device) => device.userId === userId)
      .sort((a, b) => a.createdAt.localeCompare(b.createdAt))
      .map(toDeviceView);
  }

  async getActiveDevice(userId: string, deviceId: string): Promise<DeviceView | null> {
    const device = this.devices.get(deviceId);
    if (device === undefined || device.userId !== userId || device.revokedAt !== null) {
      return null;
    }
    return toDeviceView(device);
  }

  async revokeDevice(userId: string, deviceId: string): Promise<DeviceView> {
    const device = this.devices.get(deviceId);
    if (device === undefined || device.userId !== userId) {
      throw new DeviceNotFoundError();
    }
    if (device.revokedAt !== null) {
      return toDeviceView(device);
    }
    const revoked = { ...device, revokedAt: nowIso() };
    this.devices.set(deviceId, revoked);
    return toDeviceView(revoked);
  }

  async createInvite(input: CreateInviteInput): Promise<InviteRecord> {
    const record: InviteInternal = {
      id: input.id,
      inviterUserId: input.inviterUserId,
      codeHash: input.codeHash,
      expiresAt: input.expiresAt,
      consumedAt: null,
      consumedByUserId: null,
      revokedAt: null,
      coupleId: null,
      createdAt: nowIso(),
    };
    this.invites.set(record.id, record);
    return toInviteRecord(record);
  }

  async revokePendingInvites(userId: string): Promise<number> {
    let count = 0;
    for (const invite of this.invites.values()) {
      if (
        invite.inviterUserId === userId &&
        invite.consumedAt === null &&
        invite.revokedAt === null
      ) {
        this.invites.set(invite.id, { ...invite, revokedAt: nowIso() });
        count += 1;
      }
    }
    return count;
  }

  acceptInvite(input: {
    codeHash: string;
    accepterUserId: string;
    coupleId: string;
    now: string;
  }): Promise<CoupleRecord> {
    const run = this.acceptChain.then(() => this.acceptInviteLocked(input));
    this.acceptChain = run.catch(() => undefined);
    return run;
  }

  private async acceptInviteLocked(input: {
    codeHash: string;
    accepterUserId: string;
    coupleId: string;
    now: string;
  }): Promise<CoupleRecord> {
    const invite = [...this.invites.values()].find(
      (candidate) => candidate.codeHash === input.codeHash,
    );
    if (
      invite === undefined ||
      invite.consumedAt !== null ||
      invite.revokedAt !== null ||
      invite.expiresAt <= input.now
    ) {
      throw new InviteInvalidError();
    }
    if (invite.inviterUserId === input.accepterUserId) {
      throw new InviteSelfAcceptError();
    }
    // Third-user / already-paired rejection on both sides.
    if ((await this.couples.getForUser(input.accepterUserId)) !== null) {
      throw new UserAlreadyInCoupleError();
    }
    if ((await this.couples.getForUser(invite.inviterUserId)) !== null) {
      throw new UserAlreadyInCoupleError();
    }
    const created = await this.couples.create({
      id: input.coupleId,
      partnerAId: invite.inviterUserId,
      partnerBId: input.accepterUserId,
      confirmedBy: "A",
    });
    const active = await this.couples.confirmMembership({
      id: created.id,
      userId: input.accepterUserId,
    });
    this.invites.set(invite.id, {
      ...invite,
      consumedAt: input.now,
      consumedByUserId: input.accepterUserId,
      coupleId: active.id,
    });
    return active;
  }
}

function toProfile(user: UserProfile): UserProfile {
  return {
    id: user.id,
    displayName: user.displayName,
    avatarUrl: user.avatarUrl,
    timezone: user.timezone,
    createdAt: user.createdAt,
    updatedAt: user.updatedAt,
  };
}

function toDeviceView(device: DeviceRecord): DeviceView {
  return {
    id: device.id,
    name: device.name,
    platform: device.platform,
    hasPublicKey: device.hasPublicKey,
    createdAt: device.createdAt,
    lastSeenAt: device.lastSeenAt,
    revokedAt: device.revokedAt,
  };
}

function toInviteRecord(invite: InviteInternal): InviteRecord {
  return {
    id: invite.id,
    inviterUserId: invite.inviterUserId,
    expiresAt: invite.expiresAt,
    consumedAt: invite.consumedAt,
    revokedAt: invite.revokedAt,
    coupleId: invite.coupleId,
    createdAt: invite.createdAt,
  };
}
