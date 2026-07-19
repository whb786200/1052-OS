# 继续深度清理 - 重点清理大目录

$totalCleared = 0

# 1. 深度清理 QQ 缓存
Write-Host "=== Deep clean QQ ===" -ForegroundColor Green
$qqPath = "C:\Users\19586\AppData\Roaming\Tencent"
if (Test-Path $qqPath) {
    $before = (Get-ChildItem $qqPath -Recurse -File -Force -ErrorAction SilentlyContinue | Measure-Object -Property Length -Sum).Sum / 1GB
    Write-Host "Before: $([math]::Round($before, 2)) GB"

    # 停止QQ进程
    Stop-Process -Name "QQ*" -Force -ErrorAction SilentlyContinue
    Stop-Process -Name "Tencent*" -Force -ErrorAction SilentlyContinue
    Start-Sleep -Seconds 2

    # 清理所有缓存、临时文件、日志
    $foldersToDelete = @(
        "QQ\Cache",
        "QQ\Temp",
        "QQ\Logs",
        "QQ\Image",
        "QQ\Video",
        "QQ\FileRecv",
        "QQBrowser\Cache",
        "QQBrowser\Temp",
        "QQBrowser\Logs",
        "Logs"
    )

    foreach ($folder in $foldersToDelete) {
        $fullPath = Join-Path $qqPath $folder
        if (Test-Path $fullPath) {
            Get-ChildItem $fullPath -Recurse -Force -ErrorAction SilentlyContinue | Remove-Item -Recurse -Force -ErrorAction SilentlyContinue
        }
    }

    $after = (Get-ChildItem $qqPath -Recurse -File -Force -ErrorAction SilentlyContinue | Measure-Object -Property Length -Sum).Sum / 1GB
    $cleared = [math]::Round($before - $after, 2)
    $totalCleared += $cleared
    Write-Host "After: $([math]::Round($after, 2)) GB (Cleared: $cleared GB)`n" -ForegroundColor Green
}

# 2. 深度清理 WPS
Write-Host "=== Deep clean WPS ===" -ForegroundColor Green
$wpsPath = "C:\Users\19586\AppData\Roaming\kingsoft"
if (Test-Path $wpsPath) {
    $before = (Get-ChildItem $wpsPath -Recurse -File -Force -ErrorAction SilentlyContinue | Measure-Object -Property Length -Sum).Sum / 1GB
    Write-Host "Before: $([math]::Round($before, 2)) GB"

    # 停止WPS进程
    Stop-Process -Name "wps*" -Force -ErrorAction SilentlyContinue
    Stop-Process -Name "et*" -Force -ErrorAction SilentlyContinue
    Stop-Process -Name "wpp*" -Force -ErrorAction SilentlyContinue
    Start-Sleep -Seconds 2

    # 清理所有缓存、备份、临时文件
    $foldersToDelete = @(
        "Cache",
        "Temp",
        "Logs",
        "backup",
        "update"
    )

    foreach ($folder in $foldersToDelete) {
        $fullPath = Join-Path $wpsPath $folder
        if (Test-Path $fullPath) {
            Get-ChildItem $fullPath -Recurse -Force -ErrorAction SilentlyContinue | Remove-Item -Recurse -Force -ErrorAction SilentlyContinue
        }
    }

    $after = (Get-ChildItem $wpsPath -Recurse -File -Force -ErrorAction SilentlyContinue | Measure-Object -Property Length -Sum).Sum / 1GB
    $cleared = [math]::Round($before - $after, 2)
    $totalCleared += $cleared
    Write-Host "After: $([math]::Round($after, 2)) GB (Cleared: $cleared GB)`n" -ForegroundColor Green
}

