import { useCallback, useEffect, useRef, useState } from "react";
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { CHAT_MESSAGE_MAX_LENGTH, type ChatMessage } from "@couple-os/shared";
import type { MovieDateSocket } from "../lib/realtime";
import { colors } from "../constants/theme";

export interface MovieDateChatProps {
  /** The live Movie Date socket (same connection as readiness/playback). */
  socket: MovieDateSocket | null;
  /** The Movie Date room this chat is scoped to. */
  movieDateId: string;
  /** The signed-in user's id, used only to label own messages. */
  userId: string;
  /** Whether the realtime socket is currently connected. */
  connected: boolean;
}

/**
 * Live chat inside the authorized Movie Date room (COUPLE-024).
 *
 * Chat is ephemeral and session-scoped: messages live only in this
 * component's memory, are deduplicated by server message id, and are
 * cleared on disconnect/reconnect and when leaving the room — there is no
 * history replay and no fabricated history. Sender identity in every
 * message is server-derived; this component only labels own vs partner.
 * Text only: no media, URI, or file can be sent through chat.
 */
export function MovieDateChat(props: MovieDateChatProps): React.JSX.Element {
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [draft, setDraft] = useState("");
  const [sending, setSending] = useState(false);
  const [sendError, setSendError] = useState<string | null>(null);
  const counterRef = useRef(0);

  const { socket, movieDateId } = props;

  // A new room (or a new socket) starts with a clean chat: messages from a
  // previous session/room must never leak into this one.
  useEffect(() => {
    setMessages([]);
    setSendError(null);
    setSending(false);
  }, [socket, movieDateId]);

  useEffect(() => {
    if (socket === null) {
      return;
    }
    const onMessage = (message: ChatMessage) => {
      if (message.movieDateId !== movieDateId) {
        return;
      }
      setMessages((previous) =>
        previous.some((existing) => existing.id === message.id)
          ? previous
          : [...previous, message],
      );
    };
    const onDisconnect = () => {
      // Live-session-only: a disconnect ends the chat session. Reconnect
      // rejoins the room with an empty chat instead of stale history.
      setMessages([]);
      setSending(false);
    };
    socket.on("chat:message", onMessage);
    socket.on("disconnect", onDisconnect);
    return () => {
      socket.off("chat:message", onMessage);
      socket.off("disconnect", onDisconnect);
    };
  }, [socket, movieDateId]);

  const trimmed = draft.trim();
  const canSend =
    socket !== null && props.connected && !sending && trimmed.length > 0;

  const handleSend = useCallback(() => {
    if (socket === null || trimmed.length === 0 || sending) {
      return;
    }
    if (!props.connected) {
      setSendError("You're reconnecting — wait a moment, then send again.");
      return;
    }
    counterRef.current += 1;
    const clientMessageId = `chat-${Date.now().toString(36)}-${counterRef.current}`;
    setSending(true);
    setSendError(null);
    socket.emit(
      "chat:message",
      {
        movieDateId,
        content: trimmed.slice(0, CHAT_MESSAGE_MAX_LENGTH),
        clientMessageId,
      },
      (result) => {
        setSending(false);
        if (result.status === "sent") {
          setDraft("");
          // The broadcast normally appends the message; appending the ack
          // copy too (deduped by id) keeps the sender's list correct even
          // if the broadcast raced the ack.
          setMessages((previous) =>
            previous.some((existing) => existing.id === result.message.id)
              ? previous
              : [...previous, result.message],
          );
        } else {
          setSendError(
            result.reason === "unauthorized"
              ? "That message couldn't be sent to this Movie Date room."
              : "That message couldn't be sent. Keep it under 500 characters.",
          );
        }
      },
    );
  }, [socket, trimmed, sending, props.connected, movieDateId]);

  return (
    <KeyboardAvoidingView
      style={styles.card}
      behavior={Platform.OS === "ios" ? "padding" : undefined}
    >
      <Text style={styles.sectionLabel}>CHAT</Text>
      <Text style={styles.hint}>
        Messages are live only — they disappear when you leave or reconnect.
      </Text>

      {messages.length === 0 ? (
        <Text style={styles.empty}>
          No messages yet. Say hi to your partner.
        </Text>
      ) : (
        <View style={styles.list}>
          {messages.map((message) => {
            const own = message.senderId === props.userId;
            return (
              <View
                key={message.id}
                style={[styles.bubble, own ? styles.bubbleOwn : styles.bubblePartner]}
              >
                <Text style={styles.meta}>
                  {own ? "You" : "Partner"} · {formatTime(message.createdAt)}
                </Text>
                <Text style={styles.content}>{message.content}</Text>
              </View>
            );
          })}
        </View>
      )}

      {sendError !== null && <Text style={styles.error}>{sendError}</Text>}

      <View style={styles.composer}>
        <TextInput
          style={styles.input}
          value={draft}
          onChangeText={setDraft}
          placeholder="Message your partner…"
          placeholderTextColor={colors.textMuted}
          maxLength={CHAT_MESSAGE_MAX_LENGTH}
          editable={!sending}
          returnKeyType="send"
          onSubmitEditing={handleSend}
          accessibilityLabel="Chat message"
        />
        <Pressable
          style={[styles.sendButton, !canSend && styles.sendDisabled]}
          onPress={handleSend}
          disabled={!canSend}
          accessibilityRole="button"
          accessibilityLabel="Send chat message"
        >
          {sending ? (
            <ActivityIndicator color={colors.surface} />
          ) : (
            <Text style={styles.sendLabel}>Send</Text>
          )}
        </Pressable>
      </View>
    </KeyboardAvoidingView>
  );
}

