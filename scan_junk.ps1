# 分析可清理的垃圾文件
Write-Host "=== C盘垃圾文件扫描 ===" -ForegroundColor Cyan

# 1. 用户临时文件
$userTemp = "$env:TEMP"
$userTempSize = (Get-ChildItem $userTemp -Recurse -Force -ErrorAction SilentlyContinue | Measure-Object -Property Length -Sum).Sum / 1GB
Write-Host "`n1. 用户临时文件 ($userTemp): $([math]::Round($userTempSize, 2)) GB"

# 2. Windows临时文件
$winTemp = "C:\Windows\Temp"
$winTempSize = (Get-ChildItem $winTemp -Recurse -Force -ErrorAction SilentlyContinue | Measure-Object -Property Length -Sum).Sum / 1GB
Write-Host "2. Windows临时文件: $([math]::Round($winTempSize, 2)) GB"

# 3. 回收站
$recycleBin = (New-Object -ComObject Shell.Application).NameSpace(0xa)
$rbSize = ($recycleBin.Items() | Measure-Object -Property Size -Sum -ErrorAction SilentlyContinue).Sum / 1GB
Write-Host "3. 回收站: $([math]::Round($rbSize, 2)) GB"

# 4. Windows更新缓存
$winUpdateCache = "C:\Windows\SoftwareDistribution\Download"
if (Test-Path $winUpdateCache) {
    $wuSize = (Get-ChildItem $winUpdateCache -Recurse -Force -ErrorAction SilentlyContinue | Measure-Object -Property Length -Sum).Sum / 1GB
    Write-Host "4. Windows更新缓存: $([math]::Round($wuSize, 2)) GB"
}

# 5. 系统日志文件
$logSize = (Get-ChildItem "C:\Windows\Logs" -Recurse -Force -ErrorAction SilentlyContinue | Measure-Object -Property Length -Sum).Sum / 1GB
Write-Host "5. 系统日志文件: $([math]::Round($logSize, 2)) GB"

# 6. Windows错误报告
$werPath = "$env:LOCALAPPDATA\CrashDumps"
$werSize = 0
if (Test-Path $werPath) {
    $werSize = (Get-ChildItem $werPath -Recurse -Force -ErrorAction SilentlyContinue | Measure-Object -Property Length -Sum).Sum / 1GB
}
Write-Host "6. Windows错误报告: $([math]::Round($werSize, 2)) GB"

# 7. 预取文件
$prefetchPath = "C:\Windows\Prefetch"
$prefetchSize = (Get-ChildItem $prefetchPath -Recurse -Force -ErrorAction SilentlyContinue | Measure-Object -Property Length -Sum).Sum / 1GB
Write-Host "7. 预取文件: $([math]::Round($prefetchSize, 2)) GB"

# 8. 缩略图缓存
$thumbCache = "$env:LOCALAPPDATA\Microsoft\Windows\Explorer"
$thumbSize = 0
if (Test-Path $thumbCache) {
    $thumbSize = (Get-ChildItem $thumbCache -Filter "thumbcache_*.db" -Force -ErrorAction SilentlyContinue | Measure-Object -Property Length -Sum).Sum / 1GB
}
Write-Host "8. 缩略图缓存: $([math]::Round($thumbSize, 4)) GB"

# 9. Windows Defender缓存
$defenderPath = "C:\ProgramData\Microsoft\Windows Defender"
$defenderSize = (Get-ChildItem $defenderPath -Recurse -Force -ErrorAction SilentlyContinue | Measure-Object -Property Length -Sum).Sum / 1GB
Write-Host "9. Windows Defender缓存: $([math]::Round($defenderSize, 2)) GB"

# 10. IIS日志（如果存在）
$iisLogs = "C:\inetpub\logs"
$iisSize = 0
if (Test-Path $iisLogs) {
    $iisSize = (Get-ChildItem $iisLogs -Recurse -Force -ErrorAction SilentlyContinue | Measure-Object -Property Length -Sum).Sum / 1GB
    Write-Host "10. IIS日志: $([math]::Round($iisSize, 2)) GB"
}

Write-Host "`n=== 扫描完成 ===" -ForegroundColor Cyan
