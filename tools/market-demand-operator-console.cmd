@echo off
chcp 65001 >nul
setlocal

for %%I in ("%~dp0..") do set "REPO_ROOT=%%~fI"
set "DATA_DIR=%REPO_ROOT%\data"
set "REPORT_DIR=%DATA_DIR%\market-demand\reports"
set "DISPATCH_ROOT=%DATA_DIR%\market-demand\dispatch"
set "INBOX=%DATA_DIR%\market-demand\collector-return-inbox"
set "WATCHER=%REPO_ROOT%\tools\market-demand-collector-watch-dry-run.cmd"
set "COMMIT_WATCHER=%REPO_ROOT%\tools\market-demand-collector-watch-commit.cmd"
set "FIRST_SAMPLE=%REPO_ROOT%\tools\market-demand-run-first-sample.cmd"
set "NEXT_SAMPLE=%REPO_ROOT%\tools\market-demand-run-next-required-samples.cmd"
set "SAMPLE_LOOP=%REPO_ROOT%\tools\market-demand-authorized-sample-loop.cmd"
set "CONFIRM_LOGINS=%REPO_ROOT%\tools\market-demand-confirm-platform-logins.cmd"
set "LOGIN_CONFIRM_COLLECT=%REPO_ROOT%\tools\market-demand-login-confirm-and-collect.cmd"
set "AFTER_LOGIN_SAFE_COLLECT=%REPO_ROOT%\tools\market-demand-after-login-safe-collect.cmd"
set "AFTER_EXPORT=%REPO_ROOT%\tools\market-demand-after-export.cmd"
set "NEXT_TARGETS=%REPO_ROOT%\tools\market-demand-next-collection-targets.cmd"
set "CLOSEOUT=%REPO_ROOT%\tools\market-demand-closeout-after-collection.cmd"
set "MARKET_URL=http://localhost:10052/market-demand"
set "RUNNER="
set "WORKBENCH_REPORT="
set "NEXT_TARGET_REPORT="
set "TEMPLATE_DIR="
set "CHECK_ONLY="

:parse_args
if "%~1"=="" goto args_done
if /I "%~1"=="--check-only" (
  set "CHECK_ONLY=1"
  shift
  goto parse_args
)
echo Unknown argument: %~1
echo Usage: market-demand-operator-console.cmd [--check-only]
exit /b 1

:args_done

for /f "usebackq delims=" %%I in (`powershell -NoProfile -ExecutionPolicy Bypass -Command "$root = '%DISPATCH_ROOT%'; if (Test-Path $root) { Get-ChildItem -LiteralPath $root -Directory -Filter 'market-demand-collector-dispatch-pack-*' | ForEach-Object { $runner = Join-Path $_.FullName '99-mediacrawler-runner'; $manifest = Join-Path $runner 'manifest.json'; if (Test-Path $manifest) { [pscustomobject]@{ Runner = $runner; Time = (Get-Item $manifest).LastWriteTimeUtc } } } | Sort-Object Time -Descending | Select-Object -First 1 -ExpandProperty Runner }"`) do set "RUNNER=%%I"

if not defined RUNNER (
  echo No MediaCrawler runner found under "%DISPATCH_ROOT%".
  echo Regenerate the collector dispatch pack before continuing.
  pause
  exit /b 1
)

for %%I in ("%RUNNER%") do set "RUNNER=%%~fI"

:refresh
cls
echo WHB market-demand operator console
echo.
echo Repo:    "%REPO_ROOT%"
echo Runner:  "%RUNNER%"
echo Reports: "%REPORT_DIR%"
echo URL:     %MARKET_URL%
echo.

cd /d "%REPO_ROOT%\backend"
echo Refreshing local reports and command verification...
call npx tsx scripts/verify-market-demand-mediacrawler-command-pack.ts --runner "%RUNNER%"
if errorlevel 1 goto failed
call npx tsx scripts/export-market-demand-first-sample-workbench.ts
if errorlevel 1 goto failed
call npx tsx scripts/export-market-demand-first-sample-run-ledger-template.ts
if errorlevel 1 goto failed
call npx tsx scripts/export-market-demand-next-required-samples.ts --runner "%RUNNER%"
if errorlevel 1 goto failed
call npx tsx scripts/export-market-demand-evidence-snapshot.ts
if errorlevel 1 goto failed
call npx tsx scripts/export-market-demand-collection-blockers.ts
if errorlevel 1 goto failed
call npx tsx scripts/export-market-demand-collection-workorder.ts --limit 30
if errorlevel 1 goto failed
call npx tsx scripts/export-market-demand-collection-handoff.ts
if errorlevel 1 goto failed
call npx tsx scripts/export-market-demand-collector-task-cards.ts
if errorlevel 1 goto failed
call npx tsx scripts/export-market-demand-mediacrawler-runbook.ts
if errorlevel 1 goto failed
call npx tsx scripts/export-market-demand-public-hotspot-snapshot.ts --limit-per-platform 10
if errorlevel 1 goto failed
call npx tsx scripts/export-market-demand-collector-field-mapping.ts
if errorlevel 1 goto failed
call npx tsx scripts/export-market-demand-return-file-templates.ts
if errorlevel 1 goto failed
call npx tsx scripts/export-market-demand-next-collection-targets.ts --output-dir "%REPORT_DIR%"
if errorlevel 1 goto failed
call npx tsx scripts/export-market-demand-inbox-status.ts --inbox "%INBOX%" --output-dir "%REPORT_DIR%"
if errorlevel 1 goto failed
call npx tsx scripts/export-market-demand-collector-tool-preflight.ts
if errorlevel 1 goto failed
call npx tsx scripts/audit-market-demand-report-json.ts
if errorlevel 1 goto failed
call npx tsx scripts/export-market-demand-collector-return-gap-checklist.ts
if errorlevel 1 goto failed
call npx tsx scripts/export-market-demand-collection-readiness.ts
if errorlevel 1 goto failed
call npx tsx scripts/export-market-demand-collector-execution-cockpit.ts --runner "%RUNNER%"
if errorlevel 1 goto failed
call npx tsx scripts/audit-customer-demand-completion.ts
if errorlevel 1 goto failed

