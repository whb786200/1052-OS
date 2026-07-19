Write-Host "=== 深度清理 C盘 ===" -ForegroundColor Green

$diskBefore = Get-WmiObject Win32_LogicalDisk -Filter "DeviceID='C:'"
$freeBeforeGB = [math]::Round($diskBefore.FreeSpace / 1GB, 2)
Write-Host "清理前可用空间: $freeBeforeGB GB`n"

$totalCleared = 0

# 1. 清理 Edge 浏览器缓存
Write-Host "[1/10] 清理 Edge 浏览器缓存..." -ForegroundColor Yellow
$edgeCachePath = "C:\Users\19586\AppData\Local\Microsoft\Edge"
if (Test-Path $edgeCachePath) {
    $before = (Get-ChildItem $edgeCachePath -Recurse -File -Force -ErrorAction SilentlyContinue | Measure-Object -Property Length -Sum).Sum
    # 关闭 Edge 进程
    Stop-Process -Name msedge -Force -ErrorAction SilentlyContinue
    Start-Sleep -Seconds 2

    # 清理缓存
    $cacheFolders = @(
        "User Data\Default\Cache",
        "User Data\Default\Code Cache",
        "User Data\Default\Service Worker\CacheStorage",
        "User Data\Default\Application Cache",
        "User Data\Default\Service Worker\ScriptCache",
        "User Data\Default\BlobStorage"
    )

    foreach ($folder in $cacheFolders) {
        $fullPath = Join-Path $edgeCachePath $folder
        if (Test-Path $fullPath) {
            Get-ChildItem $fullPath -Force -ErrorAction SilentlyContinue | Remove-Item -Recurse -Force -ErrorAction SilentlyContinue
        }
    }

    $after = (Get-ChildItem $edgeCachePath -Recurse -File -Force -ErrorAction SilentlyContinue | Measure-Object -Property Length -Sum).Sum
    $cleared = [math]::Round(($before - $after) / 1GB, 2)
    $totalCleared += $cleared
    Write-Host "  清理完成: $cleared GB`n" -ForegroundColor Green
} else {
    Write-Host "  跳过`n" -ForegroundColor Gray
}

# 2. 清理 Chrome 缓存
Write-Host "[2/10] 清理 Chrome 浏览器缓存..." -ForegroundColor Yellow
$chromePath = "C:\Users\19586\AppData\Local\Google\Chrome"
if (Test-Path $chromePath) {
    $before = (Get-ChildItem $chromePath -Recurse -File -Force -ErrorAction SilentlyContinue | Measure-Object -Property Length -Sum).Sum
    Stop-Process -Name chrome -Force -ErrorAction SilentlyContinue
    Start-Sleep -Seconds 2

    $cacheFolders = @(
        "User Data\Default\Cache",
        "User Data\Default\Code Cache",
        "User Data\Default\Service Worker\CacheStorage",
        "User Data\Default\Application Cache"
    )

    foreach ($folder in $cacheFolders) {
        $fullPath = Join-Path $chromePath $folder
        if (Test-Path $fullPath) {
            Get-ChildItem $fullPath -Force -ErrorAction SilentlyContinue | Remove-Item -Recurse -Force -ErrorAction SilentlyContinue
        }
    }

    $after = (Get-ChildItem $chromePath -Recurse -File -Force -ErrorAction SilentlyContinue | Measure-Object -Property Length -Sum).Sum
    $cleared = [math]::Round(($before - $after) / 1GB, 2)
    $totalCleared += $cleared
    Write-Host "  清理完成: $cleared GB`n" -ForegroundColor Green
} else {
    Write-Host "  跳过`n" -ForegroundColor Gray
}

