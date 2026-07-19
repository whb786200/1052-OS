@echo off
chcp 65001 >nul
setlocal

for %%I in ("%~dp0..") do set "REPO_ROOT=%%~fI"

cd /d "%REPO_ROOT%\backend"
echo Auditing market-demand report JSON files.
call npx tsx scripts/audit-market-demand-report-json.ts %*
set "AUDIT_EXIT=%ERRORLEVEL%"

endlocal & exit /b %AUDIT_EXIT%
