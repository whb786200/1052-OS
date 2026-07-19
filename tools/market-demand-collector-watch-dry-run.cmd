@echo off
setlocal

set "REPO_ROOT=%~dp0.."
set "DATA_DIR=%REPO_ROOT%\data"
set "INBOX=%DATA_DIR%\market-demand\collector-return-inbox"

if not exist "%INBOX%" mkdir "%INBOX%"

cd /d "%REPO_ROOT%\backend"
echo Market-demand collector watcher: dry-run mode.
echo It watches authorized collector returns and MediaCrawler output, then refreshes audits and cockpit reports.
echo No inbox, ledger, evidence-store, or report writes will be committed.
echo.
echo Inbox: "%INBOX%"
echo DATA_DIR: "%DATA_DIR%"
echo.
call npx tsx scripts/watch-market-demand-collector-inbox.ts --inbox "%INBOX%" %*
pause
