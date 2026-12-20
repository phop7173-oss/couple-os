import type { PushConfig } from "../config";

/**
 * Milestone 2 push dispatch.
 *
 * The only production implementation talks to Expo's push service, and
 * only when `EXPO_PUSH_ENABLED=true`. That flag stays off until the mobile
 * app ships `expo-notifications` with EAS project + FCM/APNs credentials
 * (see docs/MILESTONE-2-REALTIME-CORE.md). While disabled, dispatch
 * returns `{ status: "disabled", attempted: 0 }` — it never fakes a send.
 *
 * Push content is a generic wake only ("New activity from your partner"
 * plus routing data: type/coupleId/seq). Couple-event payload content
 * never transits Expo/APNs/FCM.
 */

export interface PushDispatchInput {
  tokens: string[];
  title: string;
  body: string;
  /** Routing data only; must not contain event payload content. */
  data: Record<string, string | number>;
}

export interface PushDispatchResult {
  status: "sent" | "partial" | "failed" | "disabled" | "no_tokens";
  /** Tokens actually submitted to Expo (0 while disabled). */
  attempted: number;
  /** Tickets Expo accepted. */
  accepted: number;
  /** Tokens Expo reported as DeviceNotRegistered; caller must revoke. */
  invalidTokens: string[];
}

export interface PushDispatcher {
  dispatch(input: PushDispatchInput): Promise<PushDispatchResult>;
}

const EXPO_PUSH_SEND_URL = "https://exp.host/--/api/v2/push/send";
/** Expo accepts at most 100 messages per request. */
const EXPO_CHUNK_SIZE = 100;

type FetchFn = typeof fetch;

interface ExpoTicket {
  status?: string;
  details?: { error?: string };
}

/**
 * Expo push dispatcher. `fetchFn` is injectable for tests; production uses
 * the global fetch. Network/HTTP failures are reported as `failed` with
 * the attempted count — never thrown into the realtime path and never
 * reported as success.
 */
export class ExpoPushDispatcher implements PushDispatcher {
  constructor(
    private readonly config: PushConfig,
    private readonly fetchFn: FetchFn = fetch,
  ) {}

  async dispatch(input: PushDispatchInput): Promise<PushDispatchResult> {
    if (!this.config.enabled) {
      return { status: "disabled", attempted: 0, accepted: 0, invalidTokens: [] };
    }
    if (input.tokens.length === 0) {
      return { status: "no_tokens", attempted: 0, accepted: 0, invalidTokens: [] };
    }
    let attempted = 0;
    let accepted = 0;
    const invalidTokens: string[] = [];
    for (let start = 0; start < input.tokens.length; start += EXPO_CHUNK_SIZE) {
      const chunk = input.tokens.slice(start, start + EXPO_CHUNK_SIZE);
      attempted += chunk.length;
      let tickets: ExpoTicket[];
      try {
        const response = await this.fetchFn(EXPO_PUSH_SEND_URL, {
          method: "POST",
          headers: {
            "content-type": "application/json",
            accept: "application/json",
            ...(this.config.accessToken !== null
              ? { authorization: `Bearer ${this.config.accessToken}` }
              : {}),
          },
          body: JSON.stringify(
            chunk.map((token) => ({
              to: token,
              title: input.title,
              body: input.body,
              data: input.data,
              priority: "high",
            })),
          ),
        });
        if (!response.ok) {
          return {
            status: accepted > 0 ? "partial" : "failed",
            attempted,
            accepted,
            invalidTokens,
          };
        }
        const payload = (await response.json()) as { data?: ExpoTicket[] };
        tickets = Array.isArray(payload.data) ? payload.data : [];
      } catch {
        return {
          status: accepted > 0 ? "partial" : "failed",
          attempted,
          accepted,
          invalidTokens,
        };
      }
      tickets.forEach((ticket, index) => {
        if (ticket.status === "ok") {
          accepted += 1;
        } else if (ticket.details?.error === "DeviceNotRegistered") {
          const token = chunk[index];
          if (token !== undefined) {
            invalidTokens.push(token);
          }
        }
      });
    }
    return {
      status: accepted === attempted ? "sent" : accepted > 0 ? "partial" : "failed",
      attempted,
      accepted,
      invalidTokens,
    };
  }
}

export function createPushDispatcher(config: PushConfig): PushDispatcher {
  return new ExpoPushDispatcher(config);
}
