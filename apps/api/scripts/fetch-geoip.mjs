// Downloads a pinned GeoLite2 City database and verifies it before use.
// Usage: node scripts/fetch-geoip.mjs [target file]
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { gunzipSync } from 'node:zlib';

const VERSION = '1.0.124';
const INTEGRITY =
  'sha512-UyuqZeyKroSnV5PD5Rx1fHwx6h+JjNtOkU7zaqrPpkoUmtFn83DYxqCcRk4ig+0bPE5s5MZ53JMx9UWZaFpuQg==';
const URL = `https://registry.npmjs.org/geolite2-city/-/geolite2-city-${VERSION}.tgz`;

const target = resolve(process.argv[2] ?? 'data/GeoLite2-City.mmdb');
const response = await fetch(URL, { signal: AbortSignal.timeout(120_000) });
if (!response.ok) throw new Error(`GeoIP download failed: ${response.status}`);
const archive = Buffer.from(await response.arrayBuffer());
const actual = `sha512-${createHash('sha512').update(archive).digest('base64')}`;
if (actual !== INTEGRITY) throw new Error('GeoIP archive does not match the pinned checksum');

const work = mkdtempSync(join(tmpdir(), 'geoip-'));
try {
  writeFileSync(join(work, 'db.tgz'), archive);
  execFileSync('tar', ['-xzf', 'db.tgz'], { cwd: work });
  mkdirSync(dirname(target), { recursive: true });
  const packed = readFileSync(join(work, 'package', 'GeoLite2-City.mmdb.gz'));
  writeFileSync(target, gunzipSync(packed));
} finally {
  rmSync(work, { recursive: true, force: true });
}
console.log(`GeoIP database ${VERSION} written to ${target}`);
