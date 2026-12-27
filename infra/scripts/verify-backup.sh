#!/usr/bin/env bash
# Restore the newest logical backup into an isolated, disposable PostgreSQL container.
# The database dump remains on the production host and is never copied to CI.
set -euo pipefail
umask 077
cd "$(dirname "$0")"
set -a
. ./.env
set +a

: "${POSTGRES_USER:?POSTGRES_USER must be set in .env}"
: "${POSTGRES_DB:?POSTGRES_DB must be set in .env}"

backup="$(find backups -maxdepth 1 -type f -name '*.sql.gz' -printf '%T@ %p\n' \
  | sort -nr | cut -d' ' -f2- | sed -n '1p')"
if [[ ! "$backup" =~ ^backups/[A-Za-z0-9_.-]+\.sql\.gz$ ]]; then
  echo 'No valid PostgreSQL backup found' >&2
  exit 1
fi

gzip --test "$backup"
container="slic-backup-restore-$(date -u +%Y%m%d%H%M%S)-$$"
cleanup() {
  docker rm --force "$container" >/dev/null 2>&1 || true
}
trap cleanup EXIT

docker run --detach --rm --network none --name "$container" \
  --env POSTGRES_USER="$POSTGRES_USER" \
  --env POSTGRES_PASSWORD=restore-only \
  --env POSTGRES_DB="$POSTGRES_DB" \
  postgres:19-alpine >/dev/null

ready=false
for attempt in $(seq 1 30); do
  if docker exec "$container" pg_isready -U "$POSTGRES_USER" -d "$POSTGRES_DB" >/dev/null 2>&1; then
    ready=true
    break
  fi
  sleep 2
done
if [[ "$ready" != true ]]; then
  echo 'Disposable PostgreSQL did not become ready' >&2
  exit 1
fi

gzip --decompress --stdout -- "$backup" \
  | docker exec --interactive "$container" \
      psql --no-psqlrc --set ON_ERROR_STOP=1 -U "$POSTGRES_USER" -d "$POSTGRES_DB" >/dev/null

result="$(docker exec "$container" psql --no-psqlrc --tuples-only --no-align \
  -U "$POSTGRES_USER" -d "$POSTGRES_DB" --command='SELECT 1')"
if [[ "$result" != 1 ]]; then
  echo 'Restored database verification query failed' >&2
  exit 1
fi

echo "Latest PostgreSQL backup restored and verified on $(hostname -s)."
