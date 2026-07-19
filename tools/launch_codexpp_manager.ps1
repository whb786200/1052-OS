$ErrorActionPreference = "Stop"

function Test-IsAdministrator {
    $currentIdentity = [Security.Principal.WindowsIdentity]::GetCurrent()
    $principal = New-Object Security.Principal.WindowsPrincipal($currentIdentity)
    return $principal.IsInRole([Security.Principal.WindowsBuiltInRole]::Administrator)
}

function Get-CodexPlusManagerExe {
    $candidateDirs = @()

    if ($env:LOCALAPPDATA) {
        $candidateDirs += (Join-Path $env:LOCALAPPDATA "Programs\Codex++")
    }

    $candidateDirs += @(
        "C:\Users\19586\AppData\Local\Programs\Codex++",
        "D:\Users\19586\AppData\Local\Programs\Codex++"
    )

    foreach ($dir in ($candidateDirs | Select-Object -Unique)) {
        $exe = Join-Path $dir "codex-plus-plus-manager.exe"
        if (Test-Path -LiteralPath $exe) {
            return $exe
        }
    }

    throw "Codex++ manager not found in expected install locations"
}

$managerExe = Get-CodexPlusManagerExe

if (-not (Test-IsAdministrator)) {
    $scriptPath = $MyInvocation.MyCommand.Path
    Start-Process -FilePath "powershell.exe" `
        -ArgumentList @("-NoProfile", "-ExecutionPolicy", "Bypass", "-File", $scriptPath) `
        -Verb RunAs `
        -WindowStyle Normal | Out-Null
    return
}

# Avoid Get-Process/Get-CimInstance here. On this machine those process
# enumeration APIs can hang, which makes the launcher look broken.
Start-Process -FilePath $managerExe -WorkingDirectory (Split-Path -Parent $managerExe) -WindowStyle Normal | Out-Null

Start-Sleep -Seconds 2

# Best-effort foreground activation. This is intentionally non-fatal because
# the manager window can have an empty title while still being visible.
try {
    Add-Type -AssemblyName Microsoft.VisualBasic
    [Microsoft.VisualBasic.Interaction]::AppActivate("Codex++") | Out-Null
} catch {
    try {
        [Microsoft.VisualBasic.Interaction]::AppActivate("Codex") | Out-Null
    } catch {
    }
}
