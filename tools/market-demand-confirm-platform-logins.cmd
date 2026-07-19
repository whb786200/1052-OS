@echo off
chcp 65001 >nul
setlocal EnableDelayedExpansion

for %%I in ("%~dp0..") do set "REPO_ROOT=%%~fI"
set "CONFIRM_PS=%REPO_ROOT%\tools\market-demand-confirm-platform-login.ps1"
set "PLATFORMS="
set "CHECK_ONLY="

:parse_args
if "%~1"=="" goto args_done
if /I "%~1"=="--check-only" (
  set "CHECK_ONLY=1"
  shift
  goto parse_args
)
if /I "%~1"=="--all" (
  set "PLATFORMS=weibo xiaohongshu douyin kuaishou"
  shift
  goto parse_args
)
if /I "%~1"=="all" (
  set "PLATFORMS=weibo xiaohongshu douyin kuaishou"
  shift
  goto parse_args
)
call :append_platform "%~1"
if errorlevel 1 exit /b %ERRORLEVEL%
shift
goto parse_args

:args_done
if not exist "%CONFIRM_PS%" (
  echo Missing confirmation script:
  echo "%CONFIRM_PS%"
  exit /b 1
)

if defined CHECK_ONLY (
  echo Check-only mode passed. Login confirmation helper is available.
  exit /b 0
)

if not defined PLATFORMS (
  echo Enter platforms to confirm after normal login.
  echo Use: all, weibo, xiaohongshu, douyin, kuaishou
  set /p "INPUT_PLATFORMS=Platforms: "
  if not defined INPUT_PLATFORMS (
    echo No platforms selected.
    exit /b 2
  )
  for %%P in (!INPUT_PLATFORMS!) do (
    if /I "%%P"=="all" (
      set "PLATFORMS=weibo xiaohongshu douyin kuaishou"
    ) else (
      call :append_platform "%%P"
      if errorlevel 1 exit /b !ERRORLEVEL!
    )
  )
)

echo Recording normal login confirmations for: %PLATFORMS%
echo Cookie values are not stored.
echo.

for %%P in (%PLATFORMS%) do (
  powershell -NoProfile -ExecutionPolicy Bypass -File "%CONFIRM_PS%" -Platform "%%P"
  if errorlevel 1 exit /b !ERRORLEVEL!
)

echo.
echo Login confirmations recorded.
exit /b 0

:append_platform
set "ITEM=%~1"
if /I "%ITEM%"=="wb" set "ITEM=weibo"
if /I "%ITEM%"=="xhs" set "ITEM=xiaohongshu"
if /I "%ITEM%"=="dy" set "ITEM=douyin"
if /I "%ITEM%"=="ks" set "ITEM=kuaishou"
if /I not "%ITEM%"=="weibo" if /I not "%ITEM%"=="xiaohongshu" if /I not "%ITEM%"=="douyin" if /I not "%ITEM%"=="kuaishou" (
  echo Invalid platform "%~1".
  echo Valid platforms: all, weibo, xiaohongshu, douyin, kuaishou.
  exit /b 1
)
set "PLATFORMS=%PLATFORMS% %ITEM%"
exit /b 0
