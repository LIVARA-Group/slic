#!/usr/bin/env bash
# Runs ON THE SERVER (copied by the release workflow). Pulls a tagged release, starts it,
# verifies it through the public edge and rolls back to the previous tag if verification fails.
# Usage: echo "$REGISTRY_TOKEN" | ./deploy.sh <tag> <image-prefix> <registry-user>
set -euo pipefail

TAG="${1:?tag required}"
IMAGE_PREFIX="${2:?image prefix required, e.g. ghcr.io/owner/repo}"
REGISTRY_USER="${3:?registry user required}"
COMPOSE=(docker compose -f docker-compose.prod.yml)

cd "$(dirname "$0")"
[ -f .env ] || { echo "ERROR: $(pwd)/.env is missing (see infra/scripts/bootstrap-server.sh)" >&2; exit 1; }
# Upgrade older server .env files in place without changing existing values.
if ! grep -q '^APP_DB_USER=' .env; then
  printf '\nAPP_DB_USER=slic_runtime\n' >> .env
fi
if ! grep -q '^APP_DB_PASSWORD=' .env; then
  printf 'APP_DB_PASSWORD=%s\n' "$(od -An -N32 -tx1 /dev/urandom | tr -d ' \n')" >> .env
fi
chmod 600 .env
set -a; . ./.env; set +a
: "${DOMAIN:?DOMAIN must be set in .env}"
: "${ACME_EMAIL:?ACME_EMAIL must be set in .env}"
: "${RESEND_API_KEY:?RESEND_API_KEY must be set in .env}"
: "${MAIL_FROM:?MAIL_FROM must be set in .env}"
: "${RECOVERY_PHRASE_SECRET:?RECOVERY_PHRASE_SECRET must be set in .env}"
: "${APP_DB_USER:?APP_DB_USER must be set in .env}"
: "${APP_DB_PASSWORD:?APP_DB_PASSWORD must be set in .env}"
: "${WEBAUTHN_RP_ID:?WEBAUTHN_RP_ID must be set in .env}"
: "${WEBAUTHN_ORIGIN:?WEBAUTHN_ORIGIN must be set in .env}"
: "${WEB_APP_URL:?WEB_APP_URL must be set in .env}"
: "${STORAGE_PUBLIC_URL:?STORAGE_PUBLIC_URL must be set in .env}"
: "${S3_BUCKET:?S3_BUCKET must be set in .env}"
: "${S3_ENDPOINT:?S3_ENDPOINT must be set in .env}"
: "${S3_ACCESS_KEY_ID:?S3_ACCESS_KEY_ID must be set in .env}"
: "${S3_SECRET_ACCESS_KEY:?S3_SECRET_ACCESS_KEY must be set in .env}"

registry="${IMAGE_PREFIX%%/*}"
trap 'docker logout "$registry" >/dev/null 2>&1 || true' EXIT
docker login "$registry" -u "$REGISTRY_USER" --password-stdin

PREVIOUS_TAG="$(cat .current_tag 2>/dev/null || true)"
export IMAGE_PREFIX

start_release() {
  export TAG="$1"
  "${COMPOSE[@]}" pull || return $?
  "${COMPOSE[@]}" up -d postgres --wait --wait-timeout 180 || return $?
  ./infra/scripts/ensure-runtime-db-role.sh || return $?
  # Keep migrations backward-compatible: an API rollback never reverses the database schema.
  "${COMPOSE[@]}" --profile tools run --rm migrator pnpm --dir /app/packages/database db:migrate || return $?
  "${COMPOSE[@]}" up -d --remove-orphans --wait --wait-timeout 180 || return $?
}

verify_release() {
  # Goes through Caddy/TLS exactly as users do; --resolve avoids depending on public DNS.
  curl -fsS --retry 12 --retry-delay 5 --retry-all-errors --max-time 8 \
    --resolve "${DOMAIN}:443:127.0.0.1" "https://${DOMAIN}/api/health/ready" >/dev/null
}

echo "==> Deploying ${TAG} (previous: ${PREVIOUS_TAG:-none})"
if start_release "$TAG" && verify_release; then
  echo "$TAG" > .current_tag
  docker image prune -f >/dev/null
  echo "==> Release ${TAG} is live"
  exit 0
fi

echo "!! Release ${TAG} failed verification" >&2
"${COMPOSE[@]}" logs --tail=80 api web caddy >&2 || true
if [ -n "$PREVIOUS_TAG" ]; then
  echo "==> Rolling back to ${PREVIOUS_TAG}" >&2
  if start_release "$PREVIOUS_TAG" && verify_release; then
    echo "==> Previous release ${PREVIOUS_TAG} is healthy again" >&2
  else
    echo "!! Rollback verification failed; manual intervention required" >&2
    "${COMPOSE[@]}" logs --tail=80 api web caddy >&2 || true
  fi
fi
exit 1
