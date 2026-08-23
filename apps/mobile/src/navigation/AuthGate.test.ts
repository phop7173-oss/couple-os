import { describe, expect, it } from "vitest";
import { resolveAuthGate } from "./authGate";

describe("auth-aware navigation boundary", () => {
  it("grants access to protected content when a signed-in identity is present", () => {
    expect(resolveAuthGate(true)).toBe("content");
  });

  it("gates protected content when no identity is present", () => {
    expect(resolveAuthGate(false)).toBe("gate");
  });

  it("never invents an identity or weakens the boundary", () => {
    expect(resolveAuthGate(false)).not.toBe("content");
    expect(resolveAuthGate(true)).toBe("content");
  });
});