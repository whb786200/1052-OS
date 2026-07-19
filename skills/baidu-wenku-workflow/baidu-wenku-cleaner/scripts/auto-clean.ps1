# 百度文库文档自动清理脚本
# 功能：自动遍历1-54页，删除所有未通过文档
# 使用方法：直接运行，脚本会自动检测网络并执行

param(
    [int]$MaxPages = 54,      # 最大清理页数
    [int]$RetryCount = 3,     # 网络重试次数
    [int]$WaitSeconds = 2     # 操作间隔（秒）
)

$ErrorActionPreference = "Continue"
$Url = "https://cuttlefish.baidu.com/shopmis#/commodityManage/documentation"

Write-Host "========================================" -ForegroundColor Cyan
Write-Host "  百度文库文档自动清理工具 v2.0" -ForegroundColor Cyan
Write-Host "========================================" -ForegroundColor Cyan
Write-Host ""

$totalDeleted = 0
$totalPages = 0
$script:CDPPort = 9222

# 检测浏览器连接状态
function Test-BrowserConnection {
    param([int]$Retries = 3)
    
    for ($i = 1; $i -le $Retries; $i++) {
        try {
            $result = & agent-browser --cdp $script:CDPPort get url 2>$null
            if ($LASTEXITCODE -eq 0) {
                return $true
            }
        } catch {}
        Write-Host "  等待浏览器连接... ($i/$Retries)" -ForegroundColor Yellow
        Start-Sleep -Seconds 2
    }
    return $false
}

# 等待并重试操作
function Invoke-WithRetry {
    param(
        [scriptblock]$Action,
        [int]$MaxRetries = 3,
        [string]$ActionName = "操作"
    )
    
    for ($i = 1; $i -le $MaxRetries; $i++) {
        try {
            $result = & $Action 2>$null
            if ($LASTEXITCODE -eq 0 -or $null -ne $result) {
                return $result
            }
        } catch {}
        
        if ($i -lt $MaxRetries) {
            Write-Host "  重试中... ($i/$MaxRetries)" -ForegroundColor Yellow
            Start-Sleep -Seconds 1
        }
    }
    return $null
}

# 主清理流程
function Clear-UnapprovedDocuments {
    param([int]$CurrentPage)
    
    $pageDeleted = 0
    
    # 获取页面快照
    $snapshot = Invoke-WithRetry -Action {
        & agent-browser --cdp $script:CDPPort snapshot -i 2>$null
    } -ActionName "获取页面"
    
    if (-not $snapshot) {
        Write-Host "  [页$CurrentPage] 获取页面失败，跳过" -ForegroundColor Red
        return 0
    }
    
    # 解析快照查找未通过文档
    $lines = $snapshot -split "`n"
    $rejectionButtons = @()
    $currentRejectionRef = $null
    
    foreach ($line in $lines) {
        if ($line -match '未通过.*查看原因') {
            # 找到未通过状态，提取ref
            if ($line -match '\[ref=(e\d+)\]') {
                $currentRejectionRef = $Matches[1]
            }
        }
        elseif ($line -match '删除.*\[ref=(e\d+)\]' -and $currentRejectionRef) {
            # 找到对应删除按钮
            $rejectionButtons += $Matches[1]
            $currentRejectionRef = $null
        }
    }
    
    if ($rejectionButtons.Count -eq 0) {
        Write-Host "  [页$CurrentPage] 没有未通过文档" -ForegroundColor Green
        return 0
    }
    
    Write-Host "  [页$CurrentPage] 发现 $($rejectionButtons.Count) 个未通过文档" -ForegroundColor Yellow
    
    # 删除每个未通过文档
    foreach ($btnRef in $rejectionButtons) {
        # 点击删除按钮
        $clickResult = Invoke-WithRetry -Action {
            & agent-browser --cdp $script:CDPPort click "@$btnRef" 2>$null
        } -ActionName "点击删除"
        
        Start-Sleep -Milliseconds 500
        
        # 点击确认按钮
        $confirmResult = Invoke-WithRetry -Action {
            & agent-browser --cdp $script:CDPPort find role button click --name "确认" 2>$null
        } -ActionName "确认删除"
        
        if ($confirmResult) {
            $pageDeleted++
            $totalDeleted++
            Write-Host "    ✓ 已删除 ($totalDeleted)" -ForegroundColor Green
        }
        
        Start-Sleep -Milliseconds $WaitSeconds * 500
    }
    
    return $pageDeleted
}

# 导航到指定页
function Go-ToPage {
    param([int]$PageNum)
    
    # 输入页码
    $fillResult = Invoke-WithRetry -Action {
        & agent-browser --cdp $script:CDPPort fill "@e36" "$PageNum" 2>$null
    } -ActionName "输入页码"
    
    Start-Sleep -Milliseconds 300
    
    # 按回车
    $pressResult = Invoke-WithRetry -Action {
        & agent-browser --cdp $script:CDPPort press Enter 2>$null
    } -ActionName "确认跳转"
    
    Start-Sleep -Seconds 2
}

# ============ 主程序 ============

Write-Host "[1/3] 检测浏览器连接..." -ForegroundColor Cyan
if (-not (Test-BrowserConnection)) {
    Write-Host "错误：无法连接到Chrome浏览器" -ForegroundColor Red
    Write-Host "请确保Chrome已开启调试模式（命令：chrome --remote-debugging-port=9222）" -ForegroundColor Yellow
    exit 1
}
Write-Host "✓ 浏览器连接成功" -ForegroundColor Green

Write-Host "[2/3] 打开文档管理页面..." -ForegroundColor Cyan
$openResult = Invoke-WithRetry -Action {
    & agent-browser --cdp $script:CDPPort open $Url 2>$null
} -ActionName "打开页面"
Start-Sleep -Seconds 3

Write-Host "[3/3] 开始自动清理..." -ForegroundColor Cyan
Write-Host ""

for ($page = 1; $page -le $MaxPages; $page++) {
    Write-Host "----------------------------------------" -ForegroundColor DarkGray
    Write-Host "正在处理第 $page / $MaxPages 页" -ForegroundColor White
    
    # 跳转到目标页
    if ($page -gt 1) {
        Go-ToPage -PageNum $page
    }
    
    # 清理当前页
    $deleted = Clear-UnapprovedDocuments -CurrentPage $page
    $totalPages++
    
    if ($deleted -gt 0) {
        Write-Host "  本页删除: $deleted 个" -ForegroundColor Green
    }
    
    # 检查是否还有下一页
    Start-Sleep -Seconds 1
    
    Write-Host ""
}

Write-Host ""
Write-Host "========================================" -ForegroundColor Cyan
Write-Host "  清理完成！" -ForegroundColor Cyan
Write-Host "========================================" -ForegroundColor Cyan
Write-Host "  处理页数: $totalPages" -ForegroundColor White
Write-Host "  删除总数: $totalDeleted" -ForegroundColor Green
Write-Host ""
