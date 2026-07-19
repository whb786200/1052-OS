Get-ChildItem C:\ -Directory -ErrorAction SilentlyContinue | ForEach-Object {
    $size = (Get-ChildItem $_.FullName -Recurse -File -ErrorAction SilentlyContinue | Measure-Object -Property Length -Sum).Sum / 1GB
    [PSCustomObject]@{
        Name = $_.Name
        SizeGB = [math]::Round($size, 2)
    }
} | Sort-Object SizeGB -Descending | Select-Object -First 15 | Format-Table -AutoSize
