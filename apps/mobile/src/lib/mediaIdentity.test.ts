import { describe, expect, it } from "vitest";
import { fingerprintMedia, mediaMatchesSource, toMediaSource } from "./mediaIdentity";

describe("mediaIdentity (fixed media source / readiness layer)", () => {
  it("never includes the local URI or a filesystem path", () => {
    const source = toMediaSource({
      uri: "/private/var/mobile/DCIM/secret-movie.mp4",
      mimeType: "video/mp4",
      filename: "secret-movie.mp4",
      duration: 5400000,
    });
    const serialized = JSON.stringify(source);
    expect(serialized).not.toContain("private");
    expect(serialized).not.toContain("DCIM");
    expect(serialized).not.toContain("/var/");
    expect(source).not.toHaveProperty("uri");
  });

  it("derives a stable fingerprint from the same metadata regardless of path", () => {
    const a = fingerprintMedia({ uri: "/path/a/movie.mp4", filename: "movie.mp4", mimeType: "video/mp4" });
    const b = fingerprintMedia({ uri: "/different/b/movie.mp4", filename: "movie.mp4", mimeType: "video/mp4" });
    expect(a).toBe(b);
  });

  it("produces different fingerprints for different media", () => {
    const mp4 = fingerprintMedia({ uri: "/a/x.mp4", filename: "x.mp4", mimeType: "video/mp4" });
    const webm = fingerprintMedia({ uri: "/a/x.webm", filename: "x.webm", mimeType: "video/webm" });
    expect(mp4).not.toBe(webm);
  });

  it("reports a matching copy for the same media and a mismatch otherwise", () => {
    const fixed = toMediaSource({ uri: "/a/movie.mp4", filename: "movie.mp4", mimeType: "video/mp4" });
    const partnerCopy = { uri: "/b/movie.mp4", filename: "movie.mp4", mimeType: "video/mp4" };
    const different = { uri: "/b/other.mp4", filename: "other.mp4", mimeType: "video/mp4" };
    expect(mediaMatchesSource(partnerCopy, fixed)).toBe(true);
    expect(mediaMatchesSource(different, fixed)).toBe(false);
  });

  it("produces a valid MediaSource shape", () => {
    const media = toMediaSource({ uri: "file:///a/movie.mp4", filename: "movie.mp4", mimeType: "video/mp4", duration: 60000 });
    expect(media.id).toMatch(/^fp-[0-9a-f]{8}$/);
    expect(media.filename).toBe("movie.mp4");
    expect(media.mimeType).toBe("video/mp4");
    expect(media.duration).toBe(60);
  });
});
