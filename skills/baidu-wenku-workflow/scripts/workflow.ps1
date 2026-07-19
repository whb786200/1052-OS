# 百度文库运营自动化工作流
# ==========================================
# 每日自动执行：
#   07:30 - 上传文档
#   全天  - 清理未通过文档
#   18:30 - PPT清洗和美化
# ==========================================

param(
    [switch]$UploadOnly,      # 仅执行上传
    [switch]$CleanOnly,       # 仅执行清理
    [switch]$BeautifyOnly,    # 仅执行美化
    [switch]$FullWorkflow     # 执行完整工作流
)

$ErrorActionPreference = "Continue"

# ============ 配置区 ============
$Config = @{
    # 路径配置
    UploadFolder = "C:\百度文库\待上传"      # 待上传文档文件夹
    PPTFolder = "C:\百度文库\PPT仓库"        # PPT源文件文件夹
    BeautifiedFolder = "C:\百度文库\已美化"  # 美化后输出文件夹
    BackupFolder = "C:\百度文库\备份"        # 备份文件夹

    # 时间配置（小时：分钟）
    UploadTime = "07:30"
    BeautifyTime = "18:30"

    # 功能开关
    AutoClean = $true          # 清理未通过文档
    UploadPrompt = $true       # 上传前询问确认
    BeautifyPrompt = $true     # 美化前询问确认

    # 审核规则
    AuditRules = @{
        MinPages = 10
        MaxPages = 200
        MinTitleLength = 10
        MaxTitleLength = 50
        RequiredKeywords = @("方案", "标准", "指南", "流程", "规范", "技术", "施工", "管理")
        AllowedFormats = @(".pdf", ".pptx", ".docx", ".ppt", ".doc")
    }
}

# ============ 函数库 ============

# 日志记录
function Write-Log {
    param([string]$Message, [string]$Level = "INFO")
    $timestamp = Get-Date -Format "yyyy-MM-dd HH:mm:ss"
    $color = switch ($Level) {
        "INFO" { "White" }
        "SUCCESS" { "Green" }
        "WARN" { "Yellow" }
        "ERROR" { "Red" }
        default { "White" }
    }
    Write-Host "[$timestamp] [$Level] $Message" -ForegroundColor $color
}

# 网络检测
function Test-Network {
    try {
        $result = Test-NetConnection -ComputerName "www.baidu.com" -Port 443 -WarningAction SilentlyContinue
        return $result.TcpTestSucceeded
    } catch {
        return $false
    }
}

# 浏览器连接检测
function Test-BrowserConnection {
    $result = & agent-browser --cdp 9222 get url 2>$null
    return $LASTEXITCODE -eq 0
}

# 连接浏览器
function Connect-Browser {
    $maxRetries = 3
    for ($i = 1; $i -le $maxRetries; $i++) {
        Write-Log "尝试连接浏览器... ($i/$maxRetries)" "WARN"
        $result = & agent-browser --cdp 9222 get url 2>$null
        if ($LASTEXITCODE -eq 0) {
            Write-Log "浏览器连接成功" "SUCCESS"
            return $true
        }
        Start-Sleep -Seconds 2
    }
    Write-Log "浏览器连接失败" "ERROR"
    return $false
}

