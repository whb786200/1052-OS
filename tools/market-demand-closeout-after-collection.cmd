@echo off
chcp 65001 >nul
setlocal

for %%I in ("%~dp0..") do set "REPO_ROOT=%%~fI"
set "DATA_DIR=%REPO_ROOT%\data"
set "DISPATCH_ROOT=%DATA_DIR%\market-demand\dispatch"
set "INBOX=%DATA_DIR%\market-demand\collector-return-inbox"
set "REPORT_DIR=%DATA_DIR%\market-demand\reports"
set "RUNNER="
set "COMMIT="
set "CHECK_ONLY="
set "NO_PAUSE="

:parse_args
if "%~1"=="" goto args_done
if /I "%~1"=="--commit" (
  set "COMMIT=1"
  shift
  goto parse_args
)
if /I "%~1"=="--check-only" (
  set "CHECK_ONLY=1"
  shift
  goto parse_args
)
if /I "%~1"=="--no-pause" (
  set "NO_PAUSE=1"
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
echo Usage: market-demand-closeout-after-collection.cmd [--check-only] [--commit] [--no-pause] [--runner path-to-99-mediacrawler-runner]
exit /b 1

:args_done
if not defined RUNNER (
  for /f "usebackq delims=" %%I in (`powershell -NoProfile -ExecutionPolicy Bypass -Command "$root = '%DISPATCH_ROOT%'; if (Test-Path $root) { Get-ChildItem -LiteralPath $root -Directory -Filter 'market-demand-collector-dispatch-pack-*' | ForEach-Object { $runner = Join-Path $_.FullName '99-mediacrawler-runner'; $manifest = Join-Path $runner 'manifest.json'; if (Test-Path $manifest) { [pscustomobject]@{ Runner = $runner; Time = (Get-Item $manifest).LastWriteTimeUtc } } } | Sort-Object Time -Descending | Select-Object -First 1 -ExpandProperty Runner }"`) do set "RUNNER=%%I"
)

echo Market-demand post-collection closeout
echo.
echo Repo:    "%REPO_ROOT%"
echo Runner:  "%RUNNER%"
echo Inbox:   "%INBOX%"
echo Reports: "%REPORT_DIR%"
if defined COMMIT (
  echo Mode:    COMMIT - ledger, inbox, imports, and report refresh may be written.
) else (
  echo Mode:    DRY-RUN - no ledger, inbox, evidence-store, or report writes will be committed.
)
echo.

if not defined RUNNER (
  echo No MediaCrawler runner found under "%DISPATCH_ROOT%".
  if defined CHECK_ONLY exit /b 1
  if not defined NO_PAUSE pause
  exit /b 1
)

for %%I in ("%RUNNER%") do set "RUNNER=%%~fI"

if not exist "%RUNNER%\manifest.json" (
  echo Missing runner manifest:
  echo "%RUNNER%\manifest.json"
  if defined CHECK_ONLY exit /b 1
  if not defined NO_PAUSE pause
  exit /b 1
)

if not exist "%INBOX%" mkdir "%INBOX%"
if not exist "%REPORT_DIR%" mkdir "%REPORT_DIR%"

cd /d "%REPO_ROOT%\backend"

echo Step 1/6: verify MediaCrawler command pack.
call npx tsx scripts/verify-market-demand-mediacrawler-command-pack.ts --runner "%RUNNER%"
if errorlevel 1 (
  echo.
  echo Command verification failed. Fix the command pack before closeout.
  if defined CHECK_ONLY exit /b 1
  if not defined NO_PAUSE pause
  exit /b 1
)

if defined CHECK_ONLY (
  echo.
  echo Check-only mode passed. Post-collection closeout is ready.
  exit /b 0
)

echo.
echo Step 2/6: audit MediaCrawler output.
call npx tsx scripts/audit-market-demand-mediacrawler-output.ts --runner "%RUNNER%"
if errorlevel 1 goto failed

echo.
if defined COMMIT (
  echo Step 3/6: commit MediaCrawler ledger updates.
  call npx tsx scripts/sync-market-demand-mediacrawler-run-ledger.ts --write
) else (
  echo Step 3/6: preview MediaCrawler ledger updates.
  call npx tsx scripts/sync-market-demand-mediacrawler-run-ledger.ts
)
if errorlevel 1 goto failed

echo.
if defined COMMIT (
  echo Step 4/6: commit inbox closeout and refresh report if imports succeed.
  call npx tsx scripts/run-market-demand-inbox-closeout.ts --inbox "%INBOX%" --write-inbox --stage-returns --stage-local-ready --import-ready --generate-report
) else (
  echo Step 4/6: dry-run inbox closeout.
  call npx tsx scripts/run-market-demand-inbox-closeout.ts --inbox "%INBOX%"
)
if errorlevel 1 goto failed

echo.
echo Step 5/6: refresh completion audit.
call npx tsx scripts/audit-customer-demand-completion.ts
if errorlevel 1 goto failed

echo.
echo Step 6/6: refresh evidence snapshot.
call npx tsx scripts/export-market-demand-evidence-snapshot.ts
if errorlevel 1 goto failed

echo.
if defined COMMIT (
  echo Commit closeout finished. Review the latest completion audit before treating the report as final.
) else (
  echo Dry-run closeout finished. Review outputReady, plannedRows, acceptedCount, and failed gates before running --commit.
)
if not defined NO_PAUSE pause
exit /b 0

:failed
echo.
echo Closeout stopped because a step failed. Review the last command output and reports under "%REPORT_DIR%".
if not defined NO_PAUSE pause
exit /b 1

