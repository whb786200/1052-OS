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

function New-PageIfMissing {
    param(
        [Parameter(Mandatory = $true)][string]$RelativePath,
        [Parameter(Mandatory = $true)][string]$Title,
        [string]$Description = "",
        [string[]]$Links = @(),
        [string[]]$Tags = @("Area/土木工程", "Status/占位索引")
    )

    $path = Join-Path $Vault $RelativePath
    if (Test-Path -LiteralPath $path) {
        return $false
    }

    $tagText = ($Tags | ForEach-Object { "  - $_" }) -join "`n"
    $linkText = if ($Links.Count -gt 0) {
        ($Links | ForEach-Object { "- $_" }) -join "`n"
    } else {
        "- [[00-Home]]"
    }

    $content = @"
---
type: placeholder-index
status: draft
created: 2026-06-08
tags:
$tagText
---

# $Title

$Description

## 快速入口

$linkText

## 后续整理

- 补充来源资料映射。
- 提炼核心知识卡。
- 关联规范、案例和项目管理条目。
"@

    Write-Utf8File -Path $path -Content $content
    return $true
}

if (-not (Test-Path -LiteralPath $Vault)) {
    throw "Vault not found: $Vault"
}

$created = New-Object System.Collections.Generic.List[string]

$pages = @(
    @{ Path = "目录索引.md"; Title = "目录索引"; Description = "Vault 的总目录入口。"; Links = @("[[00-Home]]", "[[2.wiki/0.总览/知识库总览]]", "[[2.wiki/0.总览/数字化工作台]]", "[[知识库搜索索引]]") },
    @{ Path = "文件摘要索引.md"; Title = "文件摘要索引"; Description = "资料摘要与检索入口，后续用于承接 OCR/ASR/摘要结果。"; Links = @("[[知识库搜索索引]]", "[[3.outputs/automation/dead-links-fast_2026-06-08]]", "[[3.outputs/automation/自动维护报告_2026-06-08]]") },
    @{ Path = "自动整理执行报告_最终版.md"; Title = "自动整理执行报告_最终版"; Description = "历史自动整理报告入口，当前以自动维护报告承接。"; Links = @("[[3.outputs/automation/自动维护报告_2026-06-08]]", "[[3.outputs/automation/latest-health]]") },
    @{ Path = "0.Inbox.md"; Title = "0.Inbox"; Description = "新资料收件箱索引页。"; Links = @("[[00-Home]]") },
    @{ Path = "1.raw.md"; Title = "1.raw"; Description = "原始资料索引页。"; Links = @("[[00-Home]]", "[[📂 IMA原始资料]]") },
    @{ Path = "2.wiki.md"; Title = "2.wiki"; Description = "结构化知识主体入口。"; Links = @("[[2.wiki/0.总览/知识库总览]]", "[[2.wiki/1.行业知识/行业知识索引]]", "[[2.wiki/2.专业知识/专业知识索引]]", "[[2.wiki/3.项目管理/项目管理索引]]") },
    @{ Path = "3.outputs.md"; Title = "3.outputs"; Description = "输出成果与自动化报告入口。"; Links = @("[[3.outputs/automation/自动维护报告_2026-06-08]]", "[[3.outputs/automation/dead-links-fast_2026-06-08]]") },
    @{ Path = "5.attachments.md"; Title = "5.attachments"; Description = "附件统一入口。"; Links = @("[[00-Home]]") },
    @{ Path = "01-Daily.md"; Title = "01-Daily"; Description = "日记目录入口。"; Links = @("[[2.wiki/0.总览/数字化工作台]]") },
    @{ Path = "03-Knowledge.md"; Title = "03-Knowledge"; Description = "结构化知识卡入口。"; Links = @("[[00-Home]]", "[[2.wiki/0.总览/知识库总览]]") },

    @{ Path = "安全管理/安全管理.md"; Title = "安全管理"; Description = "安全管理专题索引。"; Links = @("[[HSE管理体系/HSE管理体系]]", "[[2.wiki/3.项目管理/项目管理索引]]") },
    @{ Path = "质量管理/质量管理.md"; Title = "质量管理"; Description = "质量管理专题索引。"; Links = @("[[2.wiki/3.项目管理/质量控制]]", "[[知识库搜索索引]]") },
    @{ Path = "HSE管理体系/HSE管理体系.md"; Title = "HSE管理体系"; Description = "HSE 管理体系专题索引。"; Links = @("[[安全管理/安全管理]]") },
    @{ Path = "成本管理/成本管理.md"; Title = "成本管理"; Description = "成本管理专题索引。"; Links = @("[[2.wiki/3.项目管理/成本管理]]") },
    @{ Path = "进度管理/进度管理.md"; Title = "进度管理"; Description = "进度管理专题索引。"; Links = @("[[2.wiki/3.项目管理/进度管理]]") },
    @{ Path = "深基坑支护/深基坑支护.md"; Title = "深基坑支护"; Description = "深基坑支护专题索引。"; Links = @("[[2.wiki/2.专业知识/地基基础]]") },
    @{ Path = "测量工程/测量工程.md"; Title = "测量工程"; Description = "测量工程专题索引。"; Links = @("[[施工资料管理/施工测量记录]]") },
    @{ Path = "技术交底/技术交底.md"; Title = "技术交底"; Description = "技术交底专题索引。"; Links = @("[[施工资料管理/施工技术资料]]") },
    @{ Path = "监理资料/监理资料.md"; Title = "监理资料"; Description = "监理资料专题索引。"; Links = @("[[施工资料管理/工程竣工文件]]") },

    @{ Path = "2.wiki/1.行业知识/政策法规.md"; Title = "政策法规"; Description = "政策法规分类页。"; Links = @("[[2.wiki/1.行业知识/行业知识索引]]") },
    @{ Path = "2.wiki/1.行业知识/标准规范.md"; Title = "标准规范"; Description = "标准规范分类页。"; Links = @("[[2.wiki/1.行业知识/行业知识索引]]") },
    @{ Path = "2.wiki/1.行业知识/行业报告.md"; Title = "行业报告"; Description = "行业报告分类页。"; Links = @("[[2.wiki/1.行业知识/行业知识索引]]") },
    @{ Path = "2.wiki/2.专业知识/地基基础.md"; Title = "地基基础"; Description = "地基基础分类页。"; Links = @("[[2.wiki/2.专业知识/专业知识索引]]", "[[深基坑支护/深基坑支护]]") },
    @{ Path = "2.wiki/2.专业知识/主体结构.md"; Title = "主体结构"; Description = "主体结构分类页。"; Links = @("[[2.wiki/2.专业知识/专业知识索引]]") },
    @{ Path = "2.wiki/2.专业知识/装饰装修.md"; Title = "装饰装修"; Description = "装饰装修分类页。"; Links = @("[[2.wiki/2.专业知识/专业知识索引]]") },
    @{ Path = "2.wiki/2.专业知识/机电安装.md"; Title = "机电安装"; Description = "机电安装分类页。"; Links = @("[[2.wiki/2.专业知识/专业知识索引]]") },
    @{ Path = "2.wiki/2.专业知识/市政工程.md"; Title = "市政工程"; Description = "市政工程分类页。"; Links = @("[[2.wiki/2.专业知识/专业知识索引]]") },
    @{ Path = "2.wiki/2.专业知识/水利水电.md"; Title = "水利水电"; Description = "水利水电分类页。"; Links = @("[[2.wiki/2.专业知识/专业知识索引]]") },
    @{ Path = "2.wiki/2.专业知识/道路桥梁.md"; Title = "道路桥梁"; Description = "道路桥梁分类页。"; Links = @("[[2.wiki/2.专业知识/专业知识索引]]") },
    @{ Path = "2.wiki/3.项目管理/施工技术.md"; Title = "施工技术"; Description = "施工技术分类页。"; Links = @("[[2.wiki/3.项目管理/项目管理索引]]", "[[技术交底/技术交底]]") },
    @{ Path = "2.wiki/3.项目管理/质量控制.md"; Title = "质量控制"; Description = "质量控制分类页。"; Links = @("[[质量管理/质量管理]]", "[[2.wiki/3.项目管理/项目管理索引]]") },
    @{ Path = "2.wiki/3.项目管理/安全管理.md"; Title = "安全管理"; Description = "项目安全管理分类页。"; Links = @("[[安全管理/安全管理]]", "[[2.wiki/3.项目管理/项目管理索引]]") },
    @{ Path = "2.wiki/3.项目管理/成本管理.md"; Title = "成本管理"; Description = "项目成本管理分类页。"; Links = @("[[成本管理/成本管理]]", "[[2.wiki/3.项目管理/项目管理索引]]") },
    @{ Path = "2.wiki/3.项目管理/进度管理.md"; Title = "进度管理"; Description = "项目进度管理分类页。"; Links = @("[[进度管理/进度管理]]", "[[2.wiki/3.项目管理/项目管理索引]]") },
    @{ Path = "2.wiki/4.执业资格/一级建造师.md"; Title = "一级建造师"; Description = "一级建造师资料分类页。"; Links = @("[[2.wiki/4.执业资格/执业资格考试索引]]") },
    @{ Path = "2.wiki/4.执业资格/二级建造师.md"; Title = "二级建造师"; Description = "二级建造师资料分类页。"; Links = @("[[2.wiki/4.执业资格/执业资格考试索引]]") },
    @{ Path = "2.wiki/4.执业资格/监理工程师.md"; Title = "监理工程师"; Description = "监理工程师资料分类页。"; Links = @("[[2.wiki/4.执业资格/执业资格考试索引]]") },
    @{ Path = "2.wiki/4.执业资格/造价工程师.md"; Title = "造价工程师"; Description = "造价工程师资料分类页。"; Links = @("[[2.wiki/4.执业资格/执业资格考试索引]]") },
    @{ Path = "2.wiki/5.行业资源/软件工具.md"; Title = "软件工具"; Description = "软件工具分类页。"; Links = @("[[2.wiki/5.行业资源/行业资源索引]]") },
    @{ Path = "2.wiki/5.行业资源/计算工具.md"; Title = "计算工具"; Description = "计算工具分类页。"; Links = @("[[2.wiki/5.行业资源/行业资源索引]]") },
    @{ Path = "2.wiki/5.行业资源/图集图库.md"; Title = "图集图库"; Description = "图集图库分类页。"; Links = @("[[2.wiki/5.行业资源/行业资源索引]]") }
)

foreach ($page in $pages) {
    if (New-PageIfMissing -RelativePath $page.Path -Title $page.Title -Description $page.Description -Links $page.Links) {
        $created.Add($page.Path) | Out-Null
    }
}

$reportPath = Join-Path $Vault "3.outputs\automation\placeholder-pages_2026-06-08.md"
$createdText = if ($created.Count -gt 0) {
    ($created | ForEach-Object { "- $_" }) -join "`n"
} else {
    "- 无，新页面均已存在"
}

Write-Utf8File -Path $reportPath -Content @"
---
type: placeholder-page-report
date: 2026-06-08
tags:
  - Area/土木工程
  - Automation/PlaceholderPages
---

# Placeholder Pages 2026-06-08

## Created

$createdText

## Rule

Only high-confidence navigation and category pages were created. Existing files were not overwritten.
"@

Write-Output "Placeholder page creation completed."
Write-Output "Created: $($created.Count)"
Write-Output "Report: $reportPath"
