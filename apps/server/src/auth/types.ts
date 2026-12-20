/**
 * The authenticated user attached to `request.user` (HTTP) and
 * `socket.data.user` (realtime). `id` is the stable user identifier issued
 * by the managed-auth provider (the JWT `sub` claim) or by the
 * development-only identity header when dev auth is explicitly enabled.
 */
export interface AuthenticatedUser {
  id: string;
  /** Issuing provider name when known (config or `dev`). */
  provider?: string;
  /** Display name claim when the provider includes one. */
  displayName?: string;
}

/**
 * Verifies a bearer token issued by the managed-auth provider and resolves
 * the authenticated user. Implementations must fail closed: an invalid,
 * expired, or foreign token resolves to `null`, never to a fabricated user.
 */
export interface TokenVerifier {
  verify(token: string): Promise<AuthenticatedUser | null>;
}