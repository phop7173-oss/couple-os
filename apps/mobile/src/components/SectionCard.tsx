import { StyleSheet, Text, View, type ViewStyle } from "react-native";
import { colors, spacing } from "../constants/theme";

export interface SectionCardProps {
  label: string;
  children: React.ReactNode;
  style?: ViewStyle;
}

/** A labeled dashboard section that groups related content. */
export function SectionCard(props: SectionCardProps): React.JSX.Element {
  return (
    <View style={[styles.section, props.style]}>
      <Text style={styles.label}>{props.label}</Text>
      {props.children}
    </View>
  );
}

const styles = StyleSheet.create({
  section: {
    gap: spacing.sm,
  },
  label: {
    color: colors.textMuted,
    fontSize: 12,
    letterSpacing: 1.5,
    fontWeight: "600",
  },
});