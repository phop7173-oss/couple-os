import { useCallback, useEffect, useState } from "react";
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { Link } from "expo-router";
import { dateStatusColor, dateStatusLabel, type DateView, type MovieDateView } from "@couple-os/shared";
import { CoupleHeader } from "../components/CoupleHeader";
import { CoupleMascot } from "../components/CoupleMascot";
import { FadeInView } from "../components/motion";
import { QuickAction } from "../components/QuickAction";
import { SectionCard } from "../components/SectionCard";
import { ServerStatus } from "../components/ServerStatus";
import { ShellHeader } from "../components/ShellHeader";
import { fetchMyDates, fetchMyMovieDates } from "../lib/api";
import { useCouple } from "../lib/couple";
import { formatScheduledFor } from "../lib/dates";
import { useIdentity } from "../lib/identity";
import { appRoutes } from "../navigation/routes";
import { colors, spacing } from "../constants/theme";

/**
 * The Couple OS Home/Dashboard — the default application entry point.
 *
 * It communicates the user's current shared-space state honestly:
 * - The couple header shows the authenticated user's genuine couple when one
 *   exists, and an honest setup state otherwise (nothing is fabricated).
 * - UPCOMING surfaces the next shared Date from the server when one exists,
 *   and an actionable empty state otherwise.
 * - MOVIE DATE surfaces the couple's most recent shared Movie Date when one
 *   exists, and an actionable empty state otherwise.
 * - Quick actions lead to real screens; future areas show setup states.
 */
export function DashboardScreen(): React.JSX.Element {
  const { userId } = useIdentity();
  const { state } = useCouple();

  const couple =
    state.status === "present"
      ? {
          coupleId: state.couple.id,
          partnerUserId: partnerOf(state.couple.partnerA.id, state.couple.partnerB.id, userId),
        }
      : null;

  return (
    <SafeAreaView style={styles.safe}>
      <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        <ShellHeader
          eyebrow="COUPLE OS"
          title="Your shared space"
          subtitle="A private place for the two of you — plan, watch, and remember together."
        />

        <FadeInView delay={80}>
          <CoupleMascot mood={couple !== null ? "happy" : "idle"} size={200} />
        </FadeInView>

        <CoupleHeader couple={couple} signedInUserId={userId} />

        <DashboardSections coupleStatus={state.status} userId={userId} />

        <SectionCard label="QUICK ACTIONS">
          <View style={styles.grid}>
            <QuickAction
              title="Cinema"
              subtitle="Movie Date"
              href={appRoutes.cinema}
              icon="film-outline"
            />
            <QuickAction
              title="Dates"
              subtitle="Plan together"
              href={appRoutes.dates}
              icon="calendar-outline"
            />
            <QuickAction
              title="Memories"
              subtitle="Remember"
              href={appRoutes.memories}
              icon="images-outline"
            />
            <QuickAction
              title="Couple"
              subtitle="Your identity"
              href={appRoutes.couple}
              icon="heart-outline"
            />
          </View>
        </SectionCard>

        <SectionCard label="SYSTEM">
          <ServerStatus />
        </SectionCard>
      </ScrollView>
    </SafeAreaView>
  );
}

type CoupleStatus = ReturnType<typeof useCouple>["state"]["status"];

