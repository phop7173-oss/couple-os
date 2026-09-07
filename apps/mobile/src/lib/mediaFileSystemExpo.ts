/**
 * COUPLE-023B — expo-file-system adapter for the media cache.
 *
 * Realizes the {@link MediaFileAdapter} boundary over `expo-file-system`'s
 * modern `File` API. Temp transfer files live in the app's cache directory
 * (system-purgable) so a partial download never pollutes persistent storage;
 * on successful verification the file is atomically promoted into the document
 * directory, which is stable across restarts, and surfaced as a
 * {@link LocalMediaSource} for the existing playback/readiness layer.
 *
 * Privacy: everything lives inside the app's private container. The final
 * promotion returns only a safe `file://` URI — never an arbitrary share path,
 * and never the temp key. This module is imported only on device (it is not
 * exercised by the node probe suite; the abstraction it implements is).
 */
import { Directory, Paths, File as ExpoFile } from "expo-file-system";
import type { MediaFileAdapter } from "./mediaCache";
import type { MediaReader } from "./mediaTransfer";
import type { LocalMediaSource } from "./localMedia";

/**
 * Builds a file-backed {@link MediaFileAdapter}.
 *
 * @param rootDir the directory to store intermediate temp media under (the
 *        caller passes `Paths.cache`). Final promoted files go to
 *        `Paths.document`.
 */
export function createExpoMediaFileAdapter(rootDir: Directory = Paths.cache): MediaFileAdapter {
  const cacheDir = rootDir;
  const files = new Map<string, ExpoFile>();

  function fileFor(key: string, dir: Directory): ExpoFile {
    const memo = files.get(key);
    if (memo !== undefined) {
      return memo;
    }
    const file = new ExpoFile(dir, key);
    files.set(key, file);
    return file;
  }

  return {
    exists: async (key) => fileFor(key, cacheDir).exists,
    create: async (key) => {
      const file = fileFor(key, cacheDir);
      if (file.exists) {
        throw new Error(`temp media file already exists: ${key}`);
      }
      file.create();
    },
    append: async (key, bytes) => {
      const file = fileFor(key, cacheDir);
      file.write(bytes, { append: true });
    },
    size: async (key) => fileFor(key, cacheDir).size,
    read: async (key, onChunk) => {
      const file = fileFor(key, cacheDir);
      const reader = file.readableStream().getReader();
      try {
        for (;;) {
          const { done, value } = await reader.read();
          if (done) {
            break;
          }
          await onChunk(value);
        }
      } finally {
        reader.releaseLock();
      }
    },
    move: async (fromKey, toKey) => {
      // Promote out of cache into the stable document directory.
      const target = new ExpoFile(Paths.document, toKey);
      const source = fileFor(fromKey, cacheDir);
      await source.move(target, { overwrite: true });
    },
    delete: async (key) => {
      const file = fileFor(key, cacheDir);
      if (file.exists) {
        file.delete();
      }
    },
  };
}

/**
 * Resolves the promoted document file for a transferred movie into a safe,
 * playback-ready {@link LocalMediaSource}. `finalKey` must equal the key used
 * for promotion.
 */
export async function localSourceForPromotedMedia(input: {
  finalKey: string;
  filename: string;
  mimeType: string;
}): Promise<{ ok: true; source: LocalMediaSource } | { ok: false; reason: string }> {
  const file = new ExpoFile(Paths.document, input.finalKey);
  if (!file.exists) {
    return { ok: false, reason: "The transferred movie is not available on this device." };
  }
  return {
    ok: true,
    source: {
      uri: file.uri,
      mimeType: input.mimeType,
      filename: input.filename,
    },
  };
}

/** Minimal structural shape of a `ReadableStreamDefaultReader` we consume. */
type ReaderLike = {
  read(): Promise<{ done: boolean; value?: Uint8Array }>;
  releaseLock(): void;
};

/**
 * Sequential, bounded-memory reader over an expo {@link MediaReader} file.
 *
 * The pure {@link MediaSender} pulls `read(offset, length)` with strictly
 * increasing offsets; this adapter streams the file forward into slices,
 * never buffering more than one slice in RAM. `size()` reports the true
 * client-side byte length, which the transfer layer uses to resolve
 * `MediaSource.size = 0` and to compute progress/completion.
 */
export class ExpoMediaFileReader implements MediaReader {
  private reader: ReaderLike;
  private buffer: Uint8Array = new Uint8Array(0);
  private bufferOffset = 0;
  private streamPos = 0;
  private streamEnd = false;
  private readonly file: ExpoFile;

  constructor(file: ExpoFile) {
    this.file = file;
    const stream = file.readableStream();
    this.reader = stream.getReader() as unknown as ReaderLike;
  }

  async size(): Promise<number> {
    return this.file.size;
  }

  async read(offset: number, length: number): Promise<Uint8Array> {
    // Advance the stream to the requested offset if we are behind.
    if (this.streamPos < offset) {
      await this.advanceTo(offset);
    }
    // Drain `length` bytes from the buffer + stream.
    const out = new Uint8Array(length);
    let filled = 0;
    while (filled < length && !this.streamEnd) {
      if (this.bufferOffset < this.buffer.length) {
        const take = Math.min(length - filled, this.buffer.length - this.bufferOffset);
        out.set(this.buffer.subarray(this.bufferOffset, this.bufferOffset + take), filled);
        this.bufferOffset += take;
        filled += take;
      } else {
        const next = await this.pull();
        if (!this.streamEnd) {
          this.buffer = next;
          this.bufferOffset = 0;
        }
      }
    }
    return out.slice(0, filled);
  }

  private async advanceTo(target: number): Promise<void> {
    while (this.streamPos < target && !this.streamEnd) {
      const next = await this.pull();
      if (this.streamEnd) {
        return;
      }
      this.streamPos += next.length;
      this.buffer = next;
      this.bufferOffset = 0;
    }
  }

  private async pull(): Promise<Uint8Array> {
    const { done, value } = await this.reader.read();
    if (done) {
      this.streamEnd = true;
      return new Uint8Array(0);
    }
    return new Uint8Array(value ?? new Uint8Array(0));
  }

  dispose(): void {
    this.reader.releaseLock();
  }
}

/**
 * Creates a {@link MediaReader} for a local file, used by the sender to stream
 * its movie to the partner. `uri` is a `file://` path to a locally stored copy.
 */
export function fileMediaReader(input: { uri: string }): { ok: true; reader: ExpoMediaFileReader } | { ok: false; reason: string } {
  const file = new ExpoFile(input.uri);
  if (!file.exists) {
    return { ok: false, reason: "The local movie file could not be opened." };
  }
  return { ok: true, reader: new ExpoMediaFileReader(file) };
}