import { ScrollView, StyleSheet } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { EmptyState } from "../components/EmptyState";
import { SectionCard } from "../components/SectionCard";
import { ShellHeader } from "../components/ShellHeader";
import { colors, spacing } from "../constants/theme";

/**
 * The Memories area. Memories are not implemented yet, so this screen shows
 * an intentional setup state. It never fabricates memories or media.
 */
export function MemoriesScreen(): React.JSX.Element {
  return (
    <SafeAreaView style={styles.safe}>
      <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        <ShellHeader
          eyebrow="MEMORIES"
          title="Memories"
          subtitle="Keep the meaningful experiences you share."
        />

        <SectionCard label="YOUR MEMORIES">
          <EmptyState
            mascot="waiting"
            badge="COMING SOON"
            title="No memories yet"
            body="Memories arrive in a future update. When they do, your shared moments and experiences will live here."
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
});