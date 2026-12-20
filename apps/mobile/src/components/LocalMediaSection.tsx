import { useCallback, useState } from "react";
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from "react-native";
import type { MediaSource } from "@couple-os/shared";
import { colors } from "../constants/theme";
import type { LocalMediaSource } from "../lib/localMedia";
import { pickLocalVideo } from "../lib/localMediaPicker";
import { mediaMatchesSource } from "../lib/mediaIdentity";
import { LocalMediaPlayer } from "./LocalMediaPlayer";

export interface LocalMediaSectionProps {
  /**
   * The picker to open when the user chooses "Select local media". Injectable
   * for tests so every selection outcome can be exercised without touching
   * native modules; defaults to the real platform picker.
   */
  pick?: () => Promise<import("../lib/localMedia").LocalMediaPick>;
  /** Disable selecting (e.g. while a shared action is in flight). */
  disabled?: boolean;
  /**
   * Playback event callbacks forwarded to the media player when media is
   * selected. The parent (MovieDateReadinessScreen) wires these to the
   * realtime layer for synchronization.
   */
  onPlay?: (position: number) => void;
  onPause?: (position: number) => void;
  onTimeUpdate?: (position: number) => void;
  /** Authoritative remote playback state received from a partner. */
  remoteState?: {
    status: "playing" | "paused";
    position: number;
    revision?: number;
  } | null;
  /** Must be `true` while applying remote state to suppress feedback. */
  applyingRemote?: boolean;
  /**
   * Fired after a local video is successfully selected. Receives the local
   * media (client-side only). The parent uses this to declare the FIXED
   * Movie Date media source — safe metadata only, never uploaded.
   */
  onMediaSelected?: (source: import("../lib/localMedia").LocalMediaSource) => void;
  /**
   * When present, this section runs in "confirm matching copy" mode: a
   * partner has already learned the FIXED media source and must select a
   * local copy of the SAME movie. A pick whose fingerprint matches calls
   * `onMatched`; a non-matching pick shows an honest mismatch instead.
   * Safe metadata only — bytes and local URIs are never uploaded.
   */
  confirm?: { source: MediaSource };
  /** Called when a confirm-mode pick matches the FIXED media source. */
  onMatched?: (source: LocalMediaSource) => void;
  /** Override the card heading (defaults to "YOUR LOCAL MEDIA"). */
  heading?: string;
  /** Override the intro helper text under the heading. */
  helperText?: string;
  /**
   * Suppress this section's own player (COUPLE-023C). The readiness screen
   * owns a persistent watch player bound to the retained local source once
   * media is fixed; rendering a second player here would double-play audio
   * and split sync. Selection outcomes are unaffected.
   */
  hidePlayer?: boolean;
}

type SelectionState =
  | { kind: "idle" }
  | { kind: "selecting" }
  | { kind: "success"; source: LocalMediaSource }
  | { kind: "cancelled" }
  | { kind: "permissionDenied"; reason: string }
  | { kind: "unsupported"; reason: string }
  | { kind: "unavailable"; reason: string }
  | { kind: "mismatch"; source: LocalMediaSource };

/**
 * The "Select local media" action inside the Movie Date experience.
 *
 * Only an authenticated user inside an already-authorized Movie Date reaches
 * this section (it renders within the active readiness view). Selection uses
 * the platform picker — the filesystem is never enumerated and arbitrary
 * paths are never accepted. Every outcome surfaces a clear, honest state, and
 * repeated selection is prevented while a selection is being processed.
 *
 * Two modes:
 * - Creator picks the FIXED movie (no `confirm`): fires `onMediaSelected`.
 * - Partner confirms they possess a matching copy of the FIXED movie
 *   (`confirm` present): a matching pick fires `onMatched`, a non-matching
 *   pick reports a mismatch so the partner can never claim ready on the wrong
 *   file.
 */
