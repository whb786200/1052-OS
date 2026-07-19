@echo off
chcp 65001 >nul
setlocal

for %%I in ("%~dp0..") do set "REPO_ROOT=%%~fI"
for /f "usebackq delims=" %%I in (`powershell -NoProfile -ExecutionPolicy Bypass -Command "[TimeZoneInfo]::ConvertTimeBySystemTimeZoneId([DateTimeOffset]::UtcNow, 'China Standard Time').ToString('yyyyMMdd')"`) do set "RUN_DATE=%%I"

echo Market-demand local export preflight
echo.
echo This command scans local export folders only. It does not import, upload, download, or execute collector tools.
echo Report date: %RUN_DATE%
echo.

cd /d "%REPO_ROOT%\backend"

echo Step 1/3: discover local social comment exports.
call npx tsx scripts/discover-local-social-comment-exports.ts ^
  --root ..\data\market-demand\exports ^
  --root ..\data\market-demand\collector-return-inbox ^
  --max-depth 8 ^
  --max-files 1000
if errorlevel 1 exit /b %ERRORLEVEL%

echo.
echo Step 2/3: preflight data\market-demand\exports.
call npx tsx scripts/preflight-authorized-collector-exports.ts ^
  --folder ..\data\market-demand\exports ^
  --platform auto ^
  --recursive ^
  --output ..\data\market-demand\reports\authorized-collector-preflight-exports-%RUN_DATE%.json ^
  --markdown-output ..\data\market-demand\reports\authorized-collector-preflight-exports-%RUN_DATE%.md
if errorlevel 1 exit /b %ERRORLEVEL%

echo.
echo Step 3/3: preflight data\market-demand\collector-return-inbox.
call npx tsx scripts/preflight-authorized-collector-exports.ts ^
  --folder ..\data\market-demand\collector-return-inbox ^
  --platform auto ^
  --recursive ^
  --output ..\data\market-demand\reports\authorized-collector-preflight-inbox-%RUN_DATE%.json ^
  --markdown-output ..\data\market-demand\reports\authorized-collector-preflight-inbox-%RUN_DATE%.md
if errorlevel 1 exit /b %ERRORLEVEL%

echo.
echo Local export preflight finished. Review local-social-export-discovery and authorized-collector-preflight reports.
exit /b 0
