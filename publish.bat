@echo off
title 1052-OS 内容发布中心
chcp 65001 >nul

echo ╔════════════════════════════════════╗
echo ║    1052-OS 一键分发中心 v1.0       ║
echo ╚════════════════════════════════════╝
echo.

if "%1"=="" goto usage

set PLATFORM=%1
set FILE=%2
set TITLE=%3
set ACCOUNT=%4

if /i "%PLATFORM%"=="help" goto usage
if /i "%PLATFORM%"=="list" goto list

if /i "%PLATFORM%"=="all" goto all
if /i "%PLATFORM%"=="douyin" goto single
if /i "%PLATFORM%"=="xiaohongshu" goto single
if /i "%PLATFORM%"=="bilibili" goto single
if /i "%PLATFORM%"=="kuaishou" goto single
if /i "%PLATFORM%"=="gzh" goto gzh
if /i "%PLATFORM%"=="账号" goto accounts

echo ❌ 不支持的平台: %PLATFORM%
goto usage

:accounts
echo 📋 已登录的 SAU 账号：
echo.
call D:\1052-OS\.venv-sau\Scripts\python.exe -c "
from pathlib import Path
import json
cookies = Path('D:/1052-OS/.venv-sau/Lib/site-packages/cookies')
if cookies.exists():
    for f in cookies.iterdir():
        if f.suffix == '.json':
            print(f'  ✅ {f.stem}')
else:
    print('  （暂无登录账号）')
"
echo.
echo 💡 登录新账号: publish login <平台> <账号名>
goto end

:login
echo 🔑 启动 %2 登录...
call "D:\1052-OS\.venv-sau\Scripts\sau.exe" %2 login --account %3
echo ✅ 登录完成
goto end

:single
if "%FILE%"=="" (
    echo ❌ 缺少参数: publish %PLATFORM% <视频文件> <标题> [账号名]
    goto end
)
if "%ACCOUNT%"=="" set ACCOUNT=default

echo 🚀 正在发布到 %PLATFORM% ...
echo   文件: %FILE%
echo   标题: %TITLE%
echo   账号: %ACCOUNT%
echo.
call "D:\1052-OS\.venv-sau\Scripts\sau.exe" %PLATFORM% upload-video --account %ACCOUNT% --file "%FILE%" --title "%TITLE%"
if %ERRORLEVEL%==0 (
    echo ✅ 发布成功！
) else (
    echo ❌ 发布失败，试试先登录: publish login %PLATFORM% %ACCOUNT%
)
goto end

:all
if "%FILE%"=="" (
    echo ❌ 缺少参数: publish all <视频文件> <标题>
    goto end
)
echo 🌐 全平台分发模式
echo.
for %%p in (douyin xiaohongshu bilibili kuaishou) do (
    echo ─── %%p ───
    call "D:\1052-OS\.venv-sau\Scripts\sau.exe" %%p upload-video --account default --file "%FILE%" --title "%TITLE%" 2>nul
    if !ERRORLEVEL!==0 (echo   ✅ %%p 成功) else (echo   ⏭️ %%p 跳过)
)
echo.
echo ✅ 全平台分发完成
goto end

:gzh
echo 📢 微信发布（调用公众号 API...）
echo   功能待接入 wx_server.py
goto end

:list
echo 📊 可用平台一览：
echo.
echo   publish douyin ^<视频^> ^<标题^>    发布到抖音
echo   publish xiaohongshu ^<视频^> ^<标题^> 发布到小红书
echo   publish bilibili ^<视频^> ^<标题^>   发布到B站
echo   publish kuaishou ^<视频^> ^<标题^>   发布到快手
echo   publish all ^<视频^> ^<标题^>        全平台一键分发
echo   publish gzh ^<文章^>                发布到公众号
echo   publish login ^<平台^> ^<账号^>      登录平台账号
echo   publish accounts                   查看已登录账号
goto end

:usage
echo 用法: publish ^<平台^> ^<文件^> ^<标题^> [账号名]
echo.
echo 示例:
echo   publish douyin video.mp4 "我的作品"       发布到抖音
echo   publish all video.mp4 "全平台首发"         四平台同步
echo   publish login douyin myaccount           登录抖音
echo   publish list                             查看帮助
goto end

:end
echo.
