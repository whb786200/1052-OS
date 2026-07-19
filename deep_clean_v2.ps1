Write-Host "=== 继续深度清理 C盘 ===" -ForegroundColor Green

$diskBefore = Get-WmiObject Win32_LogicalDisk -Filter "DeviceID='C:'"
$freeBeforeGB = [math]::Round($diskBefore.FreeSpace / 1GB, 2)
Write-Host "清理前可用空间: $freeBeforeGB GB`n"

$totalCleared = 0

# 1. 清理 QQ 缓存
Write-Host "[1/8] 清理 QQ 缓存..." -ForegroundColor Yellow
$qqPaths = @(
    "C:\Users\19586\AppData\Roaming\Tencent\QQ",
    "C:\Users\19586\AppData\Roaming\Tencent\QQBrowser"
)
foreach ($path in $qqPaths) {
    if (Test-Path $path) {
        $before = (Get-ChildItem $path -Recurse -File -Force -ErrorAction SilentlyContinue | Measure-Object -Property Length -Sum).Sum / 1GB
        # 关闭 QQ 进程
        Stop-Process -Name QQ -Force -ErrorAction SilentlyContinue
        Stop-Process -Name QQBrowser -Force -ErrorAction SilentlyContinue
        Start-Sleep -Seconds 1

        # 清理缓存文件
        $cacheFolders = @(
            "Cache",
            "Temp",
            "Logs",
            "Image",
            "Video",
            "FileRecv"
        )
        foreach ($folder in $cacheFolders) {
            $fullPath = Join-Path $path $folder
            if (Test-Path $fullPath) {
                Get-ChildItem $fullPath -Force -ErrorAction SilentlyContinue | Remove-Item -Recurse -Force -ErrorAction SilentlyContinue
            }
        }

        $after = (Get-ChildItem $path -Recurse -File -Force -ErrorAction SilentlyContinue | Measure-Object -Property Length -Sum).Sum / 1GB
        $cleared = [math]::Round($before - $after, 2)
        $totalCleared += $cleared
        Write-Host "  清理完成: $cleared GB" -ForegroundColor Green
    }
}
Write-Host ""

# 2. 清理微信缓存
Write-Host "[2/8] 清理微信缓存..." -ForegroundColor Yellow
$wechatPath = "C:\Users\19586\Documents\WeChat Files"
if (-not (Test-Path $wechatPath)) {
    $wechatPath = "C:\Users\19586\Documents\Tencent Files"
}
if (Test-Path $wechatPath) {
    $before = (Get-ChildItem $wechatPath -Recurse -File -Force -ErrorAction SilentlyContinue | Measure-Object -Property Length -Sum).Sum / 1GB

    # 关闭微信进程
    Stop-Process -Name WeChat -Force -ErrorAction SilentlyContinue
    Stop-Process -Name WechatBrowser -Force -ErrorAction SilentlyContinue
    Start-Sleep -Seconds 1

    # 清理缓存
    $cacheFolders = @(
        "Cache",
        "Temp",
        "Log",
        "Image",
        "Video",
        "FileStorage\Cache"
    )
    foreach ($folder in $cacheFolders) {
        Get-ChildItem $wechatPath -Filter $folder -Recurse -Directory -Force -ErrorAction SilentlyContinue | ForEach-Object {
            Get-ChildItem $_.FullName -Force -ErrorAction SilentlyContinue | Remove-Item -Recurse -Force -ErrorAction SilentlyContinue
        }
    }

    $after = (Get-ChildItem $wechatPath -Recurse -File -Force -ErrorAction SilentlyContinue | Measure-Object -Property Length -Sum).Sum / 1GB
    $cleared = [math]::Round($before - $after, 2)
    $totalCleared += $cleared
    Write-Host "  清理完成: $cleared GB" -ForegroundColor Green
} else {
    Write-Host "  未找到微信目录" -ForegroundColor Gray
}
Write-Host ""

# 3. 清理 WPS 缓存
Write-Host "[3/8] 清理 WPS 缓存..." -ForegroundColor Yellow
$wpsPath = "C:\Users\19586\AppData\Roaming\kingsoft"
if (Test-Path $wpsPath) {
    $before = (Get-ChildItem $wpsPath -Recurse -File -Force -ErrorAction SilentlyContinue | Measure-Object -Property Length -Sum).Sum / 1GB

    # 关闭 WPS 进程
    Stop-Process -Name wps -Force -ErrorAction SilentlyContinue
    Stop-Process -Name et -Force -ErrorAction SilentlyContinue
    Stop-Process -Name wpp -Force -ErrorAction SilentlyContinue
    Start-Sleep -Seconds 1

    # 清理缓存
    $cacheFolders = @(
        "Cache",
        "Temp",
        "Log",
        "backup"
    )
    foreach ($folder in $cacheFolders) {
        Get-ChildItem $wpsPath -Filter $folder -Recurse -Directory -Force -ErrorAction SilentlyContinue | ForEach-Object {
            Get-ChildItem $_.FullName -Force -ErrorAction SilentlyContinue | Remove-Item -Recurse -Force -ErrorAction SilentlyContinue
        }
    }

    $after = (Get-ChildItem $wpsPath -Recurse -File -Force -ErrorAction SilentlyContinue | Measure-Object -Property Length -Sum).Sum / 1GB
    $cleared = [math]::Round($before - $after, 2)
    $totalCleared += $cleared
    Write-Host "  清理完成: $cleared GB" -ForegroundColor Green
} else {
    Write-Host "  跳过" -ForegroundColor Gray
}
Write-Host ""

