$ErrorActionPreference = "Stop"

function Get-CodexPlusExe {
    $candidateDirs = @()

    if ($env:LOCALAPPDATA) {
        $candidateDirs += (Join-Path $env:LOCALAPPDATA "Programs\Codex++")
    }

    $candidateDirs += @(
        "C:\Users\19586\AppData\Local\Programs\Codex++",
        "D:\Users\19586\AppData\Local\Programs\Codex++"
    )

    foreach ($dir in ($candidateDirs | Select-Object -Unique)) {
        $exe = Join-Path $dir "codex-plus-plus.exe"
        if (Test-Path -LiteralPath $exe) {
            return $exe
        }
    }

    throw "Codex++ launcher not found in expected install locations"
}

function Get-CodexPackage {
    $pkg = Get-AppxPackage OpenAI.Codex
    if (-not $pkg) {
        throw "OpenAI.Codex package not installed"
    }

    $codexExe = Join-Path $pkg.InstallLocation "app\Codex.exe"
    if (-not (Test-Path -LiteralPath $codexExe)) {
        throw "Codex app executable not found: $codexExe"
    }

    return $pkg
}

function Test-LocalPortListening {
    param(
        [Parameter(Mandatory = $true)]
        [int]$Port
    )

    try {
        $netstat = netstat -ano 2>$null
        return $null -ne ($netstat | Select-String -SimpleMatch ":$Port ")
    } catch {
        return $false
    }
}

function Test-ImageProcessRunning {
    param(
        [Parameter(Mandatory = $true)]
        [string]$ImageName
    )

    try {
        $tasklist = cmd.exe /c "tasklist /fi `"imagename eq $ImageName`" /nh"
        return $null -ne ($tasklist | Select-String -SimpleMatch $ImageName)
    } catch {
        return $false
    }
}

function Start-CodexApp {
    $pkg = Get-CodexPackage

    # Use the manifest AppUserModelID. PackageFullName targets can silently fail
    # through AppsFolder while still leaving background Codex.exe processes.
    $launchTarget = "shell:AppsFolder\$($pkg.PackageFamilyName)!App"
    Start-Process -FilePath "explorer.exe" -ArgumentList $launchTarget -WindowStyle Normal | Out-Null
    Start-Sleep -Seconds 4

    try {
        Add-Type -AssemblyName Microsoft.VisualBasic
        [Microsoft.VisualBasic.Interaction]::AppActivate("Codex") | Out-Null
    } catch {
    }

    return $launchTarget
}

function Start-CodexPlus {
    $plusExe = Get-CodexPlusExe

    if ((-not (Test-LocalPortListening -Port 57321)) -and (-not (Test-ImageProcessRunning -ImageName "codex-plus-plus.exe"))) {
        # codex-plus-plus.exe requires elevation on this machine.
        Start-Process -FilePath $plusExe -WorkingDirectory (Split-Path -Parent $plusExe) -Verb RunAs | Out-Null
    }
}
