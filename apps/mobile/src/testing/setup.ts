import { afterEach } from "vitest";
import { __clearSecureStoreForTests } from "./expo-secure-store";
import { setAccessToken } from "../lib/session";

// Session persistence is real in the app; tests must not leak a signed-in
// session (or access token) into the next test.
afterEach(() => {
  __clearSecureStoreForTests();
  setAccessToken(null);
});
