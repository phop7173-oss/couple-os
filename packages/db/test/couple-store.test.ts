import { describe, expect, it } from "vitest";
import { createCoupleStore } from "../src/couples";
import { UserAlreadyInCoupleError } from "../src/couples/store";

function createStore() {
  return createCoupleStore({ pool: null });
}

describe("InMemoryCoupleStore (selected when no database is configured)", () => {
  it("creates a couple with the two partner identities", async () => {
    const store = createStore();
    const record = await store.create({
      id: "couple-0001",
      partnerAId: "user-alpha-01",
      partnerBId: "user-bravo-01",
    });

    expect(record.partnerAId).toBe("user-alpha-01");
    expect(record.partnerBId).toBe("user-bravo-01");
    expect(record.createdAt).toBeTruthy();
  });

  it("returns null for a missing couple", async () => {
    const store = createStore();
    expect(await store.getById("no-such-couple")).toBeNull();
  });

  it("resolves the couple for either member (getForUser)", async () => {
    const store = createStore();
    await store.create({
      id: "couple-0001",
      partnerAId: "user-alpha-01",
      partnerBId: "user-bravo-01",
    });

    expect((await store.getForUser("user-alpha-01"))?.id).toBe("couple-0001");
    expect((await store.getForUser("user-bravo-01"))?.id).toBe("couple-0001");
    expect(await store.getForUser("user-other-01")).toBeNull();
  });

  it("reports membership only for the two partners", async () => {
    const store = createStore();
    await store.create({
      id: "couple-0001",
      partnerAId: "user-alpha-01",
      partnerBId: "user-bravo-01",
    });

    expect(await store.isMember({ id: "couple-0001", userId: "user-alpha-01" })).toBe(true);
    expect(await store.isMember({ id: "couple-0001", userId: "user-bravo-01" })).toBe(true);
    expect(await store.isMember({ id: "couple-0001", userId: "user-other-01" })).toBe(false);
    expect(await store.isMember({ id: "no-such-couple", userId: "user-alpha-01" })).toBe(false);
  });

  it("rejects a second couple when a partner is already in one", async () => {
    const store = createStore();
    await store.create({
      id: "couple-0001",
      partnerAId: "user-alpha-01",
      partnerBId: "user-bravo-01",
    });

    await expect(
      store.create({
        id: "couple-0002",
        partnerAId: "user-alpha-01",
        partnerBId: "user-other-01",
      }),
    ).rejects.toBeInstanceOf(UserAlreadyInCoupleError);
    await expect(
      store.create({
        id: "couple-0002",
        partnerAId: "user-other-01",
        partnerBId: "user-bravo-01",
      }),
    ).rejects.toBeInstanceOf(UserAlreadyInCoupleError);
  });
});