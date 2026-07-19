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

$created = New-Object System.Collections.Generic.List[string]

$healthPage = Join-Path $Vault "3.outputs\automation\latest-health.md"
if (-not (Test-Path -LiteralPath $healthPage)) {
    Write-Utf8File -Path $healthPage -Content @'
---
type: automation-health-index
status: active
tags:
  - Area/土木工程
  - Automation/Health
---

# latest-health

本页索引自动维护健康快照。

## 文件

- JSON 快照：`latest-health.json`
- 每日报告：[[自动维护报告_2026-06-08]]
- 死链报告：[[dead-links-fast_2026-06-08]]

## 使用

明早优先查看 `latest-health.json` 的 `scheduled_task`、`file_count`、`cache_candidate_count` 和 `missing_wikilinks` 相关报告。
'@
    $created.Add("3.outputs\automation\latest-health.md") | Out-Null
}

$imaPage = Join-Path $Vault "📂 IMA原始资料.md"
if (-not (Test-Path -LiteralPath $imaPage)) {
    Write-Utf8File -Path $imaPage -Content @'
---
type: source-index
status: draft
tags:
  - Area/土木工程
  - Source/IMA
---

# 📂 IMA原始资料

本页是 `📂 IMA原始资料/` 目录的索引入口，用于承接 IMA 原始资料、来源映射和后续摘要。

## 快速入口

- [[1.raw]]
- [[文件摘要索引]]
- [[知识库搜索索引]]

## 后续整理

- 建立原始资料来源映射。
- 对 PDF、Word、PPT、音视频分批做摘要、OCR 或 ASR。
- 将可复用结论沉淀到 [[2.wiki]] 和 [[03-Knowledge]]。
'@
    $created.Add("📂 IMA原始资料.md") | Out-Null
}

$report = Join-Path $Vault "3.outputs\automation\final-deadlink-fixes_2026-06-08.md"
$createdText = if ($created.Count -gt 0) {
    ($created | ForEach-Object { "- $_" }) -join "`n"
} else {
    "- 无，最终补链页已存在"
}

Write-Utf8File -Path $report -Content @"
---
type: final-deadlink-fix-report
date: 2026-06-08
tags:
  - Area/土木工程
  - Automation/DeadLinks
---

# Final Deadlink Fixes 2026-06-08

## Created

$createdText

## Rule

Only two high-confidence navigation links were fixed. Existing files were not overwritten.
"@

Write-Output "Final deadlink fix completed."
Write-Output "Created: $($created.Count)"
Write-Output "Report: $report"
