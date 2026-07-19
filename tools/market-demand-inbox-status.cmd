@echo off
chcp 65001 >nul
setlocal

for %%I in ("%~dp0..") do set "REPO_ROOT=%%~fI"
set "DATA_DIR=%REPO_ROOT%\data"
set "INBOX=%DATA_DIR%\market-demand\collector-return-inbox"
set "REPORT_DIR=%DATA_DIR%\market-demand\reports"

:parse_args
if "%~1"=="" goto args_done
if /I "%~1"=="--inbox" (
  set "INBOX=%~2"
  shift
  shift
  goto parse_args
)
if /I "%~1"=="--output-dir" (
  set "REPORT_DIR=%~2"
  shift
  shift
  goto parse_args
)
echo Unknown argument: %~1
echo Usage: market-demand-inbox-status.cmd [--inbox path] [--output-dir path]
exit /b 1

:args_done
if not exist "%INBOX%" mkdir "%INBOX%"
if not exist "%REPORT_DIR%" mkdir "%REPORT_DIR%"

cd /d "%REPO_ROOT%\backend"
echo Exporting market-demand inbox status.
call npx tsx scripts/export-market-demand-inbox-status.ts --inbox "%INBOX%" --output-dir "%REPORT_DIR%"
set "STATUS_EXIT=%ERRORLEVEL%"

endlocal & exit /b %STATUS_EXIT%
