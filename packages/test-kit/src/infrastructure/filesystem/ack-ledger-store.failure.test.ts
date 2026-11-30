import { appendFile, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import {
  acknowledgeTransaction,
  calculateTransactionChecksum,
  checkAckLedger,
  createAckLedger,
} from '../../core/ledger/ack-ledger.js';
import { invalid } from '../../testing/invalid.js';
import {
  acknowledgeTransactionDurably,
  appendAckLedgerEntry,
  restoreAckLedger,
} from './ack-ledger-store.js';

const FIXED = () => new Date('2026-11-15T10:00:00.000Z');

function line(
  transactionId: string,
  recordIds: string[],
  overrides: Record<string, unknown> = {},
): string {
  return `${JSON.stringify({ transactionId, acknowledgedAt: FIXED().toISOString(), recordIds, checksum: calculateTransactionChecksum(recordIds), ...overrides })}\n`;
}

describe('ACK ledger failure handling', () => {
  let directory: string;
  let path: string;

  beforeEach(async () => {
    directory = await mkdtemp(join(tmpdir(), 'slic-ack-failure-'));
    path = join(directory, 'ledger.jsonl');
  });

  afterEach(async () => {
    await rm(directory, { recursive: true, force: true });
  });

  describe('crash boundary: torn final write', () => {
    it('recovers from a write that stopped after ANY number of bytes of the final entry', async () => {
      const first = line('tx-1', ['a']);
      const second = line('tx-2', ['b', 'c']);

      // A crash can leave any prefix of the entry being written. Exercise every one, including the full
      // entry without its terminating newline (written but never acknowledged).
      for (let written = 0; written < second.length; written += 1) {
        await writeFile(path, first + second.slice(0, written), 'utf8');

        const restored = await restoreAckLedger(path);

        expect(
          restored.ledger.transactions.map((t) => t.transactionId),
          `prefix ${written}`,
        ).toEqual(['tx-1']);
        expect(restored.truncatedTail).toBe(written > 0);
        expect(restored.discardedTailBytes).toBe(written);
      }

      // The complete entry (with newline) is acknowledged.
      await writeFile(path, first + second, 'utf8');
      expect(
        (await restoreAckLedger(path)).ledger.transactions.map((t) => t.transactionId),
      ).toEqual(['tx-1', 'tx-2']);
    });

    it('repairs the torn tail on the next append for every prefix length, never producing a corrupt file', async () => {
      const first = line('tx-1', ['a']);
      const second = line('tx-2', ['b']);

      for (let written = 1; written < second.length; written += 5) {
        await writeFile(path, first + second.slice(0, written), 'utf8');
        await acknowledgeTransactionDurably(
          path,
          { transactionId: 'tx-3', recordIds: ['z'] },
          { now: FIXED },
        );

        const restored = await restoreAckLedger(path);

        expect(restored.truncatedTail).toBe(false);
        expect(
          restored.ledger.transactions.map((t) => t.transactionId),
          `prefix ${written}`,
        ).toEqual(['tx-1', 'tx-3']);
        expect((await readFile(path, 'utf8')).endsWith('\n')).toBe(true);
      }
    });

    it('handles a torn tail that contains multi-byte characters', async () => {
      const first = line('tx-1', ['ä']);
      const torn = Buffer.from(line('tx-2', ['日本語']));

      await writeFile(
        path,
        Buffer.concat([Buffer.from(first), torn.subarray(0, torn.length - 12)]),
      );
      await acknowledgeTransactionDurably(
        path,
        { transactionId: 'tx-3', recordIds: ['ü'] },
        { now: FIXED },
      );

      expect(
        (await restoreAckLedger(path)).ledger.transactions.map((t) => t.transactionId),
      ).toEqual(['tx-1', 'tx-3']);
    });

    it('treats a file consisting only of a torn entry as empty', async () => {
      await writeFile(path, '{"transactionId":"tx-1","ackn');

      const restored = await restoreAckLedger(path);

      expect(restored.ledger.transactions).toEqual([]);
      expect(restored.truncatedTail).toBe(true);
    });
  });

  describe('corruption is detected, not skipped', () => {
    it.each([
      [
        'invalid JSON in the middle',
        `${line('tx-1', ['a'])}{broken\n${line('tx-3', ['c'])}`,
        /Invalid JSON.*line 2/,
      ],
      [
        'an empty line in the middle',
        `${line('tx-1', ['a'])}\n${line('tx-3', ['c'])}`,
        /Empty ACK ledger entry at line 2/,
      ],
      [
        'a JSON value that is not an entry',
        `${line('tx-1', ['a'])}[]\n`,
        /Invalid ACK ledger entry at line 2/,
      ],
      ['a missing transaction id', line('', ['a']), /Invalid ACK ledger entry at line 1/],
      ['empty record ids', line('tx-1', []), /Invalid ACK ledger entry at line 1/],
      ['non-string record ids', line('tx-1', invalid([1])), /Invalid ACK ledger entry at line 1/],
      [
        'duplicate record ids in one entry',
        line('tx-1', ['a', 'a']),
        /Invalid ACK ledger entry at line 1/,
      ],
      [
        'an unparsable timestamp',
        line('tx-1', ['a'], { acknowledgedAt: 'never' }),
        /Invalid ACK ledger entry at line 1/,
      ],
      [
        'a malformed checksum',
        line('tx-1', ['a'], { checksum: 'xyz' }),
        /Invalid ACK ledger entry at line 1/,
      ],
      [
        'a checksum that does not match the record ids',
        line('tx-1', ['a'], { checksum: 'f'.repeat(64) }),
        /Checksum mismatch.*line 1/,
      ],
      [
        'record ids altered after writing',
        line('tx-1', ['a']).replace('"a"', '"b"'),
        /Checksum mismatch.*line 1/,
      ],
      [
        'a duplicate transaction id',
        line('tx-1', ['a']) + line('tx-1', ['b']),
        /Duplicate transaction.*tx-1/,
      ],
    ])('fails restore on %s', async (_name, content, pattern) => {
      await writeFile(path, content);
      await expect(restoreAckLedger(path)).rejects.toThrow(pattern);
    });

    it('detects a flipped byte inside a record id', async () => {
      const original = Buffer.from(line('tx-1', ['record-abc']));
      const at = original.indexOf('abc');

      original[at] = (original[at] ?? 0) ^ 0x01;
      await writeFile(path, original);
      await expect(restoreAckLedger(path)).rejects.toThrow(/Checksum mismatch/);
    });

    it('does not repair or append to a corrupt ledger', async () => {
      const corrupt = `${line('tx-1', ['a'])}{broken\n`;

      await writeFile(path, corrupt);
      await expect(
        acknowledgeTransactionDurably(path, { transactionId: 'tx-2', recordIds: ['b'] }),
      ).rejects.toThrow(/Invalid JSON/);
      expect(await readFile(path, 'utf8')).toBe(corrupt);
    });

    it('accepts CRLF line endings written by other tools', async () => {
      await writeFile(path, line('tx-1', ['a']).replace('/\n', '\r\n'));
      expect((await restoreAckLedger(path)).ledger.transactions).toHaveLength(1);
    });

    // Documented limitation (see the store's contract): these are NOT detected.
    it('documents what is not detectable: tampered transaction id and deleted whole lines', async () => {
      await writeFile(path, line('tx-1', ['a']) + line('tx-2', ['b']) + line('tx-3', ['c']));

      const full = await restoreAckLedger(path);

      await writeFile(path, line('tx-1', ['a']) + line('tx-3', ['c']));
      expect((await restoreAckLedger(path)).ledger.transactions).toHaveLength(
        full.ledger.transactions.length - 1,
      );

      await writeFile(path, line('renamed', ['a']));
      expect((await restoreAckLedger(path)).ledger.transactions[0]?.transactionId).toBe('renamed');
    });
  });

  describe('duplicates and stale state', () => {
    it('rejects re-acknowledging a transaction, and leaves the file unchanged', async () => {
      await acknowledgeTransactionDurably(
        path,
        { transactionId: 'tx-1', recordIds: ['a'] },
        { now: FIXED },
      );

      const before = await readFile(path, 'utf8');

      await expect(
        acknowledgeTransactionDurably(path, { transactionId: 'tx-1', recordIds: ['b'] }),
      ).rejects.toThrow(/already acknowledged/);
      expect(await readFile(path, 'utf8')).toBe(before);
    });

    it('rejects an append from a stale in-memory ledger', async () => {
      const stale = await appendAckLedgerEntry(
        path,
        createAckLedger(),
        { transactionId: 'tx-1', recordIds: ['a'] },
        { now: FIXED },
      );

      await acknowledgeTransactionDurably(
        path,
        { transactionId: 'tx-2', recordIds: ['b'] },
        { now: FIXED },
      );
      await expect(
        appendAckLedgerEntry(path, stale, { transactionId: 'tx-3', recordIds: ['c'] }),
      ).rejects.toThrow(/does not match persisted state/);
      expect(
        (await restoreAckLedger(path)).ledger.transactions.map((t) => t.transactionId),
      ).toEqual(['tx-1', 'tx-2']);
    });

    it('rejects an in-memory ledger that claims transactions the file does not have', async () => {
      const ahead = acknowledgeTransaction(createAckLedger(), {
        transactionId: 'ghost',
        recordIds: ['g'],
      });

      await expect(
        appendAckLedgerEntry(path, ahead, { transactionId: 'tx-1', recordIds: ['a'] }),
      ).rejects.toThrow(/does not match persisted state/);
    });

    it.each([
      ['an empty transaction id', { transactionId: '', recordIds: ['a'] }, /non-empty/],
      ['no records', { transactionId: 't', recordIds: [] }, /at least one record/],
      ['duplicate record ids', { transactionId: 't', recordIds: ['a', 'a'] }, /duplicate record/],
      ['an empty record id', { transactionId: 't', recordIds: [''] }, /non-empty/],
    ])(
      'refuses %s in memory, so nothing unrestorable is ever acknowledged',
      async (_name, transaction, pattern) => {
        await expect(acknowledgeTransactionDurably(path, transaction)).rejects.toThrow(pattern);
        await expect(readFile(path, 'utf8')).rejects.toThrow(/ENOENT/);
      },
    );
  });

  describe('consistency between memory and the persisted ledger', () => {
    it('returns a ledger identical to what a fresh restore reads back', async () => {
      let ledger = createAckLedger();

      for (let i = 0; i < 25; i += 1) {
        ledger = await appendAckLedgerEntry(
          path,
          ledger,
          { transactionId: `tx-${i}`, recordIds: [`r${i}a`, `r${i}b`] },
          { now: FIXED },
        );
      }

      expect((await restoreAckLedger(path)).ledger).toEqual(ledger);
    });

    it('writes exactly one terminated JSON line per acknowledgement', async () => {
      await acknowledgeTransactionDurably(
        path,
        { transactionId: 'tx-1', recordIds: ['a'] },
        { now: FIXED },
      );
      await acknowledgeTransactionDurably(
        path,
        { transactionId: 'tx-2', recordIds: ['b'] },
        { now: FIXED },
      );

      const content = await readFile(path, 'utf8');
      const lines = content.split('\n');

      expect(content.endsWith('\n')).toBe(true);
      expect(lines.pop()).toBe('');
      expect(lines.map((entry) => JSON.parse(entry))).toEqual([
        JSON.parse(line('tx-1', ['a'])),
        JSON.parse(line('tx-2', ['b'])),
      ]);
    });

    it('keeps acknowledged data after further appends to a file that was manually extended', async () => {
      await acknowledgeTransactionDurably(
        path,
        { transactionId: 'tx-1', recordIds: ['a'] },
        { now: FIXED },
      );
      await appendFile(path, line('tx-2', ['b']));
      await acknowledgeTransactionDurably(
        path,
        { transactionId: 'tx-3', recordIds: ['c'] },
        { now: FIXED },
      );
      expect(
        (await restoreAckLedger(path)).ledger.transactions.map((t) => t.transactionId),
      ).toEqual(['tx-1', 'tx-2', 'tx-3']);
    });
  });

  describe('recovery verification after a restart', () => {
    it('passes when the engine kept every acknowledged transaction and may hold extra unacknowledged ones', async () => {
      await acknowledgeTransactionDurably(path, { transactionId: 'tx-1', recordIds: ['a', 'b'] });

      const { ledger } = await restoreAckLedger(path);
      const result = checkAckLedger(ledger, [
        {
          transactionId: 'tx-1',
          recordIds: ['b', 'a'],
          checksum: calculateTransactionChecksum(['a', 'b']),
        },
        {
          transactionId: 'tx-in-flight',
          recordIds: ['z'],
          checksum: calculateTransactionChecksum(['z']),
        },
      ]);

      expect(result.passed).toBe(true);
      expect(result.unacknowledgedTransactions).toEqual(['tx-in-flight']);
    });

    it('fails when an acknowledged transaction was lost, half-applied, corrupted or duplicated', async () => {
      await acknowledgeTransactionDurably(path, { transactionId: 'lost', recordIds: ['a'] });
      await acknowledgeTransactionDurably(path, { transactionId: 'half', recordIds: ['b', 'c'] });
      await acknowledgeTransactionDurably(path, { transactionId: 'bad', recordIds: ['d'] });
      await acknowledgeTransactionDurably(path, { transactionId: 'dup', recordIds: ['e'] });

      const { ledger } = await restoreAckLedger(path);
      const result = checkAckLedger(ledger, [
        { transactionId: 'half', recordIds: ['b'], checksum: calculateTransactionChecksum(['b']) },
        { transactionId: 'bad', recordIds: ['d'], checksum: 'e'.repeat(64) },
        { transactionId: 'dup', recordIds: ['e'], checksum: calculateTransactionChecksum(['e']) },
        { transactionId: 'dup', recordIds: ['e'], checksum: calculateTransactionChecksum(['e']) },
      ]);

      expect(result.passed).toBe(false);
      expect(result.issues.map((i) => `${i.transactionId}:${i.type}`).sort()).toEqual([
        'bad:checksum-mismatch',
        'dup:duplicate',
        'half:incomplete',
        'lost:missing',
      ]);
    });
  });
});
