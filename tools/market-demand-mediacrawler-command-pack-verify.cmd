@echo off
setlocal
set "REPO_ROOT=%~dp0.."
set "DATA_DIR=%REPO_ROOT%\data"
cd /d "%REPO_ROOT%\backend"
call npx tsx scripts/verify-market-demand-mediacrawler-command-pack.ts %*
pause