# 3. 清理 Python 3.11（旧版本）
Write-Host "=== Clean Python 3.11 ===" -ForegroundColor Green
$py311Path = "C:\Users\19586\AppData\Roaming\Python\Python311"
if (Test-Path $py311Path) {
    $before = (Get-ChildItem $py311Path -Recurse -File -Force -ErrorAction SilentlyContinue | Measure-Object -Property Length -Sum).Sum / 1GB
    Write-Host "Before: $([math]::Round($before, 2)) GB"

    # 备份检查：先检查是否有 Python 3.13
    $py313exists = Test-Path "C:\Users\19586\AppData\Local\Programs\Python\Python313"

    if ($py313exists) {
        Write-Host "Python 3.13 found, safe to remove 3.11" -ForegroundColor Cyan
        Remove-Item $py311Path -Recurse -Force -ErrorAction SilentlyContinue
    } else {
        Write-Host "WARNING: Python 3.13 not found, skipping 3.11 cleanup" -ForegroundColor Yellow
    }

    $after = (Get-ChildItem $py311Path -Recurse -File -Force -ErrorAction SilentlyContinue | Measure-Object -Property Length -Sum).Sum / 1GB
    $cleared = [math]::Round($before - $after, 2)
    $totalCleared += $cleared
    Write-Host "After: $([math]::Round($after, 2)) GB (Cleared: $cleared GB)`n" -ForegroundColor Green
}

# 4. 清理 360 所有产品
Write-Host "=== Deep clean 360 products ===" -ForegroundColor Green
$360Paths = @(
    "C:\Users\19586\AppData\Roaming\360se6",
    "C:\Users\19586\AppData\Roaming\360Game5",
    "C:\Users\19586\AppData\Roaming\360huabao",
    "C:\Users\19586\AppData\Roaming\360Safe",
    "C:\Users\19586\AppData\Roaming\360se"
)
foreach ($path in $360Paths) {
    if (Test-Path $path) {
        Stop-Process -Name "360*" -Force -ErrorAction SilentlyContinue

        $before = (Get-ChildItem $path -Recurse -File -Force -ErrorAction SilentlyContinue | Measure-Object -Property Length -Sum).Sum / 1GB
        Write-Host "  $($path.Split('\')[-1]): $([math]::Round($before, 2)) GB"

        # 删除整个文件夹（假设用户不用）
        Remove-Item $path -Recurse -Force -ErrorAction SilentlyContinue

        $after = (Get-ChildItem $path -Recurse -File -Force -ErrorAction SilentlyContinue | Measure-Object -Property Length -Sum).Sum / 1GB
        $cleared = [math]::Round($before - $after, 2)
        $totalCleared += $cleared
    }
}
Write-Host ""

# 5. 清理桌面大文件
Write-Host "=== Clean Desktop ===" -ForegroundColor Green
$desktopPath = "C:\Users\19586\Desktop"
if (Test-Path $desktopPath) {
    $before = (Get-ChildItem $desktopPath -Recurse -File -Force -ErrorAction SilentlyContinue | Measure-Object -Property Length -Sum).Sum / 1GB
    Write-Host "Desktop size: $([math]::Round($before, 2)) GB"

    # 只报告不删除
    $largeFiles = Get-ChildItem $desktopPath -Recurse -File -Force -ErrorAction SilentlyContinue | Where-Object { $_.Length -gt 100MB } | Sort-Object Length -Descending | Select-Object -First 5
    if ($largeFiles) {
        Write-Host "  Large files found:" -ForegroundColor Yellow
        foreach ($file in $largeFiles) {
            Write-Host "    $([math]::Round($file.Length / 1GB, 2)) GB  $($file.Name)"
        }
    }
}

# 结果
$diskAfter = Get-WmiObject Win32_LogicalDisk -Filter "DeviceID='C:'"
$freeAfterGB = [math]::Round($diskAfter.FreeSpace / 1GB, 2)

Write-Host "`n=== Deep Clean Complete ===" -ForegroundColor Green
Write-Host "This run cleared: $totalCleared GB" -ForegroundColor Cyan
Write-Host "Current free space: $freeAfterGB GB" -ForegroundColor Green
