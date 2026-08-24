import { useEffect, useState } from "react";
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
import type { CoupleView } from "@couple-os/shared";
import { EmptyState } from "../components/EmptyState";
import { SectionCard } from "../components/SectionCard";
import { ShellHeader } from "../components/ShellHeader";
import { createCouple, joinCouple, leaveCouple } from "../lib/api";
import { useCouple, type CoupleState } from "../lib/couple";
import { useIdentity } from "../lib/identity";
import { AuthGate } from "../navigation/AuthGate";
import { colors, spacing } from "../constants/theme";

/**
 * The Couple area entry point. This area presents the authenticated user's
 * shared couple space, so it sits behind the authentication-aware navigation
 * boundary (`AuthGate`): without a signed-in identity an honest sign-in-required
 * state is shown instead of the protected content.
 *
 * When a couple genuinely exists, the couple identity, partner identities,
 * and membership lifecycle state are displayed from the server-resolved
 * couple. A pending member can accept their membership; any member can
 * leave, which dissolves the couple on the server. Otherwise an honest
 * setup state with the minimum couple-establishment form is shown.
 */
export function CoupleScreen(): React.JSX.Element {
  const { userId } = useIdentity();
  const { state, refresh } = useCouple();
  const [yourId, setYourId] = useState("");
  const [partnerId, setPartnerId] = useState("");
  const [busy, setBusy] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [lifecycleBusy, setLifecycleBusy] = useState(false);
  const [lifecycleError, setLifecycleError] = useState<string | null>(null);

  useEffect(() => {
    if (userId !== null && yourId === "") {
      setYourId(userId);
    }
  }, [userId, yourId]);

  const handleEstablish = async () => {
    const self = yourId.trim();
    const partner = partnerId.trim();
    if (self === "" || partner === "") {
      setFormError("Enter both your user ID and your partner's user ID.");
      return;
    }
    if (self === partner) {
      setFormError("Your partner must be a different user.");
      return;
    }
    setBusy(true);
    setFormError(null);
    try {
      await createCouple({ partnerAId: self, partnerBId: partner }, self);
      refresh();
    } catch (error) {
      const message = error instanceof Error && error.message !== "" ? error.message : "Failed to establish your couple space.";
      setFormError(message);
    } finally {
      setBusy(false);
    }
  };

  const handleJoin = async () => {
    if (userId === null || lifecycleBusy) {
      return;
    }
    setLifecycleBusy(true);
    setLifecycleError(null);
    try {
      await joinCouple(userId);
      refresh();
    } catch (error) {
      const message = error instanceof Error && error.message !== "" ? error.message : "Failed to accept your membership.";
      setLifecycleError(message);
    } finally {
      setLifecycleBusy(false);
    }
  };

  const handleLeave = async () => {
    if (userId === null || lifecycleBusy) {
      return;
    }
    setLifecycleBusy(true);
    setLifecycleError(null);
    try {
      await leaveCouple(userId);
      refresh();
    } catch (error) {
      const message = error instanceof Error && error.message !== "" ? error.message : "Failed to leave your couple space.";
      setLifecycleError(message);
    } finally {
      setLifecycleBusy(false);
    }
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
          <CoupleSpaceBody
            state={state}
            signedInUserId={userId}
            onRetry={refresh}
            onEstablish={() => void handleEstablish()}
            establishBusy={busy}
            establishError={formError}
            yourId={yourId}
            setYourId={setYourId}
            partnerId={partnerId}
            setPartnerId={setPartnerId}
            onJoin={() => void handleJoin()}
            onLeave={() => void handleLeave()}
            lifecycleBusy={lifecycleBusy}
            lifecycleError={lifecycleError}
          />
        </AuthGate>

        <SectionCard label="SIGNED IN">
          <EmptyState
            title={userId !== null ? `Signed in as ${userId} (development)` : "Not signed in yet"}
            body="Identity is development-only for now. When you enter your user ID inside Movie Date, it is shown here."
          />
        </SectionCard>
      </ScrollView>
    </SafeAreaView>
  );
}

