/**
 * The two development identities of the Couple OS development harness.
 *
 * These mirror the canonical seeded dev users used by the backend tests and
 * verification scripts (`user-alpha-01`, `user-bravo-01`), so a partner chosen
 * on the dev sign-in screen resolves to a real identity the server accepts
 * while `DEV_AUTH_ENABLED=true` is set. This is NOT an authentication system:
 * the backend remains the only authentication/authorization boundary, and the
 * production app obtains its identity from the managed-auth provider instead.
 */
export const DEV_PARTNER_A_USER_ID = "user-alpha-01";
export const DEV_PARTNER_B_USER_ID = "user-bravo-01";

export interface DevPartnerChoice {
  /** Stable role marker used for test IDs and ordering. */
  readonly role: "A" | "B";
  /** Button label shown on the development sign-in screen. */
  readonly label: string;
  /** Identity handed to the existing IdentityProvider on selection. */
  readonly userId: string;
}

/** The visible partner choices, in display order. */
export const DEV_PARTNERS: readonly [DevPartnerChoice, DevPartnerChoice] = [
  { role: "A", label: "Partner A", userId: DEV_PARTNER_A_USER_ID },
  { role: "B", label: "Partner B", userId: DEV_PARTNER_B_USER_ID },
];
