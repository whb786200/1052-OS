@echo off
chcp 65001 >nul

echo STEP 3: Check running processes
echo ---
tasklist 2>nul | findstr /i "codex"

echo.
echo STEP 4: Check ports
echo ---
netstat -ano 2>nul | findstr "15721 10053 10052 3000"

echo.
echo STEP 5: Test codex CLI
echo ---
where codex 2>nul
cmd /c "codex --version 2>&1 & echo CLI_EXIT_CODE=!errorlevel!"

echo.
echo STEP 6: Test codex-plus-plus start
echo ---
echo Starting codex-plus-plus.exe...
cmd /c start "" "C:\Users\19586\AppData\Local\Programs\Codex++\codex-plus-plus.exe"
echo Done. Check if process appears below:
ping -n 4 127.0.0.1 >nul
tasklist 2>nul | findstr /i "codex"

echo.
echo END. Close this window manually.
pause >nul
