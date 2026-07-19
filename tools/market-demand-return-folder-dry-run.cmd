@echo off
setlocal

if "%~1"=="" (
  echo Drag a collector export folder, file, or ZIP onto this script.
  echo Or run: %~nx0 "D:\path\to\collector-exports"
  pause
  exit /b 1
)

set "INPUT=%~1"
if not exist "%INPUT%" (
  echo Path not found: "%INPUT%"
  pause
  exit /b 1
)

set "REPO_ROOT=%~dp0.."
set "DATA_DIR=%REPO_ROOT%\data"
cd /d "%REPO_ROOT%\backend"
echo Dry-run only. No returns files will be written.
echo Input: "%INPUT%"
echo DATA_DIR: "%DATA_DIR%"
echo.
call npx tsx scripts/import-market-demand-collector-dispatch-return-folder.ts --folder "%INPUT%"
echo.
echo Review the generated JSON and Markdown report under data\market-demand\reports.
echo If acceptedCount is correct, use market-demand-return-folder-write.cmd.
pause
