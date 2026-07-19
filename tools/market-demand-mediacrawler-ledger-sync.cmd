@echo off
setlocal
set "DATA_DIR=D:\1052-OS\data"
cd /d "D:\1052-OS\backend"
call npx tsx scripts/sync-market-demand-mediacrawler-run-ledger.ts %*
