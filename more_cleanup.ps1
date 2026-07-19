# 更多清理项目

$totalCleared = 0

# 1. 清理 Windows Installer 补丁缓存
Write-Host "Cleaning Windows Installer patch cache..." -ForegroundColor Yellow
$installerPath = "C:\Windows\Installer"
if (Test-Path $installerPath) {
    # 只清理超过30天的补丁缓存
    $patchPath = Join-Path $installerPath '$PatchCache$'
    if (Test-Path $patchPath) {
        $before = (Get-ChildItem $patchPath -Recurse -File -Force -ErrorAction SilentlyContinue | Measure-Object -Property Length -Sum).Sum / 1GB

        Get-ChildItem $patchPath -Recurse -Force -ErrorAction SilentlyContinue | Where-Object { $_.LastAccessTime -lt (Get-Date).AddDays(-30) } | Remove-Item -Recurse -Force -ErrorAction SilentlyContinue

        $after = (Get-ChildItem $patchPath -Recurse -File -Force -ErrorAction SilentlyContinue | Measure-Object -Property Length -Sum).Sum / 1GB
        $cleared = [math]::Round($before - $after, 2)
        $totalCleared += $cleared
        Write-Host "  Patch cache: $cleared GB" -ForegroundColor Green
    }
}

# 2. 清理 Windows 错误报告
Write-Host "Cleaning Windows Error Reporting..." -ForegroundColor Yellow
$werPath = "C:\ProgramData\Microsoft\Windows\WER"
if (Test-Path $werPath) {
    $before = (Get-ChildItem $werPath -Recurse -File -Force -ErrorAction SilentlyContinue | Measure-Object -Property Length -Sum).Sum / 1GB
    Get-ChildItem $werPath -Recurse -Force -ErrorAction SilentlyContinue | Remove-Item -Recurse -Force -ErrorAction SilentlyContinue
    $after = (Get-ChildItem $werPath -Recurse -File -Force -ErrorAction SilentlyContinue | Measure-Object -Property Length -Sum).Sum / 1GB
    $cleared = [math]::Round($before - $after, 2)
    $totalCleared += $cleared
    Write-Host "  WER: $cleared GB" -ForegroundColor Green
}

# 3. 清理 Windows 日志
Write-Host "Cleaning Windows logs..." -ForegroundColor Yellow
$logPaths = @("C:\Windows\Logs", "C:\Windows\System32\LogFiles")
foreach ($path in $logPaths) {
    if (Test-Path $path) {
        $before = (Get-ChildItem $path -Recurse -File -Force -ErrorAction SilentlyContinue | Measure-Object -Property Length -Sum).Sum / 1GB
        Get-ChildItem $path -Filter "*.log" -Recurse -Force -ErrorAction SilentlyContinue | Remove-Item -Force -ErrorAction SilentlyContinue
        Get-ChildItem $path -Filter "*.old" -Recurse -Force -ErrorAction SilentlyContinue | Remove-Item -Force -ErrorAction SilentlyContinue
        $after = (Get-ChildItem $path -Recurse -File -Force -ErrorAction SilentlyContinue | Measure-Object -Property Length -Sum).Sum / 1GB
        $cleared = [math]::Round($before - $after, 2)
        $totalCleared += $cleared
        Write-Host "  $($path.Split('\')[-1]): $cleared GB" -ForegroundColor Green
    }
}

# 4. 清理 Windows CBS 日志
Write-Host "Cleaning CBS logs..." -ForegroundColor Yellow
$cbsLogs = @(
    "C:\Windows\Logs\CBS\CBS.log",
    "C:\Windows\Logs\DISM\DISM.log"
)
foreach ($log in $cbsLogs) {
    if (Test-Path $log) {
        $size = (Get-Item $log -Force -ErrorAction SilentlyContinue).Length / 1GB
        if ($size -gt 0.1) {
            Clear-Content $log -Force -ErrorAction SilentlyContinue
            Write-Host "  $($log.Split('\')[-1]): $([math]::Round($size, 2)) GB cleared" -ForegroundColor Green
            $totalCleared += $size
        }
    }
}

# 5. 清理 Windows Update 日志
Write-Host "Cleaning Windows Update logs..." -ForegroundColor Yellow
$wuLogPaths = @(
    "C:\Windows\Logs\WindowsUpdate",
    "C:\Windows\SoftwareDistribution\DataStore"
)
foreach ($path in $wuLogPaths) {
    if (Test-Path $path) {
        $before = (Get-ChildItem $path -Recurse -File -Force -ErrorAction SilentlyContinue | Measure-Object -Property Length -Sum).Sum / 1GB
        Get-ChildItem $path -Recurse -Force -ErrorAction SilentlyContinue | Remove-Item -Recurse -Force -ErrorAction SilentlyContinue
        $after = (Get-ChildItem $path -Recurse -File -Force -ErrorAction SilentlyContinue | Measure-Object -Property Length -Sum).Sum / 1GB
        $cleared = [math]::Round($before - $after, 2)
        $totalCleared += $cleared
        Write-Host "  $($path.Split('\')[-1]): $cleared GB" -ForegroundColor Green
    }
}

# 显示结果
$diskAfter = Get-WmiObject Win32_LogicalDisk -Filter "DeviceID='C:'"
$freeAfterGB = [math]::Round($diskAfter.FreeSpace / 1GB, 2)

Write-Host "`nTotal cleared this run: $totalCleared GB" -ForegroundColor Green
Write-Host "Current free space: $freeAfterGB GB" -ForegroundColor Green
