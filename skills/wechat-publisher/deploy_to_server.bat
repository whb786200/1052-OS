@echo off
chcp 65001 >nul
title 工程人的智库 - 部署到云服务器
echo.
echo ===================================================
echo   工程人的智库 - 一键部署脚本
echo ===================================================
echo.

:: 检查 Python
python --version >nul 2>&1
if %errorlevel% neq 0 (
    echo [错误] 未找到 Python，请先安装 Python 3.7+
    pause
    exit /b 1
)

:: 安装依赖
echo [1/3] 安装 Pillow...
pip install Pillow -q 2>nul
echo       完成

:: 创建 articles 目录
if not exist articles mkdir articles
echo [2/3] 文章目录已就绪

:: 启动服务
echo [3/3] 启动 Web 管理服务...
echo.
echo ===================================================
echo   服务已启动！
echo.
echo   本机访问:  http://localhost:8899
echo   外网访问:  http://119.29.168.239:8899
echo   手机访问:  http://119.29.168.239:8899
echo.
echo   注意：需在腾讯云安全组开放 8899/TCP 端口
echo ===================================================
echo.
echo 按 Ctrl+C 停止服务
echo.
python "%~dp0wx_server.py"
pause
