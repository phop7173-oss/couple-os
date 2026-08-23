export const colors = {
  background: "#0D0B14",
  surface: "#161320",
  border: "#2A2438",
  text: "#F4F1FA",
  textMuted: "#9A91B2",
  accent: "#C9A6FF",
  success: "#7BD88F",
  danger: "#E56B6F",
} as const;

/**
 * Shared spacing scale used across Couple OS screens. Kept small and
 * consistent; the dedicated design-polish phase will establish the full
 * token system.
 */
export const spacing = {
  xs: 6,
  sm: 12,
  md: 16,
  lg: 20,
  xl: 24,
  xxl: 32,
} as const;

/** Shared corner radii used across Couple OS surfaces. */
export const radius = {
  sm: 12,
  md: 16,
  pill: 999,
} as const;