/**
 * Node-safe stand-in for `expo-file-system`, used ONLY by the Vitest suite
 * through a resolver alias in `vitest.probe.config.ts`. The real package
 * ships native/TypeScript sources a node test runner cannot execute against a
 * device filesystem. The Metro app bundle never sees this file.
 *
 * Tests that need real byte behavior drive the pure {@code MediaFileAdapter}
 * abstraction with an in-memory adapter instead (see mediaCache.test.ts); this
 * stub exists only so modules that import expo-file-system transitively can
 * still be loaded by the node runner.
 */

const noop = () => {};

export class Directory {
  constructor(..._uris: Array<string | unknown>) {}
  readonly uri = "file:///cache";
  exists = false;
  create = noop;
  delete = noop;
  readonly size: number | null = 0;
}

export class File {
  constructor(..._uris: Array<string | unknown>) {}
  readonly uri = "file:///file";
  readonly exists = false;
  readonly name = "file";
  readonly size = 0;
  create = noop;
  write = noop;
  copy = noop;
  move = noop;
  delete = noop;
  text: () => Promise<string> = async () => "";
  bytes: () => Promise<Uint8Array> = async () => new Uint8Array(0);
  base64: () => Promise<string> = async () => "";
  readableStream = (): unknown => ({
    getReader: noop,
  });
  writableStream = (): unknown => ({});
}

export const Paths = {
  get cache(): Directory {
    return new Directory();
  },
  get document(): Directory {
    return new Directory();
  },
};