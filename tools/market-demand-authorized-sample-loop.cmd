@echo off
chcp 65001 >nul
setlocal EnableDelayedExpansion

for %%I in ("%~dp0..") do set "REPO_ROOT=%%~fI"
set "RUNNER="
set "ITERATIONS=1"
set "INTERVAL_SECONDS=300"
set "FOREVER="
set "CHECK_ONLY="
set "OPEN_LOGIN_PAGES="
set "ALLOW_COOKIE_HINT_AFTER_LOGIN="
set "ROUND=1"
set "LAST_SAMPLE_EXIT=0"

:parse_args
if "%~1"=="" goto args_done
if /I "%~1"=="--check-only" (
  set "CHECK_ONLY=1"
  shift
  goto parse_args
)
if /I "%~1"=="--forever" (
  set "FOREVER=1"
  shift
  goto parse_args
)
if /I "%~1"=="--open-login-pages" (
  set "OPEN_LOGIN_PAGES=1"
  shift
  goto parse_args
)
if /I "%~1"=="--allow-cookie-hint-after-login" (
  set "ALLOW_COOKIE_HINT_AFTER_LOGIN=1"
  shift
  goto parse_args
)
if /I "%~1"=="--iterations" (
  set "ITERATIONS=%~2"
  shift
  shift
  goto parse_args
)
if /I "%~1"=="--interval" (
  set "INTERVAL_SECONDS=%~2"
  shift
  shift
  goto parse_args
)
if /I "%~1"=="--interval-seconds" (
  set "INTERVAL_SECONDS=%~2"
  shift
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
echo Usage: market-demand-authorized-sample-loop.cmd [--check-only] [--open-login-pages] [--allow-cookie-hint-after-login] [--iterations n ^| --forever] [--interval seconds] [--runner path-to-99-mediacrawler-runner]
exit /b 1

:args_done
echo Market-demand authorized sample loop
echo.
echo Repo: "%REPO_ROOT%"
if defined RUNNER echo Runner: "%RUNNER%"
if defined FOREVER (
  echo Iterations: forever
) else (
  echo Iterations: %ITERATIONS%
)
echo Interval seconds: %INTERVAL_SECONDS%
echo.
echo Normal authorization only. This loop uses no-prompt launchers and will not bypass login, CAPTCHA, risk checks, signatures, rate limits, paid permissions, or access controls.
echo.

if defined CHECK_ONLY (
  echo Check-only mode. Verifying next-required platform samples.
  if defined RUNNER (
    call "%REPO_ROOT%\tools\market-demand-run-required-platform-samples.cmd" --check-only --runner "%RUNNER%"
  ) else (
    call "%REPO_ROOT%\tools\market-demand-run-required-platform-samples.cmd" --check-only
  )
  exit /b %ERRORLEVEL%
)

call "%REPO_ROOT%\tools\market-demand-open-cdp-browser.cmd"
if errorlevel 1 exit /b %ERRORLEVEL%

if defined OPEN_LOGIN_PAGES (
  echo Opening official platform login pages once for normal login/QR/app confirmation.
  call "%REPO_ROOT%\tools\market-demand-open-platform-login-pages.cmd"
  if errorlevel 1 exit /b %ERRORLEVEL%
  echo.
  echo After completing normal platform login, record confirmations for the platforms you actually logged into:
  echo tools\market-demand-confirm-platform-logins.cmd
)

:loop_start
echo.
echo ===== Market-demand authorized sample loop round !ROUND! =====
if defined RUNNER (
  if defined ALLOW_COOKIE_HINT_AFTER_LOGIN (
    call "%REPO_ROOT%\tools\market-demand-run-required-platform-samples.cmd" --no-prompt --skip-preflight --allow-cookie-hint-after-login --runner "%RUNNER%"
  ) else (
    call "%REPO_ROOT%\tools\market-demand-run-required-platform-samples.cmd" --no-prompt --skip-preflight --runner "%RUNNER%"
  )
) else (
  if defined ALLOW_COOKIE_HINT_AFTER_LOGIN (
    call "%REPO_ROOT%\tools\market-demand-run-required-platform-samples.cmd" --no-prompt --skip-preflight --allow-cookie-hint-after-login
  ) else (
    call "%REPO_ROOT%\tools\market-demand-run-required-platform-samples.cmd" --no-prompt --skip-preflight
  )
)
set "LAST_SAMPLE_EXIT=!ERRORLEVEL!"

echo.
echo Refreshing closeout dry-run and evidence snapshot.
call "%REPO_ROOT%\tools\market-demand-inbox-closeout-dry-run.cmd" --no-pause
call :print_closeout_summary
call "%REPO_ROOT%\tools\market-demand-evidence-snapshot.cmd"

for /f "usebackq delims=" %%S in (`powershell -NoProfile -ExecutionPolicy Bypass -Command "$date=Get-Date -Format 'yyyyMMdd'; $path=Join-Path '%REPO_ROOT%' \"data\market-demand\reports\market-demand-evidence-snapshot-$date.json\"; if (Test-Path $path) { $s=Get-Content -LiteralPath $path -Raw -Encoding UTF8 | ConvertFrom-Json; if ($s.status.complete) { 'complete' } else { 'incomplete' } } else { 'missing' }"`) do set "COMPLETION_STATUS=%%S"

echo Completion status: !COMPLETION_STATUS!
if /I "!COMPLETION_STATUS!"=="complete" (
  echo Required evidence gates are complete.
  exit /b 0
)

if not defined FOREVER (
  if !ROUND! GEQ %ITERATIONS% (
    echo Loop finished before evidence gates completed.
    exit /b !LAST_SAMPLE_EXIT!
  )
)

set /a ROUND+=1
echo Waiting %INTERVAL_SECONDS% seconds before next safe authorization check.
timeout /t %INTERVAL_SECONDS% /nobreak >nul
goto loop_start

:print_closeout_summary
powershell -NoProfile -ExecutionPolicy Bypass -Command "& '%REPO_ROOT%\tools\market-demand-print-closeout-summary.ps1' -RepoRoot '%REPO_ROOT%'"
exit /b 0
