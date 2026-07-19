$ErrorActionPreference = "Stop"

$root = Split-Path -Parent $MyInvocation.MyCommand.Path
$configPath = Join-Path $root "config\settings.json"
$cookie = (Get-Clipboard -Raw).Trim()

if (-not $cookie -or $cookie.Length -lt 1000) {
    Write-Host "[ERROR] Clipboard does not contain a full Quark cookie." -ForegroundColor Red
    Write-Host "Copy the complete Cookie value from drive-pc.quark.cn Request Headers first."
    exit 2
}

if (-not $cookie.Contains("ctoken=") -or -not $cookie.Contains("b-user-id=") -or -not $cookie.Contains("_UP_F7E_8D_=")) {
    Write-Host "[ERROR] Cookie is missing required login fields: ctoken, b-user-id, and/or _UP_F7E_8D_." -ForegroundColor Red
    exit 3
}

$config = Get-Content -LiteralPath $configPath -Raw -Encoding UTF8 | ConvertFrom-Json
$config.quark_cookie = $cookie
$json = $config | ConvertTo-Json -Depth 20
$utf8NoBom = New-Object System.Text.UTF8Encoding($false)
[System.IO.File]::WriteAllText($configPath, $json, $utf8NoBom)

Write-Host "[OK] Cookie saved to config/settings.json"
Write-Host ("     Cookie length: " + $cookie.Length)
Write-Host "[CHECK] Running read-only nightly plan..."

Push-Location $root
try {
    python -X utf8 daily_quark_plan.py --slot night --limit 100
    exit $LASTEXITCODE
}
finally {
    Pop-Location
}
