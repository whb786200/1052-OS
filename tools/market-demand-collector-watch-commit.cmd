@echo off
setlocal

set "REPO_ROOT=%~dp0.."
set "DATA_DIR=%REPO_ROOT%\data"
set "INBOX=%DATA_DIR%\market-demand\collector-return-inbox"

if not exist "%INBOX%" mkdir "%INBOX%"

cd /d "%REPO_ROOT%\backend"
echo Market-demand collector watcher: commit mode.
echo Matched authorized returns can update the run ledger, write the dropbox, import ready evidence, and refresh the report.
echo Use only after reviewing the dry-run output.
echo.
echo Inbox: "%INBOX%"
echo DATA_DIR: "%DATA_DIR%"
echo.
call npx tsx scripts/watch-market-demand-collector-inbox.ts --inbox "%INBOX%" --commit-ledger --write-inbox --stage-returns --stage-local-ready --import-ready --generate-report %*
pause
