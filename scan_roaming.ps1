Write-Host "=== 分析 AppData\Roaming 大目录 ===" -ForegroundColor Green

$roamingPath = "C:\Users\19586\AppData\Roaming"

Get-ChildItem $roamingPath -Directory -Force -ErrorAction SilentlyContinue | ForEach-Object {
    $size = (Get-ChildItem $_.FullName -Recurse -File -Force -ErrorAction SilentlyContinue | Measure-Object -Property Length -Sum).Sum / 1GB
    [PSCustomObject]@{
        Name = $_.Name
        SizeGB = [math]::Round($size, 2)
    }
} | Sort-Object SizeGB -Descending | Select-Object -First 20 | Format-Table -AutoSize

Write-Host "`n=== 检查 npm/pip/yarn 缓存 ===" -ForegroundColor Cyan

$cachePaths = @(
    "$env:LOCALAPPDATA\Yarn\Cache",
    "$env:LOCALAPPDATA\npm-cache",
    "$env:LOCALAPPDATA\pip\cache",
    "C:\Users\19586\AppData\Local\CrashDumps"
)

foreach ($path in $cachePaths) {
    if (Test-Path $path) {
        $size = (Get-ChildItem $path -Recurse -File -Force -ErrorAction SilentlyContinue | Measure-Object -Property Length -Sum).Sum / 1GB
        Write-Host "$path : $([math]::Round($size, 2)) GB"
    }
}
