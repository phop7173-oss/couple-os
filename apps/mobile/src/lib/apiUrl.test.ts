import { describe, expect, it } from "vitest";
import {
  DEV_BACKEND_PORT,
  LOCAL_API_FALLBACK,
  normalizeExpoHostUri,
  resolveApiUrl,
} from "./apiUrl";

describe("normalizeExpoHostUri", () => {
  it("returns null for missing or empty input", () => {
    expect(normalizeExpoHostUri(undefined)).toBeNull();
    expect(normalizeExpoHostUri(null)).toBeNull();
    expect(normalizeExpoHostUri("")).toBeNull();
    expect(normalizeExpoHostUri("   ")).toBeNull();
  });

  it("keeps a plain host:port pair", () => {
    expect(normalizeExpoHostUri("192.168.1.20:8081")).toBe("192.168.1.20");
    expect(normalizeExpoHostUri("localhost:8081")).toBe("localhost");
  });

  it("strips the scheme, port, path, and query from an Expo host URI", () => {
    expect(normalizeExpoHostUri("exp://192.168.1.20:8081")).toBe("192.168.1.20");
    expect(normalizeExpoHostUri("http://192.168.1.20:8081/path")).toBe("192.168.1.20");
    expect(normalizeExpoHostUri("exp+couple-os://10.0.0.7:8081/x?y=1")).toBe("10.0.0.7");
  });

  it("keeps IPv6 literals bracketed", () => {
    expect(normalizeExpoHostUri("[::1]:8081")).toBe("[::1]");
    expect(normalizeExpoHostUri("exp://[2001:db8::1]:8081")).toBe("[2001:db8::1]");
  });

  it("rejects malformed IPv6 literals and hostless input", () => {
    expect(normalizeExpoHostUri("[::1:8081")).toBeNull();
    expect(normalizeExpoHostUri("[]")).toBeNull();
    expect(normalizeExpoHostUri(":8081")).toBeNull();
  });
});

describe("resolveApiUrl", () => {
  it("prefers the explicitly configured URL and drops its trailing slash", () => {
    expect(resolveApiUrl({ configuredUrl: "https://api.example.com/", hostUri: "10.0.0.7:8081" })).toBe(
      "https://api.example.com",
    );
    expect(resolveApiUrl({ configuredUrl: " http://192.168.1.5:8080 ", hostUri: null })).toBe(
      "http://192.168.1.5:8080",
    );
  });

  it("ignores blank configured URLs", () => {
    expect(resolveApiUrl({ configuredUrl: "   ", hostUri: "192.168.1.20:8081" })).toBe(
      "http://192.168.1.20:8080",
    );
  });

  it("derives the LAN backend from the Expo packager host on the dev backend port", () => {
    expect(DEV_BACKEND_PORT).toBe("8080");
    expect(resolveApiUrl({ configuredUrl: null, hostUri: "192.168.1.20:8081" })).toBe(
      "http://192.168.1.20:8080",
    );
    expect(resolveApiUrl({ configuredUrl: undefined, hostUri: "exp://10.0.0.7:8081" })).toBe(
      "http://10.0.0.7:8080",
    );
  });

  it("falls back to the local loopback default without a packager host", () => {
    expect(LOCAL_API_FALLBACK).toBe("http://localhost:8080");
    expect(resolveApiUrl({ configuredUrl: undefined, hostUri: null })).toBe(
      "http://localhost:8080",
    );
    expect(resolveApiUrl({})).toBe("http://localhost:8080");
  });

  it("never hardcodes a personal LAN address", () => {
    const resolved = resolveApiUrl({ configuredUrl: undefined, hostUri: null });
    expect(resolved).not.toMatch(/http:\/\/(?!localhost)\d+\.\d+\.\d+\.\d+/);
  });
});
