@echo off
setlocal
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0update_cookie_from_clipboard.ps1"
endlocal
