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
    [switch]$DryRun,
    [ValidatePattern("^[a-fA-F0-9]{64}$")]
    [string]$ExpectedFrontendHash
)

$ErrorActionPreference = "Stop"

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

# 2. Guard: Working tree must be clean (tracked files)
$Dirty = git -C $RepoRoot status --porcelain --untracked-files=no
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

$Commit = (git -C $RepoRoot rev-parse HEAD).Trim()
if ($LASTEXITCODE -ne 0) { throw "Failed to pin deployment commit." }
git -C $RepoRoot worktree list
if ($LASTEXITCODE -ne 0) { throw "Failed to inspect worktrees." }

# 4. Run Backend Tests (unless FrontendOnly or SkipTests)
if (-not $FrontendOnly -and -not $SkipTests) {
    $PythonExe = Join-Path $RepoRoot "backend\.venv\Scripts\python.exe"
    $TestsDir = Join-Path $RepoRoot "backend\tests"
    Write-Host "Running backend tests..." -ForegroundColor Yellow
    # Windows PowerShell launched from Python cannot import PowerShell 7 utility modules.
    $OriginalModulePath = $env:PSModulePath
    try {
        if ($env:windir) {
            $env:PSModulePath = "$env:windir\System32\WindowsPowerShell\v1.0\Modules;$OriginalModulePath"
        }
        & $PythonExe -m pytest -q $TestsDir
    } finally {
        $env:PSModulePath = $OriginalModulePath
    }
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

$CurrentCommit = git -C $RepoRoot rev-parse HEAD
if ($LASTEXITCODE -ne 0 -or $CurrentCommit -ne $Commit) { throw "HEAD changed during build." }
$FinalDirty = git -C $RepoRoot status --porcelain --untracked-files=no
if ($LASTEXITCODE -ne 0 -or $FinalDirty) { throw "Working tree changed during build." }

if ($DryRun) {
    Write-Host "DRY RUN passed all guards, tests, and build. No files were uploaded." -ForegroundColor Green
    exit 0
}

# 6. Package only the requested components, verify and activate in one server process.
# Unmanaged frontend builds require review of the fingerprint printed on the first run.
$Components = if ($BackendOnly) { "backend" } elseif ($FrontendOnly) { "frontend" } else { "backend,frontend" }
$PythonExe = Join-Path $RepoRoot "backend\.venv\Scripts\python.exe"
if (-not (Test-Path -LiteralPath $PythonExe)) { $PythonExe = "python" }
$DeployArgs = @("$PSScriptRoot\deploy_release.py", "publish", $Server, $Port, $SshKey, $Components, $Commit)
if ($ExpectedFrontendHash) { $DeployArgs += $ExpectedFrontendHash.ToLowerInvariant() }

Push-Location $RepoRoot
try {
    & $PythonExe @DeployArgs
    if ($LASTEXITCODE -ne 0) {
        throw "Deployment failed or could not be confirmed. Inspect the reported release and readiness before retrying."
    }
} finally {
    Pop-Location
}

Write-Host "=== Deploy succeeded for $Components at $Commit ===" -ForegroundColor Green
