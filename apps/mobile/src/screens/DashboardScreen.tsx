import { ScrollView, StyleSheet, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { CoupleHeader } from "../components/CoupleHeader";
import { EmptyState } from "../components/EmptyState";
import { QuickAction } from "../components/QuickAction";
import { SectionCard } from "../components/SectionCard";
import { ServerStatus } from "../components/ServerStatus";
import { ShellHeader } from "../components/ShellHeader";
import { useCouple } from "../lib/couple";
import { useIdentity } from "../lib/identity";
import { appRoutes } from "../navigation/routes";
import { colors, spacing } from "../constants/theme";

/**
 * The Couple OS Home/Dashboard. This is the default application entry point.
 *
 * Every section is honest about what is actually implemented:
 * - The couple header shows the authenticated user's genuine couple when one
 *   exists, and an honest setup state otherwise (nothing is fabricated).
 * - Upcoming shows an empty state because dates are not implemented yet.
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

        <CoupleHeader couple={couple} signedInUserId={userId} />

        <SectionCard label="UPCOMING">
          <EmptyState
            badge="COMING SOON"
            title="No upcoming dates yet"
            body="Date planning arrives in a future update. When it does, your shared plans and pending activities will appear here."
          />
        </SectionCard>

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
});

/** The partner is the couple member who is not the signed-in user. */
function partnerOf(partnerAId: string, partnerBId: string, userId: string | null): string {
  return userId !== null && partnerAId !== userId ? partnerAId : partnerBId;
}