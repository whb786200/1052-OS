@echo off
title 1052-OS 启动中...

:: 0. 清理旧版 ccNexus 进程（如有）
taskkill /f /im ccNexus.exe >nul 2>&1

:: 1. 启动 Codex 桌面版（官方版）
echo [Codex] 正在启动 Codex 桌面版...
start "Codex" codex app D:\1052-OS
timeout /t 5 /nobreak >nul

:: 2. 启动后端
cd /d D:\1052-OS\backend
set CODEX_DIRECT_BASE_URL=https://10521052.xyz
set CODEX_DIRECT_API_KEY=sk-oTd3vwayBkTqJWImfv0rwAYgSncSLTTIHma5647e5VyzKE81
set CODEX_LANG=en
start "1052-Backend" cmd /k "node dist/index.js"
timeout /t 3 /nobreak >nul

:: 3. 启动前端
cd /d D:\1052-OS\frontend
start "1052-Frontend" cmd /k "npm run dev"
timeout /t 3 /nobreak >nul

:: 4. 启动桌面版
start "ccNexus" "D:\1052-OS\ccNexus\ccNexus.exe"
