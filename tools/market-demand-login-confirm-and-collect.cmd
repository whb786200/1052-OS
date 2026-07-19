@echo off
chcp 65001 >nul
setlocal

for %%I in ("%~dp0..") do set "REPO_ROOT=%%~fI"
set "OPEN_CDP=%REPO_ROOT%\tools\market-demand-open-cdp-browser.cmd"
set "OPEN_LOGIN=%REPO_ROOT%\tools\market-demand-open-platform-login-pages.cmd"
set "CONFIRM_LOGINS=%REPO_ROOT%\tools\market-demand-confirm-platform-logins.cmd"
set "SAMPLE_LOOP=%REPO_ROOT%\tools\market-demand-authorized-sample-loop.cmd"
set "RUNNER="
set "FOREVER="
set "ITERATIONS=1"
set "INTERVAL_SECONDS=300"
set "NO_LOOP="
set "CHECK_ONLY="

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
if /I "%~1"=="--no-loop" (
  set "NO_LOOP=1"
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
echo Usage: market-demand-login-confirm-and-collect.cmd [--check-only] [--runner path] [--iterations n ^| --forever] [--interval seconds] [--no-loop]
exit /b 1

:args_done
if not exist "%OPEN_CDP%" exit /b 1
if not exist "%OPEN_LOGIN%" exit /b 1
if not exist "%CONFIRM_LOGINS%" exit /b 1
if not exist "%SAMPLE_LOOP%" exit /b 1

if defined CHECK_ONLY (
  call "%CONFIRM_LOGINS%" --check-only
  if errorlevel 1 exit /b %ERRORLEVEL%
  echo Check-only mode passed. Login confirmation and collection wizard dependencies are available.
  echo For deep MediaCrawler sample preflight, run tools\market-demand-run-next-required-samples.cmd --check-only.
  exit /b 0
)

echo Market-demand login confirmation and collection wizard
echo.
echo Normal authorization only. Do not bypass login, CAPTCHA, risk checks, signatures, rate limits, paid permissions, or access controls.
echo.

call "%OPEN_CDP%"
if errorlevel 1 exit /b %ERRORLEVEL%

call "%OPEN_LOGIN%"
if errorlevel 1 exit /b %ERRORLEVEL%

echo.
echo Complete normal platform login, QR, app confirmation, or platform verification in the visible Edge window.
echo When finished, press any key here and select the platforms you actually logged into.
pause >nul

call "%CONFIRM_LOGINS%"
if errorlevel 1 exit /b %ERRORLEVEL%

if defined NO_LOOP (
  echo.
  echo Login confirmations recorded. Collection loop was not started because --no-loop was set.
  exit /b 0
)

echo.
echo Starting safe authorized sample loop.
if defined RUNNER (
  if defined FOREVER (
    call "%SAMPLE_LOOP%" --runner "%RUNNER%" --forever --interval "%INTERVAL_SECONDS%" --allow-cookie-hint-after-login
  ) else (
    call "%SAMPLE_LOOP%" --runner "%RUNNER%" --iterations "%ITERATIONS%" --interval "%INTERVAL_SECONDS%" --allow-cookie-hint-after-login
  )
) else (
  if defined FOREVER (
    call "%SAMPLE_LOOP%" --forever --interval "%INTERVAL_SECONDS%" --allow-cookie-hint-after-login
  ) else (
    call "%SAMPLE_LOOP%" --iterations "%ITERATIONS%" --interval "%INTERVAL_SECONDS%" --allow-cookie-hint-after-login
  )
)
exit /b %ERRORLEVEL%
