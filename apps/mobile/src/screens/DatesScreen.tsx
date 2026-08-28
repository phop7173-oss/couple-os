import { useCallback, useEffect, useState } from "react";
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
import { Link } from "expo-router";
import { dateStatusColor, dateStatusLabel, type DateView } from "@couple-os/shared";
import { EmptyState } from "../components/EmptyState";
import { SectionCard } from "../components/SectionCard";
import { ShellHeader } from "../components/ShellHeader";
import { createDate, fetchMyDates } from "../lib/api";
import { useCouple } from "../lib/couple";
import {
  formatCalendarDateLabel,
  formatScheduledFor,
  groupByCalendarDate,
  validateDateForm,
} from "../lib/dates";
import { useIdentity } from "../lib/identity";
import { AuthGate } from "../navigation/AuthGate";
import { appRoutes } from "../navigation/routes";
import { colors, spacing } from "../constants/theme";

type DatesLoadState =
  | { status: "loading" }
  | { status: "error"; message: string }
  | { status: "loaded"; dates: DateView[] };

/**
 * The Dates area: the couple's private shared plans. Dates always belong to
 * the authenticated user's couple; the owning couple is resolved by the
 * server from membership and is never sent or chosen by this client.
 */
export function DatesScreen(): React.JSX.Element {
  const { userId } = useIdentity();
  const { state: coupleState } = useCouple();

  return (
    <SafeAreaView style={styles.safe}>
      <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        <ShellHeader
          eyebrow="DATES"
          title="Dates"
          subtitle="Plan shared dates and remember what's ahead."
        />
        <AuthGate message="Your dates belong to your private shared space. Sign in to view and plan them.">
          <DatesBody userId={userId} coupleStatus={coupleState.status} />
        </AuthGate>
      </ScrollView>
    </SafeAreaView>
  );
}

function DatesBody(props: {
  userId: string | null;
  coupleStatus: ReturnType<typeof useCouple>["state"]["status"];
}): React.JSX.Element {
  const hasCouple = props.coupleStatus === "present";

  if (props.coupleStatus === "loading") {
    return (
      <SectionCard label="YOUR DATES">
        <Loading label="Loading your dates…" />
      </SectionCard>
    );
  }

  if (props.coupleStatus === "error") {
    return (
      <SectionCard label="YOUR DATES">
        <EmptyState
          badge="COUPLE SPACE UNAVAILABLE"
          title="Could not reach your couple space"
          body="Your dates live inside your couple space, which could not be loaded just now. Retry from the Couple area once it responds."
        />
      </SectionCard>
    );
  }

  if (!hasCouple) {
    return (
      <SectionCard label="YOUR DATES">
        <EmptyState
          badge="NO COUPLE YET"
          title="Connect your couple space first"
          body="Shared dates belong to a couple. Establish your couple space in the Couple area, then plan your dates here."
        />
      </SectionCard>
    );
  }

  return <DatesArea userId={props.userId} />;
}

