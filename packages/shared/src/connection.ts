import { z } from "zod";
import { idSchema } from "./ids";
import { isoTimestampSchema } from "./time";

/**
 * Milestone 1 — Couple Connection Core domain contracts.
 *
 * Identity comes from a managed OIDC provider (Clerk-first evaluation,
 * Supabase Auth comparison; see docs/MILESTONE-1-CONNECTION-CORE.md). The
 * provider subject (`sub`) is the stable user id inside Couple OS for the
 * chosen provider; `authProvider`/`authSubject` are stored alongside so a
 * provider migration is an explicit remap, never a silent collision.
 * Couple membership is always Couple OS data — never a provider
 * organization/tenant.
 */

export const MAX_DEVICES_PER_ACCOUNT = 3;

/** Invite codes live at most 72 hours (security architecture). */
export const INVITE_TTL_HOURS = 72;

export const userProfileSchema = z.object({
  id: idSchema,
  displayName: z.string().min(1).max(80).nullable(),
  avatarUrl: z.string().url().max(2048).nullable(),
  timezone: z.string().min(1).max(64).nullable(),
  createdAt: isoTimestampSchema,
  updatedAt: isoTimestampSchema,
});

export type UserProfile = z.infer<typeof userProfileSchema>;

export const updateProfileBodySchema = z
  .object({
    displayName: z.string().trim().min(1).max(80).nullable().optional(),
    avatarUrl: z.string().url().max(2048).nullable().optional(),
    timezone: z
      .string()
      .trim()
      .min(1)
      .max(64)
      .refine((value) => {
        try {
          Intl.DateTimeFormat(undefined, { timeZone: value });
          return true;
        } catch {
          return false;
        }
      }, "timezone must be a valid IANA time zone")
      .nullable()
      .optional(),
  })
  .refine((body) => Object.keys(body).length > 0, {
    message: "Provide at least one profile field to update",
  });

export type UpdateProfileBody = z.infer<typeof updateProfileBodySchema>;

export const devicePlatformSchema = z.enum(["android", "ios", "web", "unknown"]);

export type DevicePlatform = z.infer<typeof devicePlatformSchema>;

export const deviceViewSchema = z.object({
  id: idSchema,
  name: z.string().min(1).max(80),
  platform: devicePlatformSchema,
  /** Public per-device key material only (future E2EE); never a private key. */
  hasPublicKey: z.boolean(),
  createdAt: isoTimestampSchema,
  lastSeenAt: isoTimestampSchema,
  revokedAt: isoTimestampSchema.nullable(),
});

export type DeviceView = z.infer<typeof deviceViewSchema>;

export const deviceListSchema = z.array(deviceViewSchema);

export type DeviceList = z.infer<typeof deviceListSchema>;

export const registerDeviceBodySchema = z.object({
  /**
   * Stable per-installation id generated on the device and kept in
   * SecureStore. Re-registering the same installation refreshes the same
   * device row instead of consuming another of the 3 device slots.
   */
  installationId: idSchema,
  name: z.string().trim().min(1).max(80),
  platform: devicePlatformSchema,
  /**
   * Optional public key (base64/PEM text) for the future per-device E2EE
   * identity. Public material only; the private key never leaves the
   * device SecureStore/Keychain.
   */
  publicKey: z.string().min(16).max(4096).optional(),
});

export type RegisterDeviceBody = z.infer<typeof registerDeviceBodySchema>;

/**
 * Human invite code: four groups of four Crockford-base32 characters
 * (80 bits of entropy). The plaintext code is shown to the inviter exactly
 * once; the server stores only its SHA-256 hash.
 */
export const inviteCodeSchema = z
  .string()
  .regex(/^[0-9A-HJKMNP-TV-Z]{4}(-[0-9A-HJKMNP-TV-Z]{4}){3}$/);

export const createInviteResponseSchema = z.object({
  inviteId: idSchema,
  /** Plaintext code, returned once. Never stored or logged server-side. */
  code: inviteCodeSchema,
  /** Deep-link payload carrying the same code (also the QR payload). */
  link: z.string().min(1).max(512),
  expiresAt: isoTimestampSchema,
});

export type CreateInviteResponse = z.infer<typeof createInviteResponseSchema>;

export const acceptInviteBodySchema = z.object({
  /** Accepts the grouped code, the raw code, or the full deep link. */
  code: z.string().trim().min(1).max(512),
});

export type AcceptInviteBody = z.infer<typeof acceptInviteBodySchema>;

/** Extracts and normalizes an invite code from user input or a deep link. */
export function normalizeInviteCode(input: string): string | null {
  const trimmed = input.trim().toUpperCase();
  const fromLink = /[?&]CODE=([0-9A-HJKMNP-TV-Z-]+)/.exec(trimmed)?.[1];
  const raw = (fromLink ?? trimmed).replace(/[^0-9A-HJKMNP-TV-Z]/g, "");
  if (raw.length !== 16) {
    return null;
  }
  const grouped = `${raw.slice(0, 4)}-${raw.slice(4, 8)}-${raw.slice(8, 12)}-${raw.slice(12, 16)}`;
  return inviteCodeSchema.safeParse(grouped).success ? grouped : null;
}

export function inviteLinkForCode(code: string): string {
  return `coupleos://pair?code=${encodeURIComponent(code)}`;
}
