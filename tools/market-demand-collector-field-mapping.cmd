@echo off
chcp 65001 >nul
setlocal

for %%I in ("%~dp0..") do set "REPO_ROOT=%%~fI"

cd /d "%REPO_ROOT%\backend"
echo Exporting market-demand collector field mapping and return template.
call npx tsx scripts/export-market-demand-collector-field-mapping.ts %*
set "EXPORT_EXIT=%ERRORLEVEL%"

endlocal & exit /b %EXPORT_EXIT%