interface CoupleSpaceBodyProps {
  state: CoupleState;
  signedInUserId: string | null;
  onRetry: () => void;
  onEstablish: () => void;
  establishBusy: boolean;
  establishError: string | null;
  yourId: string;
  setYourId: (value: string) => void;
  partnerId: string;
  setPartnerId: (value: string) => void;
  onJoin: () => void;
  onLeave: () => void;
  lifecycleBusy: boolean;
  lifecycleError: string | null;
}

function CoupleSpaceBody(props: CoupleSpaceBodyProps): React.JSX.Element {
  const { state } = props;

  if (state.status === "loading") {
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
        <Text style={[styles.errorTitle, { color: colors.danger }]}>Could not load your couple space</Text>
        <Text style={styles.muted}>{state.message}</Text>
        <Pressable style={styles.button} onPress={props.onRetry}>
          <Text style={styles.buttonLabel}>Try again</Text>
        </Pressable>
      </View>
    );
  }

  if (state.status === "present") {
    return (
      <CoupleSpaceView
        couple={state.couple}
        signedInUserId={props.signedInUserId}
        onJoin={props.onJoin}
        onLeave={props.onLeave}
        lifecycleBusy={props.lifecycleBusy}
        lifecycleError={props.lifecycleError}
      />
    );
  }

  return <EstablishCoupleForm {...props} />;
}

function CoupleSpaceView(props: {
  couple: CoupleView;
  signedInUserId: string | null;
  onJoin: () => void;
  onLeave: () => void;
  lifecycleBusy: boolean;
  lifecycleError: string | null;
}): React.JSX.Element {
  const { couple, signedInUserId } = props;
  const partnerId = partnerOf(couple.partnerA.id, couple.partnerB.id, signedInUserId);
  const awaitingSelf = couple.awaitingPartnerId !== undefined && couple.awaitingPartnerId === signedInUserId;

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
              {couple.status === "ACTIVE" ? "CONNECTED" : "PENDING · MEMBERSHIP NOT ACCEPTED YET"}
            </Text>
          </View>
        </View>
      </SectionCard>

      {couple.status === "PENDING" && (
        <SectionCard label="MEMBERSHIP">
          <EmptyState
            badge="AWAITING ACCEPTANCE"
            title={awaitingSelf ? "Accept your membership to connect" : "Waiting for your partner to accept"}
            body={
              awaitingSelf
                ? "Your partner established this shared space with you. Accept membership to make it active for both of you."
                : `The couple becomes active as soon as ${couple.awaitingPartnerId ?? "your partner"} accepts their membership.`
            }
          />
          {awaitingSelf && (
            <Pressable
              style={styles.button}
              onPress={props.onJoin}
              disabled={props.lifecycleBusy}
            >
              <Text style={styles.buttonLabel}>
                {props.lifecycleBusy ? "Accepting…" : "Accept membership"}
              </Text>
            </Pressable>
          )}
        </SectionCard>
      )}

      <SectionCard label="PARTNERS">
        <PartnerRow
          label="Partner A"
          userId={couple.partnerA.id}
          isSelf={signedInUserId === couple.partnerA.id}
        />
        <PartnerRow
          label="Partner B"
          userId={couple.partnerB.id}
          isSelf={signedInUserId === couple.partnerB.id}
        />
        <Text style={styles.hint}>Partner presence will appear in a future update.</Text>
      </SectionCard>

      <SectionCard label="LEAVE">
        <Text style={styles.hint}>
          Leaving dissolves the couple for both of you. Both partners return to the not-connected
          state and lose this shared space.
        </Text>
        {props.lifecycleError !== null && (
          <Text style={[styles.muted, { color: colors.danger }]}>{props.lifecycleError}</Text>
        )}
        <Pressable
          style={[styles.button, styles.dangerButton]}
          onPress={props.onLeave}
          disabled={props.lifecycleBusy}
        >
          <Text style={[styles.buttonLabel, styles.dangerLabel]}>
            {props.lifecycleBusy ? "Leaving…" : "Leave couple"}
          </Text>
        </Pressable>
      </SectionCard>
    </>
  );
}

