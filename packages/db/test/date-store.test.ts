import { describe, expect, it } from "vitest";
import { createDateStore } from "../src/dates";
import type { CreateDateInput } from "../src/dates/store";

function createStore() {
  return createDateStore({ pool: null });
}

function createInput(overrides: Partial<CreateDateInput> = {}): CreateDateInput {
  return {
    id: "date-0001",
    coupleId: "couple-0001",
    title: "Anniversary dinner",
    scheduledFor: "2026-12-31T19:30:00.000Z",
    notes: null,
    location: null,
    ...overrides,
  };
}

describe("InMemoryDateStore (selected when no database is configured)", () => {
  it("creates a PLANNED date with server-owned timestamps", async () => {
    const store = createStore();
    const created = await store.create(createInput());

    expect(created.id).toBe("date-0001");
    expect(created.coupleId).toBe("couple-0001");
    expect(created.title).toBe("Anniversary dinner");
    expect(created.scheduledFor).toBe("2026-12-31T19:30:00.000Z");
    expect(created.status).toBe("PLANNED");
    expect(created.createdAt).toBeTruthy();
    expect(created.updatedAt).toBe(created.createdAt);
  });

  it("defaults missing notes to null", async () => {
    const store = createStore();
    const created = await store.create(createInput({ notes: undefined }));
    expect(created.notes).toBeNull();
  });

  it("lists a couple's dates ordered by scheduled time (id as tiebreaker)", async () => {
    const store = createStore();
    await store.create(
      createInput({
        id: "date-0003",
        title: "Later dinner",
        scheduledFor: "2027-01-14T10:00:00.000Z",
      }),
    );
    await store.create(
      createInput({ id: "date-0001", title: "Movie night", scheduledFor: "2026-12-31T19:30:00.000Z" }),
    );
    await store.create(
      createInput({
        id: "date-0002",
        title: "Morning walk",
        scheduledFor: "2026-12-31T19:30:00.000Z",
      }),
    );

    const listed = await store.listForCouple("couple-0001");
    expect(listed.map((date) => date.id)).toEqual(["date-0001", "date-0002", "date-0003"]);
  });

  it("keeps couples isolated: another couple's dates never appear in the list", async () => {
    const store = createStore();
    await store.create(createInput({ id: "date-mine-01", coupleId: "couple-0001" }));
    await store.create(createInput({ id: "date-theirs", coupleId: "couple-0002" }));

    const mine = await store.listForCouple("couple-0001");
    expect(mine.map((date) => date.id)).toEqual(["date-mine-01"]);

    const theirs = await store.listForCouple("couple-0002");
    expect(theirs.map((date) => date.id)).toEqual(["date-theirs"]);

    expect(await store.listForCouple("no-such-couple")).toEqual([]);
  });

  it("fetches one date for its owning couple", async () => {
    const store = createStore();
    await store.create(
      createInput({ id: "date-detail-01", notes: "Reserve the corner table" }),
    );

    const fetched = await store.getForCouple("couple-0001", "date-detail-01");
    expect(fetched).not.toBeNull();
    expect(fetched?.id).toBe("date-detail-01");
    expect(fetched?.coupleId).toBe("couple-0001");
    expect(fetched?.title).toBe("Anniversary dinner");
    expect(fetched?.notes).toBe("Reserve the corner table");
    expect(fetched?.status).toBe("PLANNED");
  });

  it("returns null for another couple's date — indistinguishable from missing", async () => {
    const store = createStore();
    await store.create(createInput({ id: "date-mine-02", coupleId: "couple-0001" }));
    await store.create(createInput({ id: "date-theirs-02", coupleId: "couple-0002" }));

    // The owning couple finds it; everyone else gets the same null as for a
    // date that does not exist at all.
    expect(await store.getForCouple("couple-0001", "date-mine-02")).not.toBeNull();
    expect(await store.getForCouple("couple-0001", "date-theirs-02")).toBeNull();
    expect(await store.getForCouple("no-such-couple", "date-mine-02")).toBeNull();
  });

  it("returns null for an unknown date id", async () => {
    const store = createStore();
    expect(await store.getForCouple("couple-0001", "no-such-date")).toBeNull();
  });

  it("defaults a missing location to null and persists a given one", async () => {
    const store = createStore();
    expect((await store.create(createInput())).location).toBeNull();
    const withLocation = await store.create(
      createInput({ id: "date-loc-01", location: "Riverside park" }),
    );
    expect(withLocation.location).toBe("Riverside park");
  });

  it("persists a validated status transition and bumps updatedAt", async () => {
    const store = createStore();
    await store.create(createInput({ id: "date-status-01" }));
    const before = await store.getForCouple("couple-0001", "date-status-01");
    expect(before?.status).toBe("PLANNED");

    const updated = await store.updateStatus({
      coupleId: "couple-0001",
      dateId: "date-status-01",
      status: "ACTIVE",
    });
    expect(updated).not.toBeNull();
    expect(updated?.status).toBe("ACTIVE");
    expect(updated !== null && updated.updatedAt >= updated.createdAt).toBe(true);

    // The transition is durable inside the store.
    expect((await store.getForCouple("couple-0001", "date-status-01"))?.status).toBe("ACTIVE");
  });

  it("keeps status changes couple-scoped: foreign and unknown ids return null untouched", async () => {
    const store = createStore();
    await store.create(createInput({ id: "date-mine-03", coupleId: "couple-0001" }));

    expect(
      await store.updateStatus({ coupleId: "couple-other", dateId: "date-mine-03", status: "ACTIVE" }),
    ).toBeNull();
    expect(
      await store.updateStatus({ coupleId: "couple-0001", dateId: "never-created", status: "ACTIVE" }),
    ).toBeNull();

    // Neither attempt may have touched the real record.
    const untouched = await store.getForCouple("couple-0001", "date-mine-03");
    expect(untouched?.status).toBe("PLANNED");
  });
});
