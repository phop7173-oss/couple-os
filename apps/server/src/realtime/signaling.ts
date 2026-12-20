import type { Socket } from "socket.io";
import type { Server } from "socket.io";
import type {
  ClientToServerEvents,
  InterServerEvents,
  MediaTransferAcceptPayload,
  MediaTransferRequestPayload,
  MediaTransferStateUpdatePayload,
  ServerToClientEvents,
  SocketData,
  WebRtcSignalPayload,
} from "@couple-os/contracts";
import type { MovieDateStore } from "@couple-os/db";
import { movieDateRoom, type RoomKey } from "./rooms";

type RealtimeSocket = Socket<
  ClientToServerEvents,
  ServerToClientEvents,
  InterServerEvents,
  SocketData
>;

type RealtimeServer = Server<
  ClientToServerEvents,
  ServerToClientEvents,
  InterServerEvents,
  SocketData
>;

/**
 * An active media-transfer session the server coordinates.
 *
 * Holds ONLY coordination metadata — which socket is the sender (the partner
 * who has the fixed movie locally), which is the receiver (the partner who
 * needs to acquire it), from a Movie Date, for that date's FIXED media
 * fingerprint, plus the sender's real client-side size/progress. It NEVER
 * holds movie bytes, a local path, or a private URI. The actual movie payload
 * travels over the peer WebRTC DataChannel, never through this server, so this
 * session can never become media storage. Sessions are transient in-memory
 * state (like playback) and expire when both sockets leave.
 *
 * Either partner may be the sender or receiver. When a partner requests the
 * fixed movie, the OTHER partner is designated as the sender (they must have
 * the movie locally to serve it).
 */
interface TransferSession {
  transferId: string;
  movieDateId: string;
  /** Fixed media fingerprint (`MediaSource.id`) the transfer targets. */
  mediaId: string;
  senderSocketId: string | null;
  receiverSocketId: string | null;
  /** The sender's REAL client-side file metadata (closes MediaSource.size=0). */
  metadata: MediaTransferAcceptPayload["metadata"] | null;
  progress: number;
  offset: number;
}

/**
 * Authorizes and coordinates WebRTC media-acquisition sessions between the two
 * partners of one Movie Date.
 *
 * Reuses the existing per-room Socket.IO membership as the authorization
 * boundary — the same path COUPLE-023 uses for playback. Only an authenticated
 * socket that has joined `movie-date:<id>` may create/join a transfer for that
 * Movie Date, and only for the date's FIXED media fingerprint. Cross-couple,
 * wrong-date, wrong-media, unauthorized-socket, and unknown/stale transfer ids
 * are all rejected. Either partner may request or serve. Movie bytes never
 * transit this server.
 */
export class MediaTransferCoordinator {
  private readonly sessions = new Map<string, TransferSession>();

  constructor(private readonly movieDates: MovieDateStore) {}

  private key(transferId: string, movieDateId: string): string {
    return `${movieDateId}:${transferId}`;
  }

  private find(transferId: string, movieDateId: string): TransferSession | null {
    return this.sessions.get(this.key(transferId, movieDateId)) ?? null;
  }

  private async currentMovieDate(movieDateId: string) {
    return this.movieDates.getById(movieDateId);
  }

  /** Returns the room key (for tests). */
  roomKeyOf(movieDateId: string): RoomKey {
    return movieDateRoom(movieDateId);
  }

  /**
   * Partner requests acquisition of the fixed media. Creates the session
   * (receiver = the asking socket, sender = the OTHER partner). Either partner
   * may request. Rejects non-members, wrong-date, and any request whose
   * mediaId is not the Movie Date's FIXED media fingerprint.
   */
  async request(
    socket: RealtimeSocket,
    payload: MediaTransferRequestPayload,
  ): Promise<{ ok: boolean }> {
    if (!socket.rooms.has(movieDateRoom(payload.movieDateId))) {
      return { ok: false };
    }
    const movieDate = await this.currentMovieDate(payload.movieDateId);
    const selfId = socket.data.user?.id;
    if (movieDate === null || selfId === undefined) {
      return { ok: false };
    }
    // Only a partner may request, and only for the FIXED media fingerprint.
    if (!(movieDate.partnerAId === selfId || movieDate.partnerBId === selfId)) {
      return { ok: false };
    }
    if (movieDate.mediaSource === null || movieDate.mediaSource.id !== payload.mediaId) {
      return { ok: false };
    }
    // Designate the OTHER partner as the sender (they must have the movie
    // locally to serve it). The requesting partner is always the receiver.
    // The sender's socket is resolved later when they accept.
    const key = this.key(payload.transferId, payload.movieDateId);
    const existing = this.sessions.get(key);
    if (
      existing !== undefined &&
      existing.receiverSocketId !== null &&
      existing.receiverSocketId !== socket.id
    ) {
      // A live session id belongs to its receiver; another socket reusing
      // it (guessed/leaked) must not hijack or reset the session.
      return { ok: false };
    }
    const senderSocketId = existing?.senderSocketId ?? null;
    this.sessions.set(key, {
      transferId: payload.transferId,
      movieDateId: payload.movieDateId,
      mediaId: payload.mediaId,
      senderSocketId,
      receiverSocketId: socket.id,
      metadata: existing?.metadata ?? null,
      progress: existing?.progress ?? 0,
      offset: existing?.offset ?? 0,
    });
    return { ok: true };
  }

