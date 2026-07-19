@echo off
title C盘深度清理
chcp 65001 >nul

echo ╔════════════════════════════════════╗
echo ║       C盘深度清理脚本                ║
echo ║    请以管理员身份运行                  ║
echo ╚════════════════════════════════════╝
echo.

:: 1. Windows 磁盘清理（选择所有项目后执行）
echo [1/5] 运行磁盘清理...
cleanmgr /sagerun:1 2>nul || (
    echo 首次使用需先配置:
    echo cleanmgr /sageset:1
    echo 然后重新运行本脚本
)
echo.

:: 2. DISM 清理 WinSxS（可释放 2-5GB）
echo [2/5] 清理 WinSxS 组件存储...
dism /online /Cleanup-Image /StartComponentCleanup /ResetBase
echo.

:: 3. 关闭休眠（可释放约 16GB）
echo [3/5] 关闭休眠...
powercfg -h off
echo.

:: 4. 清理软件分发缓存
echo [4/5] 清理 Windows Update 缓存...
net stop wuauserv 2>nul
del /f /s /q "%SystemRoot%\SoftwareDistribution\Download\*.*" 2>nul
net start wuauserv 2>nul
echo.

:: 5. 清理旧驱动
echo [5/5] 清理旧驱动版本...
dism /online /Get-Drivers 2>nul | findstr "已发布" >nul
dism /online /Cleanup-Image /StartComponentCleanup 2>nul
echo.

echo ✅ C盘深度清理完成！
echo.
:: 显示结果
for /f "tokens=3" %%a in ('dir C:\ 2^>nul ^| findstr "可用"') do set free=%%a
echo 当前C盘剩余: %free%
pause
