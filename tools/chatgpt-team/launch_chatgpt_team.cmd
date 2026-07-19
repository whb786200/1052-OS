@echo off
chcp 65001 >nul
cd /d "%~dp0"
set PYTHONIOENCODING=utf-8

:: 默认参数
set TOTAL=1
set WORKERS=1

:: 解析命令行参数
:parse
if "%~1"=="" goto run
if "%~1"=="--total" (
    set TOTAL=%~2
    shift
    shift
    goto parse
)
if "%~1"=="-n" (
    set TOTAL=%~2
    shift
    shift
    goto parse
)
if "%~1"=="--workers" (
    set WORKERS=%~2
    shift
    shift
    goto parse
)
if "%~1"=="-w" (
    set WORKERS=%~2
    shift
    shift
    goto parse
)
if "%~1"=="--check-tokens" (
    python ChatGPT_team.py --check-tokens --workers %WORKERS%
    goto end
)
if "%~1"=="-p" (
    python ChatGPT_team.py --total %TOTAL% --workers %WORKERS% -p %~2
    goto end
)
shift
goto parse

:run
python ChatGPT_team.py --total %TOTAL% --workers %WORKERS%

:end
pause
