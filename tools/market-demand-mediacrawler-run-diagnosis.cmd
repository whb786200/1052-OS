@echo off
setlocal
set "REPO_ROOT=%~dp0.."
cd /d "%REPO_ROOT%\backend"
call npx tsx scripts/diagnose-market-demand-mediacrawler-runs.ts %*
