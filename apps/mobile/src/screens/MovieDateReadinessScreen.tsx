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
import {
  createMovieDate,
  fetchMovieDate,
  setMovieDateReadiness,
  startMovieDate,
} from "../lib/api";
import type { MovieDateSocket } from "../lib/realtime";
import { connectMovieDateSocket } from "../lib/realtime";
import { useIdentity } from "../lib/identity";
import { colors } from "../constants/theme";

type Phase =
  | { kind: "setup" }
  | { kind: "loading"; message: string }
  | { kind: "error"; message: string }
  | { kind: "active" };

export function MovieDateReadinessScreen(): React.JSX.Element {
  const [movieDateId, setMovieDateId] = useState("");
  const [devUser, setDevUser] = useState("");
  const [phase, setPhase] = useState<Phase>({ kind: "setup" });
  const [view, setView] = useState<MovieDateView | null>(null);
  const [connected, setConnected] = useState(false);
  const [busy, setBusy] = useState(false);
  const [showCreate, setShowCreate] = useState(false);
  const [createName, setCreateName] = useState("");
  const [partnerAId, setPartnerAId] = useState("");
  const [partnerBId, setPartnerBId] = useState("");
  const socketRef = useRef<MovieDateSocket | null>(null);
  const { signIn } = useIdentity();

  const closeSocket = useCallback(() => {
    socketRef.current?.disconnect();
    socketRef.current = null;
  }, []);

  useEffect(() => closeSocket, [closeSocket]);

  const enter = useCallback(
    async (id: string, user: string) => {
      closeSocket();
      signIn(user);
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
            void fetchMovieDate(id, user)
              .then(setView)
              .catch(() => {
                // keep the last known state; the banner shows connectivity
              });
          });
        });
        socket.on("disconnect", () => setConnected(false));
        socket.on("readiness:updated", (payload) => setView(payload.state));
        socket.on("date:started", (payload) => setView(payload.state));

        setPhase({ kind: "active" });
      } catch (error) {
        setPhase({ kind: "error", message: messageOf(error, "Failed to load the Movie Date.") });
      }
    },
    [closeSocket, signIn],
  );

  const handleJoin = useCallback(() => {
    if (movieDateId.trim() === "" || devUser.trim() === "") {
      setPhase({ kind: "error", message: "Enter both the Movie Date ID and your user ID." });
      return;
    }
    void enter(movieDateId.trim(), devUser.trim());
  }, [enter, movieDateId, devUser]);

  const handleCreate = useCallback(async () => {
    if (createName.trim() === "" || partnerAId.trim() === "" || partnerBId.trim() === "" || devUser.trim() === "") {
      setPhase({ kind: "error", message: "Fill in the date name, both partner IDs, and your user ID." });
      return;
    }
    setPhase({ kind: "loading", message: "Creating the Movie Date…" });
    try {
      const created = await createMovieDate(
        { name: createName.trim(), partnerAId: partnerAId.trim(), partnerBId: partnerBId.trim() },
        devUser.trim(),
      );
      setMovieDateId(created.id);
      await enter(created.id, devUser.trim());
    } catch (error) {
      setPhase({ kind: "error", message: messageOf(error, "Failed to create the Movie Date.") });
    }
  }, [createName, partnerAId, partnerBId, devUser, enter]);

  const handleToggleReady = useCallback(async () => {
    if (view === null || busy) {
      return;
    }
    const selfRole = selfRoleOf(view, devUser);
    if (selfRole === null) {
      setPhase({ kind: "error", message: "You are not a partner in this Movie Date." });
      return;
    }
    const ready = selfRole === "A" ? !view.partnerA.ready : !view.partnerB.ready;
    setBusy(true);
    try {
      const updated = await setMovieDateReadiness(view.id, devUser, ready);
      setView(updated);
    } catch (error) {
      setPhase({ kind: "error", message: messageOf(error, "Failed to update readiness.") });
    } finally {
      setBusy(false);
    }
  }, [view, busy, devUser]);

  const handleStart = useCallback(async () => {
    if (view === null || !view.canStart || busy) {
      return;
    }
    setBusy(true);
    try {
      const updated = await startMovieDate(view.id, devUser);
      setView(updated);
    } catch (error) {
      setPhase({ kind: "error", message: messageOf(error, "Failed to start the Movie Date.") });
    } finally {
      setBusy(false);
    }
  }, [view, busy, devUser]);

  return (
    <SafeAreaView style={styles.safe}>
      <View style={styles.header}>
        <Text style={styles.eyebrow}>COUPLE OS</Text>
        <Text style={styles.title}>Movie Date readiness</Text>
      </View>

      {phase.kind === "setup" && (
        <SetupForm
          movieDateId={movieDateId}
          setMovieDateId={setMovieDateId}
          devUser={devUser}
          setDevUser={setDevUser}
          showCreate={showCreate}
          setShowCreate={setShowCreate}
          createName={createName}
          setCreateName={setCreateName}
          partnerAId={partnerAId}
          setPartnerAId={setPartnerAId}
          partnerBId={partnerBId}
          setPartnerBId={setPartnerBId}
          onJoin={handleJoin}
          onCreate={handleCreate}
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
          <Pressable style={styles.button} onPress={() => setPhase({ kind: "setup" })}>
            <Text style={styles.buttonLabel}>Back to start</Text>
          </Pressable>
        </View>
      )}

      {phase.kind === "active" && view !== null && (
        <ReadinessView
          view={view}
          devUser={devUser}
          connected={connected}
          busy={busy}
          onToggleReady={handleToggleReady}
          onStart={handleStart}
          onLeave={() => {
            closeSocket();
            setView(null);
            setPhase({ kind: "setup" });
          }}
        />
      )}
    </SafeAreaView>
  );
}

