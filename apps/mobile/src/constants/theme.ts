/**
 * Couple OS design tokens — UI v1 "cute character + soft pastel"
 * (chosen by Himura 2026-12-21).
 *
 * Soft cream/blush background, white surfaces, pink + lavender + mint +
 * peach accents, warm dark-plum text for readable contrast on pastel.
 * Exported names (colors/spacing/radius) are unchanged from the previous
 * dark theme so every screen picks up the new look without code changes.
 */
export const colors = {
  background: "#FFF6EF",
  surface: "#FFFFFF",
  surfaceSoft: "#FFF0F4",
  border: "#F4DCE4",
  text: "#472B3A",
  textMuted: "#8A6474",
  accent: "#C94F7C",
  accentSoft: "#FFD6E3",
  success: "#2F8F5B",
  danger: "#C93B4A",
} as const;

/** Pastel palette for characters, chips, icon wraps and decorations. */
export const pastel = {
  pink: "#FFC9DA",
  pinkDeep: "#F78FB0",
  blush: "#FFE3EC",
  lavender: "#DCCBFF",
  lavenderDeep: "#A98FE0",
  mint: "#BDEBD3",
  mintDeep: "#5FBF92",
  peach: "#FFD9B8",
  peachDeep: "#F2A65A",
  sky: "#C4E6FF",
  butter: "#FFF0B8",
  cream: "#FFF6EF",
} as const;

/** Shared spacing scale used across Couple OS screens. */
export const spacing = {
  xs: 6,
  sm: 12,
  md: 16,
  lg: 20,
  xl: 24,
  xxl: 32,
} as const;

/** Shared corner radii — rounder for the cute pastel look. */
export const radius = {
  sm: 16,
  md: 24,
  lg: 32,
  pill: 999,
} as const;

/** Soft, warm shadows (spread into card styles). */
export const shadows = {
  card: {
    shadowColor: "#E8A9BF",
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.22,
    shadowRadius: 14,
    elevation: 3,
  },
  soft: {
    shadowColor: "#E8A9BF",
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.16,
    shadowRadius: 8,
    elevation: 2,
  },
} as const;
