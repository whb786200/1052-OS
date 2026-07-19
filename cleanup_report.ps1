Write-Host "=== C Drive Cleanup Report ===" -ForegroundColor Green
Write-Host ""

# Check temp folders
Write-Host "=== Temp Folders ==="
$tempPath = $env:TEMP
$tempSize = (Get-ChildItem $tempPath -Recurse -ErrorAction SilentlyContinue | Measure-Object -Property Length -Sum).Sum
Write-Host "User Temp: $([math]::Round($tempSize / 1GB, 2)) GB"

$winTemp = "C:\Windows\Temp"
if (Test-Path $winTemp) {
    $winTempSize = (Get-ChildItem $winTemp -Recurse -ErrorAction SilentlyContinue | Measure-Object -Property Length -Sum).Sum
    Write-Host "Windows Temp: $([math]::Round($winTempSize / 1GB, 2)) GB"
}

# Check Downloads folder
$downloads = "$env:USERPROFILE\Downloads"
if (Test-Path $downloads) {
    $dlSize = (Get-ChildItem $downloads -Recurse -ErrorAction SilentlyContinue | Measure-Object -Property Length -Sum).Sum
    Write-Host "Downloads: $([math]::Round($dlSize / 1GB, 2)) GB"
}

# Check Desktop
$desktop = "$env:USERPROFILE\Desktop"
if (Test-Path $desktop) {
    $deskSize = (Get-ChildItem $desktop -Recurse -ErrorAction SilentlyContinue | Measure-Object -Property Length -Sum).Sum
    Write-Host "Desktop: $([math]::Round($deskSize / 1GB, 2)) GB"
}

Write-Host ""

# Check Windows Update
Write-Host "=== Windows Update ==="
$wuPath = "C:\Windows\SoftwareDistribution\Download"
if (Test-Path $wuPath) {
    $wuSize = (Get-ChildItem $wuPath -Recurse -ErrorAction SilentlyContinue | Measure-Object -Property Length -Sum).Sum
    Write-Host "Windows Update Cache: $([math]::Round($wuSize / 1GB, 2)) GB"
}

# Check Windows Temp
Write-Host ""
Write-Host "=== Common Cache Locations ==="
$paths = @(
    "$env:LOCALAPPDATA\Microsoft\Windows\INetCache",
    "$env:LOCALAPPDATA\Microsoft\Windows\WebCache",
    "$env:LOCALAPPDATA\CrashDumps"
)
foreach ($path in $paths) {
    if (Test-Path $path) {
        $size = (Get-ChildItem $path -Recurse -ErrorAction SilentlyContinue | Measure-Object -Property Length -Sum).Sum
        $name = Split-Path $path -Leaf
        Write-Host "$name : $([math]::Round($size / 1GB, 2)) GB"
    }
}

# Check Windows logs
$logPath = "C:\log"
if (Test-Path $logPath) {
    $logSize = (Get-ChildItem $logPath -Recurse -ErrorAction SilentlyContinue | Measure-Object -Property Length -Sum).Sum
    Write-Host ""
    Write-Host "Log folder: $([math]::Round($logSize / 1GB, 2)) GB"
}

# Check Windows.old
if (Test-Path "C:\Windows.old") {
    $oldSize = (Get-ChildItem "C:\Windows.old" -Recurse -ErrorAction SilentlyContinue | Measure-Object -Property Length -Sum).Sum
    Write-Host "Windows.old: $([math]::Round($oldSize / 1GB, 2)) GB"
}

Write-Host ""
Write-Host "=== Ready to Clean ===" -ForegroundColor Yellow
