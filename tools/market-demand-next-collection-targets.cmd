@echo off
chcp 65001 >nul
setlocal

for %%I in ("%~dp0..") do set "REPO_ROOT=%%~fI"
set "REPORT_DIR=%REPO_ROOT%\data\market-demand\reports"
set "PER_PLATFORM=1"

:parse_args
if "%~1"=="" goto args_done
if /I "%~1"=="--output-dir" (
  set "REPORT_DIR=%~2"
  shift
  shift
  goto parse_args
)
if /I "%~1"=="--per-platform" (
  set "PER_PLATFORM=%~2"
  shift
  shift
  goto parse_args
)
echo Unknown argument: %~1
echo Usage: market-demand-next-collection-targets.cmd [--output-dir path] [--per-platform count]
exit /b 1

:args_done
if not exist "%REPORT_DIR%" mkdir "%REPORT_DIR%"

cd /d "%REPO_ROOT%\backend"
echo Exporting market-demand next collection targets.
call npx tsx scripts/export-market-demand-next-collection-targets.ts --output-dir "%REPORT_DIR%" --per-platform "%PER_PLATFORM%"
set "TARGET_EXIT=%ERRORLEVEL%"

endlocal & exit /b %TARGET_EXIT%
