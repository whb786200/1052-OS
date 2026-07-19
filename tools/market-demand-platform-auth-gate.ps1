param(
  [Parameter(Mandatory = $true)]
  [ValidateSet('weibo', 'xiaohongshu', 'douyin', 'kuaishou')]
  [string]$Platform,

  [switch]$AllowCookieHintAfterPrompt,

  [switch]$PromptWasShown,

  [string]$ConfirmationPath = '',

  [string]$SnapshotPath = ''
)

$ErrorActionPreference = 'Stop'

if (-not $SnapshotPath) {
  $repoRoot = Resolve-Path (Join-Path $PSScriptRoot '..')
  $date = Get-Date -Format 'yyyyMMdd'
  $SnapshotPath = Join-Path $repoRoot "data\market-demand\reports\market-demand-evidence-snapshot-$date.json"
}

if (-not $ConfirmationPath) {
  if (-not $repoRoot) {
    $repoRoot = Resolve-Path (Join-Path $PSScriptRoot '..')
  }
  $ConfirmationPath = Join-Path $repoRoot 'data\market-demand\auth\platform-login-confirmations.json'
}

if (-not (Test-Path -LiteralPath $SnapshotPath)) {
  Write-Host "Evidence snapshot is missing: $SnapshotPath"
  exit 10
}

$snapshot = Get-Content -LiteralPath $SnapshotPath -Raw -Encoding UTF8 | ConvertFrom-Json
$platformRecord = $snapshot.requiredPlatforms | Where-Object { $_.platform -eq $Platform } | Select-Object -First 1

if (-not $platformRecord) {
  Write-Host "Platform '$Platform' was not found in evidence snapshot."
  exit 11
}

$cdpAccessible = [bool]$snapshot.mediaCrawlerDiagnosis.cdp.accessible
$authStatus = [string]$platformRecord.authStatus
$diagnosisStatus = [string]$platformRecord.diagnosisStatus
$diagnosisLogFile = [string]$platformRecord.diagnosisLogFile
$cookieHints = @($platformRecord.authCookieHints)
$loginConfirmation = $null

if (Test-Path -LiteralPath $ConfirmationPath) {
  $confirmations = Get-Content -LiteralPath $ConfirmationPath -Raw -Encoding UTF8 | ConvertFrom-Json
  $loginConfirmation = $confirmations.PSObject.Properties[$Platform].Value
}

$confirmedAfterFailure = $false
if ($loginConfirmation -and $loginConfirmation.confirmedAt) {
  $confirmedAt = [datetime]$loginConfirmation.confirmedAt
  if ($diagnosisLogFile -and (Test-Path -LiteralPath $diagnosisLogFile)) {
    $failedAt = (Get-Item -LiteralPath $diagnosisLogFile).LastWriteTimeUtc
    $confirmedAfterFailure = $confirmedAt.ToUniversalTime() -gt $failedAt
  } else {
    $confirmedAfterFailure = $true
  }
}

Write-Host "Auth gate for $Platform"
Write-Host "  CDP accessible: $cdpAccessible"
Write-Host "  authStatus: $authStatus"
Write-Host "  diagnosisStatus: $diagnosisStatus"
Write-Host "  cookieNameHints: $($cookieHints -join ', ')"
if ($loginConfirmation -and $loginConfirmation.confirmedAt) {
  Write-Host "  loginConfirmation: $($loginConfirmation.confirmedAt)"
}

if (-not $cdpAccessible -or $authStatus -eq 'cdp-unavailable') {
  Write-Host "CDP browser is not available. Open the CDP browser before running a seed."
  exit 30
}

if (-not $authStatus -or $authStatus -eq 'no-cookie-hint') {
  Write-Host "No platform login cookie-name hint is present. Complete normal platform login first."
  exit 20
}

if (-not $AllowCookieHintAfterPrompt -and @('failed-login', 'failed-risk-verification', 'failed-qrcode') -contains $diagnosisStatus) {
  Write-Host "Previous run indicates login or manual verification was not completed."
  Write-Host "Complete normal platform login/app confirmation, then continue."
  exit 21
}

if ($AllowCookieHintAfterPrompt -and @('failed-login', 'failed-risk-verification', 'failed-qrcode') -contains $diagnosisStatus) {
  if (-not $PromptWasShown -and -not $confirmedAfterFailure) {
    Write-Host "Previous run indicates login or manual verification was not completed."
    Write-Host "Complete normal platform login in the visible CDP browser, then record confirmation:"
    Write-Host "  powershell -NoProfile -ExecutionPolicy Bypass -File tools\market-demand-confirm-platform-login.ps1 -Platform $Platform"
    exit 22
  }
}

Write-Host "Auth gate passed. Cookie-name hints are present; this is not proof of valid authorization."
exit 0
