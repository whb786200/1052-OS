# 最终清理阶段

$totalCleared = 0

# 1. 清理 360 相关
Write-Host "Cleaning 360 software..." -ForegroundColor Yellow
$360Paths = @(
    "C:\Users\19586\AppData\Roaming\360se6",
    "C:\Users\19586\AppData\Roaming\360Game5",
    "C:\Users\19586\AppData\Roaming\360huabao",
    "C:\Users\19586\AppData\Roaming\360Safe"
)
foreach ($path in $360Paths) {
    if (Test-Path $path) {
        Stop-Process -Name "360*" -Force -ErrorAction SilentlyContinue

        # 只清理缓存
        $before = (Get-ChildItem $path -Recurse -File -Force -ErrorAction SilentlyContinue | Measure-Object -Property Length -Sum).Sum / 1GB

        $cacheFolders = @("Cache", "Temp", "Logs", "User Data\Default\Cache")
        foreach ($folder in $cacheFolders) {
            Get-ChildItem $path -Filter $folder -Recurse -Directory -Force -ErrorAction SilentlyContinue | ForEach-Object {
                Get-ChildItem $_.FullName -Force -ErrorAction SilentlyContinue | Remove-Item -Recurse -Force -ErrorAction SilentlyContinue
            }
        }

        $after = (Get-ChildItem $path -Recurse -File -Force -ErrorAction SilentlyContinue | Measure-Object -Property Length -Sum).Sum / 1GB
        $cleared = [math]::Round($before - $after, 2)
        $totalCleared += $cleared
        Write-Host "  360 cache cleared: $cleared GB"
    }
}

# 2. 清理 WorkBuddy 缓存
Write-Host "`nCleaning WorkBuddy..." -ForegroundColor Yellow
$wbPaths = @(
    "C:\Users\19586\AppData\Roaming\WorkBuddy",
    "C:\Users\19586\.workbuddy"
)
foreach ($path in $wbPaths) {
    if (Test-Path $path) {
        Stop-Process -Name "WorkBuddy*" -Force -ErrorAction SilentlyContinue
        Start-Sleep -Seconds 1

        $before = (Get-ChildItem $path -Recurse -File -Force -ErrorAction SilentlyContinue | Measure-Object -Property Length -Sum).Sum / 1GB

        $cacheFolders = @("Cache", "Temp", "Logs", "logs")
        foreach ($folder in $cacheFolders) {
            Get-ChildItem $path -Filter $folder -Recurse -Directory -Force -ErrorAction SilentlyContinue | ForEach-Object {
                Get-ChildItem $_.FullName -Force -ErrorAction SilentlyContinue | Remove-Item -Recurse -Force -ErrorAction SilentlyContinue
            }
        }

        $after = (Get-ChildItem $path -Recurse -File -Force -ErrorAction SilentlyContinue | Measure-Object -Property Length -Sum).Sum / 1GB
        $cleared = [math]::Round($before - $after, 2)
        $totalCleared += $cleared
        Write-Host "  WorkBuddy cache cleared: $cleared GB"
    }
}

# 3. 清理 .cache 文件夹
Write-Host "`nCleaning .cache folder..." -ForegroundColor Yellow
$cachePath = "C:\Users\19586\.cache"
if (Test-Path $cachePath) {
    $before = (Get-ChildItem $cachePath -Recurse -File -Force -ErrorAction SilentlyContinue | Measure-Object -Property Length -Sum).Sum / 1GB
    Get-ChildItem $cachePath -Force -ErrorAction SilentlyContinue | Remove-Item -Recurse -Force -ErrorAction SilentlyContinue
    $after = (Get-ChildItem $cachePath -Recurse -File -Force -ErrorAction SilentlyContinue | Measure-Object -Property Length -Sum).Sum / 1GB
    $cleared = [math]::Round($before - $after, 2)
    $totalCleared += $cleared
    Write-Host "  .cache cleared: $cleared GB"
}

