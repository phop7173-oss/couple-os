import { describe, expect, it } from "vitest";
import { exportJWK, generateKeyPair, SignJWT } from "jose";
import { createLocalTokenVerifier } from "../src/auth";
import { loadConfig } from "../src/config";

/**
 * Supabase Auth integration (chosen 2026-12-20). The server derives the
 * standard Supabase issuer/JWKS/audience from SUPABASE_URL and verifies
 * access tokens through the existing JWKS seam. These tests use a local
 * ES256 key set (Supabase's current signing-key algorithm) — no network,
 * no real project.
 */

const PROJECT_URL = "https://exampleprojectref.supabase.co";
const ISSUER = `${PROJECT_URL}/auth/v1`;

describe("Supabase server configuration", () => {
  it("derives issuer, JWKS, audience, and provider from SUPABASE_URL", () => {
    const config = loadConfig({ LOG_LEVEL: "silent", SUPABASE_URL: PROJECT_URL });
    expect(config.auth.provider).toBe("supabase");
    expect(config.auth.issuer).toBe(ISSUER);
    expect(config.auth.jwksUrl).toBe(`${ISSUER}/.well-known/jwks.json`);
    expect(config.auth.audience).toBe("authenticated");
  });

  it("tolerates a trailing slash on SUPABASE_URL", () => {
    const config = loadConfig({ LOG_LEVEL: "silent", SUPABASE_URL: `${PROJECT_URL}/` });
    expect(config.auth.issuer).toBe(ISSUER);
  });

  it("lets explicit AUTH_* values win over Supabase derivation", () => {
    const config = loadConfig({
      LOG_LEVEL: "silent",
      SUPABASE_URL: PROJECT_URL,
      AUTH_ISSUER: "https://issuer.example.com",
      AUTH_AUDIENCE: "custom-audience",
    });
    expect(config.auth.issuer).toBe("https://issuer.example.com");
    expect(config.auth.audience).toBe("custom-audience");
    expect(config.auth.provider).toBe("supabase");
  });

  it("rejects a malformed SUPABASE_URL instead of failing open", () => {
    expect(() => loadConfig({ SUPABASE_URL: "not-a-url" })).toThrow(/SUPABASE_URL/);
  });

  it("requires https for SUPABASE_URL in production", () => {
    expect(() =>
      loadConfig({ NODE_ENV: "production", SUPABASE_URL: "http://exampleprojectref.supabase.co" }),
    ).toThrow(/https/);
  });

  it("stays closed with no Supabase or provider configuration", () => {
    const config = loadConfig({ LOG_LEVEL: "silent" });
    expect(config.auth.provider).toBeNull();
    expect(config.auth.jwksUrl).toBeNull();
  });
});

describe("Supabase access-token verification", () => {
  async function makeVerifier() {
    const { publicKey, privateKey } = await generateKeyPair("ES256");
    const publicJwk = await exportJWK(publicKey);
    publicJwk.kid = "supabase-test-key";
    publicJwk.alg = "ES256";
    const verifier = createLocalTokenVerifier([publicJwk], ISSUER, "authenticated", null, {
      provider: "supabase",
      expectedRole: "authenticated",
    });
    async function sign(
      claims: Record<string, unknown>,
      options: { issuer?: string; audience?: string; expiresIn?: string } = {},
    ): Promise<string> {
      return new SignJWT({ role: "authenticated", ...claims })
        .setProtectedHeader({ alg: "ES256", kid: "supabase-test-key" })
        .setSubject("00000000-0000-4000-8000-000000000001")
        .setIssuer(options.issuer ?? ISSUER)
        .setAudience(options.audience ?? "authenticated")
        .setIssuedAt()
        .setExpirationTime(options.expiresIn ?? "1h")
        .sign(privateKey);
    }
    return { verifier, sign };
  }

  it("accepts a valid Supabase user token and maps sub to the user", async () => {
    const { verifier, sign } = await makeVerifier();
    const token = await sign({ email: "partner@example.com", user_metadata: { name: "Partner" } });
    await expect(verifier.verify(token)).resolves.toEqual({
      id: "00000000-0000-4000-8000-000000000001",
      provider: "supabase",
      displayName: "Partner",
    });
  });

  it("rejects an expired token", async () => {
    const { verifier, sign } = await makeVerifier();
    const token = await sign({}, { expiresIn: "-1h" });
    await expect(verifier.verify(token)).resolves.toBeNull();
  });

  it("rejects a token from another Supabase project (wrong issuer)", async () => {
    const { verifier, sign } = await makeVerifier();
    const token = await sign({}, { issuer: "https://otherproject.supabase.co/auth/v1" });
    await expect(verifier.verify(token)).resolves.toBeNull();
  });

  it("rejects a token with the wrong audience", async () => {
    const { verifier, sign } = await makeVerifier();
    const token = await sign({}, { audience: "anon" });
    await expect(verifier.verify(token)).resolves.toBeNull();
  });

  it("rejects anon and service-role keys presented as user tokens", async () => {
    const { verifier, sign } = await makeVerifier();
    await expect(verifier.verify(await sign({ role: "anon" }))).resolves.toBeNull();
    await expect(verifier.verify(await sign({ role: "service_role" }))).resolves.toBeNull();
  });
});
