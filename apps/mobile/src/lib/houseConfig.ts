import type { HouseFeatureFlags } from "@couple-os/contracts";

/**
 * House integration config (Milestone 1).
 *
 * Himura 2026-12-24: the app and design are NOT finished — we keep
 * improving and adding features/logic. This module is the single place
 * to flip house features on as each milestone lands, without touching
 * the house bundle or the bridge contract.
 */
export const houseConfig = {
  /** Master switch for the house screen entry point. */
  enabled: true,
  /**
   * Character used until backend character assignment exists. The bridge
   * sends characterId: null (honest), and the house falls back to this
   * default locally. Replace with the real assignment when it lands.
   */
  defaultCharacterId: "astrea",
  features: {
    movieDateBridge: false, // Milestone 4
    chat: false, // Milestone 5
    wardrobe: false, // future, after model/rig approval
    backgroundMusic: false, // until MP3 assets ship in the repo
    realtimeSync: true, // Milestone 2: live partner character sync
  } satisfies HouseFeatureFlags,
} as const;
