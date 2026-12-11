#!/bin/sh
set -eu

BACKUP_FILE="${1:-${BACKUP_FILE:-}}"
if [ -z "$BACKUP_FILE" ] || [ ! -f "$BACKUP_FILE" ]; then
  echo "ERROR: Valid encrypted backup file path is required" >&2
  exit 1
fi

if [ -z "${BACKUP_PASSPHRASE:-}" ]; then
  echo "ERROR: BACKUP_PASSPHRASE is required" >&2
  exit 1
fi

if [ -f "${BACKUP_FILE}.sha256" ]; then
  sha256sum -c "${BACKUP_FILE}.sha256"
fi

if [ -n "${DATABASE_URL:-}" ]; then
  openssl enc -d -aes-256-cbc -pbkdf2 -pass env:BACKUP_PASSPHRASE -in "$BACKUP_FILE" \
    | pg_restore --dbname="$DATABASE_URL" --clean --if-exists --no-owner --no-acl
else
  PGHOST="${PGHOST:-postgres}"
  PGPORT="${PGPORT:-5432}"
  PGUSER="${PGUSER:-plantbook}"
  PGDATABASE="${PGDATABASE:-plant_book}"
  export PGHOST PGPORT PGUSER PGDATABASE
  openssl enc -d -aes-256-cbc -pbkdf2 -pass env:BACKUP_PASSPHRASE -in "$BACKUP_FILE" \
    | pg_restore --dbname="$PGDATABASE" --clean --if-exists --no-owner --no-acl
fi

echo "Restore complete from: $BACKUP_FILE"