# 3. 清理 pip 缓存
Write-Host "[3/10] 清理 pip 缓存..." -ForegroundColor Yellow
$pipCache = "C:\Users\19586\AppData\Local\pip\cache"
if (Test-Path $pipCache) {
    $before = (Get-ChildItem $pipCache -Recurse -File -Force -ErrorAction SilentlyContinue | Measure-Object -Property Length -Sum).Sum
    Get-ChildItem $pipCache -Force -ErrorAction SilentlyContinue | Remove-Item -Recurse -Force -ErrorAction SilentlyContinue
    $after = (Get-ChildItem $pipCache -Recurse -File -Force -ErrorAction SilentlyContinue | Measure-Object -Property Length -Sum).Sum
    $cleared = [math]::Round(($before - $after) / 1GB, 2)
    $totalCleared += $cleared
    Write-Host "  清理完成: $cleared GB`n" -ForegroundColor Green
} else {
    Write-Host "  跳过`n" -ForegroundColor Gray
}

# 4. 清理 Cargo 缓存 (Rust)
Write-Host "[4/10] 清理 Cargo 缓存..." -ForegroundColor Yellow
$cargoCache = "C:\Users\19586\AppData\Local\Microsoft\Windows\INetCache"
if (Test-Path $cargoCache) {
    $before = (Get-ChildItem $cargoCache -Recurse -File -Force -ErrorAction SilentlyContinue | Measure-Object -Property Length -Sum).Sum
    Get-ChildItem $cargoCache -Force -ErrorAction SilentlyContinue | Remove-Item -Recurse -Force -ErrorAction SilentlyContinue
    $after = (Get-ChildItem $cargoCache -Recurse -File -Force -ErrorAction SilentlyContinue | Measure-Object -Property Length -Sum).Sum
    $cleared = [math]::Round(($before - $after) / 1GB, 2)
    $totalCleared += $cleared
    Write-Host "  清理完成: $cleared GB`n" -ForegroundColor Green
} else {
    Write-Host "  跳过`n" -ForegroundColor Gray
}

# 5. 清理 Windows 缩略图缓存
Write-Host "[5/10] 清理缩略图缓存..." -ForegroundColor Yellow
$thumbPath = "C:\Users\19586\AppData\Local\Microsoft\Windows\Explorer"
if (Test-Path $thumbPath) {
    $before = (Get-ChildItem $thumbPath -Filter "thumbcache_*.db" -Force -ErrorAction SilentlyContinue | Measure-Object -Property Length -Sum).Sum
    Get-ChildItem $thumbPath -Filter "thumbcache_*.db" -Force -ErrorAction SilentlyContinue | Remove-Item -Force -ErrorAction SilentlyContinue
    $after = (Get-ChildItem $thumbPath -Filter "thumbcache_*.db" -Force -ErrorAction SilentlyContinue | Measure-Object -Property Length -Sum).Sum
    $cleared = [math]::Round(($before - $after) / 1GB, 2)
    $totalCleared += $cleared
    Write-Host "  清理完成: $cleared GB`n" -ForegroundColor Green
} else {
    Write-Host "  跳过`n" -ForegroundColor Gray
}

# 6. 清理 Windows 预取文件
Write-Host "[6/10] 清理预取文件..." -ForegroundColor Yellow
$prefetchPath = "C:\Windows\Prefetch"
if (Test-Path $prefetchPath) {
    $before = (Get-ChildItem $prefetchPath -Recurse -File -Force -ErrorAction SilentlyContinue | Measure-Object -Property Length -Sum).Sum
    Get-ChildItem $prefetchPath -Filter "*.pf" -Force -ErrorAction SilentlyContinue | Remove-Item -Force -ErrorAction SilentlyContinue
    $after = (Get-ChildItem $prefetchPath -Recurse -File -Force -ErrorAction SilentlyContinue | Measure-Object -Property Length -Sum).Sum
    $cleared = [math]::Round(($before - $after) / 1GB, 2)
    $totalCleared += $cleared
    Write-Host "  清理完成: $cleared GB`n" -ForegroundColor Green
} else {
    Write-Host "  跳过`n" -ForegroundColor Gray
}