function DatesArea(props: { userId: string | null }): React.JSX.Element {
  const userId = props.userId;
  const [loadState, setLoadState] = useState<DatesLoadState>({ status: "loading" });
  const [title, setTitle] = useState("");
  const [scheduledFor, setScheduledFor] = useState("");
  const [notes, setNotes] = useState("");
  const [location, setLocation] = useState("");
  const [busy, setBusy] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);

  const refresh = useCallback(async () => {
    if (userId === null) {
      return;
    }
    setLoadState({ status: "loading" });
    try {
      const dates = await fetchMyDates(userId);
      setLoadState({ status: "loaded", dates });
    } catch (error) {
      setLoadState({
        status: "error",
        message:
          error instanceof Error && error.message !== ""
            ? error.message
            : "Failed to load your dates.",
      });
    }
  }, [userId]);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  const handleCreate = async () => {
    if (userId === null) {
      return;
    }
    setSuccessMessage(null);
    const validated = validateDateForm({ title, scheduledFor, notes, location });
    if (!validated.ok) {
      setFormError(validated.message);
      return;
    }
    setBusy(true);
    setFormError(null);
    try {
      const created = await createDate(validated.payload, userId);
      setTitle("");
      setScheduledFor("");
      setNotes("");
      setLocation("");
      setSuccessMessage(`"${created.title}" is on your shared calendar.`);
      await refresh();
    } catch (error) {
      setFormError(
        error instanceof Error && error.message !== ""
          ? error.message
          : "Failed to create the date. Try again.",
      );
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <SectionCard label="YOUR DATES">
        {loadState.status === "loading" && <Loading label="Loading your dates…" />}
        {loadState.status === "error" && (
          <View style={styles.center}>
            <Text style={[styles.muted, { color: colors.danger }]}>{loadState.message}</Text>
            <Pressable style={styles.button} onPress={() => void refresh()}>
              <Text style={styles.buttonLabel}>Try again</Text>
            </Pressable>
          </View>
        )}
        {loadState.status === "loaded" && loadState.dates.length === 0 && (
          <EmptyState
            title="No dates yet"
            body="Plan your first shared date below. It stays private to the two of you."
          />
        )}
        {loadState.status === "loaded" && loadState.dates.length > 0 && (
          <Timeline dates={loadState.dates} />
        )}
      </SectionCard>

      <SectionCard label="PLAN A DATE">
        <Field
          label="Title"
          value={title}
          onChangeText={setTitle}
          placeholder="Anniversary dinner"
        />
        <Field
          label="Date & time"
          value={scheduledFor}
          onChangeText={setScheduledFor}
          placeholder="2026-12-31 19:30"
        />
        <Field
          label="Notes (optional)"
          value={notes}
          onChangeText={setNotes}
          placeholder="Reserve the corner table…"
          multiline
        />
        <Field
          label="Location (optional)"
          value={location}
          onChangeText={setLocation}
          placeholder="The ramen place downtown"
        />
        {successMessage !== null && (
          <Text style={[styles.muted, styles.leftAligned, { color: colors.success }]}>
            {successMessage}
          </Text>
        )}
        {formError !== null && (
          <Text style={[styles.muted, styles.leftAligned, { color: colors.danger }]}>
            {formError}
          </Text>
        )}
        <Pressable style={styles.button} onPress={() => void handleCreate()} disabled={busy}>
          <Text style={styles.buttonLabel}>{busy ? "Creating…" : "Create date"}</Text>
        </Pressable>
      </SectionCard>
    </>
  );
}

function Timeline(props: { dates: DateView[] }): React.JSX.Element {
  const groups = groupByCalendarDate(props.dates);
  return (
    <View style={styles.timeline}>
      {groups.map((group) => (
        <View key={group.dateKey} style={styles.timelineGroup}>
          <DateGroupHeader dateKey={group.dateKey} count={group.dates.length} />
          {group.dates.map((date, index) => (
            <TimelineItem
              key={date.id}
              date={date}
              isLast={index === group.dates.length - 1}
            />
          ))}
        </View>
      ))}
    </View>
  );
}

function DateGroupHeader(props: { dateKey: string; count: number }): React.JSX.Element {
  const label = formatCalendarDateLabel(props.dateKey);
  return (
    <View style={styles.groupHeader}>
      <Text style={styles.groupHeaderLabel}>{label}</Text>
      <Text style={styles.groupHeaderCount}>
        {props.count === 1 ? "1 date" : `${props.count} dates`}
      </Text>
    </View>
  );
}

function TimelineItem(props: { date: DateView; isLast: boolean }): React.JSX.Element {
  return (
    <View style={styles.timelineItem}>
      <View style={styles.timelineConnector}>
        <View style={[styles.timelineDot, { backgroundColor: dateStatusColor[props.date.status] }]} />
        {!props.isLast && <View style={styles.timelineLine} />}
      </View>
      <TimelineRow date={props.date} />
    </View>
  );
}

