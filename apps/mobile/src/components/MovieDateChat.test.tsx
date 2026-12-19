import { describe, expect, it } from "vitest";
import { act } from "react";
import { createRoot } from "test-renderer";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

// COUPLE-024 — Movie Date chat: ephemeral room chat UI. Messages render with
// sender labels, duplicates are ignored, send is disabled for empty drafts,
// a rejected send surfaces an error and keeps the draft, and disconnect
// clears the session (no fabricated history on reconnect).
import type { ChatMessage } from "@couple-os/shared";
import type { MovieDateSocket } from "../lib/realtime";
import { MovieDateChat } from "./MovieDateChat";

const MOVIE_DATE_ID = "movie-date-0001";
const SELF = "user-alpha-01";
const PARTNER = "user-bravo-01";

interface FakeSocket {
  socket: MovieDateSocket;
  emitFromServer: (event: string, payload: unknown) => void;
  sent: Array<{ event: string; payload: unknown }>;
  setAckResult: (result: unknown) => void;
}

function createFakeSocket(): FakeSocket {
  const handlers = new Map<string, Array<(payload: unknown) => void>>();
  const sent: Array<{ event: string; payload: unknown }> = [];
  let ackResult: unknown = null;
  const fake = {
    on(event: string, cb: (payload: unknown) => void) {
      const list = handlers.get(event) ?? [];
      list.push(cb);
      handlers.set(event, list);
      return fake;
    },
    off(event: string, cb: (payload: unknown) => void) {
      handlers.set(
        event,
        (handlers.get(event) ?? []).filter((handler) => handler !== cb),
      );
      return fake;
    },
    emit(event: string, payload: unknown, ack?: (result: unknown) => void) {
      sent.push({ event, payload });
      if (event === "chat:message" && ack !== undefined) {
        const content = (payload as { content: string }).content;
        ack(
          ackResult ?? {
            status: "sent",
            message: makeMessage("msg-sent-0001", SELF, content),
          },
        );
      }
      return true;
    },
  };
  return {
    socket: fake as unknown as MovieDateSocket,
    emitFromServer: (event, payload) => {
      for (const handler of handlers.get(event) ?? []) handler(payload);
    },
    sent,
    setAckResult: (result) => {
      ackResult = result;
    },
  };
}

function makeMessage(id: string, senderId: string, content: string): ChatMessage {
  return {
    id,
    movieDateId: MOVIE_DATE_ID,
    senderId,
    content,
    createdAt: "2026-12-19T12:05:00.000Z",
  };
}

function renderChat(fake: FakeSocket): ReturnType<typeof createRoot> {
  const root = createRoot();
  act(() => {
    root.render(
      <MovieDateChat
        socket={fake.socket}
        movieDateId={MOVIE_DATE_ID}
        userId={SELF}
        connected
      />,
    );
  });
  return root;
}

function collectText(node: unknown, out: string[] = []): string[] {
  if (typeof node === "string") {
    out.push(node);
    return out;
  }
  if (Array.isArray(node)) {
    node.forEach((child) => collectText(child, out));
    return out;
  }
  if (node !== null && typeof node === "object") {
    const children = (node as { children?: unknown[] }).children ?? [];
    children.forEach((child) => collectText(child, out));
  }
  return out;
}

function textOf(root: ReturnType<typeof createRoot>): string {
  return collectText(root.container.toJSON()).join(" ");
}

function findInput(root: ReturnType<typeof createRoot>) {
  return root.container.queryAll(
    (instance) => instance.props?.placeholder === "Message your partner…",
  )[0];
}

function findSend(root: ReturnType<typeof createRoot>) {
  return root.container.queryAll(
    (instance) => instance.props?.accessibilityLabel === "Send chat message",
  )[0];
}

describe("MovieDateChat (COUPLE-024)", () => {
  it("renders empty state and disables send for an empty draft", () => {
    const fake = createFakeSocket();
    const root = renderChat(fake);
    expect(textOf(root)).toContain("No messages yet");
    expect(findSend(root).props.disabled).toBe(true);

    act(() => {
      findInput(root).props.onChangeText("   ");
    });
    expect(findSend(root).props.disabled).toBe(true);
  });

  it("sends a trimmed message and shows it once despite broadcast + ack", () => {
    const fake = createFakeSocket();
    const root = renderChat(fake);

    act(() => {
      findInput(root).props.onChangeText("  hello partner  ");
    });
    expect(findSend(root).props.disabled).toBe(false);
    act(() => {
      findSend(root).props.onPress();
    });

    expect(fake.sent).toHaveLength(1);
    expect(fake.sent[0]?.event).toBe("chat:message");
    expect(fake.sent[0]?.payload).toMatchObject({
      movieDateId: MOVIE_DATE_ID,
      content: "hello partner",
    });
    // The same message arriving again via broadcast must not duplicate.
    act(() => {
      fake.emitFromServer(
        "chat:message",
        makeMessage("msg-sent-0001", SELF, "hello partner"),
      );
    });
    const occurrences = textOf(root).split("hello partner").length - 1;
    expect(occurrences).toBe(1);
    expect(textOf(root)).toContain("You");
    // Draft cleared after a successful send.
    expect(findInput(root).props.value).toBe("");
  });

  it("shows partner messages with a Partner label and ignores other rooms", () => {
    const fake = createFakeSocket();
    const root = renderChat(fake);
    act(() => {
      fake.emitFromServer(
        "chat:message",
        makeMessage("msg-partner-01", PARTNER, "great scene"),
      );
      fake.emitFromServer("chat:message", {
        ...makeMessage("msg-other-0001", PARTNER, "wrong room"),
        movieDateId: "movie-date-9999",
      });
    });
    expect(textOf(root)).toContain("Partner");
    expect(textOf(root)).toContain("great scene");
    expect(textOf(root)).not.toContain("wrong room");
  });

  it("surfaces a rejected send and keeps the draft", () => {
    const fake = createFakeSocket();
    fake.setAckResult({ status: "rejected", reason: "unauthorized" });
    const root = renderChat(fake);
    act(() => {
      findInput(root).props.onChangeText("are you there?");
    });
    act(() => {
      findSend(root).props.onPress();
    });
    expect(textOf(root)).toContain("couldn't be sent");
    expect(findInput(root).props.value).toBe("are you there?");
  });

  it("clears messages on disconnect so reconnect shows no history", () => {
    const fake = createFakeSocket();
    const root = renderChat(fake);
    act(() => {
      fake.emitFromServer(
        "chat:message",
        makeMessage("msg-partner-02", PARTNER, "before disconnect"),
      );
    });
    expect(textOf(root)).toContain("before disconnect");
    act(() => {
      fake.emitFromServer("disconnect", undefined);
    });
    expect(textOf(root)).not.toContain("before disconnect");
    expect(textOf(root)).toContain("No messages yet");
  });
});
