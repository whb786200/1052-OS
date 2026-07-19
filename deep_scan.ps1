Write-Host "=== 深度扫描用户目录 ===" -ForegroundColor Green

$userPath = "C:\Users\19586"

# 扫描一级子目录
Write-Host "`n扫描主要目录大小..." -ForegroundColor Cyan
Get-ChildItem $userPath -Directory -Force -ErrorAction SilentlyContinue | ForEach-Object {
    $size = (Get-ChildItem $_.FullName -Recurse -File -Force -ErrorAction SilentlyContinue | Measure-Object -Property Length -Sum).Sum / 1GB
    [PSCustomObject]@{
        Name = $_.Name
        SizeGB = [math]::Round($size, 2)
    }
} | Sort-Object SizeGB -Descending | Format-Table -AutoSize

# 检查常见大文件位置
Write-Host "`n检查常见大文件位置..." -ForegroundColor Cyan

$checkPaths = @(
    "Downloads",
    "Desktop",
    "Documents",
    "AppData\Local\Temp",
    "AppData\Roaming",
    "AppData\Local\Google",
    "AppData\Roaming\Microsoft\Teams",
    "AppData\Roaming\Discord",
    "AppData\Local\Microsoft\Edge",
    "AppData\Local\Google\Chrome"
)

foreach ($path in $checkPaths) {
    $fullPath = Join-Path $userPath $path
    if (Test-Path $fullPath) {
        $size = (Get-ChildItem $fullPath -Recurse -File -Force -ErrorAction SilentlyContinue | Measure-Object -Property Length -Sum).Sum / 1GB
        if ($size -gt 0.1) {
            Write-Host "$path : $([math]::Round($size, 2)) GB"
        }
    }
}
