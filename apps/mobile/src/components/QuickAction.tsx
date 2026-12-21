import { Ionicons } from "@expo/vector-icons";
import { Link } from "expo-router";
import { StyleSheet, Text, View } from "react-native";
import { colors, pastel, radius, shadows, spacing } from "../constants/theme";
import { BouncyPressable } from "./motion";

export interface QuickActionProps {
  title: string;
  subtitle: string;
  href: string;
  icon: keyof typeof Ionicons.glyphMap;
}

const TINTS = [
  { wrap: pastel.blush, icon: colors.accent },
  { wrap: pastel.lavender, icon: pastel.lavenderDeep },
  { wrap: pastel.mint, icon: pastel.mintDeep },
  { wrap: pastel.peach, icon: pastel.peachDeep },
] as const;

/** A pressable dashboard quick action that navigates to a shell area. */
export function QuickAction(props: QuickActionProps): React.JSX.Element {
  const tint = TINTS[props.title.length % TINTS.length] ?? TINTS[0];
  return (
    <Link href={props.href} asChild>
      <BouncyPressable containerStyle={styles.cardWrap} style={styles.card}>
        <View style={[styles.iconWrap, { backgroundColor: tint.wrap }]}>
          <Ionicons name={props.icon} size={24} color={tint.icon} />
        </View>
        <Text style={styles.title}>{props.title}</Text>
        <Text style={styles.subtitle}>{props.subtitle}</Text>
      </BouncyPressable>
    </Link>
  );
}

const styles = StyleSheet.create({
  cardWrap: {
    flexGrow: 1,
    flexBasis: "45%",
  },
  card: {
    minHeight: 148,
    borderColor: colors.border,
    borderRadius: radius.md,
    borderWidth: 1,
    backgroundColor: colors.surface,
    ...shadows.card,
    padding: spacing.md,
    gap: spacing.xs,
  },
  iconWrap: {
    width: 48,
    height: 48,
    borderRadius: radius.pill,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: spacing.xs,
  },
  title: {
    color: colors.text,
    fontSize: 16,
    fontWeight: "700",
  },
  subtitle: {
    color: colors.textMuted,
    fontSize: 13,
    lineHeight: 18,
  },
});