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
 *
 * COUPLE-023C: a file constructed from a URI containing `/exists-` reports
 * `exists = true` with a small readable stream, so sender-side transfer
 * wiring can be exercised end to end. All other files remain absent, which
 * keeps retained-copy rehydration honestly empty by default in tests.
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

const STUB_FILE_BYTES = new Uint8Array(300_000).fill(7);

export class File {
  readonly uri: string;
  readonly exists: boolean;
  readonly name = "file";
  readonly size: number;
  create = noop;
  write = noop;
  copy = noop;
  move = noop;
  delete = noop;
  text: () => Promise<string> = async () => "";
  bytes: () => Promise<Uint8Array> = async () => new Uint8Array(0);
  base64: () => Promise<string> = async () => "";
  writableStream = (): unknown => ({});

  constructor(...uris: Array<string | unknown>) {
    const stringParts = uris.filter((part): part is string => typeof part === "string");
    this.uri = stringParts.length > 0 ? stringParts.join("/") : "file:///file";
    this.exists = this.uri.includes("/exists-");
    this.size = this.exists ? STUB_FILE_BYTES.length : 0;
  }

  readableStream = (): unknown => {
    let offset = 0;
    return {
      getReader: () => ({
        read: async () => {
          if (offset >= STUB_FILE_BYTES.length) {
            return { done: true, value: undefined };
          }
          const value = STUB_FILE_BYTES.slice(offset, offset + 100_000);
          offset += value.length;
          return { done: false, value };
        },
        releaseLock: noop,
      }),
    };
  };
}

export const Paths = {
  get cache(): Directory {
    return new Directory();
  },
  get document(): Directory {
    return new Directory();
  },
};
