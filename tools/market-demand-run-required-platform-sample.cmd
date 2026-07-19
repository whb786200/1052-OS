@echo off
chcp 65001 >nul
setlocal

for %%I in ("%~dp0..") do set "REPO_ROOT=%%~fI"
set "PLATFORM="
set "DATA_DIR=%REPO_ROOT%\data"
set "DISPATCH_ROOT=%DATA_DIR%\market-demand\dispatch"
set "CDP_BROWSER=%REPO_ROOT%\tools\market-demand-open-cdp-browser.cmd"
set "LOGIN_PAGES=%REPO_ROOT%\tools\market-demand-open-platform-login-pages.cmd"
set "AUTH_STATUS=%REPO_ROOT%\tools\market-demand-platform-auth-status.cmd"
set "AUTH_GATE=%REPO_ROOT%\tools\market-demand-platform-auth-gate.ps1"
set "RUNNER="
set "GENERATED_CMD="
set "COMMAND_FILE="
set "CHECK_ONLY="
set "NO_PROMPT="
set "SKIP_PREFLIGHT="
set "ALLOW_COOKIE_HINT_AFTER_LOGIN="
set "AUTH_GATE_EXIT="
set "AUTH_PROMPTED="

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
if not defined PLATFORM (
  set "PLATFORM=%~1"
  shift
  goto parse_args
)
echo Unknown argument: %~1
echo Usage: market-demand-run-required-platform-sample.cmd ^<weibo^|xiaohongshu^|douyin^|kuaishou^> [--check-only] [--no-prompt] [--skip-preflight] [--allow-cookie-hint-after-login] [--runner path-to-99-mediacrawler-runner]
exit /b 1

:args_done
if "%PLATFORM%"=="" (
  echo Usage: market-demand-run-required-platform-sample.cmd ^<weibo^|xiaohongshu^|douyin^|kuaishou^> [--check-only] [--no-prompt] [--skip-preflight] [--allow-cookie-hint-after-login] [--runner path-to-99-mediacrawler-runner]
  exit /b 1
)

if /I "%PLATFORM%"=="wb" set "PLATFORM=weibo"
if /I "%PLATFORM%"=="xhs" set "PLATFORM=xiaohongshu"
if /I "%PLATFORM%"=="dy" set "PLATFORM=douyin"
if /I "%PLATFORM%"=="ks" set "PLATFORM=kuaishou"

if /I not "%PLATFORM%"=="weibo" if /I not "%PLATFORM%"=="xiaohongshu" if /I not "%PLATFORM%"=="douyin" if /I not "%PLATFORM%"=="kuaishou" (
  echo Invalid platform "%PLATFORM%".
  echo Valid platforms: weibo, xiaohongshu, douyin, kuaishou.
  exit /b 1
)

if not defined RUNNER (
  for /f "usebackq delims=" %%I in (`powershell -NoProfile -ExecutionPolicy Bypass -Command "$root = '%DISPATCH_ROOT%'; if (Test-Path $root) { Get-ChildItem -LiteralPath $root -Directory -Filter 'market-demand-collector-dispatch-pack-*' | ForEach-Object { $runner = Join-Path $_.FullName '99-mediacrawler-runner'; $manifest = Join-Path $runner 'manifest.json'; if (Test-Path $manifest) { [pscustomobject]@{ Runner = $runner; Time = (Get-Item $manifest).LastWriteTimeUtc } } } | Sort-Object Time -Descending | Select-Object -First 1 -ExpandProperty Runner }"`) do set "RUNNER=%%I"
)

if not defined RUNNER (
  echo No MediaCrawler runner found under "%DISPATCH_ROOT%".
  echo Regenerate the collector dispatch pack before continuing.
  exit /b 1
)

for %%I in ("%RUNNER%") do set "RUNNER=%%~fI"
set "GENERATED_CMD=%RUNNER%\00-run-next-required-samples.cmd"

if defined SKIP_PREFLIGHT (
  echo Using existing next-required sample plan.
) else (
  call "%REPO_ROOT%\tools\market-demand-run-next-required-samples.cmd" --check-only --runner "%RUNNER%"
  if errorlevel 1 exit /b %ERRORLEVEL%
)

if not exist "%GENERATED_CMD%" (
  echo Missing generated command:
  echo "%GENERATED_CMD%"
  exit /b 1
)

