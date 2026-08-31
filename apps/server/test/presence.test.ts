import { describe, expect, it } from "vitest";
import { RoomPresenceTracker } from "../src/realtime/presence";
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
