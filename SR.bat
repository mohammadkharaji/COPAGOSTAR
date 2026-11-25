@echo off
setlocal EnableExtensions
chcp 65001 >nul

set "ROOT=%~dp0"
set "PUB=%ROOT%scripts\publish_to_server.ps1"
set "PY=%ROOT%backend\.venv\Scripts\python.exe"
if not exist "%PY%" set "PY=python"
set "SERVER=root@178.252.136.184"
set "PORT=2222"
set "KEY=%USERPROFILE%\.ssh\sr_deploy"

:menu
cls
echo ====================================================================
echo                   منوی مدیریت و بارگزاری داده‌های SR
echo ====================================================================
echo.
echo   [1] بارگزاری مرجوعی روزانه (40614*.xlsx به سرور)
echo   [2] بارگزاری اطلاعات مشتریان (اطلاعات کامل مشتریان.xlsx به سرور)
echo   [3] بارگزاری تارگت ماهانه (Target.MM.xlsx به سرور)
echo   [4] بارگزاری فایل کالاها (Product.xlsx به صورت محلی یا سرور)
echo   [5] بارگزاری فروش ماه‌های اخیر (SR-1405.xlsx به سرور)
echo   [6] تبدیل و بارگزاری دستی مرجوعی (انتخاب مسیر فایل)
echo   [7] اجرای داشبورد محلی (Backend + Frontend + Sync)
echo   [0] خروج
echo.
echo ====================================================================
choice /C 12345670 /N /M "گزینه مورد نظر را انتخاب کنید (0 تا 7): "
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
:: [1] بارگزاری مرجوعی روزانه (معادل publish-returns-only.bat)
:: --------------------------------------------------------------------
:returns_only
echo.
set "WB="
for %%F in ("%ROOT%40614*.xlsx") do if not defined WB if exist "%%~fF" set "WB=%%~fF"
if not exist "%PUB%" (
  echo [خطا] اسکریپت یافت نشد: "%PUB%"
  pause
  goto menu
)
if not defined WB (
  echo [خطا] فایل مرجوعی ^(40614*.xlsx^) در پوشه پروژه یافت نشد.
  pause
  goto menu
)
echo Returns: convert, upload with SHA-256 checks, wait for sr-sync, then commit state.
powershell.exe -NoProfile -ExecutionPolicy Bypass -File "%PUB%" -ReturnsOnly -ReturnsWorkbook "%WB%"
if errorlevel 1 (
  echo.
  echo [خطا] بارگزاری مرجوعی ناموفق بود. وضعیت commit نشد مگر اینکه همگام‌سازی سرور موفق بوده باشد.
) else (
  echo.
  echo [موفقیت] بارگزاری مرجوعی با موفقیت انجام شد.
)
pause
goto menu

:: --------------------------------------------------------------------
:: [2] بارگزاری اطلاعات مشتریان (معادل publish-customers.bat)
:: --------------------------------------------------------------------
:customers
echo.
set "CONVERTER=%ROOT%tools\convert_customer\convert_customer.py"
set "WORKBOOK=%ROOT%اطلاعات کامل مشتریان.xlsx"

echo ====================================================================
echo      عملیات تبدیل و بارگزاری فایل اطلاعات مشتریان روی سرور
echo ====================================================================
echo.
if not exist "%WORKBOOK%" (
  echo [خطا] فایل اکسل مشتریان یافت نشد:
  echo "%WORKBOOK%"
  echo.
  set /p "WORKBOOK=مسیر فایل اکسل مشتریان را وارد کنید: "
)
if not exist "%WORKBOOK%" (
  echo [خطا] فایل مشخص‌شده وجود ندارد. عملیات متوقف شد.
  pause
  goto menu
)

echo در حال اعتبارسنجی و خواندن اطلاعات از:
echo "%WORKBOOK%"
echo.
"%PY%" -X utf8 "%CONVERTER%" "%WORKBOOK%" --check
if errorlevel 1 (
  echo [خطا] اعتبارسنجی فایل اکسل با خطا مواجه شد.
  pause
  goto menu
)

echo.
echo در حال تبدیل به فرمت سریع TSV برای پایگاه داده...
"%PY%" -X utf8 "%CONVERTER%" "%WORKBOOK%"
if errorlevel 1 (
  echo [خطا] تبدیل فایل با خطا مواجه شد.
  pause
  goto menu
)

