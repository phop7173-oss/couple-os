import { Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { ServerStatus } from "../components/ServerStatus";
import { SectionCard } from "../components/SectionCard";
import { ShellHeader } from "../components/ShellHeader";
import { useIdentity } from "../lib/identity";
import { colors, radius, spacing } from "../constants/theme";

/**
 * The Settings area entry point. Only genuinely available settings are shown:
 * the current development identity with a working sign-out, and backend
 * status. Account, privacy, and security settings arrive in future updates
 * and are shown honestly as such.
 */
export function SettingsScreen(): React.JSX.Element {
  const { userId, signOut } = useIdentity();

  return (
    <SafeAreaView style={styles.safe}>
      <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        <ShellHeader eyebrow="SETTINGS" title="Settings" subtitle="Application and account settings." />

        <SectionCard label="ACCOUNT">
          <View style={styles.card}>
            <Text style={styles.cardTitle}>
              {userId !== null ? `Signed in as ${userId}` : "Not signed in"}
            </Text>
            <Text style={styles.cardBody}>
              Development identity only. A managed sign-in arrives with the production
              authentication provider.
            </Text>
            {userId !== null && (
              <Pressable
                id="sign-out"
                style={({ pressed }) => [styles.signOutButton, pressed && styles.signOutPressed]}
                onPress={signOut}
              >
                <Text style={styles.signOutLabel}>Sign out</Text>
              </Pressable>
            )}
          </View>
        </SectionCard>

        <SectionCard label="SYSTEM">
          <ServerStatus />
        </SectionCard>

        <SectionCard label="ABOUT">
          <View style={styles.card}>
            <Text style={styles.cardTitle}>Couple OS</Text>
            <Text style={styles.cardBody}>
              A private shared digital space for couples. Version 0.1.0.
            </Text>
          </View>
        </SectionCard>

        <SectionCard label="COMING SOON">
          <View style={styles.card}>
            <Text style={styles.cardTitle}>More settings</Text>
            <Text style={styles.cardBody}>
              Account, privacy, and security settings arrive in future updates.
            </Text>
          </View>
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
  card: {
    borderColor: colors.border,
    borderRadius: radius.md,
    borderWidth: 1,
    backgroundColor: colors.surface,
    padding: spacing.lg,
    gap: spacing.xs,
  },
  cardTitle: {
    color: colors.text,
    fontSize: 16,
    fontWeight: "700",
  },
  cardBody: {
    color: colors.textMuted,
    fontSize: 14,
    lineHeight: 21,
  },
  signOutButton: {
    alignSelf: "flex-start",
    borderColor: colors.danger,
    borderRadius: radius.sm,
    borderWidth: 1,
    paddingVertical: spacing.sm,
    paddingHorizontal: spacing.lg,
    marginTop: spacing.md,
  },
  signOutPressed: {
    backgroundColor: colors.surface,
  },
  signOutLabel: {
    color: colors.danger,
    fontSize: 14,
    fontWeight: "700",
  },
});