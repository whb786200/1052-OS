# Clean updaters and caches
$totalCleared = 0

# 1. Updaters
$updaters = @(
    "C:\Users\19586\AppData\Local\@genieworkbuddy-desktop-updater",
    "C:\Users\19586\AppData\Local\bailongma-updater",
    "C:\Users\19586\AppData\Local\openscreen-updater"
)

foreach ($updater in $updaters) {
    if (Test-Path $updater) {
        $size = (Get-ChildItem $updater -Recurse -File -Force -ErrorAction SilentlyContinue | Measure-Object -Property Length -Sum).Sum / 1GB
        Remove-Item $updater -Recurse -Force -ErrorAction SilentlyContinue
        $totalCleared += $size
        Write-Host "Deleted: $([math]::Round($size, 2)) GB"
    }
}

# 2. Quark cache
$quarkPath = "C:\Users\19586\AppData\Local\QuarkCloudDrive\User Data\persistence"
if (Test-Path $quarkPath) {
    $before = (Get-ChildItem $quarkPath -Recurse -File -Force -ErrorAction SilentlyContinue | Measure-Object -Property Length -Sum).Sum / 1GB
    Get-ChildItem $quarkPath -Recurse -Force -ErrorAction SilentlyContinue | Remove-Item -Recurse -Force -ErrorAction SilentlyContinue
    $after = (Get-ChildItem $quarkPath -Recurse -File -Force -ErrorAction SilentlyContinue | Measure-Object -Property Length -Sum).Sum / 1GB
    $cleared = [math]::Round(($before - $after), 2)
    $totalCleared += $cleared
    Write-Host "Quark cache cleared: $cleared GB"
}

# 3. JianYing update
$updatePath = "C:\Users\19586\AppData\Local\JianyingPro\User Data\Download"
if (Test-Path $updatePath) {
    $before = (Get-ChildItem $updatePath -Recurse -File -Force -ErrorAction SilentlyContinue | Measure-Object -Property Length -Sum).Sum / 1GB
    Stop-Process -Name JianyingPro -Force -ErrorAction SilentlyContinue
    Start-Sleep -Seconds 1
    Get-ChildItem $updatePath -Force -ErrorAction SilentlyContinue | Remove-Item -Recurse -Force -ErrorAction SilentlyContinue
    $after = (Get-ChildItem $updatePath -Recurse -File -Force -ErrorAction SilentlyContinue | Measure-Object -Property Length -Sum).Sum / 1GB
    $cleared = [math]::Round(($before - $after), 2)
    $totalCleared += $cleared
    Write-Host "JianYing update cleared: $cleared GB"
}

# 4. Cache folder
$cachePath = "C:\Users\19586\AppData\Local\JianyingPro\User Data\Cache"
if (Test-Path $cachePath) {
    $before = (Get-ChildItem $cachePath -Recurse -File -Force -ErrorAction SilentlyContinue | Measure-Object -Property Length -Sum).Sum / 1GB
    Get-ChildItem $cachePath -Force -ErrorAction SilentlyContinue | Remove-Item -Recurse -Force -ErrorAction SilentlyContinue
    $after = (Get-ChildItem $cachePath -Recurse -File -Force -ErrorAction SilentlyContinue | Measure-Object -Property Length -Sum).Sum / 1GB
    $cleared = [math]::Round(($before - $after), 2)
    $totalCleared += $cleared
    Write-Host "JianYing cache cleared: $cleared GB"
}

# Result
$diskAfter = Get-WmiObject Win32_LogicalDisk -Filter "DeviceID='C:'"
$freeAfterGB = [math]::Round($diskAfter.FreeSpace / 1GB, 2)

Write-Host "`nTotal cleared: $totalCleared GB"
Write-Host "Current free: $freeAfterGB GB"
