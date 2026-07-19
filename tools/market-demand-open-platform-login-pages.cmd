@echo off
chcp 65001 >nul
setlocal

set "EDGE_EXE=C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe"
set "USER_DATA_DIR=D:\1052-OS\.tmp\edge-cdp-market-demand"
set "PLATFORM=%~1"
set "URLS="

if not exist "%EDGE_EXE%" (
  echo Edge executable was not found:
  echo "%EDGE_EXE%"
  exit /b 1
)

mkdir "%USER_DATA_DIR%" >nul 2>nul

if /I "%PLATFORM%"=="wb" set "PLATFORM=weibo"
if /I "%PLATFORM%"=="xhs" set "PLATFORM=xiaohongshu"
if /I "%PLATFORM%"=="dy" set "PLATFORM=douyin"
if /I "%PLATFORM%"=="ks" set "PLATFORM=kuaishou"

if "%PLATFORM%"=="" set URLS="https://passport.weibo.com/sso/signin" "https://www.weibo.com" "https://m.weibo.cn" "https://www.xiaohongshu.com/explore" "https://www.douyin.com" "https://www.kuaishou.com"
if /I "%PLATFORM%"=="weibo" set URLS="https://passport.weibo.com/sso/signin" "https://www.weibo.com" "https://m.weibo.cn"
if /I "%PLATFORM%"=="xiaohongshu" set URLS="https://www.xiaohongshu.com/explore"
if /I "%PLATFORM%"=="douyin" set URLS="https://www.douyin.com"
if /I "%PLATFORM%"=="kuaishou" set URLS="https://www.kuaishou.com"

if not defined URLS (
  echo Invalid platform "%PLATFORM%".
  echo Valid platforms: weibo, xiaohongshu, douyin, kuaishou.
  exit /b 1
)

echo Opening official platform pages in the CDP browser profile.
echo Complete only normal login, QR, app confirmation, or platform verification.
start "Market Demand Platform Login Pages" "%EDGE_EXE%" --remote-debugging-port=9222 --user-data-dir="%USER_DATA_DIR%" --no-first-run --disable-features=Translate %URLS%

for /l %%I in (1,1,30) do (
  netstat -ano | findstr ":9222" >nul 2>nul
  if not errorlevel 1 (
    echo CDP browser is ready on port 9222.
    exit /b 0
  )
  timeout /t 1 >nul
)

echo CDP browser did not become ready on port 9222.
exit /b 1