# 4. 清理 360 相关缓存
Write-Host "[4/8] 清理 360 缓存..." -ForegroundColor Yellow
$360Paths = @(
    "C:\Users\19586\AppData\Roaming\360se6",
    "C:\Users\19586\AppData\Roaming\360Game5",
    "C:\Users\19586\AppData\Roaming\360huabao",
    "C:\Users\19586\AppData\Roaming\360Safe"
)
foreach ($path in $360Paths) {
    if (Test-Path $path) {
        $before = (Get-ChildItem $path -Recurse -File -Force -ErrorAction SilentlyContinue | Measure-Object -Property Length -Sum).Sum / 1GB

        # 清理缓存文件夹
        $cacheFolders = @("Cache", "Temp", "Logs", "User Data\Default\Cache")
        foreach ($folder in $cacheFolders) {
            $fullPath = Join-Path $path $folder
            if (Test-Path $fullPath) {
                Get-ChildItem $fullPath -Force -ErrorAction SilentlyContinue | Remove-Item -Recurse -Force -ErrorAction SilentlyContinue
            }
        }

        $after = (Get-ChildItem $path -Recurse -File -Force -ErrorAction SilentlyContinue | Measure-Object -Property Length -Sum).Sum / 1GB
        $cleared = [math]::Round($before - $after, 2)
        $totalCleared += $cleared
        Write-Host "  $($path.Split('\')[-1]): $cleared GB" -ForegroundColor Green
    }
}
Write-Host ""

# 5. 清理 Windows 更新清理（使用 Dism）
Write-Host "[5/8] 运行 Windows 更新清理..." -ForegroundColor Yellow
try {
    Stop-Service wuauserv -Force -ErrorAction SilentlyContinue
    Start-Sleep -Seconds 2

    # 清理 Windows 更新缓存
    $wuPath = "C:\Windows\SoftwareDistribution"
    if (Test-Path $wuPath) {
        $before = (Get-ChildItem $wuPath -Recurse -File -Force -ErrorAction SilentlyContinue | Measure-Object -Property Length -Sum).Sum / 1GB
        # 只清理 Download 文件夹
        Get-ChildItem "$wuPath\Download" -Force -ErrorAction SilentlyContinue | Remove-Item -Recurse -Force -ErrorAction SilentlyContinue
        $after = (Get-ChildItem $wuPath -Recurse -File -Force -ErrorAction SilentlyContinue | Measure-Object -Property Length -Sum).Sum / 1GB
        $cleared = [math]::Round($before - $after, 2)
        $totalCleared += $cleared
        Write-Host "  清理完成: $cleared GB" -ForegroundColor Green
    }

    Start-Service wuauserv -ErrorAction SilentlyContinue
} catch {
    Write-Host "  跳过（需要管理员权限）" -ForegroundColor Gray
}
Write-Host ""

# 6. 清理 Windows Defender 扫描历史
Write-Host "[6/8] 清理 Windows Defender 历史..." -ForegroundColor Yellow
$defenderPaths = @(
    "C:\ProgramData\Microsoft\Windows Defender\Scans\History",
    "C:\ProgramData\Microsoft\Windows Defender\LocalCopy"
)
foreach ($path in $defenderPaths) {
    if (Test-Path $path) {
        $before = (Get-ChildItem $path -Recurse -File -Force -ErrorAction SilentlyContinue | Measure-Object -Property Length -Sum).Sum / 1GB
        Get-ChildItem $path -Force -ErrorAction SilentlyContinue | Remove-Item -Recurse -Force -ErrorAction SilentlyContinue
        $after = (Get-ChildItem $path -Recurse -File -Force -ErrorAction SilentlyContinue | Measure-Object -Property Length -Sum).Sum / 1GB
        $cleared = [math]::Round($before - $after, 2)
        $totalCleared += $cleared
        Write-Host "  清理完成: $cleared GB" -ForegroundColor Green
    }
}
Write-Host ""

# 7. 清理 Windows 组件存储（使用 Dism）
Write-Host "[7/8] 清理 Windows 组件存储..." -ForegroundColor Yellow
try {
    Write-Host "  正在运行 Dism /Online /Cleanup-Image /StartComponentCleanup..." -ForegroundColor Gray
    Dism.exe /online /Cleanup-Image /StartComponentCleanup /ResetBase | Out-Null
    Write-Host "  完成" -ForegroundColor Green
} catch {
    Write-Host "  跳过" -ForegroundColor Gray
}
Write-Host ""

# 8. 清理系统还原点（只清理旧的）
Write-Host "[8/8] 清理系统还原点..." -ForegroundColor Yellow
try {
    $restorePoints = Get-ComputerRestorePoint -ErrorAction SilentlyContinue
    if ($restorePoints -and $restorePoints.Count -gt 3) {
        # 删除最旧的还原点
        Write-Host "  发现 $($restorePoints.Count) 个还原点" -ForegroundColor Gray
        # 使用 vssadmin 删除
        Start-Process vssadmin -ArgumentList "delete shadows /for=C: /oldest /quiet" -Wait -ErrorAction SilentlyContinue
        Write-Host "  清理完成" -ForegroundColor Green
    } else {
        Write-Host "  还原点数量正常" -ForegroundColor Gray
    }
} catch {
    Write-Host "  跳过" -ForegroundColor Gray
}
Write-Host ""

# 显示最终结果
$diskAfter = Get-WmiObject Win32_LogicalDisk -Filter "DeviceID='C:'"
$freeAfterGB = [math]::Round($diskAfter.FreeSpace / 1GB, 2)
$freedGB = [math]::Round(($diskAfter.FreeSpace - $diskBefore.FreeSpace) / 1GB, 2)

Write-Host "=== 深度清理完成 ===" -ForegroundColor Green
Write-Host "本次释放: $freedGB GB"
Write-Host "当前可用: $freeAfterGB GB"
Write-Host "清理率: $([math]::Round(($freedGB / $freeBeforeGB) * 100, 1))%"
