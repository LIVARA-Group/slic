import type { AcknowledgedTransaction } from '../../core/ledger/ack-ledger.js';
import {
  type AckLedger,
  type AckLedgerCheckResult,
  checkAckLedger,
  type RecoveredTransaction,
} from '../../core/ledger/ack-ledger.js';
import {
  type AckLedgerRestoreResult,
  acknowledgeTransactionDurably,
  restoreAckLedger,
} from '../../infrastructure/filesystem/ack-ledger-store.js';

export type AcknowledgeTransactionRequest = Omit<
  AcknowledgedTransaction,
  'acknowledgedAt' | 'checksum'
>;

export interface AckLedgerWorkflowDependencies {
  restore: typeof restoreAckLedger;
  acknowledge: typeof acknowledgeTransactionDurably;
  check: typeof checkAckLedger;
}

const defaultDependencies: AckLedgerWorkflowDependencies = {
  restore: restoreAckLedger,
  acknowledge: acknowledgeTransactionDurably,
  check: checkAckLedger,
};

export async function restoreAckLedgerWorkflow(
  filePath: string,
  dependencies: AckLedgerWorkflowDependencies = defaultDependencies,
): Promise<AckLedgerRestoreResult> {
  return dependencies.restore(filePath);
}

export async function acknowledgeTransactionWorkflow(
  filePath: string,
  transaction: AcknowledgeTransactionRequest,
  dependencies: AckLedgerWorkflowDependencies = defaultDependencies,
): Promise<AckLedger> {
  // Restore and append happen as one serialised operation, so concurrent callers never act on stale state.
  return dependencies.acknowledge(filePath, transaction);
}

export async function verifyRecoveredTransactionsWorkflow(
  filePath: string,
  recovered: RecoveredTransaction[],
  dependencies: AckLedgerWorkflowDependencies = defaultDependencies,
): Promise<AckLedgerCheckResult> {
  const restored = await dependencies.restore(filePath);

  return dependencies.check(restored.ledger, recovered);
}
