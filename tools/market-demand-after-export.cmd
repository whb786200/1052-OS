@echo off
chcp 65001 >nul
setlocal

for %%I in ("%~dp0..") do set "REPO_ROOT=%%~fI"
set "DATA_DIR=%REPO_ROOT%\data"
set "INBOX=%DATA_DIR%\market-demand\collector-return-inbox"
set "REPORT_DIR=%DATA_DIR%\market-demand\reports"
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
if /I "%~1"=="--inbox" (
  set "INBOX=%~2"
  shift
  shift
  goto parse_args
)
echo Unknown argument: %~1
echo Usage: market-demand-after-export.cmd [--check-only] [--commit] [--no-pause] [--inbox path]
exit /b 1

:args_done

if not exist "%INBOX%" mkdir "%INBOX%"
if not exist "%REPORT_DIR%" mkdir "%REPORT_DIR%"

cd /d "%REPO_ROOT%\backend" || exit /b 1

echo Market-demand after-export intake
echo.
echo Inbox:   "%INBOX%"
echo Reports: "%REPORT_DIR%"
if defined COMMIT (
  echo Mode:    COMMIT - matched files may be written, imported, and used to refresh reports.
) else (
  echo Mode:    DRY-RUN - no inbox, dropbox, evidence-store, or report writes will be committed.
)
echo.

echo Step 1/7: export field mapping and blank return template.
call npx tsx scripts/export-market-demand-collector-field-mapping.ts
if errorlevel 1 goto failed

echo.
echo Step 2/7: export inbox status report.
call npx tsx scripts/export-market-demand-inbox-status.ts --inbox "%INBOX%" --output-dir "%REPORT_DIR%"
if errorlevel 1 goto failed

if defined CHECK_ONLY (
  echo.
  echo Check-only mode passed. Put exported comment/reply files into:
  echo "%INBOX%"
  exit /b 0
)

echo.
echo Step 3/7: discover local exported comment/reply files.
call npx tsx scripts/discover-local-social-comment-exports.ts --root "%INBOX%" --root "%DATA_DIR%\market-demand\exports"
if errorlevel 1 goto failed

echo.
if defined COMMIT (
  echo Step 4/7: commit matched inbox/local files, import ready evidence, and refresh report.
  call npx tsx scripts/run-market-demand-inbox-closeout.ts --inbox "%INBOX%" --write-inbox --stage-returns --stage-local-ready --import-ready --generate-report
) else (
  echo Step 4/7: preview inbox files.
  call npx tsx scripts/run-market-demand-inbox-closeout.ts --inbox "%INBOX%"
)
if errorlevel 1 goto failed

echo.
echo Step 5/7: refresh completion audit.
call npx tsx scripts/audit-customer-demand-completion.ts
if errorlevel 1 goto failed

echo.
echo Step 6/7: refresh evidence snapshot.
call npx tsx scripts/export-market-demand-evidence-snapshot.ts
if errorlevel 1 goto failed

echo.
echo Step 7/7: audit report JSON parseability.
call npx tsx scripts/audit-market-demand-report-json.ts
if errorlevel 1 goto failed

echo.
if defined COMMIT (
  echo After-export commit finished. Review the completion audit before treating the customer demand report as final.
) else (
  echo After-export dry-run finished. If acceptedCount and ready rows are correct, rerun with --commit.
)
if not defined NO_PAUSE pause
exit /b 0

:failed
echo.
echo After-export intake failed. Review the last command output and reports under "%REPORT_DIR%".
if not defined NO_PAUSE pause
exit /b 1
