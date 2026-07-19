@echo off
chcp 65001 >nul
setlocal EnableDelayedExpansion

for %%I in ("%~dp0..") do set "REPO_ROOT=%%~fI"
set "DATA_DIR=%REPO_ROOT%\data"
set "DISPATCH_ROOT=%DATA_DIR%\market-demand\dispatch"
set "WATCHER=%REPO_ROOT%\tools\market-demand-collector-watch-dry-run.cmd"
set "CDP_BROWSER=%REPO_ROOT%\tools\market-demand-open-cdp-browser.cmd"
set "PLATFORM_RUNNER=%REPO_ROOT%\tools\market-demand-run-required-platform-sample.cmd"
set "RUNNER="
set "GENERATED_CMD="
set "SELECTED_PLATFORMS="
set "CHECK_ONLY="
set "NO_PROMPT="

:parse_args
if "%~1"=="" goto args_done
if /I "%~1"=="--check-only" (
  set "CHECK_ONLY=1"
  shift
  goto parse_args
)
if /I "%~1"=="--no-prompt" (
  set "NO_PROMPT=1"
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
echo Usage: market-demand-run-next-required-samples.cmd [--check-only] [--no-prompt] [--runner path-to-99-mediacrawler-runner]
exit /b 1

:args_done
if not defined RUNNER (
  for /f "usebackq delims=" %%I in (`powershell -NoProfile -ExecutionPolicy Bypass -Command "$root = '%DISPATCH_ROOT%'; if (Test-Path $root) { Get-ChildItem -LiteralPath $root -Directory -Filter 'market-demand-collector-dispatch-pack-*' | ForEach-Object { $runner = Join-Path $_.FullName '99-mediacrawler-runner'; $manifest = Join-Path $runner 'manifest.json'; if (Test-Path $manifest) { [pscustomobject]@{ Runner = $runner; Time = (Get-Item $manifest).LastWriteTimeUtc } } } | Sort-Object Time -Descending | Select-Object -First 1 -ExpandProperty Runner }"`) do set "RUNNER=%%I"
)

echo Market-demand next required sample launcher
echo.
echo Repo:    "%REPO_ROOT%"
echo Runner:  "%RUNNER%"
echo Watcher: "%WATCHER%"
echo Browser: "%CDP_BROWSER%"
echo.

if not defined RUNNER (
  echo No MediaCrawler runner found under "%DISPATCH_ROOT%".
  echo Regenerate the collector dispatch pack before continuing.
  if defined CHECK_ONLY exit /b 1
  if not defined NO_PROMPT pause
  exit /b 1
)

for %%I in ("%RUNNER%") do set "RUNNER=%%~fI"
set "GENERATED_CMD=%RUNNER%\00-run-next-required-samples.cmd"

cd /d "%REPO_ROOT%\backend"
echo Step 1/5: verify MediaCrawler command pack.
call npx tsx scripts/verify-market-demand-mediacrawler-command-pack.ts --runner "%RUNNER%"
if errorlevel 1 goto failed

echo.
echo Step 2/5: refresh MediaCrawler output audit.
call npx tsx scripts/audit-market-demand-mediacrawler-output.ts --runner "%RUNNER%"
if errorlevel 1 goto failed

echo.
echo Step 3/5: generate next-required sample command.
call npx tsx scripts/export-market-demand-next-required-samples.ts --runner "%RUNNER%" --command-output "%GENERATED_CMD%"
if errorlevel 1 goto failed

if not exist "%GENERATED_CMD%" (
  echo Missing generated command:
  echo "%GENERATED_CMD%"
  goto failed
)

for /f "usebackq delims=" %%P in (`powershell -NoProfile -ExecutionPolicy Bypass -Command "$dir = Join-Path '%DATA_DIR%' 'market-demand\reports'; $reportPath = Get-ChildItem -LiteralPath $dir -File -Filter 'market-demand-next-required-samples-*.json' | Sort-Object LastWriteTimeUtc -Descending | Select-Object -First 1 -ExpandProperty FullName; if ($reportPath) { $report = Get-Content -LiteralPath $reportPath -Raw -Encoding UTF8 | ConvertFrom-Json; $report.platforms | Where-Object { $_.selected } | ForEach-Object { $_.platform } }"`) do (
  if defined SELECTED_PLATFORMS (
    set "SELECTED_PLATFORMS=!SELECTED_PLATFORMS! %%P"
  ) else (
    set "SELECTED_PLATFORMS=%%P"
  )
)

if not defined SELECTED_PLATFORMS (
  echo.
  echo No selected required platforms were found in:
  echo "%GENERATED_CMD%"
  goto failed
)

if defined CHECK_ONLY (
  echo.
  echo Check-only mode passed. Generated command:
  echo "%GENERATED_CMD%"
  echo Selected platforms: %SELECTED_PLATFORMS%
  echo Each selected platform will run through:
  echo "%PLATFORM_RUNNER%" ^<platform^>
  exit /b 0
)

echo.
echo Step 4/5: open dry-run watcher in a separate terminal.
if defined NO_PROMPT (
  echo No-prompt mode: watcher window will not be opened.
) else (
  start "Market Demand Watcher Dry Run" cmd /k ""%WATCHER%" --runner-dir "%RUNNER%""
)

echo.
echo Step 5/5: open CDP browser and run next required platform samples.
echo Handle normal QR/login/authorization prompts. Do not bypass platform protections.
call "%CDP_BROWSER%"
if errorlevel 1 goto failed
echo.
echo When the platform login QR appears in the browser, scan it promptly with the normal official app.
echo Press any key when you are ready to start.
if not defined NO_PROMPT pause >nul

set "SAMPLE_EXIT=0"
for %%P in (%SELECTED_PLATFORMS%) do (
  echo.
  echo Running next-required sample through the authorization gate for %%P.
  if defined NO_PROMPT (
    call "%PLATFORM_RUNNER%" %%P --runner "%RUNNER%" --no-prompt
  ) else (
    call "%PLATFORM_RUNNER%" %%P --runner "%RUNNER%"
  )
  set "SAMPLE_EXIT=!ERRORLEVEL!"
  if not "!SAMPLE_EXIT!"=="0" (
    echo.
    echo Platform %%P stopped with code !SAMPLE_EXIT!.
    echo Resolve the platform login/verification/output issue before continuing with the next platform.
    goto sample_failed
  )
)

echo.
echo Refreshing audit and cockpit after sample run.
call "%RUNNER%\00-audit-output.cmd"
call "%REPO_ROOT%\tools\market-demand-mediacrawler-run-diagnosis.cmd" --runner "%RUNNER%"
call "%RUNNER%\00-execution-cockpit.cmd"

if not "%SAMPLE_EXIT%"=="0" (
  echo.
  echo Next-required sample run exited with code %SAMPLE_EXIT%.
  echo Record the breakpoint before retrying.
  if not defined NO_PROMPT pause
  exit /b %SAMPLE_EXIT%
)

echo.
echo Next-required sample command finished. Check the watcher window and cockpit for ready/missing status.
if not defined NO_PROMPT pause
endlocal
exit /b 0

:sample_failed
echo.
echo Refreshing audit and cockpit after the stopped platform run.
call "%RUNNER%\00-audit-output.cmd"
call "%REPO_ROOT%\tools\market-demand-mediacrawler-run-diagnosis.cmd" --runner "%RUNNER%"
call "%RUNNER%\00-execution-cockpit.cmd"
if not defined NO_PROMPT pause
exit /b %SAMPLE_EXIT%

:failed
echo.
echo Next-required sample launcher failed. See the error above.
if defined CHECK_ONLY exit /b 1
if not defined NO_PROMPT pause
exit /b 1
