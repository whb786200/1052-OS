Write-Host "=== C盘垃圾文件清理方案 ===" -ForegroundColor Green

# 显示磁盘空间
$disk = Get-WmiObject Win32_LogicalDisk -Filter "DeviceID='C:'"
$totalGB = [math]::Round($disk.Size / 1GB, 2)
$freeGB = [math]::Round($disk.FreeSpace / 1GB, 2)
$usedGB = $totalGB - $freeGB

Write-Host "`nC盘总空间: $totalGB GB"
Write-Host "已使用: $usedGB GB"
Write-Host "可用空间: $freeGB GB"
Write-Host ""

# 1. 清理Windows临时文件
Write-Host "[1/8] 清理Windows临时文件..." -ForegroundColor Yellow
$tempPaths = @(
    "C:\Windows\Temp",
    "$env:TEMP"
)
$totalCleared = 0
foreach ($path in $tempPaths) {
    if (Test-Path $path) {
        $before = (Get-ChildItem $path -Recurse -Force -ErrorAction SilentlyContinue | Measure-Object -Property Length -Sum).Sum
        Get-ChildItem $path -Force -ErrorAction SilentlyContinue | Remove-Item -Recurse -Force -ErrorAction SilentlyContinue
        $after = (Get-ChildItem $path -Recurse -Force -ErrorAction SilentlyContinue | Measure-Object -Property Length -Sum).Sum
        $cleared = [math]::Round(($before - $after) / 1GB, 2)
        $totalCleared += $cleared
        Write-Host "  清理完成: $path ($cleared GB)"
    }
}
Write-Host "  小计: 清理 $totalCleared GB`n" -ForegroundColor Green

# 2. 清理回收站
Write-Host "[2/8] 清空回收站..." -ForegroundColor Yellow
try {
    $recycleBin = (New-Object -ComObject Shell.Application).NameSpace(0xa)
    $rbCount = $recycleBin.Items().Count
    Clear-RecycleBin -Force -ErrorAction SilentlyContinue
    Write-Host "  回收站已清空 ($rbCount 个项目)`n" -ForegroundColor Green
} catch {
    Write-Host "  回收站清理跳过（可能为空）`n" -ForegroundColor Gray
}

# 3. 清理Windows更新缓存
Write-Host "[3/8] 清理Windows更新缓存..." -ForegroundColor Yellow
$wuPath = "C:\Windows\SoftwareDistribution\Download"
if (Test-Path $wuPath) {
    Stop-Service wuauserv -Force -ErrorAction SilentlyContinue
    $before = (Get-ChildItem $wuPath -Recurse -Force -ErrorAction SilentlyContinue | Measure-Object -Property Length -Sum).Sum
    Get-ChildItem $wuPath -Force -ErrorAction SilentlyContinue | Remove-Item -Recurse -Force -ErrorAction SilentlyContinue
    $after = (Get-ChildItem $wuPath -Recurse -Force -ErrorAction SilentlyContinue | Measure-Object -Property Length -Sum).Sum
    $cleared = [math]::Round(($before - $after) / 1GB, 2)
    Start-Service wuauserv -ErrorAction SilentlyContinue
    Write-Host "  清理完成: $cleared GB`n" -ForegroundColor Green
} else {
    Write-Host "  跳过`n" -ForegroundColor Gray
}

# 4. 清理Windows Defender缓存
Write-Host "[4/8] 清理Windows Defender缓存..." -ForegroundColor Yellow
$defenderPath = "C:\ProgramData\Microsoft\Windows Defender"
if (Test-Path $defenderPath) {
    Stop-Service WinDefend -Force -ErrorAction SilentlyContinue
    $before = (Get-ChildItem $defenderPath -Recurse -Force -ErrorAction SilentlyContinue | Measure-Object -Property Length -Sum).Sum
    # 只清理缓存文件，不删除整个目录
    Get-ChildItem "$defenderPath\Scans\History" -Recurse -Force -ErrorAction SilentlyContinue | Remove-Item -Recurse -Force -ErrorAction SilentlyContinue
    Get-ChildItem "$defenderPath\Support" -Recurse -Force -ErrorAction SilentlyContinue | Remove-Item -Recurse -Force -ErrorAction SilentlyContinue
    $after = (Get-ChildItem $defenderPath -Recurse -Force -ErrorAction SilentlyContinue | Measure-Object -Property Length -Sum).Sum
    $cleared = [math]::Round(($before - $after) / 1GB, 2)
    Start-Service WinDefend -ErrorAction SilentlyContinue
    Write-Host "  清理完成: $cleared GB`n" -ForegroundColor Green
} else {
    Write-Host "  跳过`n" -ForegroundColor Gray
}

