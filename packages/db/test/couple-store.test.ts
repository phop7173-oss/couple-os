import { describe, expect, it } from "vitest";
import { createCoupleStore } from "../src/couples";
import { NotCoupleMemberError, UserAlreadyInCoupleError } from "../src/couples/store";
import { deriveCoupleStatus } from "@couple-os/shared";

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
      confirmedBy: "A",
    });

    expect(record.partnerAId).toBe("user-alpha-01");
    expect(record.partnerBId).toBe("user-bravo-01");
    expect(record.createdAt).toBeTruthy();
  });

  it("starts PENDING with only the creator confirmed (no client-bound consent)", async () => {
    const store = createStore();
    const created = await store.create({
      id: "couple-0001",
      partnerAId: "user-alpha-01",
      partnerBId: "user-bravo-01",
      confirmedBy: "B",
    });

    expect(created.aConfirmed).toBe(false);
    expect(created.bConfirmed).toBe(true);
    expect(deriveCoupleStatus(created.aConfirmed, created.bConfirmed)).toBe("PENDING");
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
      confirmedBy: "A",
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
      confirmedBy: "A",
    });

    expect(await store.isMember({ id: "couple-0001", userId: "user-alpha-01" })).toBe(true);
    expect(await store.isMember({ id: "couple-0001", userId: "user-bravo-01" })).toBe(true);
    expect(await store.isMember({ id: "couple-0001", userId: "user-other-01" })).toBe(false);
    expect(await store.isMember({ id: "no-such-couple", userId: "user-alpha-01" })).toBe(false);
  });

  it("rejects a second couple when a partner is already in one — even pending", async () => {
    const store = createStore();
    await store.create({
      id: "couple-0001",
      partnerAId: "user-alpha-01",
      partnerBId: "user-bravo-01",
      confirmedBy: "A",
    });

    await expect(
      store.create({
        id: "couple-0002",
        partnerAId: "user-alpha-01",
        partnerBId: "user-other-01",
        confirmedBy: "A",
      }),
    ).rejects.toBeInstanceOf(UserAlreadyInCoupleError);
    await expect(
      store.create({
        id: "couple-0002",
        partnerAId: "user-other-01",
        partnerBId: "user-bravo-01",
        confirmedBy: "A",
      }),
    ).rejects.toBeInstanceOf(UserAlreadyInCoupleError);
  });

  describe("membership lifecycle", () => {
    it("activates the couple when the invited partner confirms membership", async () => {
      const store = createStore();
      const pending = await store.create({
        id: "couple-0001",
        partnerAId: "user-alpha-01",
        partnerBId: "user-bravo-01",
        confirmedBy: "A",
      });
      expect(deriveCoupleStatus(pending.aConfirmed, pending.bConfirmed)).toBe("PENDING");

      const accepted = await store.confirmMembership({ id: "couple-0001", userId: "user-bravo-01" });
      expect(accepted.aConfirmed).toBe(true);
      expect(accepted.bConfirmed).toBe(true);
      expect(deriveCoupleStatus(accepted.aConfirmed, accepted.bConfirmed)).toBe("ACTIVE");
    });

    it("is idempotent when an already-confirmed member confirms again", async () => {
      const store = createStore();
      await store.create({
        id: "couple-0001",
        partnerAId: "user-alpha-01",
        partnerBId: "user-bravo-01",
        confirmedBy: "A",
      });
      await store.confirmMembership({ id: "couple-0001", userId: "user-bravo-01" });
      const again = await store.confirmMembership({ id: "couple-0001", userId: "user-bravo-01" });
      expect(deriveCoupleStatus(again.aConfirmed, again.bConfirmed)).toBe("ACTIVE");
    });

    it("rejects confirmation by a user who is not a member of the couple", async () => {
      const store = createStore();
      await store.create({
        id: "couple-0001",
        partnerAId: "user-alpha-01",
        partnerBId: "user-bravo-01",
        confirmedBy: "A",
      });

      await expect(
        store.confirmMembership({ id: "couple-0001", userId: "user-other-01" }),
      ).rejects.toBeInstanceOf(NotCoupleMemberError);
      await expect(
        store.confirmMembership({ id: "no-such-couple", userId: "user-alpha-01" }),
      ).rejects.toBeInstanceOf(NotCoupleMemberError);
    });

    it("disconnects on leave so both partners return to no couple (audit row kept, Milestone 1)", async () => {
      const store = createStore();
      await store.create({
        id: "couple-0001",
        partnerAId: "user-alpha-01",
        partnerBId: "user-bravo-01",
        confirmedBy: "A",
      });
      await store.confirmMembership({ id: "couple-0001", userId: "user-bravo-01" });

      await store.remove("couple-0001");

      // The DISCONNECTED row is kept for audit but grants no membership.
      expect((await store.getById("couple-0001"))?.status).toBe("DISCONNECTED");
      expect(await store.getForUser("user-alpha-01")).toBeNull();
      expect(await store.getForUser("user-bravo-01")).toBeNull();

      // Stale membership must not linger: a fresh couple can be established.
      const reestablished = await store.create({
        id: "couple-0002",
        partnerAId: "user-alpha-01",
        partnerBId: "user-bravo-01",
        confirmedBy: "A",
      });
      expect(reestablished.id).toBe("couple-0002");
    });
  });
});