@echo off
chcp 65001 >nul
echo ============================================
echo   Codex Desktop App - 安装 & 启动
echo ============================================
echo.

:: Check if desktop app is already installed
set "DESKTOP_FOUND="
for %%d in (
    "%LOCALAPPDATA%\Programs\Codex"
    "%LOCALAPPDATA%\Codex"
    "%APPDATA%\Codex"
    "C:\Program Files\Codex"
) do (
    if exist %%d set DESKTOP_FOUND=%%d
)

if defined DESKTOP_FOUND (
    echo [✓] Codex 桌面版已安装: %DESKTOP_FOUND%
    echo 正在启动...
    start "" codex app
) else (
    echo [!] Codex 桌面版未安装
    echo [→] 正在下载安装 Codex 桌面版...
    echo     安装完成将自动注册开机自启
    codex app
)

echo.
echo 安装完成后，桌面版会在系统托盘运行
echo 每次开机自动启动
pause
