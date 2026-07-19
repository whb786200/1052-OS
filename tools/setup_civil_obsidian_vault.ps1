$ErrorActionPreference = "Stop"

$Vault = "F:\Civil Engineering Knowledge-base"
$PluginSource = "D:\tmp\obsidian-home-console-work\obsidian-home-console"
$PluginTarget = Join-Path $Vault ".obsidian\plugins\home-console"
$ReportPath = Join-Path $Vault "3.outputs\知识库数字化报告_2026-06-07.md"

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

function Write-JsonArray {
    param(
        [Parameter(Mandatory = $true)][string]$Path,
        [Parameter(Mandatory = $true)][string[]]$Values
    )
    $lines = @("[")
    for ($i = 0; $i -lt $Values.Count; $i++) {
        $escaped = $Values[$i].Replace("\", "\\").Replace('"', '\"')
        $suffix = if ($i -lt $Values.Count - 1) { "," } else { "" }
        $lines += "  `"$escaped`"$suffix"
    }
    $lines += "]"
    Write-Utf8File -Path $Path -Content ($lines -join "`n")
}

function Ensure-JsonProperty {
    param(
        [Parameter(Mandatory = $true)]$Object,
        [Parameter(Mandatory = $true)][string]$Name,
        [Parameter(Mandatory = $true)]$Value
    )
    if ($Object.PSObject.Properties[$Name]) {
        $Object.$Name = $Value
    } else {
        $Object | Add-Member -NotePropertyName $Name -NotePropertyValue $Value
    }
}

if (-not (Test-Path -LiteralPath $Vault)) {
    throw "Vault not found: $Vault"
}
if (-not (Test-Path -LiteralPath $PluginSource)) {
    throw "Plugin source not found: $PluginSource"
}

$createdDirs = New-Object System.Collections.Generic.List[string]
$dirs = @(
    "0.Inbox",
    "0.Inbox\archive",
    "1.raw",
    "2.wiki",
    "2.wiki\0.总览",
    "2.wiki\1.行业知识",
    "2.wiki\2.专业知识",
    "2.wiki\2.专业知识\地基基础",
    "2.wiki\2.专业知识\主体结构",
    "2.wiki\2.专业知识\装饰装修",
    "2.wiki\2.专业知识\机电安装",
    "2.wiki\2.专业知识\市政工程",
    "2.wiki\2.专业知识\水利水电",
    "2.wiki\2.专业知识\道路桥梁",
    "2.wiki\3.项目管理",
    "2.wiki\3.项目管理\施工技术",
    "2.wiki\3.项目管理\质量控制",
    "2.wiki\3.项目管理\安全管理",
    "2.wiki\3.项目管理\成本管理",
    "2.wiki\3.项目管理\进度管理",
    "2.wiki\4.执业资格",
    "2.wiki\5.行业资源",
    "3.outputs",
    "4.templates",
    "5.attachments",
    "01-Daily",
    "02-Projects",
    "03-Knowledge"
)
foreach ($rel in $dirs) {
    $path = Join-Path $Vault $rel
    if (-not (Test-Path -LiteralPath $path)) {
        New-Item -ItemType Directory -Path $path -Force | Out-Null
        $createdDirs.Add($rel) | Out-Null
    }
}

# Install Home Console runtime files only. Keep node_modules out of the vault.
New-Item -ItemType Directory -Path $PluginTarget -Force | Out-Null
Copy-Item -LiteralPath (Join-Path $PluginSource "manifest.json") -Destination (Join-Path $PluginTarget "manifest.json") -Force
Copy-Item -LiteralPath (Join-Path $PluginSource "main.js") -Destination (Join-Path $PluginTarget "main.js") -Force
Copy-Item -LiteralPath (Join-Path $PluginSource "styles.css") -Destination (Join-Path $PluginTarget "styles.css") -Force
if (Test-Path -LiteralPath (Join-Path $PluginSource "assets")) {
    Copy-Item -LiteralPath (Join-Path $PluginSource "assets") -Destination $PluginTarget -Recurse -Force
}
Write-Utf8File -Path (Join-Path $PluginTarget "data.json") -Content @'
{
  "totalMinutes": 0,
  "dailyHistory": {},
  "records": []
}
'@

$mainPath = Join-Path $PluginTarget "main.js"
$main = [System.IO.File]::ReadAllText($mainPath, [System.Text.Encoding]::UTF8)
$replacements = [ordered]@{
    '01-\u8F93\u5165/01-Clipings' = '0.Inbox'
    '01-\u8F93\u5165/02-get\u7B14\u8BB0' = 'incoming'
    '01-\u8F93\u5165/03-\u5FAE\u4FE1' = 'sources'
    '01-\u8F93\u5165/04-\u9009\u9898' = '0.Inbox'
    '01-\u8F93\u5165/05-\u53E3\u55B7\u7A3F' = 'notes'
    '01-\u8F93\u5165/06-\u5FAE\u4FE1\u8BFB\u4E66' = '03-Knowledge'
    '01-\u8F93\u5165/07-Daily' = '01-Daily'
    '01-\u8F93\u5165/archive' = '0.Inbox/archive'
    '01-\u8F93\u5165/Template/\u65E5\u8BB0\u6A21\u677F.md' = '4.templates/日记模板.md'
    'Library/concepts' = '2.wiki/2.专业知识'
    'Library/entities' = '2.wiki/3.项目管理'
    'Library/sources' = '1.raw'
    'Library/syntheses' = '2.wiki/0.总览'
    'Library/index.md' = '00-Home.md'
    'Library/log.md' = '3.outputs/知识库数字化报告_2026-06-07.md'
    'P="posts"' = 'P="3.outputs"'
    'G="wiki"' = 'G="2.wiki"'
    'posts/AIHacks/' = '3.outputs/'
    'posts/Software/' = 'docs/'
    'posts/Technical/' = 'scripts/'
    'posts/Workflow/' = 'logs/'
    'posts' = '3.outputs'
    '.obsidian/plugins/obsidian-home-console/data.json' = '.obsidian/plugins/home-console/data.json'
    '01-\u8F93\u5165/' = '0.Inbox/'
}
foreach ($pair in $replacements.GetEnumerator()) {
    $main = $main.Replace($pair.Key, $pair.Value)
}
Write-Utf8File -Path $mainPath -Content $main

# Keep a maintainable source snapshot without vendored dependencies.
$sourceSnapshot = Join-Path $Vault "3.outputs\obsidian-home-console-source"
if (Test-Path -LiteralPath $sourceSnapshot) {
    Remove-Item -LiteralPath $sourceSnapshot -Recurse -Force
}
New-Item -ItemType Directory -Path $sourceSnapshot -Force | Out-Null
foreach ($file in @("README.md", "package.json", "package-lock.json", "tsconfig.json", "esbuild.config.mjs", "manifest.json")) {
    $src = Join-Path $PluginSource $file
    if (Test-Path -LiteralPath $src) {
        Copy-Item -LiteralPath $src -Destination (Join-Path $sourceSnapshot $file) -Force
    }
}
foreach ($dir in @("src", "styles", "assets")) {
    $src = Join-Path $PluginSource $dir
    if (Test-Path -LiteralPath $src) {
        Copy-Item -LiteralPath $src -Destination $sourceSnapshot -Recurse -Force
    }
}

# Enable Home Console.
$communityPluginsPath = Join-Path $Vault ".obsidian\community-plugins.json"
$enabled = @()
if (Test-Path -LiteralPath $communityPluginsPath) {
    $raw = Get-Content -LiteralPath $communityPluginsPath -Raw -Encoding UTF8
    if (-not [string]::IsNullOrWhiteSpace($raw)) {
        $enabled = @($raw | ConvertFrom-Json)
    }
}
if ($enabled -notcontains "home-console") {
    $enabled += "home-console"
}
Write-JsonArray -Path $communityPluginsPath -Values ([string[]]$enabled)

# Obsidian core settings for attachments, daily notes, and templates.
$appJsonPath = Join-Path $Vault ".obsidian\app.json"
$appObj = [pscustomobject]@{}
if (Test-Path -LiteralPath $appJsonPath) {
    $raw = Get-Content -LiteralPath $appJsonPath -Raw -Encoding UTF8
    if (-not [string]::IsNullOrWhiteSpace($raw)) {
        $appObj = $raw | ConvertFrom-Json
    }
}
Ensure-JsonProperty -Object $appObj -Name "attachmentFolderPath" -Value "5.attachments"
Ensure-JsonProperty -Object $appObj -Name "alwaysUpdateLinks" -Value $true
Write-Utf8File -Path $appJsonPath -Content ($appObj | ConvertTo-Json -Depth 10)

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

# Templates.
Write-Utf8File -Path (Join-Path $Vault "4.templates\日记模板.md") -Content @'
---
type: daily
date: {{date}}
tags:
  - Daily
---

# {{date}}

## 今日重点
- 

## 新增资料
- 

## 工程知识沉淀
- 

## 待处理
- 
'@

Write-Utf8File -Path (Join-Path $Vault "4.templates\工程知识卡模板.md") -Content @'
---
type: knowledge-card
domain: 土木工程
status: draft
source:
tags:
  - Area/土木工程
---

# {{title}}

## 核心结论

## 适用场景

## 关键参数

## 关联规范

## 来源与附件

## 相关链接
- [[知识库总览]]
'@

Write-Utf8File -Path (Join-Path $Vault "4.templates\规范标准卡模板.md") -Content @'
---
type: standard-card
domain: 土木工程
status: draft
standard_no:
effective_date:
tags:
  - Area/土木工程/行业知识/标准规范
---

# {{title}}

## 适用范围

## 强制条文/关键条款

## 设计与施工要点

## 验收与检测

## 原文位置

## 相关链接
- [[行业知识索引]]
'@

Write-Utf8File -Path (Join-Path $Vault "4.templates\项目案例卡模板.md") -Content @'
---
type: project-case
domain: 土木工程
status: draft
project_stage:
tags:
  - Area/土木工程/项目管理
---

# {{title}}

## 项目背景

## 问题描述

## 处理方案

## 结果复盘

## 可复用清单

## 相关链接
- [[项目管理索引]]
'@

# Obsidian entry pages.
Write-Utf8File -Path (Join-Path $Vault "00-Home.md") -Content @'
---
type: home
tags:
  - Area/土木工程
  - Vault/Home
---

# 土木工程知识库

> 本页是 Obsidian Vault 的主入口。Home Console 插件已安装，可通过左侧仪表盘图标或命令面板 `Home Console: Open Home Console` 打开。

## 快速入口

- [[目录索引]]
- [[2.wiki/0.总览/知识库总览|知识库总览]]
- [[2.wiki/0.总览/数字化工作台|数字化工作台]]
- [[文件摘要索引]]
- [[自动整理执行报告_最终版]]
- [[3.outputs/知识库数字化报告_2026-06-07|数字化报告]]

## 工作流

1. 新资料先进入 [[0.Inbox]]。
2. 原始资料保留在 [[1.raw]]、`sources/` 或 `IMA_Upload/`。
3. 可复用知识沉淀到 [[2.wiki]] 和 [[03-Knowledge]]。
4. 输出成果、报告、插件源码快照进入 [[3.outputs]]。
5. 图片和附件统一进入 [[5.attachments]]。

## 领域索引

- [[2.wiki/1.行业知识/行业知识索引|行业知识]]
- [[2.wiki/2.专业知识/专业知识索引|专业知识]]
- [[2.wiki/3.项目管理/项目管理索引|项目管理]]
- [[2.wiki/4.执业资格/执业资格考试索引|执业资格]]
- [[2.wiki/5.行业资源/行业资源索引|行业资源]]

## 常用模板

- [[4.templates/工程知识卡模板|工程知识卡]]
- [[4.templates/规范标准卡模板|规范标准卡]]
- [[4.templates/项目案例卡模板|项目案例卡]]
- [[4.templates/日记模板|日记]]
'@

Write-Utf8File -Path (Join-Path $Vault "2.wiki\0.总览\知识库总览.md") -Content @'
---
type: index
domain: 土木工程
tags:
  - Area/土木工程
  - Index
---

# 知识库总览

## 架构

| 层级 | 目录 | 用途 |
|---|---|---|
| 收件箱 | `0.Inbox/` | 新资料暂存、待整理 |
| 原始资料 | `1.raw/`、`sources/`、`IMA_Upload/` | PDF、Word、音频等原始材料 |
| 知识主体 | `2.wiki/`、`03-Knowledge/` | 结构化笔记、领域索引、知识卡 |
| 输出成果 | `3.outputs/`、`docs/` | 报告、索引、插件源码快照 |
| 模板 | `4.templates/` | 统一笔记模板 |
| 附件 | `5.attachments/` | 图片、导出文件和媒体附件 |

## 知识树

- 行业知识：政策法规、标准规范、行业报告
- 专业知识：地基基础、主体结构、装饰装修、机电安装、市政工程、水利水电、道路桥梁
- 项目管理：施工技术、质量控制、安全管理、成本管理、进度管理
- 执业资格：一级建造师、二级建造师、监理工程师、造价工程师
- 行业资源：软件工具、计算工具、图集图库

## 标签约定

- `Area/土木工程`
- `Area/土木工程/行业知识/标准规范`
- `Area/土木工程/专业知识/地基基础`
- `Area/土木工程/项目管理/安全管理`
- `Status/待整理`
- `Status/已结构化`

## 数字化规则

1. 原始文件不直接改名破坏来源，优先用索引笔记建立映射。
2. 每份可复用资料至少生成一张知识卡，写明来源、适用场景、关键条款或参数。
3. 大体量资料先建立摘要索引，再分批 OCR/提炼。
4. Obsidian 内部链接优先使用 wiki link，附件统一放入 `5.attachments/`。
5. 自动化脚本、导出报告和插件源码快照进入 `3.outputs/`。

## 相关页面

- [[00-Home]]
- [[2.wiki/0.总览/数字化工作台]]
- [[目录索引]]
- [[文件摘要索引]]
'@

Write-Utf8File -Path (Join-Path $Vault "2.wiki\0.总览\数字化工作台.md") -Content @'
---
type: workspace
domain: 土木工程
tags:
  - Area/土木工程
  - Digitalization
---

# 数字化工作台

## 今日入口

- 打开 Home Console：命令面板 `Home Console: Open Home Console`
- 新资料收集：[[0.Inbox]]
- 今日记录：[[01-Daily]]
- 输出报告：[[3.outputs/知识库数字化报告_2026-06-07]]

## 待办看板

| 优先级 | 任务 | 位置 | 状态 |
|---|---|---|---|
| P0 | 新增资料入库、去重、补来源 | `0.Inbox/` | 持续 |
| P0 | 标准规范建立索引和关键条文卡 | `2.wiki/1.行业知识/` | 持续 |
| P1 | 施工/质量/安全资料沉淀为项目管理卡 | `2.wiki/3.项目管理/` | 持续 |
| P1 | PDF/Word 批量摘要与 OCR | `3.outputs/` | 待扩展 |
| P2 | 建立知识图谱和外部发布页 | `3.outputs/` | 待扩展 |

## Dataview 查询

```dataview
TABLE type, status, file.mtime
FROM "2.wiki"
WHERE contains(tags, "Area/土木工程")
SORT file.mtime DESC
LIMIT 20
```

```dataview
TABLE file.size, file.mtime
FROM "0.Inbox"
SORT file.mtime DESC
LIMIT 20
```
'@

foreach ($index in @(
    @{ Path = "2.wiki\1.行业知识\行业知识索引.md"; Title = "行业知识索引"; Tag = "Area/土木工程/行业知识"; Items = @("政策法规", "标准规范", "行业报告") },
    @{ Path = "2.wiki\2.专业知识\专业知识索引.md"; Title = "专业知识索引"; Tag = "Area/土木工程/专业知识"; Items = @("地基基础", "主体结构", "装饰装修", "机电安装", "市政工程", "水利水电", "道路桥梁") },
    @{ Path = "2.wiki\3.项目管理\项目管理索引.md"; Title = "项目管理索引"; Tag = "Area/土木工程/项目管理"; Items = @("施工技术", "质量控制", "安全管理", "成本管理", "进度管理") },
    @{ Path = "2.wiki\4.执业资格\执业资格考试索引.md"; Title = "执业资格考试索引"; Tag = "Area/土木工程/执业资格"; Items = @("一级建造师", "二级建造师", "监理工程师", "造价工程师") },
    @{ Path = "2.wiki\5.行业资源\行业资源索引.md"; Title = "行业资源索引"; Tag = "Area/土木工程/行业资源"; Items = @("软件工具", "计算工具", "图集图库") }
)) {
    $links = ($index.Items | ForEach-Object { "- [[${_}]]" }) -join "`n"
    $content = @"
---
type: index
tags:
  - $($index.Tag)
---

# $($index.Title)

## 分类

$links

## 最近补充

```dataview
TABLE type, status, file.mtime
FROM "2.wiki"
WHERE contains(tags, "$($index.Tag)")
SORT file.mtime DESC
LIMIT 20
```

## 返回

- [[知识库总览]]
- [[00-Home]]
"@
    Write-Utf8File -Path (Join-Path $Vault $index.Path) -Content $content
}

# Delete only obvious blank placeholders and generated caches.
$deleted = New-Object System.Collections.Generic.List[string]
$blankRootFiles = Get-ChildItem -LiteralPath $Vault -File | Where-Object {
    ($_.Length -eq 0) -or ($_.Name -like "未命名*" -and $_.Length -le 40)
}
foreach ($file in $blankRootFiles) {
    $deleted.Add($file.FullName) | Out-Null
    Remove-Item -LiteralPath $file.FullName -Force
}

$cacheItems = @()
$cacheItems += Get-ChildItem -LiteralPath $Vault -Recurse -Force -Directory -Filter "__pycache__" -ErrorAction SilentlyContinue
$cacheItems += Get-ChildItem -LiteralPath $Vault -Recurse -Force -File -Filter "*.pyc" -ErrorAction SilentlyContinue
foreach ($junkName in @(".DS_Store", "Thumbs.db", "desktop.ini")) {
    $cacheItems += Get-ChildItem -LiteralPath $Vault -Recurse -Force -File -Filter $junkName -ErrorAction SilentlyContinue
}
$cacheItems = $cacheItems | Sort-Object FullName -Descending
foreach ($item in $cacheItems) {
    if (Test-Path -LiteralPath $item.FullName) {
        $deleted.Add($item.FullName) | Out-Null
        Remove-Item -LiteralPath $item.FullName -Recurse -Force
    }
}

$extStats = Get-ChildItem -LiteralPath $Vault -Recurse -File |
    Group-Object Extension |
    Sort-Object Count -Descending |
    Select-Object -First 20 Count, Name

$pluginFiles = Get-ChildItem -LiteralPath $PluginTarget -Recurse -File |
    ForEach-Object { $_.FullName.Substring($Vault.Length + 1) }

$createdDirsText = if ($createdDirs.Count -gt 0) { ($createdDirs | ForEach-Object { "- $_" }) -join "`n" } else { "- 无，新目录已存在" }
$deletedText = if ($deleted.Count -gt 0) { ($deleted | ForEach-Object { "- $_" }) -join "`n" } else { "- 无" }
$pluginText = ($pluginFiles | ForEach-Object { "- $_" }) -join "`n"
$extText = ($extStats | ForEach-Object { "| $($_.Name) | $($_.Count) |" }) -join "`n"

Write-Utf8File -Path $ReportPath -Content @"
---
type: report
date: 2026-06-07
tags:
  - Area/土木工程
  - Digitalization/Report
---

# 知识库数字化报告 2026-06-07

## 本次完成

- 安装并启用 Obsidian 插件 `home-console`。
- 将 Home Console 的统计路径适配到当前土木工程知识库结构。
- 新增 `00-Home.md`、`知识库总览`、`数字化工作台` 和 5 个领域索引页。
- 配置 Obsidian 附件目录、日记目录和模板目录。
- 新增工程知识卡、规范标准卡、项目案例卡、日记模板。
- 清理空白占位文件和 Python 缓存文件。

## 新建目录

$createdDirsText

## 插件安装文件

$pluginText

## 清理记录

$deletedText

## 文件类型统计

| 扩展名 | 数量 |
|---|---:|
$extText

## Obsidian 使用方式

1. 打开 Vault：`F:\Civil Engineering Knowledge-base`。
2. 从左侧 Ribbon 点击 Home Console 图标，或命令面板执行 `Home Console: Open Home Console`。
3. 以 `00-Home.md` 作为文字首页，以 Home Console 作为仪表盘首页。
4. 新资料先放入 `0.Inbox/`，再转为 `2.wiki/` 或 `03-Knowledge/` 下的结构化知识卡。

## 后续建议

- 对 PDF、Word、WAV 分批做 OCR/ASR 和摘要索引。
- 给 `1.raw/` 大体量资料建立来源映射表，避免直接移动破坏来源。
- 后续可把 `文件摘要索引.md` 扩展为 Dataview 可查询的 frontmatter 索引。
"@

Write-Output "Vault setup completed."
Write-Output "Report: $ReportPath"
Write-Output "Deleted items: $($deleted.Count)"
Write-Output "Created dirs: $($createdDirs.Count)"
