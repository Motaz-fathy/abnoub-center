#!/bin/sh
set -eu

if [ "$#" -lt 1 ]; then
  echo "Usage: restore.sh <encrypted-backup.tar.gz.enc>"
  exit 1
fi

ARCHIVE="$1"
TMP_DIR="$(mktemp -d)"
trap 'rm -rf "$TMP_DIR"' EXIT

openssl enc -d -aes-256-cbc -pbkdf2 -pass env:BACKUP_PASSPHRASE -in "$ARCHIVE" | gzip -dc | tar -xf - -C "$TMP_DIR"

pg_restore --clean --if-exists --no-owner --dbname="$PGDATABASE" "$TMP_DIR/db.dump"

# Re-apply restricted runtime privileges on restored database
APP_USER="${POSTGRES_APP_USER:-abnoub_app}"
psql --dbname="$PGDATABASE" -v ON_ERROR_STOP=1 -c "
  GRANT USAGE ON SCHEMA public TO \"${APP_USER}\";
  GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO \"${APP_USER}\";
  REVOKE UPDATE, DELETE ON TABLE audit_logs FROM \"${APP_USER}\";
  GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO \"${APP_USER}\";
"

if [ -d "$TMP_DIR/uploads" ]; then
  mkdir -p /data/uploads
  cp -a "$TMP_DIR/uploads/." /data/uploads/
fi

echo "Restore completed successfully from $ARCHIVE"
