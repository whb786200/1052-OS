param(
  [string]$ReportJson = ''
)

$ErrorActionPreference = 'Stop'

$requiredPlatforms = @('weibo', 'xiaohongshu', 'douyin', 'kuaishou')

if (-not $ReportJson) {
  $repoRoot = Resolve-Path (Join-Path $PSScriptRoot '..')
  $reportDir = Join-Path $repoRoot 'data\market-demand\reports'
  $ReportJson = Get-ChildItem -LiteralPath $reportDir -File -Filter 'market-demand-next-required-samples-*.json' |
    Sort-Object LastWriteTimeUtc -Descending |
    Select-Object -First 1 -ExpandProperty FullName
}

if (-not $ReportJson -or -not (Test-Path -LiteralPath $ReportJson)) {
  Write-Error "Next-required samples report is missing."
  exit 2
}

$report = Get-Content -LiteralPath $ReportJson -Raw -Encoding UTF8 | ConvertFrom-Json
$selected = @{}
foreach ($platform in @($report.platforms)) {
  if ($platform.selected) {
    $selected[[string]$platform.platform] = [string]$platform.selected.seedId
  }
}

$missing = @($requiredPlatforms | Where-Object { -not $selected.ContainsKey($_) })
if ($missing.Count) {
  Write-Error "Missing selected next-required samples for: $($missing -join ', ')"
  exit 3
}

foreach ($platform in $requiredPlatforms) {
  Write-Host "$platform => $($selected[$platform])"
}

exit 0
