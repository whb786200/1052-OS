@echo off
chcp 65001 >nul
echo ========================================
echo      C盘清理工具 - 交互模式
echo ========================================
echo.
echo 当前磁盘空间:
for /f "tokens=3" %%a in ('dir C:\ ^| findstr "可用字节"') do echo 可用空间: %%~a
echo.
echo.

:menu
echo ========================================
echo  请选择清理操作:
echo ========================================
echo.
echo 1. 清理用户临时文件
echo 2. 清理Windows临时文件
echo 3. 清空回收站
echo 4. 运行Windows磁盘清理工具
echo 5. 查看大文件清单
echo 6. 全部清理 (需要逐个确认)
echo 0. 退出
echo.
set /p choice=请输入编号 (0-6):

if "%choice%"=="1" goto clean_user_temp
if "%choice%"=="2" goto clean_win_temp
if "%choice%"=="3" goto clean_recycle
if "%choice%"=="4" goto run_cleanmgr
if "%choice%"=="5" goto show_large
if "%choice%"=="6" goto clean_all
if "%choice%"=="0" goto end
goto menu

:clean_user_temp
echo.
echo 正在清理用户临时文件...
echo.
set temp_size=0
for /f %%A in ('dir /s "%TEMP%" 2^>nul ^| findstr "个文件"') do (
    set line=%%A
    setlocal enabledelayedexpansion
    for /f "tokens=3" %%B in ("!line!") do set temp_size=%%B
    endlocal
)
del /f /s /q "%TEMP%\*" 2>nul
for /d %%p in ("%TEMP%\*") do @rd /s /q "%%p" 2>nul
echo ✓ 用户临时文件已清理
echo.
pause
goto menu

:clean_win_temp
echo.
echo 正在清理Windows临时文件...
echo.
del /f /s /q "C:\Windows\Temp\*" 2>nul
for /d %%p in ("C:\Windows\Temp\*") do @rd /s /q "%%p" 2>nul
echo ✓ Windows临时文件已清理
echo.
pause
goto menu

:clean_recycle
echo.
echo 正在清空回收站...
echo.
powershell -Command "Clear-RecycleBin -Confirm:$false -Force -ErrorAction SilentlyContinue"
echo ✓ 回收站已清空
echo.
pause
goto menu

:run_cleanmgr
echo.
echo 启动Windows磁盘清理工具...
echo.
cleanmgr /d C:
pause
goto menu

:show_large
echo.
echo ========================================
echo         大文件清单
echo ========================================
echo.
echo 正在扫描 Downloads 文件夹...
powershell -Command "Get-ChildItem '$env:USERPROFILE\Downloads' -File -ErrorAction SilentlyContinue | Sort-Object Length -Descending | Select-Object -First 10 | ForEach-Object { Write-Host ('{0:N2} GB  {1}' -f ($_.Length/1GB), $_.Name) }"
echo.
echo 正在扫描 Desktop 文件夹...
powershell -Command "Get-ChildItem '$env:USERPROFILE\Desktop' -Recurse -File -ErrorAction SilentlyContinue | Sort-Object Length -Descending | Select-Object -First 10 | ForEach-Object { Write-Host ('{0:N2} GB  {1}' -f ($_.Length/1GB), $_.Name) }"
echo.
echo 扫描完成!
echo.
pause
goto menu

:clean_all
echo.
echo ========================================
echo       开始全部清理
echo ========================================
echo.
echo [1/3] 清理用户临时文件...
del /f /s /q "%TEMP%\*" 2>nul
for /d %%p in ("%TEMP%\*") do @rd /s /q "%%p" 2>nul
echo ✓ 完成
echo.
echo [2/3] 清理Windows临时文件...
del /f /s /q "C:\Windows\Temp\*" 2>nul
for /d %%p in ("C:\Windows\Temp\*") do @rd /s /q "%%p" 2>nul
echo ✓ 完成
echo.
echo [3/3] 清空回收站...
powershell -Command "Clear-RecycleBin -Confirm:$false -Force -ErrorAction SilentlyContinue"
echo ✓ 完成
echo.
echo ========================================
echo 清理完成!
echo ========================================
echo.
pause
goto menu

:end
echo.
echo 感谢使用!
timeout /t 2 >nul
exit
