# 桌面文件分析
Write-Host "=== Desktop Analysis ===" -ForegroundColor Green

$desktopPath = "C:\Users\19586\Desktop"
if (Test-Path $desktopPath) {
    $totalSize = (Get-ChildItem $desktopPath -Recurse -File -Force -ErrorAction SilentlyContinue | Measure-Object -Property Length -Sum).Sum / 1GB
    Write-Host "Total desktop size: $([math]::Round($totalSize, 2)) GB`n"

    # 列出所有超过 50MB 的文件
    Write-Host "Files larger than 50 MB:" -ForegroundColor Cyan
    Get-ChildItem $desktopPath -Recurse -File -Force -ErrorAction SilentlyContinue | Where-Object { $_.Length -gt 50MB } | Sort-Object Length -Descending | Select-Object -First 10 | ForEach-Object {
        $sizeGB = [math]::Round($_.Length / 1GB, 2)
        Write-Host "  $sizeGB GB  $($_.Name)  [$($_.Extension)]"
    }

    # 按类型统计
    Write-Host "`nBy file type:" -ForegroundColor Cyan
    Get-ChildItem $desktopPath -Recurse -File -Force -ErrorAction SilentlyContinue | Group-Object Extension | Sort-Object { ($_.Group | Measure-Object -Property Length -Sum).Sum } -Descending | Select-Object -First 10 | ForEach-Object {
        $sizeGB = [math]::Round(($_.Group | Measure-Object -Property Length -Sum).Sum / 1GB, 2)
        Write-Host "  $($_.Name): $sizeGB GB  ($($_.Count) files)"
    }
}

# Downloads 分析
Write-Host "`n=== Downloads Analysis ===" -ForegroundColor Green
$downloadPath = "C:\Users\19586\Downloads"
if (Test-Path $downloadPath) {
    $totalSize = (Get-ChildItem $downloadPath -Recurse -File -Force -ErrorAction SilentlyContinue | Measure-Object -Property Length -Sum).Sum / 1GB
    Write-Host "Total downloads size: $([math]::Round($totalSize, 2)) GB`n"

    # 列出大文件
    Write-Host "Large files in Downloads:" -ForegroundColor Cyan
    Get-ChildItem $downloadPath -Recurse -File -Force -ErrorAction SilentlyContinue | Where-Object { $_.Length -gt 50MB } | Sort-Object Length -Descending | Select-Object -First 10 | ForEach-Object {
        $sizeGB = [math]::Round($_.Length / 1GB, 2)
        Write-Host "  $sizeGB GB  $($_.Name)  [$($_.Extension)]"
    }
}
