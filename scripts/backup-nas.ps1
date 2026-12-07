param(
  [string]$ContainerName = 'tanbao-postgres-nas',
  [string]$DbUser = 'plantbook',
  [string]$DbName = 'plant_book',
  [string]$BackupDir = '.\nas_storage\backups',
  [string]$MediaDir = '.\nas_storage\uploads',
  [string]$OffsiteDir = '',
  [switch]$IncludeMedia,
  [switch]$VerifyRestore
)

$ErrorActionPreference = 'Stop'
if (-not (Test-Path $BackupDir)) {
  New-Item -ItemType Directory -Path $BackupDir -Force | Out-Null
}

$stamp = Get-Date -Format 'yyyyMMdd_HHmmss'
$containerDump = "/tmp/plant_book_${stamp}.dump"
$containerVerifyDump = "/tmp/verify_${stamp}.dump"
$rawDump = Join-Path $BackupDir "plant_book_${stamp}.dump"
$verifyDump = Join-Path $BackupDir "verify_${stamp}.dump"
$encDump = "${rawDump}.enc"
$verifyDb = "plant_book_restore_check_${stamp}"
$mediaArchive = Join-Path $BackupDir "media_${stamp}.zip"

try {
  docker exec $ContainerName pg_dump -U $DbUser -d $DbName --format=custom --no-owner --no-acl -f $containerDump
  if ($LASTEXITCODE -ne 0) { throw "pg_dump failed with exit code $LASTEXITCODE" }

  docker cp "${ContainerName}:${containerDump}" $rawDump
  if ($LASTEXITCODE -ne 0) { throw "docker cp dump failed with exit code $LASTEXITCODE" }

  node .\backend\scripts\backup-crypto.js encrypt $rawDump $encDump
  if ($LASTEXITCODE -ne 0) { throw "backup-crypto encrypt failed with exit code $LASTEXITCODE" }

  if ($IncludeMedia -and (Test-Path $MediaDir)) {
    Compress-Archive -Path (Join-Path $MediaDir '*') -DestinationPath $mediaArchive -Force
  }

  if ($VerifyRestore) {
    node .\backend\scripts\backup-crypto.js decrypt $encDump $verifyDump
    if ($LASTEXITCODE -ne 0) { throw "backup-crypto decrypt verify failed with exit code $LASTEXITCODE" }

    docker exec $ContainerName psql -U $DbUser -d postgres -c "CREATE DATABASE ${verifyDb};"
    if ($LASTEXITCODE -ne 0) { throw "CREATE DATABASE verify failed" }

    docker cp $verifyDump "${ContainerName}:${containerVerifyDump}"
    if ($LASTEXITCODE -ne 0) { throw "docker cp verify dump failed" }

    docker exec $ContainerName pg_restore -U $DbUser -d $verifyDb --no-owner --no-acl $containerVerifyDump
    if ($LASTEXITCODE -ne 0) { throw "pg_restore verify failed" }
  }

  if ($OffsiteDir) {
    if (-not (Test-Path $OffsiteDir)) {
      New-Item -ItemType Directory -Path $OffsiteDir -Force | Out-Null
    }
    Copy-Item -Path $encDump -Destination $OffsiteDir -Force
    if (Test-Path "${encDump}.sha256") {
      Copy-Item -Path "${encDump}.sha256" -Destination $OffsiteDir -Force
    }
    if ($IncludeMedia -and (Test-Path $mediaArchive)) {
      Copy-Item -Path $mediaArchive -Destination $OffsiteDir -Force
    }
  }
} finally {
  if (Test-Path $rawDump) { Remove-Item -Path $rawDump -Force -ErrorAction SilentlyContinue }
  if (Test-Path $verifyDump) { Remove-Item -Path $verifyDump -Force -ErrorAction SilentlyContinue }
  docker exec $ContainerName rm -f $containerDump $containerVerifyDump 2>$null | Out-Null
  if ($VerifyRestore) {
    docker exec $ContainerName psql -U $DbUser -d postgres -c "DROP DATABASE IF EXISTS ${verifyDb};" 2>$null | Out-Null
  }
}

Write-Output "BACKUP_OK=$encDump"
