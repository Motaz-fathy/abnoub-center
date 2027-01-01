#!/bin/sh
set -eu

BACKUP_DIR="${BACKUP_DIR:-/backups}"
DAILY_DIR="$BACKUP_DIR/daily"
MONTHLY_DIR="$BACKUP_DIR/monthly"
mkdir -p "$DAILY_DIR" "$MONTHLY_DIR"

STAMP="$(date -u +%Y%m%d-%H%M%S)"
TMP_DIR="$(mktemp -d)"
trap 'rm -rf "$TMP_DIR"' EXIT

pg_dump --format=custom --file="$TMP_DIR/db.dump"
tar -cf "$TMP_DIR/bundle.tar" -C "$TMP_DIR" db.dump -C /data uploads

ARCHIVE="$DAILY_DIR/abnoub-center-$STAMP.tar.gz.enc"
gzip -c "$TMP_DIR/bundle.tar" | openssl enc -aes-256-cbc -pbkdf2 -salt -pass env:BACKUP_PASSPHRASE -out "$ARCHIVE"

# Keep 14 daily backups
ls -1t "$DAILY_DIR"/*.enc 2>/dev/null | tail -n +15 | xargs -r rm -f

# On the 1st of the month, keep a monthly copy (retain 12)
if [ "$(date -u +%d)" = "01" ]; then
  cp "$ARCHIVE" "$MONTHLY_DIR/abnoub-center-$(date -u +%Y%m).tar.gz.enc"
  ls -1t "$MONTHLY_DIR"/*.enc 2>/dev/null | tail -n +13 | xargs -r rm -f
fi

# Copy to external disk mount when configured
if [ -n "${EXTERNAL_BACKUP_DIR:-}" ] && [ -d "$EXTERNAL_BACKUP_DIR" ]; then
  mkdir -p "$EXTERNAL_BACKUP_DIR/daily"
  cp "$ARCHIVE" "$EXTERNAL_BACKUP_DIR/daily/"
  ls -1t "$EXTERNAL_BACKUP_DIR/daily"/*.enc 2>/dev/null | tail -n +15 | xargs -r rm -f
fi

echo "Backup created: $ARCHIVE"
