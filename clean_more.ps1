# 清理明确的垃圾文件

$totalCleared = 0

# 1. 清理更新程序
Write-Host "[1/5] Cleaning updaters..." -ForegroundColor Yellow
$updaterPaths = @(
    "C:\Users\19586\AppData\Local\@genieworkbuddy-desktop-updater",
    "C:\Users\19586\AppData\Local\bailongma-updater",
    "C:\Users\19586\AppData\Local\openscreen-updater"
)
foreach ($path in $updaterPaths) {
    if (Test-Path $path) {
        $size = (Get-ChildItem $path -Recurse -File -Force -ErrorAction SilentlyContinue | Measure-Object -Property Length -Sum).Sum / 1GB
        Remove-Item $path -Recurse -Force -ErrorAction SilentlyContinue
        $totalCleared += $size
        Write-Host "  Deleted $([math]::Round($size, 2)) GB: $($path.Split('\')[-1])" -ForegroundColor Green
    }
}

# 2. 清理夸克云盘缓存
Write-Host "`n[2/5] Cleaning Quark Cloud Drive cache..." -ForegroundColor Yellow
$quarkPath = "C:\Users\19586\AppData\Local\QuarkCloudDrive"
if (Test-Path $quarkPath) {
    $before = (Get-ChildItem $quarkPath -Recurse -File -Force -ErrorAction SilentlyContinue | Measure-Object -Property Length -Sum).Sum / 1GB

    # 只删除缓存和临时文件，保留用户数据
    $cacheFolders = @(
        "User Data\persistence\*cache*",
        "User Data\updates",
        "User Data\Griffin"
    )
    foreach ($folder in $cacheFolders) {
        Get-ChildItem $quarkPath -Filter $folder -Recurse -Directory -Force -ErrorAction SilentlyContinue | ForEach-Object {
            Get-ChildItem $_.FullName -Force -ErrorAction SilentlyContinue | Remove-Item -Recurse -Force -ErrorAction SilentlyContinue
        }
    }

    $after = (Get-ChildItem $quarkPath -Recurse -File -Force -ErrorAction SilentlyContinue | Measure-Object -Property Length -Sum).Sum / 1GB
    $cleared = [math]::Round($before - $after, 2)
    $totalCleared += $cleared
    Write-Host "  Quark cache: $cleared GB" -ForegroundColor Green
}

# 3. 清理 ms-playwright（如果不用的话）
Write-Host "`n[3/5] Cleaning ms-playwright..." -ForegroundColor Yellow
$playwrightPath = "C:\Users\19586\AppData\Local\ms-playwright"
if (Test-Path $playwrightPath) {
    $size = (Get-ChildItem $playwrightPath -Recurse -File -Force -ErrorAction SilentlyContinue | Measure-Object -Property Length -Sum).Sum / 1GB
    # 询问是否删除
    Write-Host "  Found: $([math]::Round($size, 2)) GB" -ForegroundColor Cyan
    Write-Host "  (Skipped - user may need this)" -ForegroundColor Gray
}

# 4. 清理 browseract 缓存
Write-Host "`n[4/5] Cleaning browseract cache..." -ForegroundColor Yellow
$browseractPath = "C:\Users\19586\AppData\Roaming\browseract"
if (Test-Path $browseractPath) {
    $before = (Get-ChildItem $browseractPath -Recurse -File -Force -ErrorAction SilentlyContinue | Measure-Object -Property Length -Sum).Sum / 1GB

    # 只删除缓存
    Get-ChildItem $browseractPath -Filter "Cache" -Recurse -Directory -Force -ErrorAction SilentlyContinue | ForEach-Object {
        Get-ChildItem $_.FullName -Force -ErrorAction SilentlyContinue | Remove-Item -Recurse -Force -ErrorAction SilentlyContinue
    }

    $after = (Get-ChildItem $browseractPath -Recurse -File -Force -ErrorAction SilentlyContinue | Measure-Object -Property Length -Sum).Sum / 1GB
    $cleared = [math]::Round($before - $after, 2)
    $totalCleared += $cleared
    Write-Host "  browseract cache: $cleared GB" -ForegroundColor Green
}

# 5. 清理剪映缓存
Write-Host "`n[5/5] Cleaning JianYingPro cache..." -ForegroundColor Yellow
$jianyingPath = "C:\Users\19586\AppData\Local\JianyingPro"
if (Test-Path $jianyingPath) {
    $before = (Get-ChildItem $jianyingPath -Recurse -File -Force -ErrorAction SilentlyContinue | Measure-Object -Property Length -Sum).Sum / 1GB

    # 关闭剪映进程
    Stop-Process -Name JianyingPro -Force -ErrorAction SilentlyContinue
    Start-Sleep -Seconds 1

    # 删除更新程序
    $updatePath = Join-Path $jianyingPath "User Data\Download"
    if (Test-Path $updatePath) {
        Get-ChildItem $updatePath -Force -ErrorAction SilentlyContinue | Remove-Item -Recurse -Force -ErrorAction SilentlyContinue
    }

    $after = (Get-ChildItem $jianyingPath -Recurse -File -Force -ErrorAction SilentlyContinue | Measure-Object -Property Length -Sum).Sum / 1GB
    $cleared = [math]::Round($before - $after, 2)
    $totalCleared += $cleared
    Write-Host "  JianYingPro: $cleared GB" -ForegroundColor Green
}

# 显示结果
$diskAfter = Get-WmiObject Win32_LogicalDisk -Filter "DeviceID='C:'"
$freeAfterGB = [math]::Round($diskAfter.FreeSpace / 1GB, 2)

Write-Host "`n=== Summary ===" -ForegroundColor Green
Write-Host "Total cleared: $totalCleared GB" -ForegroundColor Green
Write-Host "Current free space: $freeAfterGB GB" -ForegroundColor Green