export function LocalMediaSection(props: LocalMediaSectionProps): React.JSX.Element {
  const [state, setState] = useState<SelectionState>({ kind: "idle" });
  const doPick = props.pick ?? pickLocalVideo;
  const confirmMode = props.confirm !== undefined;

  const handleSelect = useCallback(async () => {
    if (props.disabled || state.kind === "selecting") {
      return;
    }
    setState({ kind: "selecting" });
    try {
      const result = await doPick();
      switch (result.status) {
        case "success":
          if (props.confirm !== undefined) {
            const matched = mediaMatchesSource(result.source, props.confirm.source);
            if (matched) {
              setState({ kind: "success", source: result.source });
              props.onMatched?.(result.source);
            } else {
              setState({ kind: "mismatch", source: result.source });
              props.onMediaSelected?.(result.source);
            }
          } else {
            setState({ kind: "success", source: result.source });
            props.onMediaSelected?.(result.source);
          }
          break;
        case "cancelled":
          setState({ kind: "cancelled" });
          break;
        case "permissionDenied":
          setState({ kind: "permissionDenied", reason: result.reason });
          break;
        case "unsupported":
          setState({ kind: "unsupported", reason: result.reason });
          break;
        case "unavailable":
          setState({ kind: "unavailable", reason: result.reason });
          break;
      }
    } catch {
      setState({ kind: "unavailable", reason: "The selected media could not be accessed." });
    }
  }, [doPick, state.kind, props.disabled, props.confirm, props.onMatched, props.onMediaSelected]);

  const busy = state.kind === "selecting";

  return (
    <View style={styles.card}>
      <Text style={styles.sectionLabel}>{props.heading ?? "YOUR LOCAL MEDIA"}</Text>
      <Text style={styles.mutedLeft}>
        {props.helperText ??
          "Choose a video saved on this device. The file stays on your device and is not uploaded."}
      </Text>

      {state.kind === "mismatch" && (
        <View style={styles.errorBlock}>
          <Text style={[styles.errorText, { color: colors.danger }]}>
            This file does not match the movie fixed for this Movie Date. Choose the{" "}
            {props.confirm?.source.filename ?? "same"} video instead.
          </Text>
        </View>
      )}

      {state.kind === "success" ? (
        <View style={styles.mediaWrap}>
          <Text style={styles.filename}>
            {state.source.filename ?? "Selected video"}
          </Text>
          {!props.hidePlayer && (
            <LocalMediaPlayer
              source={state.source}
              onPlay={props.onPlay}
              onPause={props.onPause}
              onTimeUpdate={props.onTimeUpdate}
              remoteState={props.remoteState}
              applyingRemote={props.applyingRemote}
            />
          )}
          <Pressable
            style={styles.stripButton}
            onPress={handleSelect}
            disabled={props.disabled || busy}
            accessibilityRole="button"
          >
            <Text style={styles.stripButtonLabel}>
              {confirmMode ? "Choose a different local copy" : "Choose a different video"}
            </Text>
          </Pressable>
        </View>
      ) : (
        <Pressable
          style={[styles.selectButton, (props.disabled || busy) && styles.selectDisabled]}
          onPress={handleSelect}
          disabled={props.disabled || busy}
          accessibilityRole="button"
        >
          {busy && <ActivityIndicator color={colors.accent} />}
          <Text style={styles.selectButtonLabel}>
            {busy
              ? "Selecting media…"
              : confirmMode
                ? "Choose my matching local copy"
                : "Select local media"}
          </Text>
        </Pressable>
      )}

      {state.kind === "cancelled" && (
        <Text style={[styles.statusNote, { color: colors.textMuted }]}>
          No media selected — you are back in your Movie Date and can keep going.
        </Text>
      )}

      {state.kind === "permissionDenied" && (
        <MediaError
          reason={state.reason}
          action="Permission denied — tap to request media access again"
          onAction={handleSelect}
        />
      )}

      {state.kind === "unsupported" && (
        <MediaError
          reason={state.reason}
          action="Try again with a supported video"
          onAction={handleSelect}
        />
      )}

      {state.kind === "unavailable" && (
        <MediaError
          reason={state.reason}
          action="Try again"
          onAction={handleSelect}
        />
      )}
    </View>
  );
}

function MediaError(props: {
  reason: string;
  action: string;
  onAction: () => void;
}): React.JSX.Element {
  return (
    <View style={styles.errorBlock}>
      <Text style={[styles.errorText, { color: colors.danger }]}>{props.reason}</Text>
      <Pressable style={styles.stripButton} onPress={props.onAction} accessibilityRole="button">
        <Text style={styles.stripButtonLabel}>{props.action}</Text>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    borderColor: colors.border,
    borderRadius: 16,
    borderWidth: 1,
    backgroundColor: colors.surface,
    padding: 16,
    gap: 10,
    marginTop: 4,
  },
  sectionLabel: {
    color: colors.textMuted,
    fontSize: 12,
    letterSpacing: 1.5,
    fontWeight: "600",
  },
  mutedLeft: {
    color: colors.textMuted,
    fontSize: 13,
    lineHeight: 19,
    textAlign: "left",
  },
  selectButton: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    borderColor: colors.accent,
    borderRadius: 12,
    borderWidth: 1,
    paddingVertical: 14,
    marginTop: 2,
  },
  selectDisabled: {
    opacity: 0.6,
  },
  selectButtonLabel: {
    color: colors.accent,
    fontSize: 15,
    fontWeight: "700",
  },
  stripButton: {
    alignItems: "center",
    paddingVertical: 8,
    marginTop: 4,
  },
  stripButtonLabel: {
    color: colors.accent,
    fontSize: 14,
    fontWeight: "600",
  },
  errorBlock: {
    gap: 4,
  },
  errorText: {
    fontSize: 13,
    lineHeight: 19,
    textAlign: "left",
  },
  statusNote: {
    fontSize: 13,
    lineHeight: 19,
    textAlign: "left",
  },
  mediaWrap: {
    gap: 12,
  },
  filename: {
    color: colors.text,
    fontSize: 14,
    fontWeight: "600",
  },
});
