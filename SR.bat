@echo off
setlocal EnableExtensions
chcp 65001 >nul

set "ROOT=%~dp0"
set "PUB=%ROOT%scripts\publish_to_server.ps1"
set "PY=%ROOT%backend\.venv\Scripts\python.exe"
if not exist "%PY%" (
  echo [ERROR] Backend venv python not found: "%PY%"
  echo Run once: cd /d "%ROOT%backend" ^&^& uv sync
  pause
  goto menu
)
set "SERVER=root@178.252.136.184"
set "PORT=2222"
set "KEY=%USERPROFILE%\.ssh\sr_deploy"

:menu
cls
echo ====================================================================
echo                        SR Data ^& Server Manager
echo ====================================================================
echo.
echo   [1] Publish Daily Returns      (40614*.xlsx -^> server)
echo   [2] Publish Customers          (Customers Excel -^> server)
echo   [3] Publish Monthly Target     (Target.MM.xlsx -^> server)
echo   [4] Publish Products           (Product.xlsx -^> local or server)
echo   [5] Publish Recent Sales       (SR-1405.xlsx -^> server)
echo   [6] Manual Returns Convert     (choose file path / local or server)
echo   [7] Start Local Dashboard      (Backend + Frontend + Sync)
echo   [0] Exit
echo.
echo ====================================================================
choice /C 12345670 /N /M "Select an option (0-7): "
set "OPT=%ERRORLEVEL%"

if "%OPT%"=="1" goto returns_only
if "%OPT%"=="2" goto customers
if "%OPT%"=="3" goto target
if "%OPT%"=="4" goto product
if "%OPT%"=="5" goto recent_months
if "%OPT%"=="6" goto returns_manual
if "%OPT%"=="7" goto dashboard
if "%OPT%"=="8" exit /b 0
goto menu

:: --------------------------------------------------------------------
:: [1] Publish Daily Returns (40614*.xlsx -> server)
:: --------------------------------------------------------------------
:returns_only
echo.
set "WB="
for %%F in ("%ROOT%40614*.xlsx") do if not defined WB if exist "%%~fF" set "WB=%%~fF"
if not exist "%PUB%" (
  echo [ERROR] Script not found: "%PUB%"
  pause
  goto menu
)
if not defined WB (
  echo [ERROR] Returns workbook ^(40614*.xlsx^) not found in "%ROOT%".
  pause
  goto menu
)
echo Returns: convert, upload with SHA-256 checks, wait for sr-sync, then commit state.
powershell.exe -NoProfile -ExecutionPolicy Bypass -File "%PUB%" -ReturnsOnly -ReturnsWorkbook "%WB%"
if errorlevel 1 (
  echo.
  echo [ERROR] Returns publish failed. State was not committed unless server sync succeeded.
) else (
  echo.
  echo [OK] Returns publish completed.
)
pause
goto menu

:: --------------------------------------------------------------------
:: [2] Publish Customers (اطلاعات کامل مشتریان.xlsx -> server)
:: --------------------------------------------------------------------
:customers
echo.
set "CONVERTER=%ROOT%tools\convert_customer\convert_customer.py"
set "WORKBOOK=%ROOT%اطلاعات کامل مشتریان.xlsx"

echo ====================================================================
echo                   Convert and Upload Customers Excel
echo ====================================================================
echo.
if not exist "%WORKBOOK%" (
  echo [ERROR] Default customers workbook not found in project root.
  set /p "WORKBOOK=Enter path to customers Excel file: "
)
if not exist "%WORKBOOK%" (
  echo [ERROR] File not found. Aborted.
  pause
  goto menu
)

echo Validating workbook...
"%PY%" -X utf8 "%CONVERTER%" "%WORKBOOK%" --check
if errorlevel 1 (
  echo [ERROR] Validation failed.
  pause
  goto menu
)

echo.
echo Converting to customer.tsv...
"%PY%" -X utf8 "%CONVERTER%" "%WORKBOOK%"
if errorlevel 1 (
  echo [ERROR] Conversion failed.
  pause
  goto menu
)

echo.
choice /M "Upload to server (%SERVER%)"
if errorlevel 2 (
  echo Converted locally only (data/raw/customer.tsv).
  pause
  goto menu
)

