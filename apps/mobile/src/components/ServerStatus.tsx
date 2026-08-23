import { useCallback, useEffect, useState } from "react";
import { ActivityIndicator, StyleSheet, Text, View } from "react-native";
import type { HealthResponse } from "@couple-os/shared";
import { fetchHealth } from "../lib/api";
import { colors } from "../constants/theme";

type StatusState =
  | { kind: "loading" }
  | { kind: "ok"; health: HealthResponse }
  | { kind: "error"; message: string };

export function ServerStatus(): React.JSX.Element {
  const [state, setState] = useState<StatusState>({ kind: "loading" });

  const load = useCallback(() => {
    let active = true;
    setState({ kind: "loading" });

    fetchHealth()
      .then((health) => {
        if (active) {
          setState({ kind: "ok", health });
        }
      })
      .catch((error: unknown) => {
        if (active) {
          const message = error instanceof Error ? error.message : "Unknown error";
          setState({ kind: "error", message });
        }
      });

    return () => {
      active = false;
    };
  }, []);

  useEffect(() => load(), [load]);

  return (
    <View style={styles.card}>
      <Text style={styles.label}>SERVER STATUS</Text>
      {state.kind === "loading" && (
        <View style={styles.row}>
          <ActivityIndicator color={colors.accent} />
          <Text style={styles.text}>Contacting the Couple OS backend…</Text>
        </View>
      )}
      {state.kind === "ok" && (
        <>
          <Text style={styles.value}>Connected</Text>
          <Text style={styles.detail}>
            {state.health.app} v{state.health.version} · database {state.health.database}
          </Text>
        </>
      )}
      {state.kind === "error" && (
        <>
          <Text style={[styles.value, { color: colors.danger }]}>Backend unreachable</Text>
          <Text style={styles.detail}>{state.message}</Text>
        </>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    borderColor: colors.border,
    borderRadius: 16,
    borderWidth: 1,
    backgroundColor: colors.surface,
    padding: 20,
    gap: 6,
  },
  label: {
    color: colors.textMuted,
    fontSize: 12,
    letterSpacing: 1.5,
    fontWeight: "600",
  },
  row: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
  },
  text: {
    color: colors.text,
    fontSize: 16,
  },
  value: {
    color: colors.success,
    fontSize: 18,
    fontWeight: "700",
  },
  detail: {
    color: colors.textMuted,
    fontSize: 13,
  },
});