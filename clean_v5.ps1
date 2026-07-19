# 继续深度清理 - 第五批

$totalCleared = 0

# 1. 清理 WPSDrive
Write-Host "=== Clean WPSDrive ===" -ForegroundColor Green
$wpsDrivePath = "C:\Users\19586\WPSDrive"
if (Test-Path $wpsDrivePath) {
    $before = (Get-ChildItem $wpsDrivePath -Recurse -File -Force -EA SilentlyContinue | Measure-Object -Property Length -Sum).Sum / 1GB
    Write-Host "Before: $([math]::Round($before, 2)) GB"

    Stop-Process -Name "wps*" -Force -EA SilentlyContinue
    Start-Sleep -Seconds 1

    # 只删除缓存和临时文件，保留用户文件
    $cacheFolders = @("Cache", "Temp", "Logs", "backup")
    foreach ($folder in $cacheFolders) {
        $fullPath = Join-Path $wpsDrivePath $folder
        if (Test-Path $fullPath) {
            Get-ChildItem $fullPath -Recurse -Force -EA SilentlyContinue | Remove-Item -Recurse -Force -EA SilentlyContinue
        }
    }

    $after = (Get-ChildItem $wpsDrivePath -Recurse -File -Force -EA SilentlyContinue | Measure-Object -Property Length -Sum).Sum / 1GB
    $cleared = [math]::Round($before - $after, 2)
    $totalCleared += $cleared
    Write-Host "After: $([math]::Round($after, 2)) GB (Cleared: $cleared GB)`n"
}

# 2. 移动文档到 D 盘
Write-Host "=== Move Documents to D ===" -ForegroundColor Green
$docsPath = "C:\Users\19586\Documents"
$targetDocsPath = "D:\Documents"

$dDrive = Get-WmiObject Win32_LogicalDisk -Filter "DeviceID='D:'" -EA SilentlyContinue
if ($dDrive -and (Test-Path $docsPath)) {
    $docsSize = (Get-ChildItem $docsPath -Recurse -File -Force -EA SilentlyContinue | Measure-Object -Property Length -Sum).Sum / 1GB
    $dFreeGB = [math]::Round($dDrive.FreeSpace / 1GB, 2)

    Write-Host "Documents size: $([math]::Round($docsSize, 2)) GB"
    Write-Host "D drive free: $dFreeGB GB`n"

    if ($dFreeGB -gt $docsSize + 1) {
        # Create target
        if (-not (Test-Path $targetDocsPath)) {
            New-Item -Path $targetDocsPath -ItemType Directory -Force | Out-Null
        }

        # Move all files
        Get-ChildItem $docsPath -Force -EA SilentlyContinue | ForEach-Object {
            $destPath = Join-Path $targetDocsPath $_.Name

            # Handle duplicate names
            $counter = 1
            $baseName = $_.Name
            while (Test-Path $destPath) {
                $nameWithoutExt = [System.IO.Path]::GetFileNameWithoutExtension($baseName)
                $ext = [System.IO.Path]::GetExtension($baseName)
                $newName = "$nameWithoutExt`_$counter$ext"
                $destPath = Join-Path $targetDocsPath $newName
                $counter++
            }

            Move-Item -Path $_.FullName -Destination $destPath -Force -EA SilentlyContinue
            Write-Host "  Moved: $($_.Name)"
        }

        $movedGB = [math]::Round($docsSize, 2)
        Write-Host "`nTotal moved: $movedGB GB to $targetDocsPath" -ForegroundColor Green

        # Create shortcut
        $shell = New-Object -ComObject WScript.Shell
        $shortcut = $shell.CreateShortcut("$docsPath\Documents.lnk")
        $shortcut.TargetPath = $targetDocsPath
        $shortcut.Save()
        Write-Host "Shortcut created`n"

        $totalCleared += $docsSize
    } else {
        Write-Host "Not enough space on D drive`n"
    }
}

# 3. 清理 Rust 工具链
Write-Host "=== Clean Rust toolchain ===" -ForegroundColor Green
$rustupPath = "C:\Users\19586\.rustup"
$cargoPath = "C:\Users\19586\.cargo"

