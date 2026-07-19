@echo off
chcp 65001 >nul
setlocal

for %%I in ("%~dp0..") do set "REPO_ROOT=%%~fI"
set "SHARE_URL=https://pan.quark.cn/s/b1a3b38577c2"
set "OUTPUT=%REPO_ROOT%\data\market-demand\reports\quark-share-probe-b1a3b38577c2-20260713-latest.json"

echo Probing Quark share metadata only.
echo Share: %SHARE_URL%
echo Output: "%OUTPUT%"
echo.
echo This command does not download or execute the shared file.
echo.

cd /d "%REPO_ROOT%\backend"
npx tsx scripts/probe-quark-share.ts --url "%SHARE_URL%" --output "%OUTPUT%"
exit /b %ERRORLEVEL%
