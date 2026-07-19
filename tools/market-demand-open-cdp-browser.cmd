@echo off
chcp 65001 >nul
setlocal

set "EDGE_EXE=C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe"
set "USER_DATA_DIR=D:\1052-OS\.tmp\edge-cdp-market-demand"
set "START_URL=https://s.weibo.com"

if not exist "%EDGE_EXE%" (
  echo Edge executable was not found:
  echo "%EDGE_EXE%"
  exit /b 1
)

mkdir "%USER_DATA_DIR%" >nul 2>nul

netstat -ano | findstr ":9222" >nul 2>nul
if "%ERRORLEVEL%"=="0" (
  echo CDP browser port 9222 is already listening.
  exit /b 0
)

echo Opening Edge with remote debugging on port 9222.
echo Use this visible browser window only for normal platform login/authorization.
start "Market Demand CDP Browser" "%EDGE_EXE%" --remote-debugging-port=9222 --user-data-dir="%USER_DATA_DIR%" --no-first-run --disable-features=Translate "%START_URL%"

echo Waiting for CDP port 9222...
for /l %%I in (1,1,30) do (
  netstat -ano | findstr ":9222" >nul 2>nul
  if not errorlevel 1 (
    echo CDP browser is ready.
    exit /b 0
  )
  timeout /t 1 >nul
)

echo CDP browser did not become ready on port 9222.
exit /b 1
