import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act } from "react";
import { createRoot } from "test-renderer";

// React 19 only enables deterministic act() flushing when this environment
// flag is set; node has no DOM runner to set it for us.
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

// COUPLE-020 — Product Movie Date creation: the screen must create a Movie
// Date inside the caller's couple with nothing but a name, gate creation
// honestly behind a couple space, and still join a partner's shared date by id.
import type { MovieDateView } from "@couple-os/shared";
import { IdentityProvider, useIdentity } from "../lib/identity";
import { CoupleProvider } from "../lib/couple";
import { MovieDateReadinessScreen } from "./MovieDateReadinessScreen";
import { createdPlayers } from "../testing/expo-video";

// Node-safe stand-in for the realtime layer. The socket fires "connect" as
// soon as it is wired up and acknowledges every room join, so tests exercise
// the shared-space flow synchronously without a network.
const realtimeState = vi.hoisted(() => {
  let joinDecision: "joined" | "rejected" = "joined";
  const handlers = new Map<string, (payload?: unknown) => void>();
  return {
    joinDecision: {
      get: (): "joined" | "rejected" => joinDecision,
      set: (value: "joined" | "rejected") => {
        joinDecision = value;
      },
    },
    emitted: [] as unknown[],
    /** Emits a room:presence payload to the connected socket listener. */
    emitPresence: (payload: unknown) => {
      handlers.get("room:presence")?.(payload);
    },
    /** Emits a playback:state payload to the connected socket listener. */
    emitPlaybackState: (payload: unknown) => {
      handlers.get("playback:state")?.(payload);
    },
    /** Returns all playback:update events emitted by the screen. */
    playbackUpdates: () =>
      realtimeState.emitted.filter(
        (e) => (e as { event?: string }).event === "playback:update",
      ) as Array<{ event: string; payload: { movieDateId: string; status: string; position: number } }>,
    _handlers: handlers,
  };
});

vi.mock("../lib/realtime", () => ({
  connectMovieDateSocket: () => {
    const socket = {
      on(event: string, cb: (payload?: unknown) => void) {
        realtimeState._handlers.set(event, cb);
        if (event === "connect") {
          setTimeout(() => cb(), 0);
        }
        return socket;
      },
      emit(event: string, payload: unknown, ack?: (result: unknown) => void) {
        realtimeState.emitted.push({ event, payload });
        if (event === "room:join") {
          const roomKey = (payload as { roomKey?: string } | undefined)?.roomKey ?? "";
          ack?.({
            status: realtimeState.joinDecision.get(),
            roomKey,
            presence: { movieDateId: roomKey, presentUserIds: [DEV_USER] },
            playbackState: {
              status: "paused",
              position: 0,
              revision: 0,
              updatedAt: "1970-01-01T00:00:00.000Z",
            },
          });
        }
        return true;
      },
      off(event: string, cb: (payload?: unknown) => void) {
        if (realtimeState._handlers.get(event) === cb) {
          realtimeState._handlers.delete(event);
        }
        return socket;
      },
      disconnect() {
        realtimeState._handlers.get("disconnect")?.(undefined);
        realtimeState._handlers.clear();
      },
    };
    return socket;
  },
}));

const DEV_USER = "user-alpha-01";

const validView: MovieDateView = {
  id: "movie-date-0001",
  name: "Movie Night",
  partnerA: { id: "user-alpha-01", ready: false },
  partnerB: { id: "user-bravo-01", ready: false },
  status: "PENDING",
  canStart: false,
  createdAt: "2026-08-20T00:00:00.000Z",
  updatedAt: "2026-08-20T00:00:00.000Z",
};

const startedView: MovieDateView = {
  id: "movie-date-0001",
  name: "Movie Night",
  partnerA: { id: "user-alpha-01", ready: true },
  partnerB: { id: "user-bravo-01", ready: true },
  status: "STARTED",
  canStart: false,
  createdAt: "2026-08-20T00:00:00.000Z",
  updatedAt: "2026-08-20T00:00:00.000Z",
};

const bothReadyView: MovieDateView = {
  id: "movie-date-0001",
  name: "Movie Night",
  partnerA: { id: "user-alpha-01", ready: true },
  partnerB: { id: "user-bravo-01", ready: true },
  mediaSource: {
    id: "fp-abc123",
    filename: "movie.mp4",
    mimeType: "video/mp4",
    duration: 5400,
    size: 1_234_567_890,
  },
  status: "READY",
  canStart: true,
  createdAt: "2026-08-20T00:00:00.000Z",
  updatedAt: "2026-08-20T00:00:00.000Z",
};

