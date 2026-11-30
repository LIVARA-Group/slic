import { mkdir, open, readFile, stat, truncate } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import {
  type AckLedger,
  type AcknowledgedTransaction,
  acknowledgeTransaction,
  calculateTransactionChecksum,
  createAckLedger,
} from '../../core/ledger/ack-ledger.js';

/**
 * Durable, append-only JSON Lines ACK ledger.
 *
 * Contract:
 * - A transaction is acknowledged once its complete line (including the
 *   terminating newline) has been written and the file fsync-ed. A final line
 *   without a newline was never acknowledged and is discarded on restore.
 * - Every complete line is validated on restore; any corrupt complete line
 *   fails the restore instead of being skipped.
 * - Appends to one path are serialised within this process. Concurrent
 *   writers in different processes are NOT supported (no OS-level lock).
 * - The checksum covers record IDs only. It does not cover the transaction ID
 *   or timestamp, and there is no hash chain: tampering with those fields, or
 *   deleting a whole line, is not detectable.
 */
export interface AckLedgerRestoreResult {
  ledger: AckLedger;
  /** True when an unterminated (never acknowledged) final line was ignored. */
  truncatedTail: boolean;
  /** Size in bytes of the ignored tail. */
  discardedTailBytes: number;
}

export interface AckLedgerWriteOptions {
  now?: () => Date;
}

const locks = new Map<string, Promise<void>>();

/** Runs `task` after every earlier task on the same ledger path has settled. */
export function withAckLedgerLock<T>(filePath: string, task: () => Promise<T>): Promise<T> {
  const key = resolve(filePath);
  const previous = locks.get(key) ?? Promise.resolve();
  const run = previous.then(task);
  const tail = run.then(
    () => undefined,
    () => undefined,
  );

  locks.set(key, tail);
  void tail.then(() => {
    if (locks.get(key) === tail) {
      locks.delete(key);
    }
  });

  return run;
}

function isAcknowledgedTransaction(value: unknown): value is AcknowledgedTransaction {
  if (typeof value !== 'object' || value === null) {
    return false;
  }

  const transactionId: unknown = Reflect.get(value, 'transactionId');
  const acknowledgedAt: unknown = Reflect.get(value, 'acknowledgedAt');
  const recordIds: unknown = Reflect.get(value, 'recordIds');
  const checksum: unknown = Reflect.get(value, 'checksum');

  return (
    typeof transactionId === 'string' &&
    transactionId.length > 0 &&
    typeof acknowledgedAt === 'string' &&
    !Number.isNaN(Date.parse(acknowledgedAt)) &&
    Array.isArray(recordIds) &&
    recordIds.length > 0 &&
    recordIds.every((recordId: unknown) => typeof recordId === 'string' && recordId.length > 0) &&
    new Set(recordIds).size === recordIds.length &&
    typeof checksum === 'string' &&
    /^[a-f0-9]{64}$/.test(checksum)
  );
}

function isMissing(error: unknown): boolean {
  return typeof error === 'object' && error !== null && 'code' in error && error.code === 'ENOENT';
}

async function exists(filePath: string): Promise<boolean> {
  try {
    await stat(filePath);

    return true;
  } catch (error) {
    if (isMissing(error)) {
      return false;
    }

    throw error;
  }
}

/** Makes a newly created file's directory entry durable. Best effort: some platforms cannot open directories. */
async function syncDirectory(directory: string): Promise<void> {
  try {
    const handle = await open(directory, 'r');

    try {
      await handle.sync();
    } finally {
      await handle.close();
    }
  } catch {
    // Not supported here (for example Windows); the file fsync still applies.
  }
}

