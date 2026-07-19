@echo off
setlocal

set "REPO_ROOT=%~dp0.."
set "DATA_DIR=%REPO_ROOT%\data"
set "INBOX=%DATA_DIR%\market-demand\collector-return-inbox"

if not exist "%INBOX%" mkdir "%INBOX%"

cd /d "%REPO_ROOT%\backend"
echo Dry-run only. No returns files will be written.
echo Put Weibo/Xiaohongshu/Douyin/Kuaishou export files into:
echo "%INBOX%"
echo DATA_DIR: "%DATA_DIR%"
echo.
call npx tsx scripts/import-market-demand-collector-dispatch-return-folder.ts --folder "%INBOX%"
echo.
echo Review the generated JSON and Markdown report under data\market-demand\reports.
echo If acceptedCount is correct, use market-demand-return-inbox-write.cmd.
pause