for /f "usebackq delims=" %%I in (`powershell -NoProfile -ExecutionPolicy Bypass -File "%REPO_ROOT%\tools\market-demand-select-required-platform-command.ps1" -GeneratedCommand "%GENERATED_CMD%" -Platform "%PLATFORM%"`) do set "COMMAND_FILE=%%I"

if not defined COMMAND_FILE (
  echo No next-required command found for platform "%PLATFORM%".
  echo Valid platforms: weibo, xiaohongshu, douyin, kuaishou.
  exit /b 1
)

if not exist "%COMMAND_FILE%" (
  echo Command file does not exist:
  echo "%COMMAND_FILE%"
  exit /b 1
)

echo Running one next-required sample for %PLATFORM%.
echo Command: "%COMMAND_FILE%"
echo.
echo Normal authorization only. Do not bypass login, CAPTCHA, signatures, rate limits, paid permissions, or access controls.
echo.

if defined CHECK_ONLY (
  echo Check-only mode passed.
  exit /b 0
)

call "%CDP_BROWSER%"
if errorlevel 1 exit /b %ERRORLEVEL%

echo.
echo Refreshing platform authorization status.
call "%AUTH_STATUS%"
if errorlevel 1 exit /b %ERRORLEVEL%
call "%REPO_ROOT%\tools\market-demand-evidence-snapshot.cmd"
if errorlevel 1 exit /b %ERRORLEVEL%

if defined ALLOW_COOKIE_HINT_AFTER_LOGIN (
  powershell -NoProfile -ExecutionPolicy Bypass -File "%AUTH_GATE%" -Platform "%PLATFORM%" -AllowCookieHintAfterPrompt
) else (
  powershell -NoProfile -ExecutionPolicy Bypass -File "%AUTH_GATE%" -Platform "%PLATFORM%"
)
set "AUTH_GATE_EXIT=%ERRORLEVEL%"

if not "%AUTH_GATE_EXIT%"=="0" (
  if defined NO_PROMPT (
    echo.
    echo Authorization gate is not clean for %PLATFORM% ^(code %AUTH_GATE_EXIT%^).
    echo No-prompt mode is enabled, so the MediaCrawler seed will not be started.
    exit /b %AUTH_GATE_EXIT%
  )
  echo.
  echo Authorization gate is not clean for %PLATFORM% ^(code %AUTH_GATE_EXIT%^).
  echo Opening official platform login page. Complete only normal login, QR, app confirmation, or platform verification.
  call "%LOGIN_PAGES%" "%PLATFORM%"
  if errorlevel 1 exit /b %ERRORLEVEL%
  echo.
  echo Press any key after normal platform login/authorization is complete in the visible Edge window.
  pause >nul
  set "AUTH_PROMPTED=1"
  echo.
  echo Rechecking platform authorization status.
  call "%AUTH_STATUS%"
  if errorlevel 1 exit /b %ERRORLEVEL%
  call "%REPO_ROOT%\tools\market-demand-evidence-snapshot.cmd"
  if errorlevel 1 exit /b %ERRORLEVEL%
  powershell -NoProfile -ExecutionPolicy Bypass -File "%AUTH_GATE%" -Platform "%PLATFORM%" -AllowCookieHintAfterPrompt -PromptWasShown
  if errorlevel 1 (
    echo Authorization gate is still not satisfied. Stop before running the MediaCrawler seed.
    exit /b %ERRORLEVEL%
  )
)

echo.
echo Use the visible Edge window to complete normal platform login or QR authorization if the seed prompts for it.
echo Keep this terminal open until the command finishes.
echo.
if not defined AUTH_PROMPTED if not defined NO_PROMPT pause

call "%COMMAND_FILE%"
set "SAMPLE_EXIT=%ERRORLEVEL%"

echo.
echo Refreshing MediaCrawler output audit.
call "%REPO_ROOT%\tools\market-demand-mediacrawler-output-audit.cmd" --runner "%RUNNER%"

echo.
echo Refreshing evidence snapshot.
call "%REPO_ROOT%\tools\market-demand-evidence-snapshot.cmd"

echo.
echo Refreshing MediaCrawler run diagnosis.
call "%REPO_ROOT%\tools\market-demand-mediacrawler-run-diagnosis.cmd" --runner "%RUNNER%"

exit /b %SAMPLE_EXIT%
