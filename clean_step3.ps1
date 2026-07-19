$totalCleared = 0

# 1. Clean QQ
Write-Host "Cleaning QQ cache..." -ForegroundColor Green
$qqPath = "C:\Users\19586\AppData\Roaming\Tencent"
if (Test-Path $qqPath) {
    $before = (Get-ChildItem $qqPath -Recurse -File -Force -ErrorAction SilentlyContinue | Measure-Object -Property Length -Sum).Sum / 1GB
    Write-Host "Before: $([math]::Round($before,2)) GB"

    Stop-Process -Name "QQ*" -Force -ErrorAction SilentlyContinue
    Stop-Process -Name "Tencent*" -Force -ErrorAction SilentlyContinue
    Start-Sleep -Seconds 2

    # Delete cache folders
    $folders = @("QQ\Cache","QQ\Temp","QQ\Logs","QQ\Image","QQ\Video","QQ\FileRecv","QQBrowser\Cache","QQBrowser\Temp","QQBrowser\Logs","Logs")
    foreach ($folder in $folders) {
        $fullPath = Join-Path $qqPath $folder
        if (Test-Path $fullPath) {
            Get-ChildItem $fullPath -Recurse -Force -ErrorAction SilentlyContinue | Remove-Item -Recurse -Force -ErrorAction SilentlyContinue
        }
    }

    $after = (Get-ChildItem $qqPath -Recurse -File -Force -ErrorAction SilentlyContinue | Measure-Object -Property Length -Sum).Sum / 1GB
    $cleared = [math]::Round($before - $after, 2)
    $totalCleared += $cleared
    Write-Host "After: $([math]::Round($after,2)) GB (Cleared: $cleared GB)`n"
}

# 2. Clean WPS
Write-Host "Cleaning WPS..." -ForegroundColor Green
$wpsPath = "C:\Users\19586\AppData\Roaming\kingsoft"
if (Test-Path $wpsPath) {
    $before = (Get-ChildItem $wpsPath -Recurse -File -Force -ErrorAction SilentlyContinue | Measure-Object -Property Length -Sum).Sum / 1GB
    Write-Host "Before: $([math]::Round($before,2)) GB"

    Stop-Process -Name "wps*" -Force -ErrorAction SilentlyContinue
    Stop-Process -Name "et*" -Force -ErrorAction SilentlyContinue
    Stop-Process -Name "wpp*" -Force -ErrorAction SilentlyContinue
    Start-Sleep -Seconds 2

    $folders = @("Cache","Temp","Logs","backup","update")
    foreach ($folder in $folders) {
        $fullPath = Join-Path $wpsPath $folder
        if (Test-Path $fullPath) {
            Get-ChildItem $fullPath -Recurse -Force -ErrorAction SilentlyContinue | Remove-Item -Recurse -Force -ErrorAction SilentlyContinue
        }
    }

    $after = (Get-ChildItem $wpsPath -Recurse -File -Force -ErrorAction SilentlyContinue | Measure-Object -Property Length -Sum).Sum / 1GB
    $cleared = [math]::Round($before - $after, 2)
    $totalCleared += $cleared
    Write-Host "After: $([math]::Round($after,2)) GB (Cleared: $cleared GB)`n"
}

# 3. Clean Python 3.11
Write-Host "Cleaning Python 3.11..." -ForegroundColor Green
$py311Path = "C:\Users\19586\AppData\Roaming\Python\Python311"
if (Test-Path $py311Path) {
    $before = (Get-ChildItem $py311Path -Recurse -File -Force -ErrorAction SilentlyContinue | Measure-Object -Property Length -Sum).Sum / 1GB
    Write-Host "Before: $([math]::Round($before,2)) GB"

    $py313exists = Test-Path "C:\Users\19586\AppData\Local\Programs\Python\Python313"
    if ($py313exists) {
        Write-Host "Python 3.13 exists, removing 3.11..."
        Remove-Item $py311Path -Recurse -Force -ErrorAction SilentlyContinue
    } else {
        Write-Host "Python 3.13 not found, skipping"
    }

    $after = (Get-ChildItem $py311Path -Recurse -File -Force -ErrorAction SilentlyContinue | Measure-Object -Property Length -Sum).Sum / 1GB
    $cleared = [math]::Round($before - $after, 2)
    $totalCleared += $cleared
    Write-Host "Cleared: $cleared GB`n"
}

# 4. Clean 360
Write-Host "Cleaning 360 products..." -ForegroundColor Green
$360Paths = @(
    "C:\Users\19586\AppData\Roaming\360se6",
    "C:\Users\19586\AppData\Roaming\360Game5",
    "C:\Users\19586\AppData\Roaming\360huabao",
    "C:\Users\19586\AppData\Roaming\360Safe"
)
foreach ($path in $360Paths) {
    if (Test-Path $path) {
        $before = (Get-ChildItem $path -Recurse -File -Force -ErrorAction SilentlyContinue | Measure-Object -Property Length -Sum).Sum / 1GB
        Write-Host "  $($path.Split('\')[-1]): $([math]::Round($before,2)) GB"
        Remove-Item $path -Recurse -Force -ErrorAction SilentlyContinue
    }
}
Write-Host ""

# Result
$diskAfter = Get-WmiObject Win32_LogicalDisk -Filter "DeviceID='C:'"
$freeAfterGB = [math]::Round($diskAfter.FreeSpace / 1GB, 2)

Write-Host "=== Complete ===" -ForegroundColor Green
Write-Host "Cleared: $totalCleared GB"
Write-Host "Free: $freeAfterGB GB"
