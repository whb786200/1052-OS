param(
  [Parameter(Mandatory = $true)]
  [string]$GeneratedCommand,

  [Parameter(Mandatory = $true)]
  [ValidateSet('weibo', 'xiaohongshu', 'douyin', 'kuaishou')]
  [string]$Platform,

  [string]$ReportJson = ''
)

$ErrorActionPreference = 'Stop'

if (-not (Test-Path -LiteralPath $GeneratedCommand)) {
  Write-Error "Generated command file does not exist: $GeneratedCommand"
  exit 2
}

if (-not $ReportJson) {
  $repoRoot = Resolve-Path (Join-Path $PSScriptRoot '..')
  $date = Get-Date -Format 'yyyyMMdd'
  $ReportJson = Join-Path $repoRoot "data\market-demand\reports\market-demand-next-required-samples-$date.json"
}

if (Test-Path -LiteralPath $ReportJson) {
  $report = Get-Content -LiteralPath $ReportJson -Raw -Encoding UTF8 | ConvertFrom-Json
  $platformRecord = $report.platforms | Where-Object { $_.platform -eq $Platform } | Select-Object -First 1
  $commandPath = [string]$platformRecord.selected.seedCommandPath
  if (-not $commandPath -and [string]$platformRecord.selected.commandPath -match '\\seeds\\') {
    $commandPath = [string]$platformRecord.selected.commandPath
  }
  if ($commandPath) {
    $commandPath
    exit 0
  }
}

$pattern = '^\s*call\s+"([^"\r\n]*\\seeds\\' + [regex]::Escape($Platform) + '-[^"\r\n]+\.cmd)"'

foreach ($line in Get-Content -LiteralPath $GeneratedCommand -Encoding UTF8) {
  if ($line -match $pattern) {
    $Matches[1]
    exit 0
  }
}

Write-Error "No next-required command found for platform '$Platform' in $GeneratedCommand"
exit 3
