import { z } from "zod";
import { idSchema } from "./ids";

/**
 * COUPLE-023B — Movie Date media acquisition.
 *
 * Shared, typed contract for the WebRTC DataChannel media-transfer layer.
 * These schemas describe:
 *  - the fixed-media identity a transfer targets (`mediaId` == the Movie
 *    Date's fixed `MediaSource.id`, a privacy-preserving fingerprint),
 *  - the transfer lifecycle/role/status the server coordinates,
 *  - the WebRTC signaling (SDP offer/answer + ICE) the server relays between
 *    the two authorized partners.
 *
 * Privacy/safety contract (mirrors `MediaSource`):
 *  - never contains movie bytes,
 *  - never contains a local filesystem path,
 *  - never contains a private local URI,
 *  - `mediaId` is the fixed-media fingerprint only.
 * Only safe metadata and transfer-control state cross the realtime boundary.
 */

/** The two transfer roles within one Movie Date. */
export const mediaTransferRoleSchema = z.enum(["sender", "receiver"]);
export type MediaTransferRole = z.infer<typeof mediaTransferRoleSchema>;

/** The live lifecycle state of a single media transfer. */
export const mediaTransferStateSchema = z.enum([
  "idle",
  "signaling",
  "connecting",
  "transferring",
  "verifying",
  "ready",
  "failed",
  "cancelled",
]);

export type MediaTransferState = z.infer<typeof mediaTransferStateSchema>;

/**
 * Fixed bound for a transfer chunk (in bytes). Keeps memory bounded to roughly
 * one chunk; the receiver streams appends to a file-backed temporary cache,
 * never holding the whole movie in RAM.
 */
export const MEDIA_TRANSFER_CHUNK_SIZE = 256 * 1024;

/**
 * A single ordered transfer chunk. A sender relays these over the WebRTC
 * DataChannel (NEVER over Socket.IO); `seq` is monotonically increasing. The
 * receiver appends in strict order to a file-backed temp cache and dedupes
 * out-of-order/duplicate seq values. `bytes` is the chunk payload encoded for
 * the DataChannel. `mediaId` must match the Movie Date's fixed media id and is
 * checked by the receiver before any bytes are accepted.
 */
export const mediaTransferChunkSchema = z.object({
  transferId: idSchema,
  mediaId: idSchema,
  seq: z.number().int().min(0).max(4_194_304),
  hashStep: z.string().min(8).max(128),
  // One 256 KiB chunk base64-encodes to ~350k chars; bound with headroom so
  // a peer cannot force unbounded allocations with a single message.
  bytesBase64: z.string().min(1).max(400_000),
});

export type MediaTransferChunk = z.infer<typeof mediaTransferChunkSchema>;

/**
 * Expected-total metadata a receiver uses for progress, resume offset and a
 * final size check. `size` is the creator's REAL client-side file size,
 * obtained at the transfer layer (closing the `MediaSource.size = 0`
 * limitation) — never a guess. `totalChunks` is derived from `size` and the
 * fixed chunk size.
 */
export const mediaTransferMetadataSchema = z.object({
  transferId: idSchema,
  mediaId: idSchema,
  filename: z.string().min(1).max(255),
  mimeType: z.string().min(1).max(120),
  // Sanity bounds (1 TiB / matching chunk count): a movie larger than this
  // is a malformed or hostile payload, not a transfer to coordinate.
  size: z.number().int().min(0).max(1_099_511_627_776),
  totalChunks: z.number().int().min(1).max(4_194_304),
});

export type MediaTransferMetadata = z.infer<typeof mediaTransferMetadataSchema>;

/**
 * Actual content-integrity hash. The receiver computes an incremental digest
 * over the received bytes and must compare it to `expectedMediaHash` (derived
 * from the fixed `MediaSource` identity at the transfer layer) before a temp
 * cache is promoted to usable local media. This is an APPLICATION-level guard
 * on top of WebRTC's transport encryption.
 */
export const mediaTransferHashSchema = z.object({
  transferId: idSchema,
  mediaId: idSchema,
  algorithm: z.string().min(1).max(40),
  hash: z.string().min(16).max(256),
});

