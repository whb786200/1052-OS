@echo off
chcp 65001 >nul
setlocal

for %%I in ("%~dp0..") do set "REPO_ROOT=%%~fI"
set "DATA_DIR=%REPO_ROOT%\data"
set "DISPATCH_ROOT=%DATA_DIR%\market-demand\dispatch"
set "RUNNER="
set "WATCHER=%REPO_ROOT%\tools\market-demand-collector-watch-dry-run.cmd"
set "REQUIRED_PLATFORM_SAMPLES=%REPO_ROOT%\tools\market-demand-run-required-platform-samples.cmd"
set "CHECK_ONLY="

:parse_args
if "%~1"=="" goto args_done
if /I "%~1"=="--check-only" (
  set "CHECK_ONLY=1"
  shift
  goto parse_args
)
if /I "%~1"=="--runner" (
  set "RUNNER=%~2"
  shift
  shift
  goto parse_args
)
echo Unknown argument: %~1
echo Usage: market-demand-run-first-sample.cmd [--check-only] [--runner path-to-99-mediacrawler-runner]
exit /b 1

:args_done
if not defined RUNNER (
  for /f "usebackq delims=" %%I in (`powershell -NoProfile -ExecutionPolicy Bypass -Command "$root = '%DISPATCH_ROOT%'; if (Test-Path $root) { Get-ChildItem -LiteralPath $root -Directory -Filter 'market-demand-collector-dispatch-pack-*' | ForEach-Object { $runner = Join-Path $_.FullName '99-mediacrawler-runner'; $manifest = Join-Path $runner 'manifest.json'; if (Test-Path $manifest) { [pscustomobject]@{ Runner = $runner; Time = (Get-Item $manifest).LastWriteTimeUtc } } } | Sort-Object Time -Descending | Select-Object -First 1 -ExpandProperty Runner }"`) do set "RUNNER=%%I"
)

echo Market-demand first-sample collection launcher
echo.
echo Repo:    "%REPO_ROOT%"
echo Runner:  "%RUNNER%"
echo Watcher: "%WATCHER%"
echo.

if not defined RUNNER (
  echo No MediaCrawler runner found under "%DISPATCH_ROOT%".
  echo Regenerate the collector dispatch pack before continuing.
  if defined CHECK_ONLY exit /b 1
  pause
  exit /b 1
)

for %%I in ("%RUNNER%") do set "RUNNER=%%~fI"

if not exist "%RUNNER%\00-run-first-sample.cmd" (
  echo Missing first-sample command:
  echo "%RUNNER%\00-run-first-sample.cmd"
  echo Regenerate the MediaCrawler command pack before continuing.
  if defined CHECK_ONLY exit /b 1
  pause
  exit /b 1
)

if not exist "%WATCHER%" (
  echo Missing watcher command:
  echo "%WATCHER%"
  if defined CHECK_ONLY exit /b 1
  pause
  exit /b 1
)

if not exist "%REQUIRED_PLATFORM_SAMPLES%" (
  echo Missing required-platform launcher:
  echo "%REQUIRED_PLATFORM_SAMPLES%"
  if defined CHECK_ONLY exit /b 1
  pause
  exit /b 1
)

cd /d "%REPO_ROOT%\backend"
echo Step 1/4: verify MediaCrawler command pack.
call npx tsx scripts/verify-market-demand-mediacrawler-command-pack.ts --runner "%RUNNER%"
if errorlevel 1 (
  echo.
  echo Command verification failed. Fix the command pack before collecting.
  if defined CHECK_ONLY exit /b 1
  pause
  exit /b 1
)

if defined CHECK_ONLY (
  echo.
  echo Verifying required-platform authorization-gated launchers.
  call "%REQUIRED_PLATFORM_SAMPLES%" --check-only --runner "%RUNNER%"
  if errorlevel 1 exit /b %ERRORLEVEL%
  echo.
  echo Check-only mode passed. First-sample launcher is ready.
  exit /b 0
)

echo.
echo Step 2/4: open dry-run watcher in a separate terminal.
start "Market Demand Watcher Dry Run" cmd /k ""%WATCHER%""

echo.
echo Step 3/4: run one authorization-gated sample per required platform.
echo The per-platform launcher will stop before each seed if login or verification is not ready.

call "%REQUIRED_PLATFORM_SAMPLES%" --runner "%RUNNER%"
set "SAMPLE_EXIT=%ERRORLEVEL%"

echo.
echo Step 4/4: refresh local audit and cockpit.
call "%RUNNER%\00-audit-output.cmd"
call "%RUNNER%\00-execution-cockpit.cmd"

echo.
if not "%SAMPLE_EXIT%"=="0" (
  echo First-sample run exited with code %SAMPLE_EXIT%.
  echo Keep the watcher window open and use the run ledger to record the breakpoint before retrying.
  pause
  exit /b %SAMPLE_EXIT%
)

echo First-sample command finished. Check the watcher window and Market Demand cockpit for ready/missing status.
pause
endlocal
