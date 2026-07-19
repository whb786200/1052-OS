param(
    [string]$Vault = "F:\Civil Engineering Knowledge-base"
)

$ErrorActionPreference = "Stop"

function Write-Utf8File {
    param(
        [Parameter(Mandatory = $true)][string]$Path,
        [Parameter(Mandatory = $true)][string]$Content
    )
    $parent = Split-Path -Parent $Path
    if ($parent -and -not (Test-Path -LiteralPath $parent)) {
        New-Item -ItemType Directory -Path $parent -Force | Out-Null
    }
    $encoding = New-Object System.Text.UTF8Encoding($false)
    [System.IO.File]::WriteAllText($Path, $Content, $encoding)
}

if (-not (Test-Path -LiteralPath $Vault)) {
    throw "Vault not found: $Vault"
}

$timestamp = Get-Date -Format "yyyy-MM-dd HH:mm:ss"
$date = Get-Date -Format "yyyy-MM-dd"
$reportDir = Join-Path $Vault "3.outputs\automation"
$deadLinkReport = Join-Path $reportDir "dead-links-fast_$date.md"
$quickJson = Join-Path $reportDir "quick-status.json"
$quickMd = Join-Path $reportDir "quick-status_$date.md"

$missing = $null
$unique = $null
if (Test-Path -LiteralPath $deadLinkReport) {
    $text = Get-Content -LiteralPath $deadLinkReport -Raw -Encoding UTF8
    $m1 = [regex]::Match($text, "Missing wikilinks:\s+(\d+)")
    $m2 = [regex]::Match($text, "Unique missing links:\s+(\d+)")
    if ($m1.Success) { $missing = [int]$m1.Groups[1].Value }
    if ($m2.Success) { $unique = [int]$m2.Groups[1].Value }
}

$taskName = "Civil KB Nightly Maintenance"
$taskState = "unknown"
$nextRun = $null
$lastRun = $null
$lastResult = $null
try {
    $task = Get-ScheduledTask -TaskName $taskName -ErrorAction Stop
    $info = Get-ScheduledTaskInfo -TaskName $taskName -ErrorAction Stop
    $taskState = [string]$task.State
    $nextRun = if ($info.NextRunTime) { $info.NextRunTime.ToString("yyyy-MM-dd HH:mm:ss") } else { $null }
    $lastRun = if ($info.LastRunTime) { $info.LastRunTime.ToString("yyyy-MM-dd HH:mm:ss") } else { $null }
    $lastResult = $info.LastTaskResult
} catch {
    $taskState = "not-found"
}

$status = [pscustomobject]@{
    generated_at = $timestamp
    vault = $Vault
    dead_link_report = $deadLinkReport
    missing_wikilinks = $missing
    unique_missing_links = $unique
    scheduled_task = [pscustomobject]@{
        name = $taskName
        state = $taskState
        next_run_time = $nextRun
        last_run_time = $lastRun
        last_task_result = $lastResult
    }
}

Write-Utf8File -Path $quickJson -Content ($status | ConvertTo-Json -Depth 10)

Write-Utf8File -Path $quickMd -Content @"
---
type: quick-status
date: $date
generated_at: $timestamp
tags:
  - Area/土木工程
  - Automation/Status
---

# Quick Status $date

## Dead Links

- Report: [[dead-links-fast_$date]]
- Missing wikilinks: $missing
- Unique missing links: $unique

## Scheduled Task

- Name: `$taskName`
- State: `$taskState`
- Next run: `$nextRun`
- Last run: `$lastRun`
- Last result: `$lastResult`

## Notes

- This quick status avoids the slow full-vault maintenance scan.
- The nightly scheduled task remains non-destructive.
"@

Write-Output "Quick status written."
Write-Output "JSON: $quickJson"
Write-Output "Markdown: $quickMd"
