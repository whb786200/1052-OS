@echo off
chcp 65001 >nul
setlocal

for %%I in ("%~dp0..") do set "REPO_ROOT=%%~fI"
set "DATA_DIR=%REPO_ROOT%\data"
set "INBOX=%DATA_DIR%\market-demand\collector-return-inbox"
set "NO_PAUSE="

:parse_args
if "%~1"=="" goto args_done
if /I "%~1"=="--no-pause" (
  set "NO_PAUSE=1"
  shift
  goto parse_args
)
echo Unknown argument: %~1
echo Usage: market-demand-inbox-closeout-dry-run.cmd [--no-pause]
exit /b 1

:args_done

if not exist "%INBOX%" mkdir "%INBOX%"

cd /d "%REPO_ROOT%\backend"
echo Dry-run closeout. No returns, dropbox, or evidence-store writes will be performed.
echo Inbox:
echo "%INBOX%"
echo DATA_DIR: "%DATA_DIR%"
echo.
call npx tsx scripts/run-market-demand-inbox-closeout.ts --inbox "%INBOX%"
set "EXIT_CODE=%ERRORLEVEL%"
if not "%EXIT_CODE%"=="0" goto finish
call npx tsx scripts/export-market-demand-evidence-snapshot.ts
set "EXIT_CODE=%ERRORLEVEL%"

:finish
if not defined NO_PAUSE pause
exit /b %EXIT_CODE%


