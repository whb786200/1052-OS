@echo off
chcp 65001 >nul
setlocal

for %%I in ("%~dp0..") do set "REPO_ROOT=%%~fI"
set "OUTPUT_DIR="

:parse_args
if "%~1"=="" goto args_done
if /I "%~1"=="--output-dir" (
  set "OUTPUT_DIR=%~2"
  shift
  shift
  goto parse_args
)
echo Unknown argument: %~1
echo Usage: market-demand-return-file-templates.cmd [--output-dir path]
exit /b 1

:args_done
cd /d "%REPO_ROOT%\backend"
echo Exporting market-demand per-seed return file templates.
if defined OUTPUT_DIR (
  call npx tsx scripts/export-market-demand-return-file-templates.ts --output-dir "%OUTPUT_DIR%"
) else (
  call npx tsx scripts/export-market-demand-return-file-templates.ts
)
set "TEMPLATE_EXIT=%ERRORLEVEL%"

endlocal & exit /b %TEMPLATE_EXIT%
