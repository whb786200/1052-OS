@echo off
chcp 65001 >nul
echo ========================================
echo      C盘清理 - A+B+C 方案
echo ========================================
echo.

set "total_freed=0"

:: A. 清理缓存文件
echo [A] 清理缓存文件...
echo.

echo   [A1] .cache/codex-runtimes (预计 1.5 GB)
if exist "%USERPROFILE%\.cache\codex-runtimes" (
    rmdir /s /q "%USERPROFILE%\.cache\codex-runtimes" 2>nul
    echo   ✓ 已清理 .cache/codex-runtimes
) else (
    echo   ⊘ 不存在，跳过
)

echo   [A2] .workbuddy/logs (预计 137 MB)
if exist "%USERPROFILE%\.workbuddy\logs" (
    rmdir /s /q "%USERPROFILE%\.workbuddy\logs" 2>nul
    echo   ✓ 已清理 logs
) else (
    echo   ⊘ 不存在，跳过
)

echo   [A3] .workbuddy/traces (预计 407 MB)
if exist "%USERPROFILE%\.workbuddy\traces" (
    rmdir /s /q "%USERPROFILE%\.workbuddy\traces" 2>nul
    echo   ✓ 已清理 traces
) else (
    echo   ⊘ 不存在，跳过
)

echo.
echo [A] 缓存清理完成
echo.

:: B. 清理旧二进制文件
echo [B] 清理旧二进制文件...
echo.

echo   [B1] .workbuddy/binaries (预计 1.14 GB)
if exist "%USERPROFILE%\.workbuddy\binaries" (
    rmdir /s /q "%USERPROFILE%\.workbuddy\binaries" 2>nul
    echo   ✓ 已清理 binaries
) else (
    echo   ⊘ 不存在，跳过
)

echo.
echo [B] 二进制文件清理完成
echo.

:: C. 深度清理（谨慎）
echo [C] 深度清理 - 请确认继续...
echo.

echo   [C1] .workbuddy/plugins (预计 453 MB)
set /p confirm_plugins=是否清理 plugins? (Y/N):
if /i "%confirm_plugins%"=="Y" (
    if exist "%USERPROFILE%\.workbuddy\plugins" (
        rmdir /s /q "%USERPROFILE%\.workbuddy\plugins" 2>nul
        echo   ✓ 已清理 plugins
    )
) else (
    echo   ⊘ 跳过 plugins
)

echo   [C2] .workbuddy/skills (预计 249 MB)
set /p confirm_skills=是否清理 skills? (Y/N):
if /i "%confirm_skills%"=="Y" (
    if exist "%USERPROFILE%\.workbuddy\skills" (
        rmdir /s /q "%USERPROFILE%\.workbuddy\skills" 2>nul
        echo   ✓ 已清理 skills
    )
) else (
    echo   ⊘ 跳过 skills
)

echo   [C3] .rustup/toolchains (预计 2.24 GB)
set /p confirm_rust=是否清理 Rust 工具链? (Y/N):
if /i "%confirm_rust%"=="Y" (
    if exist "%USERPROFILE%\.rustup\toolchains" (
        rmdir /s /q "%USERPROFILE%\.rustup\toolchains" 2>nul
        echo   ✓ 已清理 Rust 工具链
    )
) else (
    echo   ⊘ 跳过 Rust
)

echo.
echo ========================================
echo 清理完成!
echo ========================================
echo.

:: 显示清理后的空间
echo 当前磁盘空间:
for /f "tokens=3" %%a in ('dir C:\ ^| findstr "可用字节"') do echo 可用空间: %%~a
echo.

pause
