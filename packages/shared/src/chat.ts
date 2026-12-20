import { z } from "zod";
import { idSchema } from "./ids";
import { isoTimestampSchema } from "./time";

/**
 * Movie Date chat (COUPLE-024) shared schemas.
 *
 * Chat is scoped to a live, authorized Movie Date room and is ephemeral:
 * messages exist only in client memory for the current session. There is
 * no persistent chat storage and no history replay after reconnect.
 *
 * A message carries text only. It must never transmit a movie file, movie
 * bytes, a local URI, a filesystem path, or private local media metadata.
 */

/** Maximum length of a chat message, after trimming surrounding whitespace. */
export const CHAT_MESSAGE_MAX_LENGTH = 500;

/**
 * Chat message content: non-empty after trimming, at most
 * {@link CHAT_MESSAGE_MAX_LENGTH} characters. The parsed value is the
 * trimmed text, so what is validated is exactly what is broadcast.
 */
export const chatContentSchema = z
  .string()
  .trim()
  .min(1)
  .max(CHAT_MESSAGE_MAX_LENGTH);

export type ChatContent = z.infer<typeof chatContentSchema>;

/**
 * Client → server chat request. The client supplies only the room it is
 * already a member of and the text; sender identity is never client-claimed
 * (the server derives it from the authenticated socket). `clientMessageId`
 * is an optional client-generated id echoed back in the broadcast so the
 * sending client can reconcile/dedupe its own message.
 */
export const chatMessageRequestSchema = z.object({
  movieDateId: idSchema,
  content: chatContentSchema,
  clientMessageId: idSchema.optional(),
});

export type ChatMessageRequest = z.infer<typeof chatMessageRequestSchema>;

/**
 * Server → client chat broadcast. `id` and `createdAt` are server-generated
 * and `senderId` is server-derived from the authenticated socket identity,
 * never taken from the client's payload.
 */
export const chatMessageSchema = z.object({
  id: idSchema,
  movieDateId: idSchema,
  senderId: idSchema,
  content: chatContentSchema,
  createdAt: isoTimestampSchema,
  clientMessageId: idSchema.optional(),
});

export type ChatMessage = z.infer<typeof chatMessageSchema>;
