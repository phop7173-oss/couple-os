import { describe, expect, it } from "vitest";
import { createMovieDateStore } from "../src/movie-dates";
import {
  CannotStartMovieDateError,
  MovieDateNotFoundError,
  NotAMemberError,
} from "../src/movie-dates/store";

function createStore() {
  return createMovieDateStore({ pool: null });
}

describe("InMemoryMovieDateStore (selected when no database is configured)", () => {
  it("creates a PENDING date with no partner ready", async () => {
    const store = createStore();
    const record = await store.create({
      id: "movie-date-0001",
      name: "Movie Night",
      partnerAId: "user-alpha-01",
      partnerBId: "user-bravo-01",
    });

    expect(record.status).toBe("PENDING");
    expect(record.aReady).toBe(false);
    expect(record.bReady).toBe(false);
  });

  it("returns null for a missing date", async () => {
    const store = createStore();
    expect(await store.getById("no-such-date")).toBeNull();
  });

  it("reports membership only for the two partners", async () => {
    const store = createStore();
    await store.create({
      id: "movie-date-0001",
      name: "Movie Night",
      partnerAId: "user-alpha-01",
      partnerBId: "user-bravo-01",
    });

    expect(await store.isMember({ id: "movie-date-0001", userId: "user-alpha-01" })).toBe(true);
    expect(await store.isMember({ id: "movie-date-0001", userId: "user-bravo-01" })).toBe(true);
    expect(await store.isMember({ id: "movie-date-0001", userId: "user-other-01" })).toBe(false);
    expect(await store.isMember({ id: "no-such-date", userId: "user-alpha-01" })).toBe(false);
  });

  it("lets each partner set only their own readiness", async () => {
    const store = createStore();
    await store.create({
      id: "movie-date-0001",
      name: "Movie Night",
      partnerAId: "user-alpha-01",
      partnerBId: "user-bravo-01",
    });

    const afterA = await store.setReadiness({ id: "movie-date-0001", userId: "user-alpha-01", ready: true });
    expect(afterA.aReady).toBe(true);
    expect(afterA.bReady).toBe(false);
    expect(afterA.status).toBe("PENDING");

    const afterB = await store.setReadiness({ id: "movie-date-0001", userId: "user-bravo-01", ready: true });
    expect(afterB.aReady).toBe(true);
    expect(afterB.bReady).toBe(true);
    expect(afterB.status).toBe("READY");
  });

  it("persists readiness across reads (refresh consistency)", async () => {
    const store = createStore();
    await store.create({
      id: "movie-date-0001",
      name: "Movie Night",
      partnerAId: "user-alpha-01",
      partnerBId: "user-bravo-01",
    });
    await store.setReadiness({ id: "movie-date-0001", userId: "user-alpha-01", ready: true });

    const fetched = await store.getById("movie-date-0001");
    expect(fetched?.aReady).toBe(true);
  });

  it("allows readiness to be revoked", async () => {
    const store = createStore();
    await store.create({
      id: "movie-date-0001",
      name: "Movie Night",
      partnerAId: "user-alpha-01",
      partnerBId: "user-bravo-01",
    });
    await store.setReadiness({ id: "movie-date-0001", userId: "user-alpha-01", ready: true });
    await store.setReadiness({ id: "movie-date-0001", userId: "user-bravo-01", ready: true });
    const revoked = await store.setReadiness({ id: "movie-date-0001", userId: "user-alpha-01", ready: false });

    expect(revoked.aReady).toBe(false);
    expect(revoked.status).toBe("PENDING");
  });

  it("rejects readiness changes from a non-member", async () => {
    const store = createStore();
    await store.create({
      id: "movie-date-0001",
      name: "Movie Night",
      partnerAId: "user-alpha-01",
      partnerBId: "user-bravo-01",
    });

    await expect(
      store.setReadiness({ id: "movie-date-0001", userId: "user-other-01", ready: true }),
    ).rejects.toBeInstanceOf(NotAMemberError);
  });

  it("rejects readiness changes for a missing date", async () => {
    const store = createStore();
    await expect(
      store.setReadiness({ id: "no-such-date", userId: "user-alpha-01", ready: true }),
    ).rejects.toBeInstanceOf(MovieDateNotFoundError);
  });

  it("rejects start before both partners are ready", async () => {
    const store = createStore();
    await store.create({
      id: "movie-date-0001",
      name: "Movie Night",
      partnerAId: "user-alpha-01",
      partnerBId: "user-bravo-01",
    });
    await store.setReadiness({ id: "movie-date-0001", userId: "user-alpha-01", ready: true });

    await expect(
      store.start({ id: "movie-date-0001", userId: "user-alpha-01" }),
    ).rejects.toBeInstanceOf(CannotStartMovieDateError);
  });

  it("starts the date once both partners are ready", async () => {
    const store = createStore();
    await store.create({
      id: "movie-date-0001",
      name: "Movie Night",
      partnerAId: "user-alpha-01",
      partnerBId: "user-bravo-01",
    });
    await store.setReadiness({ id: "movie-date-0001", userId: "user-alpha-01", ready: true });
    await store.setReadiness({ id: "movie-date-0001", userId: "user-bravo-01", ready: true });

    const started = await store.start({ id: "movie-date-0001", userId: "user-bravo-01" });
    expect(started.status).toBe("STARTED");
  });

  it("rejects a second start after the date is already started", async () => {
    const store = createStore();
    await store.create({
      id: "movie-date-0001",
      name: "Movie Night",
      partnerAId: "user-alpha-01",
      partnerBId: "user-bravo-01",
    });
    await store.setReadiness({ id: "movie-date-0001", userId: "user-alpha-01", ready: true });
    await store.setReadiness({ id: "movie-date-0001", userId: "user-bravo-01", ready: true });
    await store.start({ id: "movie-date-0001", userId: "user-alpha-01" });

    await expect(
      store.start({ id: "movie-date-0001", userId: "user-alpha-01" }),
    ).rejects.toBeInstanceOf(CannotStartMovieDateError);
  });

  it("rejects start by a non-member", async () => {
    const store = createStore();
    await store.create({
      id: "movie-date-0001",
      name: "Movie Night",
      partnerAId: "user-alpha-01",
      partnerBId: "user-bravo-01",
    });

    await expect(
      store.start({ id: "movie-date-0001", userId: "user-other-01" }),
    ).rejects.toBeInstanceOf(NotAMemberError);
  });

  it("lists every Movie Date shared by a couple's two partners", async () => {
    const store = createStore();
    await store.create({
      id: "movie-date-0001",
      name: "Movie Night",
      partnerAId: "user-alpha-01",
      partnerBId: "user-bravo-01",
    });
    await store.create({
      id: "movie-date-0002",
      name: "Another Night",
      partnerAId: "user-bravo-01",
      partnerBId: "user-alpha-01",
    });

    const list = await store.listForCouple({
      partnerAId: "user-alpha-01",
      partnerBId: "user-bravo-01",
    });
    expect(list.map((record) => record.id).sort()).toEqual(["movie-date-0001", "movie-date-0002"]);
  });

  it("does not list a Movie Date belonging to another couple", async () => {
    const store = createStore();
    await store.create({
      id: "movie-date-0001",
      name: "Movie Night",
      partnerAId: "user-alpha-01",
      partnerBId: "user-bravo-01",
    });
    await store.create({
      id: "movie-date-other",
      name: "Their Night",
      partnerAId: "user-charlie-01",
      partnerBId: "user-delta-01",
    });

    const list = await store.listForCouple({
      partnerAId: "user-alpha-01",
      partnerBId: "user-bravo-01",
    });
    expect(list.map((record) => record.id)).toEqual(["movie-date-0001"]);
  });

  it("returns an empty list for a couple with no Movie Dates", async () => {
    const store = createStore();
    const list = await store.listForCouple({
      partnerAId: "user-alpha-01",
      partnerBId: "user-bravo-01",
    });
    expect(list).toEqual([]);
  });
});