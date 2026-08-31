import { useCallback, useEffect, useRef, useState } from "react";
import {
  ActivityIndicator,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import type { MovieDateStatus, MovieDateView } from "@couple-os/shared";
import type { RoomPresence } from "@couple-os/shared";
import { EmptyState } from "../components/EmptyState";
import {
  createMovieDate,
  fetchMovieDate,
  setMovieDateReadiness,
  startMovieDate,
} from "../lib/api";
import type { MovieDateSocket } from "../lib/realtime";
import { connectMovieDateSocket } from "../lib/realtime";
import { useIdentity } from "../lib/identity";
import { useCouple } from "../lib/couple";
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
  const [justCreated, setJustCreated] = useState(false);
  const socketRef = useRef<MovieDateSocket | null>(null);
  const autoEnteredFor = useRef<string | null>(null);

  const closeSocket = useCallback(() => {
    socketRef.current?.disconnect();
    socketRef.current = null;
  }, []);

  useEffect(() => closeSocket, [closeSocket]);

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

  const handleToggleReady = useCallback(async () => {
    if (view === null || busy || userId === null) {
      return;
    }
    const selfRole = selfRoleOf(view, userId);
    if (selfRole === null) {
      setPhase({ kind: "error", message: "You are not a partner in this Movie Date." });
      return;
    }
    const ready = selfRole === "A" ? !view.partnerA.ready : !view.partnerB.ready;
    setBusy(true);
    try {
      const updated = await setMovieDateReadiness(view.id, userId, ready);
      setView(updated);
    } catch (error) {
      setPhase({ kind: "error", message: messageOf(error, "Failed to update readiness.") });
    } finally {
      setBusy(false);
    }
  }, [view, busy, userId]);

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
            onToggleReady={handleToggleReady}
            onStart={handleStart}
            onLeave={() => {
              closeSocket();
              setPresence(null);
              setView(null);
              setJustCreated(false);
              setPhase({ kind: "setup" });
            }}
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
  onCreate: () => void;
  onJoin: () => void;
  onConnectCouple?: () => void;
}

function SetupForm(props: SetupFormProps): React.JSX.Element {
  return (
    <ScrollView contentContainerStyle={styles.form} keyboardShouldPersistTaps="handled">
      <Text style={styles.formIntro}>
        A Movie Date is created inside your own couple space — the two of you are resolved by the
        server, never chosen here. Then confirm readiness together and start watching in sync.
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
            <Text style={styles.sectionLabel}>CREATE A MOVIE DATE</Text>
            <View style={styles.connectedChip}>
              <Text style={styles.connectedChipText}>COUPLE CONNECTED</Text>
            </View>
          </View>
          <Field
            label="Date name"
            value={props.createName}
            onChangeText={props.setCreateName}
            placeholder="Movie Night"
          />
          <Text style={styles.mutedLeft}>
            Your Movie Date is created for you and {partnerIdOf(props.coupleState, props.userId)}.
            Share the new Movie Date ID with your partner so they can join this same shared space.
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
        <Text style={styles.sectionLabel}>JOIN A SHARED MOVIE DATE</Text>
        <Text style={styles.mutedLeft}>
          Already have a Movie Date ID from your partner? Enter it here to land in the same shared
          space — no couple setup needed.
        </Text>
        <Field
          label="Shared Movie Date ID"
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

/** The partner is the couple member who is not the authenticated user. */
function partnerIdOf(
  coupleState: Extract<SetupCoupleState, { status: "present" }>,
  userId: string | null,
): string {
  const { partnerA, partnerB } = coupleState.couple;
  if (userId === partnerA.id) {
    return partnerB.id;
  }
  if (userId === partnerB.id) {
    return partnerA.id;
  }
  return partnerB.id;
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
  onToggleReady: () => void;
  onStart: () => void;
  onLeave: () => void;
}

function ReadinessView(props: ReadinessViewProps): React.JSX.Element {
  const { view } = props;
  const selfRole = selfRoleOf(view, props.userId);
  const selfReady =
    selfRole === "A" ? view.partnerA.ready : selfRole === "B" ? view.partnerB.ready : false;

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
            Next: share this Movie Date ID with your partner.
          </Text>
          <View style={styles.idRow}>
            <Text style={styles.idLabel}>MOVIE DATE ID</Text>
            <Text selectable style={styles.idValue}>
              {view.id}
            </Text>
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

      <View style={styles.actionsCard}>
        <Text style={styles.sectionLabel}>YOUR READINESS</Text>
        {selfRole !== null ? (
          <Pressable
            style={[styles.button, selfReady && styles.buttonActive]}
            onPress={props.onToggleReady}
            disabled={props.busy}
            accessibilityRole="button"
          >
            {props.busy && <ActivityIndicator color={selfReady ? colors.surface : colors.accent} />}
            <Text style={[styles.buttonLabel, selfReady && styles.buttonLabelOn]}>
              {selfReady ? "I'm ready (tap to change)" : "I'm ready"}
            </Text>
          </Pressable>
        ) : (
          <Text style={styles.muted}>You are not listed as a partner in this Movie Date.</Text>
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
    </ScrollView>
  );
}

function startLabel(view: MovieDateView): string {
  if (view.status === "STARTED") {
    return "Movie started";
  }
  if (view.status === "COMPLETED") {
    return "Movie completed";
  }
  if (!view.canStart) {
    return "Waiting for your partner to be ready…";
  }
  return "Start the movie together";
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