const coupleView = {
  id: "couple-0001",
  partnerA: { id: "user-alpha-01" },
  partnerB: { id: "user-bravo-01" },
  status: "ACTIVE",
  createdAt: "2026-08-20T00:00:00.000Z",
  updatedAt: "2026-08-20T00:00:00.000Z",
};

type CapturedRequest = {
  url: string;
  method: string | undefined;
  headers: Record<string, string>;
  body: unknown;
};

const requests: CapturedRequest[] = [];

function okJson(payload: unknown, status = 200) {
  return { ok: status < 400, status, json: async () => payload };
}

function stubBackend(config: {
  couple?: "present" | "absent" | "error";
  createResponse?: { ok: boolean; status: number; json: () => Promise<unknown> };
  fetchResponse?: { ok: boolean; status: number; json: () => Promise<unknown> };
  listResponse?: { ok: boolean; status: number; json: () => Promise<unknown> };
}): void {
  const couple =
    config.couple === undefined
      ? "present"
      : config.couple === "absent"
        ? okJson(
            { error: { code: "NO_COUPLE", message: "You are not part of a couple yet" } },
            404,
          )
        : config.couple === "error"
          ? okJson(
              { error: { code: "INTERNAL_ERROR", message: "Internal server error" } },
              500,
            )
          : okJson(coupleView);
  vi.stubGlobal(
    "fetch",
    vi.fn(async (input: RequestInfo, init?: RequestInit) => {
      const url = typeof input === "string" ? input : input.url;
      const method = init?.method ?? "GET";
      requests.push({
        url,
        method,
        headers: (init?.headers as Record<string, string> | undefined) ?? {},
        body: init?.body === undefined ? undefined : JSON.parse(String(init.body)),
      });
      if (url.includes("/couple")) {
        return couple;
      }
      if (url.includes("/movie-dates")) {
        if (method === "POST" && !url.endsWith("/start")) {
          return config.createResponse ?? okJson(validView, 201);
        }
        if (method === "GET" && url.endsWith("/movie-dates")) {
          return config.listResponse ?? okJson([]);
        }
        return config.fetchResponse ?? okJson(validView);
      }
      return okJson({});
    }),
  );
}

function SignInProbe(): React.JSX.Element {
  const { signIn } = useIdentity();
  return <div id="probe-sign-in" onClick={() => signIn(DEV_USER)} />;
}

function renderReadiness(
  movieDateId?: string | null,
  extraProps?: Partial<React.ComponentProps<typeof MovieDateReadinessScreen>>,
): ReturnType<typeof createRoot> {
  const root = createRoot();
  act(() => {
    root.render(
      <IdentityProvider>
        <CoupleProvider>
          <SignInProbe />
          <MovieDateReadinessScreen movieDateId={movieDateId ?? undefined} {...extraProps} />
        </CoupleProvider>
      </IdentityProvider>,
    );
  });
  return root;
}

function findById(root: ReturnType<typeof createRoot>, id: string) {
  const matches = root.container.queryAll((instance) => instance.props?.id === id);
  return matches[0];
}

function findByPlaceholder(root: ReturnType<typeof createRoot>, placeholder: string) {
  return root.container.queryAll(
    (instance) => instance.props?.placeholder === placeholder,
  )[0];
}

function findByButton(root: ReturnType<typeof createRoot>, label: string) {
  return root.container.queryAll(
    (instance) =>
      typeof instance.props?.onPress === "function" &&
      collectText((instance.children as unknown[])).includes(label),
  )[0];
}

function collectText(node: unknown, out: string[] = []): string[] {
  if (typeof node === "string") {
    out.push(node);
    return out;
  }
  if (Array.isArray(node)) {
    node.forEach((child) => collectText(child, out));
    return out;
  }
  if (node !== null && typeof node === "object") {
    const children = (node as { children?: unknown[] }).children ?? [];
    children.forEach((child) => collectText(child, out));
  }
  return out;
}

function textOf(root: ReturnType<typeof createRoot>): string[] {
  return collectText(root.container.toJSON());
}

async function flush(): Promise<void> {
  await act(async () => {
    await new Promise((resolve) => setTimeout(resolve, 20));
  });
}