function DashboardSections(props: { coupleStatus: CoupleStatus; userId: string | null }): React.JSX.Element {
  const hasCouple = props.coupleStatus === "present";
  const [dates, setDates] = useState<DateView[] | null>(null);
  const [datesError, setDatesError] = useState(false);
  const [movieDates, setMovieDates] = useState<MovieDateView[] | null>(null);
  const [movieDatesError, setMovieDatesError] = useState(false);

  const userId = props.userId;
  const load = useCallback(async () => {
    if (userId === null || !hasCouple) {
      return;
    }
    try {
      const list = await fetchMyDates(userId);
      setDates(list);
      setDatesError(false);
    } catch {
      setDatesError(true);
    }
    try {
      const list = await fetchMyMovieDates(userId);
      setMovieDates(list);
      setMovieDatesError(false);
    } catch {
      setMovieDatesError(true);
    }
  }, [userId, hasCouple]);

  useEffect(() => {
    setDates(null);
    setMovieDates(null);
    setDatesError(false);
    setMovieDatesError(false);
    void load();
  }, [load, hasCouple]);

  if (props.coupleStatus === "loading") {
    return (
      <SectionCard label="UPCOMING DATE">
        <View style={styles.center}>
          <ActivityIndicator color={colors.accent} />
          <Text style={styles.muted}>Loading your shared space…</Text>
        </View>
      </SectionCard>
    );
  }

  if (props.coupleStatus === "error") {
    return (
      <SectionCard label="UPCOMING DATE">
        <View style={styles.center}>
          <Text style={[styles.muted, { color: colors.danger }]}>
            Could not reach your couple space just now.
          </Text>
          <Pressable style={styles.ghostButton} onPress={() => void load()} accessibilityRole="button">
            <Text style={styles.ghostButtonLabel}>Try again</Text>
          </Pressable>
        </View>
      </SectionCard>
    );
  }

  if (!hasCouple) {
    return (
      <>
        <SectionCard label="UPCOMING DATE">
          <View style={styles.emptyCard}>
            <Text style={styles.emptyTitle}>Connect your couple to plan dates</Text>
            <Text style={styles.emptyBody}>
              Establish your couple space, then your plans and Movie Dates will appear here.
            </Text>
            <Link href={appRoutes.couple} asChild>
              <Pressable style={styles.primaryButton} accessibilityRole="button">
                <Text style={styles.primaryButtonLabel}>Connect your couple</Text>
              </Pressable>
            </Link>
          </View>
        </SectionCard>
        <SectionCard label="MOVIE DATE">
          <View style={styles.emptyCard}>
            <Text style={styles.emptyTitle}>Plan a Movie Date together</Text>
            <Text style={styles.emptyBody}>
              Connect your couple, then create or join a shared Movie Date.
            </Text>
            <Link href={appRoutes.cinema} asChild>
              <Pressable style={styles.ghostButton} accessibilityRole="button">
                <Text style={styles.ghostButtonLabel}>Open Movie Date</Text>
              </Pressable>
            </Link>
          </View>
        </SectionCard>
      </>
    );
  }

  return (
    <>
      <SectionCard label="UPCOMING DATE">
        {datesError ? (
          <Text style={styles.errorLine}>Could not load your dates.</Text>
        ) : dates === null ? (
          <Loading label="Loading your dates…" />
        ) : dates.length === 0 ? (
          <View style={styles.emptyCard}>
            <Text style={styles.emptyTitle}>No dates planned yet</Text>
            <Text style={styles.emptyBody}>
              Plan your first shared date so something special shows up here for the two of you.
            </Text>
            <Link href={appRoutes.dates} asChild>
              <Pressable style={styles.primaryButton} accessibilityRole="button">
                <Text style={styles.primaryButtonLabel}>Plan a date</Text>
              </Pressable>
            </Link>
          </View>
        ) : (
          <UpcomingDateCard upcoming={nextUpcoming(dates)} link={appRoutes.dates} />
        )}
      </SectionCard>

      <SectionCard label="MOVIE DATE">
        {movieDatesError ? (
          <Text style={styles.errorLine}>Could not load your Movie Dates.</Text>
        ) : movieDates === null ? (
          <Loading label="Loading your Movie Dates…" />
        ) : movieDates.length === 0 ? (
          <View style={styles.emptyCard}>
            <Text style={styles.emptyTitle}>No Movie Date yet</Text>
            <Text style={styles.emptyBody}>
              Create one and share its ID with your partner, or join theirs to watch together.
            </Text>
            <Link href={appRoutes.cinema} asChild>
              <Pressable style={styles.primaryButton} accessibilityRole="button">
                <Text style={styles.primaryButtonLabel}>Create or join a Movie Date</Text>
              </Pressable>
            </Link>
          </View>
        ) : (
          <MovieDateCard latest={movieDates[movieDates.length - 1]} />
        )}
      </SectionCard>
    </>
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

/** The next upcoming (not yet completed/cancelled) date, else the nearest one. */
function nextUpcoming(dates: DateView[]): DateView {
  const active = dates.find((d) => d.status === "PLANNED" || d.status === "ACTIVE");
  return active ?? dates[dates.length - 1];
}

function UpcomingDateCard(props: { upcoming: DateView; link: string }): React.JSX.Element {
  const d = props.upcoming;
  return (
    <Link href={{ pathname: props.link }} asChild>
      <Pressable style={({ pressed }) => [styles.featureCard, pressed && styles.pressed]} accessibilityRole="button">
        <Text style={styles.featureTitle}>{d.title}</Text>
        <Text style={styles.featureWhen}>{formatScheduledFor(d.scheduledFor)}</Text>
        <View style={styles.labelRow}>
          <Text style={[styles.featureStatus, { color: dateStatusColor[d.status] }]}>
            {dateStatusLabel[d.status]}
          </Text>
          <Text style={styles.featureHint}>View all dates</Text>
        </View>
      </Pressable>
    </Link>
  );
}

function MovieDateCard(props: { latest: MovieDateView }): React.JSX.Element {
  const view = props.latest;
  return (
    <Link href={{ pathname: appRoutes.movieDate, params: { id: view.id } }} asChild>
      <Pressable style={({ pressed }) => [styles.featureCard, pressed && styles.pressed]} accessibilityRole="button">
        <Text style={styles.featureTitle}>{view.name}</Text>
        <Text style={styles.featureWhen}>Shared Movie Date · ID {view.id}</Text>
        <View style={styles.labelRow}>
          <Text style={styles.featureStatus}>{movieDateStatusLabel(view.status)}</Text>
          <Text style={styles.featureHint}>Open Movie Date</Text>
        </View>
      </Pressable>
    </Link>
  );
}

function movieDateStatusLabel(status: MovieDateView["status"]): string {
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
  grid: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: spacing.sm,
  },
  center: {
    alignItems: "center",
    gap: spacing.sm,
    paddingVertical: spacing.lg,
  },
  muted: {
    color: colors.textMuted,
    fontSize: 14,
    lineHeight: 20,
    textAlign: "center",
  },
  featureCard: {
    borderColor: colors.border,
    borderRadius: 16,
    borderWidth: 1,
    backgroundColor: colors.surface,
    padding: spacing.lg,
    gap: spacing.xs,
  },
  pressed: {
    backgroundColor: colors.surfaceSoft,
  },
  featureTitle: {
    color: colors.text,
    fontSize: 18,
    fontWeight: "700",
  },
  featureWhen: {
    color: colors.textMuted,
    fontSize: 14,
    lineHeight: 20,
  },
  labelRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginTop: spacing.xs,
  },
  featureStatus: {
    fontSize: 12,
    fontWeight: "700",
    letterSpacing: 1,
  },
  featureHint: {
    color: colors.accent,
    fontSize: 12,
    fontWeight: "700",
  },
  emptyCard: {
    borderColor: colors.border,
    borderRadius: 16,
    borderWidth: 1,
    backgroundColor: colors.surface,
    padding: spacing.lg,
    gap: spacing.sm,
  },
  emptyTitle: {
    color: colors.text,
    fontSize: 17,
    fontWeight: "700",
  },
  emptyBody: {
    color: colors.textMuted,
    fontSize: 14,
    lineHeight: 21,
  },
  primaryButton: {
    backgroundColor: colors.accent,
    borderRadius: 12,
    paddingVertical: 14,
    alignItems: "center",
    marginTop: spacing.xs,
  },
  primaryButtonLabel: {
    color: colors.background,
    fontSize: 15,
    fontWeight: "800",
  },
  ghostButton: {
    borderColor: colors.accent,
    borderRadius: 12,
    borderWidth: 1,
    paddingVertical: 14,
    alignItems: "center",
    marginTop: spacing.xs,
  },
  ghostButtonLabel: {
    color: colors.accent,
    fontSize: 15,
    fontWeight: "700",
  },
  errorLine: {
    color: colors.danger,
    fontSize: 14,
    lineHeight: 20,
  },
});

/** The partner is the couple member who is not the signed-in user. */
function partnerOf(partnerAId: string, partnerBId: string, userId: string | null): string {
  return userId !== null && partnerAId !== userId ? partnerAId : partnerBId;
}
