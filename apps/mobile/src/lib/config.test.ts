import { describe, expect, it } from "vitest";
import { apiUrl } from "./config";

describe("api config", () => {
  it("provides a non-empty HTTP(S) base URL", () => {
    expect(apiUrl).toMatch(/^https?:\/\//);
  });

  it("uses the local default when EXPO_PUBLIC_API_URL is unset", () => {
    if (process.env.EXPO_PUBLIC_API_URL === undefined) {
      expect(apiUrl).toBe("http://localhost:8080");
    } else {
      expect(apiUrl).toBe(process.env.EXPO_PUBLIC_API_URL);
    }
  });
});