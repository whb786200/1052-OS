@echo off
chcp 65001 >nul
setlocal

for %%I in ("%~dp0..") do set "REPO_ROOT=%%~fI"
cd /d "%REPO_ROOT%\backend"

call npx tsx scripts/prepare-market-demand-collector-inbox.ts %*