function EstablishCoupleForm(props: CoupleSpaceBodyProps): React.JSX.Element {
  return (
    <>
      <SectionCard label="COUPLE SPACE">
        <EmptyState
          badge="NOT CONNECTED"
          title="Your couple space isn't connected yet"
          body="Request your shared couple identity below, or wait for your partner's invitation and accept it from this screen. No partner details are fabricated before that."
        />
      </SectionCard>

      <SectionCard label="ESTABLISH COUPLE SPACE">
        <Text style={styles.muted}>
          Enter your user ID and your partner's user ID to request your shared couple identity. Your
          membership is confirmed immediately; your partner accepts their own from their Couple
          screen. Dev identity only works when the server runs with DEV_AUTH_ENABLED=true and no
          managed-auth provider configured.
        </Text>
        <Field label="Your user ID" value={props.yourId} onChangeText={props.setYourId} placeholder="user-alpha-01" />
        <Field label="Partner's user ID" value={props.partnerId} onChangeText={props.setPartnerId} placeholder="user-bravo-01" />
        {props.establishError !== null && (
          <Text style={[styles.muted, { color: colors.danger }]}>{props.establishError}</Text>
        )}
        <Pressable style={styles.button} onPress={props.onEstablish} disabled={props.establishBusy}>
          <Text style={styles.buttonLabel}>{props.establishBusy ? "Creating…" : "Create couple space"}</Text>
        </Pressable>
      </SectionCard>
    </>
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

function PartnerRow(props: { label: string; userId: string; isSelf: boolean }): React.JSX.Element {
  return (
    <View style={styles.partnerRow}>
      <Text style={styles.partnerLabel}>{props.label}</Text>
      <Text style={styles.partnerId}>
        {props.userId}
        {props.isSelf ? " (you)" : ""}
      </Text>
    </View>
  );
}

/** The partner is the couple member who is not the signed-in user. */
function partnerOf(partnerAId: string, partnerBId: string, signedInUserId: string | null): string {
  return signedInUserId !== null && partnerAId !== signedInUserId ? partnerAId : partnerBId;
}

const styles = StyleSheet.create({
  safe: {
    flex: 1,
    backgroundColor: colors.background,
  },
  content: {
    paddingHorizontal: spacing.xl,
    paddingTop: spacing.xl,
    paddingBottom: spacing.xxl,
    gap: spacing.xl,
  },
  center: {
    alignItems: "center",
    gap: spacing.sm,
    paddingVertical: spacing.xl,
  },
  card: {
    borderColor: colors.border,
    borderRadius: 16,
    borderWidth: 1,
    backgroundColor: colors.surface,
    padding: spacing.lg,
    gap: spacing.xs,
  },
  cardLabel: {
    color: colors.accent,
    fontSize: 12,
    letterSpacing: 1.5,
    fontWeight: "700",
  },
  coupleName: {
    color: colors.text,
    fontSize: 20,
    fontWeight: "800",
  },
  partnerRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    borderColor: colors.border,
    borderRadius: 12,
    borderWidth: 1,
    backgroundColor: colors.surface,
    padding: spacing.md,
    gap: spacing.sm,
  },
  partnerLabel: {
    color: colors.text,
    fontSize: 15,
    fontWeight: "600",
  },
  partnerId: {
    color: colors.textMuted,
    fontSize: 13,
  },
  hint: {
    color: colors.textMuted,
    fontSize: 13,
    lineHeight: 20,
  },
  field: {
    gap: spacing.xs,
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
    marginTop: spacing.xs,
  },
  buttonLabel: {
    color: colors.accent,
    fontSize: 15,
    fontWeight: "700",
  },
  dangerButton: {
    borderColor: colors.danger,
  },
  dangerLabel: {
    color: colors.danger,
  },
  statusChip: {
    alignSelf: "flex-start",
    borderRadius: 999,
    borderWidth: 1,
    paddingHorizontal: 12,
    paddingVertical: 4,
    marginTop: spacing.xs,
  },
  statusActive: {
    borderColor: colors.accent,
    backgroundColor: colors.surface,
  },
  statusPending: {
    borderColor: colors.border,
  },
  statusText: {
    color: colors.textMuted,
    fontSize: 11,
    fontWeight: "700",
    letterSpacing: 1,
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