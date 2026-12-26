@echo off
setlocal
chcp 65001 >nul

set "ROOT=%~dp0"
set "CONVERTER=%ROOT%tools\convert_customer\convert_customer.py"
set "DEFAULT_WB=%ROOT%اطلاعات کامل مشتریان.xlsx"

if not "%~1"=="" (
  set "WORKBOOK=%~f1"
) else (
  set "WORKBOOK=%DEFAULT_WB%"
)

echo ====================================================================
echo      عملیات تبدیل و بارگزاری فایل اطلاعات مشتریان روی سرور
echo ====================================================================
echo.

if not exist "%WORKBOOK%" (
  echo [خطا] فایل اکسل مشتریان یافت نشد:
  echo "%WORKBOOK%"
  echo.
  echo لطفا فایل "اطلاعات کامل مشتریان.xlsx" را در کنار این فایل قرار دهید یا مسیر آن را وارد کنید:
  set /p WORKBOOK="مسیر فایل اکسل مشتریان: "
  if not exist "%WORKBOOK%" (
    echo [خطا] فایل مشخص‌شده وجود ندارد. عملیات متوقف شد.
    pause
    exit /b 1
  )
)

echo در حال اعتبارسنجی و خواندن اطلاعات از:
echo "%WORKBOOK%"
echo.

python "%CONVERTER%" "%WORKBOOK%" --check
if errorlevel 1 (
  echo.
  echo [خطا] اعتبارسنجی فایل اکسل با خطا مواجه شد.
  pause
  exit /b 1
)

echo.
echo در حال تبدیل به فرمت سریع TSV برای پایگاه داده...
python "%CONVERTER%" "%WORKBOOK%"
if errorlevel 1 (
  echo.
  echo [خطا] تبدیل فایل با خطا مواجه شد.
  pause
  exit /b 1
)

echo.
echo آیا مایل به بارگزاری اطلاعات روی سرور اصلی هستید؟
if not defined SR_DEPLOY_HOST set "SR_DEPLOY_HOST=sr-prod"
choice /M "آپلود روی سرور اصلی (%SR_DEPLOY_HOST%)"
if errorlevel 2 (
  echo تبدیل فقط به صورت محلی انجام شد و فایل customer.tsv در پوشه data/raw ذخیره گردید.
  goto end
)

set "SERVER=%SR_DEPLOY_HOST%"
set "PORT=2222"
set "KEY=%USERPROFILE%\.ssh\sr_deploy"

echo.
echo در حال آپلود و اعمال تغییرات روی دیتابیس سرور...
python "%CONVERTER%" "%WORKBOOK%" --upload "%SERVER%" --port %PORT% --key "%KEY%"
if errorlevel 1 (
  echo.
  echo [خطا] بارگزاری روی سرور با خطا مواجه شد.
  pause
  exit /b 1
)

echo.
echo ====================================================================
echo [موفقیت] اطلاعات کامل مشتریان با موفقیت روی سرور بارگزاری و اعمال شد.
echo ====================================================================

:end
echo.
pause
