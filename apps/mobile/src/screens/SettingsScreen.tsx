import { useEffect, useState } from "react";
import { Pressable, ScrollView, StyleSheet, Text, TextInput, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { ServerStatus } from "../components/ServerStatus";
import { SectionCard } from "../components/SectionCard";
import { ShellHeader } from "../components/ShellHeader";
import { useIdentity } from "../lib/identity";
import { fetchMe, listDevices, revokeDevice, updateProfile } from "../lib/api";
import type { DeviceView, UserProfile } from "@couple-os/shared";
import { colors, radius, spacing } from "../constants/theme";

/**
 * Settings (Milestone 1): account identity, profile (name/timezone),
 * registered devices with revoke (max 3 per account), sign-out, and
 * backend status. Only genuinely available settings are shown.
 */
export function SettingsScreen(): React.JSX.Element {
  const { userId, provider, signOut } = useIdentity();
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [devices, setDevices] = useState<DeviceView[]>([]);
  const [displayName, setDisplayName] = useState("");
  const [timezone, setTimezone] = useState("");
  const [notice, setNotice] = useState<string | null>(null);

  useEffect(() => {
    if (userId === null) {
      setProfile(null);
      setDevices([]);
      return;
    }
    let cancelled = false;
    void (async () => {
      try {
        const [me, mine] = await Promise.all([fetchMe(userId), listDevices(userId)]);
        if (!cancelled) {
          setProfile(me);
          setDevices(mine);
          setDisplayName(me.displayName ?? "");
          setTimezone(me.timezone ?? "");
        }
      } catch {
        if (!cancelled) {
          setNotice("Could not load your profile and devices from the server.");
        }
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [userId]);

  const saveProfile = async () => {
    if (userId === null) return;
    try {
      const updated = await updateProfile(
        {
          displayName: displayName.trim() === "" ? null : displayName.trim(),
          timezone: timezone.trim() === "" ? null : timezone.trim(),
        },
        userId,
      );
      setProfile(updated);
      setNotice("Profile saved.");
    } catch (error) {
      setNotice(error instanceof Error ? error.message : "Could not save your profile.");
    }
  };

  const handleRevoke = async (deviceId: string) => {
    if (userId === null) return;
    try {
      const revoked = await revokeDevice(deviceId, userId);
      setDevices((current) =>
        current.map((device) => (device.id === revoked.id ? revoked : device)),
      );
      setNotice("Device revoked.");
    } catch (error) {
      setNotice(error instanceof Error ? error.message : "Could not revoke that device.");
    }
  };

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
              {provider === "dev"
                ? "Development identity. Production sign-in uses the managed auth provider."
                : "Signed in through the managed auth provider. Your session is stored securely on this device."}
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

        {userId !== null && (
          <SectionCard label="PROFILE">
            <View style={styles.card}>
              <Text style={styles.cardTitle}>Display name</Text>
              <TextInput
                style={styles.input}
                value={displayName}
                onChangeText={setDisplayName}
                placeholder={profile?.displayName ?? "Your name"}
                placeholderTextColor={colors.textMuted}
              />
              <Text style={styles.cardTitle}>Timezone</Text>
              <TextInput
                style={styles.input}
                value={timezone}
                onChangeText={setTimezone}
                placeholder="Asia/Yangon"
                placeholderTextColor={colors.textMuted}
                autoCapitalize="none"
                autoCorrect={false}
              />
              <Pressable style={styles.signOutButton} onPress={() => void saveProfile()}>
                <Text style={[styles.signOutLabel, { color: colors.accent }]}>Save profile</Text>
              </Pressable>
            </View>
          </SectionCard>
        )}

        {userId !== null && (
          <SectionCard label="DEVICES">
            <View style={styles.card}>
              <Text style={styles.cardBody}>
                Up to 3 devices per account. Revoking a device stops it being trusted for
                this account.
              </Text>
              {devices.length === 0 ? (
                <Text style={styles.cardBody}>No devices registered yet.</Text>
              ) : (
                devices.map((device) => (
                  <View key={device.id} style={styles.deviceRow}>
                    <View style={{ flex: 1 }}>
                      <Text style={styles.cardTitle}>{device.name}</Text>
                      <Text style={styles.cardBody}>
                        {device.platform} · last seen{" "}
                        {new Date(device.lastSeenAt).toLocaleString()}
                        {device.revokedAt !== null ? " · revoked" : ""}
                      </Text>
                    </View>
                    {device.revokedAt === null && (
                      <Pressable
                        style={styles.signOutButton}
                        onPress={() => void handleRevoke(device.id)}
                      >
                        <Text style={styles.signOutLabel}>Revoke</Text>
                      </Pressable>
                    )}
                  </View>
                ))
              )}
            </View>
          </SectionCard>
        )}

        {notice !== null && (
          <SectionCard label="NOTICE">
            <Text style={styles.cardBody}>{notice}</Text>
          </SectionCard>
        )}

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
  input: {
    borderColor: colors.border,
    borderRadius: radius.sm,
    borderWidth: 1,
    color: colors.text,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    fontSize: 15,
  },
  deviceRow: { flexDirection: "row", alignItems: "center", gap: spacing.sm },
  signOutLabel: {
    color: colors.danger,
    fontSize: 14,
    fontWeight: "700",
  },
});