function formatTime(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) {
    return "";
  }
  const hours = date.getHours().toString().padStart(2, "0");
  const minutes = date.getMinutes().toString().padStart(2, "0");
  return `${hours}:${minutes}`;
}

const styles = StyleSheet.create({
  card: {
    borderColor: colors.border,
    borderRadius: 16,
    borderWidth: 1,
    backgroundColor: colors.surface,
    padding: 16,
    gap: 10,
  },
  sectionLabel: {
    color: colors.textMuted,
    fontSize: 12,
    letterSpacing: 1.5,
    fontWeight: "700",
  },
  hint: {
    color: colors.textMuted,
    fontSize: 12,
    lineHeight: 17,
  },
  empty: {
    color: colors.textMuted,
    fontSize: 14,
    lineHeight: 20,
  },
  list: {
    gap: 8,
  },
  bubble: {
    borderRadius: 12,
    borderWidth: 1,
    paddingHorizontal: 12,
    paddingVertical: 8,
    gap: 2,
    maxWidth: "88%",
  },
  bubbleOwn: {
    alignSelf: "flex-end",
    borderColor: colors.accent,
  },
  bubblePartner: {
    alignSelf: "flex-start",
    borderColor: colors.border,
  },
  meta: {
    color: colors.textMuted,
    fontSize: 11,
    fontWeight: "600",
  },
  content: {
    color: colors.text,
    fontSize: 15,
    lineHeight: 20,
  },
  error: {
    color: colors.danger,
    fontSize: 13,
    lineHeight: 18,
  },
  composer: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  input: {
    flex: 1,
    borderColor: colors.border,
    borderRadius: 12,
    borderWidth: 1,
    backgroundColor: colors.background,
    color: colors.text,
    paddingHorizontal: 14,
    paddingVertical: 10,
    fontSize: 15,
  },
  sendButton: {
    borderRadius: 12,
    backgroundColor: colors.accent,
    paddingHorizontal: 16,
    paddingVertical: 11,
    alignItems: "center",
    justifyContent: "center",
    minWidth: 68,
  },
  sendDisabled: {
    opacity: 0.45,
  },
  sendLabel: {
    color: colors.surface,
    fontSize: 15,
    fontWeight: "700",
  },
});