async function appendUnlocked(
  filePath: string,
  ledger: AckLedger,
  transaction: Omit<AcknowledgedTransaction, 'acknowledgedAt' | 'checksum'>,
  options: AckLedgerWriteOptions,
): Promise<AckLedger> {
  const nextLedger = acknowledgeTransaction(ledger, transaction, options.now);
  const entry = nextLedger.transactions[nextLedger.transactions.length - 1];

  if (!entry) {
    throw new Error('Failed to create ACK ledger entry');
  }

  if (entry.checksum !== calculateTransactionChecksum(entry.recordIds)) {
    throw new Error('Invalid ACK ledger checksum');
  }

  await mkdir(dirname(filePath), { recursive: true });

  const existed = await exists(filePath);
  const restored = await restoreAckLedger(filePath);

  if (restored.truncatedTail) {
    const content = await readFile(filePath, 'utf8');
    const lastNewline = content.lastIndexOf('\n');

    await truncate(filePath, Buffer.byteLength(content.slice(0, lastNewline + 1), 'utf8'));
  }

  if (
    restored.ledger.transactions.length !== ledger.transactions.length ||
    restored.ledger.transactions.some(
      (restoredEntry, index) =>
        restoredEntry.transactionId !== ledger.transactions[index]?.transactionId ||
        restoredEntry.checksum !== ledger.transactions[index]?.checksum,
    )
  ) {
    throw new Error('ACK ledger state does not match persisted state');
  }

  const handle = await open(filePath, 'a');

  try {
    await handle.writeFile(`${JSON.stringify(entry)}\n`, 'utf8');
    await handle.sync();
  } finally {
    await handle.close();
  }

  if (!existed) {
    await syncDirectory(dirname(filePath));
  }

  return nextLedger;
}

/**
 * Appends a transaction to a ledger the caller already holds. Fails when the
 * caller's ledger no longer matches the file (stale state).
 */
export function appendAckLedgerEntry(
  filePath: string,
  ledger: AckLedger,
  transaction: Omit<AcknowledgedTransaction, 'acknowledgedAt' | 'checksum'>,
  options: AckLedgerWriteOptions = {},
): Promise<AckLedger> {
  return withAckLedgerLock(filePath, () => appendUnlocked(filePath, ledger, transaction, options));
}

/**
 * Restores the ledger and appends one transaction as a single serialised
 * operation, so concurrent callers in this process never see stale state.
 */
export function acknowledgeTransactionDurably(
  filePath: string,
  transaction: Omit<AcknowledgedTransaction, 'acknowledgedAt' | 'checksum'>,
  options: AckLedgerWriteOptions = {},
): Promise<AckLedger> {
  return withAckLedgerLock(filePath, async () => {
    const restored = await restoreAckLedger(filePath);

    return appendUnlocked(filePath, restored.ledger, transaction, options);
  });
}

export async function restoreAckLedger(filePath: string): Promise<AckLedgerRestoreResult> {
  let content: string;

  try {
    content = await readFile(filePath, 'utf8');
  } catch (error) {
    if (isMissing(error)) {
      return { ledger: createAckLedger(), truncatedTail: false, discardedTailBytes: 0 };
    }

    throw error;
  }

  const lines = content.split('\n');
  // The segment after the last newline is either empty (clean file) or an unacknowledged partial entry.
  const tail = lines.pop() ?? '';
  const ledger = createAckLedger();
  const seen = new Set<string>();

  for (const [index, line] of lines.entries()) {
    if (!line.trim()) {
      throw new Error(`Empty ACK ledger entry at line ${index + 1}`);
    }

    let parsed: unknown;

    try {
      parsed = JSON.parse(line);
    } catch {
      throw new Error(`Invalid JSON in ACK ledger at line ${index + 1}`);
    }

    if (!isAcknowledgedTransaction(parsed)) {
      throw new Error(`Invalid ACK ledger entry at line ${index + 1}`);
    }

    if (parsed.checksum !== calculateTransactionChecksum(parsed.recordIds)) {
      throw new Error(`Checksum mismatch in ACK ledger at line ${index + 1}`);
    }

    if (seen.has(parsed.transactionId)) {
      throw new Error(`Duplicate transaction in ACK ledger: ${parsed.transactionId}`);
    }

    seen.add(parsed.transactionId);
    ledger.transactions.push(parsed);
  }

  return {
    ledger,
    truncatedTail: tail.length > 0,
    discardedTailBytes: Buffer.byteLength(tail, 'utf8'),
  };
}
