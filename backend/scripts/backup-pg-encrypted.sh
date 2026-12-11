#!/bin/sh
set -eu

if [ -z "${BACKUP_PASSPHRASE:-}" ]; then
  echo "ERROR: BACKUP_PASSPHRASE is required" >&2
  exit 1
fi

BACKUP_DIR="${BACKUP_DIR:-/backups}"
mkdir -p "$BACKUP_DIR"

STAMP="$(date +%Y%m%d_%H%M%S)"
OUT_FILE="${1:-${BACKUP_DIR}/plantbook_${STAMP}.dump.enc}"

if [ -n "${DATABASE_URL:-}" ]; then
  pg_dump "$DATABASE_URL" --format=custom --no-owner --no-acl \
    | openssl enc -aes-256-cbc -pbkdf2 -salt -pass env:BACKUP_PASSPHRASE -out "$OUT_FILE"
else
  PGHOST="${PGHOST:-postgres}"
  PGPORT="${PGPORT:-5432}"
  PGUSER="${PGUSER:-plantbook}"
  PGDATABASE="${PGDATABASE:-plant_book}"
  export PGHOST PGPORT PGUSER PGDATABASE
  pg_dump --format=custom --no-owner --no-acl \
    | openssl enc -aes-256-cbc -pbkdf2 -salt -pass env:BACKUP_PASSPHRASE -out "$OUT_FILE"
fi

if [ ! -s "$OUT_FILE" ]; then
  echo "ERROR: Encrypted backup file is empty: $OUT_FILE" >&2
  exit 1
fi

sha256sum "$OUT_FILE" > "${OUT_FILE}.sha256"
echo "Backup complete: $OUT_FILE"