echo.
choice /M "آیا مایل به آپلود روی سرور اصلی (%SERVER%) هستید"
if errorlevel 2 (
  echo تبدیل فقط به صورت محلی انجام شد و فایل customer.tsv در پوشه data/raw ذخیره گردید.
  pause
  goto menu
)

echo.
echo در حال آپلود و اعمال تغییرات روی دیتابیس سرور...
"%PY%" -X utf8 "%CONVERTER%" "%WORKBOOK%" --upload "%SERVER%" --port %PORT% --key "%KEY%"
if errorlevel 1 (
  echo [خطا] بارگزاری روی سرور با خطا مواجه شد.
) else (
  echo.
  echo [موفقیت] اطلاعات کامل مشتریان با موفقیت روی سرور بارگزاری و اعمال شد.
)
pause
goto menu

:: --------------------------------------------------------------------
:: [3] بارگزاری تارگت ماهانه (معادل publish-target.bat)
:: --------------------------------------------------------------------
:target
echo.
set "WORKBOOK="
set /p "WORKBOOK=نام فایل تارگت (Target.MM.xlsx در پوشه پروژه یا مسیر کامل): "
if not defined WORKBOOK goto menu
set "TARGET_CONVERTER=%ROOT%tools\monthly-target\convert_target.py"
if not exist "%ROOT%backend\.venv\Scripts\python.exe" (
  echo [خطا] محیط پایتون بک‌اند یافت نشد: "%ROOT%backend\.venv\Scripts\python.exe"
  echo دستور زیر را یک بار اجرا کنید: cd /d "%ROOT%backend" ^&^& uv sync
  pause
  goto menu
)
echo.
echo در حال اعتبارسنجی و آماده‌سازی داده‌های تارگت...
powershell -NoProfile -Command "$ErrorActionPreference = 'Stop'; try { $entered = $env:WORKBOOK; $name = [IO.Path]::GetFileName($entered); $match = [regex]::Match($name, '^Target\.(0[1-9]|1[0-2])\.xlsx$'); if (-not $match.Success) { throw 'Expected Target.MM.xlsx, with MM from 01 to 12.' }; if ($entered -cne $name -and $entered -notmatch '^(?:[A-Za-z]:[\\/]|\\\\[^\\/]+[\\/][^\\/]+[\\/])') { throw 'Use a filename or an absolute path.' }; $workbook = if ($entered -ceq $name) { Join-Path $env:ROOT $name } else { $entered }; if (-not (Test-Path -LiteralPath $workbook -PathType Leaf)) { throw ('Workbook not found: ' + $workbook) }; $month = '1405/' + $match.Groups[1].Value; & $env:PY -X utf8 $env:TARGET_CONVERTER $workbook --month $month --check; if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }; Write-Host 'Validation complete. Uploading target to server...'; & $env:PY -X utf8 $env:TARGET_CONVERTER $workbook --month $month --upload $env:SERVER --key $env:KEY --port $env:PORT; exit $LASTEXITCODE } catch { Write-Error $_; exit 2 }"
set "RESULT=%ERRORLEVEL%"
echo.
if "%RESULT%"=="0" (
  echo [موفقیت] تارگت با موفقیت روی سرور بارگزاری شد.
) else if "%RESULT%"=="3" (
  echo بارگزاری تارگت لغو شد. فایل قبلی سرور جایگزین نشد.
) else (
  echo [خطا] بارگزاری تارگت با کد خطا %RESULT% متوقف شد.
)
pause
goto menu

