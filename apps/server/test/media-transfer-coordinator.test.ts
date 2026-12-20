import { describe, expect, it } from "vitest";
import type { Socket } from "socket.io";
import type {
  ClientToServerEvents,
  InterServerEvents,
  ServerToClientEvents,
  SocketData,
} from "@couple-os/contracts";
import type { MovieDateRecord } from "@couple-os/shared";
import type { MovieDateStore } from "@couple-os/db";
import { movieDateRoom } from "../src/realtime/rooms";
import { MediaTransferCoordinator } from "../src/realtime/signaling";

type RealtimeSocket = Socket<
  ClientToServerEvents,
  ServerToClientEvents,
  InterServerEvents,
  SocketData
>;

const PARTNER_A = "user-alpha-01";
const PARTNER_B = "user-bravo-01";
const NON_MEMBER = "user-xeno-01";
const MOVIE_ID = "movie-date-1";
const MEDIA_ID = "fp-fixed-media";

function makeRecord(over: Partial<MovieDateRecord> = {}): MovieDateRecord {
  return {
    id: MOVIE_ID,
    name: "Movie Night",
    partnerAId: PARTNER_A,
    partnerBId: PARTNER_B,
    coupleId: "couple-0001",
    aReady: true,
    bReady: false,
    mediaSource: { id: MEDIA_ID, filename: "movie.mp4", mimeType: "video/mp4", duration: 5400, size: 1_000 },
    status: "PENDING",
    createdAt: "2026-01-01T00:00:00.000Z",
    updatedAt: "2026-01-01T00:00:00.000Z",
    ...over,
  };
}

function makeStore(record: MovieDateRecord | null): MovieDateStore {
  return {
    create: async () => {
      throw new Error("not used in this test");
    },
    getById: async (id: string) => (id === MOVIE_ID ? record : null),
    listForCouple: async () => [],
    isMember: async ({ id, userId }) =>
      id === MOVIE_ID &&
      (userId === PARTNER_A || userId === PARTNER_B),
    setReadiness: async () => record as MovieDateRecord,
    setMediaSource: async () => record as MovieDateRecord,
    start: async () => record as MovieDateRecord,
  };
}

/** Builds a fake socket whose room membership we control. */
function makeSocket(userId: string, inRoom: boolean): RealtimeSocket {
  const sockets = new Set<string>();
  if (inRoom) {
    sockets.add(movieDateRoom(MOVIE_ID));
  }
  return {
    id: `socket-${userId}`,
    data: { user: { id: userId } },
    rooms: sockets,
  } as unknown as RealtimeSocket;
}

