/**
 * Node-safe stand-in for `expo-constants`, used ONLY by the Vitest suite
 * through a resolver alias in `vitest.probe.config.ts`. The real package
 * transitively imports Flow react-native sources that a node test runner
 * cannot parse. The Metro app bundle never sees this file.
 *
 * `hostUri` mirrors Expo's packager/debugger host ("192.168.1.20:8081").
 * Tests can simulate a physical-device session by setting
 * EXPO_TEST_PACKAGER_HOST_URI before importing config-dependent modules with
 * `vi.resetModules()`.
 */

const testHostUri = process.env.EXPO_TEST_PACKAGER_HOST_URI;

const Constants = {
  expoConfig: testHostUri === undefined ? null : { hostUri: testHostUri },
};

export default Constants;
