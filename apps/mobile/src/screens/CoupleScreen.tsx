import { useState } from "react";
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
import * as Clipboard from "expo-clipboard";
import type { CoupleView, CreateInviteResponse } from "@couple-os/shared";
import { EmptyState } from "../components/EmptyState";
import { SectionCard } from "../components/SectionCard";
import { ShellHeader } from "../components/ShellHeader";
import { acceptInvite, createInvite, disconnectCouple, joinCouple } from "../lib/api";
import { useCouple, type CoupleState } from "../lib/couple";
import { useIdentity } from "../lib/identity";
import { AuthGate } from "../navigation/AuthGate";
import { colors, spacing } from "../constants/theme";

/**
 * Couple pairing (Milestone 1).
 *
 * Pairing is invite-based: one partner creates a single-use code/link
 * (the link is also the QR payload), the other accepts it on their phone,
 * and the server creates the ACTIVE couple. Nobody types a raw user id
 * and nobody can bind a non-consenting person. Disconnect ends the couple
 * for both and immediately revokes shared access.
 */
export function CoupleScreen(): React.JSX.Element {
  const { userId } = useIdentity();
  const { state, refresh } = useCouple();
  const [invite, setInvite] = useState<CreateInviteResponse | null>(null);
  const [acceptCode, setAcceptCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  const run = async (action: () => Promise<void>) => {
    if (userId === null || busy) {
      return;
    }
    setBusy(true);
    setError(null);
    try {
      await action();
    } catch (caught) {
      setError(
        caught instanceof Error && caught.message !== ""
          ? caught.message
          : "Something went wrong. Try again.",
      );
    } finally {
      setBusy(false);
    }
  };

  const handleCreateInvite = () =>
    run(async () => {
      setInvite(await createInvite(userId as string));
      setCopied(false);
    });

  const handleAcceptInvite = () =>
    run(async () => {
      if (acceptCode.trim() === "") {
        setError("Enter the invite code your partner sent you.");
        return;
      }
      await acceptInvite(acceptCode.trim(), userId as string);
      setAcceptCode("");
      setInvite(null);
      refresh();
    });

  const handleJoinPending = () =>
    run(async () => {
      await joinCouple(userId as string);
      refresh();
    });

  const handleDisconnect = () =>
    run(async () => {
      await disconnectCouple(userId as string);
      setInvite(null);
      refresh();
    });

  const handleCopy = async () => {
    if (invite === null) {
      return;
    }
    await Clipboard.setStringAsync(invite.link);
    setCopied(true);
  };

  return (
    <SafeAreaView style={styles.safe}>
      <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        <ShellHeader
          eyebrow="COUPLE"
          title="Your couple"
          subtitle="The shared identity of the two of you."
        />
        <AuthGate message="Couple identity and partner information belong to your private shared space. Sign in to view this area.">
          <CoupleBody
            state={state}
            signedInUserId={userId}
            invite={invite}
            acceptCode={acceptCode}
            setAcceptCode={setAcceptCode}
            busy={busy}
            error={error}
            copied={copied}
            onRetry={refresh}
            onCreateInvite={() => void handleCreateInvite()}
            onAcceptInvite={() => void handleAcceptInvite()}
            onJoinPending={() => void handleJoinPending()}
            onDisconnect={() => void handleDisconnect()}
            onCopy={() => void handleCopy()}
          />
        </AuthGate>
        <SectionCard label="SIGNED IN">
          <EmptyState
            title={userId !== null ? `Signed in as ${userId}` : "Not signed in yet"}
            body="Your session is stored securely on this device and restored when you reopen the app."
          />
        </SectionCard>
      </ScrollView>
    </SafeAreaView>
  );
}

interface CoupleBodyProps {
  state: CoupleState;
  signedInUserId: string | null;
  invite: CreateInviteResponse | null;
  acceptCode: string;
  setAcceptCode: (value: string) => void;
  busy: boolean;
  error: string | null;
  copied: boolean;
  onRetry: () => void;
  onCreateInvite: () => void;
  onAcceptInvite: () => void;
  onJoinPending: () => void;
  onDisconnect: () => void;
  onCopy: () => void;
}

function CoupleBody(props: CoupleBodyProps): React.JSX.Element {
  const { state } = props;
  if (state.status === "loading" || state.status === "unsigned") {
    return (
      <View style={styles.center}>
        <ActivityIndicator color={colors.accent} />
        <Text style={styles.muted}>Loading your couple space…</Text>
      </View>
    );
  }
  if (state.status === "error") {
    return (
      <View style={styles.center}>
        <Text style={[styles.errorTitle, { color: colors.danger }]}>
          Could not load your couple space
        </Text>
        <Text style={styles.muted}>{state.message}</Text>
        <Pressable style={styles.button} onPress={props.onRetry}>
          <Text style={styles.buttonLabel}>Try again</Text>
        </Pressable>
      </View>
    );
  }
  if (state.status === "present") {
    return <ConnectedView {...props} couple={state.couple} />;
  }
  return <PairingView {...props} />;
}

function PairingView(props: CoupleBodyProps): React.JSX.Element {
  return (
    <>
      <SectionCard label="COUPLE SPACE">
        <EmptyState
          badge="NOT CONNECTED"
          title="Connect with your partner"
          body="Create a one-time invite code and send it to your partner, or enter the code they sent you. The code works once and expires in 72 hours."
        />
      </SectionCard>

      <SectionCard label="INVITE YOUR PARTNER">
        {props.invite === null ? (
          <Pressable style={styles.button} onPress={props.onCreateInvite} disabled={props.busy}>
            <Text style={styles.buttonLabel}>
              {props.busy ? "Creating…" : "Create invite code"}
            </Text>
          </Pressable>
        ) : (
          <View style={styles.card}>
            <Text style={styles.cardLabel}>YOUR INVITE CODE</Text>
            <Text style={styles.inviteCode} selectable>
              {props.invite.code}
            </Text>
            <Text style={styles.muted}>
              Send this code — or the link below, which is also the QR payload — to your
              partner. It can be used once, by one person, before{" "}
              {new Date(props.invite.expiresAt).toLocaleString()}.
            </Text>
            <Text style={styles.link} selectable>
              {props.invite.link}
            </Text>
            <Pressable style={styles.button} onPress={props.onCopy}>
              <Text style={styles.buttonLabel}>{props.copied ? "Copied" : "Copy invite link"}</Text>
            </Pressable>
            <Pressable style={styles.button} onPress={props.onCreateInvite} disabled={props.busy}>
              <Text style={styles.buttonLabel}>Create a new code (revokes this one)</Text>
            </Pressable>
          </View>
        )}
      </SectionCard>

      <SectionCard label="HAVE A CODE?">
        <Text style={styles.muted}>
          Enter the invite code or link from your partner to connect your couple space.
        </Text>
        <TextInput
          style={styles.input}
          value={props.acceptCode}
          onChangeText={props.setAcceptCode}
          placeholder="XXXX-XXXX-XXXX-XXXX"
          placeholderTextColor={colors.textMuted}
          autoCapitalize="characters"
          autoCorrect={false}
        />
        <Pressable style={styles.button} onPress={props.onAcceptInvite} disabled={props.busy}>
          <Text style={styles.buttonLabel}>{props.busy ? "Connecting…" : "Accept invite"}</Text>
        </Pressable>
      </SectionCard>

      {props.error !== null && (
        <Text style={[styles.muted, { color: colors.danger }]}>{props.error}</Text>
      )}
    </>
  );
}

function ConnectedView(props: CoupleBodyProps & { couple: CoupleView }): React.JSX.Element {
  const { couple, signedInUserId } = props;
  const partnerId =
    signedInUserId !== null && couple.partnerA.id !== signedInUserId
      ? couple.partnerA.id
      : couple.partnerB.id;
  const awaitingSelf =
    couple.awaitingPartnerId !== undefined && couple.awaitingPartnerId === signedInUserId;

  return (
    <>
      <SectionCard label="COUPLE SPACE">
        <View style={styles.card}>
          <Text style={styles.cardLabel}>YOUR COUPLE</Text>
          <Text style={styles.coupleName}>You and {partnerId}</Text>
          <Text style={styles.muted}>Your private shared space · Couple code {couple.id}</Text>
          <View
            style={[
              styles.statusChip,
              couple.status === "ACTIVE" ? styles.statusActive : styles.statusPending,
            ]}
          >
            <Text style={styles.statusText}>
              {couple.status === "ACTIVE"
                ? "CONNECTED"
                : "PENDING · MEMBERSHIP NOT ACCEPTED YET"}
            </Text>
          </View>
        </View>
      </SectionCard>

      {couple.status === "PENDING" && (
        <SectionCard label="MEMBERSHIP">
          <EmptyState
            badge="AWAITING ACCEPTANCE"
            title={awaitingSelf ? "Accept your membership to connect" : "Waiting for your partner"}
            body={
              awaitingSelf
                ? "Accept membership to make this couple space active for both of you."
                : "The couple becomes active as soon as your partner accepts."
            }
          />
          {awaitingSelf && (
            <Pressable style={styles.button} onPress={props.onJoinPending} disabled={props.busy}>
              <Text style={styles.buttonLabel}>
                {props.busy ? "Accepting…" : "Accept membership"}
              </Text>
            </Pressable>
          )}
        </SectionCard>
      )}

      <SectionCard label="DISCONNECT">
        <Text style={styles.muted}>
          Disconnecting ends the couple for both of you. Both partners immediately lose access
          to the shared space, Movie Dates, and shared dates. Either of you can pair again
          afterwards.
        </Text>
        {props.error !== null && (
          <Text style={[styles.muted, { color: colors.danger }]}>{props.error}</Text>
        )}
        <Pressable
          style={[styles.button, styles.dangerButton]}
          onPress={props.onDisconnect}
          disabled={props.busy}
        >
          <Text style={[styles.buttonLabel, styles.dangerLabel]}>
            {props.busy ? "Disconnecting…" : "Disconnect couple"}
          </Text>
        </Pressable>
      </SectionCard>
    </>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.background },
  content: {
    paddingHorizontal: spacing.xl,
    paddingTop: spacing.xl,
    paddingBottom: spacing.xxl,
    gap: spacing.xl,
  },
  center: { alignItems: "center", gap: spacing.sm, paddingVertical: spacing.xl },
  card: {
    borderColor: colors.border,
    borderRadius: 16,
    borderWidth: 1,
    backgroundColor: colors.surface,
    padding: spacing.lg,
    gap: spacing.xs,
  },
  cardLabel: { color: colors.accent, fontSize: 12, letterSpacing: 1.5, fontWeight: "700" },
  coupleName: { color: colors.text, fontSize: 20, fontWeight: "800" },
  inviteCode: {
    color: colors.text,
    fontSize: 26,
    fontWeight: "800",
    letterSpacing: 2,
    textAlign: "center",
    paddingVertical: spacing.sm,
  },
  link: { color: colors.accent, fontSize: 13, textAlign: "center" },
  input: {
    borderColor: colors.border,
    borderRadius: 12,
    borderWidth: 1,
    backgroundColor: colors.surface,
    color: colors.text,
    paddingHorizontal: 14,
    paddingVertical: 12,
    fontSize: 16,
    letterSpacing: 1,
    textAlign: "center",
  },
  button: {
    borderColor: colors.accent,
    borderRadius: 12,
    borderWidth: 1,
    paddingVertical: 14,
    alignItems: "center",
    marginTop: spacing.xs,
  },
  buttonLabel: { color: colors.accent, fontSize: 15, fontWeight: "700" },
  dangerButton: { borderColor: colors.danger },
  dangerLabel: { color: colors.danger },
  statusChip: {
    alignSelf: "flex-start",
    borderRadius: 999,
    borderWidth: 1,
    paddingHorizontal: 12,
    paddingVertical: 4,
    marginTop: spacing.xs,
  },
  statusActive: { borderColor: colors.accent, backgroundColor: colors.surface },
  statusPending: { borderColor: colors.border },
  statusText: { color: colors.textMuted, fontSize: 11, fontWeight: "700", letterSpacing: 1 },
  errorTitle: { fontSize: 18, fontWeight: "700" },
  muted: { color: colors.textMuted, fontSize: 14, lineHeight: 20, textAlign: "center" },
});