if (Test-Path $rustupPath) {
    $before = (Get-ChildItem $rustupPath -Recurse -File -Force -EA SilentlyContinue | Measure-Object -Property Length -Sum).Sum / 1GB
    Write-Host "Rustup: $([math]::Round($before, 2)) GB"

    # 只删除旧的 toolchain，保留最新版
    $toolchainsPath = Join-Path $rustupPath "toolchains"
    if (Test-Path $toolchainsPath) {
        Get-ChildItem $toolchainsPath -Directory -EA SilentlyContinue | Where-Object { $_.Name -notlike "stable*" } | ForEach-Object {
            Remove-Item $_.FullName -Recurse -Force -EA SilentlyContinue
            Write-Host "  Removed: $($_.Name)"
        }
    }

    $after = (Get-ChildItem $rustupPath -Recurse -File -Force -EA SilentlyContinue | Measure-Object -Property Length -Sum).Sum / 1GB
    $cleared = [math]::Round($before - $after, 2)
    $totalCleared += $cleared
    Write-Host "Cleared: $cleared GB`n"
}

if (Test-Path $cargoPath) {
    $before = (Get-ChildItem $cargoPath -Recurse -File -Force -EA SilentlyContinue | Measure-Object -Property Length -Sum).Sum / 1GB
    Write-Host "Cargo: $([math]::Round($before, 2)) GB"

    # 清理缓存
    $cacheFolders = @("registry", "git", "bin")
    foreach ($folder in $cacheFolders) {
        $folderPath = Join-Path $cargoPath $folder
        if (Test-Path $folderPath) {
            Get-ChildItem $folderPath -Recurse -Force -EA SilentlyContinue | Where-Object { $_.LastAccessTime -lt (Get-Date).AddDays(-30) } | Remove-Item -Recurse -Force -EA SilentlyContinue
        }
    }

    $after = (Get-ChildItem $cargoPath -Recurse -File -Force -EA SilentlyContinue | Measure-Object -Property Length -Sum).Sum / 1GB
    $cleared = [math]::Round($before - $after, 2)
    $totalCleared += $cleared
    Write-Host "Cleared: $cleared GB`n"
}

# 4. 清理 Go 缓存
Write-Host "=== Clean Go cache ===" -ForegroundColor Green
$goPath = "C:\Users\19586\go"
if (Test-Path $goPath) {
    $before = (Get-ChildItem $goPath -Recurse -File -Force -EA SilentlyContinue | Measure-Object -Property Length -Sum).Sum / 1GB
    Write-Host "Go: $([math]::Round($before, 2)) GB"

    # 只删除 pkg/mod 缓存
    $modCache = Join-Path $goPath "pkg\mod"
    if (Test-Path $modCache) {
        Get-ChildItem $modCache -Recurse -Force -EA SilentlyContinue | Remove-Item -Recurse -Force -EA SilentlyContinue
    }

    $after = (Get-ChildItem $goPath -Recurse -File -Force -EA SilentlyContinue | Measure-Object -Property Length -Sum).Sum / 1GB
    $cleared = [math]::Round($before - $after, 2)
    $totalCleared += $cleared
    Write-Host "Cleared: $cleared GB`n"
}

# 5. 清理微信缓存（如果存在）
Write-Host "=== Clean WeChat cache ===" -ForegroundColor Green
$wechatPaths = @(
    "C:\Users\19586\Documents\WeChat Files",
    "C:\Users\19586\Documents\Tencent Files"
)
foreach ($path in $wechatPaths) {
    if (Test-Path $path) {
        $before = (Get-ChildItem $path -Recurse -File -Force -EA SilentlyContinue | Measure-Object -Property Length -Sum).Sum / 1GB
        Write-Host "WeChat: $([math]::Round($before, 2)) GB"

        Stop-Process -Name "WeChat*" -Force -EA SilentlyContinue
        Start-Sleep -Seconds 1

        # 清理 Cache 和 Temp
        Get-ChildItem $path -Filter "Cache" -Recurse -Directory -Force -EA SilentlyContinue | ForEach-Object {
            Get-ChildItem $_.FullName -Force -EA SilentlyContinue | Remove-Item -Recurse -Force -EA SilentlyContinue
        }

        Get-ChildItem $path -Filter "Temp" -Recurse -Directory -Force -EA SilentlyContinue | ForEach-Object {
            Get-ChildItem $_.FullName -Force -EA SilentlyContinue | Remove-Item -Recurse -Force -EA SilentlyContinue
        }

        $after = (Get-ChildItem $path -Recurse -File -Force -EA SilentlyContinue | Measure-Object -Property Length -Sum).Sum / 1GB
        $cleared = [math]::Round($before - $after, 2)
        $totalCleared += $cleared
        Write-Host "Cleared: $cleared GB`n"
    }
}

# 结果显示
$diskAfter = Get-WmiObject Win32_LogicalDisk -Filter "DeviceID='C:'"
$freeAfterGB = [math]::Round($diskAfter.FreeSpace / 1GB, 2)

Write-Host "=== Complete ===" -ForegroundColor Green
Write-Host "This run cleared: $totalCleared GB"
Write-Host "Current free space: $freeAfterGB GB"
