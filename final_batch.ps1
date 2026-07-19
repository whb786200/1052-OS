# 最终批次清理

$totalCleared = 0

# 1. 运行 Windows 高级磁盘清理
Write-Host "=== Run Windows Disk Cleanup ===" -ForegroundColor Green
try {
    Write-Host "Running cleanmgr advanced mode..."
    Start-Process cleanmgr -ArgumentList "/d C /autoclean" -Wait -EA SilentlyContinue
    Write-Host "Complete`n"
} catch {
    Write-Host "Skipped`n"
}

# 2. 清理微信缓存
Write-Host "=== Clean WeChat cache ===" -ForegroundColor Green
$wechatPath = "C:\Users\19586\Documents\Tencent Files"
if (-not (Test-Path $wechatPath)) {
    $wechatPath = "C:\Users\19586\Documents\WeChat Files"
}

if (Test-Path $wechatPath) {
    $before = (Get-ChildItem $wechatPath -Recurse -File -Force -EA SilentlyContinue | Measure-Object -Property Length -Sum).Sum / 1GB
    Write-Host "Before: $([math]::Round($before, 2)) GB"

    Stop-Process -Name "WeChat*" -Force -EA SilentlyContinue
    Stop-Process -Name "WechatBrowser*" -Force -EA SilentlyContinue
    Start-Sleep -Seconds 2

    # 清理所有缓存目录
    $cacheFolders = @(
        "All Users\*\Cache",
        "All Users\*\Temp",
        "All Users\*\Log",
        "*\Cache",
        "*\Temp",
        "*\Image",
        "*\Video",
        "*\File\Cache"
    )

    foreach ($pattern in $cacheFolders) {
        Get-ChildItem $wechatPath -Filter $pattern -Recurse -Directory -Force -EA SilentlyContinue | ForEach-Object {
            Get-ChildItem $_.FullName -Force -EA SilentlyContinue | Remove-Item -Recurse -Force -EA SilentlyContinue
        }
    }

    $after = (Get-ChildItem $wechatPath -Recurse -File -Force -EA SilentlyContinue | Measure-Object -Property Length -Sum).Sum / 1GB
    $cleared = [math]::Round($before - $after, 2)
    $totalCleared += $cleared
    Write-Host "After: $([math]::Round($after, 2)) GB (Cleared: $cleared GB)`n"
}

# 3. 清理企业微信缓存
Write-Host "=== Clean WeCom (WeChat Work) cache ===" -ForegroundColor Green
$wxworkPath = "D:\Documents\WXWork"
if (Test-Path $wxworkPath) {
    $before = (Get-ChildItem $wxworkPath -Recurse -File -Force -EA SilentlyContinue | Measure-Object -Property Length -Sum).Sum / 1GB
    Write-Host "Before: $([math]::Round($before, 2)) GB"

    Stop-Process -Name "WXWork*" -Force -EA SilentlyContinue
    Start-Sleep -Seconds 1

    # 清理缓存
    Get-ChildItem $wxworkPath -Filter "Cache" -Recurse -Directory -Force -EA SilentlyContinue | ForEach-Object {
        Get-ChildItem $_.FullName -Force -EA SilentlyContinue | Remove-Item -Recurse -Force -EA SilentlyContinue
    }

    $after = (Get-ChildItem $wxworkPath -Recurse -File -Force -EA SilentlyContinue | Measure-Object -Property Length -Sum).Sum / 1GB
    $cleared = [math]::Round($before - $after, 2)
    $totalCleared += $cleared
    Write-Host "After: $([math]::Round($after, 2)) GB (Cleared: $cleared GB)`n"
}

# 4. 清理 WPS 文档缓存
Write-Host "=== Clean WPS Cloud Files ===" -ForegroundColor Green
$wpsCloudPath = "D:\Documents\WPS Cloud Files"
if (Test-Path $wpsCloudPath) {
    $before = (Get-ChildItem $wpsCloudPath -Recurse -File -Force -EA SilentlyContinue | Measure-Object -Property Length -Sum).Sum / 1GB
    Write-Host "WPS Cloud Files size: $([math]::Round($before, 2)) GB"
    Write-Host "Already moved to D drive`n"
}

# 5. 清理其他程序缓存
Write-Host "=== Clean other app caches ===" -ForegroundColor Green

$otherCaches = @(
    "C:\Users\19586\AppData\Roaming\baidunetdisk",
    "C:\Users\19586\AppData\Roaming\obsidian",
    "C:\Users\19586\AppData\Local\AnthropicClaude",
    "C:\Users\19586\AppData\Local\ima.copilot"
)

foreach ($path in $otherCaches) {
    if (Test-Path $path) {
        $before = (Get-ChildItem $path -Recurse -File -Force -EA SilentlyContinue | Measure-Object -Property Length -Sum).Sum / 1GB
        Write-Host "$($path.Split('\')[-1]): $([math]::Round($before, 2)) GB"

        # 只删除缓存
        $cacheFolders = @("Cache", "Temp", "Logs", "logs")
        foreach ($folder in $cacheFolders) {
            $fullPath = Join-Path $path $folder
            if (Test-Path $fullPath) {
                Get-ChildItem $fullPath -Recurse -Force -EA SilentlyContinue | Remove-Item -Recurse -Force -EA SilentlyContinue
            }
        }

        $after = (Get-ChildItem $path -Recurse -File -Force -EA SilentlyContinue | Measure-Object -Property Length -Sum).Sum / 1GB
        $cleared = [math]::Round($before - $after, 2)
        $totalCleared += $cleared
        Write-Host "  Cleared: $cleared GB"
    }
}
Write-Host ""

# 结果
$diskAfter = Get-WmiObject Win32_LogicalDisk -Filter "DeviceID='C:'"
$freeAfterGB = [math]::Round($diskAfter.FreeSpace / 1GB, 2)

Write-Host "=== Final Batch Complete ===" -ForegroundColor Green
Write-Host "This run cleared: $totalCleared GB"
Write-Host "Current free space: $freeAfterGB GB"
Write-Host "Total space freed: $([math]::Round(($diskAfter.FreeSpace - 4734696244) / 1GB, 2)) GB (from initial)"