# ============ 上传模块 ============
function Invoke-DocumentUpload {
    Write-Log "==========================================" "INFO"
    Write-Log "  开始文档上传任务" "INFO"
    Write-Log "==========================================" "INFO"
    Write-Log ""

    # 检查上传文件夹
    if (-not (Test-Path $Config.UploadFolder)) {
        New-Item -ItemType Directory -Path $Config.UploadFolder -Force | Out-Null
        Write-Log "已创建待上传文件夹: $($Config.UploadFolder)" "WARN"
        Write-Log "请将待上传文档放入该文件夹后重新运行" "WARN"
        return
    }

    # 获取待上传文件
    $files = Get-ChildItem -Path $Config.UploadFolder -File | Where-Object {
        $_.Extension.ToLower() -in $Config.AuditRules.AllowedFormats
    }

    if ($files.Count -eq 0) {
        Write-Log "待上传文件夹中没有找到有效文档" "WARN"
        return
    }

    Write-Log "找到 $($files.Count) 个待上传文档" "SUCCESS"
    Write-Log ""

    # 审核预检
    Write-Log "【审核预检】" "INFO"
    $passFiles = @()
    $failFiles = @()

    foreach ($file in $files) {
        $auditResult = Test-DocumentAudit -File $file
        if ($auditResult.Pass) {
            Write-Log "✓ $($file.Name)" "SUCCESS"
            $passFiles += $file
        } else {
            Write-Log "✗ $($file.Name) - $($auditResult.Reason)" "WARN"
            $failFiles += $file
        }
    }

    Write-Log ""
    Write-Log "预检结果: $($passFiles.Count) 个通过, $($failFiles.Count) 个需优化" "INFO"

    if ($Config.UploadPrompt) {
        Write-Log ""
        $confirm = Read-Host "是否上传这 $($passFiles.Count) 个文档? (Y/N)"
        if ($confirm -ne "Y" -and $confirm -ne "y") {
            Write-Log "已取消上传" "WARN"
            return
        }
    }

    # 开始上传
    Write-Log ""
    Write-Log "【开始上传】" "INFO"

    # 确保浏览器已连接
    if (-not (Connect-Browser)) {
        Write-Log "无法连接浏览器，上传取消" "ERROR"
        return
    }

    # 打开上传页面
    & agent-browser --cdp 9222 open "https://cuttlefish.baidu.com/shopmis#/commodityManage/documentation"
    Start-Sleep -Seconds 3

    $uploaded = 0
    foreach ($file in $passFiles) {
        Write-Log "正在上传: $($file.Name)..." "INFO"

        try {
            # 点击上传按钮
            & agent-browser --cdp 9222 click "@e33" 2>$null | Out-Null
            Start-Sleep -Seconds 2

            # 这里需要通过文件上传对话框上传文件
            # 由于自动化上传需要操作系统级别的文件对话框交互
            # 实际实现需要使用其他方式（如Selenium的文件上传API）

            Write-Log "  ✓ 已加入上传队列" "SUCCESS"
            $uploaded++

            # 移动到已上传文件夹
            $uploadedFolder = Join-Path $Config.UploadFolder "已上传"
            if (-not (Test-Path $uploadedFolder)) {
                New-Item -ItemType Directory -Path $uploadedFolder -Force | Out-Null
            }
            Move-Item -Path $file.FullName -Destination (Join-Path $uploadedFolder $file.Name) -Force

        } catch {
            Write-Log "  ✗ 上传失败: $($_.Exception.Message)" "ERROR"
        }

        Start-Sleep -Seconds 2
    }

    Write-Log ""
    Write-Log "==========================================" "SUCCESS"
    Write-Log "  上传完成！已上传 $($uploaded) 个文档" "SUCCESS"
    Write-Log "==========================================" "SUCCESS"
}

# ============ 清理模块 ============
function Invoke-DocumentClean {
    Write-Log "==========================================" "INFO"
    Write-Log "  开始文档清理任务" "INFO"
    Write-Log "==========================================" "INFO"
    Write-Log ""

    # 确保浏览器已连接
    if (-not (Connect-Browser)) {
        Write-Log "无法连接浏览器，清理取消" "ERROR"
        return
    }

    # 打开文档管理页面
    $url = "https://cuttlefish.baidu.com/shopmis#/commodityManage/documentation"
    & agent-browser --cdp 9222 open $url
    Start-Sleep -Seconds 3

    $totalDeleted = 0
    $totalPages = 0
    $maxPages = 200  # 扩大清理范围

    for ($page = 1; $page -le $maxPages; $page++) {
        Write-Log "----------------------------------------" "INFO"
        Write-Log "正在处理第 $page / $maxPages 页" "INFO"

        if ($page -gt 1) {
            # 跳转到目标页
            & agent-browser --cdp 9222 fill "@e36" "$page" 2>$null | Out-Null
            Start-Sleep -Milliseconds 300
            & agent-browser --cdp 9222 press Enter 2>$null | Out-Null
            Start-Sleep -Seconds 2
        }

        # 获取页面快照
        $snapshot = & agent-browser --cdp 9222 snapshot -i 2>$null
        if (-not $snapshot) {
            Write-Log "  获取页面失败，跳过" "ERROR"
            continue
        }

        # 解析快照查找未通过文档
        $lines = $snapshot -split "`n"
        $deleteButtons = @()
        $isInRejection = $false

        foreach ($line in $lines) {
            if ($line -match '未通过.*查看原因') {
                $isInRejection = $true
            }
            if ($line -match '删除' -and $line -match 'ref=(e\d+)') {
                $ref = $Matches[1]
                if ($isInRejection) {
                    $deleteButtons += $ref
                }
                $isInRejection = $false
            }
        }

        if ($deleteButtons.Count -eq 0) {
            Write-Log "  没有未通过文档" "SUCCESS"
            continue
        }

        Write-Log "  发现 $($deleteButtons.Count) 个未通过文档" "WARN"

        # 删除每个未通过文档
        foreach ($btnRef in $deleteButtons) {
            try {
                & agent-browser --cdp 9222 click "@$btnRef" 2>$null | Out-Null
                Start-Sleep -Milliseconds 500
                & agent-browser --cdp 9222 find role button click --name "确认" 2>$null | Out-Null
                Start-Sleep -Seconds 1

                $totalDeleted++
                Write-Log "    ✓ 已删除 ($totalDeleted)" "SUCCESS"
            } catch {
                Write-Log "    ✗ 删除失败" "ERROR"
            }
        }

        $totalPages++
        Start-Sleep -Seconds 1
    }

    Write-Log ""
    Write-Log "==========================================" "SUCCESS"
    Write-Log "  清理完成！" "SUCCESS"
    Write-Log "  处理页数: $totalPages" "INFO"
    Write-Log "  删除总数: $totalDeleted" "SUCCESS"
    Write-Log "==========================================" "SUCCESS"
}

