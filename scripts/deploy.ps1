<#
.SYNOPSIS
    Guarded production deployment script for SR Sales Dashboard.
.DESCRIPTION
    Prevents multi-agent overwrite bugs by enforcing that deployment ONLY runs
    from a clean, up-to-date 'main' branch (never from a feature branch or
    unmerged git worktree). Runs backend tests and frontend build before
    uploading to the production host (`sr-prod` in ~/.ssh/config or $env:SR_DEPLOY_HOST) and restarting sr-api.
#>
[CmdletBinding()]
param(
    [switch]$BackendOnly,
    [switch]$FrontendOnly,
    [switch]$SkipFetch,
    [switch]$SkipTests,
    [switch]$DryRun
)

$ErrorActionPreference = "Stop"
# Ensure piping strings to remote `bash -s` never emits a UTF-8 BOM.
$OutputEncoding = [System.Text.UTF8Encoding]::new($false)

if ($BackendOnly -and $FrontendOnly) {
    Write-Error "Cannot specify both -BackendOnly and -FrontendOnly."
    exit 1
}

$RepoRoot = (Resolve-Path (Join-Path $PSScriptRoot "..")).Path
$SshKey = Join-Path $HOME ".ssh\sr_deploy"
$Server = if ($env:SR_DEPLOY_HOST) { $env:SR_DEPLOY_HOST } else { "sr-prod" }
$Port = if ($env:SR_DEPLOY_PORT) { $env:SR_DEPLOY_PORT } else { "2222" }

Write-Host "=== SR Guarded Production Deploy ===" -ForegroundColor Cyan
Write-Host "RepoRoot: $RepoRoot"

# 1. Guard: Must be on 'main' branch
$Branch = (git -C $RepoRoot rev-parse --abbrev-ref HEAD).Trim()
if ($LASTEXITCODE -ne 0) {
    Write-Error "Failed to detect current git branch."
    exit 1
}
if ($Branch -ne "main") {
    Write-Error ("BLOCKED: Current branch is '$Branch'. Direct deploy from a feature branch or worktree is forbidden because it overwrites other agents' work. Merge into 'main' first, then deploy from 'main'.")
    exit 1
}

# 2. Guard: Working tree must be clean
$Dirty = git -C $RepoRoot status --porcelain
if ($LASTEXITCODE -ne 0) {
    Write-Error "Failed to check git status."
    exit 1
}
if (-not [string]::IsNullOrWhiteSpace(($Dirty -join ""))) {
    Write-Error "BLOCKED: Working tree has uncommitted changes. Commit or stash changes before deploying from 'main'."
    exit 1
}

# 3. Guard: Ensure local 'main' is not behind 'origin/main'
if (-not $SkipFetch) {
    Write-Host "Checking origin/main sync..." -ForegroundColor Yellow
    git -C $RepoRoot fetch origin main
    if ($LASTEXITCODE -ne 0) {
        Write-Error "Failed to fetch origin/main. Use -SkipFetch only if offline and certain local main is latest."
        exit 1
    }
    $BehindCount = (git -C $RepoRoot rev-list --count HEAD..origin/main).Trim()
    if ([int]$BehindCount -gt 0) {
        Write-Error "BLOCKED: Local 'main' is $BehindCount commit(s) behind 'origin/main'. Run 'git pull origin main' before deploying."
        exit 1
    }
}

# 4. Run Backend Tests (unless FrontendOnly or SkipTests)
if (-not $FrontendOnly -and -not $SkipTests) {
    $PythonExe = Join-Path $RepoRoot "backend\.venv\Scripts\python.exe"
    $TestsDir = Join-Path $RepoRoot "backend\tests"
    Write-Host "Running backend tests..." -ForegroundColor Yellow
    & $PythonExe -m pytest -q $TestsDir
    if ($LASTEXITCODE -ne 0) {
        Write-Error "BLOCKED: Backend tests failed. Aborting deploy."
        exit 1
    }
}

# 5. Test & Build Frontend (unless BackendOnly)
if (-not $BackendOnly) {
    $FrontendDir = Join-Path $RepoRoot "frontend"
    if (-not $SkipTests) {
        Write-Host "Running frontend tests..." -ForegroundColor Yellow
        npm --prefix $FrontendDir test -- --run
        if ($LASTEXITCODE -ne 0) {
            Write-Error "BLOCKED: Frontend tests failed. Aborting deploy."
            exit 1
        }
    }
    Write-Host "Building frontend..." -ForegroundColor Yellow
    if (Get-Command bun -ErrorAction SilentlyContinue) {
        Push-Location $FrontendDir
        try {
            bun run build
        } finally {
            Pop-Location
        }
    } else {
        npm --prefix $FrontendDir run build
    }
    if ($LASTEXITCODE -ne 0) {
        Write-Error "BLOCKED: Frontend build failed. Aborting deploy."
        exit 1
    }
}

if ($DryRun) {
    Write-Host "DRY RUN passed all guards, tests, and build. No files were uploaded." -ForegroundColor Green
    exit 0
}

# 6. Upload to Production Server (locked, staged, with automatic rollback)
$SshOpts = @("-i", $SshKey, "-p", $Port, "-o", "ConnectTimeout=8", "-o", "BatchMode=yes")
$ScpOpts = @("-i", $SshKey, "-P", $Port, "-o", "ConnectTimeout=8", "-o", "BatchMode=yes")

