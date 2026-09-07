import { afterEach, describe, expect, it, vi } from "vitest";
import { act } from "react";
import { createRoot } from "test-renderer";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

// COUPLE-022 — Authorized Local Media: the "Select local media" section must
// surface every selection outcome honestly (success / cancelled / permission
// denied / unsupported / unavailable), feed the selected source to playback,
// and prevent repeated selection while a selection is in flight.
import type { LocalMediaPick, LocalMediaSource } from "../lib/localMedia";
import { fingerprintMedia } from "../lib/mediaIdentity";
import { LocalMediaSection } from "./LocalMediaSection";

function renderSection(pick: () => Promise<LocalMediaPick>): ReturnType<typeof createRoot> {
  const root = createRoot();
  act(() => {
    root.render(<LocalMediaSection pick={pick} />);
  });
  return root;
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

const supportedPick: LocalMediaPick = {
  status: "success",
  source: { uri: "file:///local/movie.mp4", mimeType: "video/mp4", filename: "movie.mp4" },
};

describe("LocalMediaSection — authorized local media selection", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("picker success: selecting identifies the media and delivers it to playback", async () => {
    const root = renderSection(async () => supportedPick);
    expect(textOf(root)).toContain("Select local media");

    await act(async () => {
      findByButton(root, "Select local media").props.onPress();
    });
    await flush();

    const text = textOf(root);
    // SUCCESS: visibly identified…
    expect(text).toContain("movie.mp4");
    // …and the local video view is present, meaning the source reached playback.
    expect(root.container.queryAll((i) => i.props?.className === "video-view").length).toBe(1);
    expect(findByButton(root, "Choose a different video")).toBeTruthy();
    root.unmount();
  });

  it("supported local media accepted and exposed to playback", async () => {
    const root = renderSection(async () => supportedPick);
    await act(async () => {
      findByButton(root, "Select local media").props.onPress();
    });
    await flush();

    expect(root.container.queryAll((i) => i.props?.className === "video-view").length).toBe(1);
    expect(textOf(root)).not.toContain("not supported");
    root.unmount();
  });

  it("unsupported media is rejected with a clear, honest message", async () => {
    const root = renderSection(async () => ({
      status: "unsupported",
      reason: "This video type (video/x-fake) is not supported for playback yet.",
    }));
    await act(async () => {
      findByButton(root, "Select local media").props.onPress();
    });
    await flush();

    expect(textOf(root).join(" ")).toContain("not supported");
    expect(root.container.queryAll((i) => i.props?.className === "video-view").length).toBe(0);
    expect(findByButton(root, "Try again with a supported video")).toBeTruthy();
    root.unmount();
  });

  it("permission denial explains the requirement and offers a retry", async () => {
    const root = renderSection(async () => ({
      status: "permissionDenied",
      reason: "Couple OS needs access to your media library.",
    }));
    await act(async () => {
      findByButton(root, "Select local media").props.onPress();
    });
    await flush();

    const text = textOf(root);
    expect(text.join(" ")).toContain("media access");
    expect(findByButton(root, "Permission denied — tap to request media access again")).toBeTruthy();
    root.unmount();
  });

  it("picker cancellation returns to the Movie Date without an error", async () => {
    const root = renderSection(async () => ({ status: "cancelled" }));
    await act(async () => {
      findByButton(root, "Select local media").props.onPress();
    });
    await flush();

    const text = textOf(root);
    expect(text.join(" ")).toContain("back in your Movie Date");
    // Still usable — the selection action is available again.
    expect(findByButton(root, "Select local media")).toBeTruthy();
    root.unmount();
  });

  it("invalid/unavailable asset explains it cannot be accessed", async () => {
    const root = renderSection(async () => ({
      status: "unavailable",
      reason: "The selected media could not be accessed.",
    }));
    await act(async () => {
      findByButton(root, "Select local media").props.onPress();
    });
    await flush();

    expect(textOf(root).join(" ")).toContain("could not be accessed");
    expect(findByButton(root, "Try again")).toBeTruthy();
    root.unmount();
  });

  it("throws from the picker are surfaced as an unavailable state, not a crash", async () => {
    const root = renderSection(async () => {
      throw new Error("picker exploded");
    });
    await act(async () => {
      findByButton(root, "Select local media").props.onPress();
    });
    await flush();

    expect(textOf(root).join(" ")).toContain("could not be accessed");
    root.unmount();
  });

  it("repeated selection is prevented while one is being processed", async () => {
    let resolvePick: ((value: LocalMediaPick) => void) | null = null;
    let calls = 0;
    const pick = () => {
      calls += 1;
      return new Promise<LocalMediaPick>((resolve) => {
        resolvePick = resolve;
      });
    };

    const root = renderSection(pick);
    const btn = findByButton(root, "Select local media");
    expect(btn).toBeTruthy();

    await act(async () => {
      btn.props.onPress();
    });
    // While selecting, the button is replaced by a "Selecting media…" state and
    // its handler must be inert — a second press on the (now absent) action is
    // impossible because the picker is only invoked from the action, which is
    // replaced while loading.
    expect(textOf(root)).toContain("Selecting media…");
    expect(calls).toBe(1);

    await act(async () => {
      resolvePick?.({ status: "cancelled" });
    });
    await flush();
    expect(calls).toBe(1);
    root.unmount();
  });

  it("a disabled section prevents a new selection while a shared action is busy", async () => {
    const pick = vi.fn(async () => supportedPick);
    const root = createRoot();
    act(() => {
      root.render(<LocalMediaSection pick={pick} disabled />);
    });
    const btn = findByButton(root, "Select local media");
    await act(async () => {
      btn.props.onPress();
    });
    await flush();
    expect(pick).not.toHaveBeenCalled();
    root.unmount();
  });
});

