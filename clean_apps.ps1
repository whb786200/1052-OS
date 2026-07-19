# 清理常见软件缓存

$totalCleared = 0

# 微信缓存
$wechatPath = "C:\Users\19586\Documents\WeChat Files"
if (Test-Path $wechatPath) {
    Write-Host "Cleaning WeChat cache..." -ForegroundColor Yellow
    $before = (Get-ChildItem $wechatPath -Recurse -File -Force -ErrorAction SilentlyContinue | Measure-Object -Property Length -Sum).Sum / 1GB

    Get-ChildItem $wechatPath -Filter "Cache" -Recurse -Directory -Force -ErrorAction SilentlyContinue | ForEach-Object {
        Get-ChildItem $_.FullName -Force -ErrorAction SilentlyContinue | Remove-Item -Recurse -Force -ErrorAction SilentlyContinue
    }

    Get-ChildItem $wechatPath -Filter "Temp" -Recurse -Directory -Force -ErrorAction SilentlyContinue | ForEach-Object {
        Get-ChildItem $_.FullName -Force -ErrorAction SilentlyContinue | Remove-Item -Recurse -Force -ErrorAction SilentlyContinue
    }

    $after = (Get-ChildItem $wechatPath -Recurse -File -Force -ErrorAction SilentlyContinue | Measure-Object -Property Length -Sum).Sum / 1GB
    $cleared = [math]::Round($before - $after, 2)
    $totalCleared += $cleared
    Write-Host "  WeChat: $cleared GB cleared" -ForegroundColor Green
}

# QQ缓存
$qqPath = "C:\Users\19586\AppData\Roaming\Tencent"
if (Test-Path $qqPath) {
    Write-Host "Cleaning QQ cache..." -ForegroundColor Yellow
    $before = (Get-ChildItem $qqPath -Recurse -File -Force -ErrorAction SilentlyContinue | Measure-Object -Property Length -Sum).Sum / 1GB

    Get-ChildItem $qqPath -Filter "Cache" -Recurse -Directory -Force -ErrorAction SilentlyContinue | ForEach-Object {
        Get-ChildItem $_.FullName -Force -ErrorAction SilentlyContinue | Remove-Item -Recurse -Force -ErrorAction SilentlyContinue
    }

    Get-ChildItem $qqPath -Filter "Temp" -Recurse -Directory -Force -ErrorAction SilentlyContinue | ForEach-Object {
        Get-ChildItem $_.FullName -Force -ErrorAction SilentlyContinue | Remove-Item -Recurse -Force -ErrorAction SilentlyContinue
    }

    $after = (Get-ChildItem $qqPath -Recurse -File -Force -ErrorAction SilentlyContinue | Measure-Object -Property Length -Sum).Sum / 1GB
    $cleared = [math]::Round($before - $after, 2)
    $totalCleared += $cleared
    Write-Host "  QQ/Tencent: $cleared GB cleared" -ForegroundColor Green
}

# WPS缓存
$wpsPath = "C:\Users\19586\AppData\Roaming\kingsoft"
if (Test-Path $wpsPath) {
    Write-Host "Cleaning WPS cache..." -ForegroundColor Yellow
    $before = (Get-ChildItem $wpsPath -Recurse -File -Force -ErrorAction SilentlyContinue | Measure-Object -Property Length -Sum).Sum / 1GB

    Get-ChildItem $wpsPath -Filter "Cache" -Recurse -Directory -Force -ErrorAction SilentlyContinue | ForEach-Object {
        Get-ChildItem $_.FullName -Force -ErrorAction SilentlyContinue | Remove-Item -Recurse -Force -ErrorAction SilentlyContinue
    }

    Get-ChildItem $wpsPath -Filter "backup" -Recurse -Directory -Force -ErrorAction SilentlyContinue | ForEach-Object {
        Get-ChildItem $_.FullName -Force -ErrorAction SilentlyContinue | Remove-Item -Recurse -Force -ErrorAction SilentlyContinue
    }

    $after = (Get-ChildItem $wpsPath -Recurse -File -Force -ErrorAction SilentlyContinue | Measure-Object -Property Length -Sum).Sum / 1GB
    $cleared = [math]::Round($before - $after, 2)
    $totalCleared += $cleared
    Write-Host "  WPS: $cleared GB cleared" -ForegroundColor Green
}

# 显示结果
$diskAfter = Get-WmiObject Win32_LogicalDisk -Filter "DeviceID='C:'"
$freeAfterGB = [math]::Round($diskAfter.FreeSpace / 1GB, 2)

Write-Host "`nTotal cleared: $totalCleared GB" -ForegroundColor Green
Write-Host "Current free space: $freeAfterGB GB" -ForegroundColor Green
