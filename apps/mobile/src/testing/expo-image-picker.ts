/**
 * Node-safe stand-in for `expo-image-picker`, used ONLY by the Vitest suite
 * through a resolver alias in `vitest.probe.config.ts`. The real package
 * ships native/Flow sources that a node test runner cannot parse. The Metro
 * app bundle never sees this file.
 *
 * Tests drive the picker through `vi.mock` on the module for fine control, or
 * rely on these benign defaults (permission granted, picker canceled) when
 * they only need the module to import cleanly.
 */

async function grantedPermission(): Promise<{ granted: boolean; status: string }> {
  return { granted: true, status: "granted" };
}

async function canceledResult(): Promise<{ canceled: true; assets: null }> {
  return { canceled: true, assets: null };
}

export const requestMediaLibraryPermissionsAsync = grantedPermission;
export const launchImageLibraryAsync = canceledResult;

export const PermissionStatus = {
  GRANTED: "granted",
  DENIED: "denied",
  UNDETERMINED: "undetermined",
};
