# Simple desktop cleanup
Write-Host "=== Desktop Cleanup ===" -ForegroundColor Green

$desktopPath = "C:\Users\19586\Desktop"
$targetPath = "D:\DesktopFiles"

# Check D drive
$dDrive = Get-WmiObject Win32_LogicalDisk -Filter "DeviceID='D:'" -EA SilentlyContinue
if ($dDrive) {
    $dFreeGB = [math]::Round($dDrive.FreeSpace / 1GB, 2)
    $desktopSize = (Get-ChildItem $desktopPath -Recurse -File -Force -EA SilentlyContinue | Measure-Object -Property Length -Sum).Sum / 1GB
    Write-Host "D drive free: $dFreeGB GB"
    Write-Host "Desktop size: $([math]::Round($desktopSize, 2)) GB`n"

    if ($dFreeGB -gt $desktopSize + 1) {
        # Create target
        if (-not (Test-Path $targetPath)) {
            New-Item -Path $targetPath -ItemType Directory -Force | Out-Null
        }

        # Create category folders
        $categories = @("Videos", "Images", "Documents", "Archives", "Others")
        foreach ($cat in $categories) {
            $catPath = Join-Path $targetPath $cat
            if (-not (Test-Path $catPath)) {
                New-Item -Path $catPath -ItemType Directory -Force | Out-Null
            }
        }

        $moved = 0
        $movedSize = 0

        # Move files by extension
        Get-ChildItem $desktopPath -File -Force -EA SilentlyContinue | ForEach-Object {
            $destCategory = "Others"
            $ext = $_.Extension.ToLower()

            if ($ext -in @(".mp4", ".avi", ".mkv", ".mov", ".wmv")) {
                $destCategory = "Videos"
            } elseif ($ext -in @(".png", ".jpg", ".jpeg", ".gif", ".bmp", ".webp")) {
                $destCategory = "Images"
            } elseif ($ext -in @(".docx", ".doc", ".pdf", ".txt", ".rtf")) {
                $destCategory = "Documents"
            } elseif ($ext -in @(".zip", ".rar", ".7z", ".tar", ".gz")) {
                $destCategory = "Archives"
            }

            $destPath = Join-Path $targetPath $destCategory
            $destFile = Join-Path $destPath $_.Name

            # Handle duplicate names
            $counter = 1
            $baseName = [System.IO.Path]::GetFileNameWithoutExtension($_.Name)
            while (Test-Path $destFile) {
                $newName = "$baseName`_$counter$ext"
                $destFile = Join-Path $destPath $newName
                $counter++
            }

            Move-Item -Path $_.FullName -Destination $destFile -Force -EA SilentlyContinue
            $moved++
            $movedSize += $_.Length
            Write-Host "Moved: $($_.Name) -> $destCategory"
        }

        # Move folders
        Get-ChildItem $desktopPath -Directory -Force -EA SilentlyContinue | ForEach-Object {
            $destFolder = Join-Path $targetPath $_.Name
            Move-Item -Path $_.FullName -Destination $destFolder -Force -EA SilentlyContinue
            Write-Host "Moved folder: $($_.Name)"
        }

        $movedGB = [math]::Round($movedSize / 1GB, 2)
        Write-Host "`nTotal moved: $moved files ($movedGB GB)" -ForegroundColor Green
        Write-Host "Location: $targetPath" -ForegroundColor Cyan

        # Create shortcut
        $shell = New-Object -ComObject WScript.Shell
        $shortcut = $shell.CreateShortcut("$desktopPath\DesktopFiles.lnk")
        $shortcut.TargetPath = $targetPath
        $shortcut.Save()
        Write-Host "Shortcut created on Desktop`n"
    } else {
        Write-Host "Not enough space on D drive" -ForegroundColor Yellow
    }
} else {
    Write-Host "D drive not found" -ForegroundColor Red
}

# Final check
$afterSize = (Get-ChildItem $desktopPath -Recurse -File -Force -EA SilentlyContinue | Measure-Object -Property Length -Sum).Sum / 1GB
Write-Host "Desktop size now: $([math]::Round($afterSize, 2)) GB" -ForegroundColor Cyan
