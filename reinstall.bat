@echo off
chcp 65001 >nul
echo ===============================================
echo   1052-OS Reinstall (2026-06-12)
echo ===============================================
echo.

set "ROOT=D:\1052-OS"

:: 1. Backend
echo [1/5] Backend: npm install + build
cd /d "%ROOT%\backend"
if exist "node_modules\" (
    echo   Removing old node_modules...
    rmdir /s /q "node_modules" 2>nul
)
call npm install
if %errorlevel% neq 0 (
    echo [FAIL] npm install backend
    pause
    exit /b 1
)
echo   npm install OK

call npm run build
if %errorlevel% neq 0 (
    echo [FAIL] tsc build
    pause
    exit /b 1
)
echo   build OK
echo.

:: 2. Frontend
echo [2/5] Frontend: npm install
cd /d "%ROOT%\frontend"
if exist "node_modules\" (
    echo   Removing old node_modules...
    rmdir /s /q "node_modules" 2>nul
)
call npm install
if %errorlevel% neq 0 (
    echo [FAIL] npm install frontend
    pause
    exit /b 1
)
echo   npm install OK
echo.

:: 3. Skipped (ccNexus removed — using CC-Switch direct)
echo [3/5] ccNexus: SKIPPED (using CC-Switch :15721)
echo.

:: 4. Codex++
echo [4/5] Codex++: check
if exist "C:\Users\19586\AppData\Local\Programs\Codex++\codex-plus-plus.exe" (
    echo   codex-plus-plus.exe exists OK
) else (
    echo   Download: https://github.com/anthropics/codex-plus-plus/releases/latest
    echo   Extract to C:\Users\19586\AppData\Local\Programs\Codex++\
)
echo.

:: 5. Cleanup
echo [5/5] Kill old processes
taskkill /f /im codex-plus-plus.exe >nul 2>&1
taskkill /f /im codex-plus-plus-manager.exe >nul 2>&1
echo   Done
echo.

echo ===============================================
echo   Reinstall complete. Run: D:\1052-OS\start.bat
echo ===============================================
pause
