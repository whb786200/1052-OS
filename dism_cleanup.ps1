Write-Host "=== Windows 组件存储分析 ===" -ForegroundColor Green

try {
    $result = Dism.exe /online /Cleanup-Image /AnalyzeComponentStore 2>&1
    $result | ForEach-Object { Write-Host $_ }

    Write-Host "`n=== 开始清理组件存储 ===" -ForegroundColor Green
    Dism.exe /online /Cleanup-Image /StartComponentCleanup /ResetBase
} catch {
    Write-Host "Error: $_" -ForegroundColor Red
}
