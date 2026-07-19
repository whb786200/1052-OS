@echo off
chcp 65001 >nul
setlocal
for %%I in ("%~dp0..") do set "REPO_ROOT=%%~fI"
set "NO_PAUSE="
if /I "%~1"=="--no-pause" (
  set "NO_PAUSE=1"
  shift
)
set "DATA_DIR=%REPO_ROOT%\data"
cd /d "%REPO_ROOT%\backend" || exit /b 1
call npx tsx scripts/export-market-demand-first-sample-workbench.ts %*
set "WORKBENCH_EXIT=%ERRORLEVEL%"
if not defined NO_PAUSE pause
exit /b %WORKBENCH_EXIT%