function selfRoleOf(view: MovieDateView, devUser: string): "A" | "B" | null {
  if (view.partnerA.id === devUser) {
    return "A";
  }
  if (view.partnerB.id === devUser) {
    return "B";
  }
  return null;
}

function messageOf(error: unknown, fallback: string): string {
  return error instanceof Error && error.message !== "" ? error.message : fallback;
}

interface SetupFormProps {
  movieDateId: string;
  setMovieDateId: (value: string) => void;
  devUser: string;
  setDevUser: (value: string) => void;
  showCreate: boolean;
  setShowCreate: (value: boolean) => void;
  createName: string;
  setCreateName: (value: string) => void;
  partnerAId: string;
  setPartnerAId: (value: string) => void;
  partnerBId: string;
  setPartnerBId: (value: string) => void;
  onJoin: () => void;
  onCreate: () => void;
}

function SetupForm(props: SetupFormProps): React.JSX.Element {
  return (
    <ScrollView contentContainerStyle={styles.form} keyboardShouldPersistTaps="handled">
      <Text style={styles.muted}>
        This development build has no login yet. Enter a shared Movie Date ID and your own user ID to
        join your partner's space. Dev identity only works when the server runs with
        DEV_AUTH_ENABLED=true and no managed-auth provider configured.
      </Text>

      <Field label="Movie Date ID" value={props.movieDateId} onChangeText={props.setMovieDateId} placeholder="e.g. a1b2c3d4-e5f6…" />
      <Field label="Your user ID" value={props.devUser} onChangeText={props.setDevUser} placeholder="e.g. user-alpha-01" />

      <Pressable style={styles.button} onPress={props.onJoin}>
        <Text style={styles.buttonLabel}>Join Movie Date</Text>
      </Pressable>

      <Pressable onPress={() => props.setShowCreate(!props.showCreate)}>
        <Text style={styles.link}>{props.showCreate ? "Hide" : "Create a test Movie Date"}</Text>
      </Pressable>

      {props.showCreate && (
        <View style={styles.createCard}>
          <Field label="Date name" value={props.createName} onChangeText={props.setCreateName} placeholder="Movie Night" />
          <Field label="Partner A user ID" value={props.partnerAId} onChangeText={props.setPartnerAId} placeholder="user-alpha-01" />
          <Field label="Partner B user ID" value={props.partnerBId} onChangeText={props.setPartnerBId} placeholder="user-bravo-01" />
          <Pressable style={styles.button} onPress={props.onCreate}>
            <Text style={styles.buttonLabel}>Create and join</Text>
          </Pressable>
        </View>
      )}
    </ScrollView>
  );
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
  devUser: string;
  connected: boolean;
  busy: boolean;
  onToggleReady: () => void;
  onStart: () => void;
  onLeave: () => void;
}

function ReadinessView(props: ReadinessViewProps): React.JSX.Element {
  const { view } = props;
  const selfRole = selfRoleOf(view, props.devUser);
  const selfReady = selfRole === "A" ? view.partnerA.ready : selfRole === "B" ? view.partnerB.ready : false;

  return (
    <ScrollView contentContainerStyle={styles.active}>
      {!props.connected && (
        <View style={styles.banner}>
          <Text style={styles.bannerText}>Reconnecting… state will re-sync automatically.</Text>
        </View>
      )}

      <View style={styles.card}>
        <Text style={styles.dateName}>{view.name}</Text>
        <StatusBadge status={view.status} />
      </View>

      <Text style={styles.sectionLabel}>PARTNERS</Text>
      <PartnerRow label="Partner A" userId={view.partnerA.id} ready={view.partnerA.ready} isSelf={selfRole === "A"} />
      <PartnerRow label="Partner B" userId={view.partnerB.id} ready={view.partnerB.ready} isSelf={selfRole === "B"} />

      <Text style={styles.sectionLabel}>YOUR READINESS</Text>
      {selfRole !== null ? (
        <Pressable
          style={[styles.button, selfReady && styles.buttonActive]}
          onPress={props.onToggleReady}
          disabled={props.busy}
        >
          <Text style={styles.buttonLabel}>{selfReady ? "I'm ready (tap to change)" : "I'm ready"}</Text>
        </Pressable>
      ) : (
        <Text style={styles.muted}>You are not listed as a partner in this Movie Date.</Text>
      )}

      <Pressable
        style={[styles.startButton, !view.canStart && styles.startDisabled]}
        onPress={props.onStart}
        disabled={!view.canStart || props.busy}
      >
        <Text style={styles.startLabel}>{startLabel(view)}</Text>
      </Pressable>

      <Pressable onPress={props.onLeave}>
        <Text style={styles.link}>Leave this Movie Date</Text>
      </Pressable>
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
  return (
    <Text style={[styles.badge, { color: current.color }]}>{current.label}</Text>
  );
}

function PartnerRow(props: { label: string; userId: string; ready: boolean; isSelf: boolean }): React.JSX.Element {
  return (
    <View style={styles.partnerRow}>
      <View style={styles.partnerIdentity}>
        <Text style={styles.partnerLabel}>{props.label}</Text>
        <Text style={styles.partnerId}>
          {props.userId}
          {props.isSelf ? " (you)" : ""}
        </Text>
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
  center: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    gap: 14,
    paddingBottom: 48,
  },
  form: {
    gap: 14,
    paddingBottom: 48,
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
    borderColor: colors.accent,
    borderRadius: 12,
    borderWidth: 1,
    paddingVertical: 14,
    alignItems: "center",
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
  startButton: {
    borderRadius: 12,
    backgroundColor: colors.success,
    paddingVertical: 16,
    alignItems: "center",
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
  active: {
    gap: 12,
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
    marginTop: 8,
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
});