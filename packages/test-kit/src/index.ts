// Application: workflows
export type {
  BenchmarkOperation,
  BenchmarkWorkflowDependencies,
  RunBenchmarkWorkflowRequest,
} from './application/benchmark/run-benchmark-workflow.js';
export { runBenchmarkWorkflow } from './application/benchmark/run-benchmark-workflow.js';
export type {
  DatasetDataByFamily,
  DatasetOptionsByFamily,
  DatasetRequest,
  DatasetRequestFor,
  PreparedDataset,
  PreparePersonalDatasetRequest,
} from './application/dataset/prepare-dataset.js';
export {
  prepareAndValidate,
  prepareAnyDataset,
  prepareDataset,
} from './application/dataset/prepare-dataset.js';
export type { DatasetVerification } from './application/dataset/verify-dataset.js';
export {
  CURRENT_GENERATOR_VERSIONS,
  requestFromManifest,
  verifyDataset,
} from './application/dataset/verify-dataset.js';
export type {
  AckLedgerWorkflowDependencies,
  AcknowledgeTransactionRequest,
} from './application/ledger/ack-ledger-workflow.js';
export {
  acknowledgeTransactionWorkflow,
  restoreAckLedgerWorkflow,
  verifyRecoveredTransactionsWorkflow,
} from './application/ledger/ack-ledger-workflow.js';
export type {
  PocBenchmarkRun,
  PocOperation,
  PocWorkflowDependencies,
  RunPocWorkflowRequest,
} from './application/poc/run-poc-workflow.js';
export {
  defaultPocWorkflowDependencies,
  rawUriFor,
  runPocWorkflow,
} from './application/poc/run-poc-workflow.js';
// Application: extension point for POC work packages (WP-011..WP-020)
export type {
  PocAdapter,
  PocAdapterContext,
  PocAdapterSession,
  PocId,
} from './application/registry/adapter-registry.js';
export {
  AdapterRegistry,
  createAdapterRegistry,
  isPocId,
  normalizePocId,
  POC_IDS,
} from './application/registry/adapter-registry.js';
export type {
  ArtifactVerification,
  VerifyArtifactsOptions,
} from './application/reporting/verify-artifacts.js';
export { verifyBenchmarkArtifacts } from './application/reporting/verify-artifacts.js';
export type {
  SelfTestCheck,
  SelfTestRequest,
  SelfTestResult,
} from './application/selftest/run-selftest.js';
export { runSelfTest } from './application/selftest/run-selftest.js';
// CLI
export type { CliDependencies, CliIo } from './cli/run.js';
export { EXIT, runCli } from './cli/run.js';
// Core: benchmark
export type {
  BenchmarkCacheState,
  BenchmarkFailure,
  BenchmarkMemoryDelta,
  BenchmarkMemoryMeasurement,
  BenchmarkMemorySnapshot,
  BenchmarkOperationCounts,
  BenchmarkResult,
  MemoryProbe,
} from './core/benchmark/benchmark-result.js';
export type { BenchmarkStatistics } from './core/benchmark/statistics.js';
export { calculateStatistics } from './core/benchmark/statistics.js';
// Core: datasets
export type { JsonValue } from './core/dataset/canonical-json.js';
export { canonicalJson } from './core/dataset/canonical-json.js';
export { DatasetChecksum } from './core/dataset/checksum.js';
export type {
  CreateDatasetManifestOptions,
  DatasetChecksumInput,
  DatasetFamily,
  DatasetManifest,
  DatasetMetadata,
  DatasetRecordCounts,
  GeneratedDataset,
} from './core/dataset/dataset.js';
export {
  calculateDatasetChecksum,
  createDatasetManifest,
  DATASET_FAMILIES,
  isDatasetFamily,
  isDatasetManifest,
  validateDatasetManifest,
} from './core/dataset/dataset.js';
// Core: environment
export type {
  EnvironmentAssessment,
  EnvironmentFacts,
  EnvironmentManifest,
} from './core/environment/environment-manifest.js';
export {
  assessEnvironmentManifest,
  buildEnvironmentManifest,
  isEnvironmentManifest,
  validateEnvironmentManifest,
} from './core/environment/environment-manifest.js';
// Core: ledger
export type {
  AckLedger,
  AckLedgerIssue,
  AcknowledgedTransaction,
  RecoveredTransaction,
} from './core/ledger/ack-ledger.js';
export {
  acknowledgeTransaction,
  calculateTransactionChecksum,
  checkAckLedger,
  createAckLedger,
  isRecoveredTransactionList,
} from './core/ledger/ack-ledger.js';
export { assertValidSeed, MAX_SEED, SeededRandom } from './core/random/seeded-random.js';
// Core: results
export type {
  BenchmarkReport,
  BenchmarkReportPurpose,
  CreateBenchmarkReportOptions,
  ReportReproducibility,
  ReportValidity,
} from './core/results/benchmark-report.js';
export { assessReportValidity, createBenchmarkReport } from './core/results/benchmark-report.js';
export type {
  POCFailure,
  POCMemoryMetrics,
  POCMemoryRun,
  POCOperationMix,
  POCPercentiles,
  POCResult,
} from './core/results/poc-result.js';
export { createPOCResult } from './core/results/poc-result.js';
export { isBenchmarkReport, validateBenchmarkReport } from './core/results/report-validation.js';
export {
  isBenchmarkResult,
  validateBenchmarkResult,
  validatePOCResult,
} from './core/results/validation.js';
// Generators
export type {
  AttachmentDatasetData,
  AttachmentDatasetOptions,
  AttachmentFile,
  AttachmentGroup,
} from './generators/attachments/attachment-dataset.js';
export {
  ATTACHMENT_DATASET_GENERATOR_VERSION,
  generateAttachmentDataset,
  renderAttachmentChunks,
  validateAttachmentDataset,
  verifyAttachment,
} from './generators/attachments/attachment-dataset.js';
export type {
  CryptoDatasetData,
  CryptoDatasetOptions,
  CryptoObject,
  DeviceEvent,
} from './generators/crypto/crypto-dataset.js';
export {
  CRYPTO_DATASET_GENERATOR_VERSION,
  generateCryptoDataset,
  renderCryptoPlaintext,
  validateCryptoDataset,
} from './generators/crypto/crypto-dataset.js';
export type { GraphDatasetData, GraphDatasetOptions } from './generators/graph/graph-dataset.js';
export {
  GRAPH_DATASET_GENERATOR_VERSION,
  generateGraphDataset,
  graphNodeId,
  validateGraphDataset,
} from './generators/graph/graph-dataset.js';
export type {
  HostileCategory,
  HostileDatasetData,
  HostileDatasetOptions,
  HostileFile,
} from './generators/hostile/hostile-dataset.js';
export {
  generateHostileDataset,
  HOSTILE_DATASET_GENERATOR_VERSION,
  renderHostileFile,
  validateHostileDataset,
} from './generators/hostile/hostile-dataset.js';
export type {
  PersonalClaim,
  PersonalDatasetData,
  PersonalDatasetOptions,
  PersonalEntity,
  PersonalNote,
  PersonalObservation,
  PersonalRelation,
  PersonalRevision,
  PersonalSourceArtifact,
} from './generators/personal/personal-dataset.js';
export {
  generatePersonalDataset,
  PERSONAL_DATASET_GENERATOR_VERSION,
  planPersonalDataset,
  renderBody,
  renderRevisionContent,
} from './generators/personal/personal-dataset.js';
export { validatePersonalDataset } from './generators/personal/validate-personal-dataset.js';
export type {
  GoldQuery,
  TextDatasetData,
  TextDatasetOptions,
  TextDocument,
} from './generators/text/text-dataset.js';
export {
  generateTextDataset,
  TEXT_DATASET_GENERATOR_VERSION,
  validateTextDataset,
} from './generators/text/text-dataset.js';
// Infrastructure
export type {
  BenchmarkOperationContext,
  BenchmarkOptions,
} from './infrastructure/benchmark/benchmark-runner.js';
export {
  createNodeMemoryProbe,
  runBenchmark,
} from './infrastructure/benchmark/benchmark-runner.js';
export type {
  CollectEnvironmentOptions,
  EnvironmentDeclarations,
  EnvironmentProbes,
} from './infrastructure/environment/manifest-collector.js';
export { collectEnvironmentManifest } from './infrastructure/environment/manifest-collector.js';
export type { AckLedgerRestoreResult } from './infrastructure/filesystem/ack-ledger-store.js';
export {
  acknowledgeTransactionDurably,
  appendAckLedgerEntry,
  restoreAckLedger,
  withAckLedgerLock,
} from './infrastructure/filesystem/ack-ledger-store.js';
export { ArtifactExistsError } from './infrastructure/reporting/json-file.js';
export type { POCRawResults } from './infrastructure/reporting/poc-raw-writer.js';
export {
  isPOCRawResults,
  readPOCRawResults,
  validatePOCRawResults,
  writePOCRawResults,
} from './infrastructure/reporting/poc-raw-writer.js';
export {
  readBenchmarkReport,
  writeBenchmarkReport,
} from './infrastructure/reporting/report-writer.js';
export type { BrowserSecurityCase } from './testing/browser-security-cases.js';
export { createBrowserSecurityCases } from './testing/browser-security-cases.js';
