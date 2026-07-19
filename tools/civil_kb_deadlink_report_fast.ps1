param(
    [string]$Vault = "F:\Civil Engineering Knowledge-base",
    [int]$MaxRows = 1000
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
$jsonPath = Join-Path $reportDir "dead-links-fast_$date.json"
$mdPath = Join-Path $reportDir "dead-links-fast_$date.md"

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

$sampleRows = @($rows | Select-Object -First $MaxRows)
$result = [pscustomobject]@{
    generated_at = $timestamp
    vault = $Vault
    markdown_files = $mdFiles.Count
    target_pages = $targets.Count
    resolved_wikilinks = $resolved
    missing_wikilinks = $rows.Count
    unique_missing_links = $groups.Count
    sampled_rows = $sampleRows
    grouped = $groups
}

Write-Utf8File -Path $jsonPath -Content ($result | ConvertTo-Json -Depth 10)

$topTable = if ($groups.Count -gt 0) {
    ($groups | Select-Object -First 100 | ForEach-Object {
        $sources = ($_.first_sources -join "<br>")
        $scopes = ($_.scopes -join ", ")
        "| ``$($_.link)`` | $($_.count) | $scopes | $sources |"
    }) -join "`n"
} else {
    "| none | 0 | none | none |"
}

$md = @"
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

## Rules

- This report is non-destructive.
- Do not auto-create all missing links.
- Create placeholder pages only for high-confidence navigation/index links.
- Treat mojibake-looking links as encoding-repair candidates.
"@

Write-Utf8File -Path $mdPath -Content $md

Write-Output "Fast dead link report completed."
Write-Output "Markdown: $mdPath"
Write-Output "JSON: $jsonPath"
Write-Output "Missing wikilinks: $($rows.Count); Unique: $($groups.Count)"
