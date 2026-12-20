import { describe, expect, it } from "vitest";
import { CouplePresenceTracker, RoomPresenceTracker } from "../src/realtime/presence";
import { movieDateRoom } from "../src/realtime/rooms";

const ROOM = movieDateRoom("movie-date-1");

describe("RoomPresenceTracker", () => {
  it("records the user present on join and reflects both partners in the room", () => {
    const tracker = new RoomPresenceTracker();
    expect(tracker.join("sock-a", ROOM, "user-alpha-01")).toEqual(["user-alpha-01"]);
    expect(tracker.join("sock-b", ROOM, "user-bravo-01")).toEqual([
      "user-alpha-01",
      "user-bravo-01",
    ]);
  });

  it("is idempotent when the same socket joins the same room twice", () => {
    const tracker = new RoomPresenceTracker();
    tracker.join("sock-a", ROOM, "user-alpha-01");
    expect(tracker.join("sock-a", ROOM, "user-alpha-01")).toEqual(["user-alpha-01"]);
  });

  it("removes the disconnecting socket's user from the room presence", () => {
    const tracker = new RoomPresenceTracker();
    tracker.join("sock-a", ROOM, "user-alpha-01");
    tracker.join("sock-b", ROOM, "user-bravo-01");

    const affected = tracker.removeSocket("sock-a");
    expect(affected).toEqual([{ roomKey: ROOM, presentUserIds: ["user-bravo-01"] }]);
    expect(tracker.snapshot(ROOM)).toEqual(["user-bravo-01"]);
  });

  it("drops the room entirely when its last present member disconnects", () => {
    const tracker = new RoomPresenceTracker();
    tracker.join("sock-a", ROOM, "user-alpha-01");
    tracker.join("sock-b", ROOM, "user-bravo-01");

    tracker.removeSocket("sock-a");
    expect(tracker.removeSocket("sock-b")).toEqual([]);
    expect(tracker.snapshot(ROOM)).toEqual([]);
  });

  it("tracks a socket that joined multiple rooms and removes it from each", () => {
    const tracker = new RoomPresenceTracker();
    const otherRoom = movieDateRoom("movie-date-2");
    tracker.join("sock-a", ROOM, "user-alpha-01");
    tracker.join("sock-a", otherRoom, "user-alpha-01");
    tracker.join("sock-b", ROOM, "user-bravo-01");

    // A is the only member of `otherRoom`, so that room evaporates; ROOM
    // keeps B present and is reported so partners can be told.
    const affected = tracker.removeSocket("sock-a");
    expect(affected).toEqual([{ roomKey: ROOM, presentUserIds: ["user-bravo-01"] }]);
    expect(tracker.snapshot(otherRoom)).toEqual([]);
  });

  it("is a no-op for an unknown socket", () => {
    const tracker = new RoomPresenceTracker();
    expect(tracker.removeSocket("nobody")).toEqual([]);
  });
});

describe("RoomPresenceTracker multi-device (M2 fix)", () => {
  it("keeps a user present until their last socket in the room leaves", () => {
    const tracker = new RoomPresenceTracker();
    tracker.join("sock-a-phone", ROOM, "user-alpha-01");
    tracker.join("sock-a-web", ROOM, "user-alpha-01");
    tracker.join("sock-b", ROOM, "user-bravo-01");

    // One of A's sockets disconnects: A is still present via the other.
    const affected = tracker.removeSocket("sock-a-phone");
    expect(affected).toEqual([
      { roomKey: ROOM, presentUserIds: ["user-alpha-01", "user-bravo-01"] },
    ]);
    expect(tracker.snapshot(ROOM)).toEqual(["user-alpha-01", "user-bravo-01"]);

    // A's last socket leaves: now A disappears.
    expect(tracker.removeSocket("sock-a-web")).toEqual([
      { roomKey: ROOM, presentUserIds: ["user-bravo-01"] },
    ]);
  });
});

describe("CouplePresenceTracker (M2)", () => {
  it("counts distinct devices, tracks online and lastSeenAt", () => {
    const tracker = new CouplePresenceTracker();
    tracker.register("sock-1", "user-alpha-01", "device-0001");
    tracker.register("sock-2", "user-alpha-01", "device-0001"); // same device
    tracker.register("sock-3", "user-alpha-01", "device-0002");
    tracker.register("sock-4", "user-alpha-01", null); // unbound counts singly

    let presence = tracker.partnerPresence("user-alpha-01");
    expect(presence.online).toBe(true);
    expect(presence.deviceCount).toBe(3);
    expect(presence.lastSeenAt).toBeNull();
    expect(tracker.isOnline("user-bravo-01")).toBe(false);

    tracker.unregister("sock-1");
    tracker.unregister("sock-2");
    tracker.unregister("sock-3");
    expect(tracker.partnerPresence("user-alpha-01").online).toBe(true);

    tracker.unregister("sock-4");
    presence = tracker.partnerPresence("user-alpha-01");
    expect(presence.online).toBe(false);
    expect(presence.deviceCount).toBe(0);
    expect(presence.lastSeenAt).not.toBeNull();
  });

  it("snapshots both partners for a couple", () => {
    const tracker = new CouplePresenceTracker();
    tracker.register("sock-1", "user-alpha-01", "device-0001");
    const snapshot = tracker.snapshot("couple-0001", "user-alpha-01", "user-bravo-01");
    expect(snapshot.v).toBe(1);
    expect(snapshot.partners[0]).toMatchObject({ userId: "user-alpha-01", online: true });
    expect(snapshot.partners[1]).toMatchObject({ userId: "user-bravo-01", online: false });
  });
});
