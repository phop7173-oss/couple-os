import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("expo-image-picker", () => ({
  requestMediaLibraryPermissionsAsync: vi.fn(),
  launchImageLibraryAsync: vi.fn(),
}));

// COUPLE-022 — Authorized Local Media: the platform picker wrapper requests
// permission, restricts selection to videos, and maps every picker/interaction
// outcome to a stable LocalMediaPick without ever exposing filesystem access.
import * as ImagePicker from "expo-image-picker";
import { pickLocalVideo } from "./localMediaPicker";

const requestMediaLibraryPermissionsAsync = vi.mocked(
  ImagePicker.requestMediaLibraryPermissionsAsync,
);
const launchImageLibraryAsync = vi.mocked(ImagePicker.launchImageLibraryAsync);

describe("pickLocalVideo — platform picker wrapper", () => {
  beforeEach(() => {
    requestMediaLibraryPermissionsAsync.mockReset();
    launchImageLibraryAsync.mockReset();
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("denies cleanly when media-library permission is not granted", async () => {
    requestMediaLibraryPermissionsAsync.mockResolvedValue({ granted: false, status: "denied" } as never);
    const result = await pickLocalVideo();
    expect(result.status).toBe("permissionDenied");
    expect(launchImageLibraryAsync).not.toHaveBeenCalled();
  });

  it("maps a successful video pick to a success source", async () => {
    requestMediaLibraryPermissionsAsync.mockResolvedValue({ granted: true, status: "granted" } as never);
    launchImageLibraryAsync.mockResolvedValue({
      canceled: false,
      assets: [
        { uri: "file:///a.mp4", type: "video", mimeType: "video/mp4", fileName: "a.mp4", duration: 1000 },
      ],
    } as never);
    const result = await pickLocalVideo();
    expect(result).toEqual({
      status: "success",
      source: { uri: "file:///a.mp4", mimeType: "video/mp4", filename: "a.mp4", duration: 1000 },
    });
  });

  it("maps cancellation to a cancelled result", async () => {
    requestMediaLibraryPermissionsAsync.mockResolvedValue({ granted: true, status: "granted" } as never);
    launchImageLibraryAsync.mockResolvedValue({ canceled: true, assets: null } as never);
    expect((await pickLocalVideo()).status).toBe("cancelled");
  });

  it("maps an unsupported asset (image) to an unsupported result", async () => {
    requestMediaLibraryPermissionsAsync.mockResolvedValue({ granted: true, status: "granted" } as never);
    launchImageLibraryAsync.mockResolvedValue({
      canceled: false,
      assets: [{ uri: "file:///p.jpg", type: "image", mimeType: "image/jpeg" }],
    } as never);
    expect((await pickLocalVideo()).status).toBe("unsupported");
  });

  it("restricts the picker to videos only", async () => {
    requestMediaLibraryPermissionsAsync.mockResolvedValue({ granted: true, status: "granted" } as never);
    launchImageLibraryAsync.mockResolvedValue({ canceled: true, assets: null } as never);
    await pickLocalVideo();
    expect(launchImageLibraryAsync).toHaveBeenCalledWith(
      expect.objectContaining({ mediaTypes: ["videos"], allowsEditing: false }),
    );
  });

  it("maps a picker launch failure to an unavailable result", async () => {
    requestMediaLibraryPermissionsAsync.mockResolvedValue({ granted: true, status: "granted" } as never);
    launchImageLibraryAsync.mockRejectedValue(new Error("picker failed"));
    expect((await pickLocalVideo()).status).toBe("unavailable");
  });
});
