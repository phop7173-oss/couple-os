/**
 * Per-socket fixed-window rate limiting for client realtime events
 * (Milestone 2). One limiter instance per connected socket; limits are
 * injectable through `RealtimeOptions.rateLimits` so tests can use tiny
 * windows without waiting.
 *
 * Policy: events over the limit are dropped (with a `rate_limited` ack
 * rejection where the event has an ack). Sustained abuse — more than
 * `abuseMultiplier`× the limit inside one window — disconnects the
 * socket. Limits are per event name; signaling/playback/transfer-state
 * get higher ceilings because ICE candidates and drift reports are
 * legitimately bursty, while chat/couple events stay human-scale.
 */

export interface RateLimitRule {
  /** Max events allowed per window. */
  limit: number;
  windowMs: number;
}

export type RateLimitedEvent =
  | "ping"
  | "room:join"
  | "couple:join"
  | "couple:event"
  | "chat:message"
  | "playback:update"
  | "webrtc:signal"
  | "transfer:request"
  | "transfer:accept"
  | "transfer:state"
  | "house:join"
  | "house:state"
  | "house:action";

export const DEFAULT_RATE_LIMITS: Record<RateLimitedEvent, RateLimitRule> = {
  ping: { limit: 60, windowMs: 60_000 },
  "room:join": { limit: 30, windowMs: 60_000 },
  "couple:join": { limit: 30, windowMs: 60_000 },
  "couple:event": { limit: 60, windowMs: 60_000 },
  "chat:message": { limit: 60, windowMs: 60_000 },
  // Drift reports fire on player time updates (several per second).
  "playback:update": { limit: 600, windowMs: 60_000 },
  // ICE candidate bursts during negotiation/re-negotiation.
  "webrtc:signal": { limit: 600, windowMs: 60_000 },
  "transfer:request": { limit: 30, windowMs: 60_000 },
  "transfer:accept": { limit: 30, windowMs: 60_000 },
  "transfer:state": { limit: 600, windowMs: 60_000 },
  // House M2: state is throttled client-side to ~4Hz; 600/min ceiling.
  "house:join": { limit: 30, windowMs: 60_000 },
  "house:state": { limit: 600, windowMs: 60_000 },
  "house:action": { limit: 120, windowMs: 60_000 },
};

export interface RateLimitDecision {
  allowed: boolean;
  /** True when abuse exceeds the multiplier; caller disconnects. */
  abuse: boolean;
}

export class SocketRateLimiter {
  private readonly windows = new Map<
    string,
    { count: number; windowStart: number }
  >();

  constructor(
    private readonly limits: Record<RateLimitedEvent, RateLimitRule> = DEFAULT_RATE_LIMITS,
    private readonly abuseMultiplier = 3,
    private readonly now: () => number = Date.now,
  ) {}

  check(event: RateLimitedEvent): RateLimitDecision {
    const rule = this.limits[event];
    const now = this.now();
    let entry = this.windows.get(event);
    if (entry === undefined || now - entry.windowStart >= rule.windowMs) {
      entry = { count: 0, windowStart: now };
      this.windows.set(event, entry);
    }
    entry.count += 1;
    return {
      allowed: entry.count <= rule.limit,
      abuse: entry.count > rule.limit * this.abuseMultiplier,
    };
  }
}
