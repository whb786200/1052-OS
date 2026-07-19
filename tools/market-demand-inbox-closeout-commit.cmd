@echo off
setlocal

set "REPO_ROOT=%~dp0.."
set "DATA_DIR=%REPO_ROOT%\data"
set "INBOX=%DATA_DIR%\market-demand\collector-return-inbox"

if not exist "%INBOX%" mkdir "%INBOX%"

cd /d "%REPO_ROOT%\backend"
echo Commit closeout. Matched inbox files will be written, staged, imported, and the report will refresh if imports succeed.
echo Inbox:
echo "%INBOX%"
echo DATA_DIR: "%DATA_DIR%"
echo.
call npx tsx scripts/run-market-demand-inbox-closeout.ts --inbox "%INBOX%" --write-inbox --stage-returns --import-ready --generate-report
if errorlevel 1 exit /b %ERRORLEVEL%
call npx tsx scripts/export-market-demand-evidence-snapshot.ts
if errorlevel 1 exit /b %ERRORLEVEL%
pause


