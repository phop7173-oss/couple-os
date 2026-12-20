import { Ionicons } from "@expo/vector-icons";
import { Link } from "expo-router";
import { Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { EmptyState } from "../components/EmptyState";
import { SectionCard } from "../components/SectionCard";
import { ShellHeader } from "../components/ShellHeader";
import { appRoutes } from "../navigation/routes";
import { colors, radius, spacing } from "../constants/theme";

/**
 * The Cinema area of Couple OS. It hosts the existing Movie Date experience
 * and is the single entry point to it. Playback, chat, and reactions are
 * future work and are shown as honest setup states.
 */
export function CinemaScreen(): React.JSX.Element {
  return (
    <SafeAreaView style={styles.safe}>
      <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        <ShellHeader
          eyebrow="CINEMA"
          title="Movie Date"
          subtitle="A shared movie night for the two of you — prepare together and start watching at the same time."
        />

        <SectionCard label="READY WHEN YOU ARE">
          <View style={styles.hero}>
            <View style={styles.iconWrap}>
              <Ionicons name="film" size={28} color={colors.accent} />
            </View>
            <Text style={styles.heroTitle}>Movie Date</Text>
            <Text style={styles.heroBody}>
              Create or join a Movie Date, confirm your readiness together, and start the shared
              experience.
            </Text>
            <Link href={appRoutes.movieDate} asChild>
              <Pressable style={({ pressed }) => [styles.cta, pressed && styles.ctaPressed]}>
                <Text style={styles.ctaLabel}>Create or join a Movie Date</Text>
              </Pressable>
            </Link>
          </View>
        </SectionCard>

        <SectionCard label="COMING NEXT">
          <EmptyState
            badge="FUTURE UPDATE"
            title="More of the shared experience"
            body="Synchronized playback, chat, and reactions arrive in later updates. Movie Date creation, joining, readiness, and start already work today."
          />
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
  hero: {
    borderColor: colors.border,
    borderRadius: radius.md,
    borderWidth: 1,
    backgroundColor: colors.surface,
    padding: spacing.lg,
    gap: spacing.sm,
  },
  iconWrap: {
    width: 48,
    height: 48,
    borderRadius: radius.sm,
    backgroundColor: "#201A31",
    alignItems: "center",
    justifyContent: "center",
  },
  heroTitle: {
    color: colors.text,
    fontSize: 22,
    fontWeight: "800",
  },
  heroBody: {
    color: colors.textMuted,
    fontSize: 15,
    lineHeight: 22,
  },
  cta: {
    marginTop: spacing.sm,
    borderColor: colors.accent,
    borderRadius: radius.sm,
    borderWidth: 1,
    paddingVertical: 14,
    alignItems: "center",
  },
  ctaPressed: {
    backgroundColor: "#201A31",
  },
  ctaLabel: {
    color: colors.accent,
    fontSize: 15,
    fontWeight: "700",
  },
});