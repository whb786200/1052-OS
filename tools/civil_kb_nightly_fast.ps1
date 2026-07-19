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

function Get-Rel {
    param([string]$Path)
    $full = [System.IO.Path]::GetFullPath($Path)
    $root = [System.IO.Path]::GetFullPath($Vault)
    if ($full.StartsWith($root, [System.StringComparison]::OrdinalIgnoreCase)) {
        return $full.Substring($root.Length).TrimStart("\", "/").Replace("\", "/")
    }
    return $Path.Replace("\", "/")
}

function Normalize-Link {
    param([string]$Link)
    $value = $Link.Trim()
    $value = $value -replace "\\", "/"
    $value = $value -replace "\.md$", ""
    return $value.Trim("/")
}

if (-not (Test-Path -LiteralPath $Vault)) {
    throw "Vault not found: $Vault"
}

$date = Get-Date -Format "yyyy-MM-dd"
$timestamp = Get-Date -Format "yyyy-MM-dd HH:mm:ss"
$reportDir = Join-Path $Vault "3.outputs\automation"
$logDir = Join-Path $Vault "logs\automation"
$deadJson = Join-Path $reportDir "dead-links-fast_$date.json"
$deadMd = Join-Path $reportDir "dead-links-fast_$date.md"
$quickJson = Join-Path $reportDir "quick-status.json"
$quickMd = Join-Path $reportDir "quick-status_$date.md"
$latestHealth = Join-Path $reportDir "latest-health.json"
$logPath = Join-Path $logDir "civil_kb_fast_$date.log"

$logs = New-Object System.Collections.Generic.List[string]
$logs.Add("[$timestamp] Fast nightly maintenance started. Vault=$Vault") | Out-Null

$targets = @{}
$mdFiles = @(& rg --files -g "*.md" -g "!**/.git/**" -g "!**/node_modules/**" -- $Vault)
foreach ($path in $mdFiles) {
    if ([string]::IsNullOrWhiteSpace($path)) { continue }
    $rel = Get-Rel -Path $path
    $base = [System.IO.Path]::GetFileNameWithoutExtension($path)
    $targets[$base] = $true
    if ($rel.EndsWith(".md", [System.StringComparison]::OrdinalIgnoreCase)) {
        $targets[$rel.Substring(0, $rel.Length - 3)] = $true
    }
}

$rows = New-Object System.Collections.Generic.List[object]
$resolved = 0
$rgLines = @(& rg --json -o "\[\[[^\]\|#]+" -g "*.md" -g "!**/.git/**" -g "!**/node_modules/**" -g "!**/3.outputs/automation/dead-links-fast_*.md" -- $Vault)
foreach ($line in $rgLines) {
    if ([string]::IsNullOrWhiteSpace($line)) { continue }
    try {
        $obj = $line | ConvertFrom-Json
    } catch {
        continue
    }
    if ($obj.type -ne "match") { continue }

    $source = Get-Rel -Path ([string]$obj.data.path.text)
    $matchText = [string]$obj.data.submatches[0].match.text
    if (-not $matchText.StartsWith("[[")) { continue }

    $link = $matchText.Substring(2).Trim()
    if ([string]::IsNullOrWhiteSpace($link)) { continue }
    if ($link -match "^[a-zA-Z]+://") { continue }

    $norm = Normalize-Link -Link $link
    if ($targets.ContainsKey($norm)) {
        $resolved++
        continue
    }

    $scope = if ($source -like "2.wiki/*") {
        "wiki"
    } elseif ($source -like "3.outputs/*") {
        "outputs"
    } else {
        "notes"
    }

    $rows.Add([pscustomobject]@{
        source = $source
        link = $link
        normalized = $norm
        scope = $scope
    }) | Out-Null
}

$groups = @($rows |
    Group-Object normalized |
    Sort-Object Count -Descending |
    ForEach-Object {
        [pscustomobject]@{
            link = $_.Name
            count = $_.Count
            scopes = @($_.Group | Group-Object scope | ForEach-Object { "$($_.Name):$($_.Count)" })
            first_sources = @($_.Group | Select-Object -First 5 -ExpandProperty source)
        }
    })

$nextRun = Get-Date -Hour 2 -Minute 30 -Second 30
if ($nextRun -le (Get-Date)) {
    $nextRun = $nextRun.AddDays(1)
}

$health = [pscustomobject]@{
    generated_at = $timestamp
    mode = "fast"
    vault = $Vault
    markdown_count = $mdFiles.Count
    target_pages = $targets.Count
    resolved_wikilinks = $resolved
    missing_wikilinks = $rows.Count
    unique_missing_links = $groups.Count
    cache_candidate_count = 0
    home_console_installed = (Test-Path -LiteralPath (Join-Path $Vault ".obsidian\plugins\home-console\manifest.json"))
    scheduled_task = [pscustomobject]@{
        name = "Civil KB Nightly Maintenance"
        expected_state = "Ready"
        next_run_time = $nextRun.ToString("yyyy-MM-dd HH:mm:ss")
        action = "civil_kb_nightly_fast.ps1"
    }
}

$deadResult = [pscustomobject]@{
    generated_at = $timestamp
    vault = $Vault
    markdown_files = $mdFiles.Count
    target_pages = $targets.Count
    resolved_wikilinks = $resolved
    missing_wikilinks = $rows.Count
    unique_missing_links = $groups.Count
    grouped = $groups
    sampled_rows = @($rows | Select-Object -First 1000)
}

Write-Utf8File -Path $deadJson -Content ($deadResult | ConvertTo-Json -Depth 10)
Write-Utf8File -Path $latestHealth -Content ($health | ConvertTo-Json -Depth 10)
Write-Utf8File -Path $quickJson -Content ($health | ConvertTo-Json -Depth 10)

$topTable = if ($groups.Count -gt 0) {
    ($groups | Select-Object -First 100 | ForEach-Object {
        $sources = ($_.first_sources -join "<br>")
        $scopes = ($_.scopes -join ", ")
        "| ``$($_.link)`` | $($_.count) | $scopes | $sources |"
    }) -join "`n"
} else {
    "| none | 0 | none | none |"
}

Write-Utf8File -Path $deadMd -Content @"
---
type: dead-link-report
date: $date
generated_at: $timestamp
tags:
  - Area/CivilEngineering
  - Automation/DeadLinks
---

# Fast Dead Link Report $date

## Summary

- Vault: `$Vault`
- Markdown files: $($mdFiles.Count)
- Target pages: $($targets.Count)
- Resolved wikilinks: $resolved
- Missing wikilinks: $($rows.Count)
- Unique missing links: $($groups.Count)

## Top Missing Links

| Missing link | Count | Scopes | Example sources |
|---|---:|---|---|
$topTable
"@

Write-Utf8File -Path $quickMd -Content @"
---
type: quick-status
date: $date
generated_at: $timestamp
tags:
  - Area/CivilEngineering
  - Automation/Status
---

# Quick Status $date

- Mode: fast
- Markdown files: $($mdFiles.Count)
- Target pages: $($targets.Count)
- Missing wikilinks: $($rows.Count)
- Unique missing links: $($groups.Count)
- Home Console installed: $($health.home_console_installed)
- Scheduled task: Civil KB Nightly Maintenance
- Next expected run: $($nextRun.ToString("yyyy-MM-dd HH:mm:ss"))
"@

$logs.Add("[$(Get-Date -Format "yyyy-MM-dd HH:mm:ss")] Markdown=$($mdFiles.Count) Targets=$($targets.Count) Missing=$($rows.Count) Unique=$($groups.Count)") | Out-Null
$logs.Add("[$(Get-Date -Format "yyyy-MM-dd HH:mm:ss")] Wrote $latestHealth") | Out-Null
Write-Utf8File -Path $logPath -Content (($logs -join "`n") + "`n")

Write-Output "Fast nightly maintenance completed."
Write-Output "Missing wikilinks: $($rows.Count); Unique: $($groups.Count)"
Write-Output "Latest health: $latestHealth"
