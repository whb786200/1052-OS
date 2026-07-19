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
echo Write mode. Matched files will be normalized into the latest dispatch returns folders.
echo Input: "%INPUT%"
echo DATA_DIR: "%DATA_DIR%"
echo.
call npx tsx scripts/import-market-demand-collector-dispatch-return-folder.ts --folder "%INPUT%" --write
echo.
echo Next: run stage-market-demand-collector-dispatch-returns.ts --dry-run or use the dashboard scan action.
pause
