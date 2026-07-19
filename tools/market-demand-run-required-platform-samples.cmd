@echo off
chcp 65001 >nul
setlocal EnableDelayedExpansion

for %%I in ("%~dp0..") do set "REPO_ROOT=%%~fI"
set "CHECK_ONLY="
set "NO_PROMPT="
set "SKIP_PREFLIGHT="
set "ALLOW_COOKIE_HINT_AFTER_LOGIN="
set "RUNNER="
set "PLATFORMS=weibo xiaohongshu douyin kuaishou"
set "SAMPLE_EXIT=0"
set "SAMPLE_OK=0"
set "SAMPLE_STOPPED=0"
set "SAMPLE_ATTEMPTED=0"
set "STOPPED_PLATFORMS="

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
if /I "%~1"=="--skip-preflight" (
  set "SKIP_PREFLIGHT=1"
  shift
  goto parse_args
)
if /I "%~1"=="--allow-cookie-hint-after-login" (
  set "ALLOW_COOKIE_HINT_AFTER_LOGIN=1"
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
echo Usage: market-demand-run-required-platform-samples.cmd [--check-only] [--no-prompt] [--skip-preflight] [--allow-cookie-hint-after-login] [--runner path-to-99-mediacrawler-runner]
exit /b 1

:args_done

echo Market-demand required platform first-sample runner
echo.
echo Repo: "%REPO_ROOT%"
if defined RUNNER echo Runner: "%RUNNER%"
echo Platforms: %PLATFORMS%
echo.
echo Normal authorization only. Do not bypass login, CAPTCHA, signatures, risk checks, rate limits, paid permissions, or access controls.
echo.

if defined CHECK_ONLY (
  echo Check-only mode. Preflighting next-required samples once.
  if defined RUNNER (
    call "%REPO_ROOT%\tools\market-demand-run-next-required-samples.cmd" --check-only --runner "%RUNNER%"
  ) else (
    call "%REPO_ROOT%\tools\market-demand-run-next-required-samples.cmd" --check-only
  )
  if errorlevel 1 exit /b %ERRORLEVEL%
  echo.
  echo Verifying all required platforms have a selected sample.
  powershell -NoProfile -ExecutionPolicy Bypass -File "%REPO_ROOT%\tools\market-demand-assert-required-platform-samples.ps1"
  if errorlevel 1 exit /b %ERRORLEVEL%
  echo.
  echo Check-only mode passed for all required platforms.
  exit /b 0
)

echo Step 1/5: open CDP browser and official login pages.
if defined NO_PROMPT (
  echo No-prompt mode: login pages will not be opened and no keypress will be requested.
) else (
  call "%REPO_ROOT%\tools\market-demand-open-cdp-browser.cmd"
  if errorlevel 1 exit /b %ERRORLEVEL%

  call "%REPO_ROOT%\tools\market-demand-open-platform-login-pages.cmd"
  if errorlevel 1 exit /b %ERRORLEVEL%

  echo.
  echo Complete normal platform login, QR, app confirmation, or platform verification in the visible Edge window.
  echo Press any key after the four platform login pages are ready.
  pause >nul
)

echo.
echo Step 2/5: refresh authorization, diagnosis, and evidence snapshot.
call "%REPO_ROOT%\tools\market-demand-platform-auth-status.cmd"
if errorlevel 1 exit /b %ERRORLEVEL%

call "%REPO_ROOT%\tools\market-demand-mediacrawler-run-diagnosis.cmd"
if errorlevel 1 exit /b %ERRORLEVEL%

call "%REPO_ROOT%\tools\market-demand-evidence-snapshot.cmd"
if errorlevel 1 exit /b %ERRORLEVEL%

echo.
echo Step 3/5: preflight next-required sample commands.
if defined SKIP_PREFLIGHT (
  echo Using existing next-required sample plan.
) else (
  if defined RUNNER (
    call "%REPO_ROOT%\tools\market-demand-run-next-required-samples.cmd" --check-only --runner "%RUNNER%"
  ) else (
    call "%REPO_ROOT%\tools\market-demand-run-next-required-samples.cmd" --check-only
  )
  if errorlevel 1 exit /b %ERRORLEVEL%
)

echo.
echo Step 4/5: run one next-required sample per platform.
echo Each platform runner will re-check authorization before it runs the seed.
if defined NO_PROMPT echo No-prompt mode: unauthorized or failed platforms will be recorded and the next platform will be tried.
for %%P in (%PLATFORMS%) do (
  echo.
  set "SKIP_PLATFORM="
  set "SAMPLE_EXIT=0"
  if defined NO_PROMPT (
    echo Checking authorization gate for %%P.
    if defined ALLOW_COOKIE_HINT_AFTER_LOGIN (
      powershell -NoProfile -ExecutionPolicy Bypass -File "%REPO_ROOT%\tools\market-demand-platform-auth-gate.ps1" -Platform "%%P" -AllowCookieHintAfterPrompt
    ) else (
      powershell -NoProfile -ExecutionPolicy Bypass -File "%REPO_ROOT%\tools\market-demand-platform-auth-gate.ps1" -Platform "%%P"
    )
    set "SAMPLE_EXIT=!ERRORLEVEL!"
    if not "!SAMPLE_EXIT!"=="0" (
      set "SKIP_PLATFORM=1"
      set /a SAMPLE_STOPPED+=1
      if defined STOPPED_PLATFORMS (
        set "STOPPED_PLATFORMS=!STOPPED_PLATFORMS! %%P(code !SAMPLE_EXIT!)"
      ) else (
        set "STOPPED_PLATFORMS=%%P(code !SAMPLE_EXIT!)"
      )
      echo Platform %%P is not authorized in no-prompt mode ^(code !SAMPLE_EXIT!^). Skipping.
    )
  )
  if "!SKIP_PLATFORM!"=="" (
    echo Running required sample for %%P
    set /a SAMPLE_ATTEMPTED+=1
    if defined RUNNER (
      if defined NO_PROMPT (
        if defined ALLOW_COOKIE_HINT_AFTER_LOGIN (
          call "%REPO_ROOT%\tools\market-demand-run-required-platform-sample.cmd" %%P --runner "%RUNNER%" --no-prompt --skip-preflight --allow-cookie-hint-after-login
        ) else (
          call "%REPO_ROOT%\tools\market-demand-run-required-platform-sample.cmd" %%P --runner "%RUNNER%" --no-prompt --skip-preflight
        )
      ) else (
        call "%REPO_ROOT%\tools\market-demand-run-required-platform-sample.cmd" %%P --runner "%RUNNER%" --skip-preflight
      )
    ) else (
      if defined NO_PROMPT (
        if defined ALLOW_COOKIE_HINT_AFTER_LOGIN (
          call "%REPO_ROOT%\tools\market-demand-run-required-platform-sample.cmd" %%P --no-prompt --skip-preflight --allow-cookie-hint-after-login
        ) else (
          call "%REPO_ROOT%\tools\market-demand-run-required-platform-sample.cmd" %%P --no-prompt --skip-preflight
        )
      ) else (
        call "%REPO_ROOT%\tools\market-demand-run-required-platform-sample.cmd" %%P --skip-preflight
      )
    )
    set "SAMPLE_EXIT=!ERRORLEVEL!"
    if not "!SAMPLE_EXIT!"=="0" (
      if defined NO_PROMPT (
        set /a SAMPLE_STOPPED+=1
        if defined STOPPED_PLATFORMS (
          set "STOPPED_PLATFORMS=!STOPPED_PLATFORMS! %%P(code !SAMPLE_EXIT!)"
        ) else (
          set "STOPPED_PLATFORMS=%%P(code !SAMPLE_EXIT!)"
        )
        echo Platform %%P did not complete in no-prompt mode ^(code !SAMPLE_EXIT!^). Continuing.
      ) else (
        exit /b !SAMPLE_EXIT!
      )
    ) else (
      set /a SAMPLE_OK+=1
    )
  )
)

echo.
if "!SAMPLE_ATTEMPTED!"=="0" (
  echo Step 5/5: no seed was started; skipping final MediaCrawler output audit.
) else (
  echo Step 5/5: refresh final audits.
  call "%REPO_ROOT%\tools\market-demand-mediacrawler-output-audit.cmd"
  if errorlevel 1 exit /b %ERRORLEVEL%

  call "%REPO_ROOT%\tools\market-demand-mediacrawler-run-diagnosis.cmd"
  if errorlevel 1 exit /b %ERRORLEVEL%

  call "%REPO_ROOT%\tools\market-demand-platform-auth-status.cmd"
  if errorlevel 1 exit /b %ERRORLEVEL%

  call "%REPO_ROOT%\tools\market-demand-evidence-snapshot.cmd"
  if errorlevel 1 exit /b %ERRORLEVEL%
)

echo.
echo Required platform first-sample run finished. Review the evidence snapshot before generating the customer-demand report.
echo Completed platforms: !SAMPLE_OK!
echo Attempted platforms: !SAMPLE_ATTEMPTED!
if defined STOPPED_PLATFORMS (
  echo Stopped platforms: !STOPPED_PLATFORMS!
  exit /b 1
)
exit /b 0
