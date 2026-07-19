# 移动桌面文件到 D 盘
Write-Host "=== Moving Desktop Files to D Drive ===" -ForegroundColor Green

$desktopPath = "C:\Users\19586\Desktop"
$targetPath = "D:\DesktopBackup"

# 检查 D 盘空间
$dDrive = Get-WmiObject Win32_LogicalDisk -Filter "DeviceID='D:'" -ErrorAction SilentlyContinue
if ($dDrive) {
    $dFreeGB = [math]::Round($dDrive.FreeSpace / 1GB, 2)
    $desktopSize = (Get-ChildItem $desktopPath -Recurse -File -Force -ErrorAction SilentlyContinue | Measure-Object -Property Length -Sum).Sum / 1GB
    Write-Host "D drive free space: $dFreeGB GB"
    Write-Host "Desktop size: $([math]::Round($desktopSize, 2)) GB`n"

    if ($dFreeGB -gt $desktopSize + 5) {
        # 创建目标目录
        if (-not (Test-Path $targetPath)) {
            New-Item -Path $targetPath -ItemType Directory -Force | Out-Null
            Write-Host "Created: $targetPath`n"
        }

        # 按类型分类移动
        $categories = @{
            "Videos" = @(".mp4", ".avi", ".mkv", ".mov", ".wmv", ".flv")
            "Images" = @(".png", ".jpg", ".jpeg", ".gif", ".bmp", ".webp")
            "Documents" = @(".docx", ".doc", ".pdf", ".txt", ".rtf")
            "Spreadsheets" = @(".xlsx", ".xls", ".csv")
            "Presentations" = @(".pptx", ".ppt", ".key")
            "Archives" = @(".zip", ".rar", ".7z", ".tar", ".gz")
            "Executables" = @(".exe", ".msi")
            "Others" = @()
        }

        $totalMoved = 0

        foreach ($category in $categories.GetEnumerator()) {
            $extensions = $category.Value
            $categoryPath = Join-Path $targetPath $category.Key

            if (-not (Test-Path $categoryPath)) {
                New-Item -Path $categoryPath -ItemType Directory -Force | Out-Null
            }

            # 查找该类型文件
            if ($extensions.Count -eq 0) {
                # Others: 移动所有不匹配的文件
                $files = Get-ChildItem $desktopPath -File -Force -ErrorAction SilentlyContinue | Where-Object { $categories.Values | ForEach-Object { $_ } | Where-Object { $_ -contains $_.Extension } -eq $false }
            } else {
                $files = Get-ChildItem $desktopPath -File -Force -ErrorAction SilentlyContinue | Where-Object { $extensions -contains $_.Extension }
            }

            foreach ($file in $files) {
                $sourceFile = $file.FullName
                $destFile = Join-Path $categoryPath $file.Name

                # 如果目标文件已存在，添加序号
                $counter = 1
                $baseName = [System.IO.Path]::GetFileNameWithoutExtension($file.Name)
                while (Test-Path $destFile) {
                    $newName = "$baseName`_$counter$($file.Extension)"
                    $destFile = Join-Path $categoryPath $newName
                    $counter++
                }

                Move-Item -Path $sourceFile -Destination $destFile -Force -ErrorAction SilentlyContinue
                $totalMoved++
                Write-Host "  Moved: $($file.Name) -> $($category.Key)"
            }
        }

        # 移动子文件夹
        $subfolders = Get-ChildItem $desktopPath -Directory -Force -ErrorAction SilentlyContinue
        foreach ($folder in $subfolders) {
            $destFolder = Join-Path $targetPath $folder.Name
            Move-Item -Path $folder.FullName -Destination $destFolder -Force -ErrorAction SilentlyContinue
            Write-Host "  Moved folder: $($folder.Name)"
        }

        $movedGB = [math]::Round(($totalMoved * 0.1), 2)  # 估算
        Write-Host "`nTotal files moved: $totalMoved" -ForegroundColor Green
        Write-Host "Files organized at: $targetPath" -ForegroundColor Green

        # 创建快捷方式
        $shell = New-Object -ComObject WScript.Shell
        $shortcut = $shell.CreateShortcut("$desktopPath\DesktopFiles(D).lnk")
        $shortcut.TargetPath = $targetPath
        $shortcut.Save()
        Write-Host "Shortcut created on Desktop`n"

    } else {
        Write-Host "Not enough space on D drive" -ForegroundColor Yellow
    }
} else {
    Write-Host "D drive not found" -ForegroundColor Red
}

# 显示最终桌面大小
$afterSize = (Get-ChildItem $desktopPath -Recurse -File -Force -ErrorAction SilentlyContinue | Measure-Object -Property Length -Sum).Sum / 1GB
Write-Host "Desktop size after: $([math]::Round($afterSize, 2)) GB" -ForegroundColor Cyan

# 显示 D 盘最终空间
$dAfter = Get-WmiObject Win32_LogicalDisk -Filter "DeviceID='D:'" -ErrorAction SilentlyContinue
if ($dAfter) {
    $dAfterGB = [math]::Round($dAfter.FreeSpace / 1GB, 2)
    Write-Host "D drive free after: $dAfterGB GB" -ForegroundColor Cyan
}
