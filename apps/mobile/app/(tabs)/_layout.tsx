import { Ionicons } from "@expo/vector-icons";
import { Tabs } from "expo-router";
import { colors, shadows } from "../../src/constants/theme";
import { type TabAreaId } from "../../src/navigation/areas";

const tabIcon: Record<TabAreaId, { active: keyof typeof Ionicons.glyphMap; inactive: keyof typeof Ionicons.glyphMap }> = {
  home: { active: "home", inactive: "home-outline" },
  cinema: { active: "film", inactive: "film-outline" },
  dates: { active: "calendar", inactive: "calendar-outline" },
  memories: { active: "images", inactive: "images-outline" },
  settings: { active: "settings", inactive: "settings-outline" },
};

/**
 * The Couple OS bottom navigation. It exposes the five primary areas; the
 * Couple area is reachable from the Home dashboard.
 */
export default function TabsLayout(): React.JSX.Element {
  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        tabBarActiveTintColor: colors.accent,
        tabBarInactiveTintColor: colors.textMuted,
        tabBarStyle: {
          backgroundColor: colors.surface,
          borderTopColor: colors.border,
          borderTopWidth: 1,
          borderTopLeftRadius: 26,
          borderTopRightRadius: 26,
          height: 70,
          paddingTop: 8,
          paddingBottom: 10,
          ...shadows.card,
        },
        tabBarLabelStyle: {
          fontSize: 11,
          fontWeight: "700",
        },
      }}
    >
      <Tabs.Screen
        name="index"
        options={{
          title: "Home",
          tabBarIcon: ({ color, size, focused }) => (
            <Ionicons name={focused ? tabIcon.home.active : tabIcon.home.inactive} size={size} color={color} />
          ),
        }}
      />
      <Tabs.Screen
        name="cinema"
        options={{
          title: "Cinema",
          tabBarIcon: ({ color, size, focused }) => (
            <Ionicons name={focused ? tabIcon.cinema.active : tabIcon.cinema.inactive} size={size} color={color} />
          ),
        }}
      />
      <Tabs.Screen
        name="dates"
        options={{
          title: "Dates",
          tabBarIcon: ({ color, size, focused }) => (
            <Ionicons name={focused ? tabIcon.dates.active : tabIcon.dates.inactive} size={size} color={color} />
          ),
        }}
      />
      <Tabs.Screen
        name="memories"
        options={{
          title: "Memories",
          tabBarIcon: ({ color, size, focused }) => (
            <Ionicons name={focused ? tabIcon.memories.active : tabIcon.memories.inactive} size={size} color={color} />
          ),
        }}
      />
      <Tabs.Screen
        name="settings"
        options={{
          title: "Settings",
          tabBarIcon: ({ color, size, focused }) => (
            <Ionicons name={focused ? tabIcon.settings.active : tabIcon.settings.inactive} size={size} color={color} />
          ),
        }}
      />
    </Tabs>
  );
}