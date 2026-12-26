# SLIC GitHub security workflows

## Workflows

- `security.yml`: Gitleaks and Trivy filesystem scans.
- `codeql.yml`: CodeQL analysis for JavaScript/TypeScript and GitHub Actions.
- `osv-scanner.yml`: OSV vulnerability scan of supported lockfiles and manifests.
- `quality.yml`: actionlint, Hadolint, and zizmor workflow analysis.
- `release.yml`: builds and publishes API/Web images, scans both images with Trivy, and only then deploys.
- `zap-baseline.yml`: scheduled/manual OWASP ZAP passive baseline scan. It does not perform an active attack scan.

## Repository configuration

Configure the following repository or `production` Environment values:

### Variables

- `PRODUCTION_URL`: public HTTPS origin, e.g. `https://slic.example.com`. Used by health monitoring and ZAP.
- `DEPLOY_PATH`: optional remote deployment directory (defaults to `/opt/app`).

### Secrets

- `DEPLOY_SSH_KEY`: private deployment SSH key.
- `DEPLOY_KNOWN_HOSTS`: pinned SSH host key entry; do not use trust-on-first-use.
- `DEPLOY_USER`: deployment SSH username.
- `DEPLOY_HOST`: deployment host.

Set required reviewers on the GitHub `production` Environment if deployments need approval.

## Important notes

- `ci.yml` is called by `release.yml` for pushes to `production`; it intentionally does not also run on `push`, avoiding duplicate CI runs. Pull requests still run CI directly.
- Trivy image scans are a required dependency of the deployment job. A HIGH/CRITICAL finding blocks deployment unless it is fixed or the scan policy is deliberately changed.
- ZAP baseline is a passive scan. Run active scans only against a dedicated staging target with explicit authorization.
- Actions already present in the repository are pinned to full commit SHAs. Container scanners use explicit version tags; for stricter image immutability, replace tags with verified registry digests.
- GitHub branch protection should require CI, CodeQL, Security, OSV, Quality, and Web Quality checks. Configure the exact check names from the Actions UI after the first run.
