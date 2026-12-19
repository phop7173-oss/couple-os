import { useCallback, useEffect, useRef, useState } from "react";
import {
  ActivityIndicator,
  Pressable,
  ScrollView,
  Share,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import * as Clipboard from "expo-clipboard";
import type { MovieDateStatus, MovieDateView, PlaybackState, RoomPresence } from "@couple-os/shared";
import { defaultPlaybackState, hasMediaSource } from "@couple-os/shared";
import { EmptyState } from "../components/EmptyState";
import { LocalMediaSection } from "../components/LocalMediaSection";
import { MovieDateChat } from "../components/MovieDateChat";
import {
  createMovieDate,
  fetchMovieDate,
  fetchMyMovieDates,
  setMovieDateMedia,
  setMovieDateReadiness,
  startMovieDate,
} from "../lib/api";
import type { MovieDateSocket } from "../lib/realtime";
import { connectMovieDateSocket } from "../lib/realtime";
import { useIdentity } from "../lib/identity";
import { useCouple } from "../lib/couple";
import type { LocalMediaSource } from "../lib/localMedia";
import { toMediaSource } from "../lib/mediaIdentity";
import { useMediaTransfer } from "../lib/useMediaTransfer";
import type { MediaTransferViewState } from "../lib/useMediaTransfer";
import { AuthGate } from "../navigation/AuthGate";
import { colors } from "../constants/theme";

type Phase =
  | { kind: "setup" }
  | { kind: "loading"; message: string }
  | { kind: "error"; message: string }
  | { kind: "active" };

export interface MovieDateReadinessScreenProps {
  /**
   * Optional shared Movie Date id forwarded from a deep link
   * (`/movie-date?id=…`). When present, the screen enters that shared space
   * directly with the signed-in identity.
   */
  movieDateId?: string | null;
  /**
   * Optional navigation to the Couple area. Provided by the route so the
   * "not connected" empty state can offer a real next action instead of a
   * dead end. Omitted in tests (no router context), where no such button is
   * rendered.
   */
  onConnectCouple?: () => void;
  /**
   * Optional handler that copies a Movie Date ID to the device clipboard.
   * Injectable for tests; defaults to expo-clipboard.
   */
  onCopyMovieDateId?: (id: string) => Promise<void>;
  /**
   * Optional handler that opens the native share sheet for a Movie Date ID.
   * Injectable for tests; defaults to React Native's Share API.
   */
  onShareMovieDateId?: (id: string) => Promise<void>;
}

/**
 * The shared Movie Date experience: create a Movie Date for the
 * authenticated user's couple, join a partner's shared space by its id, and
 * confirm readiness together. The server is the source of truth — creation
 * resolves the couple from membership (the client never chooses partners),
 * and every readiness write is re-fetched and broadcast to the shared room.
 */
export function MovieDateReadinessScreen(
  props: MovieDateReadinessScreenProps,
): React.JSX.Element {
  const { userId } = useIdentity();
  const { state: coupleState } = useCouple();
  const [joinId, setJoinId] = useState("");
  const [createName, setCreateName] = useState("");
  const [phase, setPhase] = useState<Phase>({ kind: "setup" });
  const [view, setView] = useState<MovieDateView | null>(null);
  const [presence, setPresence] = useState<RoomPresence | null>(null);
  const [connected, setConnected] = useState(false);
  const [busy, setBusy] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [myMovieDates, setMyMovieDates] = useState<MovieDateView[] | null>(null);
  const [myMovieDatesError, setMyMovieDatesError] = useState(false);
  const [justCreated, setJustCreated] = useState(false);
  const [creatorLocalSource, setCreatorLocalSource] = useState<LocalMediaSource | null>(null);
  const [playbackState, setPlaybackState] = useState<PlaybackState>(defaultPlaybackState());
  const [applyingRemote, setApplyingRemote] = useState(false);
  const playbackRevisionRef = useRef(0);
  const socketRef = useRef<MovieDateSocket | null>(null);
  const autoEnteredFor = useRef<string | null>(null);

  const closeSocket = useCallback(() => {
    socketRef.current?.disconnect();
    socketRef.current = null;
  }, []);

  useEffect(() => closeSocket, [closeSocket]);

  /** Emits a playback update to the server via the realtime layer. */
  const emitPlaybackUpdate = useCallback(
    (status: "playing" | "paused", position: number) => {
      const socket = socketRef.current;
      if (view === null || socket === null) {
        return;
      }
      socket.emit("playback:update", {
        movieDateId: view.id,
        status,
        position: Math.max(0, position),
      });
    },
    [view],
  );

  const handlePlay = useCallback(
    (position: number) => emitPlaybackUpdate("playing", position),
    [emitPlaybackUpdate],
  );

  const handlePause = useCallback(
    (position: number) => emitPlaybackUpdate("paused", position),
    [emitPlaybackUpdate],
  );

  const handleTimeUpdate = useCallback(
    (position: number) => {
      const socket = socketRef.current;
      if (view === null || socket === null) {
        return;
      }
      socket.emit("playback:update", {
        movieDateId: view.id,
        status: playbackState.status,
        position: Math.max(0, position),
      });
    },
    [view, playbackState.status],
  );

  const enter = useCallback(
    async (id: string, user: string) => {
      closeSocket();
      setPresence(null);
      setPhase({ kind: "loading", message: "Connecting to the shared space…" });
      try {
        const fetched = await fetchMovieDate(id, user);
        setView(fetched);

        const socket = connectMovieDateSocket(user);
        socketRef.current = socket;

        socket.on("connect", () => {
          setConnected(true);
          socket.emit("room:join", { roomKey: id }, (result) => {
            if (result.status === "rejected") {
              setPhase({ kind: "error", message: "You are not a partner in this Movie Date." });
              closeSocket();
              return;
            }
            // Resync authoritative room presence on every (re)join — the
            // server includes it in the join result so a reconnecting
            // partner reflects shared room state immediately.
            if (result.presence !== undefined) {
              setPresence(result.presence);
            }
            // Resync playback state on (re)join so reconnecting clients
            // recover the authoritative session state immediately.
            if (result.playbackState !== undefined) {
              playbackRevisionRef.current = result.playbackState.revision;
              setApplyingRemote(true);
              setPlaybackState(result.playbackState);
              Promise.resolve().then(() => setApplyingRemote(false));
            }
            void fetchMovieDate(id, user)
              .then(setView)
              .catch(() => {
                // keep the last known state; the banner shows connectivity
              });
          });
        });
        socket.on("disconnect", () => setConnected(false));
        socket.on("room:presence", (payload) => setPresence(payload));
        socket.on("readiness:updated", (payload) => setView(payload.state));
        socket.on("date:started", (payload) => setView(payload.state));
        socket.on("media:updated", (payload) => setView(payload.state));
        socket.on("playback:state", (payload) => {
          // Discard any state whose revision is not strictly greater than
          // the last one we applied. This safely handles stale or reordered
          // network events.
          if (payload.state.revision <= playbackRevisionRef.current) {
            return;
          }
          playbackRevisionRef.current = payload.state.revision;
          setApplyingRemote(true);
          setPlaybackState(payload.state);
          Promise.resolve().then(() => setApplyingRemote(false));
        });

        setPhase({ kind: "active" });
      } catch (error) {
        setPhase({ kind: "error", message: messageOf(error, "Failed to load the Movie Date.") });
      }
    },
    [closeSocket],
  );

  const handleJoin = useCallback(() => {
    if (userId === null) {
      return;
    }
    const id = joinId.trim();
    if (id === "") {
      setFormError("Ask your partner for the Movie Date ID, then paste it here.");
      return;
    }
    setFormError(null);
    setJustCreated(false);
    autoEnteredFor.current = id;
    void enter(id, userId);
  }, [joinId, userId, enter]);

  const handleCreate = useCallback(async () => {
    if (userId === null) {
      return;
    }
    if (createName.trim() === "") {
      setFormError("Give your Movie Date a name.");
      return;
    }
    setFormError(null);
    setPhase({ kind: "loading", message: "Creating the Movie Date…" });
    try {
      const created = await createMovieDate({ name: createName.trim() }, userId);
      setJoinId(created.id);
      setCreateName("");
      setJustCreated(true);
      await enter(created.id, userId);
    } catch (error) {
      // Stay on the form: creation was rejected by the server, not by the
      // network. Show the honest reason inline.
      setPhase({ kind: "setup" });
      setFormError(messageOf(error, "Failed to create the Movie Date."));
    }
  }, [createName, userId, enter]);

  // Deep link entry: /movie-date?id=… enters the shared space directly.
  useEffect(() => {
    if (userId === null) {
      return;
    }
    const target = props.movieDateId ?? null;
    if (target === null || autoEnteredFor.current === target) {
      return;
    }
    autoEnteredFor.current = target;
    setJoinId(target);
    setJustCreated(false);
    void enter(target, userId);
  }, [userId, props.movieDateId, enter]);

  /**
   * Couple-centered entry: the setup phase first surfaces the couple's
   * existing Movie Dates so the user can open one without typing an ID. The
   * list comes from the couple-scoped server endpoint, so it can only ever
   * contain the signed-in user's own couple spaces. Create / join-by-ID
   * remain the fallback below.
   */
  const loadMyMovieDates = useCallback(async () => {
    if (userId === null) {
      return;
    }
    try {
      setMyMovieDates((await fetchMyMovieDates(userId)) ?? []);
      setMyMovieDatesError(false);
    } catch {
      setMyMovieDates(null);
      setMyMovieDatesError(true);
    }
  }, [userId]);

  const couplePresent = coupleState.status === "present";
  const inSetup = phase.kind === "setup";
  useEffect(() => {
    if (!couplePresent || !inSetup) {
      return;
    }
    void loadMyMovieDates();
  }, [couplePresent, inSetup, loadMyMovieDates]);

  const handleOpenMovieDate = useCallback(
    (id: string) => {
      if (userId === null) {
        return;
      }
      setJoinId(id);
      setFormError(null);
      setJustCreated(false);
      autoEnteredFor.current = id;
      void enter(id, userId);
    },
    [userId, enter],
  );

  const handleStart = useCallback(async () => {
    if (view === null || !view.canStart || busy || userId === null) {
      return;
    }
    setBusy(true);
    try {
      const updated = await startMovieDate(view.id, userId);
      setView(updated);
    } catch (error) {
      setPhase({ kind: "error", message: messageOf(error, "Failed to start the Movie Date.") });
    } finally {
      setBusy(false);
    }
  }, [view, busy, userId]);

  /**
   * A partner fixes the Movie Date's media by selecting a local video.
   *
   * One Movie Date = one fixed media source: either partner may set it, and
   * only once. Selecting the film is an act of readiness — the server marks
   * that partner ready immediately (the date can never be ready without a
   * fixed film). Only safe metadata crosses to the server; the local file
   * itself is never uploaded.
   */
  const handleMediaSelected = useCallback(
    async (source: LocalMediaSource) => {
      if (view === null || userId === null) {
        return;
      }
      if (hasMediaSource(view.mediaSource)) {
        return;
      }
      setBusy(true);
      try {
const updated = await setMovieDateMedia(view.id, userId, toMediaSource(source));
      setView(updated);
      // Retain the local copy so it can serve the movie to the partner over
      // WebRTC without ever downloading a second copy.
      setCreatorLocalSource(source);
      } catch (error) {
        setPhase({ kind: "error", message: messageOf(error, "Failed to fix the Movie Date media.") });
      } finally {
        setBusy(false);
      }
    },
    [view, userId],
  );

  /**
   * A partner confirms they possess a local copy matching the FIXED media.
   * The LocalMediaSection verifies the fingerprint match locally (it never
   * calls this on a mismatch), so reaching here is an honest confirmation of
   * the SAME movie. It then records the partner's readiness server-side,
   * which is what advances the shared date toward READY/start.
   */
  const handlePartnerMatched = useCallback(async () => {
    if (view === null || userId === null) {
      return;
    }
    if (selfRoleOf(view, userId) === null) {
      return;
    }
    setBusy(true);
    try {
      const updated = await setMovieDateReadiness(view.id, userId, true);
      setView(updated);
    } catch (error) {
      setPhase({ kind: "error", message: messageOf(error, "Failed to confirm your local copy.") });
    } finally {
      setBusy(false);
    }
  }, [view, userId]);

  const copyMovieDateId =
    props.onCopyMovieDateId ??
    (async (id: string) => {
      await Clipboard.setStringAsync(id);
    });
  const shareMovieDateId =
    props.onShareMovieDateId ??
    (async (id: string) => {
      if (typeof Share?.share === "function") {
        await Share.share({
          title: "Movie Date ID",
          message: "Join my Couple OS Movie Date with this ID: " + id,
        });
      }
    });

  return (
    <SafeAreaView style={styles.safe}>
      <View style={styles.header}>
        <Text style={styles.eyebrow}>COUPLE OS</Text>
        <Text style={styles.title}>Movie Date</Text>
        <Text style={styles.headerSubtitle}>Create or join a shared Movie Date with your partner.</Text>
      </View>

      <AuthGate message="Movie Dates live inside your private shared space. Sign in to create or join one.">
        {phase.kind === "setup" && (
<SetupForm
              userId={userId}
              coupleState={coupleState}
              createName={createName}
              setCreateName={setCreateName}
              joinId={joinId}
              setJoinId={setJoinId}
              formError={formError}
              movieDates={myMovieDates}
              movieDatesError={myMovieDatesError}
              onReloadMovieDates={() => void loadMyMovieDates()}
              onOpenMovieDate={handleOpenMovieDate}
              onCreate={() => void handleCreate()}
              onJoin={handleJoin}
              onConnectCouple={props.onConnectCouple}
            />
        )}

        {phase.kind === "loading" && (
          <View style={styles.center}>
            <ActivityIndicator color={colors.accent} />
            <Text style={styles.muted}>{phase.message}</Text>
          </View>
        )}

        {phase.kind === "error" && (
          <View style={styles.center}>
            <Text style={[styles.errorTitle, { color: colors.danger }]}>Something went wrong</Text>
            <Text style={styles.muted}>{phase.message}</Text>
            <Pressable
              style={styles.button}
              onPress={() => {
                closeSocket();
                setFormError(null);
                setJustCreated(false);
                setPhase({ kind: "setup" });
              }}
            >
              <Text style={styles.buttonLabel}>Back to start</Text>
            </Pressable>
          </View>
        )}

        {phase.kind === "active" && view !== null && userId !== null && (
          <ReadinessView
            view={view}
            userId={userId}
            presence={presence}
            connected={connected}
            busy={busy}
            justCreated={justCreated}
            playbackState={playbackState}
            applyingRemote={applyingRemote}
            onStart={handleStart}
            onCopyMovieDateId={copyMovieDateId}
            onShareMovieDateId={shareMovieDateId}
            onLeave={() => {
              closeSocket();
              setPresence(null);
              setView(null);
              setJustCreated(false);
              setPlaybackState(defaultPlaybackState());
              playbackRevisionRef.current = 0;
              setPhase({ kind: "setup" });
            }}
            onPlay={handlePlay}
            onPause={handlePause}
            onTimeUpdate={handleTimeUpdate}
            onMediaSelected={handleMediaSelected}
            onPartnerMatched={handlePartnerMatched}
            socket={socketRef.current}
            resolveLocalUri={
              creatorLocalSource !== null
                ? async () => ({ ok: true as const, uri: creatorLocalSource.uri })
                : undefined
            }
            onVerified={(_source) => handlePartnerMatched()}
          />
        )}
      </AuthGate>
    </SafeAreaView>
  );
}

type SetupCoupleState = ReturnType<typeof useCouple>["state"];

interface SetupFormProps {
  userId: string | null;
  coupleState: SetupCoupleState;
  createName: string;
  setCreateName: (value: string) => void;
  joinId: string;
  setJoinId: (value: string) => void;
  formError: string | null;
  /** The couple's existing Movie Dates for the couple-first browse entry. */
  movieDates: MovieDateView[] | null;
  movieDatesError: boolean;
  onReloadMovieDates: () => void;
  onOpenMovieDate: (id: string) => void;
  onCreate: () => void;
  onJoin: () => void;
  onConnectCouple?: () => void;
}

function SetupForm(props: SetupFormProps): React.JSX.Element {
  return (
    <ScrollView contentContainerStyle={styles.form} keyboardShouldPersistTaps="handled">
      <Text style={styles.formIntro}>
        A Movie Date lives inside your own couple space. Open a Movie Date the two of you already
        have, create a new one to invite your partner, or join one your partner created.
      </Text>

      {props.coupleState.status === "loading" && (
        <View style={styles.center}>
          <ActivityIndicator color={colors.accent} />
          <Text style={styles.muted}>Loading your couple space…</Text>
        </View>
      )}

      {props.coupleState.status === "error" && (
        <EmptyState
          badge="COUPLE SPACE UNAVAILABLE"
          title="Could not reach your couple space"
          body="Your Movie Dates live inside your couple space, which could not be loaded just now. Retry once it responds."
        />
      )}

      {props.coupleState.status === "absent" && (
        <View style={styles.stateCard}>
          <View style={styles.stateBadge}>
            <Text style={styles.stateBadgeText}>NO COUPLE YET</Text>
          </View>
          <Text style={styles.stateTitle}>Connect your couple space first</Text>
          <Text style={styles.mutedLeft}>
            A Movie Date lives inside a couple — the two of you are resolved by the server. Connect
            your shared couple space first, then create a Movie Date here. You can still join a
            Movie Date your partner created and shared with you.
          </Text>
          {props.onConnectCouple !== undefined && (
            <Pressable
              style={styles.button}
              onPress={props.onConnectCouple}
              accessibilityRole="button"
            >
              <Text style={styles.buttonLabel}>Connect your couple</Text>
            </Pressable>
          )}
        </View>
      )}

      {props.coupleState.status === "present" && (
        <View style={styles.createCard}>
          <View style={styles.cardHeaderRow}>
            <Text style={styles.sectionLabel}>YOUR MOVIE DATES</Text>
            <Text style={styles.browseChipText}>COUPLE SPACE</Text>
          </View>

          {props.movieDatesError ? (
            <View style={styles.browseError}>
              <Text style={styles.mutedLeft}>Could not load your Movie Dates just now.</Text>
              <Pressable style={styles.stripButtonRow} onPress={props.onReloadMovieDates} accessibilityRole="button">
                <Text style={styles.stripButtonLabel}>Try again</Text>
              </Pressable>
            </View>
          ) : props.movieDates === null ? (
            <View style={styles.centerRow}>
              <ActivityIndicator color={colors.accent} />
              <Text style={styles.muted}>Loading your Movie Dates…</Text>
            </View>
          ) : props.movieDates.length === 0 ? (
            <Text style={styles.mutedLeft}>
              You have no Movie Dates yet — create one below for your partner to join, or join one
              they already created by its ID.
            </Text>
          ) : (
            props.movieDates.map((date) => (
              <View key={date.id} style={styles.browseRow}>
                <View style={styles.browseInfo}>
                  <Text style={styles.browseName}>{date.name}</Text>
                  <Text style={styles.browseMeta}>
                    {movieDateStatusLabel(date.status)} · {date.id}
                  </Text>
                </View>
                <Pressable
                  style={styles.browseOpenButton}
                  onPress={() => props.onOpenMovieDate(date.id)}
                  accessibilityRole="button"
                >
                  <Text style={styles.browseOpenLabel}>Open</Text>
                </Pressable>
              </View>
            ))
          )}
        </View>
      )}

      {props.coupleState.status === "present" && (
        <View style={styles.createCard}>
          <View style={styles.cardHeaderRow}>
            <Text style={styles.sectionLabel}>CREATE A MOVIE DATE</Text>
            <View style={styles.connectedChip}>
              <Text style={styles.connectedChipText}>COUPLE CONNECTED</Text>
            </View>
          </View>
          <Field
            label="Name"
            value={props.createName}
            onChangeText={props.setCreateName}
            placeholder="Movie Night"
          />
          <Text style={styles.mutedLeft}>
            The Movie Date is saved in your shared space, so you and your partner can return to
            the same one later.
          </Text>
          <Pressable
            style={styles.primaryButton}
            onPress={props.onCreate}
            accessibilityRole="button"
          >
            <Text style={styles.primaryButtonLabel}>Create Movie Date</Text>
          </Pressable>
        </View>
      )}

      <View style={styles.dispatchCard}>
        <Text style={styles.sectionLabel}>JOIN A MOVIE DATE</Text>
        <Text style={styles.mutedLeft}>
          Ask your partner to create a Movie Date and share its ID with you. Enter the ID to join
          the same shared space.
        </Text>
        <Field
          label="Movie Date ID"
          value={props.joinId}
          onChangeText={props.setJoinId}
          placeholder="e.g. a1b2c3d4-e5f6…"
        />
        <Pressable style={styles.button} onPress={props.onJoin} accessibilityRole="button">
          <Text style={styles.buttonLabel}>Join Movie Date</Text>
        </Pressable>
      </View>

      {props.formError !== null && (
        <Text style={[styles.formError, { color: colors.danger }]}>{props.formError}</Text>
      )}
    </ScrollView>
  );
}

function selfRoleOf(view: MovieDateView, userId: string): "A" | "B" | null {
  if (view.partnerA.id === userId) {
    return "A";
  }
  if (view.partnerB.id === userId) {
    return "B";
  }
  return null;
}

function isPresent(presence: RoomPresence | null, userId: string): boolean {
  return presence?.presentUserIds.includes(userId) ?? false;
}

/**
 * The Partner-B "Get movie" surface. Lets the partner who lacks the fixed
 * movie acquire it over WebRTC from the creator, with live progress + cancel.
 * Once verified and promoted, the partner is marked ready and this is hidden.
 */
function TransferGetMovie(props: {
  view: MediaTransferViewState;
  onGetMovie: () => void;
  onCancel: () => void;
  filename: string;
}): React.JSX.Element {
  const { view } = props;
  if (view.kind === "idle") {
    return (
      <View style={styles.getMovieCard}>
        <Text style={styles.mutedLeft}>
          You don't have “{props.filename}” on this device yet. Get it directly from your partner
          over an encrypted peer connection — Couple OS never uploads the movie to any server.
        </Text>
        <Pressable
          style={styles.primaryButton}
          onPress={props.onGetMovie}
          accessibilityRole="button"
        >
          <Text style={styles.primaryButtonLabel}>Get movie</Text>
        </Pressable>
      </View>
    );
  }
  if (view.kind === "requesting") {
    return (
      <View style={styles.getMovieCard}>
        <View style={styles.transferRow}>
          <ActivityIndicator color={colors.accent} />
          <Text style={styles.mutedLeft}>Requesting “{props.filename}” from your partner…</Text>
        </View>
      </View>
    );
  }
  if (view.kind === "transferring") {
    const pct = Math.round(Math.max(0, Math.min(1, view.progress)) * 100);
    return (
      <View style={styles.getMovieCard}>
        <Text style={styles.sectionLabel}>GETTING THE MOVIE</Text>
        <View style={styles.progressTrack}>
          <View style={[styles.progressFill, { width: `${pct}%` }]} />
        </View>
        <View style={styles.transferRow}>
          <Text style={styles.mutedLeft}>Receiving “{props.filename}”… {pct}%</Text>
          <Pressable onPress={props.onCancel} accessibilityRole="button">
            <Text style={styles.link}>Cancel</Text>
          </Pressable>
        </View>
      </View>
    );
  }
  if (view.kind === "ready") {
    return (
      <View style={styles.getMovieCard}>
        <Text style={[styles.statusNote, { color: colors.success }]}>
          Movie received and verified — you're ready to watch together.
        </Text>
      </View>
    );
  }
  return (
    <View style={styles.getMovieCard}>
      <Text style={[styles.statusNote, { color: colors.danger }]}>
        {view.kind === "cancelled"
          ? "Transfer cancelled. You can try again or choose an existing local copy."
          : view.reason ?? "The movie could not be received. You can try again or choose an existing local copy."}
      </Text>
      <Pressable style={styles.primaryButton} onPress={props.onGetMovie} accessibilityRole="button">
        <Text style={styles.primaryButtonLabel}>Try again</Text>
      </Pressable>
    </View>
  );
}

function presenceLabel(view: MovieDateView, presence: RoomPresence | null): string {
  const presentA = isPresent(presence, view.partnerA.id);
  const presentB = isPresent(presence, view.partnerB.id);
  const nothing = presence === null;
  if (nothing) {
    return "Waiting to see who is in the room";
  }
  if (presentA && presentB) {
    return "Both of you are in the room";
  }
  if (presentA) {
    return "Only Partner A is in the room right now";
  }
  if (presentB) {
    return "Only Partner B is in the room right now";
  }
  return "No one is in the room right now";
}

function messageOf(error: unknown, fallback: string): string {
  return error instanceof Error && error.message !== "" ? error.message : fallback;
}

function Field(props: {
  label: string;
  value: string;
  onChangeText: (value: string) => void;
  placeholder: string;
}): React.JSX.Element {
  return (
    <View style={styles.field}>
      <Text style={styles.fieldLabel}>{props.label}</Text>
      <TextInput
        style={styles.input}
        value={props.value}
        onChangeText={props.onChangeText}
        placeholder={props.placeholder}
        placeholderTextColor={colors.textMuted}
        autoCapitalize="none"
        autoCorrect={false}
      />
    </View>
  );
}

interface ReadinessViewProps {
  view: MovieDateView;
  userId: string;
  presence: RoomPresence | null;
  connected: boolean;
  busy: boolean;
  justCreated: boolean;
  playbackState: PlaybackState;
  applyingRemote: boolean;
  onStart: () => void;
  onCopyMovieDateId: (id: string) => Promise<void>;
  onShareMovieDateId: (id: string) => Promise<void>;
  onLeave: () => void;
  onPlay: (position: number) => void;
  onPause: (position: number) => void;
  onTimeUpdate: (position: number) => void;
  onMediaSelected?: (source: LocalMediaSource) => void;
  onPartnerMatched?: () => void;
  /** The live Movie Date socket used for transfer signaling/state events. */
  socket: MovieDateSocket | null;
  /**
   * Resolves the fixed movie's `file://` URI so the sender partner can serve
   * the movie to the other partner over WebRTC. Only provided when this
   * device has the movie locally.
   */
  resolveLocalUri?: () => Promise<{ ok: true; uri: string } | { ok: false; reason: string }>;
  /** Called when the delivered copy is verified + promoted. */
  onVerified?: (source: LocalMediaSource) => void;
}

function ReadinessView(props: ReadinessViewProps): React.JSX.Element {
  const { view } = props;
  const selfRole = selfRoleOf(view, props.userId);
  const selfReady =
    selfRole === "A" ? view.partnerA.ready : selfRole === "B" ? view.partnerB.ready : false;
  const bothReady = view.partnerA.ready && view.partnerB.ready;
  const mediaFixed = hasMediaSource(view.mediaSource);
  const postStart = view.status === "STARTED" || view.status === "COMPLETED";
  const [copied, setCopied] = useState(false);
  // Track whether this device has the fixed movie locally. True when the user
  // selected it (creator/sender) or when a WebRTC transfer completed. When the
  // user fixed the movie, they retain their local copy and can serve it.
  const [hasLocalMovie, setHasLocalMovie] = useState(
    props.resolveLocalUri !== undefined && selfReady,
  );

  // WebRTC media-transfer orchestration: the partner with the movie serves,
  // the partner without it acquires. Either partner may be sender or receiver.
  const transfer = useMediaTransfer({
    socket: props.socket,
    isSender: hasLocalMovie && mediaFixed,
    isReceiver: !hasLocalMovie && mediaFixed,
    movieDate: {
      id: view.id,
      mediaId: view.mediaSource?.id ?? "",
      mediaSource: view.mediaSource ?? null,
    },
    resolveLocalUri: hasLocalMovie ? props.resolveLocalUri : undefined,
    onVerified: (source) => {
      setHasLocalMovie(true);
      props.onVerified?.(source);
    },
  });

  const handleCopy = useCallback(async () => {
    await props.onCopyMovieDateId(view.id);
    setCopied(true);
  }, [props.onCopyMovieDateId, view.id]);

  const handleShare = useCallback(() => {
    void props.onShareMovieDateId(view.id);
  }, [props.onShareMovieDateId, view.id]);

  return (
    <ScrollView contentContainerStyle={styles.active}>
      {!props.connected && (
        <View style={styles.banner}>
          <Text style={styles.bannerText}>Reconnecting… state will re-sync automatically.</Text>
        </View>
      )}

      {props.justCreated && (
        <View style={styles.createdCard}>
          <Text style={styles.createdTitle}>Movie Date created</Text>
          <Text style={styles.createdBody}>
            Share this ID with your partner so they can join the same Movie Date.
          </Text>
          <View style={styles.idRow}>
            <Text style={styles.idLabel}>MOVIE DATE ID</Text>
            <Text selectable style={styles.idValue}>
              {view.id}
            </Text>
          </View>
          <View style={styles.idActions}>
            <Pressable
              onPress={() => void handleCopy()}
              accessibilityRole="button"
              style={styles.idActionButton}
            >
              <Text style={styles.idActionLabel}>{copied ? "Copied" : "Copy ID"}</Text>
            </Pressable>
            <Pressable
              onPress={handleShare}
              accessibilityRole="button"
              style={styles.idActionButton}
            >
              <Text style={styles.idActionLabel}>Share</Text>
            </Pressable>
          </View>
        </View>
      )}

      <View style={styles.card}>
        <Text style={styles.dateName}>{view.name}</Text>
        <StatusBadge status={view.status} />
        <View style={styles.idRow}>
          <Text style={styles.idLabel}>MOVIE DATE ID</Text>
          <Text selectable style={styles.idValue}>
            {view.id}
          </Text>
        </View>
      </View>

      <View style={styles.presenceCard}>
        <Text style={styles.sectionLabel}>THE ROOM</Text>
        <Text style={styles.mutedLeft}>
          {presenceLabel(view, props.presence)}.
          {!props.connected ? " Your connection dropped; reconnecting…" : ""}
        </Text>
      </View>

      <View style={styles.partnersCard}>
        <Text style={styles.sectionLabel}>PARTNERS</Text>
        <PartnerRow
          label="Partner A"
          userId={view.partnerA.id}
          ready={view.partnerA.ready}
          isSelf={selfRole === "A"}
          present={isPresent(props.presence, view.partnerA.id)}
        />
        <PartnerRow
          label="Partner B"
          userId={view.partnerB.id}
          ready={view.partnerB.ready}
          isSelf={selfRole === "B"}
          present={isPresent(props.presence, view.partnerB.id)}
        />
      </View>

      {postStart && (
        <View style={styles.watchingCard}>
          <Text style={styles.watchingTitle}>WATCHING TOGETHER</Text>
          <Text style={styles.watchingBody}>
            {view.status === "COMPLETED"
              ? "Movie completed."
              : "Movie started — enjoy the film together."}
          </Text>
        </View>
      )}

      {selfRole !== null && (
        <MovieDateChat
          socket={props.socket}
          movieDateId={view.id}
          userId={props.userId}
          connected={props.connected}
        />
      )}

      <View style={styles.actionsCard}>
        <Text style={styles.sectionLabel}>YOUR READINESS</Text>

        {selfRole === null ? (
          <Text style={styles.muted}>You are not listed as a partner in this Movie Date.</Text>
        ) : (
          <Text style={styles.statusNote}>
            {selfReady
              ? hasLocalMovie
                ? "Movie ready on this device — you're ready."
                : "You're ready to watch."
              : mediaFixed
                ? "Get the fixed movie on this device to become ready."
                : "Wait for a movie to be fixed for this Movie Date."}
          </Text>
        )}

        {hasMediaSource(view.mediaSource) && (
          <View style={styles.mediaFixedCard}>
            <Text style={styles.sectionLabel}>FIXED MOVIE</Text>
            <Text style={styles.mediaFixedName}>{view.mediaSource.filename}</Text>
            <Text style={styles.mutedLeft}>
              This is the one movie for this Movie Date — it is locked and cannot be changed. Make
              sure you have the same film on your device.
            </Text>
          </View>
        )}

        {postStart && (
          <Text style={styles.statusNote}>
            Movie started — your playback is synchronized with your partner.
          </Text>
        )}
        {!postStart && bothReady && mediaFixed && (
          <Text style={[styles.statusNote, { color: colors.success }]}>
            Ready to watch together. Start when you're both set.
          </Text>
        )}
        {!postStart && !(bothReady && mediaFixed) && selfRole !== null && (
          <Text style={styles.statusNote}>
            {mediaFixed
              ? "Waiting for your partner to be ready"
              : "Waiting for a movie to be fixed for this Movie Date"}
          </Text>
        )}

        <Pressable
          style={[styles.startButton, !view.canStart && styles.startDisabled]}
          onPress={props.onStart}
          disabled={!view.canStart || props.busy}
          accessibilityRole="button"
        >
          {props.busy && <ActivityIndicator color={view.canStart ? colors.background : colors.textMuted} />}
          <Text style={styles.startLabel}>{startLabel(view)}</Text>
        </Pressable>

        <Pressable onPress={props.onLeave} accessibilityRole="button">
          <Text style={styles.link}>Leave this Movie Date</Text>
        </Pressable>
      </View>

      {!postStart && selfRole !== null && !hasMediaSource(view.mediaSource) && (
        <LocalMediaSection
          disabled={props.busy}
          onMediaSelected={props.onMediaSelected}
          heading="PICK THE MOVIE"
          helperText="Choose the video that becomes this Movie Date's single fixed movie. It stays on your device and is never uploaded."
          onPlay={props.onPlay}
          onPause={props.onPause}
          onTimeUpdate={props.onTimeUpdate}
          remoteState={props.playbackState.revision > 0 ? playbackStateProp(props.playbackState) : null}
          applyingRemote={props.applyingRemote}
        />
      )}

      {!postStart && selfRole !== null && mediaFixed && !hasLocalMovie && !selfReady && (
        <TransferGetMovie
          view={transfer.view}
          onGetMovie={() => transfer.start()}
          onCancel={transfer.cancel}
          filename={view.mediaSource!.filename}
        />
      )}

      {!postStart && selfRole !== null && mediaFixed && hasLocalMovie && !selfReady && (
        <LocalMediaSection
          disabled={props.busy}
          confirm={{ source: view.mediaSource! }}
          onMatched={props.onPartnerMatched}
          onMediaSelected={props.onMediaSelected}
          heading="CONFIRM YOUR LOCAL COPY"
          helperText={`Choose the same movie (“${view.mediaSource!.filename}”) saved on this device. If it matches the fixed movie, you become ready.`}
          onPlay={props.onPlay}
          onPause={props.onPause}
          onTimeUpdate={props.onTimeUpdate}
          remoteState={props.playbackState.revision > 0 ? playbackStateProp(props.playbackState) : null}
          applyingRemote={props.applyingRemote}
        />
      )}

      {!postStart && selfRole !== null && mediaFixed && selfReady && (
        <View style={styles.mediaFixedCard}>
          <Text style={styles.sectionLabel}>MOVIE READY</Text>
          <Text style={styles.mutedLeft}>
            “{view.mediaSource!.filename}” is fixed for this Movie Date and ready on your device.
          </Text>
        </View>
      )}
    </ScrollView>
  );
}

/** Normalizes the shared playback state into the section/player prop shape. */
function playbackStateProp(state: PlaybackState): {
  status: "playing" | "paused";
  position: number;
  revision: number;
} {
  return { status: state.status, position: state.position, revision: state.revision };
}

function startLabel(view: MovieDateView): string {
  if (view.status === "STARTED") {
    return "Movie started";
  }
  if (view.status === "COMPLETED") {
    return "Movie completed";
  }
  if (!view.canStart) {
    return !hasMediaSource(view.mediaSource)
      ? "Waiting for a movie to be fixed…"
      : "Waiting for your partner to be ready…";
  }
  return "Start the movie together";
}

function movieDateStatusLabel(status: MovieDateStatus): string {
  switch (status) {
    case "PENDING":
      return "Preparing";
    case "READY":
      return "Ready to start";
    case "STARTED":
      return "Watching";
    case "COMPLETED":
      return "Completed";
    default:
      return status;
  }
}

function StatusBadge(props: { status: MovieDateStatus }): React.JSX.Element {
  const config: Record<MovieDateStatus, { label: string; color: string }> = {
    PENDING: { label: "PREPARING", color: colors.textMuted },
    READY: { label: "READY TO START", color: colors.success },
    STARTED: { label: "WATCHING", color: colors.accent },
    COMPLETED: { label: "COMPLETED", color: colors.textMuted },
  };
  const current = config[props.status];
  return <Text style={[styles.badge, { color: current.color }]}>{current.label}</Text>;
}

function PartnerRow(props: {
  label: string;
  userId: string;
  ready: boolean;
  isSelf: boolean;
  present: boolean;
}): React.JSX.Element {
  return (
    <View style={styles.partnerRow}>
      <View style={styles.partnerIdentity}>
        <Text style={styles.partnerLabel}>
          {props.label} {props.isSelf ? "(you)" : ""}
        </Text>
        <Text style={styles.partnerId}>{props.userId}</Text>
        <View style={styles.presenceLine}>
          <View style={[styles.presenceDot, props.present && styles.presenceDotOn]} />
          <Text style={styles.presenceText}>
            {props.present ? "In the room" : "Not in the room"}
          </Text>
        </View>
      </View>
      <View style={[styles.readyBadge, props.ready && styles.readyBadgeOn]}>
        <Text style={[styles.readyText, props.ready && styles.readyTextOn]}>
          {props.ready ? "READY" : "NOT READY"}
        </Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  safe: {
    flex: 1,
    backgroundColor: colors.background,
    paddingHorizontal: 24,
  },
  header: {
    gap: 6,
    paddingTop: 24,
    paddingBottom: 20,
  },
  eyebrow: {
    color: colors.accent,
    fontSize: 13,
    letterSpacing: 3,
    fontWeight: "700",
  },
  title: {
    color: colors.text,
    fontSize: 28,
    fontWeight: "800",
  },
  headerSubtitle: {
    color: colors.textMuted,
    fontSize: 14,
    lineHeight: 20,
  },
  center: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    gap: 14,
    paddingBottom: 48,
  },
  form: {
    gap: 16,
    paddingBottom: 48,
  },
  formIntro: {
    color: colors.textMuted,
    fontSize: 14,
    lineHeight: 21,
    textAlign: "left",
  },
  field: {
    gap: 6,
  },
  fieldLabel: {
    color: colors.textMuted,
    fontSize: 12,
    letterSpacing: 1,
    fontWeight: "600",
  },
  input: {
    borderColor: colors.border,
    borderRadius: 12,
    borderWidth: 1,
    backgroundColor: colors.surface,
    color: colors.text,
    paddingHorizontal: 14,
    paddingVertical: 12,
    fontSize: 15,
  },
  button: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    borderColor: colors.accent,
    borderRadius: 12,
    borderWidth: 1,
    paddingVertical: 14,
    marginTop: 4,
  },
  buttonActive: {
    backgroundColor: colors.accent,
  },
  buttonLabel: {
    color: colors.accent,
    fontSize: 15,
    fontWeight: "700",
  },
  buttonLabelOn: {
    color: colors.surface,
  },
  secondaryButton: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    borderColor: colors.border,
    borderRadius: 12,
    borderWidth: 1,
    paddingVertical: 14,
    marginTop: 4,
  },
  secondaryButtonLabel: {
    color: colors.text,
    fontSize: 15,
    fontWeight: "600",
  },
  statusNote: {
    color: colors.textMuted,
    fontSize: 13,
    lineHeight: 19,
  },
  watchingCard: {
    borderColor: colors.accent,
    borderRadius: 16,
    borderWidth: 1,
    backgroundColor: colors.surface,
    padding: 16,
    gap: 4,
  },
  mediaFixedCard: {
    borderColor: colors.accent,
    borderRadius: 16,
    borderWidth: 1,
    backgroundColor: colors.surface,
    padding: 16,
    gap: 6,
  },
  mediaFixedName: {
    color: colors.text,
    fontSize: 16,
    fontWeight: "700",
  },
  watchingTitle: {
    color: colors.accent,
    fontSize: 13,
    letterSpacing: 1.5,
    fontWeight: "800",
  },
  watchingBody: {
    color: colors.text,
    fontSize: 14,
    lineHeight: 20,
  },
  primaryButton: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    borderRadius: 12,
    backgroundColor: colors.accent,
    paddingVertical: 15,
    marginTop: 4,
  },
  primaryButtonLabel: {
    color: colors.surface,
    fontSize: 16,
    fontWeight: "800",
  },
  startButton: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    borderRadius: 12,
    backgroundColor: colors.success,
    paddingVertical: 16,
    marginTop: 24,
  },
  startDisabled: {
    backgroundColor: colors.surface,
    opacity: 0.6,
  },
  startLabel: {
    color: colors.text,
    fontSize: 16,
    fontWeight: "700",
  },
  link: {
    color: colors.accent,
    fontSize: 14,
    textAlign: "center",
    marginTop: 16,
  },
  stripButtonRow: {
    alignItems: "center",
    paddingVertical: 8,
  },
  stripButtonLabel: {
    color: colors.accent,
    fontSize: 14,
    fontWeight: "600",
  },
  getMovieCard: {
    borderColor: colors.border,
    borderRadius: 12,
    borderWidth: 1,
    backgroundColor: colors.surface,
    padding: 14,
    gap: 10,
  },
  transferRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 10,
  },
  progressTrack: {
    height: 8,
    borderRadius: 999,
    backgroundColor: colors.border,
    overflow: "hidden",
  },
  progressFill: {
    height: "100%",
    borderRadius: 999,
    backgroundColor: colors.accent,
  },
  createCard: {
    borderColor: colors.border,
    borderRadius: 16,
    borderWidth: 1,
    backgroundColor: colors.surface,
    padding: 16,
    gap: 12,
    marginTop: 4,
  },
  dispatchCard: {
    borderColor: colors.border,
    borderRadius: 16,
    borderWidth: 1,
    backgroundColor: colors.surface,
    padding: 16,
    gap: 12,
    marginTop: 4,
  },
  cardHeaderRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  connectedChip: {
    borderRadius: 999,
    borderColor: colors.success,
    borderWidth: 1,
    paddingHorizontal: 10,
    paddingVertical: 4,
  },
  connectedChipText: {
    color: colors.success,
    fontSize: 10,
    fontWeight: "700",
    letterSpacing: 1,
  },
  browseChipText: {
    color: colors.accent,
    fontSize: 10,
    fontWeight: "700",
    letterSpacing: 1,
  },
  centerRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    paddingVertical: 4,
  },
  browseError: {
    gap: 4,
  },
  browseRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 10,
    paddingVertical: 4,
  },
  browseInfo: {
    flex: 1,
    gap: 2,
  },
  browseName: {
    color: colors.text,
    fontSize: 15,
    fontWeight: "600",
  },
  browseMeta: {
    color: colors.textMuted,
    fontSize: 12,
    lineHeight: 17,
  },
  browseOpenButton: {
    borderColor: colors.accent,
    borderRadius: 10,
    borderWidth: 1,
    paddingHorizontal: 16,
    paddingVertical: 8,
    alignItems: "center",
  },
  browseOpenLabel: {
    color: colors.accent,
    fontSize: 14,
    fontWeight: "700",
  },
  stateCard: {
    borderColor: colors.border,
    borderRadius: 16,
    borderWidth: 1,
    backgroundColor: colors.surface,
    padding: 20,
    gap: 12,
  },
  stateBadge: {
    alignSelf: "flex-start",
    borderRadius: 999,
    borderColor: colors.border,
    borderWidth: 1,
    paddingHorizontal: 12,
    paddingVertical: 4,
  },
  stateBadgeText: {
    color: colors.accent,
    fontSize: 11,
    fontWeight: "700",
    letterSpacing: 1.5,
  },
  stateTitle: {
    color: colors.text,
    fontSize: 18,
    fontWeight: "700",
  },
  formError: {
    color: colors.danger,
    fontSize: 14,
    lineHeight: 20,
  },
  active: {
    gap: 16,
    paddingBottom: 48,
  },
  banner: {
    backgroundColor: "#2A2438",
    borderRadius: 12,
    padding: 12,
  },
  bannerText: {
    color: colors.text,
    fontSize: 13,
  },
  card: {
    borderColor: colors.border,
    borderRadius: 16,
    borderWidth: 1,
    backgroundColor: colors.surface,
    padding: 20,
    gap: 8,
  },
  createdCard: {
    borderColor: colors.success,
    borderRadius: 16,
    borderWidth: 1,
    backgroundColor: colors.surface,
    padding: 16,
    gap: 6,
  },
  createdTitle: {
    color: colors.success,
    fontSize: 16,
    fontWeight: "700",
  },
  createdBody: {
    color: colors.textMuted,
    fontSize: 13,
    lineHeight: 19,
  },
  idRow: {
    marginTop: 8,
    gap: 2,
  },
  idLabel: {
    color: colors.textMuted,
    fontSize: 10,
    letterSpacing: 1.5,
    fontWeight: "700",
  },
  idValue: {
    color: colors.text,
    fontSize: 13,
    fontWeight: "600",
  },
  idActions: {
    flexDirection: "row",
    gap: 8,
    marginTop: 4,
  },
  idActionButton: {
    flex: 1,
    borderColor: colors.accent,
    borderRadius: 12,
    borderWidth: 1,
    paddingVertical: 10,
    alignItems: "center",
  },
  idActionLabel: {
    color: colors.accent,
    fontSize: 14,
    fontWeight: "700",
  },
  presenceCard: {
    borderColor: colors.border,
    borderRadius: 16,
    borderWidth: 1,
    backgroundColor: colors.surface,
    padding: 16,
    gap: 4,
  },
  partnersCard: {
    borderColor: colors.border,
    borderRadius: 16,
    borderWidth: 1,
    backgroundColor: colors.surface,
    padding: 16,
    gap: 10,
  },
  actionsCard: {
    borderColor: colors.border,
    borderRadius: 16,
    borderWidth: 1,
    backgroundColor: colors.surface,
    padding: 16,
    gap: 12,
    marginTop: 4,
  },
  dateName: {
    color: colors.text,
    fontSize: 20,
    fontWeight: "700",
  },
  badge: {
    fontSize: 12,
    letterSpacing: 1.5,
    fontWeight: "700",
  },
  sectionLabel: {
    color: colors.textMuted,
    fontSize: 12,
    letterSpacing: 1.5,
    fontWeight: "600",
    marginTop: 0,
  },
  partnerRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    borderColor: colors.border,
    borderRadius: 12,
    borderWidth: 1,
    backgroundColor: colors.surface,
    padding: 14,
  },
  partnerIdentity: {
    gap: 2,
  },
  partnerLabel: {
    color: colors.text,
    fontSize: 15,
    fontWeight: "600",
  },
  partnerId: {
    color: colors.textMuted,
    fontSize: 12,
  },
  presenceLine: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    marginTop: 6,
  },
  presenceDot: {
    width: 8,
    height: 8,
    borderRadius: 999,
    backgroundColor: colors.border,
  },
  presenceDotOn: {
    backgroundColor: colors.success,
  },
  presenceText: {
    color: colors.textMuted,
    fontSize: 12,
  },
  readyBadge: {
    borderRadius: 999,
    borderWidth: 1,
    borderColor: colors.border,
    paddingHorizontal: 12,
    paddingVertical: 6,
  },
  readyBadgeOn: {
    borderColor: colors.success,
  },
  readyText: {
    color: colors.textMuted,
    fontSize: 11,
    fontWeight: "700",
    letterSpacing: 1,
  },
  readyTextOn: {
    color: colors.success,
  },
  errorTitle: {
    fontSize: 18,
    fontWeight: "700",
  },
  muted: {
    color: colors.textMuted,
    fontSize: 14,
    lineHeight: 20,
    textAlign: "center",
  },
  mutedLeft: {
    color: colors.textMuted,
    fontSize: 13,
    lineHeight: 19,
    textAlign: "left",
  },
});
