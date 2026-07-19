# C盘清理工具 - 安全版
# 运行前会显示预估可释放空间

Write-Host "========================================" -ForegroundColor Cyan
Write-Host "     C盘清理工具 - 安全版" -ForegroundColor Cyan
Write-Host "========================================" -ForegroundColor Cyan
Write-Host ""

$totalFreed = 0

function Get-FolderSize($path) {
    $size = (Get-ChildItem $path -Recurse -Force -ErrorAction SilentlyContinue | Measure-Object -Property Length -Sum -ErrorAction SilentlyContinue).Sum
    return $size
}

function Clean-Folder($path, $name) {
    $size = Get-FolderSize $path
    $sizeGB = [math]::Round($size / 1GB, 2)

    if ($sizeGB -ge 0.1) {
        Write-Host "发现 $name : $sizeGB GB" -ForegroundColor Yellow

        $confirm = Read-Host "是否清理? (Y/N)"
        if ($confirm -eq 'Y' -or $confirm -eq 'y') {
            Remove-Item "$path\*" -Recurse -Force -ErrorAction SilentlyContinue
            Write-Host "✓ 已清理 $name" -ForegroundColor Green
            return $size
        } else {
            Write-Host "⊘ 跳过 $name" -ForegroundColor Gray
        }
    }
    return 0
}

# 1. 用户临时文件
Write-Host "`n[1/8] 检查用户临时文件..." -ForegroundColor Cyan
$freed = Clean-Folder $env:TEMP "用户临时文件"
$totalFreed += $freed

# 2. Windows临时文件
Write-Host "`n[2/8] 检查Windows临时文件..." -ForegroundColor Cyan
$freed = Clean-Folder "C:\Windows\Temp" "Windows临时文件"
$totalFreed += $freed

# 3. Windows预取文件
Write-Host "`n[3/8] 检查Windows预取文件..." -ForegroundColor Cyan
$freed = Clean-Folder "C:\Windows\Prefetch" "预取文件"
$totalFreed += $freed

# 4. 回收站
Write-Host "`n[4/8] 检查回收站..." -ForegroundColor Cyan
try {
    $shell = New-Object -ComObject Shell.Application
    $rb = $shell.NameSpace(10)
    $rbSize = ($rb.Items() | Measure-Object -Property Size -Sum -ErrorAction SilentlyContinue).Sum
    $rbSizeGB = [math]::Round($rbSize / 1GB, 2)

    if ($rbSizeGB -ge 0.1) {
        Write-Host "发现回收站 : $rbSizeGB GB" -ForegroundColor Yellow
        $confirm = Read-Host "是否清空? (Y/N)"
        if ($confirm -eq 'Y' -or $confirm -eq 'y') {
            Clear-RecycleBin -Force -ErrorAction SilentlyContinue
            Write-Host "✓ 回收站已清空" -ForegroundColor Green
            $totalFreed += $rbSize
        } else {
            Write-Host "⊘ 跳过回收站" -ForegroundColor Gray
        }
    }
} catch {
    Write-Host "⚠ 无法访问回收站" -ForegroundColor Gray
}

# 5. Windows更新缓存
Write-Host "`n[5/8] 检查Windows更新缓存..." -ForegroundColor Cyan
$wuPath = "C:\Windows\SoftwareDistribution\Download"
if (Test-Path $wuPath) {
    $freed = Clean-Folder $wuPath "Windows更新缓存"
    $totalFreed += $freed
}

# 6. Windows日志
Write-Host "`n[6/8] 检查日志文件..." -ForegroundColor Cyan
$logPaths = @(
    "C:\Windows\Logs",
    "C:\Windows\System32\LogFiles",
    "$env:LOCALAPPDATA\Microsoft\Windows\INetCache"
)
foreach ($path in $logPaths) {
    if (Test-Path $path) {
        $freed = Clean-Folder $path "日志文件 ($(Split-Path $path -Leaf))"
        $totalFreed += $freed
    }
}

# 7. 崩溃转储文件
Write-Host "`n[7/8] 检查崩溃转储文件..." -ForegroundColor Cyan
$freed = Clean-Folder "$env:LOCALAPPDATA\CrashDumps" "崩溃转储"
$totalFreed += $freed

# 8. Windows Installer临时文件
Write-Host "`n[8/8] 检查Windows Installer缓存..." -ForegroundColor Cyan
$freed = Clean-Folder "C:\Windows\Temp\MSI" "Windows Installer临时文件"
$totalFreed += $freed

# 显示总结
$totalFreedGB = [math]::Round($totalFreed / 1GB, 2)
Write-Host "`n========================================" -ForegroundColor Green
Write-Host "清理完成! 共释放: $totalFreedGB GB" -ForegroundColor Green
Write-Host "========================================" -ForegroundColor Green
Write-Host ""

# 运行Windows自带磁盘清理
$runCleanmgr = Read-Host "是否运行Windows自带磁盘清理工具? (Y/N)"
if ($runCleanmgr -eq 'Y' -or $runCleanmgr -eq 'y') {
    Start-Process cleanmgr -ArgumentList "/d C:" -Wait
}