function TimelineRow(props: { date: DateView }): React.JSX.Element {
  return (
    <Link href={{ pathname: appRoutes.dateDetails, params: { id: props.date.id } }} asChild>
      <Pressable style={({ pressed }) => [styles.row, pressed && styles.rowPressed]}>
        <Text style={styles.rowTitle}>{props.date.title}</Text>
        <Text style={styles.rowWhen}>{formatScheduledFor(props.date.scheduledFor)}</Text>
        <Text style={[styles.rowStatus, { color: dateStatusColor[props.date.status] }]}>
          {dateStatusLabel[props.date.status]}
        </Text>
        {props.date.location !== null && props.date.location !== "" && (
          <Text style={styles.rowLocation} numberOfLines={1}>
            {props.date.location}
          </Text>
        )}
        {props.date.notes !== null && props.date.notes !== "" && (
          <Text style={styles.rowNotes} numberOfLines={2}>
            {props.date.notes}
          </Text>
        )}
        <Text style={styles.rowHint}>View details</Text>
      </Pressable>
    </Link>
  );
}

function Loading(props: { label: string }): React.JSX.Element {
  return (
    <View style={styles.center}>
      <ActivityIndicator color={colors.accent} />
      <Text style={styles.muted}>{props.label}</Text>
    </View>
  );
}

function Field(props: {
  label: string;
  value: string;
  onChangeText: (value: string) => void;
  placeholder: string;
  multiline?: boolean;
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
        multiline={props.multiline === true}
      />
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
    gap: spacing.xl,
  },
  center: {
    alignItems: "center",
    gap: spacing.sm,
    paddingVertical: spacing.lg,
  },
  timeline: {
    gap: spacing.lg,
  },
  timelineGroup: {
    gap: 0,
  },
  groupHeader: {
    flexDirection: "row",
    alignItems: "baseline",
    gap: spacing.sm,
    marginBottom: spacing.sm,
  },
  groupHeaderLabel: {
    color: colors.text,
    fontSize: 15,
    fontWeight: "700",
  },
  groupHeaderCount: {
    color: colors.textMuted,
    fontSize: 12,
    fontWeight: "500",
  },
  timelineItem: {
    flexDirection: "row",
  },
  timelineConnector: {
    width: 20,
    alignItems: "center",
  },
  timelineDot: {
    width: 10,
    height: 10,
    borderRadius: 5,
    marginTop: spacing.md + 2,
  },
  timelineLine: {
    width: 2,
    flex: 1,
    backgroundColor: colors.border,
    marginTop: spacing.xs,
    marginBottom: spacing.xs,
  },
  row: {
    flex: 1,
    borderColor: colors.border,
    borderRadius: 12,
    borderWidth: 1,
    backgroundColor: colors.surface,
    padding: spacing.md,
    gap: spacing.xs,
  },
  rowPressed: {
    backgroundColor: "#201A31",
  },
  rowHint: {
    color: colors.accent,
    fontSize: 12,
    fontWeight: "700",
    letterSpacing: 1,
    marginTop: spacing.xs / 2,
  },
  rowTitle: {
    color: colors.text,
    fontSize: 16,
    fontWeight: "700",
  },
  rowWhen: {
    color: colors.accent,
    fontSize: 13,
    fontWeight: "600",
  },
  rowStatus: {
    color: colors.success,
    fontSize: 11,
    fontWeight: "700",
    letterSpacing: 1,
  },
  rowLocation: {
    color: colors.textMuted,
    fontSize: 13,
    lineHeight: 19,
    fontStyle: "italic",
  },
  rowNotes: {
    color: colors.textMuted,
    fontSize: 13,
    lineHeight: 19,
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
  muted: {
    color: colors.textMuted,
    fontSize: 14,
    lineHeight: 20,
    textAlign: "center",
  },
  leftAligned: {
    textAlign: "left",
  },
});
