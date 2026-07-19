# 查找特定类型的大文件

Write-Host "=== 查找可安全删除的文件 ===" -ForegroundColor Green

# 1. 查找安装包/更新程序
Write-Host "`n[1/6] 查找安装包和更新程序..." -ForegroundColor Cyan
$installers = @()
$installerPatterns = @(
    "C:\Users\19586\AppData\Local\*\*update*.exe",
    "C:\Users\19586\AppData\Local\*\*setup*.exe",
    "C:\Users\19586\AppData\Local\*\*installer*.exe",
    "C:\Users\19586\Downloads\*.exe",
    "C:\Users\19586\Downloads\*.msi"
)

foreach ($pattern in $installerPatterns) {
    Get-ChildItem $pattern -Force -ErrorAction SilentlyContinue | Where-Object { $_.Length -gt 50MB } | ForEach-Object {
        $sizeGB = [math]::Round($_.Length / 1GB, 2)
        Write-Host "$sizeGB GB  $($_.FullName)"
    }
}

# 2. 查找浏览器缓存数据库
Write-Host "`n[2/6] 查找浏览器缓存数据库..." -ForegroundColor Cyan
$browserCaches = @(
    "C:\Users\19586\AppData\Local\Google\Chrome\User Data\*\Cache",
    "C:\Users\19586\AppData\Local\Microsoft\Edge\User Data\*\Cache",
    "C:\Users\19586\AppData\Local\QuarkCloudDrive\User Data"
)
foreach ($path in $browserCaches) {
    Get-ChildItem $path -Recurse -Filter "*.db" -Force -ErrorAction SilentlyContinue | Where-Object { $_.Length -gt 50MB } | ForEach-Object {
        $sizeGB = [math]::Round($_.Length / 1GB, 2)
        Write-Host "$sizeGB GB  $($_.FullName)"
    }
}

# 3. 查找重复的 Chromium 实例
Write-Host "`n[3/6] 查找重复的浏览器引擎..." -ForegroundColor Cyan
$chromePaths = @(
    "C:\Users\19586\AppData\Local\ms-playwright",
    "C:\Users\19586\AppData\Roaming\browseract",
    "C:\Users\19586\AppData\Local\ima.copilot"
)
foreach ($path in $chromePaths) {
    if (Test-Path $path) {
        $size = (Get-ChildItem $path -Recurse -File -Force -ErrorAction SilentlyContinue | Measure-Object -Property Length -Sum).Sum / 1GB
        Write-Host "$([math]::Round($size, 2)) GB  $path"
    }
}

# 4. 查找 Python 重复安装
Write-Host "`n[4/6] 查找 Python 安装..." -ForegroundColor Cyan
$pythonPaths = @(
    "C:\Users\19586\AppData\Local\Programs\Python",
    "C:\Users\19586\AppData\Roaming\Python",
    "C:\Python*"
)
foreach ($path in $pythonPaths) {
    Get-ChildItem $path -Directory -Force -ErrorAction SilentlyContinue | ForEach-Object {
        $size = (Get-ChildItem $_.FullName -Recurse -File -Force -ErrorAction SilentlyContinue | Measure-Object -Property Length -Sum).Sum / 1GB
        if ($size -gt 1) {
            Write-Host "$([math]::Round($size, 2)) GB  $($_.FullName)"
        }
    }
}

# 5. 查找 Rust/Cargo 缓存
Write-Host "`n[5/6] 查找 Rust 缓存..." -ForegroundColor Cyan
$rustPaths = @(
    "C:\Users\19586\.rustup",
    "C:\Users\19586\.cargo"
)
foreach ($path in $rustPaths) {
    if (Test-Path $path) {
        $size = (Get-ChildItem $path -Recurse -File -Force -ErrorAction SilentlyContinue | Measure-Object -Property Length -Sum).Sum / 1GB
        Write-Host "$([math]::Round($size, 2)) GB  $path"
    }
}

# 6. 查找旧的应用程序数据
Write-Host "`n[6/6] 查找可能的旧程序..." -ForegroundColor Cyan
$oldApps = @(
    "C:\Users\19586\AppData\Local\Old",
    "C:\Users\19586\AppData\Roaming\360*",
    "C:\Users\19586\AppData\Local\*Old*"
)
foreach ($path in $oldApps) {
    Get-ChildItem $path -Directory -Force -ErrorAction SilentlyContinue | ForEach-Object {
        $size = (Get-ChildItem $_.FullName -Recurse -File -Force -ErrorAction SilentlyContinue | Measure-Object -Property Length -Sum).Sum / 1GB
        if ($size -gt 0.5) {
            Write-Host "$([math]::Round($size, 2)) GB  $($_.FullName)"
        }
    }
}
