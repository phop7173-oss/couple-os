/**
 * Node-safe stand-in for `expo-clipboard`, used ONLY by the Vitest suite
 * through a resolver alias in `vitest.probe.config.ts`. The real package
 * ships native/Flow sources that a node test runner cannot parse. The Metro
 * app bundle never sees this file.
 *
 * The stub records the last value written so tests can assert what landed on
 * the clipboard without touching the real device clipboard.
 */

let lastString: string | null = null;

export async function setStringAsync(value: string): Promise<boolean> {
  lastString = value;
  return true;
}

export async function getStringAsync(): Promise<string> {
  return lastString ?? "";
}

export const Clipboard = {
  setStringAsync,
  getStringAsync,
  /** Test helper: clears the recorded clipboard contents. */
  _clear(): void {
    lastString = null;
  },
};
