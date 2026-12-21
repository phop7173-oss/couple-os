import { StyleSheet, Text, View, type ViewStyle } from "react-native";
import { colors, spacing } from "../constants/theme";
import { FadeInView } from "./motion";

export interface SectionCardProps {
  label: string;
  children: React.ReactNode;
  style?: ViewStyle;
}

/** A labeled dashboard section that groups related content. */
export function SectionCard(props: SectionCardProps): React.JSX.Element {
  return (
    <FadeInView style={props.style}>
      <View style={styles.section}>
        <Text style={styles.label}>{props.label}</Text>
        {props.children}
      </View>
    </FadeInView>
  );
}

const styles = StyleSheet.create({
  section: {
    gap: spacing.sm,
  },
  label: {
    color: colors.accent,
    fontSize: 12,
    letterSpacing: 1.5,
    fontWeight: "800",
  },
});