#!/usr/bin/env bash
# One-time preparation of a fresh Ubuntu/Debian server.
# REVIEW BEFORE RUNNING. Run as root.
#
# Usage:
# DEPLOY_USER=deploy \
# APP_DIR=/opt/app \
# DOMAIN=example.com \
# ACME_EMAIL=you@example.com \
# ./bootstrap-server.sh

set -euo pipefail

DEPLOY_USER="${DEPLOY_USER:-deploy}"
APP_DIR="${APP_DIR:-/opt/app}"

: "${DOMAIN:?set DOMAIN}"
: "${ACME_EMAIL:?set ACME_EMAIL}"

# Require root.
if [[ "$EUID" -ne 0 ]]; then
  echo "ERROR: run this script as root" >&2
  exit 1
fi

# Validate configuration.
if [[ ! "$DOMAIN" =~ ^[a-zA-Z0-9.-]+$ ]]; then
  echo "ERROR: DOMAIN must be a hostname without a scheme or path" >&2
  exit 1
fi

if [[ ! "$DEPLOY_USER" =~ ^[a-z_][a-z0-9_-]*[$]?$ ]]; then
  echo "ERROR: invalid DEPLOY_USER" >&2
  exit 1
fi

if [[ "$APP_DIR" != /* ]]; then
  echo "ERROR: APP_DIR must be an absolute path" >&2
  exit 1
fi

# Install required packages.
apt-get update -y
apt-get install -y \
  ca-certificates \
  curl \
  ufw \
  fail2ban \
  unattended-upgrades

# Install Docker if it is not already available.
if ! command -v docker >/dev/null 2>&1; then
  curl -fsSL https://get.docker.com | sh
fi

# Enable Docker and verify Compose.
systemctl enable --now docker
docker compose version >/dev/null

# Create deployment user.
if ! id "$DEPLOY_USER" >/dev/null 2>&1; then
  adduser --disabled-password --gecos "" "$DEPLOY_USER"
fi

# Docker group membership is effectively root-equivalent.
usermod -aG docker "$DEPLOY_USER"

# Prepare application directory.
install -d \
  -o "$DEPLOY_USER" \
  -g "$DEPLOY_USER" \
  -m 750 \
  "$APP_DIR"

# Prepare SSH directory.
install -d \
  -o "$DEPLOY_USER" \
  -g "$DEPLOY_USER" \
  -m 700 \
  "/home/$DEPLOY_USER/.ssh"

# Create production environment only once.
if [[ ! -f "$APP_DIR/.env" ]]; then
  umask 077

  cat > "$APP_DIR/.env" <<ENV
DOMAIN=${DOMAIN}
ACME_EMAIL=${ACME_EMAIL}

POSTGRES_USER=app
POSTGRES_PASSWORD=$(od -An -N32 -tx1 /dev/urandom | tr -d ' \n')
POSTGRES_DB=app
APP_DB_USER=slic_runtime
APP_DB_PASSWORD=$(od -An -N32 -tx1 /dev/urandom | tr -d ' \n')

LOG_LEVEL=log

WEBAUTHN_RP_ID=${DOMAIN}
WEBAUTHN_ORIGIN=https://${DOMAIN}
WEB_APP_URL=https://${DOMAIN}

RESEND_API_KEY=
MAIL_FROM=

RECOVERY_PHRASE_SECRET=$(od -An -N32 -tx1 /dev/urandom | tr -d ' \n')

STORAGE_PUBLIC_URL=
S3_BUCKET=
S3_REGION=auto
S3_ENDPOINT=
S3_ACCESS_KEY_ID=
S3_SECRET_ACCESS_KEY=
S3_FORCE_PATH_STYLE=false
ENV

  chmod 600 "$APP_DIR/.env"
  chown "$DEPLOY_USER:$DEPLOY_USER" "$APP_DIR/.env"

  echo "Created $APP_DIR/.env"
else
  # Add only the new runtime credential keys; preserve every existing value.
  if ! grep -q '^APP_DB_USER=' "$APP_DIR/.env"; then
    printf '\nAPP_DB_USER=slic_runtime\n' >> "$APP_DIR/.env"
  fi
  if ! grep -q '^APP_DB_PASSWORD=' "$APP_DIR/.env"; then
    printf 'APP_DB_PASSWORD=%s\n' "$(od -An -N32 -tx1 /dev/urandom | tr -d ' \n')" >> "$APP_DIR/.env"
  fi
  chmod 600 "$APP_DIR/.env"
  chown "$DEPLOY_USER:$DEPLOY_USER" "$APP_DIR/.env"
  echo "Existing $APP_DIR/.env preserved; missing runtime DB credentials were added."
fi

# Configure firewall.
# If SSH uses a custom port, change this rule before enabling UFW.
ufw default deny incoming
ufw default allow outgoing

ufw allow 22/tcp
ufw allow 80/tcp
ufw allow 443/tcp
ufw allow 443/udp

ufw --force enable

# Enable security services.
systemctl enable --now fail2ban
systemctl enable --now unattended-upgrades

echo
echo "Server bootstrap completed."
echo
echo "Application directory: $APP_DIR"
echo "Deployment user: $DEPLOY_USER"
echo "Domain: $DOMAIN"
echo
echo "Next: configure $APP_DIR/.env, add the CI SSH key,"
echo "configure DNS, and deploy the application."
echo
echo "WARNING: Back up production secrets securely."
echo "Changing RECOVERY_PHRASE_SECRET invalidates existing recovery phrase hashes."
