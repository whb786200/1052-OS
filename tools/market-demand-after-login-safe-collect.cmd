@echo off
chcp 65001 >nul
setlocal EnableDelayedExpansion

for %%I in ("%~dp0..") do set "REPO_ROOT=%%~fI"
set "DATA_DIR=%REPO_ROOT%\data"
set "REPORT_DIR=%DATA_DIR%\market-demand\reports"
set "DISPATCH_ROOT=%DATA_DIR%\market-demand\dispatch"
set "RUNNER="
set "CHECK_ONLY="
set "READY_PLATFORMS="
set "BLOCKED_PLATFORMS="
set "SAMPLE_EXIT=0"
set "FAILED_PLATFORMS="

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
echo Usage: market-demand-after-login-safe-collect.cmd [--check-only] [--runner path-to-99-mediacrawler-runner]
exit /b 1

:args_done
if not defined RUNNER (
  for /f "usebackq delims=" %%I in (`powershell -NoProfile -ExecutionPolicy Bypass -Command "$root = '%DISPATCH_ROOT%'; if (Test-Path $root) { Get-ChildItem -LiteralPath $root -Directory -Filter 'market-demand-collector-dispatch-pack-*' | ForEach-Object { $runner = Join-Path $_.FullName '99-mediacrawler-runner'; $manifest = Join-Path $runner 'manifest.json'; if (Test-Path $manifest) { [pscustomobject]@{ Runner = $runner; Time = (Get-Item $manifest).LastWriteTimeUtc } } } | Sort-Object Time -Descending | Select-Object -First 1 -ExpandProperty Runner }"`) do set "RUNNER=%%I"
)

echo Market-demand after-login safe collect
echo.
echo Repo:    "%REPO_ROOT%"
echo Runner:  "%RUNNER%"
echo Reports: "%REPORT_DIR%"
echo.
echo Normal authorization only. This command never bypasses login, CAPTCHA, risk checks, signatures, rate limits, paid permissions, or access controls.
echo.

if not defined RUNNER (
  echo No MediaCrawler runner found under "%DISPATCH_ROOT%".
  exit /b 1
)
for %%I in ("%RUNNER%") do set "RUNNER=%%~fI"

if not exist "%RUNNER%\manifest.json" (
  echo Missing runner manifest:
  echo "%RUNNER%\manifest.json"
  exit /b 1
)

if defined CHECK_ONLY (
  echo Check-only mode. Verifying required helpers.
  call "%REPO_ROOT%\tools\market-demand-login-confirm-and-collect.cmd" --check-only
  if errorlevel 1 exit /b %ERRORLEVEL%
  call "%REPO_ROOT%\tools\market-demand-closeout-after-collection.cmd" --check-only --no-pause --runner "%RUNNER%"
  if errorlevel 1 exit /b %ERRORLEVEL%
  echo Check-only mode passed.
  exit /b 0
)

call "%REPO_ROOT%\tools\market-demand-open-cdp-browser.cmd"
if errorlevel 1 exit /b %ERRORLEVEL%

echo.
echo Step 1/5: refresh authorization and target reports.
call "%REPO_ROOT%\tools\market-demand-platform-auth-status.cmd"
if errorlevel 1 exit /b %ERRORLEVEL%
call "%REPO_ROOT%\tools\market-demand-evidence-snapshot.cmd"
if errorlevel 1 exit /b %ERRORLEVEL%
call "%REPO_ROOT%\tools\market-demand-next-collection-targets.cmd"
if errorlevel 1 exit /b %ERRORLEVEL%

for /f "usebackq delims=" %%P in (`powershell -NoProfile -ExecutionPolicy Bypass -Command "$date=Get-Date -Format 'yyyyMMdd'; $path=Join-Path '%REPORT_DIR%' \"market-demand-next-collection-targets-$date.json\"; if (Test-Path $path) { $report=Get-Content -LiteralPath $path -Raw -Encoding UTF8 | ConvertFrom-Json; $report.nextTargets | Where-Object { $_.authStatus -eq 'cookie-hint-present' -and (($_.diagnosisStatus -notin @('failed-login','failed-risk-verification','failed-qrcode')) -or $_.loginConfirmedAfterFailure) } | ForEach-Object { $_.platform } }"`) do (
  if defined READY_PLATFORMS (
    set "READY_PLATFORMS=!READY_PLATFORMS! %%P"
  ) else (
    set "READY_PLATFORMS=%%P"
  )
)

for /f "usebackq delims=" %%P in (`powershell -NoProfile -ExecutionPolicy Bypass -Command "$date=Get-Date -Format 'yyyyMMdd'; $path=Join-Path '%REPORT_DIR%' \"market-demand-next-collection-targets-$date.json\"; if (Test-Path $path) { $report=Get-Content -LiteralPath $path -Raw -Encoding UTF8 | ConvertFrom-Json; $report.nextTargets | Where-Object { -not ($_.authStatus -eq 'cookie-hint-present' -and (($_.diagnosisStatus -notin @('failed-login','failed-risk-verification','failed-qrcode')) -or $_.loginConfirmedAfterFailure)) } | ForEach-Object { $_.platform } }"`) do (
  if defined BLOCKED_PLATFORMS (
    set "BLOCKED_PLATFORMS=!BLOCKED_PLATFORMS! %%P"
  ) else (
    set "BLOCKED_PLATFORMS=%%P"
  )
)

echo Ready platforms:   %READY_PLATFORMS%
echo Blocked platforms: %BLOCKED_PLATFORMS%

if not defined READY_PLATFORMS (
  echo.
  echo No platform is currently safe to start. Opening official login pages.
  call "%REPO_ROOT%\tools\market-demand-open-platform-login-pages.cmd"
  echo.
  echo Complete normal login in the visible Edge CDP window, then run:
  echo tools\market-demand-confirm-platform-logins.cmd all
  echo tools\market-demand-after-login-safe-collect.cmd
  exit /b 2
)

echo.
echo Step 2/5: refresh next-required sample plan.
call "%REPO_ROOT%\tools\market-demand-run-next-required-samples.cmd" --check-only --runner "%RUNNER%"
if errorlevel 1 exit /b %ERRORLEVEL%

echo.
echo Step 3/5: run ready platform samples only.
for %%P in (%READY_PLATFORMS%) do (
  echo.
  echo Running ready platform %%P.
  call "%REPO_ROOT%\tools\market-demand-run-required-platform-sample.cmd" %%P --runner "%RUNNER%" --no-prompt --skip-preflight --allow-cookie-hint-after-login
  set "SAMPLE_EXIT=!ERRORLEVEL!"
  if not "!SAMPLE_EXIT!"=="0" (
    if defined FAILED_PLATFORMS (
      set "FAILED_PLATFORMS=!FAILED_PLATFORMS! %%P(code !SAMPLE_EXIT!)"
    ) else (
      set "FAILED_PLATFORMS=%%P(code !SAMPLE_EXIT!)"
    )
  )
)

echo.
echo Step 4/5: dry-run closeout after ready sample attempts.
call "%REPO_ROOT%\tools\market-demand-closeout-after-collection.cmd" --no-pause --runner "%RUNNER%"
set "SAMPLE_EXIT=%ERRORLEVEL%"

echo.
echo Step 5/5: refresh next collection targets.
call "%REPO_ROOT%\tools\market-demand-next-collection-targets.cmd"

if defined FAILED_PLATFORMS (
  echo.
  echo Some ready platform samples did not complete: %FAILED_PLATFORMS%
  exit /b 1
)

exit /b %SAMPLE_EXIT%
