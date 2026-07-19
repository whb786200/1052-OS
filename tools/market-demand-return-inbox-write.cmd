@echo off
setlocal

set "REPO_ROOT=%~dp0.."
set "DATA_DIR=%REPO_ROOT%\data"
set "INBOX=%DATA_DIR%\market-demand\collector-return-inbox"

if not exist "%INBOX%" mkdir "%INBOX%"

cd /d "%REPO_ROOT%\backend"
echo Write mode. Matched files will be normalized into the latest dispatch returns folders.
echo Inbox:
echo "%INBOX%"
echo DATA_DIR: "%DATA_DIR%"
echo.
call npx tsx scripts/import-market-demand-collector-dispatch-return-folder.ts --folder "%INBOX%" --write
echo.
echo Return staging dry-run:
call npx tsx scripts/stage-market-demand-collector-dispatch-returns.ts --dry-run
echo.
echo Next: if ready is greater than 0, use the dashboard scan/import action or run the closeout pipeline.
pause
