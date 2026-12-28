# @repo/test-kit

The shared **technical-validation harness** for SLIC (work package **WP-010**).

It gives every proof-of-concept (POC-01 to POC-10) the same, trustworthy way to:

1. **get test data**: six seeded dataset families that any engineer can regenerate bit-for-bit, plus reusable synthetic HTTP security cases;
2. **measure**: a benchmark runner with warm-up, concurrency, cold/warm cache control, failure capture and p50/p95/p99;
3. **describe where it ran**: an environment manifest that records what was observed and never invents what was not;
4. **prove durability claims**: an ACK ledger plus a checker that detects lost, half-applied or corrupted transactions;
5. **report**: raw results stored separately from summaries, and a verifier that recomputes the summary from the raw samples;
6. **plug in candidates**: an adapter registry that later work packages (WP-011 to WP-020) use to supply their implementations.

> **Status.** This package contains **no POC candidate implementation and has executed no POC.**
> A dataset generator or a harness existing does not mean a POC has been run.
> With no adapter registered, `test-kit bench` exits `3`, prints why, and writes nothing.

---

## Table of contents

1. [Why this matters for SLIC](#why-this-matters-for-slic)
2. [Quick start](#quick-start)
3. [CLI reference](#cli-reference)
4. [Dataset families](#dataset-families)
5. [Manifests and reproducibility](#manifests-and-reproducibility)
6. [Benchmarking](#benchmarking)
7. [Environment manifests](#environment-manifests)
8. [ACK ledger](#ack-ledger)
9. [Result formats and verification](#result-formats-and-verification)
10. [Writing a POC adapter](#writing-a-poc-adapter)
11. [Self-test](#self-test)
12. [Exit codes and troubleshooting](#exit-codes-and-troubleshooting)
13. [Architecture and development](#architecture-and-development)
14. [Known limitations](#known-limitations)
15. [Open decisions](#open-decisions)

---

## Why this matters for SLIC

The POCs exist to produce **evidence** for architecture decisions
(`docs/markdown/05_Technical_Validation_and_POCs.md`). Evidence is only useful if
someone else can reproduce it and if a bad result cannot masquerade as a good one.
This package is the part that makes that possible, once, instead of ten times.

| Problem without a shared harness                                  | What this package does about it                                                                                                                                      |
| ----------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Each POC invents its own test data, so results are not comparable | Six documented families (DS-P, DS-G, DS-T, DS-A, DS-C, DS-I) with the sizes and distributions from the POC specs                                                     |
| "I used the same data" cannot be checked                          | Deterministic seeds plus a manifest; `dataset verify` regenerates and compares a SHA-256 checksum                                                                    |
| Latency numbers from different measurement methods get compared   | Per-operation raw samples, one percentile method, and a memory probe that declares its method and scope (a Node.js snapshot is never labelled a browser measurement) |
| A run on an unknown machine is quoted as a result                 | Environment manifest; missing facts are `null`, and a report with missing required fields is marked **not usable as a technical result**                             |
| A candidate that fails operations still looks fine                | Failures are captured per operation and copied into the POC result; they cannot be dropped silently                                                                  |
| Summaries can be edited to look better                            | Raw results are stored independently, never overwritten, and `verify` recomputes statistics from them                                                                |
| "Durable" is claimed without a test                               | ACK ledger with a checker that fails on lost, half-applied or corrupted transactions, proven against torn writes                                                     |
| Every POC rebuilds the CLI, reports and file handling             | One CLI, one report schema, one adapter contract                                                                                                                     |

What it does **not** do: it does not decide any architecture question, does not
contain a candidate, and a passing self-test says nothing about any candidate.
The browser security cases are request metadata fixtures for application E2E tests;
they do not simulate WebAuthn credentials or replace API integration tests.

---

## Quick start

Requires Node.js 22+ and pnpm (both pinned by the repository).

```bash
pnpm install
pnpm --filter @repo/test-kit build
node packages/test-kit/dist/cli/index.js --help
```

PowerShell is identical; examples below use `node packages/test-kit/dist/cli/index.js`
and shorten it to `test-kit` for readability:

```bash
alias test-kit="node packages/test-kit/dist/cli/index.js"            # bash / zsh
function test-kit { node packages/test-kit/dist/cli/index.js @args } # PowerShell
```

Three commands that need no setup:

```bash
# 1. Generate the POC-01 small personal dataset and save its manifest
test-kit dataset generate --family DS-P --size S --seed 20261115 --out out/manifests

# 2. Prove you can reproduce it
test-kit dataset verify out/manifests/DS-P-20261115-482ace016639.manifest.json

# 3. Check that the harness itself works on this machine
test-kit selftest --out out/selftest
```

Quality gates for development:

```bash
pnpm --filter @repo/test-kit typecheck
pnpm --filter @repo/test-kit test
pnpm --filter @repo/test-kit lint
pnpm --filter @repo/test-kit build
pnpm format:check
```

---

## CLI reference

Every command prints **one JSON document on stdout** and diagnostics on stderr, so
output can be piped to `jq` or parsed by a script. Exit codes are listed
[below](#exit-codes-and-troubleshooting). `--help` / `-h` works anywhere.

| Command                          | Purpose                                              |
| -------------------------------- | ---------------------------------------------------- |
| `dataset generate`               | Generate a dataset and print its manifest            |
| `dataset verify <manifest.json>` | Regenerate from a manifest and compare checksums     |
| `bench <POC-ID>`                 | Run a registered candidate adapter                   |
| `adapters`                       | List registered candidate adapters                   |
| `verify <report.json>`           | Audit a stored report against its raw results        |
| `ledger check`                   | Check an ACK ledger file                             |
| `selftest`                       | Validate the harness with a trivial in-memory engine |

POC identifiers are accepted as `POC-01`, `poc-01` or `poc01` and stored as `POC-01`.
Seeds are integers in `[0, 4294967295]`; the default is `20261115`, the one used in
the POC-01 reproducibility steps. Options are `--name value` (no `--name=value`).
Unknown or duplicated options are rejected.

### `dataset generate`

```bash
test-kit dataset generate --family <DS-P|DS-G|DS-T|DS-A|DS-C|DS-I> [options]
```

| Option                   | Applies to       | Meaning                                             |
| ------------------------ | ---------------- | --------------------------------------------------- |
| `--family`               | all              | required                                            |
| `--seed N`               | all              | default `20261115`                                  |
| `--size S\|M\|L`         | DS-P, DS-G, DS-T | documented preset (default `S`)                     |
| `--records N`            | DS-P             | total objects, instead of `--size`                  |
| `--nodes N`              | DS-G             | node count, instead of `--size`                     |
| `--degree-distribution`  | DS-G             | `uniform` (default), `power-law`, `hub`             |
| `--edge-factor N`        | DS-G             | edges per node, 5 to 20 (default 5)                 |
| `--documents N`          | DS-T             | document count, instead of `--size`                 |
| `--languages a,b,c`      | DS-T             | at least two, one non-Latin                         |
| `--queries N`            | DS-T             | gold queries (default 210)                          |
| `--include-largest`      | DS-A             | add the 500 MiB files                               |
| `--files-per-category N` | DS-I             | default 20 (11 categories)                          |
| `--out DIR`              | all              | also write `<id>.manifest.json` (never overwritten) |

Options that do not apply to the chosen family are rejected, and `--size` together
with an explicit count is rejected.

Real output (abridged):

```json
{
  "manifest": {
    "schemaVersion": 1,
    "metadata": {
      "id": "DS-P-20261115-482ace016639",
      "family": "DS-P",
      "seed": 20261115,
      "generatorVersion": "2.0.0",
      "checksum": "482ace0166399cd03dc78729e2f4ecdee82996cd0c78cf819b5981ffc6fdac4d"
    },
    "recordCounts": {
      "objects": 1000,
      "notes": 400,
      "entities": 250,
      "relations": 250,
      "sources": 25,
      "observations": 25,
      "claims": 50,
      "revisions": 3110
    },
    "parameters": {
      "size": "S",
      "recordCount": 1000,
      "revisionZipfExponent": 1,
      "sourceShare": 0.5
    },
    "distribution": { "ratio.notes": 0.4, "ratio.entities": 0.25 },
    "limitations": ["..."]
  },
  "manifestPath": "out/manifests/DS-P-20261115-482ace016639.manifest.json"
}
```

More examples:

```bash
test-kit dataset generate --family DS-P --size M                      # 10 000 objects
test-kit dataset generate --family DS-P --records 5000 --seed 7       # custom size
test-kit dataset generate --family DS-G --nodes 12000 --degree-distribution hub --edge-factor 8
test-kit dataset generate --family DS-T --documents 5000 --languages synthetic-latin,synthetic-greek
test-kit dataset generate --family DS-A --include-largest             # adds 2 x 500 MiB (streamed)
test-kit dataset generate --family DS-I --files-per-category 30
```

Invalid requests fail with a usable message and exit `1`:

```text
$ test-kit dataset generate --family DS-P --nodes 5
--nodes does not apply to DS-P

$ test-kit dataset generate --family DS-G --size S --degree-distribution hub
A hub needs 10000 distinct neighbours but the graph has only 9999 other nodes; the
documented hub profile (>= 10^4 neighbours) requires more than 10^4 nodes
```

### `dataset verify`

```bash
test-kit dataset verify out/manifests/DS-P-20261115-482ace016639.manifest.json
```

```json
{
  "verified": true,
  "datasetId": "DS-P-20261115-482ace016639",
  "expectedChecksum": "482ace01...fdac4d",
  "actualChecksum": "482ace01...fdac4d",
  "reasons": []
}
```

Exit `2` with `reasons` when the manifest was edited, the checksum does not match,
the data fails its structural validator, or the manifest comes from a different
generator version (it then says it cannot regenerate it rather than guessing).

### `bench`

```bash
test-kit bench <POC-ID> --engine <name> --out <dir> [--seed N] [--dataset S|M|L] [--family F] [adapter options]
```

Runs a **registered adapter** against a freshly generated dataset, writes
`<dir>/<POC>_<engine>_<datasetId>.raw.json` (raw measurements, written first) and
`....report.json` (summary), and prints:

```json
{
  "ok": true,
  "pocId": "POC-01",
  "candidate": "in-memory-map",
  "datasetId": "DS-P-20261115-482ace016639",
  "seed": 20261115,
  "reportPath": "out/POC-01_in-memory-map_DS-P-20261115-482ace016639.report.json",
  "rawPath": "out/POC-01_in-memory-map_DS-P-20261115-482ace016639.raw.json",
  "failedOperations": 0,
  "validity": { "usableAsTechnicalResult": true, "reasons": [] },
  "percentiles": { "p50": 0.0012, "p95": 0.0031, "p99": 0.0045 }
}
```

(Illustrative numbers; the adapter shown is the one in [Writing a POC adapter](#writing-a-poc-adapter).)

Executor-declared environment values (things no program can reliably detect):

| Option              | Environment variable                            | Example                  |
| ------------------- | ----------------------------------------------- | ------------------------ |
| `--storage-type`    | `SLIC_STORAGE_TYPE`                             | `nvme`, `ssd`, `hdd`     |
| `--power-mode`      | `SLIC_POWER_MODE`                               | `plugged-in-performance` |
| `--package-manager` | none (detected from `pnpm` when run through it) | `pnpm@12.21.0`           |

```bash
test-kit bench POC-01 --engine idb --out out/poc01 --dataset M \
  --storage-type nvme --power-mode plugged-in-performance --package-manager pnpm@12.21.0
```

```powershell
$env:SLIC_STORAGE_TYPE = "nvme"; $env:SLIC_POWER_MODE = "plugged-in-performance"
test-kit bench POC-01 --engine idb --out out\poc01 --package-manager pnpm@12.21.0
```

Behaviour you can rely on:

- **No adapter registered** → exit `3`, nothing written:

  ```json
  { "ok": false, "pocId": "POC-01", "error": "no adapter registered for POC-01", "registeredAdapters": [] }
  ```
- **Incomplete environment** → exit `3`, nothing run, and the message lists what is
  missing and how to declare it. `--allow-incomplete-environment` runs anyway and
  the report is marked `usableAsTechnicalResult: false`.
- **Output already exists** → exit `3`; existing artifacts are never overwritten,
  and the clash is detected _before_ the benchmark runs.
- **Operations failed** → exit `2`; the report and raw file are still written and
  contain every failure.
- **Options the adapter did not declare** are rejected (exit `1`).

### `adapters`

```bash
test-kit adapters      # WP-010 ships none:  { "adapters": [] }
```

### `verify`

```bash
test-kit verify out/poc01/POC-01_idb_DS-P-20261115-482ace016639.report.json
test-kit verify out/poc01/....report.json --skip-dataset-regeneration   # skip the (possibly slow) regeneration
```

```json
{
  "verified": true,
  "reportId": "selftest-20261115",
  "usableAsTechnicalResult": false,
  "rawFilesChecked": ["out/st/selftest-raw.json"],
  "datasetRegenerated": true,
  "issues": []
}
```

It checks the report's schema and cross-references, recomputes every statistic and
percentile from the raw samples, compares the report with its raw file (candidate,
scenario, seed, operation mix, dataset and environment manifests, all runs), and
regenerates the dataset from its manifest. Exit `2` with `issues` otherwise.

### `ledger check`

```bash
test-kit ledger check --ledger out/ack.jsonl
test-kit ledger check --ledger out/ack.jsonl --recovered out/recovered.json
```

Without `--recovered` it validates the file:

```json
{
  "valid": true,
  "acknowledgedTransactions": 2,
  "truncatedTail": true,
  "discardedTailBytes": 28,
  "recoveryCheck": null
}
```

A corrupt file exits `2`: `{ "valid": false, "error": "Invalid ACK ledger entry at line 1" }`.

With `--recovered` (a JSON array of `{ transactionId, recordIds, checksum }` produced by
the engine after a restart) it also runs the recovery check: every acknowledged
transaction must be present, complete and uncorrupted; extra unacknowledged ones
are allowed. Failures are listed as `missing`, `incomplete`, `checksum-mismatch` or
`duplicate`.

### `selftest`

See [Self-test](#self-test).

---

## Dataset families

All generators are **deterministic** for `(family, seed, generator version, parameters)`,
**validate their input** (invalid input throws a `RangeError`/`TypeError`, nothing is
defaulted silently), emit a [manifest](#manifests-and-reproducibility), and ship a
structural validator. Record kinds draw from independent random streams, so adding
a kind never changes the data of the others.

| Family               | POC    | Presets / defaults                                                       | Contents                                                             |
| -------------------- | ------ | ------------------------------------------------------------------------ | -------------------------------------------------------------------- |
| **DS-P** Personal    | POC-01 | S 1 000, M 10 000, L 100 000 objects                                     | notes, entities, relations, sources, observations, claims, revisions |
| **DS-G** Graph       | POC-03 | S 10⁴, M 10⁵, L 10⁶ nodes; 5-20 edges/node                               | typed, optionally time-bounded edges                                 |
| **DS-T** Text        | POC-04 | S 10³, M 10⁴, L 10⁵ documents; 210 queries                               | multilingual corpus and gold queries                                 |
| **DS-A** Attachments | POC-02 | 1 KiB, 1 MiB, 10 MiB, 50 MiB × 2 kinds, 1 000 small files, 50 duplicates | file descriptors with SHA-256; bytes streamed on demand              |
| **DS-C** Crypto      | POC-08 | 4 object sizes, 10⁶ encryptions, 2-5 devices                             | objects, encryption workload, device lifecycle                       |
| **DS-I** Hostile     | POC-10 | 11 categories × 20 files                                                 | inert, scale-capped hostile-input analogues                          |

### DS-P: personal data (POC-01)

The mix is exact for any total (largest-remainder apportionment): **40% notes, 25%
entities, 25% relations, 5% sources/observations, 5% claims**.

- Notes: content 512 to 20 480 bytes (0.5 to 20 KiB), `1-30` revisions per note, Zipf-distributed.
- Entities: only the documented types (`person`, `organization`, `asset`, `location`, `account`, `wallet`, `document`, `dataset`, `concept`, `other`), with 0 to 3 aliases.
- Relations: 12 synthetic predicates across the 7 documented classes.
- Claims: documented origin / assessment / review-status values; an accepted AI proposal always carries an accepted/edited review; evidence may be empty.
- Revisions are descriptors (size + content seed) and are rendered on demand with `renderRevisionContent`; the head revision equals the note's content.

```ts
import {
  generatePersonalDataset,
  renderRevisionContent,
  validatePersonalDataset,
} from '@repo/test-kit';

const { data, manifest } = generatePersonalDataset({ seed: 20261115, size: 'S' });
data.notes.length; // 400
manifest.recordCounts.revisions; // 3110 (additional records, not counted in the 1 000)
validatePersonalDataset(data); // [] when every reference and constraint holds

const head = data.revisions.filter((r) => r.noteId === data.notes[0]?.id).at(-1);
renderRevisionContent(head!) === data.notes[0]?.content; // true
```

Options: `size` **or** `recordCount` (exactly one), `revisionZipfExponent` (default 1),
`sourceShare` (default 0.5). Measured on one machine: S 0.2 s, M 1.5 s, L about 15 s and about 1 GB of heap.

### DS-G: graphs (POC-03)

Compact typed arrays (`source`, `target`, `predicate`, `validFromDay`, `validToDay`), so
10⁶-node profiles stay feasible. Distributions: `uniform`; `power-law` (heavy tail);
`hub` (`hubCount` nodes, default 3, each with `hubDegree` distinct neighbours, default 10 000).
Twelve predicates cover all seven documented classes, including `provenance`. By
default 30% of edges carry a valid-time interval (day resolution).

```ts
import { generateGraphDataset, graphNodeId } from '@repo/test-kit';

const { data, manifest } = generateGraphDataset({
  seed: 1,
  nodeCount: 12_000,
  degreeDistribution: 'hub',
  edgeFactor: 8,
});
graphNodeId(data.source[0]!); // e.g. 'node_0004711'
manifest.distribution['degree.nodesAtOrAboveHubThreshold']; // 3
```

The documented "hub has at least 10⁴ neighbours" cannot be met with distinct neighbours on
the 10⁴-node profile; the generator rejects it with an explanatory error.

### DS-T: text and gold queries (POC-04)

A synthetic corpus in three pseudo-languages (`synthetic-latin`, `synthetic-cyrillic`,
`synthetic-greek`) that share one concept inventory, so a concept has a different word in each
language. Gold queries cover the seven documented classes: `exact`, `keyword`, `phrase`,
`alias`, `typo`, `cross-language`, `temporal-filter`. Each query lists every relevant
document id. **These judgements are derived by construction, are binary, and have no
annotators. They are not the hand-labelled, two-annotator gold set POC-04 requires**
(see [Open decisions](#open-decisions)).

```ts
import { generateTextDataset } from '@repo/test-kit';

const { data } = generateTextDataset({ seed: 3, documentCount: 1000, queryCount: 70 });
const q = data.queries.find((x) => x.class === 'temporal-filter');
q?.text;
q?.filter;
q?.relevant; // keyword, createdFrom/createdTo window, relevant doc ids
```

### DS-A: attachments (POC-02)

File descriptors (`sizeBytes`, `compressibility`, `contentSeed`, `sha256`, `duplicateOf`).
The bytes are produced on demand in chunks and **do not depend on the chunk size**, so
the recorded SHA-256 verifies however you stream. 500 MiB files are opt-in.

```ts
import { createHash } from 'node:crypto';
import {
  generateAttachmentDataset,
  renderAttachmentChunks,
  verifyAttachment,
} from '@repo/test-kit';

const { data } = generateAttachmentDataset({ seed: 1 });
const file = data.files[0]!;
const hash = createHash('sha256');
for (const chunk of renderAttachmentChunks(file, 64 * 1024)) hash.update(chunk); // stream to your engine
hash.digest('hex') === file.sha256; // true
verifyAttachment(file); // true (re-hashes)
```

Custom matrix (for example "1 to 20 attachments of 1 to 50 MB" from POC-01):

```ts
generateAttachmentDataset({
  seed: 1,
  duplicateCount: 0,
  groups: [{ sizeBytes: { min: 1_048_576, max: 52_428_800 }, count: 10, compressibility: 'mixed' }],
});
```

### DS-C: crypto workload (POC-08)

Provides **workloads and plaintext only**: object descriptors (1 KiB, 100 KiB, 10 MiB,
100 MiB; plaintext rendered with `renderCryptoPlaintext`), a 10⁶-entry encryption workload
(`encryptionTargets`), and a device lifecycle (2 to 5 active devices, adds and revocations,
key epoch advancing on every revocation). It contains no keys, nonces, ciphertexts or
known-answer vectors; those belong to the candidate and to published standards.

```ts
import { generateCryptoDataset } from '@repo/test-kit';

const { data } = generateCryptoDataset({ seed: 5 });
data.encryptionTargets.length; // 1 000 000
data.deviceEvents.filter((e) => e.type === 'revoke').length;
```

### DS-I: hostile files (POC-10)

220 files across 11 categories (zip compression analogue, tar entry-count analogue, nested
archives, malformed PDF / Office / HTML, polyglots, oversized-image header, XML entity
expansion, path-traversal names, prompt-injection text). Every file is an **inert,
scale-capped analogue**: at most 256 KiB, declared expansion at most 1 MiB, nesting at most
16, at most 500 archive entries, no executable content, no network references. The caps are
enforced in code and are deliberately **not configurable**. Real-scale samples are a decision
for WP-020 and its handling procedure.

```ts
import { generateHostileDataset, renderHostileFile } from '@repo/test-kit';

const { data } = generateHostileDataset({ seed: 1 });
const file = data.files.find((f) => f.category === 'path-traversal-names')!;
renderHostileFile(file).bytes; // Buffer to feed to the parser under test, inside a sandbox
file.hazard; // what a safe parser is expected to do
```

---

## Manifests and reproducibility

A `DatasetManifest` is the reproducibility record:

| Field                                         | Meaning                                                                                                                                                                  |
| --------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `metadata.id`                                 | `<family>-<seed>-<first 12 hex of checksum>`                                                                                                                             |
| `metadata.family`, `seed`, `generatorVersion` | what produced it                                                                                                                                                         |
| `metadata.checksum`                           | SHA-256 over canonical, length-framed sections (not `JSON.stringify` of an arbitrary object, so key order never matters; typed arrays are hashed as little-endian bytes) |
| `parameters`                                  | the generator inputs: enough to regenerate                                                                                                                               |
| `recordCounts`, `distribution`                | what was produced and the _observed_ distribution (not the target)                                                                                                       |
| `limitations`                                 | where the dataset falls short of, or deviates from, the documentation                                                                                                    |

**Handing a dataset to another engineer:**

```bash
# you
test-kit dataset generate --family DS-P --size M --seed 20261115 --out shared/
# send shared/DS-P-20261115-<hash>.manifest.json  (a few KB)

# them (same repository commit)
test-kit dataset verify DS-P-20261115-<hash>.manifest.json     # exit 0 = identical dataset
```

Programmatic:

```ts
import { prepareDataset, verifyDataset } from '@repo/test-kit';

const { data, manifest } = prepareDataset({
  family: 'DS-P',
  seed: 20261115,
  options: { size: 'S' },
});
verifyDataset(manifest).verified; // true
```

`prepareDataset` is typed per family. For a family chosen at run time use
`prepareAnyDataset(request)`, or `prepareAndValidate(request)` to also run the family's
structural validator.

Changing a generator changes its `generatorVersion`; a manifest from another version is
reported as non-reproducible rather than silently mismatched.

---

## Benchmarking

```ts
import { runBenchmark } from '@repo/test-kit';

const result = await runBenchmark(
  async ({ phase, iteration, worker }) => {
    // one operation; phase is 'warmup' | 'measured'
    await db.put(`note-${iteration}-${worker}`, payload);
  },
  { name: 'write-note', warmupIterations: 5, iterations: 30, concurrency: 4 },
);

result.duration; // { samples, min, max, mean, median, p50, p95, p99 } | null
result.samplesMs; // latency of every successful measured operation (raw samples)
result.batchSamplesMs; // wall time of each iteration
result.operationsPerSecond;
result.operations; // { attempted, succeeded, failed }
result.failures; // [{ phase, iteration, worker, message }]
```

| Option             | Default               | Notes                                                                         |
| ------------------ | --------------------- | ----------------------------------------------------------------------------- |
| `warmupIterations` | 5                     | must be `0` for `cold`, at least `1` for `warm`                               |
| `iterations`       | 30                    | the POC method asks for at least 30 runs per scenario                         |
| `concurrency`      | 1                     | operations started together in each iteration; one sample per operation       |
| `cacheState`       | `not-applicable`      | `warm`, `cold` or `not-applicable`                                            |
| `resetCache`       | none                  | **required** for `cold`; runs before every measured iteration, outside timing |
| `onFailure`        | `continue`            | `abort` stops after the first failing iteration (`result.aborted`)            |
| `memoryProbe`      | Node process snapshot | see below                                                                     |
| `clock`            | `performance.now`     | injectable for deterministic tests                                            |

**Cold runs.** The runner cannot clear operating-system or browser caches. You supply the
hook that makes _your_ system cold (for example reopening the database):

```ts
await runBenchmark(() => db.get('note-1'), {
  name: 'open-and-read',
  cacheState: 'cold',
  warmupIterations: 0,
  iterations: 30,
  resetCache: async () => {
    await db.close();
    await db.open();
  },
});
```

**Failures are results.** A throwing operation is recorded (phase, iteration, worker,
message) and excluded from the latency samples; the run continues unless `onFailure: 'abort'`.
If _every_ operation fails, `duration` is `null` and the failures are the result.

**Memory.** Each result declares `memoryMeasurement: { method, scope, runtime }`. The default
probe is a Node.js process snapshot (`runtime: 'node'`). `memoryObservedMax` is the largest
value seen at iteration boundaries, **not** a true peak. A browser adapter supplies its own probe:

```ts
import type { MemoryProbe } from '@repo/test-kit';

const probe: MemoryProbe = {
  measurement: {
    method: 'performance.measureUserAgentSpecificMemory',
    scope: 'browser-agent',
    runtime: 'browser',
  },
  sample: async () => ({ bytes: (await performance.measureUserAgentSpecificMemory()).bytes }),
};
await runBenchmark(op, { name: 'x', memoryProbe: probe });
```

If a probe throws, memory is marked `unavailable` and the failure is recorded; the benchmark
itself still completes. Percentiles use linear interpolation between ranks (the documentation
does not name a method).

---

## Environment manifests

```ts
import { assessEnvironmentManifest, collectEnvironmentManifest } from '@repo/test-kit';

const env = collectEnvironmentManifest({
  storagePath: 'out/poc01',
  declared: {
    storageType: 'nvme',
    powerMode: 'plugged-in-performance',
    packageManager: { name: 'pnpm', version: '12.21.0' },
  },
});
assessEnvironmentManifest(env); // { complete: true, missing: [] } when CPU, RAM, free space and git are detectable
```

What it records: OS name, version and architecture; CPU model and logical cores; total RAM;
free space on the output volume; Node version and flags; commit SHA (from `SLIC_COMMIT_SHA`
or `GITHUB_SHA`, else `git rev-parse HEAD`) and whether the working tree is dirty; the package
manager (from the process that launched it, never from mere installation).

The rules that make it trustworthy:

- **Unobserved means `null`.** There are no `"unknown"` placeholders.
- **Declared is distinguishable from detected.** `declaredFields` lists values the executor
  stated (storage type, power mode, package manager) rather than the collector measured.
- **Complete or not usable.** Required: OS name and version, CPU model and cores, RAM,
  storage type and free space, runtime name and version, power mode, commit SHA, package manager
  (plus browser name and version for browser runs). A report built on a manifest missing any of
  these has `validity.usableAsTechnicalResult: false` and says which.

On a typical dev machine the detected part is complete and only the three executor-declared
values are missing, which is exactly what `--storage-type`, `--power-mode` and
`--package-manager` are for.

**Browser runs.** Collect the host facts, then add the browser from your browser adapter:

```ts
import { buildEnvironmentManifest, collectEnvironmentManifest } from '@repo/test-kit';

const host = collectEnvironmentManifest();
const manifest = buildEnvironmentManifest(
  {
    ...host,
    executionContext: 'browser',
    browser: { name: 'chromium', version: '130.0.6723.58', flags: ['--headless=new'] },
  },
  { id: 'env-browser-1', capturedAt: new Date().toISOString() },
);
```

The contract exists; **no browser adapter ships in WP-010.**

---

## ACK ledger

An append-only JSON Lines file that records _which transactions the engine acknowledged
to its caller_. After a crash, the engine's recovered state is checked against it
(a recovered engine must not have lost or half-applied anything it acknowledged).

One line per transaction:

```json
{
  "transactionId": "tx-1",
  "recordIds": ["note-1", "rev-1"],
  "acknowledgedAt": "2026-11-15T10:00:00.000Z",
  "checksum": "<sha-256 of the sorted record ids>"
}
```

```ts
import {
  acknowledgeTransactionDurably,
  calculateTransactionChecksum,
  checkAckLedger,
  restoreAckLedger,
} from '@repo/test-kit';

// 1. when the engine acknowledges a transaction
await acknowledgeTransactionDurably('out/ack.jsonl', {
  transactionId: 'tx-1',
  recordIds: ['note-1', 'rev-1'],
});

// 2. after a (simulated) crash and restart
const { ledger, truncatedTail } = await restoreAckLedger('out/ack.jsonl');

// 3. compare with what the restarted engine reports
const result = checkAckLedger(ledger, [
  {
    transactionId: 'tx-1',
    recordIds: ['rev-1', 'note-1'],
    checksum: calculateTransactionChecksum(['note-1', 'rev-1']),
  },
]);
result.passed; // false when something acknowledged is missing, incomplete, corrupted or duplicated
```

Guarantees and tested behaviour:

- A transaction counts as acknowledged only once its **complete line, including the newline,**
  is written and fsync-ed. An unterminated final line was never acknowledged: it is ignored on
  restore and reported (`truncatedTail`, `discardedTailBytes`), and removed before the next append.
- **Every torn-write prefix** of a final entry is tested, including multi-byte characters.
- Any corrupt _complete_ line (bad JSON, bad schema, checksum mismatch, duplicate transaction)
  makes restore **fail**; it is never skipped.
- Appends to one path are serialised in-process; `acknowledgeTransactionDurably` restores and
  appends as one step; an in-memory ledger that no longer matches the file is rejected.
- What is acknowledged in memory is exactly what can be restored from disk.

Not covered (documented, not hidden): the checksum covers record IDs only, so a changed
transaction id or a deleted whole line is not detectable (there is no hash chain); writers in
different processes are not supported; power-loss durability and real process-kill crashes are not tested.

---

## Result formats and verification

Three JSON artifacts, all schema version 2 and all validated on write and on read.

**`POCRawResults`** (`*.raw.json`): written first and independently of any summary. Contains the
dataset manifest, environment manifest, seed, operation mix, and every `BenchmarkResult` with all samples.

**`BenchmarkReport`** (`*.report.json`):

| Key                                    | Content                                                                                                                                                                      |
| -------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `purpose`                              | `technical-validation` or `harness-selftest` (a self-test is never a technical result)                                                                                       |
| `environment`, `environmentAssessment` | the manifest and its completeness                                                                                                                                            |
| `dataset`                              | the dataset manifest                                                                                                                                                         |
| `reproducibility`                      | dataset id, family, generator version, seed, checksum, commit SHA                                                                                                            |
| `benchmarks`                           | every `BenchmarkResult`                                                                                                                                                      |
| `pocResults`                           | per-POC summaries (below)                                                                                                                                                    |
| `validity`                             | `{ usableAsTechnicalResult, reasons[] }`: false for incomplete environments, self-tests, aborted runs, runs with no successful operation, or unavailable memory measurements |

**`POCResult`**: `poc_id`, `scenario`, `candidate`, `dataset_id`, `seed`, `environment_manifest_id`,
`operation_mix` (ratios summing to 1), `percentiles` (`p50`/`p95`/`p99`, or `null` when nothing
succeeded), `memory`, `failures` (every failure captured by its runs), `runs`, and `raw_uri` (relative to the report).

Properties:

- **Never overwritten.** Artifacts are written to a temporary file and published atomically; an
  existing file is left untouched (`ArtifactExistsError`). Clashes are detected before a run starts.
- **Recomputable.** Validators recompute durations and percentiles from the raw samples; a summary edited
  to look better fails validation.
- **Cross-checked.** POC results must agree with the report's dataset, seed and environment id.

```ts
import { readBenchmarkReport, verifyBenchmarkArtifacts } from '@repo/test-kit';

const report = await readBenchmarkReport('out/poc01/....report.json'); // throws, listing every issue, if inconsistent
const audit = await verifyBenchmarkArtifacts('out/poc01/....report.json');
audit.verified;
audit.issues;
```

---

## Writing a POC adapter

This is how WP-011 to WP-020 plug in. An adapter declares which POC and dataset families it
supports, which extra command-line options it accepts, and returns the benchmark runs.

```ts
import { createAdapterRegistry, type PocAdapter } from '@repo/test-kit';

export const inMemoryMap: PocAdapter = {
  pocId: 'POC-01',
  candidate: 'in-memory-map', // recorded in every result
  description: 'Illustrative only',
  datasetFamilies: ['DS-P'],
  optionNames: ['batch'], // accepted as --batch N on the command line
  prepare: ({ dataset, options }) => {
    const store = new Map<string, string>();
    const batch = Number(options.batch ?? '1');
    return {
      scenario: `insert-batch-${batch}`,
      operationMix: { write: 1 }, // ratios must sum to 1
      runs: [
        {
          benchmark: { name: 'insert', warmupIterations: 3, iterations: 30 },
          operation: ({ iteration }) => {
            for (let i = 0; i < batch; i += 1) store.set(`k${iteration}-${i}`, 'v');
          },
        },
      ],
      dispose: () => store.clear(), // always called, even after failures
    };
  },
};
```

Rules an adapter must follow:

1. **Throw when it cannot run.** Never return a session that produces invented measurements.
2. Use `dataset.data` as the input and record nothing about the dataset itself; the harness stores the manifest.
3. Make `cold` runs honest by supplying `resetCache`.
4. Put anything needing cleanup in `dispose`.

**Register it** where the CLI is composed: `defaultCliDependencies()` in `src/cli/run.ts`
(WP-010 leaves it empty), or build your own entry point:

```ts
// my-entry.ts
import { collectEnvironmentManifest, createAdapterRegistry, runCli } from '@repo/test-kit';
import { inMemoryMap } from './in-memory-map.js';

const registry = createAdapterRegistry().register(inMemoryMap);
process.exitCode = await runCli(process.argv.slice(2), process, {
  registry,
  collectEnvironment: (options) => collectEnvironmentManifest(options),
});
```

```bash
node my-entry.js adapters
node my-entry.js bench POC-01 --engine in-memory-map --batch 5 --out out/poc01 \
  --storage-type nvme --power-mode plugged-in-performance --package-manager pnpm@12.21.0
node my-entry.js verify out/poc01/POC-01_in-memory-map_DS-P-20261115-482ace016639.report.json
```

A POC is only "executed" when a real adapter has produced a verified, `usableAsTechnicalResult`
report. Registering an adapter or generating data is not execution.

---

## Self-test

```bash
test-kit selftest --out out/selftest --storage-type nvme --power-mode plugged-in --package-manager pnpm@12.21.0
```

Validates the harness with a deliberately trivial in-memory key-value "engine" (doc 05 §7).
Real output:

```json
{
  "passed": true,
  "environmentComplete": true,
  "checks": [
    "verified DS-P, DS-G, DS-T, DS-A, DS-C, DS-I",
    "20 acknowledged, torn tail ignored, lost and half-applied transactions detected",
    "2 runs, 150 samples, raw + report verified",
    "edited samples and a missing raw file were both detected"
  ]
}
```

It includes **negative controls** (a checker that cannot fail proves nothing): the ledger checker
must catch a lost and a half-applied transaction, and the verifier must catch edited samples and a
missing raw file. Its report has `purpose: "harness-selftest"` and is never usable as a technical
result. Re-running into the same directory fails (exit `2`) rather than overwriting.

---

## Exit codes and troubleshooting

| Code | Meaning                                                                                                       |
| ---- | ------------------------------------------------------------------------------------------------------------- |
| `0`  | success                                                                                                       |
| `1`  | invalid command line (message and `--help` hint on stderr)                                                    |
| `2`  | the command ran and found a problem: failed operations, failed verification, corrupt ledger, failed self-test |
| `3`  | nothing was run: no adapter registered, incomplete environment, or output already exists                      |
| `4`  | unexpected internal or I/O error                                                                              |

| You see                                                        | Why                                                                  | Fix                                                                                                                           |
| -------------------------------------------------------------- | -------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------- |
| `No candidate adapter is registered for POC-01 …` (exit 3)     | WP-010 ships no adapters                                             | Register an adapter ([above](#writing-a-poc-adapter))                                                                         |
| `The environment manifest is incomplete (missing: …)` (exit 3) | storage type, power mode or package manager not stated               | Pass `--storage-type`, `--power-mode`, `--package-manager`, or `--allow-incomplete-environment` (report then marked unusable) |
| `Refusing to overwrite existing artifact: …` (exit 3)          | output already exists                                                | Use a new `--out`; evidence is never overwritten                                                                              |
| `--seed must be an integer in [0, 4294967295]`                 | seeds above 32 bits would alias smaller ones                         | Use a smaller seed                                                                                                            |
| `--nodes does not apply to DS-P`                               | option belongs to another family                                     | Remove it                                                                                                                     |
| `A hub needs 10000 distinct neighbours …`                      | hub profile on a graph with at most 10⁴ nodes                        | Use more nodes, or `generateGraphDataset({ hubDegree })` programmatically                                                     |
| `A cold benchmark requires a resetCache hook`                  | a cold label with no way to go cold                                  | Provide `resetCache`, or use `warm`                                                                                           |
| `manifest was produced by generator X; this build contains Y`  | generator changed since the manifest was made                        | Use the repository commit that produced it                                                                                    |
| `Invalid ACK ledger entry at line N` / `Checksum mismatch …`   | ledger corruption                                                    | Not repaired automatically; investigate the file                                                                              |
| Tests fail with `Provide exactly one of size and recordCount`  | a pre-rewrite `src/benchmark/workflow.test.ts` is still in your tree | Delete it; this change removes it (its coverage moved to the self-test and workflow tests)                                    |

---

## Architecture and development

```
src/
  core/            contracts and pure logic
    dataset/       manifest, canonical JSON, streaming checksum
    benchmark/     BenchmarkResult, statistics, MemoryProbe contract
    environment/   EnvironmentManifest, completeness assessment
    ledger/        ACK ledger state and checker
    results/       POCResult, BenchmarkReport, validators
    random/        SeededRandom (mulberry32, uint32 seeds, fork)
    util/          defined()
  generators/      shared/, personal/, graph/, text/, attachments/, crypto/, hostile/
  infrastructure/  benchmark runner, environment collector, ledger store, JSON artifact I/O
  application/     dataset prepare/verify, benchmark, POC, ledger, artifact verification,
                   self-test, adapter registry
  cli/             argument parsing and command execution
  testing/         test-only fixtures (excluded from the build)
docs/WP-010-audit.md   requirement-to-implementation audit matrix
```

Dependencies point inwards: `cli → application → infrastructure → core`; `generators → core`.

Use it from another workspace package by adding `"@repo/test-kit": "workspace:*"`, building it, and
importing from `@repo/test-kit` (about 90 exports: generators, validators, runner, collector, ledger,
registry, workflows, CLI).

```bash
pnpm --filter @repo/test-kit dev        # tsc --watch
pnpm --filter @repo/test-kit test       # 518 tests
```

Conventions: the repository's strict TypeScript (`noUncheckedIndexedAccess`, `exactOptionalPropertyTypes`);
lint is held at 0 warnings and 0 errors, with `value is T` guards and `defined()` instead of `as` casts;
tests use synthetic data only and never touch real user data.

---

## Known limitations

- **Platforms.** Developed and verified on Linux. A run on Windows reported the test suite passing; the
  CLI's real-file behaviour (hard-link publication, directory fsync, `statfs`) is not otherwise verified
  on Windows or macOS.
- **Crash consistency.** Torn-write recovery is simulated for every prefix of the final entry. Real
  process-kill and power-loss testing are not done.
- **Browser.** The memory-probe and environment contracts exist; no browser adapter does. A Node.js memory
  snapshot is not a browser measurement.
- **DS-T** is not the documented hand-labelled gold set. **DS-I** is scale-capped. **DS-C** has no keys, nonces or known-answer vectors.
- **Ledger** has no hash chain and no cross-process writer safety.
- **Resources.** DS-P at size L needs about 1 GB of heap.
- Revision bodies and attachment / crypto content are derived on demand rather than stored.
- Not run: the full-monorepo `pnpm check`, end-to-end tests, and a GitHub Actions run.

## Open decisions

Each is recorded rather than silently decided, and needs an owner. Details in `docs/WP-010-audit.md`.

1. **WP-010 acceptance criteria.** Master Plan §7.1/7.2 are not in this repository edition; the audit used doc 05 §7 and the task statement.
2. **Field-level schema.** The data dictionary omits field definitions (Appendix B §6), and open-question rows (for example OQ-06, OQ-14) are absent. DS-P fields follow type-level documentation only.
3. **DS-P interpretations.** Whether revisions count toward the 1k/10k/100k total (counted separately here); KB read as KiB; uniform note-size distribution; Zipf exponent 1; sources vs observations split 1:1; relation endpoints limited to entities; sequential ids rather than UUIDv7 (ADR-011).
4. **DS-G.** Predicate vocabulary, temporal-edge share and tail exponent are generator parameters; the hub profile is impossible on 10⁴ nodes.
5. **DS-T gold set.** Who owns the real, hand-labelled gold set, and which languages (OQ-14).
6. **DS-A / DS-C parameters.** Duplicate count, small-file size range, objects per size, workload distribution.
7. **DS-I.** Real-scale hostile samples and expected per-file outcomes (WP-020 and its handling procedure).
8. **Environment policy.** Which fields are required (taken from doc 05 §4.4 and the task) and the vocabulary for storage type and power mode (free text).
9. **Ledger.** Whether a hash chain or whole-entry checksum is wanted; multi-process writers.
10. **"Cold" cache.** What it means per candidate is the adapter's `resetCache`.
