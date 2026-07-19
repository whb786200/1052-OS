@echo off
setlocal
set "ROOT=%~dp0.."
if not exist "%ROOT%\.venv-crawl4ai-312\Scripts\python.exe" (
  echo Crawl4AI Python environment is missing: %ROOT%\.venv-crawl4ai-312
  exit /b 1
)
pushd "%ROOT%\backend"
call npx tsx scripts\run-crawl4ai-public-radar.ts %*
set "CODE=%ERRORLEVEL%"
popd
exit /b %CODE%