function Invoke-Remote([string]$Script) {
    $Script = ($Script -replace "`r`n", "`n").TrimStart([char]0xFEFF)
    $b64 = [Convert]::ToBase64String([System.Text.Encoding]::UTF8.GetBytes($Script))
    ssh -n @SshOpts $Server "echo '$b64' | base64 -d | bash" | Out-Host
    return [int]$LASTEXITCODE
}

$LockDir = "/tmp/sr-deploy.lock"
$LockHeld = $false

function Release-DeployLock {
    if ($script:LockHeld) {
        Invoke-Remote "rm -rf $LockDir" | Out-Null
        $script:LockHeld = $false
    }
}

# Server-side deploy lock (atomic mkdir). A lock older than 30 min is considered stale.
$lockScript = @"
if [ -d $LockDir ] && [ -n "`$(find $LockDir -maxdepth 0 -mmin +30)" ]; then rm -rf $LockDir; fi
if mkdir $LockDir 2>/dev/null; then echo "$env:COMPUTERNAME $(Get-Date -Format s)" > $LockDir/owner; exit 0; fi
echo "LOCKED by: `$(cat $LockDir/owner 2>/dev/null)"; exit 1
"@
if ((Invoke-Remote $lockScript) -ne 0) {
    Write-Error "BLOCKED: Another deploy holds the server lock ($LockDir). Retry later."
    exit 1
}
$LockHeld = $true

try {
    if (-not $FrontendOnly) {
        Write-Host "Backing up current backend/app on server (rollback point)..." -ForegroundColor Yellow
        if ((Invoke-Remote "rm -rf /opt/sr/backend/app.prev && cp -a /opt/sr/backend/app /opt/sr/backend/app.prev") -ne 0) {
            Write-Error "Failed to create backend rollback point."
            exit 1
        }
        Write-Host "Uploading backend/app to $Server..." -ForegroundColor Yellow
        $BackendSrc = Join-Path $RepoRoot "backend/app"
        scp @ScpOpts -r "$BackendSrc/." "${Server}:/opt/sr/backend/app/"
        if ($LASTEXITCODE -ne 0) {
            Write-Error "Backend SCP upload failed."
            exit 1
        }
    }

    if (-not $BackendOnly) {
        Write-Host "Uploading frontend/dist to staging dir (dist.new)..." -ForegroundColor Yellow
        $DistSrc = Join-Path $RepoRoot "frontend/dist"
        # Remove any stale staging dir, then let scp -O create it as part of the upload. Two OpenSSH
        # behaviours bite here: (1) plain scp canonicalizes the remote path before it exists and fails;
        # (2) "src/." with -O is rejected ("unexpected filename: ."). Uploading the dir itself with no
        # trailing slash lets scp -O create dist.new and drop the contents straight into it.
        if ((Invoke-Remote "rm -rf /opt/sr/frontend/dist.new") -ne 0) {
            Write-Error "Failed to clear dist.new on server."
            exit 1
        }
        scp @ScpOpts -O -r "$DistSrc" "${Server}:/opt/sr/frontend/dist.new"
        if ($LASTEXITCODE -ne 0) {
            Write-Error "Frontend SCP upload failed (live dist untouched)."
            exit 1
        }
        # Atomic-ish swap: nginx never serves a half-uploaded bundle.
        if ((Invoke-Remote "set -e; cd /opt/sr/frontend; chown -R sr:sr dist.new 2>/dev/null || true; rm -rf dist.prev; [ -d dist ] && mv dist dist.prev; mv dist.new dist") -ne 0) {
            Write-Error "Frontend swap failed."
            exit 1
        }
    }

    # 7. Restart & verify with health check; roll back on failure.
    Write-Host "Restarting sr-api on $Server..." -ForegroundColor Yellow
    $healthScript = @'
systemctl restart sr-api
ok=0
for i in 1 2 3 4 5 6 7 8 9 10; do
  sleep 2
  code=$(curl -s -o /dev/null -w '%{http_code}' --max-time 5 http://127.0.0.1:8000/health/ready || echo 000)
  # Strictly require 200 from /health/ready (verifies sr.duckdb + auth store readiness)
  if [ "$code" = "200" ]; then ok=1; break; fi
done
if [ "$ok" = "1" ] && systemctl is-active --quiet sr-api; then echo "HEALTHY ($code)"; exit 0; fi
echo "UNHEALTHY (last=$code)"; exit 1
'@
    if ((Invoke-Remote $healthScript) -ne 0) {
        Write-Warning "Health check failed - rolling back..."
        $rollback = @'
set -e
if [ -d /opt/sr/backend/app.prev ]; then rm -rf /opt/sr/backend/app && mv /opt/sr/backend/app.prev /opt/sr/backend/app; fi
if [ -d /opt/sr/frontend/dist.prev ]; then rm -rf /opt/sr/frontend/dist && mv /opt/sr/frontend/dist.prev /opt/sr/frontend/dist; fi
systemctl restart sr-api
sleep 3
systemctl is-active sr-api
'@
        $rbExit = Invoke-Remote $rollback
        if ($rbExit -eq 0) {
            Write-Error "Deploy FAILED health check; previous version restored and sr-api is active."
        } else {
            Write-Error "Deploy FAILED and ROLLBACK ALSO FAILED - manual intervention required on $Server."
        }
        exit 1
    }
}
finally {
    Release-DeployLock
}

Write-Host "=== Deploy completed successfully from 'main' ===" -ForegroundColor Green

