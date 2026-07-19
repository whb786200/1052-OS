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

function Get-RelativePath {
    param(
        [Parameter(Mandatory = $true)][string]$Root,
        [Parameter(Mandatory = $true)][string]$Path
    )
    if ($Path.StartsWith($Root, [System.StringComparison]::OrdinalIgnoreCase)) {
        return $Path.Substring($Root.Length).TrimStart("\", "/")
    }
    return $Path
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
$reportDir = Join-Path $Vault "3.outputs\automation"
$jsonPath = Join-Path $reportDir "dead-links_$date.json"
$mdPath = Join-Path $reportDir "dead-links_$date.md"

$allFiles = @(Get-ChildItem -LiteralPath $Vault -Recurse -File -Force -ErrorAction SilentlyContinue)
$markdownFiles = @($allFiles | Where-Object { $_.Extension -ieq ".md" })

$markdownBasenames = @{}
$markdownRelNoExt = @{}
$fileRelNoExt = @{}
$fileRelFull = @{}
$fileBasenames = @{}

foreach ($file in $allFiles) {
    $rel = (Get-RelativePath -Root $Vault -Path $file.FullName).Replace("\", "/")
    $fileRelFull[$rel] = $true
    $fileBasenames[$file.Name] = $true
    $fileBasenames[$file.BaseName] = $true
    if ($file.Extension.Length -gt 0) {
        $fileRelNoExt[$rel.Substring(0, $rel.Length - $file.Extension.Length)] = $true
    }
    if ($file.Extension -ieq ".md") {
        $markdownBasenames[$file.BaseName] = $true
        $markdownRelNoExt[$rel.Substring(0, $rel.Length - 3)] = $true
    }
}

$wikiLinkPattern = "\[\[([^\]\|#]+)"
$missing = New-Object System.Collections.Generic.List[object]
$resolved = 0

foreach ($file in $markdownFiles) {
    try {
        $text = Get-Content -LiteralPath $file.FullName -Raw -Encoding UTF8
    } catch {
        continue
    }

    $sourceRel = Get-RelativePath -Root $Vault -Path $file.FullName
    foreach ($match in [regex]::Matches($text, $wikiLinkPattern)) {
        $raw = $match.Groups[1].Value.Trim()
        if ([string]::IsNullOrWhiteSpace($raw)) { continue }
        if ($raw -match "^[a-zA-Z]+://") { continue }

        $norm = Normalize-Link -Link $raw
        $exists =
            $markdownBasenames.ContainsKey($norm) -or
            $markdownRelNoExt.ContainsKey($norm) -or
            $fileRelNoExt.ContainsKey($norm) -or
            $fileRelFull.ContainsKey($norm) -or
            $fileBasenames.ContainsKey($norm)

        if ($exists) {
            $resolved++
            continue
        }

        $scope = if ($sourceRel -like "2.wiki*") {
            "wiki"
        } elseif ($sourceRel -like "3.outputs*") {
            "outputs"
        } elseif ($sourceRel -like "*.md") {
            "notes"
        } else {
            "other"
        }

        $missing.Add([pscustomobject]@{
            source = $sourceRel
            link = $raw
            normalized = $norm
            scope = $scope
        }) | Out-Null
    }
}

$grouped = @($missing |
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

$result = [pscustomobject]@{
    generated_at = Get-Date -Format "yyyy-MM-dd HH:mm:ss"
    vault = $Vault
    markdown_files = $markdownFiles.Count
    resolved_wikilinks = $resolved
    missing_wikilinks = $missing.Count
    unique_missing_links = $grouped.Count
    missing = @($missing)
    grouped = @($grouped)
}

Write-Utf8File -Path $jsonPath -Content ($result | ConvertTo-Json -Depth 10)

$topTable = if ($grouped.Count -gt 0) {
    ($grouped | Select-Object -First 80 | ForEach-Object {
        $sources = ($_.first_sources -join "<br>")
        $scopes = ($_.scopes -join ", ")
        "| `[[$($_.link)]] | $($_.count) | $scopes | $sources |"
    }) -join "`n"
} else {
    "| none | 0 | none | none |"
}

$md = @"
---
type: dead-link-report
date: $date
tags:
  - Area/土木工程
  - Automation/DeadLinks
---

# Dead Link Report $date

## Summary

- Vault: `$Vault`
- Markdown files: $($markdownFiles.Count)
- Resolved wikilinks: $resolved
- Missing wikilinks: $($missing.Count)
- Unique missing links: $($grouped.Count)

## Top Missing Links

| Missing link | Count | Scopes | Example sources |
|---|---:|---|---|
$topTable

## Rules

- This report is non-destructive.
- Do not auto-create all missing links.
- Create placeholder pages only for high-confidence index/navigation links.
- Treat mojibake-looking links as candidates for encoding repair, not content creation.
"@

Write-Utf8File -Path $mdPath -Content $md

Write-Output "Dead link report completed."
Write-Output "Markdown: $mdPath"
Write-Output "JSON: $jsonPath"
Write-Output "Missing wikilinks: $($missing.Count); Unique: $($grouped.Count)"
