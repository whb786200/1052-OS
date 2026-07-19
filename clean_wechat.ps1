# 微信和企业微信缓存清理

$totalCleared = 0

# 1. 清理微信
Write-Host "Cleaning WeChat..." -ForegroundColor Green
$wechatPaths = @("C:\Users\19586\Documents\Tencent Files", "C:\Users\19586\Documents\WeChat Files")

foreach ($path in $wechatPaths) {
    if (Test-Path $path) {
        $before = (Get-ChildItem $path -Recurse -File -Force -EA SilentlyContinue | Measure-Object -Property Length -Sum).Sum / 1GB
        Write-Host "WeChat folder: $([math]::Round($before, 2)) GB"

        Stop-Process -Name "WeChat*" -Force -EA SilentlyContinue
        Start-Sleep -Seconds 2

        # Delete cache folders
        Get-ChildItem $path -Recurse -Directory -Force -EA SilentlyContinue | Where-Object { $_.Name -in @('Cache','Temp','Log','Image','Video') } | ForEach-Object {
            Get-ChildItem $_.FullName -Force -EA SilentlyContinue | Remove-Item -Recurse -Force -EA SilentlyContinue
        }

        $after = (Get-ChildItem $path -Recurse -File -Force -EA SilentlyContinue | Measure-Object -Property Length -Sum).Sum / 1GB
        $cleared = [math]::Round($before - $after, 2)
        $totalCleared += $cleared
        Write-Host "Cleared: $cleared GB`n"
    }
}

# 2. 清理企业微信
Write-Host "Cleaning WeCom..." -ForegroundColor Green
$wxworkPath = "D:\Documents\WXWork"
if (Test-Path $wxworkPath) {
    $before = (Get-ChildItem $wxworkPath -Recurse -File -Force -EA SilentlyContinue | Measure-Object -Property Length -Sum).Sum / 1GB
    Write-Host "WeCom: $([math]::Round($before, 2)) GB"

    Stop-Process -Name "WXWork*" -Force -EA SilentlyContinue
    Start-Sleep -Seconds 1

    Get-ChildItem $wxworkPath -Recurse -Directory -Force -EA SilentlyContinue | Where-Object { $_.Name -in @('Cache','Temp','Log') } | ForEach-Object {
        Get-ChildItem $_.FullName -Force -EA SilentlyContinue | Remove-Item -Recurse -Force -EA SilentlyContinue
    }

    $after = (Get-ChildItem $wxworkPath -Recurse -File -Force -EA SilentlyContinue | Measure-Object -Property Length -Sum).Sum / 1GB
    $cleared = [math]::Round($before - $after, 2)
    $totalCleared += $cleared
    Write-Host "Cleared: $cleared GB`n"
}

# Result
$diskAfter = Get-WmiObject Win32_LogicalDisk -Filter "DeviceID='C:'"
$freeAfterGB = [math]::Round($diskAfter.FreeSpace / 1GB, 2)

Write-Host "=== Complete ===" -ForegroundColor Green
Write-Host "Cleared: $totalCleared GB"
Write-Host "Free space: $freeAfterGB GB"