  /**
   * The sender (the partner who has the fixed movie) accepts the request.
   * Attaches the sender's real client-side file metadata (size/totalChunks)
   * so progress, completion and resume have a true byte target. Returns which
   * counterpart socket to relay the accept to.
   */
  async accept(
    socket: RealtimeSocket,
    payload: MediaTransferAcceptPayload,
  ): Promise<{
    ok: boolean;
    relayTo?: string | null;
    relayPayload?: MediaTransferAcceptPayload;
  }> {
    if (!socket.rooms.has(movieDateRoom(payload.movieDateId))) {
      return { ok: false };
    }
    const session = this.find(payload.transferId, payload.movieDateId);
    if (session === null) {
      return { ok: false };
    }
    const movieDate = await this.currentMovieDate(payload.movieDateId);
    const selfId = socket.data.user?.id;
    if (movieDate === null || selfId === undefined) {
      return { ok: false };
    }
    // Only a partner of the Movie Date may serve, and only for the matching
    // media fingerprint. The server accepts whoever connects first — the
    // sender is whoever has the movie locally.
    if (!(movieDate.partnerAId === selfId || movieDate.partnerBId === selfId)) {
      return { ok: false };
    }
    if (payload.mediaId !== session.mediaId) {
      return { ok: false };
    }
    if (session.receiverSocketId === socket.id) {
      // The requesting receiver cannot also be the sender.
      return { ok: false };
    }
    if (session.senderSocketId !== null && session.senderSocketId !== socket.id) {
      return { ok: false };
    }
    // Metadata must describe THIS session, not some other transfer/media.
    if (
      payload.metadata.transferId !== payload.transferId ||
      payload.metadata.mediaId !== payload.mediaId
    ) {
      return { ok: false };
    }
    session.senderSocketId = socket.id;
    session.metadata = payload.metadata;
    return { ok: true, relayTo: session.receiverSocketId, relayPayload: payload };
  }

  /**
   * Relays WebRTC signaling (SDP offer/answer/ICE) from one authorized partner
   * to the other, bound to an active transfer session for that Movie Date.
   * Only forwards when both parties are still authorized room members.
   */
  async signal(
    io: RealtimeServer,
    socket: RealtimeSocket,
    payload: WebRtcSignalPayload,
  ): Promise<void> {
    if (!socket.rooms.has(movieDateRoom(payload.movieDateId))) {
      return;
    }
    const session = this.find(payload.transferId, payload.movieDateId);
    if (session === null) {
      return;
    }
    const movieDate = await this.currentMovieDate(payload.movieDateId);
    const selfId = socket.data.user?.id;
    if (movieDate === null || selfId === undefined) {
      return;
    }
    // Only the session's two participants may signal. Previously any room
    // socket that knew a transferId was treated as the receiver and could
    // inject SDP/ICE into someone else's transfer (COUPLE-023C).
    if (session.senderSocketId !== socket.id && session.receiverSocketId !== socket.id) {
      return;
    }
    const counterpartId =
      session.senderSocketId === socket.id ? session.receiverSocketId : session.senderSocketId;
    if (counterpartId === null || counterpartId === "") {
      return;
    }
    const target = io.sockets.sockets.get(counterpartId);
    if (target === undefined || !target.rooms.has(movieDateRoom(payload.movieDateId))) {
      return;
    }
    const fromRole: "sender" | "receiver" =
      session.senderSocketId === socket.id ? "sender" : "receiver";
    target.emit("webrtc:signal", {
      movieDateId: payload.movieDateId,
      fromRole,
      signal: payload,
    });
  }

  /**
   * Applies a transfer-state change and relays it to the counterpart partner
   * (progress/offset/completion/cancel). Control metadata only — no movie
   * bytes. Terminal states free the session so it cannot be replayed.
   */
  async stateUpdate(
    io: RealtimeServer,
    socket: RealtimeSocket,
    payload: MediaTransferStateUpdatePayload,
  ): Promise<void> {
    if (!socket.rooms.has(movieDateRoom(payload.movieDateId))) {
      return;
    }
    const session = this.find(payload.transferId, payload.movieDateId);
    if (session === null) {
      return;
    }
    const selfId = socket.data.user?.id;
    if (selfId === undefined) {
      return;
    }
    // Participant-only, as with signaling: a non-participant must not be
    // able to cancel/complete (and thereby delete) another pair's session.
    if (session.senderSocketId !== socket.id && session.receiverSocketId !== socket.id) {
      return;
    }
    const counterpartId =
      session.senderSocketId === socket.id ? session.receiverSocketId : session.senderSocketId;
    if (counterpartId === null || counterpartId === "") {
      return;
    }
    const fromRole: "sender" | "receiver" =
      session.senderSocketId === socket.id ? "sender" : "receiver";
    if (payload.progress !== undefined) {
      session.progress = Math.min(1, Math.max(0, payload.progress));
    }
    if (payload.offset !== undefined) {
      session.offset = payload.offset;
    }
    const target = io.sockets.sockets.get(counterpartId);
    if (target !== undefined && target.rooms.has(movieDateRoom(payload.movieDateId))) {
      target.emit("transfer:state", {
        movieDateId: payload.movieDateId,
        fromRole,
        state: payload.state,
        progress: session.progress,
        offset: session.offset,
        reason: payload.reason,
      });
    }
    if (payload.state === "cancelled" || payload.state === "ready" || payload.state === "failed") {
      this.sessions.delete(this.key(payload.transferId, payload.movieDateId));
    }
  }

  /** Removes all sessions involving a socket (on disconnect). */
  cleanupSocket(socketId: string): void {
    for (const [key, session] of this.sessions) {
      if (session.receiverSocketId === socketId || session.senderSocketId === socketId) {
        this.sessions.delete(key);
      }
    }
  }

  /** For tests: whether a session currently exists. */
  hasSession(movieDateId: string, transferId: string): boolean {
    return this.sessions.has(this.key(transferId, movieDateId));
  }
}