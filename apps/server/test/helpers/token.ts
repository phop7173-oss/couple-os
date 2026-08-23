import { exportJWK, generateKeyPair, SignJWT } from "jose";
import { createLocalTokenVerifier, type TokenVerifier } from "../../src/auth";

export const TEST_ISSUER = "https://test-provider.couple-os.local";
export const TEST_AUDIENCE = "couple-os";
export const TEST_KID = "couple-os-test-key";

export interface TestTokenIssuer {
  verifier: TokenVerifier;
  /** Signs a JWT for the given subject using the test key. */
  sign(
    subject: string,
    options?: {
      issuer?: string;
      audience?: string;
      expiresIn?: string;
    },
  ): Promise<string>;
}

/**
 * Creates an asymmetric test key pair and returns a token verifier backed by
 * the public key plus a signer backed by the private key. This exercises the
 * real `JwtTokenVerifier` verification path (signature, issuer, audience,
 * expiry) without touching the network or any external provider.
 */
export async function createTestTokenIssuer(): Promise<TestTokenIssuer> {
  const { publicKey, privateKey } = await generateKeyPair("RS256");
  const publicJwk = await exportJWK(publicKey);
  publicJwk.kid = TEST_KID;
  publicJwk.alg = "RS256";

  return {
    verifier: createLocalTokenVerifier([publicJwk], TEST_ISSUER, TEST_AUDIENCE),
    async sign(subject, options) {
      return new SignJWT({})
        .setProtectedHeader({ alg: "RS256", kid: TEST_KID })
        .setSubject(subject)
        .setIssuer(options?.issuer ?? TEST_ISSUER)
        .setAudience(options?.audience ?? TEST_AUDIENCE)
        .setIssuedAt()
        .setExpirationTime(options?.expiresIn ?? "1h")
        .sign(privateKey);
    },
  };
}