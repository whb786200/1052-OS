# 查找并清理大文件

Write-Host "=== 查找 C:\Users\19586 中的大文件 ===" -ForegroundColor Green

# 查找超过 100MB 的文件
$minSize = 100MB
$largeFiles = Get-ChildItem "C:\Users\19586" -Recurse -File -Force -ErrorAction SilentlyContinue | Where-Object { $_.Length -gt $minSize } | Sort-Object Length -Descending | Select-Object -First 20

Write-Host "`nTop 20 largest files:" -ForegroundColor Cyan
foreach ($file in $largeFiles) {
    $sizeGB = [math]::Round($file.Length / 1GB, 2)
    Write-Host "$sizeGB GB  $($file.FullName)"
}

# 检查特定大文件夹
Write-Host "`n=== 检查特定大文件夹 ===" -ForegroundColor Green

$checkFolders = @(
    "C:\Users\19586\AppData\Local\CrashDumps",
    "C:\Users\19586\AppData\Local\Temp",
    "C:\Users\19586\AppData\Roaming\Tencent\QQ\Cache",
    "C:\Users\19586\AppData\Roaming\Tencent\QQ\Image",
    "C:\Users\19586\AppData\Roaming\Tencent\QQ\Video",
    "C:\Users\19586\Documents\WeChat Files",
    "C:\Users\19586\Downloads"
)

foreach ($folder in $checkFolders) {
    if (Test-Path $folder) {
        $size = (Get-ChildItem $folder -Recurse -File -Force -ErrorAction SilentlyContinue | Measure-Object -Property Length -Sum).Sum / 1GB
        if ($size -gt 0.5) {
            Write-Host "$([math]::Round($size, 2)) GB  $folder"
        }
    }
}
