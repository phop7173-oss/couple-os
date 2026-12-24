import { useCallback, useEffect, useRef, useState } from "react";
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { router } from "expo-router";
import { WebView, type WebViewMessageEvent } from "react-native-webview";
import {
  parseHouseToAppMessage,
  type AppToHouseMessage,
} from "@couple-os/contracts";
import { houseHtml } from "../../assets/house/houseBundle";
import { colors, radius, spacing } from "../constants/theme";
import { useCouple } from "../lib/couple";
import { CoupleRealtimeClient } from "../lib/coupleRealtime";
import { houseConfig } from "../lib/houseConfig";
import { HouseRealtimeSync } from "../lib/houseRealtime";
import { useIdentity } from "../lib/identity";
import { connectCoupleSocket } from "../lib/realtime";

/**
 * Integration Milestone 1: the 3D house inside the real app.
 *
 * - Hero identity comes from the signed-in account + couple state; the
 *   prototype identity switch is hidden by the injected bridge.
 * - Partner presence is the real couple-realtime presence, or honestly
 *   "unknown" until the socket reports. Never simulated.
 * - Milestone 2: hero state/action intents sync over the couple socket
 *   (HouseRealtimeSync); partner character is driven only by real
 *   partner events, last-known labelled stale when offline.
 * - The house document is bundled offline (scripts/bundle-house.mjs);
 *   the WebView may not navigate anywhere or load remote content.
 *
 * Extension points (app/design keep evolving): feature flags in
 * houseConfig, open actionIntent actions in the bridge contract, and
 * re-bundling the prototype with one script run.
 */
