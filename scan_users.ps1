# 扫描Users目录详细信息
Write-Host "=== Users目录详细扫描 ===" -ForegroundColor Cyan

$usersPath = "C:\Users"
Get-ChildItem $usersPath -Directory -ErrorAction SilentlyContinue | ForEach-Object {
    $size = (Get-ChildItem $_.FullName -Recurse -File -Force -ErrorAction SilentlyContinue | Measure-Object -Property Length -Sum).Sum / 1GB
    [PSCustomObject]@{
        User = $_.Name
        SizeGB = [math]::Round($size, 2)
    }
} | Sort-Object SizeGB -Descending | Format-Table -AutoSize

# 检查当前用户主要目录
$currentUser = $env:USERNAME
Write-Host "`n=== 当前用户 ($currentUser) 主要目录 ===" -ForegroundColor Cyan

$folders = @(
    "Downloads",
    "Documents",
    "Desktop",
    "AppData\Local\Temp",
    "AppData\Local\Microsoft\Windows\INetCache",
    "AppData\Local\Google\Chrome\User Data\Default\Cache",
    "AppData\Roaming\Microsoft\Windows\Recent",
    "AppData\Local\CrashDumps"
)

foreach ($folder in $folders) {
    $path = Join-Path $usersPath $currentUser $folder
    if (Test-Path $path) {
        $size = (Get-ChildItem $path -Recurse -File -Force -ErrorAction SilentlyContinue | Measure-Object -Property Length -Sum).Sum / 1GB
        Write-Host "$folder : $([math]::Round($size, 2)) GB"
    }
}