# 4. 清理 CodeBuddy 缓存
Write-Host "`nCleaning CodeBuddy..." -ForegroundColor Yellow
$cbPaths = @(
    "C:\Users\19586\AppData\Roaming\CodeBuddy CN",
    "C:\Users\19586\.codebuddy"
)
foreach ($path in $cbPaths) {
    if (Test-Path $path) {
        Stop-Process -Name "CodeBuddy*" -Force -ErrorAction SilentlyContinue

        $before = (Get-ChildItem $path -Recurse -File -Force -ErrorAction SilentlyContinue | Measure-Object -Property Length -Sum).Sum / 1GB

        $cacheFolders = @("Cache", "Temp", "logs")
        foreach ($folder in $cacheFolders) {
            Get-ChildItem $path -Filter $folder -Recurse -Directory -Force -ErrorAction SilentlyContinue | ForEach-Object {
                Get-ChildItem $_.FullName -Force -ErrorAction SilentlyContinue | Remove-Item -Recurse -Force -ErrorAction SilentlyContinue
            }
        }

        $after = (Get-ChildItem $path -Recurse -File -Force -ErrorAction SilentlyContinue | Measure-Object -Property Length -Sum).Sum / 1GB
        $cleared = [math]::Round($before - $after, 2)
        $totalCleared += $cleared
        Write-Host "  CodeBuddy cache cleared: $cleared GB"
    }
}

# 5. 清理 Windows 临时文件 (再次)
Write-Host "`nCleaning Windows temp files again..." -ForegroundColor Yellow
$tempPaths = @("C:\Windows\Temp", "$env:TEMP")
foreach ($path in $tempPaths) {
    if (Test-Path $path) {
        $before = (Get-ChildItem $path -Recurse -File -Force -ErrorAction SilentlyContinue | Measure-Object -Property Length -Sum).Sum / 1GB
        Get-ChildItem $path -Force -ErrorAction SilentlyContinue | Remove-Item -Recurse -Force -ErrorAction SilentlyContinue
        $after = (Get-ChildItem $path -Recurse -File -Force -ErrorAction SilentlyContinue | Measure-Object -Property Length -Sum).Sum / 1GB
        $cleared = [math]::Round($before - $after, 2)
        $totalCleared += $cleared
        Write-Host "  Temp cleared: $cleared GB"
    }
}

# 6. 清理 Cargo 缓存 (Rust)
Write-Host "`nCleaning Cargo cache..." -ForegroundColor Yellow
$cargoPath = "C:\Users\19586\.cargo"
if (Test-Path $cargoPath) {
    $before = (Get-ChildItem $cargoPath -Recurse -File -Force -ErrorAction SilentlyContinue | Measure-Object -Property Length -Sum).Sum / 1GB

    # 只清理 registry 和 git 缓存
    $cargoCachePaths = @(
        "registry",
        "git"
    )
    foreach ($folder in $cargoCachePaths) {
        $folderPath = Join-Path $cargoPath $folder
        if (Test-Path $folderPath) {
            Get-ChildItem $folderPath -Recurse -Force -ErrorAction SilentlyContinue | Where-Object { $_.LastAccessTime -lt (Get-Date).AddDays(-60) } | Remove-Item -Recurse -Force -ErrorAction SilentlyContinue
        }
    }

    $after = (Get-ChildItem $cargoPath -Recurse -File -Force -ErrorAction SilentlyContinue | Measure-Object -Property Length -Sum).Sum / 1GB
    $cleared = [math]::Round($before - $after, 2)
    $totalCleared += $cleared
    Write-Host "  Cargo cache cleared: $cleared GB"
}

# Result
$diskAfter = Get-WmiObject Win32_LogicalDisk -Filter "DeviceID='C:'"
$freeAfterGB = [math]::Round($diskAfter.FreeSpace / 1GB, 2)

Write-Host "`n=== Final Result ===" -ForegroundColor Green
Write-Host "This run cleared: $totalCleared GB"
Write-Host "Current free space: $freeAfterGB GB"
