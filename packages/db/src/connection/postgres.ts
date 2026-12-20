import { and, eq, isNull, ne, or } from "drizzle-orm";
import { drizzle, type NodePgDatabase } from "drizzle-orm/node-postgres";
import type { Pool } from "pg";
import {
  MAX_DEVICES_PER_ACCOUNT,
  nowIso,
  type CoupleRecord,
  type DevicePlatform,
  type DeviceView,
  type UpdateProfileBody,
  type UserProfile,
} from "@couple-os/shared";
import {
  couples,
  devices,
  invites,
  users,
  type DeviceRow,
  type InviteRow,
  type UserRow,
} from "../schema";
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

/**
 * PostgreSQL-backed connection store. Invite acceptance runs in one
 * transaction with row locks (`FOR UPDATE` on the invite) so a code can
 * be consumed exactly once even under concurrent accepts, and neither
 * side can end up in two couples.
 */
export class PostgresConnectionStore implements ConnectionStore {
  private readonly db: NodePgDatabase;

  constructor(pool: Pool) {
    this.db = drizzle(pool);
  }

  async ensureUser(input: EnsureUserInput): Promise<UserProfile> {
    const now = nowIso();
    const rows = await this.db
      .insert(users)
      .values({
        id: input.id,
        authProvider: input.authProvider,
        authSubject: input.authSubject,
        displayName: input.displayName ?? null,
        createdAt: now,
        updatedAt: now,
      })
      .onConflictDoUpdate({
        target: users.id,
        // Refresh provider identity only for lazy-provisioned stubs.
        set: { authProvider: input.authProvider, authSubject: input.authSubject },
      })
      .returning();
    const row = rows[0];
    if (row === undefined) {
      throw new Error("Failed to provision user");
    }
    return rowToProfile(row);
  }

  async getUser(userId: string): Promise<UserProfile | null> {
    const rows = await this.db.select().from(users).where(eq(users.id, userId));
    const row = rows[0];
    return row === undefined ? null : rowToProfile(row);
  }

  async updateProfile(userId: string, patch: UpdateProfileBody): Promise<UserProfile> {
    const rows = await this.db
      .update(users)
      .set({ ...patch, updatedAt: nowIso() })
      .where(eq(users.id, userId))
      .returning();
    const row = rows[0];
    if (row === undefined) {
      throw new Error("User not found");
    }
    return rowToProfile(row);
  }

  async registerDevice(input: RegisterDeviceInput): Promise<DeviceView> {
    const now = nowIso();
    return this.db.transaction(async (tx) => {
      const existing = await tx
        .select()
        .from(devices)
        .where(
          and(eq(devices.userId, input.userId), eq(devices.installationId, input.installationId)),
        )
        .for("update");
      const current = existing[0];
      if (current !== undefined) {
        const rows = await tx
          .update(devices)
          .set({
            name: input.name,
            platform: input.platform,
            publicKey: input.publicKey ?? current.publicKey,
            lastSeenAt: now,
            revokedAt: null,
          })
          .where(eq(devices.id, current.id))
          .returning();
        return rowToDevice(rows[0] as DeviceRow);
      }
      const mine = await tx
        .select()
        .from(devices)
        .where(and(eq(devices.userId, input.userId), isNull(devices.revokedAt)));
      if (mine.length >= MAX_DEVICES_PER_ACCOUNT) {
        throw new DeviceLimitError();
      }
      const rows = await tx
        .insert(devices)
        .values({
          id: input.id,
          userId: input.userId,
          installationId: input.installationId,
          name: input.name,
          platform: input.platform,
          publicKey: input.publicKey ?? null,
          createdAt: now,
          lastSeenAt: now,
          revokedAt: null,
        })
        .returning();
      return rowToDevice(rows[0] as DeviceRow);
    });
  }

  async listDevices(userId: string): Promise<DeviceView[]> {
    const rows = await this.db
      .select()
      .from(devices)
      .where(eq(devices.userId, userId))
      .orderBy(devices.createdAt);
    return rows.map(rowToDevice);
  }

  async getActiveDevice(userId: string, deviceId: string): Promise<DeviceView | null> {
    const rows = await this.db
      .select()
      .from(devices)
      .where(
        and(
          eq(devices.id, deviceId),
          eq(devices.userId, userId),
          isNull(devices.revokedAt),
        ),
      );
    const row = rows[0];
    return row === undefined ? null : rowToDevice(row);
  }