if defined CHECK_ONLY (
  echo.
  echo Check-only mode passed. Operator console is ready.
  exit /b 0
)

start "" "%MARKET_URL%"
start "" explorer "%RUNNER%"
start "" explorer "%REPORT_DIR%"
for /f "usebackq delims=" %%I in (`powershell -NoProfile -ExecutionPolicy Bypass -Command "$dir = '%REPORT_DIR%'; if (Test-Path $dir) { Get-ChildItem -LiteralPath $dir -File -Filter 'market-demand-first-sample-workbench-*.md' | Sort-Object LastWriteTimeUtc -Descending | Select-Object -First 1 -ExpandProperty FullName }"`) do set "WORKBENCH_REPORT=%%I"
if defined WORKBENCH_REPORT (
  start "" notepad "%WORKBENCH_REPORT%"
)

:menu
echo.
echo Choose next action:
echo   1 - Start dry-run watcher only
echo   2 - Run first authorized sample per platform
echo   3 - Run next required samples only
echo   4 - Run post-collection closeout dry-run
echo   5 - Refresh reports again
echo   6 - Start auto-closeout watcher after dry-run review
echo   7 - Start authorized sample loop (no-prompt, every 5 minutes)
echo   8 - Record normal platform login confirmations
echo   9 - Login, confirm, then run one safe collection round
echo   A - Preview exported comment/reply files after drop
echo   B - Open next collection targets and templates
echo   C - After-login safe collect ready platforms only
echo   Q - Exit
choice /c 123456789ABCQ /n /m "Select: "

if errorlevel 13 goto done
if errorlevel 12 goto after_login_safe_collect
if errorlevel 11 goto next_targets
if errorlevel 10 goto after_export
if errorlevel 9 goto login_confirm_collect
if errorlevel 8 goto confirm_logins
if errorlevel 7 goto sample_loop
if errorlevel 6 goto commit_watcher
if errorlevel 5 goto refresh
if errorlevel 4 goto closeout
if errorlevel 3 goto next_sample
if errorlevel 2 goto first_sample
if errorlevel 1 goto watcher

:watcher
start "Market Demand Watcher Dry Run" cmd /k ""%WATCHER%""
goto menu

:commit_watcher
echo.
echo Auto-closeout watcher writes matched authorized returns into the dropbox,
echo imports ready evidence, and refreshes the customer demand report.
echo Use this only after the dry-run watcher shows the return files are correctly matched.
choice /c YN /n /m "Start auto-closeout watcher now? [Y/N] "
if errorlevel 2 goto menu
start "Market Demand Auto Closeout Watcher" cmd /k ""%COMMIT_WATCHER%""
goto menu

:sample_loop
start "Market Demand Authorized Sample Loop" cmd /k ""%SAMPLE_LOOP%" --runner "%RUNNER%" --forever --interval 300 --open-login-pages --allow-cookie-hint-after-login"
goto menu

:confirm_logins
call "%CONFIRM_LOGINS%"
goto menu

:login_confirm_collect
call "%LOGIN_CONFIRM_COLLECT%" --runner "%RUNNER%" --iterations 1 --interval 300
goto menu

:after_export
call "%AFTER_EXPORT%" --no-pause
goto menu

:next_targets
call "%NEXT_TARGETS%"
for /f "usebackq delims=" %%I in (`powershell -NoProfile -ExecutionPolicy Bypass -Command "$dir = '%REPORT_DIR%'; if (Test-Path $dir) { Get-ChildItem -LiteralPath $dir -File -Filter 'market-demand-next-collection-targets-*.md' | Sort-Object LastWriteTimeUtc -Descending | Select-Object -First 1 -ExpandProperty FullName }"`) do set "NEXT_TARGET_REPORT=%%I"
if defined NEXT_TARGET_REPORT (
  start "" notepad "%NEXT_TARGET_REPORT%"
)
for /f "usebackq delims=" %%I in (`powershell -NoProfile -ExecutionPolicy Bypass -Command "$root = '%DISPATCH_ROOT%'; if (Test-Path $root) { Get-ChildItem -LiteralPath $root -Directory -Filter 'market-demand-collector-dispatch-pack-*' | ForEach-Object { $template = Join-Path $_.FullName '98-return-file-templates'; if (Test-Path $template) { [pscustomobject]@{ Template = $template; Time = (Get-Item $template).LastWriteTimeUtc } } } | Sort-Object Time -Descending | Select-Object -First 1 -ExpandProperty Template }"`) do set "TEMPLATE_DIR=%%I"
if defined TEMPLATE_DIR (
  start "" explorer "%TEMPLATE_DIR%"
)
goto menu

:after_login_safe_collect
call "%AFTER_LOGIN_SAFE_COLLECT%" --runner "%RUNNER%"
goto menu

:first_sample
call "%FIRST_SAMPLE%" --runner "%RUNNER%"
goto menu

:next_sample
call "%NEXT_SAMPLE%" --runner "%RUNNER%"
goto menu

:closeout
call "%CLOSEOUT%" --runner "%RUNNER%"
goto menu

:failed
echo.
echo Operator console refresh failed. See the error above.
pause
exit /b 1

:done
echo.
echo Console closed.
endlocal