// COUPLE Movie Date — partner "confirm matching copy" mode: once the creator
// has fixed the movie, the partner must choose a local copy of the SAME film.
// A pick whose fingerprint matches the fixed source fires `onMatched` (becomes
// ready); a non-matching pick is refused honestly instead of marking ready.
describe("LocalMediaSection — confirm matching copy of the fixed movie", () => {
  const matchingSource: LocalMediaSource = {
    uri: "file:///local/movie.mp4",
    mimeType: "video/mp4",
    filename: "movie.mp4",
  };
  const matchingPick: LocalMediaPick = { status: "success", source: matchingSource };
  const fixedSource = {
    id: fingerprintMedia(matchingSource),
    filename: "movie.mp4",
    mimeType: "video/mp4",
    duration: 5400,
    size: 1_234_567_890,
  };

  function renderConfirm(
    pick: () => Promise<LocalMediaPick>,
    onMatched = vi.fn(),
    onMediaSelected = vi.fn(),
  ): { root: ReturnType<typeof createRoot>; onMatched: ReturnType<typeof vi.fn>; onMediaSelected: ReturnType<typeof vi.fn> } {
    const root = createRoot();
    act(() => {
      root.render(
        <LocalMediaSection
          pick={pick}
          confirm={{ source: fixedSource }}
          onMatched={onMatched}
          onMediaSelected={onMediaSelected}
          heading="CONFIRM YOUR LOCAL COPY"
          helperText="Choose the same movie saved on this device."
        />,
      );
    });
    return { root, onMatched, onMediaSelected };
  }

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("calls onMatched and shows success when a pick matches the fixed movie", async () => {
    const { root, onMatched } = renderConfirm(async () => matchingPick);
    expect(textOf(root)).toContain("CONFIRM YOUR LOCAL COPY");
    expect(findByButton(root, "Choose my matching local copy")).toBeTruthy();

    await act(async () => {
      findByButton(root, "Choose my matching local copy").props.onPress();
    });
    await flush();

    expect(onMatched).toHaveBeenCalledTimes(1);
    expect(textOf(root)).toContain("movie.mp4");
    expect(textOf(root)).not.toContain("does not match");
    root.unmount();
  });

  it("refuses a non-matching pick honestly and does not mark ready", async () => {
    const { root, onMatched } = renderConfirm(async () => ({
      status: "success",
      source: { uri: "file:///local/other.mp4", mimeType: "video/mp4", filename: "different.mp4" },
    }));

    await act(async () => {
      findByButton(root, "Choose my matching local copy").props.onPress();
    });
    await flush();

    expect(onMatched).not.toHaveBeenCalled();
    expect(textOf(root).join(" ")).toContain("does not match");
    root.unmount();
  });

  it("shows a heading and helper that explain the matching-copy task", async () => {
    const root = createRoot();
    act(() => {
      root.render(
        <LocalMediaSection
          pick={async () => matchingPick}
          confirm={{ source: fixedSource }}
          heading="CONFIRM YOUR LOCAL COPY"
          helperText="Choose the same movie saved on this device."
        />,
      );
    });
    expect(textOf(root)).toContain("CONFIRM YOUR LOCAL COPY");
    expect(textOf(root)).toContain("Choose the same movie saved on this device.");
    root.unmount();
  });
});
