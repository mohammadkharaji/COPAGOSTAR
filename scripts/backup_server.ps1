# Full backup of the production SR server: app, DuckDB data, raw extracts, config and secrets, downloaded and checksum-verified.
# Briefly stops sr-api and sr-sync so the database is copied in a consistent state, then starts them again.
param(
  [string]$Server = $(if ($env:SR_DEPLOY_HOST) { $env:SR_DEPLOY_HOST } else { 'sr-prod' }),
  [int]$Port = 2222,
  [string]$KeyFile = (Join-Path $env:USERPROFILE '.ssh\sr_deploy'),
  [string]$OutDir = (Join-Path (Split-Path -Parent $PSScriptRoot) 'backups'),
  [switch]$KeepServicesRunning
)

$ErrorActionPreference = 'Stop'
$Stamp = Get-Date -Format 'yyyyMMdd_HHmmss'
$Name = "sr-backup-$Stamp-$([Guid]::NewGuid().ToString('N').Substring(0,8))"
$RemoteDir = '/var/backups/sr'
$SshOpts = @('-n', '-i', $KeyFile, '-p', "$Port", '-o', 'BatchMode=yes', '-o', 'ConnectTimeout=8')
$ScpOpts = @('-i', $KeyFile, '-P', "$Port", '-o', 'BatchMode=yes', '-o', 'ConnectTimeout=8')

function Fail([string]$Message) { throw $Message }

if (-not (Test-Path -LiteralPath $KeyFile -PathType Leaf)) { Fail "SSH key not found: $KeyFile" }
New-Item -ItemType Directory -Force -Path $OutDir | Out-Null

$RemoteScript = @'
set -euo pipefail
NAME='__NAME__'
DIR='__DIR__'
STOP_SERVICES=__STOP__
ARCHIVE="$DIR/$NAME.tar.gz"
install -d -m 700 "$DIR"
umask 077
exec 9>"$DIR/.backup.lock"
flock -n 9 || { echo "Another backup is running" >&2; exit 1; }
stage=$(mktemp -d "$DIR/.snapshot.XXXXXXXX")
active=()
check_api=0
restart_active() {
  if (( ${#active[@]} )); then
    systemctl start "${active[@]}" || return 1
    for svc in "${active[@]}"; do systemctl is-active --quiet "$svc" || return 1; done
    active=()
  fi
}
cleanup() {
  rc=$?
  restart_active || rc=1
  rm -rf -- "$stage"
  exit "$rc"
}
trap cleanup EXIT
trap 'exit 1' HUP TERM INT
if [ "$STOP_SERVICES" = 1 ]; then
  for svc in sr-api sr-sync; do
    if systemctl is-active --quiet "$svc"; then
      active+=("$svc")
      if [[ "$svc" = sr-api ]]; then check_api=1; fi
    fi
  done
  if (( ${#active[@]} )); then systemctl stop "${active[@]}"; fi
fi
exclude=()
dumps=()
if systemctl is-active --quiet postgresql; then
  mkdir -p "$stage/opt/sr/backups/pg"
  for pgdb in sr_club sr_auth; do
    exists=$(su - postgres -c "psql -tAc \"SELECT 1 FROM pg_database WHERE datname='$pgdb'\"")
    if [[ "$exists" == 1 ]]; then
      name="opt/sr/backups/pg/${pgdb}_latest.sql"
      su - postgres -c "pg_dump $pgdb" > "$stage/$name"
      exclude+=("--exclude=$name.gz")
      dumps+=("$name")
    fi
  done
fi
extra_paths=()
for p in etc/nginx/sites-available etc/nginx/conf.d etc/polkit-1/rules.d/50-sr-restart.rules; do
  if [ -e "/$p" ]; then extra_paths+=("$p"); fi
done
tar -cf "$stage/snapshot.tar" -C / \
  --exclude='opt/sr/backend/.venv' \
  --exclude='opt/sr/frontend/node_modules' \
  --exclude='opt/sr/frontend/dist' \
  --exclude='*/__pycache__' \
  --exclude='opt/sr/backend/.pytest_cache' "${exclude[@]}" \
  opt/sr etc/sr etc/systemd/system/sr-api.service etc/systemd/system/sr-sync.service "${extra_paths[@]}"
restart_active
if [[ "$STOP_SERVICES" = 1 && "$check_api" = 1 ]]; then
  ready=0
  for attempt in {1..10}; do
    if [[ "$(curl -s -o /dev/null -w '%{http_code}' --max-time 5 http://127.0.0.1:8000/health/ready)" = 200 ]]; then ready=1; break; fi
    sleep 2
  done
  [[ "$ready" = 1 ]] || { echo "sr-api readiness failed after restart" >&2; exit 1; }
fi
for name in "${dumps[@]}"; do
  gzip "$stage/$name"
  tar -rf "$stage/snapshot.tar" -C "$stage" "$name.gz"
done
gzip -c "$stage/snapshot.tar" > "$stage/snapshot.tar.gz"
mv "$stage/snapshot.tar.gz" "$ARCHIVE"
chmod 600 "$ARCHIVE"
(ls -1t "$DIR"/sr-backup-*.tar.gz 2>/dev/null || true) | tail -n +8 | xargs -r rm -f
sha256sum "$ARCHIVE" | awk '{print $1}'
ls -l "$ARCHIVE"
'@

$RemoteScript = $RemoteScript.Replace('__NAME__', $Name).Replace('__DIR__', $RemoteDir).Replace('__STOP__', $(if ($KeepServicesRunning) { '0' } else { '1' })) -replace '\r', ''

Write-Host "creating archive on server: $Name.tar.gz"
$Encoded = [Convert]::ToBase64String([Text.Encoding]::UTF8.GetBytes($RemoteScript))
$RemoteOut = & ssh @SshOpts -o ServerAliveInterval=15 $Server "echo $Encoded | base64 -d | bash"
if ($LASTEXITCODE -ne 0) { Fail 'remote archive step failed; check that sr-api and sr-sync are running on the server' }
$RemoteHash = (@($RemoteOut) | Select-Object -First 1).Trim()
if ($RemoteHash -notmatch '^[0-9a-f]{64}$') { Fail "unexpected checksum output from server: $RemoteHash" }

$LocalArchive = Join-Path $OutDir "$Name.tar.gz"
Write-Host 'downloading archive'
$Partial = "$LocalArchive.partial"
try {
  & scp @ScpOpts "${Server}:$RemoteDir/$Name.tar.gz" $Partial
  if ($LASTEXITCODE -ne 0) { Fail "download failed; archive kept on server at $RemoteDir/$Name.tar.gz" }
  $LocalHash = (Get-FileHash -LiteralPath $Partial -Algorithm SHA256).Hash.ToLowerInvariant()
  if ($LocalHash -ne $RemoteHash) { Fail "checksum mismatch after download; server copy kept at $RemoteDir/$Name.tar.gz" }
  Move-Item -LiteralPath $Partial -Destination $LocalArchive
} finally {
  if (Test-Path -LiteralPath $Partial) { Remove-Item -LiteralPath $Partial }
}
Set-Content -LiteralPath "$LocalArchive.sha256" -Value "$LocalHash  $Name.tar.gz" -Encoding ascii

$SizeMB = [math]::Round((Get-Item -LiteralPath $LocalArchive).Length / 1MB, 1)
Write-Host "done: $LocalArchive ($SizeMB MB), SHA-256 verified"
Write-Host "server copy kept at $RemoteDir/$Name.tar.gz"
exit 0
