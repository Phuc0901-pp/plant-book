#!/usr/bin/env bash
set -euo pipefail

CONTAINER_NAME="${CONTAINER_NAME:-tanbao-postgres-nas}"
DB_USER="${DB_USER:-plantbook}"
BACKUP_DIR="${BACKUP_DIR:-./nas_storage/backups}"

LATEST_ENC=$(ls -1t "${BACKUP_DIR}"/*.dump.enc 2>/dev/null | head -n 1 || true)
if [ -z "${LATEST_ENC}" ]; then
  echo "RESTORE_DRILL_FAIL: No *.dump.enc backup found in ${BACKUP_DIR}" >&2
  exit 1
fi

STAMP=$(date +"%Y%m%d_%H%M%S")
VERIFY_DB="plant_book_drill_${STAMP}"
TEMP_DUMP="/tmp/plant_book_drill_${STAMP}.dump"
CONTAINER_DUMP="/tmp/plant_book_drill_${STAMP}.dump"

cleanup() {
  rm -f "${TEMP_DUMP}" || true
  docker exec "${CONTAINER_NAME}" rm -f "${CONTAINER_DUMP}" >/dev/null 2>&1 || true
  docker exec "${CONTAINER_NAME}" psql -U "${DB_USER}" -d postgres -c "DROP DATABASE IF EXISTS ${VERIFY_DB};" >/dev/null 2>&1 || true
}
trap cleanup EXIT

if [ -f "${LATEST_ENC}.sha256" ]; then
  EXPECTED_HASH=$(awk '{print toupper($1)}' "${LATEST_ENC}.sha256" | head -n 1)
  ACTUAL_HASH=$(sha256sum "${LATEST_ENC}" | awk '{print toupper($1)}')
  if [ "${EXPECTED_HASH}" != "${ACTUAL_HASH}" ]; then
    echo "RESTORE_DRILL_FAIL: SHA-256 mismatch for ${LATEST_ENC}" >&2
    exit 1
  fi
fi

node backend/scripts/backup-crypto.js decrypt "${LATEST_ENC}" "${TEMP_DUMP}"
docker exec "${CONTAINER_NAME}" psql -U "${DB_USER}" -d postgres -c "CREATE DATABASE ${VERIFY_DB};"
docker cp "${TEMP_DUMP}" "${CONTAINER_NAME}:${CONTAINER_DUMP}"
docker exec "${CONTAINER_NAME}" pg_restore -U "${DB_USER}" -d "${VERIFY_DB}" --no-owner --no-acl "${CONTAINER_DUMP}"

INTEGRITY_SQL="SELECT 'users', COUNT(*) FROM users UNION ALL SELECT 'farms', COUNT(*) FROM farms UNION ALL SELECT 'plants', COUNT(*) FROM plants UNION ALL SELECT 'plant_logs', COUNT(*) FROM plant_logs;"
docker exec "${CONTAINER_NAME}" psql -U "${DB_USER}" -d "${VERIFY_DB}" -c "${INTEGRITY_SQL}"

echo "RESTORE_DRILL_OK=${LATEST_ENC}"
