@echo off
setlocal
set "DATA_DIR=D:\1052-OS\data"
cd /d "D:\1052-OS\backend"
call npx tsx scripts/audit-market-demand-mediacrawler-output.ts %*