export type MediaTransferHash = z.infer<typeof mediaTransferHashSchema>;

/**
 * Client → server: the partner (receiver/B) requests acquisition of the fixed
 * media. Only an authorized partner of the Movie Date may request, and the
 * requested `mediaId` must match the fixed media source.
 */
export const mediaTransferRequestSchema = z.object({
  movieDateId: idSchema,
  mediaId: idSchema,
  transferId: idSchema,
});

export type MediaTransferRequest = z.infer<typeof mediaTransferRequestSchema>;

/**
 * Client → server: the creator (sender/A) accepts the partner's request and
 * declares the real, client-side size of the fixed file being offered. This is
 * where the real `MediaSource.size` is supplied from the transfer layer.
 */
export const mediaTransferAcceptSchema = z.object({
  movieDateId: idSchema,
  transferId: idSchema,
  mediaId: idSchema,
  metadata: mediaTransferMetadataSchema,
});

export type MediaTransferAccept = z.infer<typeof mediaTransferAcceptSchema>;

/**
 * Client → server: a partner reports a transfer state change. `progress`
 * (0..1) and `offset` (bytes received) are control metadata only; the server
 * relays them to the counterpart for progress display and optional resumability.
 */
export const mediaTransferStateUpdateSchema = z.object({
  movieDateId: idSchema,
  transferId: idSchema,
  state: mediaTransferStateSchema,
  progress: z.number().min(0).max(1).optional(),
  offset: z.number().int().min(0).max(1_099_511_627_776).optional(),
  reason: z.string().max(200).optional(),
});

export type MediaTransferStateUpdate = z.infer<typeof mediaTransferStateUpdateSchema>;

/**
 * Server → client: relays another partner's transfer state. Scoped strictly to
 * the authorized Movie Date room. When a receiver first requests acquisition,
 * `transferId` is included so the creator can accept/serve that SAME session
 * (the server coordinates transfers keyed by the receiver's id).
 */
export const mediaTransferStateBroadcastSchema = z.object({
  movieDateId: idSchema,
  fromRole: mediaTransferRoleSchema,
  transferId: idSchema.optional(),
  state: mediaTransferStateSchema,
  progress: z.number().min(0).max(1).optional(),
  offset: z.number().int().min(0).max(1_099_511_627_776).optional(),
  reason: z.string().max(200).optional(),
});

export type MediaTransferStateBroadcast = z.infer<typeof mediaTransferStateBroadcastSchema>;

/**
 * WebRTC signaling. SDP offers/answers and ICE candidates are relayed verbatim
 * between the two authorized partners. `sdp`/`candidate` are opaque transport
 * fragments — they are NOT movie bytes and carry no local paths.
 */
export const webrtcSignalSchema = z
  .object({
    movieDateId: idSchema,
    transferId: idSchema,
    type: z.enum(["offer", "answer", "ice"]),
    // Real SDP for a single DataChannel is a few KiB; ICE candidates are
    // well under 1 KiB. Tight bounds keep signaling relay abuse cheap to
    // reject (COUPLE-023C runtime validation).
    sdp: z.string().min(1).max(65_536).optional(),
    candidate: z.string().min(1).max(2_048).optional(),
    /** ICE legacy m-line index (react-native-webrtc signaling format). */
    candidateMid: z.string().max(64).optional(),
  })
  .superRefine((signal, ctx) => {
    if ((signal.type === "offer" || signal.type === "answer") && signal.sdp === undefined) {
      ctx.addIssue({ code: "custom", message: "offer/answer signals require sdp", path: ["sdp"] });
    }
    if (signal.type === "ice" && signal.candidate === undefined) {
      ctx.addIssue({
        code: "custom",
        message: "ice signals require candidate",
        path: ["candidate"],
      });
    }
  });

export type WebRtcSignal = z.infer<typeof webrtcSignalSchema>;

/**
 * Server → client: relays a WebRTC signal from the counterpart partner.
 */
export const webrtcSignalRelaySchema = z.object({
  movieDateId: idSchema,
  fromRole: mediaTransferRoleSchema,
  signal: webrtcSignalSchema,
});

export type WebRtcSignalRelay = z.infer<typeof webrtcSignalRelaySchema>;