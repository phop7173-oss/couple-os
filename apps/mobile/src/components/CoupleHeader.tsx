import { StyleSheet, Text, View } from "react-native";
import { colors, radius, shadows, spacing } from "../constants/theme";
import { FadeInView } from "./motion";

/**
 * The minimal genuine couple information the dashboard can display: the
 * couple identity and the partner user identity. Partner presence is not
 * implemented yet, so only the partner identity is available. The component
 * renders from this type so the couple identity system plugs into the
 * dashboard without redesigning it.
 */
export interface CoupleHeaderData {
  coupleId: string;
  partnerUserId: string;
}

export interface CoupleHeaderProps {
  couple: CoupleHeaderData | null;
  signedInUserId: string | null;
}

/**
 * The dashboard couple header. Shows real couple information when it is
 * genuinely available and an honest setup state otherwise. It never
 * fabricates couple names, relationship statistics, or partner data.
 */
export function CoupleHeader(props: CoupleHeaderProps): React.JSX.Element {
  if (props.couple !== null) {
    return (
      <FadeInView>
      <View style={styles.card}>
        <Text style={styles.label}>YOUR COUPLE</Text>
        <Text style={styles.coupleName}>You and {props.couple.partnerUserId}</Text>
        <Text style={styles.muted}>
          Your private shared space · Couple code {props.couple.coupleId}
        </Text>
      </View>
      </FadeInView>
    );
  }

  return (
    <FadeInView>
    <View style={styles.card}>
      <Text style={styles.label}>YOUR COUPLE</Text>
      <Text style={styles.setupTitle}>Your couple space isn’t connected yet.</Text>
      <Text style={styles.muted}>
        Couple identity and partner connection arrive in a future update. No couple or partner
        details exist yet.
      </Text>
      {props.signedInUserId !== null ? (
        <Text style={styles.identity}>
          Signed in as {props.signedInUserId} (development)
        </Text>
      ) : (
        <Text style={styles.identity}>Not signed in yet.</Text>
      )}
    </View>
    </FadeInView>
  );
}

const styles = StyleSheet.create({
  card: {
    borderColor: colors.border,
    borderRadius: radius.md,
    borderWidth: 1,
    backgroundColor: colors.surface,
    ...shadows.card,
    padding: spacing.lg,
    gap: spacing.xs,
  },
  label: {
    color: colors.accent,
    fontSize: 12,
    letterSpacing: 1.5,
    fontWeight: "700",
  },
  coupleName: {
    color: colors.text,
    fontSize: 22,
    fontWeight: "800",
  },
  setupTitle: {
    color: colors.text,
    fontSize: 17,
    fontWeight: "700",
  },
  muted: {
    color: colors.textMuted,
    fontSize: 14,
    lineHeight: 21,
  },
  identity: {
    color: colors.textMuted,
    fontSize: 13,
    lineHeight: 20,
    marginTop: spacing.xs,
  },
});