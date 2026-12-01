<#
.SYNOPSIS
    Guarded production deployment script for SR Sales Dashboard.
.DESCRIPTION
    Prevents multi-agent overwrite bugs by enforcing that deployment ONLY runs
    from a clean, up-to-date 'main' branch (never from a feature branch or
    unmerged git worktree). Runs backend tests and frontend build before
    uploading to 178.252.136.184:2222 and restarting sr-api.
#>
[CmdletBinding()]
param(
    [switch]$BackendOnly,
    [switch]$FrontendOnly,
    [switch]$SkipFetch,
    [switch]$DryRun
)

$ErrorActionPreference = "Stop"

if ($BackendOnly -and $FrontendOnly) {
    Write-Error "Cannot specify both -BackendOnly and -FrontendOnly."
    exit 1
}

$RepoRoot = (Resolve-Path (Join-Path $PSScriptRoot "..")).Path
$SshKey = Join-Path $HOME ".ssh\sr_deploy"
$Server = "root@178.252.136.184"
$Port = "2222"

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

# 4. Run Backend Tests (unless FrontendOnly)
if (-not $FrontendOnly) {
    $PythonExe = Join-Path $RepoRoot "backend\.venv\Scripts\python.exe"
    $TestsDir = Join-Path $RepoRoot "backend\tests"
    Write-Host "Running backend tests..." -ForegroundColor Yellow
    & $PythonExe -m pytest -q $TestsDir
    if ($LASTEXITCODE -ne 0) {
        Write-Error "BLOCKED: Backend tests failed. Aborting deploy."
        exit 1
    }
}

# 5. Build Frontend (unless BackendOnly)
if (-not $BackendOnly) {
    $FrontendDir = Join-Path $RepoRoot "frontend"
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

# 6. Upload to Production Server
# scp expands wildcards itself; PowerShell passes "\*" literally, so push the directory
# (trailing slash = contents) instead of a wildcard path.
if (-not $FrontendOnly) {
    Write-Host "Uploading backend/app to $Server..." -ForegroundColor Yellow
    $BackendSrc = Join-Path $RepoRoot "backend/app"
    scp -i $SshKey -P $Port -r "$BackendSrc/." "${Server}:/opt/sr/backend/app/"
    if ($LASTEXITCODE -ne 0) {
        Write-Error "Backend SCP upload failed."
        exit 1
    }
}

if (-not $BackendOnly) {
    Write-Host "Uploading frontend/dist to $Server..." -ForegroundColor Yellow
    $DistSrc = Join-Path $RepoRoot "frontend/dist"
    scp -i $SshKey -P $Port -r "$DistSrc/." "${Server}:/opt/sr/frontend/dist/"
    if ($LASTEXITCODE -ne 0) {
        Write-Error "Frontend SCP upload failed."
        exit 1
    }
}

# 7. Restart & Verify Service
Write-Host "Restarting sr-api on $Server..." -ForegroundColor Yellow
ssh -i $SshKey -p $Port $Server "systemctl restart sr-api && systemctl is-active sr-api"
if ($LASTEXITCODE -ne 0) {
    Write-Error "Failed to restart or verify sr-api."
    exit 1
}

Write-Host "=== Deploy completed successfully from 'main' ===" -ForegroundColor Green
