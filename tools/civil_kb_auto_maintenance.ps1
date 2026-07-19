param(
    [string]$Vault = "F:\Civil Engineering Knowledge-base",
    [string]$TaskLabel = "nightly"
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

function Add-Log {
    param([string]$Message)
    $stamp = Get-Date -Format "yyyy-MM-dd HH:mm:ss"
    $line = "[$stamp] $Message"
    $script:LogLines.Add($line) | Out-Null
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

function Ensure-JsonArrayValue {
    param(
        [Parameter(Mandatory = $true)][string]$Path,
        [Parameter(Mandatory = $true)][string]$Value
    )
    $items = @()
    if (Test-Path -LiteralPath $Path) {
        $raw = Get-Content -LiteralPath $Path -Raw -Encoding UTF8
        if (-not [string]::IsNullOrWhiteSpace($raw)) {
            $items = @($raw | ConvertFrom-Json)
        }
    }
    if ($items -notcontains $Value) {
        $items += $Value
    }
    $json = $items | ConvertTo-Json -Depth 5
    if ($items.Count -eq 1) {
        $json = "[`n  `"$($items[0])`"`n]"
    }
    Write-Utf8File -Path $Path -Content $json
}

function Ensure-JsonObjectProperty {
    param(
        [Parameter(Mandatory = $true)][string]$Path,
        [Parameter(Mandatory = $true)][hashtable]$Properties
    )
    $obj = [pscustomobject]@{}
    if (Test-Path -LiteralPath $Path) {
        $raw = Get-Content -LiteralPath $Path -Raw -Encoding UTF8
        if (-not [string]::IsNullOrWhiteSpace($raw)) {
            $obj = $raw | ConvertFrom-Json
        }
    }
    foreach ($key in $Properties.Keys) {
        if ($obj.PSObject.Properties[$key]) {
            $obj.$key = $Properties[$key]
        } else {
            $obj | Add-Member -NotePropertyName $key -NotePropertyValue $Properties[$key]
        }
    }
    Write-Utf8File -Path $Path -Content ($obj | ConvertTo-Json -Depth 10)
}

if (-not (Test-Path -LiteralPath $Vault)) {
    throw "Vault not found: $Vault"
}

$date = Get-Date -Format "yyyy-MM-dd"
$timestamp = Get-Date -Format "yyyy-MM-dd HH:mm:ss"
$logDir = Join-Path $Vault "logs\automation"
$reportDir = Join-Path $Vault "3.outputs\automation"
$jsonPath = Join-Path $reportDir "latest-health.json"
$reportPath = Join-Path $reportDir "自动维护报告_$date.md"
$logPath = Join-Path $logDir "civil_kb_auto_$date.log"
$script:LogLines = New-Object System.Collections.Generic.List[string]

Add-Log "Start civil knowledge base maintenance. Vault=$Vault Label=$TaskLabel"

$taskName = "Civil KB Nightly Maintenance"
$taskState = "not-found"
$taskNextRunTime = $null
$taskLastRunTime = $null
$taskLastResult = $null
try {
    $scheduledTask = Get-ScheduledTask -TaskName $taskName -ErrorAction Stop
    $taskInfo = Get-ScheduledTaskInfo -TaskName $taskName -ErrorAction Stop
    $taskState = [string]$scheduledTask.State
    $taskNextRunTime = if ($taskInfo.NextRunTime) { $taskInfo.NextRunTime.ToString("yyyy-MM-dd HH:mm:ss") } else { $null }
    $taskLastRunTime = if ($taskInfo.LastRunTime) { $taskInfo.LastRunTime.ToString("yyyy-MM-dd HH:mm:ss") } else { $null }
    $taskLastResult = $taskInfo.LastTaskResult
    Add-Log "Scheduled task found. State=$taskState NextRun=$taskNextRunTime LastResult=$taskLastResult"
} catch {
    Add-Log "Scheduled task not found or not readable: $($_.Exception.Message)"
}

$requiredDirs = @(
    ".obsidian",
    "0.Inbox",
    "1.raw",
    "2.wiki",
    "3.outputs",
    "4.templates",
    "5.attachments",
    "01-Daily",
    "02-Projects",
    "03-Knowledge",
    "logs\automation",
    "3.outputs\automation"
)

$createdDirs = New-Object System.Collections.Generic.List[string]
foreach ($rel in $requiredDirs) {
    $path = Join-Path $Vault $rel
    if (-not (Test-Path -LiteralPath $path)) {
        New-Item -ItemType Directory -Path $path -Force | Out-Null
        $createdDirs.Add($rel) | Out-Null
        Add-Log "Created missing directory: $rel"
    }
}

$communityPluginsPath = Join-Path $Vault ".obsidian\community-plugins.json"
$homeConsolePath = Join-Path $Vault ".obsidian\plugins\home-console\manifest.json"
$homeConsoleInstalled = Test-Path -LiteralPath $homeConsolePath
if ($homeConsoleInstalled) {
    Ensure-JsonArrayValue -Path $communityPluginsPath -Value "home-console"
    Add-Log "Home Console plugin is installed and enabled in community-plugins.json."
} else {
    Add-Log "Home Console plugin manifest is missing."
}

Ensure-JsonObjectProperty -Path (Join-Path $Vault ".obsidian\app.json") -Properties @{
    attachmentFolderPath = "5.attachments"
    alwaysUpdateLinks = $true
}

Write-Utf8File -Path (Join-Path $Vault ".obsidian\daily-notes.json") -Content @'
{
  "folder": "01-Daily",
  "format": "YYYY-MM-DD",
  "template": "4.templates/日记模板.md"
}
'@

Write-Utf8File -Path (Join-Path $Vault ".obsidian\templates.json") -Content @'
{
  "folder": "4.templates"
}
'@

$allFiles = @(Get-ChildItem -LiteralPath $Vault -Recurse -File -Force -ErrorAction SilentlyContinue)
$allDirs = @(Get-ChildItem -LiteralPath $Vault -Recurse -Directory -Force -ErrorAction SilentlyContinue)
$markdownFiles = @($allFiles | Where-Object { $_.Extension -ieq ".md" })
$totalBytes = ($allFiles | Measure-Object Length -Sum).Sum
if ($null -eq $totalBytes) { $totalBytes = 0 }

$extensionStats = @($allFiles |
    Group-Object Extension |
    Sort-Object Count -Descending |
    Select-Object -First 20 Count, Name)

$topLevelStats = @()
foreach ($dir in Get-ChildItem -LiteralPath $Vault -Directory -Force -ErrorAction SilentlyContinue) {
    if ($dir.Name -eq ".git") { continue }
    $count = @(Get-ChildItem -LiteralPath $dir.FullName -Recurse -File -Force -ErrorAction SilentlyContinue).Count
    $topLevelStats += [pscustomobject]@{ Name = $dir.Name; Files = $count }
}
$topLevelStats = @($topLevelStats | Sort-Object Files -Descending | Select-Object -First 30)

$emptyOrPlaceholderRootFiles = @(Get-ChildItem -LiteralPath $Vault -File -Force -ErrorAction SilentlyContinue |
    Where-Object { ($_.Length -eq 0) -or ($_.Name -like "未命名*" -and $_.Length -le 40) } |
    Select-Object Name, Length, LastWriteTime)

$cacheCandidates = @()
$cacheCandidates += @(Get-ChildItem -LiteralPath $Vault -Recurse -Force -Directory -Filter "__pycache__" -ErrorAction SilentlyContinue)
$cacheCandidates += @(Get-ChildItem -LiteralPath $Vault -Recurse -Force -File -Filter "*.pyc" -ErrorAction SilentlyContinue)
foreach ($junkName in @(".DS_Store", "Thumbs.db", "desktop.ini")) {
    $cacheCandidates += @(Get-ChildItem -LiteralPath $Vault -Recurse -Force -File -Filter $junkName -ErrorAction SilentlyContinue)
}
$cacheCandidates = @($cacheCandidates | Select-Object -First 200 FullName, Length, LastWriteTime)

$wikiLinkPattern = "\[\[([^\]\|#]+)"
$markdownBasenames = New-Object "System.Collections.Generic.HashSet[string]" ([System.StringComparer]::OrdinalIgnoreCase)
$markdownRelNoExt = New-Object "System.Collections.Generic.HashSet[string]" ([System.StringComparer]::OrdinalIgnoreCase)
foreach ($file in $markdownFiles) {
    [void]$markdownBasenames.Add($file.BaseName)
    $rel = Get-RelativePath -Root $Vault -Path $file.FullName
    $rel = $rel.Replace("\", "/")
    if ($rel.EndsWith(".md", [System.StringComparison]::OrdinalIgnoreCase)) {
        [void]$markdownRelNoExt.Add($rel.Substring(0, $rel.Length - 3))
    }
}

$deadLinks = New-Object System.Collections.Generic.List[object]
foreach ($file in $markdownFiles) {
    try {
        $text = Get-Content -LiteralPath $file.FullName -Raw -Encoding UTF8
        foreach ($match in [regex]::Matches($text, $wikiLinkPattern)) {
            $link = $match.Groups[1].Value.Trim()
            if ([string]::IsNullOrWhiteSpace($link)) { continue }
            $normalized = $link.Replace("\", "/")
            if (-not $markdownBasenames.Contains($normalized) -and -not $markdownRelNoExt.Contains($normalized)) {
                $deadLinks.Add([pscustomobject]@{
                    File = Get-RelativePath -Root $Vault -Path $file.FullName
                    Link = $link
                }) | Out-Null
                if ($deadLinks.Count -ge 200) { break }
            }
        }
        if ($deadLinks.Count -ge 200) { break }
    } catch {
        Add-Log "Failed to scan wikilinks: $($file.FullName) $($_.Exception.Message)"
    }
}

$extensionTable = if ($extensionStats.Count -gt 0) {
    ($extensionStats | ForEach-Object { "| $($_.Name) | $($_.Count) |" }) -join "`n"
} else {
    "| 无 | 0 |"
}

$topLevelTable = if ($topLevelStats.Count -gt 0) {
    ($topLevelStats | ForEach-Object { "| $($_.Name) | $($_.Files) |" }) -join "`n"
} else {
    "| 无 | 0 |"
}

$placeholderText = if ($emptyOrPlaceholderRootFiles.Count -gt 0) {
    ($emptyOrPlaceholderRootFiles | ForEach-Object { "- $($_.Name) ($($_.Length) bytes)" }) -join "`n"
} else {
    "- 无"
}

$cacheText = if ($cacheCandidates.Count -gt 0) {
    ($cacheCandidates | ForEach-Object { "- $(Get-RelativePath -Root $Vault -Path $_.FullName)" }) -join "`n"
} else {
    "- 无"
}

$deadLinkText = if ($deadLinks.Count -gt 0) {
    ($deadLinks | Select-Object -First 50 | ForEach-Object { "- ``$($_.File)`` -> [[$($_.Link)]]" }) -join "`n"
} else {
    "- 无"
}

$createdDirsText = if ($createdDirs.Count -gt 0) {
    ($createdDirs | ForEach-Object { "- $_" }) -join "`n"
} else {
    "- 无"
}

$health = [pscustomobject]@{
    generated_at = $timestamp
    task_label = $TaskLabel
    vault = $Vault
    file_count = $allFiles.Count
    directory_count = $allDirs.Count
    markdown_count = $markdownFiles.Count
    total_bytes = [int64]$totalBytes
    home_console_installed = $homeConsoleInstalled
    created_dirs = @($createdDirs)
    placeholder_root_file_count = $emptyOrPlaceholderRootFiles.Count
    cache_candidate_count = $cacheCandidates.Count
    sampled_dead_link_count = $deadLinks.Count
    scheduled_task = [pscustomobject]@{
        name = $taskName
        state = $taskState
        next_run_time = $taskNextRunTime
        last_run_time = $taskLastRunTime
        last_task_result = $taskLastResult
    }
}

Write-Utf8File -Path $jsonPath -Content ($health | ConvertTo-Json -Depth 10)

Write-Utf8File -Path $reportPath -Content @"
---
type: automation-report
date: $date
generated_at: $timestamp
task_label: $TaskLabel
tags:
  - Area/土木工程
  - Automation/Health
---

# 自动维护报告 $date

## 摘要

- Vault：`$Vault`
- 文件数：$($allFiles.Count)
- 目录数：$($allDirs.Count)
- Markdown：$($markdownFiles.Count)
- 总大小：$([math]::Round($totalBytes / 1GB, 2)) GB
- Home Console：$(if ($homeConsoleInstalled) { "已安装" } else { "未检测到" })
- 建议清理项：$($cacheCandidates.Count)
- 抽样死链：$($deadLinks.Count)

## 本次自动补齐目录

$createdDirsText

## 顶层目录文件数

| 目录 | 文件数 |
|---|---:|
$topLevelTable

## 文件类型统计

| 扩展名 | 数量 |
|---|---:|
$extensionTable

## 建议清理但未自动删除

### 空白/占位根文件

$placeholderText

### 缓存/系统文件候选

$cacheText

## Wiki 链接抽样检查

$deadLinkText

## 自动任务规则

- 只生成报告和健康快照。
- 只补齐缺失目录和 Obsidian 基础配置。
- 不删除文件。
- 不移动文件。
- 不覆盖原始资料。
"@

Add-Log "Report written: $reportPath"
Add-Log "Health snapshot written: $jsonPath"
Write-Utf8File -Path $logPath -Content (($script:LogLines -join "`n") + "`n")

Write-Output "Civil KB auto maintenance completed."
Write-Output "Report: $reportPath"
Write-Output "Log: $logPath"
Write-Output "Files: $($allFiles.Count); Markdown: $($markdownFiles.Count); Cache candidates: $($cacheCandidates.Count); Dead links sample: $($deadLinks.Count)"
