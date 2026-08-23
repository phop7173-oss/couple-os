import type { MovieDateView } from "@couple-os/shared";
import type { RealtimeServer } from "./index";
import { movieDateRoom } from "./rooms";

export interface MovieDateBroadcaster {
  emitReadinessUpdated(movieDateId: string, state: MovieDateView): void;
  emitDateStarted(movieDateId: string, state: MovieDateView): void;
}

/**
 * Broadcasts authoritative Movie Date state to the date's room. Clients
 * render from these full server snapshots, so reordered or duplicate
 * events stay idempotent.
 */
export function createMovieDateBroadcaster(io: RealtimeServer): MovieDateBroadcaster {
  return {
    emitReadinessUpdated(movieDateId, state) {
      io.to(movieDateRoom(movieDateId)).emit("readiness:updated", { movieDateId, state });
    },
    emitDateStarted(movieDateId, state) {
      io.to(movieDateRoom(movieDateId)).emit("date:started", { movieDateId, state });
    },
  };
}