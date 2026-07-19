@echo off
chcp 65001 >nul
echo =============================================
echo   Fix codex config + Start
echo =============================================

:: 1. Stop old processes
echo [1] Stopping old processes...
taskkill /f /im codex-plus-plus.exe >nul 2>&1
taskkill /f /im codex-plus-plus-manager.exe >nul 2>&1
ping -n 2 127.0.0.1 >nul
echo     Done

:: 2. Start codex-plus-plus
echo [2] Starting codex-plus-plus...
start "CodexPP" "C:\Users\19586\AppData\Local\Programs\Codex++\codex-plus-plus.exe"
ping -n 4 127.0.0.1 >nul

:: 3. Check
echo.
echo [3] Check running:
tasklist 2>nul | findstr /i "codex-plus-plus"
echo.

echo === How to use codex CLI ===
echo In ANY cmd window, type:
echo   codex exec "your question"
echo.
echo Desktop version is in system tray. Click the icon.
echo =============================================
pause