# 5. 清理Windows错误报告
Write-Host "[5/8] 清理Windows错误报告..." -ForegroundColor Yellow
$werPath = "$env:LOCALAPPDATA\CrashDumps"
if (Test-Path $werPath) {
    $before = (Get-ChildItem $werPath -Recurse -Force -ErrorAction SilentlyContinue | Measure-Object -Property Length -Sum).Sum
    Get-ChildItem $werPath -Force -ErrorAction SilentlyContinue | Remove-Item -Recurse -Force -ErrorAction SilentlyContinue
    $after = (Get-ChildItem $werPath -Recurse -Force -ErrorAction SilentlyContinue | Measure-Object -Property Length -Sum).Sum
    $cleared = [math]::Round(($before - $after) / 1GB, 2)
    Write-Host "  清理完成: $cleared GB`n" -ForegroundColor Green
} else {
    Write-Host "  跳过`n" -ForegroundColor Gray
}

# 6. 清理Windows日志
Write-Host "[6/8] 清理系统日志..." -ForegroundColor Yellow
$logPath = "C:\Windows\Logs"
if (Test-Path $logPath) {
    $before = (Get-ChildItem $logPath -Recurse -Force -ErrorAction SilentlyContinue | Measure-Object -Property Length -Sum).Sum
    Get-ChildItem $logPath -Include "*.log","*.old" -Recurse -Force -ErrorAction SilentlyContinue | Remove-Item -Force -ErrorAction SilentlyContinue
    $after = (Get-ChildItem $logPath -Recurse -Force -ErrorAction SilentlyContinue | Measure-Object -Property Length -Sum).Sum
    $cleared = [math]::Round(($before - $after) / 1GB, 2)
    Write-Host "  清理完成: $cleared GB`n" -ForegroundColor Green
} else {
    Write-Host "  跳过`n" -ForegroundColor Gray
}

# 7. 运行Windows自带磁盘清理
Write-Host "[7/8] 运行Windows自带磁盘清理工具..." -ForegroundColor Yellow
Start-Process cleanmgr -ArgumentList "/d C /autoclean" -Wait -ErrorAction SilentlyContinue
Write-Host "  完成`n" -ForegroundColor Green

# 8. 清理系统还原点（可选，这里只显示不执行）
Write-Host "[8/8] 检查系统还原点..." -ForegroundColor Yellow
try {
    $restorePoints = Get-ComputerRestorePoint -ErrorAction SilentlyContinue
    if ($restorePoints) {
        Write-Host "  发现 $($restorePoints.Count) 个还原点（如需清理请手动运行 'cleanmgr /d C /sageset:1'）`n" -ForegroundColor Gray
    } else {
        Write-Host "  无还原点`n" -ForegroundColor Gray
    }
} catch {
    Write-Host "  无法访问还原点信息`n" -ForegroundColor Gray
}

# 显示清理后空间
$diskAfter = Get-WmiObject Win32_LogicalDisk -Filter "DeviceID='C:'"
$freeAfterGB = [math]::Round($diskAfter.FreeSpace / 1GB, 2)
$freedGB = [math]::Round(($diskAfter.FreeSpace - $disk.FreeSpace) / 1GB, 2)

Write-Host "=== 清理完成 ===" -ForegroundColor Green
Write-Host "清理后可用空间: $freeAfterGB GB"
Write-Host "共释放空间: $freedGB GB"
