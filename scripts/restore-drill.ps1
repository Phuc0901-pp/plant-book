param(
  [string]$ContainerName = 'tanbao-postgres-nas',
  [string]$DbUser = 'plantbook',
  [string]$BackupDir = '.\nas_storage\backups',
  [string]$NotifyEmail = ''
)

$ErrorActionPreference = 'Stop'

$latestEnc = Get-ChildItem -Path $BackupDir -Filter '*.dump.enc' -File -ErrorAction SilentlyContinue |
  Sort-Object LastWriteTime -Descending |
  Select-Object -First 1

if (-not $latestEnc) {
  throw "RESTORE_DRILL_FAIL: No *.dump.enc backup file found in $BackupDir"
}

$stamp = Get-Date -Format 'yyyyMMdd_HHmmss'
$verifyDb = "plant_book_drill_${stamp}"
$tempDump = Join-Path ([System.IO.Path]::GetTempPath()) "plant_book_drill_${stamp}.dump"
$containerDump = "/tmp/plant_book_drill_${stamp}.dump"

try {
  $shaFile = "$($latestEnc.FullName).sha256"
  if (Test-Path $shaFile) {
    $expectedHash = (Get-Content -Path $shaFile -Raw).Trim().Split()[0].ToUpperInvariant()
    $actualHash = (Get-FileHash -Path $latestEnc.FullName -Algorithm SHA256).Hash.ToUpperInvariant()
    if ($expectedHash -ne $actualHash) {
      throw "RESTORE_DRILL_FAIL: SHA-256 mismatch for $($latestEnc.Name)"
    }
  }

  node .\backend\scripts\backup-crypto.js decrypt $latestEnc.FullName $tempDump
  if ($LASTEXITCODE -ne 0) { throw "RESTORE_DRILL_FAIL: backup-crypto decrypt failed" }

  docker exec $ContainerName psql -U $DbUser -d postgres -c "CREATE DATABASE ${verifyDb};"
  if ($LASTEXITCODE -ne 0) { throw "RESTORE_DRILL_FAIL: CREATE DATABASE ${verifyDb} failed" }

  docker cp $tempDump "${ContainerName}:${containerDump}"
  if ($LASTEXITCODE -ne 0) { throw "RESTORE_DRILL_FAIL: docker cp failed" }

  docker exec $ContainerName pg_restore -U $DbUser -d $verifyDb --no-owner --no-acl $containerDump
  if ($LASTEXITCODE -ne 0) { throw "RESTORE_DRILL_FAIL: pg_restore failed" }

  $integritySql = "SELECT 'users', COUNT(*) FROM users UNION ALL SELECT 'farms', COUNT(*) FROM farms UNION ALL SELECT 'plants', COUNT(*) FROM plants UNION ALL SELECT 'plant_logs', COUNT(*) FROM plant_logs;"
  docker exec $ContainerName psql -U $DbUser -d $verifyDb -c $integritySql
  if ($LASTEXITCODE -ne 0) { throw "RESTORE_DRILL_FAIL: Integrity query failed" }

  Write-Output "RESTORE_DRILL_OK=$($latestEnc.FullName)"
} finally {
  if (Test-Path $tempDump) { Remove-Item -Path $tempDump -Force -ErrorAction SilentlyContinue }
  docker exec $ContainerName rm -f $containerDump 2>$null | Out-Null
  docker exec $ContainerName psql -U $DbUser -d postgres -c "DROP DATABASE IF EXISTS ${verifyDb};" 2>$null | Out-Null
}