describe("MediaTransferCoordinator — authorization decisions (COUPLE-023B)", () => {
  it("partner B can request a transfer for the FIXED media fingerprint", async () => {
    const coordinator = new MediaTransferCoordinator(makeStore(makeRecord()));
    const result = await coordinator.request(makeSocket(PARTNER_B, true), {
      movieDateId: MOVIE_ID,
      mediaId: MEDIA_ID,
      transferId: "t-1",
    });
    expect(result.ok).toBe(true);
    expect(coordinator.hasSession(MOVIE_ID, "t-1")).toBe(true);
  });

  it("rejects a non-room socket even if the media fingerprint is correct", async () => {
    const coordinator = new MediaTransferCoordinator(makeStore(makeRecord()));
    const result = await coordinator.request(makeSocket(PARTNER_B, false), {
      movieDateId: MOVIE_ID,
      mediaId: MEDIA_ID,
      transferId: "t-1",
    });
    expect(result.ok).toBe(false);
    expect(coordinator.hasSession(MOVIE_ID, "t-1")).toBe(false);
  });

  it("rejects a non-member request (user not a partner of the Movie Date)", async () => {
    const coordinator = new MediaTransferCoordinator(makeStore(makeRecord()));
    const result = await coordinator.request(makeSocket(NON_MEMBER, true), {
      movieDateId: MOVIE_ID,
      mediaId: MEDIA_ID,
      transferId: "t-1",
    });
    // isMember returns false for NON_MEMBER even though inRoom set is open.
    expect(result.ok).toBe(false);
  });

  it("rejects a wrong (non-fixed) media fingerprint", async () => {
    const coordinator = new MediaTransferCoordinator(makeStore(makeRecord()));
    const result = await coordinator.request(makeSocket(PARTNER_B, true), {
      movieDateId: MOVIE_ID,
      mediaId: "fp-wrong",
      transferId: "t-1",
    });
    expect(result.ok).toBe(false);
    expect(coordinator.hasSession(MOVIE_ID, "t-1")).toBe(false);
  });

  it("allows either partner to request (the other partner becomes the sender)", async () => {
    const coordinator = new MediaTransferCoordinator(makeStore(makeRecord()));
    const result = await coordinator.request(makeSocket(PARTNER_A, true), {
      movieDateId: MOVIE_ID,
      mediaId: MEDIA_ID,
      transferId: "t-1",
    });
    expect(result.ok).toBe(true);
    expect(coordinator.hasSession(MOVIE_ID, "t-1")).toBe(true);
  });

  it("rejects a transfer request for a Movie Date with no fixed media", async () => {
    const coordinator = new MediaTransferCoordinator(
      makeStore(makeRecord({ mediaSource: null })),
    );
    const result = await coordinator.request(makeSocket(PARTNER_B, true), {
      movieDateId: MOVIE_ID,
      mediaId: MEDIA_ID,
      transferId: "t-1",
    });
    expect(result.ok).toBe(false);
  });

  it("lets the sender accept a request and attach the real file metadata", async () => {
    const coordinator = new MediaTransferCoordinator(makeStore(makeRecord()));
    expect(
      (await coordinator.request(makeSocket(PARTNER_B, true), {
        movieDateId: MOVIE_ID,
        mediaId: MEDIA_ID,
        transferId: "t-1",
      })).ok,
    ).toBe(true);

    const result = await coordinator.accept(makeSocket(PARTNER_A, true), {
      movieDateId: MOVIE_ID,
      transferId: "t-1",
      mediaId: MEDIA_ID,
      metadata: {
        transferId: "t-1",
        mediaId: MEDIA_ID,
        filename: "movie.mp4",
        mimeType: "video/mp4",
        size: 4_000_000_000,
        totalChunks: Math.ceil(4_000_000_000 / (256 * 1024)),
      },
    });
    expect(result.ok).toBe(true);
    expect(result.relayTo).toBe("socket-user-bravo-01");
  });

  it("allows either partner to act as sender by accepting", async () => {
    const coordinator = new MediaTransferCoordinator(makeStore(makeRecord()));
    await coordinator.request(makeSocket(PARTNER_A, true), {
      movieDateId: MOVIE_ID,
      mediaId: MEDIA_ID,
      transferId: "t-1",
    });

    // A asked for the media; the OTHER partner (B) is designated sender and
    // accepts, relaying the accept back to A (the receiver).
    const byB = await coordinator.accept(makeSocket(PARTNER_B, true), {
      movieDateId: MOVIE_ID,
      transferId: "t-1",
      mediaId: MEDIA_ID,
      metadata: {
        transferId: "t-1",
        mediaId: MEDIA_ID,
        filename: "movie.mp4",
        mimeType: "video/mp4",
        size: 1,
        totalChunks: 1,
      },
    });
    expect(byB.ok).toBe(true);
    expect(byB.relayTo).toBe("socket-user-alpha-01");
  });

  it("rejects an accept from a non-member", async () => {
    const coordinator = new MediaTransferCoordinator(makeStore(makeRecord()));
    await coordinator.request(makeSocket(PARTNER_B, true), {
      movieDateId: MOVIE_ID,
      mediaId: MEDIA_ID,
      transferId: "t-1",
    });

    const byNonMember = await coordinator.accept(makeSocket(NON_MEMBER, true), {
      movieDateId: MOVIE_ID,
      transferId: "t-1",
      mediaId: MEDIA_ID,
      metadata: {
        transferId: "t-1",
        mediaId: MEDIA_ID,
        filename: "movie.mp4",
        mimeType: "video/mp4",
        size: 1,
        totalChunks: 1,
      },
    });
    expect(byNonMember.ok).toBe(false);
  });

  it("rejects an accept for an unknown transfer id (no session)", async () => {
    const coordinator = new MediaTransferCoordinator(makeStore(makeRecord()));
    const result = await coordinator.accept(makeSocket(PARTNER_A, true), {
      movieDateId: MOVIE_ID,
      transferId: "t-unknown",
      mediaId: MEDIA_ID,
      metadata: {
        transferId: "t-unknown",
        mediaId: MEDIA_ID,
        filename: "movie.mp4",
        mimeType: "video/mp4",
        size: 1,
        totalChunks: 1,
      },
    });
    expect(result.ok).toBe(false);
  });

  it("cleanupSocket frees sessions involving a disconnected socket", async () => {
    const coordinator = new MediaTransferCoordinator(makeStore(makeRecord()));
    await coordinator.request(makeSocket(PARTNER_B, true), {
      movieDateId: MOVIE_ID,
      mediaId: MEDIA_ID,
      transferId: "t-1",
    });
    expect(coordinator.hasSession(MOVIE_ID, "t-1")).toBe(true);
    coordinator.cleanupSocket("socket-user-bravo-01");
    expect(coordinator.hasSession(MOVIE_ID, "t-1")).toBe(false);
  });
});