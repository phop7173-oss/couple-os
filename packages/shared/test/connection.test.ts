import { describe, expect, it } from "vitest";
import { inviteLinkForCode, normalizeInviteCode } from "../src/connection";

describe("normalizeInviteCode", () => {
  it("accepts grouped, raw, lowercase, and deep-link forms", () => {
    expect(normalizeInviteCode("ABCD-EFGH-JKMN-PQRS")).toBe("ABCD-EFGH-JKMN-PQRS");
    expect(normalizeInviteCode("abcdefghjkmnpqrs")).toBe("ABCD-EFGH-JKMN-PQRS");
    expect(normalizeInviteCode("coupleos://pair?code=ABCD-EFGH-JKMN-PQRS")).toBe(
      "ABCD-EFGH-JKMN-PQRS",
    );
    expect(inviteLinkForCode("ABCD-EFGH-JKMN-PQRS")).toBe(
      "coupleos://pair?code=ABCD-EFGH-JKMN-PQRS",
    );
  });

  it("rejects malformed codes", () => {
    expect(normalizeInviteCode("")).toBeNull();
    expect(normalizeInviteCode("ABCD-EFGH")).toBeNull();
    expect(normalizeInviteCode("!!!!-!!!!-!!!!-!!!!")).toBeNull();
  });
});