echo.
echo Uploading and applying changes on server...
"%PY%" -X utf8 "%CONVERTER%" --upload-only --upload "%SERVER%" --port %PORT% --key "%KEY%"
if errorlevel 1 (
  echo [ERROR] Server upload failed.
) else (
  echo.
  echo [OK] Customers uploaded and applied on server.
)
pause
goto menu

:: --------------------------------------------------------------------
:: [3] Publish Monthly Target (Target.MM.xlsx -> server)
:: --------------------------------------------------------------------
:target
if not exist "%ROOT%backend\.venv\Scripts\python.exe" (
  echo [ERROR] Backend environment not found: %ROOT%backend\.venv\Scripts\python.exe
  echo Run once: cd /d "%ROOT%backend" ^&^& uv sync
  pause
  goto menu
)
echo.
set "WORKBOOK="
set /p "WORKBOOK=Target workbook (Target.MM.xlsx in project folder, or full path): "
if not defined WORKBOOK goto menu
set "TARGET_CONVERTER=%ROOT%tools\monthly-target\convert_target.py"
echo.
echo Validating workbook and preparing target data...
powershell -NoProfile -Command "$ErrorActionPreference = 'Stop'; try { $entered = $env:WORKBOOK; $name = [IO.Path]::GetFileName($entered); $match = [regex]::Match($name, '^Target\.(0[1-9]|1[0-2])\.xlsx$'); if (-not $match.Success) { throw 'Expected Target.MM.xlsx, with MM from 01 to 12.' }; if ($entered -cne $name -and $entered -notmatch '^(?:[A-Za-z]:[\\/]|\\\\[^\\/]+[\\/][^\\/]+[\\/])') { throw 'Use a filename or an absolute path.' }; $workbook = if ($entered -ceq $name) { Join-Path $env:ROOT $name } else { $entered }; if (-not (Test-Path -LiteralPath $workbook -PathType Leaf)) { throw ('Workbook not found: ' + $workbook) }; $month = '1405/' + $match.Groups[1].Value; & $env:PY -X utf8 $env:TARGET_CONVERTER $workbook --month $month --check; if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }; Write-Host 'Validation complete. Uploading target to server...'; & $env:PY -X utf8 $env:TARGET_CONVERTER $workbook --month $month --upload $env:SERVER --key $env:KEY --port $env:PORT; exit $LASTEXITCODE } catch { Write-Error $_; exit 2 }"
set "RESULT=%ERRORLEVEL%"
echo.
if "%RESULT%"=="0" (
  echo [OK] Target published successfully.
) else if "%RESULT%"=="3" (
  echo Target publication cancelled. Existing server file was not replaced.
) else (
  echo [ERROR] Target publication failed with exit code %RESULT%.
)
pause
goto menu

:: --------------------------------------------------------------------
:: [4] Publish Products (Product.xlsx -> local or server)
:: --------------------------------------------------------------------
:product
echo.
set "PROD_CONVERTER=%ROOT%tools\convert_product\convert_product.py"
set "WORKBOOK=%ROOT%Product.xlsx"
if not exist "%WORKBOOK%" set "WORKBOOK="
if not defined WORKBOOK set /p "WORKBOOK=Path to Product.xlsx: "
if not exist "%WORKBOOK%" (
  echo [ERROR] Workbook not found: "%WORKBOOK%"
  pause
  goto menu
)
"%PY%" -X utf8 "%PROD_CONVERTER%" "%WORKBOOK%" --check
if errorlevel 1 (
  pause
  goto menu
)
"%PY%" -X utf8 "%PROD_CONVERTER%" "%WORKBOOK%" --dry-run
if errorlevel 1 (
  pause
  goto menu
)
choice /M "Write product.tsv locally"
if errorlevel 2 goto menu
set "TARGET_SRV="
set /p "TARGET_SRV=Server to upload to (e.g. %SERVER%, empty = local only): "
if not defined TARGET_SRV (
  "%PY%" -X utf8 "%PROD_CONVERTER%" "%WORKBOOK%"
  pause
  goto menu
)
set "TARGET_PORT="
set /p "TARGET_PORT=SSH port (Enter = %PORT%): "
if not defined TARGET_PORT set "TARGET_PORT=%PORT%"
"%PY%" -X utf8 "%PROD_CONVERTER%" "%WORKBOOK%" --upload "%TARGET_SRV%" --key "%KEY%" --port "%TARGET_PORT%"
pause
goto menu