  async revokeDevice(userId: string, deviceId: string): Promise<DeviceView> {
    const rows = await this.db
      .select()
      .from(devices)
      .where(and(eq(devices.id, deviceId), eq(devices.userId, userId)));
    const row = rows[0];
    if (row === undefined) {
      throw new DeviceNotFoundError();
    }
    if (row.revokedAt !== null) {
      return rowToDevice(row);
    }
    const updated = await this.db
      .update(devices)
      .set({ revokedAt: nowIso() })
      .where(eq(devices.id, deviceId))
      .returning();
    return rowToDevice(updated[0] as DeviceRow);
  }

  async createInvite(input: CreateInviteInput): Promise<InviteRecord> {
    const rows = await this.db
      .insert(invites)
      .values({
        id: input.id,
        inviterUserId: input.inviterUserId,
        codeHash: input.codeHash,
        expiresAt: input.expiresAt,
        createdAt: nowIso(),
      })
      .returning();
    return rowToInvite(rows[0] as InviteRow);
  }

  async revokePendingInvites(userId: string): Promise<number> {
    const rows = await this.db
      .update(invites)
      .set({ revokedAt: nowIso() })
      .where(
        and(
          eq(invites.inviterUserId, userId),
          isNull(invites.consumedAt),
          isNull(invites.revokedAt),
        ),
      )
      .returning({ id: invites.id });
    return rows.length;
  }

  async acceptInvite(input: {
    codeHash: string;
    accepterUserId: string;
    coupleId: string;
    now: string;
  }): Promise<CoupleRecord> {
    return this.db.transaction(async (tx) => {
      const found = await tx
        .select()
        .from(invites)
        .where(eq(invites.codeHash, input.codeHash))
        .for("update");
      const invite = found[0];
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
      for (const userId of [invite.inviterUserId, input.accepterUserId]) {
        const existing = await tx
          .select({ id: couples.id })
          .from(couples)
          .where(
            and(
              or(eq(couples.partnerAId, userId), eq(couples.partnerBId, userId)),
              ne(couples.status, "DISCONNECTED"),
            ),
          );
        if (existing.length > 0) {
          throw new UserAlreadyInCoupleError();
        }
      }
      const rows = await tx
        .insert(couples)
        .values({
          id: input.coupleId,
          partnerAId: invite.inviterUserId,
          partnerBId: input.accepterUserId,
          aConfirmed: true,
          bConfirmed: true,
          status: "ACTIVE",
          pairedAt: input.now,
          createdAt: input.now,
          updatedAt: input.now,
        })
        .returning();
      const couple = rows[0];
      if (couple === undefined) {
        throw new Error("Failed to create couple from invite");
      }
      await tx
        .update(invites)
        .set({
          consumedAt: input.now,
          consumedByUserId: input.accepterUserId,
          coupleId: couple.id,
        })
        .where(eq(invites.id, invite.id));
      return {
        id: couple.id,
        partnerAId: couple.partnerAId,
        partnerBId: couple.partnerBId,
        aConfirmed: couple.aConfirmed,
        bConfirmed: couple.bConfirmed,
        status: couple.status,
        pairedAt: couple.pairedAt,
        disconnectedAt: couple.disconnectedAt,
        createdAt: couple.createdAt,
        updatedAt: couple.updatedAt,
      };
    });
  }
}

function rowToProfile(row: UserRow): UserProfile {
  return {
    id: row.id,
    displayName: row.displayName,
    avatarUrl: row.avatarUrl,
    timezone: row.timezone,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  };
}

function rowToDevice(row: DeviceRow): DeviceView {
  return {
    id: row.id,
    name: row.name,
    platform: row.platform as DevicePlatform,
    hasPublicKey: row.publicKey !== null,
    createdAt: row.createdAt,
    lastSeenAt: row.lastSeenAt,
    revokedAt: row.revokedAt,
  };
}

function rowToInvite(row: InviteRow): InviteRecord {
  return {
    id: row.id,
    inviterUserId: row.inviterUserId,
    expiresAt: row.expiresAt,
    consumedAt: row.consumedAt,
    revokedAt: row.revokedAt,
    coupleId: row.coupleId,
    createdAt: row.createdAt,
  };
}
