Write-Host "=== Downloads 文件夹 ===" -ForegroundColor Cyan
Get-ChildItem $env:USERPROFILE\Downloads -File | Sort-Object Length -Descending | Select-Object -First 10 | ForEach-Object {
    $sizeGB = [math]::Round($_.Length / 1GB, 2)
    Write-Host "$sizeGB GB  $($_.Name)"
}

Write-Host ""
Write-Host "=== Desktop 桌面大文件 ===" -ForegroundColor Cyan
Get-ChildItem $env:USERPROFILE\Desktop -Recurse -File -ErrorAction SilentlyContinue | Sort-Object Length -Descending | Select-Object -First 10 | ForEach-Object {
    $sizeGB = [math]::Round($_.Length / 1GB, 2)
    Write-Host "$sizeGB GB  $($_.Name)"
}

Write-Host ""
Write-Host "=== 系统大文件 ===" -ForegroundColor Cyan
$systemFiles = @('C:\hiberfil.sys', 'C:\pagefile.sys', 'C:\swapfile.sys')
foreach ($file in $systemFiles) {
    if (Test-Path $file) {
        $item = Get-Item $file -Force -ErrorAction SilentlyContinue
        $sizeGB = [math]::Round($item.Length / 1GB, 2)
        Write-Host "$sizeGB GB  $file"
    }
}

Write-Host ""
Write-Host "=== Windows.old ===" -ForegroundColor Cyan
if (Test-Path 'C:\Windows.old') {
    $size = (Get-ChildItem 'C:\Windows.old' -Recurse -ErrorAction SilentlyContinue | Measure-Object -Property Length -Sum -ErrorAction SilentlyContinue).Sum
    $sizeGB = [math]::Round($size / 1GB, 2)
    Write-Host "$sizeGB GB"
} else {
    Write-Host "不存在"
}

Write-Host ""
Write-Host "=== 用户文件夹大文件夹 ===" -ForegroundColor Cyan
$userFolders = @(
    "$env:USERPROFILE\Documents",
    "$env:USERPROFILE\Pictures",
    "$env:USERPROFILE\Videos",
    "$env:USERPROFILE\Music",
    "$env:APPDATA"
)
foreach ($folder in $userFolders) {
    if (Test-Path $folder) {
        $size = (Get-ChildItem $folder -Recurse -ErrorAction SilentlyContinue | Measure-Object -Property Length -Sum -ErrorAction SilentlyContinue).Sum
        $sizeGB = [math]::Round($size / 1GB, 2)
        $name = Split-Path $folder -Leaf
        Write-Host "$sizeGB GB  $name"
    }
}