:: --------------------------------------------------------------------
:: [5] Publish Recent Sales (SR-1405.xlsx -> server)
:: --------------------------------------------------------------------
:recent_months
echo.
set "WB=%ROOT%SR-1405.xlsx"
if not exist "%PUB%" (
  echo [ERROR] Script not found: "%PUB%"
  pause
  goto menu
)
if not exist "%WB%" (
  echo [ERROR] Sales workbook not found: "%WB%"
  pause
  goto menu
)
echo Sales: export current and previous Jalali months, upload and verify server sync.
powershell.exe -NoProfile -ExecutionPolicy Bypass -File "%PUB%" -Scope recent -SalesWorkbook "%WB%"
if errorlevel 1 (
  echo.
  echo [ERROR] Sales publish failed.
) else (
  echo.
  echo [OK] Sales publish completed.
)
pause
goto menu

:: --------------------------------------------------------------------
:: [6] Manual Returns Convert
:: --------------------------------------------------------------------
:returns_manual
echo.
set "RET_CONVERTER=%ROOT%tools\returns\convert_returns.py"
set "WORKBOOK="
set /p "WORKBOOK=Path to daily returns workbook: "
if not exist "%WORKBOOK%" (
  echo [ERROR] Workbook not found: "%WORKBOOK%"
  pause
  goto menu
)
"%PY%" -X utf8 "%RET_CONVERTER%" "%WORKBOOK%" --check
if errorlevel 1 (
  pause
  goto menu
)
"%PY%" -X utf8 "%RET_CONVERTER%" "%WORKBOOK%" --dry-run
if errorlevel 1 (
  pause
  goto menu
)
choice /M "Write the delta file locally (state is updated)"
if errorlevel 2 goto menu
set "TARGET_SRV="
set /p "TARGET_SRV=Server to upload to (e.g. %SERVER%, empty = local only): "
if not defined TARGET_SRV (
  "%PY%" -X utf8 "%RET_CONVERTER%" "%WORKBOOK%"
  pause
  goto menu
)
set "TARGET_PORT="
set /p "TARGET_PORT=SSH port (Enter = %PORT%): "
if not defined TARGET_PORT set "TARGET_PORT=%PORT%"
"%PY%" -X utf8 "%RET_CONVERTER%" "%WORKBOOK%" --upload "%TARGET_SRV%" --key "%KEY%" --port "%TARGET_PORT%"
pause
goto menu

:: --------------------------------------------------------------------
:: [7] Start Local Dashboard
:: --------------------------------------------------------------------
:dashboard
echo.
if exist "%LOCALAPPDATA%\hermes\node\node.exe" set "PATH=%LOCALAPPDATA%\hermes\node;%PATH%"
if exist "%USERPROFILE%\.bun\bin\bun.exe" set "PATH=%USERPROFILE%\.bun\bin;%PATH%"
if exist "%ROOT%auth.local.bat" call "%ROOT%auth.local.bat"

if not exist "%ROOT%backend\.venv\Scripts\python.exe" (
  echo [ERROR] Backend environment not found: %ROOT%backend\.venv\Scripts\python.exe
  echo Run once: cd /d "%ROOT%backend" ^&^& uv sync
  pause
  goto menu
)

if not exist "%ROOT%frontend\node_modules" (
  echo Installing frontend packages, first run only...
  pushd "%ROOT%frontend"
  call npm install
  popd
)

netstat -ano | findstr ":8000 " | findstr LISTENING >nul && (
  echo Backend already running on port 8000, skipping.
) || (
  start "SR Backend" /D "%ROOT%backend" cmd /k ""%ROOT%backend\.venv\Scripts\python.exe" -m uvicorn app.api:app --port 8000"
)

netstat -ano | findstr ":5173 " | findstr LISTENING >nul && (
  echo Frontend already running on port 5173, skipping.
) || (
  start "SR Frontend" /D "%ROOT%frontend" cmd /k "npm run dev"
)

start "SR Sync Watcher" /D "%ROOT%" cmd /k ""%ROOT%backend\.venv\Scripts\python.exe" -X utf8 scripts\sync.py"

echo Waiting for servers...
timeout /t 5 /nobreak >nul
start "" "http://127.0.0.1:5173"
echo Dashboard opened in browser.
pause
goto menu