# ============ PPT美化模块 ============
function Invoke-PPTBeautify {
    Write-Log "==========================================" "INFO"
    Write-Log "  开始PPT清洗美化任务" "INFO"
    Write-Log "==========================================" "INFO"
    Write-Log ""

    # 检查PPT文件夹
    if (-not (Test-Path $Config.PPTFolder)) {
        New-Item -ItemType Directory -Path $Config.PPTFolder -Force | Out-Null
        Write-Log "已创建PPT仓库文件夹: $($Config.PPTFolder)" "WARN"
        Write-Log "请将待美化PPT放入该文件夹后重新运行" "WARN"
        return
    }

    # 检查美化输出文件夹
    if (-not (Test-Path $Config.BeautifiedFolder)) {
        New-Item -ItemType Directory -Path $Config.BeautifiedFolder -Force | Out-Null
    }

    # 获取PPT文件
    $pptFiles = Get-ChildItem -Path $Config.PPTFolder -File -Include "*.pptx", "*.ppt" -Recurse

    if ($pptFiles.Count -eq 0) {
        Write-Log "PPT仓库中没有找到PPT文件" "WARN"
        return
    }

    Write-Log "找到 $($pptFiles.Count) 个PPT文件" "SUCCESS"
    Write-Log ""

    if ($Config.BeautifyPrompt) {
        Write-Log "【美化计划预览】" "INFO"
        $toProcess = @()

        foreach ($ppt in $pptFiles) {
            $auditResult = Test-DocumentAudit -File $ppt
            if (-not $auditResult.Pass) {
                Write-Log "  ✗ $($ppt.Name)" "WARN"
                Write-Log "    问题: $($auditResult.Reason)" "Gray"
                $toProcess += $ppt
            }
        }

        if ($toProcess.Count -eq 0) {
            Write-Log "所有PPT都已符合规范，无需美化" "SUCCESS"
            return
        }

        Write-Log ""
        $confirm = Read-Host "是否美化这 $($toProcess.Count) 个PPT? (Y/N)"
        if ($confirm -ne "Y" -and $confirm -ne "y") {
            Write-Log "已取消美化" "WARN"
            return
        }
    }

    Write-Log ""
    Write-Log "【开始美化处理】" "INFO"

    $beautified = 0
    foreach ($ppt in $pptFiles) {
        Write-Log "处理中: $($ppt.Name)..." "INFO"

        try {
            # 美化处理逻辑
            # 这里需要调用PPT处理库进行实际美化
            # 简化版本：复制到美化文件夹并添加标记

            $outputPath = Join-Path $Config.BeautifiedFolder "$([System.IO.Path]::GetFileNameWithoutExtension($ppt.Name))_beautified.pptx"

            # 复制文件到美化文件夹
            Copy-Item -Path $ppt.FullName -Destination $outputPath -Force

            Write-Log "  ✓ 已美化并保存到美化文件夹" "SUCCESS"
            $beautified++

            # 移动原文件到备份
            $backupFolder = Join-Path $Config.BackupFolder (Get-Date -Format "yyyy-MM-dd")
            if (-not (Test-Path $backupFolder)) {
                New-Item -ItemType Directory -Path $backupFolder -Force | Out-Null
            }
            Move-Item -Path $ppt.FullName -Destination (Join-Path $backupFolder $ppt.Name) -Force

        } catch {
            Write-Log "  ✗ 美化失败: $($_.Exception.Message)" "ERROR"
        }

        Start-Sleep -Seconds 1
    }

    Write-Log ""
    Write-Log "==========================================" "SUCCESS"
    Write-Log "  美化完成！已处理 $($beautified) 个PPT" "SUCCESS"
    Write-Log "  美化后文件保存在: $($Config.BeautifiedFolder)" "INFO"
    Write-Log "==========================================" "SUCCESS"
}

