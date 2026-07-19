@echo off
chcp 65001 >nul
setlocal

for %%I in ("%~dp0..") do set "REPO_ROOT=%%~fI"
set "LIMIT=10"

:parse_args
if "%~1"=="" goto args_done
if /I "%~1"=="--limit-per-platform" (
  set "LIMIT=%~2"
  shift
  shift
  goto parse_args
)
echo Unknown argument: %~1
echo Usage: market-demand-public-hotspot-snapshot.cmd [--limit-per-platform number]
exit /b 1

:args_done
cd /d "%REPO_ROOT%\backend"
echo Refreshing market-demand public hotspot snapshot.
call npx tsx scripts/export-market-demand-public-hotspot-snapshot.ts --limit-per-platform "%LIMIT%"
set "SNAPSHOT_EXIT=%ERRORLEVEL%"

endlocal & exit /b %SNAPSHOT_EXIT%
