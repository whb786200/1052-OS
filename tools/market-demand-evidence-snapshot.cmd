@echo off
chcp 65001 >nul
setlocal

for %%I in ("%~dp0..") do set "REPO_ROOT=%%~fI"

cd /d "%REPO_ROOT%\backend"
echo Refreshing market-demand evidence snapshot.
call npx tsx scripts/export-market-demand-evidence-snapshot.ts %*
if errorlevel 1 exit /b %ERRORLEVEL%

endlocal
