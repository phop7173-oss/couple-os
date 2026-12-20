import { describe, expect, it } from "vitest";
import { toLocalMediaSource } from "./localMedia";

describe("toLocalMediaSource — supported local media validation", () => {
  it("accepts a supported video and builds the smallest source", () => {
    const result = toLocalMediaSource({
      uri: "file:///local/movie.mp4",
      type: "video",
      mimeType: "video/mp4",
      fileName: "movie.mp4",
      duration: 90000,
    });
    expect(result).toEqual({
      ok: true,
      source: {
        uri: "file:///local/movie.mp4",
        mimeType: "video/mp4",
        filename: "movie.mp4",
        duration: 90000,
      },
    });
  });

  it("accepts a video with only a uri and no optional metadata", () => {
    expect(toLocalMediaSource({ uri: "content://media/video.mp4" })).toEqual({
      ok: true,
      source: { uri: "content://media/video.mp4" },
    });
  });

  it("accepts a video whose mime type is unknown (picker is already video-only)", () => {
    expect(
      toLocalMediaSource({
        uri: "file:///local/odd.mov",
        type: "video",
        mimeType: "application/octet-stream",
        fileName: "odd.mov",
      }).ok,
    ).toBe(true);
  });

  it("rejects when there is no usable uri", () => {
    const result = toLocalMediaSource({ uri: "", type: "video" });
    expect(result.ok).toBe(false);
  });

  it("rejects an image asset as unsupported", () => {
    const result = toLocalMediaSource({
      uri: "file:///local/photo.jpg",
      type: "image",
      mimeType: "image/jpeg",
    });
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.reason.toLowerCase()).toContain("not a video");
    }
  });

  it("rejects a livePhoto asset as unsupported", () => {
    const result = toLocalMediaSource({
      uri: "file:///local/live.heic",
      type: "livePhoto",
      mimeType: "image/heic",
    });
    expect(result.ok).toBe(false);
  });

  it("rejects a video with an explicitly unsupported video mime type", () => {
    const result = toLocalMediaSource({
      uri: "file:///local/weird.mkv",
      type: "video",
      mimeType: "video/x-fake-unsupported",
    });
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.reason).toContain("not supported");
    }
  });

  it("drops a non-finite duration instead of leaking it into the source", () => {
    const result = toLocalMediaSource({
      uri: "file:///local/movie.mp4",
      type: "video",
      duration: Number.NaN,
    });
    expect(result).toEqual({ ok: true, source: { uri: "file:///local/movie.mp4" } });
  });
});
