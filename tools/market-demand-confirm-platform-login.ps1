param(
  [Parameter(Mandatory = $true)]
  [ValidateSet('weibo', 'xiaohongshu', 'douyin', 'kuaishou')]
  [string]$Platform,

  [string]$ConfirmationPath = ''
)

$ErrorActionPreference = 'Stop'

if (-not $ConfirmationPath) {
  $repoRoot = Resolve-Path (Join-Path $PSScriptRoot '..')
  $ConfirmationPath = Join-Path $repoRoot 'data\market-demand\auth\platform-login-confirmations.json'
}

$confirmationDir = Split-Path -Parent $ConfirmationPath
if ($confirmationDir) {
  New-Item -ItemType Directory -Force -Path $confirmationDir | Out-Null
}

$state = [ordered]@{}
if (Test-Path -LiteralPath $ConfirmationPath) {
  $existing = Get-Content -LiteralPath $ConfirmationPath -Raw -Encoding UTF8
  if ($existing.Trim()) {
    $parsed = $existing | ConvertFrom-Json
    foreach ($property in $parsed.PSObject.Properties) {
      $state[$property.Name] = $property.Value
    }
  }
}

$state[$Platform] = [ordered]@{
  platform = $Platform
  confirmedAt = (Get-Date).ToUniversalTime().ToString('o')
  operator = [string]$env:USERNAME
  note = 'User confirmed normal platform login/QR/app authorization in the visible CDP browser. No cookie values are stored.'
}

($state | ConvertTo-Json -Depth 5) | Set-Content -LiteralPath $ConfirmationPath -Encoding UTF8

Write-Host "Recorded normal login confirmation for $Platform."
Write-Host "Confirmation file: $ConfirmationPath"