:: --------------------------------------------------------------------
:: [4] بارگزاری فایل کالاها (معادل publish-product.bat)
:: --------------------------------------------------------------------
:product
echo.
set "PROD_CONVERTER=%ROOT%tools\convert_product\convert_product.py"
set "WORKBOOK=%ROOT%Product.xlsx"
if not exist "%WORKBOOK%" set "WORKBOOK="
if not defined WORKBOOK set /p "WORKBOOK=مسیر فایل Product.xlsx: "
if not exist "%WORKBOOK%" (
  echo [خطا] فایل یافت نشد: "%WORKBOOK%"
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
choice /M "آیا فایل product.tsv تولید شود"
if errorlevel 2 goto menu
set "TARGET_SRV="
set /p "TARGET_SRV=آدرس سرور برای آپلود (مثلا %SERVER% یا Enter برای ذخیره فقط محلی): "
if not defined TARGET_SRV (
  "%PY%" -X utf8 "%PROD_CONVERTER%" "%WORKBOOK%"
) else (
  set "TARGET_PORT="
  set /p "TARGET_PORT=پورت SSH (Enter = %PORT%): "
  if not defined TARGET_PORT set "TARGET_PORT=%PORT%"
  "%PY%" -X utf8 "%PROD_CONVERTER%" "%WORKBOOK%" --upload "%TARGET_SRV%" --key "%KEY%" --port %TARGET_PORT%
)
pause
goto menu

:: --------------------------------------------------------------------
:: [5] بارگزاری فروش ماه‌های اخیر (معادل publish-recent-months.bat)
:: --------------------------------------------------------------------
:recent_months
echo.
set "WB=%ROOT%SR-1405.xlsx"
if not exist "%PUB%" (
  echo [خطا] اسکریپت یافت نشد: "%PUB%"
  pause
  goto menu
)
if not exist "%WB%" (
  echo [خطا] فایل اکسل فروش یافت نشد: "%WB%"
  pause
  goto menu
)
echo Sales: export current and previous Jalali months, upload and verify server sync.
powershell.exe -NoProfile -ExecutionPolicy Bypass -File "%PUB%" -Scope recent -SalesWorkbook "%WB%"
if errorlevel 1 (
  echo.
  echo [خطا] بارگزاری فروش ناموفق بود.
) else (
  echo.
  echo [موفقیت] بارگزاری فروش با موفقیت انجام شد.
)
pause
goto menu

:: --------------------------------------------------------------------
:: [6] تبدیل و بارگزاری دستی مرجوعی (معادل publish-returns.bat)
:: --------------------------------------------------------------------
:returns_manual
echo.
set "RET_CONVERTER=%ROOT%tools\returns\convert_returns.py"
set "WORKBOOK="
set /p "WORKBOOK=مسیر فایل اکسل مرجوعی روزانه: "
if not exist "%WORKBOOK%" (
  echo [خطا] فایل یافت نشد: "%WORKBOOK%"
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
choice /M "آیا فایل دلتا تولید شود (state به‌روزرسانی می‌شود)"
if errorlevel 2 goto menu
set "TARGET_SRV="
set /p "TARGET_SRV=آدرس سرور برای آپلود (مثلا %SERVER% یا Enter برای ذخیره فقط محلی): "
if not defined TARGET_SRV (
  "%PY%" -X utf8 "%RET_CONVERTER%" "%WORKBOOK%"
) else (
  set "TARGET_PORT="
  set /p "TARGET_PORT=پورت SSH (Enter = %PORT%): "
  if not defined TARGET_PORT set "TARGET_PORT=%PORT%"
  "%PY%" -X utf8 "%RET_CONVERTER%" "%WORKBOOK%" --upload "%TARGET_SRV%" --key "%KEY%" --port %TARGET_PORT%
)
pause
goto menu

:: --------------------------------------------------------------------
:: [7] اجرای داشبورد محلی (معادل start-dashboard.bat)
:: --------------------------------------------------------------------
:dashboard
echo.
if exist "%LOCALAPPDATA%\hermes\node\node.exe" set "PATH=%LOCALAPPDATA%\hermes\node;%PATH%"
if exist "%USERPROFILE%\.bun\bin\bun.exe" set "PATH=%USERPROFILE%\.bun\bin;%PATH%"
if exist "%ROOT%auth.local.bat" call "%ROOT%auth.local.bat"

if not exist "%ROOT%backend\.venv\Scripts\python.exe" (
  echo [خطا] محیط پایتون بک‌اند یافت نشد: %ROOT%backend\.venv\Scripts\python.exe
  echo دستور زیر را یک بار اجرا کنید: cd /d "%ROOT%backend" ^&^& uv sync
  pause
  goto menu
)

if not exist "%ROOT%frontend\node_modules" (
  echo در حال نصب پکیج‌های فرانت‌اند ^(فقط در اولین اجرا^)...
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
echo داشبورد محلی در مرورگر باز شد.
pause
goto menu
