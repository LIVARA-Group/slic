import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  type AckLedger,
  createAckLedger,
  type RecoveredTransaction,
} from '../../core/ledger/ack-ledger.js';
import type { AckLedgerRestoreResult } from '../../infrastructure/filesystem/ack-ledger-store.js';
import {
  type AckLedgerWorkflowDependencies,
  acknowledgeTransactionWorkflow,
  restoreAckLedgerWorkflow,
  verifyRecoveredTransactionsWorkflow,
} from './ack-ledger-workflow.js';

function restoreResult(ledger: AckLedger = createAckLedger()): AckLedgerRestoreResult {
  return { ledger, truncatedTail: false, discardedTailBytes: 0 };
}

function deps(
  overrides: Partial<AckLedgerWorkflowDependencies> = {},
): AckLedgerWorkflowDependencies {
  return {
    restore: vi.fn<AckLedgerWorkflowDependencies['restore']>(),
    acknowledge: vi.fn<AckLedgerWorkflowDependencies['acknowledge']>(),
    check: vi.fn<AckLedgerWorkflowDependencies['check']>(),
    ...overrides,
  };
}

describe('ACK ledger application workflow (injected dependencies)', () => {
  it('restores the ledger through infrastructure', async () => {
    const expected = restoreResult();
    const restore = vi.fn<AckLedgerWorkflowDependencies['restore']>().mockResolvedValue(expected);

    await expect(restoreAckLedgerWorkflow('ledger.jsonl', deps({ restore }))).resolves.toBe(
      expected,
    );
    expect(restore).toHaveBeenCalledWith('ledger.jsonl');
  });

  it('acknowledges through a single serialised infrastructure operation', async () => {
    const next = createAckLedger();
    const acknowledge = vi
      .fn<AckLedgerWorkflowDependencies['acknowledge']>()
      .mockResolvedValue(next);
    const restore = vi.fn<AckLedgerWorkflowDependencies['restore']>();
    const transaction = { transactionId: 'tx-1', recordIds: ['note-1'] };

    await expect(
      acknowledgeTransactionWorkflow('ledger.jsonl', transaction, deps({ acknowledge, restore })),
    ).resolves.toBe(next);
    expect(acknowledge).toHaveBeenCalledWith('ledger.jsonl', transaction);
    // A separate restore here would reintroduce the check-then-append race.
    expect(restore).not.toHaveBeenCalled();
  });

  it('propagates acknowledgement failures', async () => {
    const acknowledge = vi
      .fn<AckLedgerWorkflowDependencies['acknowledge']>()
      .mockRejectedValue(new Error('disk full'));

    await expect(
      acknowledgeTransactionWorkflow(
        'l',
        { transactionId: 't', recordIds: ['r'] },
        deps({ acknowledge }),
      ),
    ).rejects.toThrow('disk full');
  });

  it('checks recovered transactions against the restored ledger', async () => {
    const ledger = createAckLedger();
    const recovered: RecoveredTransaction[] = [];
    const result = {
      passed: true,
      acknowledgedCount: 0,
      recoveredCount: 0,
      unacknowledgedTransactions: [],
      issues: [],
    };
    const restore = vi
      .fn<AckLedgerWorkflowDependencies['restore']>()
      .mockResolvedValue(restoreResult(ledger));
    const check = vi.fn<AckLedgerWorkflowDependencies['check']>().mockReturnValue(result);

    await expect(
      verifyRecoveredTransactionsWorkflow('l', recovered, deps({ restore, check })),
    ).resolves.toBe(result);
    expect(check).toHaveBeenCalledWith(ledger, recovered);
  });

  it('propagates recovery verification errors and does not check a ledger that failed to restore', async () => {
    const restore = vi
      .fn<AckLedgerWorkflowDependencies['restore']>()
      .mockRejectedValue(new Error('corrupt'));
    const check = vi.fn<AckLedgerWorkflowDependencies['check']>();

    await expect(
      verifyRecoveredTransactionsWorkflow('l', [], deps({ restore, check })),
    ).rejects.toThrow('corrupt');
    expect(check).not.toHaveBeenCalled();
  });
});

describe('ACK ledger application workflow (real file system)', () => {
  let directory: string;
  let path: string;

  beforeEach(async () => {
    directory = await mkdtemp(join(tmpdir(), 'slic-ack-workflow-'));
    path = join(directory, 'nested', 'ledger.jsonl');
  });

  afterEach(async () => {
    await rm(directory, { recursive: true, force: true });
  });

  it('acknowledges, restores and verifies end to end', async () => {
    await acknowledgeTransactionWorkflow(path, { transactionId: 'tx-1', recordIds: ['a', 'b'] });
    await acknowledgeTransactionWorkflow(path, { transactionId: 'tx-2', recordIds: ['c'] });

    const restored = await restoreAckLedgerWorkflow(path);
    const intact = await verifyRecoveredTransactionsWorkflow(path, [
      {
        transactionId: 'tx-1',
        recordIds: ['b', 'a'],
        checksum: restored.ledger.transactions[0]?.checksum ?? '',
      },
      {
        transactionId: 'tx-2',
        recordIds: ['c'],
        checksum: restored.ledger.transactions[1]?.checksum ?? '',
      },
    ]);
    const lossy = await verifyRecoveredTransactionsWorkflow(path, [
      { transactionId: 'tx-1', recordIds: ['a'], checksum: 'x'.repeat(64) },
    ]);

    expect(restored.ledger.transactions.map((t) => t.transactionId)).toEqual(['tx-1', 'tx-2']);
    expect(intact.passed).toBe(true);
    expect(lossy.passed).toBe(false);
    expect(lossy.issues.map((issue) => `${issue.transactionId}:${issue.type}`)).toEqual([
      'tx-1:incomplete',
      'tx-2:missing',
    ]);
  });

  it('survives concurrent acknowledgements: every transaction is persisted exactly once', async () => {
    const count = 40;

    await Promise.all(
      Array.from({ length: count }, (_, i) =>
        acknowledgeTransactionWorkflow(path, { transactionId: `tx-${i}`, recordIds: [`r-${i}`] }),
      ),
    );

    const { ledger } = await restoreAckLedgerWorkflow(path);
    const lines = (await readFile(path, 'utf8')).split('\n').filter(Boolean);

    expect(lines).toHaveLength(count);
    expect(new Set(ledger.transactions.map((t) => t.transactionId)).size).toBe(count);
  });

  it('lets exactly one of several concurrent acknowledgements of the same transaction win', async () => {
    const outcomes = await Promise.allSettled(
      Array.from({ length: 10 }, () =>
        acknowledgeTransactionWorkflow(path, { transactionId: 'same', recordIds: ['r'] }),
      ),
    );

    expect(outcomes.filter((o) => o.status === 'fulfilled')).toHaveLength(1);
    expect(outcomes.filter((o) => o.status === 'rejected')).toHaveLength(9);
    expect((await restoreAckLedgerWorkflow(path)).ledger.transactions).toHaveLength(1);
  });

  it('keeps working after a failed acknowledgement (the lock is released)', async () => {
    await writeFile(path.replace('nested/', ''), 'not json\n').catch(() => undefined);
    await expect(
      acknowledgeTransactionWorkflow(path, { transactionId: '', recordIds: ['r'] }),
    ).rejects.toThrow(/non-empty/);
    await expect(
      acknowledgeTransactionWorkflow(path, { transactionId: 'ok', recordIds: ['r'] }),
    ).resolves.toBeDefined();
  });
});
