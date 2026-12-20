import { describe, expect, it } from "vitest";
import {
  coupleViewSchema,
  deriveAwaitingPartnerId,
  deriveCoupleStatus,
  toCoupleView,
  type CoupleRecord,
} from "../src/couple";

function record(overrides: Partial<CoupleRecord> = {}): CoupleRecord {
  return {
    id: "couple-0001",
    partnerAId: "user-alpha-01",
    partnerBId: "user-bravo-01",
    aConfirmed: true,
    bConfirmed: true,
    status: "ACTIVE",
    pairedAt: "2026-08-20T00:00:00.000Z",
    disconnectedAt: null,
    createdAt: "2026-08-20T00:00:00.000Z",
    updatedAt: "2026-08-20T00:00:00.000Z",
    ...overrides,
  };
}

describe("deriveCoupleStatus", () => {
  it("is PENDING until both partners confirm their membership", () => {
    expect(deriveCoupleStatus(false, false)).toBe("PENDING");
    expect(deriveCoupleStatus(true, false)).toBe("PENDING");
    expect(deriveCoupleStatus(false, true)).toBe("PENDING");
  });

  it("is ACTIVE once both partners have confirmed", () => {
    expect(deriveCoupleStatus(true, true)).toBe("ACTIVE");
  });

  it("never returns to PENDING after becoming ACTIVE", () => {
    // Confirmation flags are never unset; leaving dissolves the couple.
    expect(deriveCoupleStatus(true, true)).toBe("ACTIVE");
  });
});

describe("deriveAwaitingPartnerId", () => {
  it("names the partner who has not accepted yet", () => {
    expect(
      deriveAwaitingPartnerId(record({ aConfirmed: true, bConfirmed: false, status: "PENDING", pairedAt: null })),
    ).toBe("user-bravo-01");
    expect(
      deriveAwaitingPartnerId(record({ aConfirmed: false, bConfirmed: true, status: "PENDING", pairedAt: null })),
    ).toBe("user-alpha-01");
  });

  it("is absent for an ACTIVE couple", () => {
    expect(deriveAwaitingPartnerId(record())).toBeUndefined();
  });
});

describe("coupleViewSchema", () => {
  const baseView = {
    id: "couple-0001",
    partnerA: { id: "user-alpha-01" },
    partnerB: { id: "user-bravo-01" },
    status: "ACTIVE",
    createdAt: "2026-08-20T00:00:00.000Z",
    updatedAt: "2026-08-20T00:00:00.000Z",
  };

  it("accepts a valid couple view", () => {
    expect(coupleViewSchema.safeParse(baseView).success).toBe(true);
  });

  it("accepts a pending view that names the awaiting partner", () => {
    expect(
      coupleViewSchema.safeParse({ ...baseView, status: "PENDING", awaitingPartnerId: "user-bravo-01" })
        .success,
    ).toBe(true);
  });

  it("exposes only minimum partner identity (no fabricated presence)", () => {
    const parsed = coupleViewSchema.parse(baseView);
    expect(parsed.partnerA).toEqual({ id: "user-alpha-01" });
    expect(parsed.partnerB).toEqual({ id: "user-bravo-01" });
  });

  it("rejects a missing lifecycle status", () => {
    const { status: _status, ...withoutStatus } = baseView;
    expect(coupleViewSchema.safeParse(withoutStatus).success).toBe(false);
  });

  it("rejects an unknown lifecycle status", () => {
    expect(coupleViewSchema.safeParse({ ...baseView, status: "MAYBE" }).success).toBe(false);
  });

  it("rejects a missing partner", () => {
    const { partnerB: _partnerB, ...withoutPartnerB } = baseView;
    expect(coupleViewSchema.safeParse(withoutPartnerB).success).toBe(false);
  });

  it("rejects an invalid couple id", () => {
    expect(coupleViewSchema.safeParse({ ...baseView, id: "" }).success).toBe(false);
  });

  it("rejects an invalid timestamp", () => {
    expect(coupleViewSchema.safeParse({ ...baseView, createdAt: "yesterday" }).success).toBe(false);
  });
});

describe("toCoupleView", () => {
  it("maps an ACTIVE record into the shared couple view shape", () => {
    expect(toCoupleView(record())).toEqual({
      id: "couple-0001",
      partnerA: { id: "user-alpha-01" },
      partnerB: { id: "user-bravo-01" },
      status: "ACTIVE",
      pairedAt: "2026-08-20T00:00:00.000Z",
      createdAt: "2026-08-20T00:00:00.000Z",
      updatedAt: "2026-08-20T00:00:00.000Z",
    });
  });

  it("maps a PENDING record with the awaiting partner exposed", () => {
    expect(toCoupleView(record({ bConfirmed: false, status: "PENDING", pairedAt: null }))).toEqual({
      id: "couple-0001",
      partnerA: { id: "user-alpha-01" },
      partnerB: { id: "user-bravo-01" },
      status: "PENDING",
      awaitingPartnerId: "user-bravo-01",
      createdAt: "2026-08-20T00:00:00.000Z",
      updatedAt: "2026-08-20T00:00:00.000Z",
    });
  });
});
