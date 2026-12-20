import { describe, expect, it } from "vitest";
import { ExpoMediaFileReader } from "./mediaFileSystemExpo";

// COUPLE-023C — reader offset regression: expo-file-system may slice the
// readable stream at arbitrary boundaries that do not align with the
// sender's 256 KiB reads. The old reader only advanced its stream position
// in the skip path, so offsets drifted and bytes were corrupted/duplicated.
// Every sequential read must return the exact file bytes regardless of the
// platform chunking.

function fakeFile(data: Uint8Array, chunkSizes: number[]) {
  let index = 0;
  let chunkIndex = 0;
  return {
    size: data.length,
    readableStream: () => ({
      getReader: () => ({
        read: async () => {
          if (index >= data.length) {
            return { done: true, value: undefined };
          }
          const size = chunkSizes[chunkIndex % chunkSizes.length] as number;
          chunkIndex += 1;
          const value = data.slice(index, index + size);
          index += value.length;
          return { done: false, value };
        },
        releaseLock: () => {},
      }),
    }),
  };
}

describe("ExpoMediaFileReader (COUPLE-023C)", () => {
  it("returns exact bytes across misaligned platform chunk sizes", async () => {
    const data = Uint8Array.from({ length: 100 }, (_, i) => i);
    const reader = new ExpoMediaFileReader(fakeFile(data, [3, 5, 1, 17, 2]) as never);
    expect(await reader.size()).toBe(100);
    const parts: Uint8Array[] = [];
    for (let offset = 0; offset < 100; offset += 16) {
      parts.push(await reader.read(offset, Math.min(16, 100 - offset)));
    }
    const joined = Uint8Array.from(parts.flatMap((part) => [...part]));
    expect(joined).toEqual(data);
  });

  it("handles reads larger than platform chunks and a short final read", async () => {
    const data = Uint8Array.from({ length: 50 }, (_, i) => 255 - i);
    const reader = new ExpoMediaFileReader(fakeFile(data, [7]) as never);
    expect(await reader.read(0, 32)).toEqual(data.slice(0, 32));
    expect(await reader.read(32, 32)).toEqual(data.slice(32));
  });

  it("handles a single platform chunk larger than every read", async () => {
    const data = Uint8Array.from({ length: 64 }, (_, i) => i * 2);
    const reader = new ExpoMediaFileReader(fakeFile(data, [1024]) as never);
    expect(await reader.read(0, 10)).toEqual(data.slice(0, 10));
    expect(await reader.read(10, 10)).toEqual(data.slice(10, 20));
    expect(await reader.read(20, 44)).toEqual(data.slice(20));
  });
});