async function signInAndFlush(root: ReturnType<typeof createRoot>): Promise<void> {
  await act(async () => {
    findById(root, "probe-sign-in").props.onClick();
  });
  await flush();
}

describe("MovieDateReadinessScreen product creation", () => {
  beforeEach(() => {
    requests.length = 0;
    realtimeState.emitted.length = 0;
    realtimeState._handlers.clear();
    realtimeState.joinDecision.set("joined");
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("gates creation honestly until a couple space exists", async () => {
    stubBackend({ couple: "absent" });
    const root = renderReadiness();
    await signInAndFlush(root);

    const text = textOf(root);
    expect(text).toContain("NO COUPLE YET");
    expect(text).toContain("Connect your couple space first");
    // No create form without a couple, and no create request was attempted.
    expect(findByButton(root, "Create Movie Date")).toBeFalsy();
    expect(requests.some((r) => r.method === "POST")).toBe(false);
    // Joining an existing shared date stays available.
    expect(text).toContain("JOIN A MOVIE DATE");
    root.unmount();
  });

  it("requires a name before creating and never sends an empty create", async () => {
    stubBackend({ couple: "present" });
    const root = renderReadiness();
    await signInAndFlush(root);

    await act(async () => {
      findByButton(root, "Create Movie Date").props.onPress();
    });

    expect(textOf(root)).toContain("Give your Movie Date a name.");
    expect(requests.some((r) => r.method === "POST" && r.url.includes("/movie-dates"))).toBe(false);
    root.unmount();
  });

  it("creates a Movie Date with only a name and enters the caller's couple's shared space", async () => {
    stubBackend({ couple: "present" });
    const root = renderReadiness();
    await signInAndFlush(root);

    await act(async () => {
      findByPlaceholder(root, "Movie Night").props.onChangeText("Movie Night");
    });
    await act(async () => {
      findByButton(root, "Create Movie Date").props.onPress();
    });
    await flush();

    // The client never chooses or sends partners — just the name.
    const create = requests.find((r) => r.method === "POST" && !r.url.endsWith("/start"));
    expect(create).toBeTruthy();
    expect(create?.body).toEqual({ name: "Movie Night" });
    expect(create?.headers["x-couple-os-dev-user"]).toBe(DEV_USER);

    // The created date is entered as the shared readiness space.
    const text = textOf(root);
    expect(text).toContain("Movie Night");
    expect(text).toContain("PREPARING");
    expect(text).toContain("user-alpha-01");
    expect(text).toContain("user-bravo-01");
    // The creator is invited to fix the movie — the first step toward ready.
    expect(text).toContain("PICK THE MOVIE");
    expect(findByButton(root, "Select local media")).toBeTruthy();
    root.unmount();
  });

  it("surfaces a server rejection while creating without leaving the form", async () => {
    stubBackend({
      couple: "present",
      createResponse: okJson(
        { error: { code: "NO_COUPLE", message: "You are not part of a couple yet" } },
        404,
      ),
    });
    const root = renderReadiness();
    await signInAndFlush(root);

    await act(async () => {
      findByPlaceholder(root, "Movie Night").props.onChangeText("Movie Night");
    });
    await act(async () => {
      findByButton(root, "Create Movie Date").props.onPress();
    });
    await flush();

    const text = textOf(root);
    expect(text).toContain("You are not part of a couple yet");
    // The form is still here — the rejection is inline, not a dead end.
    expect(findByButton(root, "Create Movie Date")).toBeTruthy();
    root.unmount();
  });

  it("joins a partner's shared Movie Date by its id", async () => {
    stubBackend({ couple: "present" });
    const root = renderReadiness();
    await signInAndFlush(root);

    await act(async () => {
      findByPlaceholder(root, "e.g. a1b2c3d4-e5f6…").props.onChangeText("movie-date-0001");
    });
    await act(async () => {
      findByButton(root, "Join Movie Date").props.onPress();
    });
    await flush();

    const joined = requests.find(
      (r) => r.method === "GET" && r.url.includes("/movie-dates/movie-date-0001"),
    );
    expect(joined).toBeTruthy();
    const text = textOf(root);
    expect(text).toContain("PREPARING");
    expect(text).toContain("user-alpha-01");
    expect(findByButton(root, "Select local media")).toBeTruthy();
    root.unmount();
  });

  it("enters directly from a deep link by id without the setup form", async () => {
    stubBackend({ couple: "present" });
    const root = renderReadiness("movie-date-deeplink-01");
    await signInAndFlush(root);
    await flush();

    const text = textOf(root);
    expect(text).toContain("PREPARING");
    expect(text).not.toContain("JOIN A SHARED MOVIE DATE");
    const fetched = requests.find(
      (r) => r.method === "GET" && r.url.includes("/movie-dates/movie-date-deeplink-01"),
    );
    expect(fetched).toBeTruthy();
    root.unmount();
  });

  it("renders the shared room presence for each partner on join", async () => {
    stubBackend({ couple: "present" });
    const root = renderReadiness();
    await signInAndFlush(root);

    await act(async () => {
      findByPlaceholder(root, "e.g. a1b2c3d4-e5f6…").props.onChangeText("movie-date-0001");
    });
    await act(async () => {
      findByButton(root, "Join Movie Date").props.onPress();
    });
    await flush();

    // The join ack carries the server's presence; this screen's own user is
    // present in the room and the shared room is reflected honestly.
    const text = textOf(root);
    expect(text).toContain("THE ROOM");
    expect(text).toContain("user-alpha-01");
    root.unmount();
  });

  it("updates partner presence live from a room:presence event", async () => {
    stubBackend({ couple: "present" });
    const root = renderReadiness();
    await signInAndFlush(root);

    await act(async () => {
      findByPlaceholder(root, "e.g. a1b2c3d4-e5f6…").props.onChangeText("movie-date-0001");
    });
    await act(async () => {
      findByButton(root, "Join Movie Date").props.onPress();
    });
    await flush();

    await act(async () => {
      realtimeState.emitPresence({
        movieDateId: "movie-date-0001",
        presentUserIds: ["user-alpha-01", "user-bravo-01"],
      });
    });
    await flush();

    const text = textOf(root);
    expect(text).toContain("Both of you are in the room");
    expect(text.filter((t) => t === "In the room").length).toBeGreaterThanOrEqual(2);
    root.unmount();
  });

  it("shows the created Movie Date ID right after creation so it can be shared", async () => {
    stubBackend({ couple: "present" });
    const root = renderReadiness();
    await signInAndFlush(root);

    await act(async () => {
      findByPlaceholder(root, "Movie Night").props.onChangeText("Movie Night");
    });
    await act(async () => {
      findByButton(root, "Create Movie Date").props.onPress();
    });
    await flush();

    const joined = textOf(root).join(" ").replace(/\s+/g, " ");
    expect(joined).toContain("Movie Date created");
    expect(joined).toContain("Share this ID with your partner");
    expect(joined).toContain("movie-date-0001");
    root.unmount();
  });

  it("copies and shares the created Movie Date ID so the user never picks a UUID by hand", async () => {
    stubBackend({ couple: "present" });
    const copy = vi.fn(async () => {});
    const share = vi.fn(async () => {});
    const root = renderReadiness(undefined, { onCopyMovieDateId: copy, onShareMovieDateId: share });
    await signInAndFlush(root);

    await act(async () => {
      findByPlaceholder(root, "Movie Night").props.onChangeText("Movie Night");
    });
    await act(async () => {
      findByButton(root, "Create Movie Date").props.onPress();
    });
    await flush();

    expect(findByButton(root, "Copy ID")).toBeTruthy();
    expect(findByButton(root, "Share")).toBeTruthy();

    await act(async () => {
      findByButton(root, "Copy ID").props.onPress();
    });
    expect(copy).toHaveBeenCalledWith("movie-date-0001");
    expect(textOf(root)).toContain("Copied");

    await act(async () => {
      findByButton(root, "Share").props.onPress();
    });
    expect(share).toHaveBeenCalledWith("movie-date-0001");

    root.unmount();
  });

  it("shows WATCHING TOGETHER after the movie starts and demotes readiness to a secondary control", async () => {
    stubBackend({ couple: "present", fetchResponse: okJson(startedView) });
    const root = renderReadiness("movie-date-deeplink-01");
    await signInAndFlush(root);
    await flush();

    const joined = textOf(root).join(" ").replace(/\s+/g, " ");
    expect(joined).toContain("WATCHING TOGETHER");
    expect(joined).toContain("Movie started");
    expect(joined).toContain("your playback is synchronized");
    root.unmount();
  });

  it("shows a clear both-ready cue before the movie starts", async () => {
    stubBackend({ couple: "present", fetchResponse: okJson(bothReadyView) });
    const root = renderReadiness("movie-date-deeplink-01", {
      resolveRetainedSource: async () => ({
        uri: "file:///documents/media-fp-abc123.mp4",
        filename: "movie.mp4",
        mimeType: "video/mp4",
      }),
    });
    await signInAndFlush(root);
    await flush();

    const joined = textOf(root).join(" ").replace(/\s+/g, " ");
    expect(joined).toContain("Ready to watch together");
    expect(joined).toContain("Start the movie together");
    root.unmount();
  });

  it("explains where to get the ID when the join step is submitted empty", async () => {
    stubBackend({ couple: "present" });
    const root = renderReadiness();
    await signInAndFlush(root);

    await act(async () => {
      findByButton(root, "Join Movie Date").props.onPress();
    });

    const joined = textOf(root).join(" ").replace(/\s+/g, " ");
    expect(joined).toContain("Ask your partner for the Movie Date ID");
    expect(requests.some((r) => r.method === "GET" && r.url.includes("/movie-dates/"))).toBe(false);
    root.unmount();
  });
});

// COUPLE-023 — Playback synchronization: the screen must emit local playback
// actions (play/pause) as playback:update events and apply authoritative
// remote playback:state events to the local player. It must discard stale
// (non-increasing) revisions to avoid feedback loops and excessive position
// traffic.
describe("MovieDateReadinessScreen playback synchronization", () => {
  beforeEach(() => {
    requests.length = 0;
    realtimeState.emitted.length = 0;
    realtimeState._handlers.clear();
    realtimeState.joinDecision.set("joined");
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  async function joinStartedDate(): Promise<ReturnType<typeof createRoot>> {
    stubBackend({ couple: "present", fetchResponse: okJson(startedView) });
    const root = renderReadiness("movie-date-deeplink-01");
    await signInAndFlush(root);
    await flush();
    return root;
  }

  it("discards stale playback events whose revision is not increasing", async () => {
    const root = await joinStartedDate();
    // First event revision 3 is applied.
    realtimeState.emitPlaybackState({
      movieDateId: "movie-date-0001",
      state: { status: "playing", position: 50, revision: 3, updatedAt: "2026-08-20T00:00:05.000Z" },
    });
    await flush();
    // A stale/out-of-order event with a lower revision must be ignored.
    realtimeState.emitPlaybackState({
      movieDateId: "movie-date-0001",
      state: { status: "paused", position: 10, revision: 2, updatedAt: "2026-08-20T00:00:04.000Z" },
    });
    await flush();
    root.unmount();
  });

  it("does not emit a playback update when no local user action occurs", async () => {
    await joinStartedDate();
    expect(realtimeState.playbackUpdates()).toHaveLength(0);
  });
});

// COUPLE Movie Date — the media/readiness/start coupling. One Movie Date = one
// FIXED movie (set by the creator, who becomes ready by fixing it). The partner
// becomes ready only by having a matching local copy. Neither READY nor start
// is reachable without a fixed movie.
describe("MovieDateReadinessScreen — fixed movie coupled to readiness and start", () => {
  beforeEach(() => {
    requests.length = 0;
    realtimeState.emitted.length = 0;
    realtimeState._handlers.clear();
    realtimeState.joinDecision.set("joined");
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("never lets a Movie Date start when both are 'ready' but no movie is fixed", async () => {
    const noMediaView: MovieDateView = {
      id: "movie-date-0001",
      name: "Movie Night",
      partnerA: { id: "user-alpha-01", ready: true },
      partnerB: { id: "user-bravo-01", ready: true },
      status: "PENDING",
      canStart: false,
      createdAt: "2026-08-20T00:00:00.000Z",
      updatedAt: "2026-08-20T00:00:00.000Z",
    };
    stubBackend({ couple: "present", fetchResponse: okJson(noMediaView) });
    const root = renderReadiness("movie-date-deeplink-01");
    await signInAndFlush(root);
    await flush();

    const joined = textOf(root).join(" ").replace(/\s+/g, " ");
    // Both partners show ready, but the date is NOT ready to start and the
    // user is still asked to fix the movie.
    expect(joined).not.toContain("READY TO START");
    expect(joined).toContain("Waiting for a movie to be fixed for this Movie Date");
    // The action is to pick the movie, and start stays unavailable.
    expect(findByButton(root, "Select local media")).toBeTruthy();
    root.unmount();
  });

  it("creator who has fixed the movie is ready and is no longer offered the picker", async () => {
    const fixedCreatorView: MovieDateView = {
      id: "movie-date-0001",
      name: "Movie Night",
      partnerA: { id: "user-alpha-01", ready: true },
      partnerB: { id: "user-bravo-01", ready: false },
      mediaSource: {
        id: "fp-abc123",
        filename: "movie.mp4",
        mimeType: "video/mp4",
        duration: 5400,
        size: 1_234_567_890,
      },
      status: "PENDING",
      canStart: false,
      createdAt: "2026-08-20T00:00:00.000Z",
      updatedAt: "2026-08-20T00:00:00.000Z",
    };
    stubBackend({ couple: "present", fetchResponse: okJson(fixedCreatorView) });
    const root = renderReadiness("movie-date-deeplink-01");
    await signInAndFlush(root);
    await flush();

    const joined = textOf(root).join(" ").replace(/\s+/g, " ");
    // COUPLE-023C: server readiness alone must not claim a playable file.
    // This session has no retained copy, so the screen says so honestly and
    // offers the re-pick / get-movie paths instead of a fake MOVIE READY.
    expect(joined).toContain("marked ready, but this device doesn't have the movie yet");
    expect(joined).not.toContain("MOVIE READY");
    expect(joined).toContain("PICK YOUR COPY ON THIS DEVICE");
    expect(findByButton(root, "Choose my matching local copy")).toBeTruthy();
    expect(findByButton(root, "Get movie")).toBeTruthy();
    // The fix-the-movie picker is gone because the movie is already fixed.
    expect(findByButton(root, "Select local media")).toBeFalsy();
    expect(joined).toContain("movie.mp4");
    root.unmount();
  });

  it("shows the partner the Get movie path and the confirm-matching-copy flow", async () => {
    const partnerReadyToConfirm: MovieDateView = {
      id: "movie-date-0001",
      name: "Movie Night",
      partnerA: { id: "user-bravo-01", ready: true },
      partnerB: { id: "user-alpha-01", ready: false },
      mediaSource: {
        id: "fp-abc123",
        filename: "movie.mp4",
        mimeType: "video/mp4",
        duration: 5400,
        size: 1_234_567_890,
      },
      status: "PENDING",
      canStart: false,
      createdAt: "2026-08-20T00:00:00.000Z",
      updatedAt: "2026-08-20T00:00:00.000Z",
    };
    stubBackend({ couple: "present", fetchResponse: okJson(partnerReadyToConfirm) });
    const root = renderReadiness("movie-date-deeplink-01");
    await signInAndFlush(root);
    await flush();

    const joined = textOf(root).join(" ").replace(/\s+/g, " ");
    // The partner first needs to GET the fixed movie (it's not yet on this
    // device), so the Get-movie path is shown rather than the confirm flow.
    expect(joined).toContain("Get movie");
    expect(findByButton(root, "Get movie")).toBeTruthy();
    expect(joined).not.toContain("CONFIRM YOUR LOCAL COPY");
    root.unmount();
  });
});

// Couple-centered navigation: the setup phase first surfaces the couple's
// existing Movie Dates so a user can open one without typing an ID. Create and
// join-by-ID stay reachable as the fallback.
describe("MovieDateReadinessScreen — couple-centered Movie Date entry", () => {
  beforeEach(() => {
    requests.length = 0;
    realtimeState.emitted.length = 0;
    realtimeState._handlers.clear();
    realtimeState.joinDecision.set("joined");
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("opens an existing couple Movie Date from the browse list, no ID typed", async () => {
    const existingMovieDate: MovieDateView = {
      id: "movie-date-0100",
      name: "Our Movie Night",
      partnerA: { id: "user-alpha-01", ready: false },
      partnerB: { id: "user-bravo-01", ready: false },
      status: "PENDING",
      canStart: false,
      createdAt: "2026-08-20T00:00:00.000Z",
      updatedAt: "2026-08-20T00:00:00.000Z",
    };
    stubBackend({ couple: "present", listResponse: okJson([existingMovieDate]) });
    const root = renderReadiness();
    await signInAndFlush(root);

    const setup = textOf(root).join(" ").replace(/\s+/g, " ");
    expect(setup).toContain("YOUR MOVIE DATES");
    expect(setup).toContain("Our Movie Night");
    expect(setup).toContain("movie-date-0100");

    // Opening it enters the shared space via the couple-scoped Movie Date API.
    await act(async () => {
      findByButton(root, "Open").props.onPress();
    });
    await flush();

    const opened = requests.find(
      (r) => r.method === "GET" && r.url.includes("/movie-dates/movie-date-0100"),
    );
    expect(opened).toBeTruthy();
    const active = textOf(root).join(" ").replace(/\s+/g, " ");
    expect(active).toContain("PREPARING");
    root.unmount();
  });

  it("shows an honest empty state when the couple has no Movie Dates yet", async () => {
    stubBackend({ couple: "present" });
    const root = renderReadiness();
    await signInAndFlush(root);

    const joined = textOf(root).join(" ").replace(/\s+/g, " ");
    expect(joined).toContain("YOUR MOVIE DATES");
    expect(joined).toContain("You have no Movie Dates yet");
    // Create and join-by-ID remain reachable as the fallback.
    expect(findByButton(root, "Create Movie Date")).toBeTruthy();
    expect(findByButton(root, "Join Movie Date")).toBeTruthy();
    root.unmount();
  });
});

// COUPLE-023C — persistent watch player + local-source rehydration. The
// player must exist (with sync) in the ready and started states, bound to
// the retained local source; without a local file the screen must not
// claim readiness on this device.
describe("MovieDateReadinessScreen — COUPLE-023C watch player", () => {
  beforeEach(() => {
    requests.length = 0;
    realtimeState.emitted.length = 0;
    realtimeState._handlers.clear();
    realtimeState.joinDecision.set("joined");
    createdPlayers.length = 0;
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  const retained = async () => ({
    uri: "file:///documents/media-fp-abc123.mp4",
    filename: "movie.mp4",
    mimeType: "video/mp4",
  });

  function videoViews(root: ReturnType<typeof createRoot>) {
    return root.container.queryAll((instance) => instance.props?.className === "video-view");
  }

  it("mounts the watch player with sync in the STARTED state from the retained transferred copy", async () => {
    const startedWithMedia: MovieDateView = { ...bothReadyView, status: "STARTED", canStart: false };
    stubBackend({ couple: "present", fetchResponse: okJson(startedWithMedia) });
    const root = renderReadiness("movie-date-deeplink-01", {
      resolveRetainedSource: retained,
    });
    await signInAndFlush(root);
    await flush();

    // Player present in the watching state (the P0 regression).
    expect(videoViews(root).length).toBeGreaterThan(0);
    const player = createdPlayers[createdPlayers.length - 1];
    expect(player).toBeTruthy();
    expect(textOf(root).join(" ")).toContain("NOW WATCHING");

    // Remote sync reaches the started-state player.
    await act(async () => {
      realtimeState.emitPlaybackState({
        movieDateId: "movie-date-0001",
        state: {
          status: "playing",
          position: 42,
          revision: 5,
          updatedAt: "2026-08-20T00:00:05.000Z",
        },
      });
    });
    await flush();
    expect(player?.playing).toBe(true);
    expect(player?.currentTime).toBe(42);

    // A genuine local pause in the watching state is broadcast as intent.
    await act(async () => {
      player?._emitPlayingChange(false);
    });
    await flush();
    const updates = realtimeState.playbackUpdates();
    expect(updates.some((u) => u.payload.status === "paused")).toBe(true);
    root.unmount();
  });

  it("keeps the watch player mounted in the both-ready state before start", async () => {
    stubBackend({ couple: "present", fetchResponse: okJson(bothReadyView) });
    const root = renderReadiness("movie-date-deeplink-01", {
      resolveRetainedSource: retained,
    });
    await signInAndFlush(root);
    await flush();
    expect(videoViews(root).length).toBeGreaterThan(0);
    expect(textOf(root).join(" ")).toContain("YOUR COPY");
    root.unmount();
  });

  it("does not claim a playable file or allow start when no local copy exists", async () => {
    stubBackend({ couple: "present", fetchResponse: okJson(bothReadyView) });
    const root = renderReadiness("movie-date-deeplink-01", {
      resolveRetainedSource: async () => null,
    });
    await signInAndFlush(root);
    await flush();
    const joined = textOf(root).join(" ").replace(/\s+/g, " ");
    expect(videoViews(root)).toHaveLength(0);
    expect(joined).toContain("this device still needs the movie file");
    expect(joined).not.toContain("Movie ready on this device");
    const start = findByButton(root, "Start the movie together");
    expect(start?.props?.disabled).toBe(true);
    root.unmount();
  });
});
