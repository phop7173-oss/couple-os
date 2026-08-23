import { describe, expect, it } from "vitest";
import { coupleViewSchema, toCoupleView, type CoupleRecord } from "../src/couple";

describe("coupleViewSchema", () => {
  const baseView = {
    id: "couple-0001",
    partnerA: { id: "user-alpha-01" },
    partnerB: { id: "user-bravo-01" },
    createdAt: "2026-08-20T00:00:00.000Z",
    updatedAt: "2026-08-20T00:00:00.000Z",
  };

  it("accepts a valid couple view", () => {
    expect(coupleViewSchema.safeParse(baseView).success).toBe(true);
  });

  it("exposes only minimum partner identity (no fabricated presence)", () => {
    const parsed = coupleViewSchema.parse(baseView);
    expect(parsed.partnerA).toEqual({ id: "user-alpha-01" });
    expect(parsed.partnerB).toEqual({ id: "user-bravo-01" });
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
  const record: CoupleRecord = {
    id: "couple-0001",
    partnerAId: "user-alpha-01",
    partnerBId: "user-bravo-01",
    createdAt: "2026-08-20T00:00:00.000Z",
    updatedAt: "2026-08-20T00:00:00.000Z",
  };

  it("maps the record into the shared couple view shape", () => {
    expect(toCoupleView(record)).toEqual({
      id: "couple-0001",
      partnerA: { id: "user-alpha-01" },
      partnerB: { id: "user-bravo-01" },
      createdAt: "2026-08-20T00:00:00.000Z",
      updatedAt: "2026-08-20T00:00:00.000Z",
    });
  });
});