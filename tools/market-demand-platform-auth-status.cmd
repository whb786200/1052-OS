@echo off
chcp 65001 >nul
setlocal

for %%I in ("%~dp0..") do set "REPO_ROOT=%%~fI"

cd /d "%REPO_ROOT%\backend"
call npx tsx scripts/export-market-demand-platform-auth-status.ts %*
if errorlevel 1 exit /b %ERRORLEVEL%

endlocal
