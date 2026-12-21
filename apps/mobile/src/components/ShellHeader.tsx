import { StyleSheet, Text } from "react-native";
import { colors, spacing } from "../constants/theme";
import { FadeInView } from "./motion";

export interface ShellHeaderProps {
  eyebrow: string;
  title: string;
  subtitle?: string;
}

/** Consistent screen header for every Couple OS shell area. */
export function ShellHeader(props: ShellHeaderProps): React.JSX.Element {
  return (
    <FadeInView style={styles.container}>
      <Text style={styles.eyebrow}>{props.eyebrow}</Text>
      <Text style={styles.title}>{props.title}</Text>
      {props.subtitle !== undefined && <Text style={styles.subtitle}>{props.subtitle}</Text>}
    </FadeInView>
  );
}

const styles = StyleSheet.create({
  container: {
    gap: spacing.xs,
    paddingBottom: spacing.lg,
  },
  eyebrow: {
    color: colors.accent,
    fontSize: 13,
    letterSpacing: 3,
    fontWeight: "700",
  },
  title: {
    color: colors.text,
    fontSize: 32,
    fontWeight: "800",
    lineHeight: 38,
  },
  subtitle: {
    color: colors.textMuted,
    fontSize: 16,
    lineHeight: 24,
  },
});