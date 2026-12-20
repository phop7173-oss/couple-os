import { describe, expect, it } from "vitest";
import {
  CHAT_MESSAGE_MAX_LENGTH,
  chatContentSchema,
  chatMessageRequestSchema,
  chatMessageSchema,
} from "../src/chat";

describe("Movie Date chat schemas (COUPLE-024)", () => {
  it("accepts and trims valid content", () => {
    expect(chatContentSchema.parse("  pause for snacks?  ")).toBe(
      "pause for snacks?",
    );
  });

  it("rejects empty and whitespace-only content", () => {
    expect(chatContentSchema.safeParse("").success).toBe(false);
    expect(chatContentSchema.safeParse("   \n\t ").success).toBe(false);
  });

  it("rejects content over the maximum length", () => {
    expect(
      chatContentSchema.safeParse("a".repeat(CHAT_MESSAGE_MAX_LENGTH)).success,
    ).toBe(true);
    expect(
      chatContentSchema.safeParse("a".repeat(CHAT_MESSAGE_MAX_LENGTH + 1))
        .success,
    ).toBe(false);
  });

  it("validates a client request without any sender identity", () => {
    const parsed = chatMessageRequestSchema.parse({
      movieDateId: "movie-date-0001",
      content: "  hello  ",
      // A client-claimed sender must be stripped, never trusted.
      senderId: "user-other-01",
    });
    expect(parsed).toEqual({
      movieDateId: "movie-date-0001",
      content: "hello",
    });
  });

  it("validates a server broadcast message", () => {
    const message = {
      id: "123e4567-e89b-12d3-a456-426614174000",
      movieDateId: "movie-date-0001",
      senderId: "user-alpha-01",
      content: "hello",
      createdAt: "2026-12-19T12:00:00.000Z",
    };
    expect(chatMessageSchema.parse(message)).toEqual(message);
  });
});