export function HouseScreen(): React.JSX.Element {
  const { userId } = useIdentity();
  const { state } = useCouple();
  const webViewRef = useRef<WebView>(null);
  const [houseReady, setHouseReady] = useState(false);
  const syncRef = useRef<HouseRealtimeSync | null>(null);
  const [presence, setPresence] = useState<
    AppToHouseMessage & { type: "partnerPresence" } | null
  >(null);

  const couple = state.status === "present" ? state.couple : null;
  const partnerUserId =
    couple !== null && userId !== null
      ? couple.partnerA.id === userId
        ? couple.partnerB.id
        : couple.partnerA.id
      : null;

  const sendToHouse = useCallback((message: AppToHouseMessage) => {
    const json = JSON.stringify(message);
    webViewRef.current?.injectJavaScript(
      `window.__coupleOSBridge && window.__coupleOSBridge.receive(${JSON.stringify(json)}); true;`,
    );
  }, []);

  // Real partner presence from the couple realtime socket.
  useEffect(() => {
    if (userId === null || partnerUserId === null) {
      return;
    }
    const socket = connectCoupleSocket(userId);
    const client = new CoupleRealtimeClient(undefined, {
      onPresence: (snapshot) => {
        const partner = snapshot.partners.find(
          (p) => p.userId === partnerUserId,
        );
        if (partner !== undefined) {
          syncRef.current?.setPartnerOnline(partner.online);
          setPresence({
            v: 1,
            type: "partnerPresence",
            payload: {
              partnerUserId,
              state: partner.online ? "online" : "offline",
              lastSeenAt: partner.lastSeenAt,
            },
          });
        }
      },
    });
    client.attach(socket);
    const sync = new HouseRealtimeSync(socket, partnerUserId, {
      sendToHouse,
      onRejected: (action, result) => {
        if (result.status === "rejected") {
          console.log("[house] action rejected", action, result.reason);
        }
      },
    });
    syncRef.current = sync;
    sync.attach();
    return () => {
      syncRef.current = null;
      socket.disconnect();
    };
  }, [userId, partnerUserId, sendToHouse]);

  // Identity + presence flow into the house once it reports ready.
  useEffect(() => {
    if (!houseReady || userId === null || couple === null) {
      return;
    }
    sendToHouse({
      v: 1,
      type: "heroIdentity",
      payload: {
        userId,
        coupleId: couple.id,
        // No backend character assignment yet: honest null, house uses
        // its configured default character locally.
        characterId: null,
        features: { ...houseConfig.features },
      },
    });
    if (presence !== null) {
      sendToHouse(presence);
    } else if (partnerUserId !== null) {
      sendToHouse({
        v: 1,
        type: "partnerPresence",
        payload: { partnerUserId, state: "unknown", lastSeenAt: null },
      });
    }
  }, [houseReady, userId, couple, presence, partnerUserId, sendToHouse]);

  const onMessage = useCallback((event: WebViewMessageEvent) => {
    const message = parseHouseToAppMessage(event.nativeEvent.data);
    if (message === null) {
      return; // invalid bridge traffic is dropped, never acted on
    }
    if (message.type === "ready") {
      setHouseReady(true);
    } else if (message.type === "heroState") {
      syncRef.current?.sendHeroState(message);
    } else if (message.type === "actionIntent") {
      void syncRef.current?.sendActionIntent(
        message.payload.action,
        message.payload.params,
      );
    }
  }, []);

  if (!houseConfig.enabled) {
    return <HouseNotice title="House is not enabled yet." />;
  }
  if (state.status === "loading" || state.status === "unsigned") {
    return (
      <SafeAreaView style={styles.safe}>
        <View style={styles.center}>
          <ActivityIndicator color={colors.accent} />
          <Text style={styles.muted}>Loading your couple space…</Text>
        </View>
      </SafeAreaView>
    );
  }
  if (couple === null) {
    return (
      <HouseNotice
        title={
          state.status === "error"
            ? "Could not load your couple space."
            : "Pair with your partner first — the house is for the two of you."
        }
      />
    );
  }

  return (
    <SafeAreaView style={styles.safe} edges={["top", "bottom"]}>
      <View style={styles.header}>
        <Pressable
          accessibilityRole="button"
          onPress={() => router.back()}
          style={styles.backButton}
        >
          <Text style={styles.backText}>‹ Back</Text>
        </Pressable>
        <Text style={styles.title}>Our House</Text>
        <Text style={styles.presence}>
          {presence === null
            ? "Partner · unknown"
            : presence.payload.state === "online"
              ? "Partner · online"
              : "Partner · offline"}
        </Text>
      </View>
      <WebView
        ref={webViewRef}
        source={{ html: houseHtml, baseUrl: "about:blank" }}
        originWhitelist={["about:blank", "data:*"]}
        onShouldStartLoadWithRequest={(request) =>
          request.url === "about:blank" || request.url.startsWith("data:")
        }
        onMessage={onMessage}
        javaScriptEnabled
        domStorageEnabled={false}
        allowFileAccess={false}
        allowUniversalAccessFromFileURLs={false}
        mixedContentMode="never"
        setSupportMultipleWindows={false}
        style={styles.webView}
      />
    </SafeAreaView>
  );
}

function HouseNotice({ title }: { title: string }): React.JSX.Element {
  return (
    <SafeAreaView style={styles.safe}>
      <View style={styles.center}>
        <Text style={styles.noticeTitle}>{title}</Text>
        <Pressable
          accessibilityRole="button"
          onPress={() => router.back()}
          style={styles.backButton}
        >
          <Text style={styles.backText}>‹ Back</Text>
        </Pressable>
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.background },
  center: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    gap: spacing.md,
    padding: spacing.lg,
  },
  header: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
    backgroundColor: colors.surface,
  },
  backButton: {
    paddingHorizontal: spacing.sm,
    paddingVertical: spacing.xs,
    borderRadius: radius.pill,
  },
  backText: { color: colors.accent, fontSize: 15, fontWeight: "600" },
  title: { color: colors.text, fontSize: 16, fontWeight: "700" },
  presence: { color: colors.textMuted, fontSize: 12 },
  muted: { color: colors.textMuted, fontSize: 14 },
  noticeTitle: {
    color: colors.text,
    fontSize: 16,
    fontWeight: "600",
    textAlign: "center",
  },
  webView: { flex: 1, backgroundColor: colors.background },
});