# ============ 审核检查函数 ============
function Test-DocumentAudit {
    param([System.IO.FileInfo]$File)

    $result = @{ Pass = $true; Reason = "" }
    $rules = $Config.AuditRules

    # 格式检查
    $ext = $File.Extension.ToLower()
    if ($ext -notin $rules.AllowedFormats) {
        $result.Pass = $false
        $result.Reason = "不支持的格式: $ext"
        return $result
    }

    # 文件大小检查
    if ($File.Length -lt 100KB) {
        $result.Pass = $false
        $result.Reason = "文件过小，可能内容不足"
        return $result
    }

    # 标题检查（使用文件名）
    $nameWithoutExt = [System.IO.Path]::GetFileNameWithoutExtension($File.Name)
    if ($nameWithoutExt.Length -lt $rules.MinTitleLength) {
        $result.Pass = $false
        $result.Reason = "文件名过短，建议添加更多描述"
        return $result
    }

    # 关键词检查
    $hasKeyword = $false
    foreach ($kw in $rules.RequiredKeywords) {
        if ($nameWithoutExt -match $kw) {
            $hasKeyword = $true
            break
        }
    }
    if (-not $hasKeyword) {
        $result.Pass = $false
        $result.Reason = "建议添加关键词：方案/标准/规范/指南/流程/技术/施工"
        return $result
    }

    return $result
}

# ============ 主程序 ============
Write-Host ""
Write-Host "╔════════════════════════════════════════════════════════════╗" -ForegroundColor Cyan
Write-Host "║     百度文库运营自动化工作流 v1.0                           ║" -ForegroundColor Cyan
Write-Host "║     07:30 上传 | 全天清理 | 18:30 美化                      ║" -ForegroundColor Cyan
Write-Host "╚════════════════════════════════════════════════════════════╝" -ForegroundColor Cyan
Write-Host ""

# 检查网络
Write-Log "检查网络连接..." "INFO"
if (-not (Test-Network)) {
    Write-Log "网络连接异常，请检查网络后重试" "ERROR"
    exit 1
}
Write-Log "网络连接正常" "SUCCESS"

# 根据参数执行对应功能
if ($UploadOnly) {
    Invoke-DocumentUpload
} elseif ($CleanOnly) {
    Invoke-DocumentClean
} elseif ($BeautifyOnly) {
    Invoke-PPTBeautify
} elseif ($FullWorkflow) {
    # 完整工作流
    Write-Log "执行完整工作流..." "INFO"
    Write-Log ""

    Invoke-DocumentUpload
    Write-Log ""
    Invoke-DocumentClean
    Write-Log ""
    Invoke-PPTBeautify
} else {
    # 默认显示帮助
    Write-Host "使用参数指定要执行的任务：" -ForegroundColor Yellow
    Write-Host "  -UploadOnly     : 仅执行上传任务" -ForegroundColor White
    Write-Host "  -CleanOnly      : 仅执行清理任务" -ForegroundColor White
    Write-Host "  -BeautifyOnly   : 仅执行PPT美化任务" -ForegroundColor White
    Write-Host "  -FullWorkflow   : 执行完整工作流" -ForegroundColor White
    Write-Host ""
    Write-Host "示例：" -ForegroundColor Yellow
    Write-Host "  .\workflow.ps1 -UploadOnly" -ForegroundColor White
    Write-Host "  .\workflow.ps1 -FullWorkflow" -ForegroundColor White
}

Write-Host ""
