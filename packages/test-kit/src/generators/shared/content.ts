import { createHash } from 'node:crypto';
import { SeededRandom } from '../../core/random/seeded-random.js';
import { defined } from '../../core/util/defined.js';

export type Compressibility = 'compressible' | 'incompressible';

export const DEFAULT_CHUNK_BYTES = 1024 * 1024;
/** Repetition period of compressible text. Must stay below deflate's 32 KiB window or gzip cannot exploit it. */
const BLOCK_BYTES = 16 * 1024;
/** Fixed generation unit: content must not depend on the consumer's chunk size. */
const GENERATION_BLOCK_BYTES = 64 * 1024;

const WORDS = (() => {
  const random = new SeededRandom(0xc0de);
  const words: string[] = [];

  for (let i = 0; i < 256; i += 1) {
    words.push(
      Array.from({ length: random.integer(2, 6) }, () =>
        String.fromCharCode(97 + random.integer(0, 25)),
      ).join(''),
    );
  }

  return words;
})();

function compressibleBlock(contentSeed: number): Uint8Array {
  const random = new SeededRandom(contentSeed);
  const text: string[] = [];
  let length = 0;

  while (length < BLOCK_BYTES) {
    const piece = `${random.pick(WORDS)} `;

    text.push(piece);
    length += piece.length;
  }

  return Buffer.from(text.join('').slice(0, BLOCK_BYTES), 'latin1');
}

function* generationBlocks(
  contentSeed: number,
  compressibility: Compressibility,
  sizeBytes: number,
): Generator<Uint8Array> {
  const random = new SeededRandom(contentSeed);
  const block = compressibility === 'compressible' ? compressibleBlock(contentSeed) : null;
  let position = 0;

  while (position < sizeBytes) {
    const chunk = new Uint8Array(Math.min(GENERATION_BLOCK_BYTES, sizeBytes - position));

    if (block) {
      for (let offset = 0; offset < chunk.length; offset += 1) {
        chunk[offset] = defined(block[(position + offset) % BLOCK_BYTES]);
      }
    } else {
      random.fillBytes(chunk);
    }

    yield chunk;
    position += chunk.length;
  }
}

/**
 * Deterministic content as a sequence of chunks. The bytes depend only on
 * (contentSeed, compressibility, sizeBytes), never on `chunkBytes`, so a
 * recorded SHA-256 verifies however the consumer streams. Incompressible
 * content is seeded pseudo-random bytes; compressible content repeats one
 * seeded 16 KiB block of text. At most one chunk plus one internal 64 KiB
 * block is held in memory.
 */
export function* contentChunks(
  contentSeed: number,
  compressibility: Compressibility,
  sizeBytes: number,
  chunkBytes: number = DEFAULT_CHUNK_BYTES,
): Generator<Uint8Array> {
  if (!Number.isSafeInteger(sizeBytes) || sizeBytes < 0) {
    throw new RangeError('sizeBytes must be a non-negative integer');
  }

  if (!Number.isSafeInteger(chunkBytes) || chunkBytes < 1) {
    throw new RangeError('chunkBytes must be a positive integer');
  }

  let pending: Uint8Array[] = [];
  let pendingBytes = 0;

  for (const block of generationBlocks(contentSeed, compressibility, sizeBytes)) {
    pending.push(block);
    pendingBytes += block.length;

    while (pendingBytes >= chunkBytes) {
      const joined = Buffer.concat(pending);

      yield joined.subarray(0, chunkBytes);
      pending = [joined.subarray(chunkBytes)];
      pendingBytes -= chunkBytes;
    }
  }

  if (pendingBytes > 0) {
    yield Buffer.concat(pending);
  }
}

export function contentSha256(
  contentSeed: number,
  compressibility: Compressibility,
  sizeBytes: number,
): string {
  const hash = createHash('sha256');

  for (const chunk of contentChunks(contentSeed, compressibility, sizeBytes)) {
    hash.update(chunk);
  }

  return hash.digest('hex');
}

/** Whole content in one buffer; refuses sizes that would be unreasonable to hold in memory. */
export function renderContent(
  contentSeed: number,
  compressibility: Compressibility,
  sizeBytes: number,
  limitBytes = 256 * 1024 * 1024,
): Uint8Array {
  if (sizeBytes > limitBytes) {
    throw new RangeError(
      `Refusing to materialise ${sizeBytes} bytes; stream it with contentChunks`,
    );
  }

  return Buffer.concat([...contentChunks(contentSeed, compressibility, sizeBytes)]);
}
