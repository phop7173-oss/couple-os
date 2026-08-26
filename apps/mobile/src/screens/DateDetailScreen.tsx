import { useCallback, useEffect, useState } from "react";
import {
  ActivityIndicator,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import {
  dateStatusColor,
  dateStatusLabel,
  dateStatusTransitions,
  type DateStatus,
  type DateView,
} from "@couple-os/shared";
import { EmptyState } from "../components/EmptyState";
import { SectionCard } from "../components/SectionCard";
import { ShellHeader } from "../components/ShellHeader";
import { fetchDate, updateDateStatus } from "../lib/api";
import { useIdentity } from "../lib/identity";
import { formatScheduledFor } from "../lib/dates";
import { AuthGate } from "../navigation/AuthGate";
import { colors, radius, spacing } from "../constants/theme";

type DetailLoadState =
  | { status: "loading" }
  | { status: "error"; message: string }
  | { status: "loaded"; date: DateView };

export interface DateDetailScreenProps {
  /** The shared date to display, resolved by the route from the URL. */
  dateId: string | null;
  /** Navigates back to the Dates list; supplied by the route, never assumed. */
  onBack?: () => void;
}

/**
 * One shared date of the authenticated user's couple (COUPLE-017 — Date List
 * & Details). The server resolves ownership from membership and answers
 * unknown or foreign dates with the same honest 404 — this screen only ever
 * renders what the contract returns.
 */
export function DateDetailScreen(props: DateDetailScreenProps): React.JSX.Element {
  const { userId } = useIdentity();

  return (
    <SafeAreaView style={styles.safe}>
      <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        <ShellHeader
          eyebrow="DATES"
          title="Date details"
          subtitle="A plan you share with your partner."
        />
        {props.onBack !== undefined && (
          <Pressable style={styles.backButton} onPress={props.onBack}>
            <Text style={styles.backLabel}>← Back to Dates</Text>
          </Pressable>
        )}
        <AuthGate message="This date lives in your private shared space. Sign in to view it.">
          <DateDetailBody userId={userId} dateId={props.dateId} />
        </AuthGate>
      </ScrollView>
    </SafeAreaView>
  );
}

function DateDetailBody(props: { userId: string | null; dateId: string | null }): React.JSX.Element {
  const [loadState, setLoadState] = useState<DetailLoadState>({ status: "loading" });

  const refresh = useCallback(async () => {
    const userId = props.userId;
    const dateId = props.dateId;
    if (userId === null || dateId === null) {
      return;
    }
    setLoadState({ status: "loading" });
    try {
      const date = await fetchDate(dateId, userId);
      setLoadState({ status: "loaded", date });
    } catch (error) {
      setLoadState({
        status: "error",
        message:
          error instanceof Error && error.message !== ""
            ? error.message
            : "Failed to load this date.",
      });
    }
  }, [props.userId, props.dateId]);

  useEffect(() => {
    if (props.userId !== null && props.dateId !== null) {
      void refresh();
    }
  }, [props.userId, props.dateId, refresh]);

  if (props.userId === null) {
    return (
      <SectionCard label="THIS DATE">
        <EmptyState title="Not signed in" body="Sign in to view this shared date." />
      </SectionCard>
    );
  }

  if (props.dateId === null) {
    return (
      <SectionCard label="THIS DATE">
        <EmptyState
          badge="NOTHING SELECTED"
          title="No date selected"
          body="Open a date from your Dates list to see its details here."
        />
      </SectionCard>
    );
  }

  if (loadState.status === "loading") {
    return (
      <SectionCard label="THIS DATE">
        <View style={styles.center}>
          <ActivityIndicator color={colors.accent} />
          <Text style={styles.muted}>Loading this date…</Text>
        </View>
      </SectionCard>
    );
  }

  if (loadState.status === "error") {
    return (
      <SectionCard label="THIS DATE">
        <EmptyState badge="COULD NOT LOAD" title="This date could not be loaded" body={loadState.message} />
        <Pressable style={styles.button} id="date-detail-retry" onPress={() => void refresh()}>
          <Text style={styles.buttonLabel}>Try again</Text>
        </Pressable>
      </SectionCard>
    );
  }

  const date = loadState.date;
  return (
    <>
      <SectionCard label="THE PLAN">
        <Text style={styles.title}>{date.title}</Text>
        <Text style={styles.when}>{formatScheduledFor(date.scheduledFor)}</Text>
        {date.location !== null && (
          <Text style={styles.where}>at {date.location}</Text>
        )}
        <View style={styles.statusPill}>
          <Text style={[styles.statusLabel, { color: dateStatusColor[date.status] }]}>
            {dateStatusLabel[date.status]}
          </Text>
        </View>
        {date.notes !== null && date.notes !== "" && (
          <Text style={styles.notes}>{date.notes}</Text>
        )}
        {date.notes === null && (
          <Text style={styles.mutedLeft}>No notes for this date yet.</Text>
        )}
      </SectionCard>

      <StatusCard date={date} userId={props.userId} onUpdated={(updated) => setLoadState({ status: "loaded", date: updated })} />

      <SectionCard label="RECORD">
        <DetailLine label="Scheduled for" value={formatScheduledFor(date.scheduledFor)} />
        {date.location !== null && <DetailLine label="Where" value={date.location} />}
        <DetailLine label="Created" value={formatScheduledFor(date.createdAt)} />
        <DetailLine label="Last updated" value={formatScheduledFor(date.updatedAt)} />
      </SectionCard>
    </>
  );
}

const STATUS_ACTION_LABELS: Record<DateStatus, string> = {
  PLANNED: "Mark active",
  ACTIVE: "Start date",
  COMPLETED: "Mark completed",
  CANCELLED: "Cancel date",
};

const TERMINAL_NOTICES: Record<"COMPLETED" | "CANCELLED", string> = {
  COMPLETED: "This date is completed. It is part of your shared history.",
  CANCELLED: "This date was cancelled.",
};

/**
 * Status actions for one shared date (COUPLE-018). The available transitions
 * come from the shared status model — never invented here — and every change
 * goes through the server, which rejects illegal moves. The view only ever
 * shows what the server confirmed.
 */
function StatusCard(props: {
  date: DateView;
  userId: string | null;
  onUpdated: (updated: DateView) => void;
}): React.JSX.Element {
  const [busyStatus, setBusyStatus] = useState<DateStatus | null>(null);
  const [error, setError] = useState<string | null>(null);
  const nextStatuses = dateStatusTransitions[props.date.status];

  const applyTransition = async (next: DateStatus) => {
    if (props.userId === null || busyStatus !== null) {
      return;
    }
    setBusyStatus(next);
    setError(null);
    try {
      props.onUpdated(await updateDateStatus(props.date.id, props.userId, next));
    } catch (caught) {
      setError(
        caught instanceof Error && caught.message !== ""
          ? caught.message
          : "Could not update the status. Try again.",
      );
    } finally {
      setBusyStatus(null);
    }
  };

  return (
    <SectionCard label="STATUS">
      <View style={styles.statusRow}>
        <View style={styles.statusPill}>
          <Text style={[styles.statusLabel, { color: dateStatusColor[props.date.status] }]}>
            {dateStatusLabel[props.date.status]}
          </Text>
        </View>
      </View>
      {nextStatuses.length === 0 && (
        <Text style={styles.mutedLeft}>
          {props.date.status === "COMPLETED"
            ? TERMINAL_NOTICES.COMPLETED
            : TERMINAL_NOTICES.CANCELLED}
        </Text>
      )}
      {nextStatuses.map((next) => (
        <Pressable
          key={next}
          style={[styles.button, busyStatus !== null && styles.buttonDisabled]}
          id={`date-status-${next}`}
          disabled={busyStatus !== null}
          onPress={() => void applyTransition(next)}
        >
          <Text style={styles.buttonLabel}>
            {busyStatus === next ? "Updating…" : STATUS_ACTION_LABELS[next]}
          </Text>
        </Pressable>
      ))}
      {error !== null && (
        <Text style={styles.errorLabel}>{error}</Text>
      )}
    </SectionCard>
  );
}

function DetailLine(props: { label: string; value: string }): React.JSX.Element {
  return (
    <View style={styles.line}>
      <Text style={styles.lineLabel}>{props.label}</Text>
      <Text style={styles.lineValue}>{props.value}</Text>
    </View>
  );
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
    gap: spacing.lg,
  },
  backButton: {
    alignSelf: "flex-start",
    marginBottom: spacing.sm,
  },
  backLabel: {
    color: colors.accent,
    fontSize: 14,
    fontWeight: "700",
    letterSpacing: 1,
  },
  center: {
    alignItems: "center",
    gap: spacing.sm,
    paddingVertical: spacing.lg,
  },
  title: {
    color: colors.text,
    fontSize: 22,
    fontWeight: "800",
    lineHeight: 28,
  },
  when: {
    color: colors.accent,
    fontSize: 15,
    fontWeight: "600",
  },
  where: {
    color: colors.textMuted,
    fontSize: 14,
    fontWeight: "600",
  },
  statusRow: {
    flexDirection: "row",
  },
  statusPill: {
    alignSelf: "flex-start",
    borderColor: colors.border,
    borderRadius: radius.pill,
    borderWidth: 1,
    paddingHorizontal: spacing.sm,
    paddingVertical: spacing.xs / 2,
    backgroundColor: colors.surface,
  },
  statusLabel: {
    color: colors.success,
    fontSize: 12,
    fontWeight: "700",
    letterSpacing: 1,
  },
  notes: {
    color: colors.textMuted,
    fontSize: 15,
    lineHeight: 22,
  },
  muted: {
    color: colors.textMuted,
    fontSize: 14,
    lineHeight: 20,
    textAlign: "center",
  },
  mutedLeft: {
    color: colors.textMuted,
    fontSize: 14,
    lineHeight: 20,
  },
  line: {
    gap: spacing.xs / 2,
  },
  lineLabel: {
    color: colors.textMuted,
    fontSize: 12,
    letterSpacing: 1,
    fontWeight: "600",
  },
  lineValue: {
    color: colors.text,
    fontSize: 15,
  },
  button: {
    borderColor: colors.accent,
    borderRadius: radius.sm,
    borderWidth: 1,
    paddingVertical: 14,
    alignItems: "center",
    marginTop: spacing.md,
  },
  buttonLabel: {
    color: colors.accent,
    fontSize: 15,
    fontWeight: "700",
  },
  buttonDisabled: {
    opacity: 0.5,
  },
  errorLabel: {
    color: colors.danger,
    fontSize: 14,
    lineHeight: 20,
  },
});
