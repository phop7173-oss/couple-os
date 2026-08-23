import { describe, expect, it } from "vitest";
import { joinAuthenticatedRoom } from "../src/realtime/rooms";

describe("joinAuthenticatedRoom", () => {
  it("joins when membership is validated server-side", async () => {
    const result = await joinAuthenticatedRoom(async () => true, {
      roomKey: "movie-date-1",
      userId: "user-a",
    });
    expect(result.status).toBe("joined");
  });

  it("rejects when membership validation fails", async () => {
    const result = await joinAuthenticatedRoom(async () => false, {
      roomKey: "movie-date-1",
      userId: "user-b",
    });
    expect(result.status).toBe("rejected");
  });

  it("passes the room key and user id to the validator", async () => {
    let received: { roomKey: string; userId: string } | undefined;
    await joinAuthenticatedRoom(async (args) => {
      received = args;
      return true;
    }, { roomKey: "movie-date-9", userId: "user-c" });
    expect(received).toEqual({ roomKey: "movie-date-9", userId: "user-c" });
  });
});