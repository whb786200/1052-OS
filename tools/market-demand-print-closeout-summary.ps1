param(
  [string]$RepoRoot = '',
  [string]$Date = ''
)

$ErrorActionPreference = 'Stop'

try {
  if (-not $RepoRoot) {
    $RepoRoot = Resolve-Path (Join-Path $PSScriptRoot '..')
  }
  if (-not $Date) {
    $Date = Get-Date -Format 'yyyyMMdd'
  }

  $path = Join-Path $RepoRoot "data\market-demand\reports\market-demand-inbox-closeout-$Date.json"
  if (-not (Test-Path -LiteralPath $path)) {
    Write-Host 'Closeout summary: missing dry-run JSON.'
    exit 0
  }

  $summary = Get-Content -LiteralPath $path -Raw -Encoding UTF8 | ConvertFrom-Json
  Write-Host 'Closeout dry-run summary:'
  Write-Host ("  accepted={0}, localCandidates={1}, dispatchReady={2}, dispatchStaged={3}, imported={4}, failedGates={5}" -f `
    $summary.folderImport.acceptedCount,
    $summary.folderImport.localUploadCandidates,
    $summary.dispatchReturns.ready,
    $summary.dispatchReturns.staged,
    $summary.closeout.importedCount,
    $summary.closeout.failedGates)

  if ($summary.nextActions) {
    Write-Host '  nextActions:'
    foreach ($action in $summary.nextActions) {
      Write-Host "  - $action"
    }
  }

  if (
    [int]$summary.folderImport.acceptedCount -gt 0 -or
    [int]$summary.dispatchReturns.ready -gt 0 -or
    [int]$summary.dispatchReturns.staged -gt 0
  ) {
    Write-Host '  reviewed commit command: tools\market-demand-closeout-after-collection.cmd --commit --no-pause'
  }
} catch {
  Write-Host "Closeout summary unavailable: $($_.Exception.Message)"
}

exit 0
