import { describe, expect, it } from "vitest";
import { PlaybackStateManager } from "../src/realtime/playback";

describe("PlaybackStateManager", () => {
  it("starts with a default paused-at-zero state", () => {
    const manager = new PlaybackStateManager();
    const state = manager.getState("movie-date-0001");
    expect(state.status).toBe("paused");
    expect(state.position).toBe(0);
    expect(state.revision).toBe(0);
  });

  it("stores independent state per movie date room (cross-couple isolation)", () => {
    const manager = new PlaybackStateManager();
    manager.update("movie-date-0001", { status: "playing", position: 100 });
    const other = manager.getState("movie-date-0002");
    expect(other.status).toBe("paused");
    expect(other.position).toBe(0);
    expect(other.revision).toBe(0);
  });

  it("increments the revision on every update", () => {
    const manager = new PlaybackStateManager();
    const first = manager.update("movie-date-0001", { status: "playing", position: 10 });
    const second = manager.update("movie-date-0001", { status: "paused", position: 20 });
    expect(first.revision).toBe(1);
    expect(second.revision).toBe(2);
  });

  it("records the latest status and position", () => {
    const manager = new PlaybackStateManager();
    manager.update("movie-date-0001", { status: "playing", position: 50 });
    const state = manager.update("movie-date-0001", { status: "paused", position: 75.5 });
    expect(state.status).toBe("paused");
    expect(state.position).toBe(75.5);
  });

  it("clamps negative positions to zero", () => {
    const manager = new PlaybackStateManager();
    const state = manager.update("movie-date-0001", { status: "playing", position: -5 });
    expect(state.position).toBe(0);
  });

  it("returns the default state after clear", () => {
    const manager = new PlaybackStateManager();
    manager.update("movie-date-0001", { status: "playing", position: 42 });
    manager.clear("movie-date-0001");
    expect(manager.getState("movie-date-0001").revision).toBe(0);
    expect(manager.getState("movie-date-0001").status).toBe("paused");
  });
});
