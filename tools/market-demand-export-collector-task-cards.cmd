@echo off
setlocal

set "REPO_ROOT=%~dp0.."
set "DATA_DIR=%REPO_ROOT%\data"

cd /d "%REPO_ROOT%\backend"
echo Exporting collector task cards.
echo DATA_DIR: "%DATA_DIR%"
echo.
call npx tsx scripts/export-market-demand-collector-task-cards.ts
pause