# 7. 清理 Windows 崩溃转储
Write-Host "[7/10] 清理崩溃转储..." -ForegroundColor Yellow
$dumpPaths = @(
    "C:\Windows\Minidump",
    "C:\Windows\MEMORY.DMP",
    "C:\Users\19586\AppData\Local\CrashDumps"
)
foreach ($path in $dumpPaths) {
    if (Test-Path $path) {
        $before = (Get-ChildItem $path -Recurse -File -Force -ErrorAction SilentlyContinue | Measure-Object -Property Length -Sum).Sum
        Get-ChildItem $path -Force -ErrorAction SilentlyContinue | Remove-Item -Recurse -Force -ErrorAction SilentlyContinue
        $after = (Get-ChildItem $path -Recurse -File -Force -ErrorAction SilentlyContinue | Measure-Object -Property Length -Sum).Sum
        $cleared = [math]::Round(($before - $after) / 1GB, 2)
        $totalCleared += $cleared
        Write-Host "  清理完成: $cleared GB`n" -ForegroundColor Green
    }
}

# 8. 清理 Windows Installer 临时文件
Write-Host "[8/10] 清理 Windows Installer 临时文件..." -ForegroundColor Yellow
$installerTemp = "C:\Windows\Installer\$PatchCache$"
if (Test-Path $installerTemp) {
    $before = (Get-ChildItem $installerTemp -Recurse -File -Force -ErrorAction SilentlyContinue | Measure-Object -Property Length -Sum).Sum
    # 只删除旧补丁缓存
    Get-ChildItem $installerTemp -Recurse -Force -ErrorAction SilentlyContinue | Where-Object { $_.LastAccessTime -lt (Get-Date).AddDays(-30) } | Remove-Item -Recurse -Force -ErrorAction SilentlyContinue
    $after = (Get-ChildItem $installerTemp -Recurse -File -Force -ErrorAction SilentlyContinue | Measure-Object -Property Length -Sum).Sum
    $cleared = [math]::Round(($before - $after) / 1GB, 2)
    $totalCleared += $cleared
    Write-Host "  清理完成: $cleared GB`n" -ForegroundColor Green
} else {
    Write-Host "  跳过`n" -ForegroundColor Gray
}

# 9. 清理系统还原点（选择性）
Write-Host "[9/10] 检查系统还原点..." -ForegroundColor Yellow
try {
    $restorePoints = Get-ComputerRestorePoint -ErrorAction SilentlyContinue
    if ($restorePoints -and $restorePoints.Count -gt 3) {
        Write-Host "  发现 $($restorePoints.Count) 个还原点，可以清理旧的还原点以释放空间`n" -ForegroundColor Gray
    } else {
        Write-Host "  还原点数量正常`n" -ForegroundColor Gray
    }
} catch {
    Write-Host "  无法访问还原点信息`n" -ForegroundColor Gray
}

# 10. 清理旧版 Windows 文件（如果有）
Write-Host "[10/10] 检查 Windows 旧版本..." -ForegroundColor Yellow
if (Test-Path "C:\Windows.old") {
    $size = (Get-ChildItem "C:\Windows.old" -Recurse -File -Force -ErrorAction SilentlyContinue | Measure-Object -Property Length -Sum).Sum / 1GB
    Write-Host "  发现 Windows.old 文件夹: $([math]::Round($size, 2)) GB" -ForegroundColor Yellow
    Write-Host "  建议使用 'cleanmgr /d C /autoclean' 清理`n" -ForegroundColor Cyan
} else {
    Write-Host "  未发现 Windows.old`n" -ForegroundColor Gray
}

# 显示最终结果
$diskAfter = Get-WmiObject Win32_LogicalDisk -Filter "DeviceID='C:'"
$freeAfterGB = [math]::Round($diskAfter.FreeSpace / 1GB, 2)
$freedGB = [math]::Round(($diskAfter.FreeSpace - $diskBefore.FreeSpace) / 1GB, 2)

Write-Host "=== 深度清理完成 ===" -ForegroundColor Green
Write-Host "本次释放: $freedGB GB"
Write-Host "当前可用: $freeAfterGB GB"
