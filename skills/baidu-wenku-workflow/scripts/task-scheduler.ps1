# 百度文库工作流定时任务配置脚本
# 用于创建、查看、删除Windows计划任务

param(
    [switch]$Setup,       # 创建定时任务
    [switch]$View,        # 查看定时任务
    [switch]$Remove,      # 删除定时任务
    [switch]$RunNow       # 立即运行定时任务
)

$ErrorActionPreference = "Stop"

# ============ 配置区 ============
$TaskConfig = @{
    TaskPrefix = "BaiduWenku"
    ScriptPath = Join-Path $PSScriptRoot "workflow.ps1"
    
    # 定时任务配置
    Tasks = @(
        @{
            Name = "Upload_0730"
            DisplayName = "百度文库-07:30文档上传"
            Description = "每日07:30自动上传待发布文档到百度文库"
            Time = "07:30"
            Argument = "-UploadOnly"
            DaysOfWeek = @(1, 2, 3, 4, 5, 6, 0)  # 每天
        }
        @{
            Name = "Clean_AllDay"
            DisplayName = "百度文库-持续清理"
            Description = "每隔30分钟清理一次未通过文档"
            Time = "00:00"
            Argument = "-CleanOnly"
            IntervalMinutes = 30  # 每30分钟运行一次
        }
        @{
            Name = "Beautify_1830"
            DisplayName = "百度文库-18:30PPT美化"
            Description = "每日18:30根据审核规则美化PPT"
            Time = "18:30"
            Argument = "-BeautifyOnly"
            DaysOfWeek = @(1, 2, 3, 4, 5, 6, 0)  # 每天
        }
    )
}

# ============ 函数库 ============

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

# 创建单个定时任务
function New-ScheduledTask {
    param(
        [hashtable]$Task,
        [string]$Prefix
    )
    
    $taskName = "$Prefix-$($Task.Name)"
    $action = New-ScheduledTaskAction -Execute "powershell.exe" -Argument "-NoProfile -ExecutionPolicy Bypass -File `"$($TaskConfig.ScriptPath)`" $($Task.Argument)"
    
    if ($Task.IntervalMinutes) {
        # 间隔任务
        $trigger = New-ScheduledTaskTrigger -Once -At "00:00" -RepetitionInterval (New-TimeSpan -Minutes $Task.IntervalMinutes) -RepetitionDuration (New-TimeSpan -Days 9999)
        Write-Log "创建间隔任务: $taskName (每$($Task.IntervalMinutes)分钟)" "INFO"
    } else {
        # 每日定时任务
        $trigger = New-ScheduledTaskTrigger -Daily -At $Task.Time -DaysOfWeek $Task.DaysOfWeek
        Write-Log "创建定时任务: $taskName (每日$($Task.Time))" "INFO"
    }
    
    $principal = New-ScheduledTaskPrincipal -UserId "$env:USERNAME" -LogonType Interactive -RunLevel Highest
    
    $settings = New-ScheduledTaskSettingsSet -AllowStartIfOnBatteries -DontStopIfGoingOnBatteries -StartWhenAvailable -ExecutionTimeLimit (New-TimeSpan -Hours 2)
    
    # 检查是否已存在
    $existingTask = Get-ScheduledTask -TaskName $taskName -ErrorAction SilentlyContinue
    
    if ($existingTask) {
        Write-Log "任务已存在，更新: $taskName" "WARN"
        Unregister-ScheduledTask -TaskName $taskName -Confirm:$false
    }
    
    Register-ScheduledTask -TaskName $taskName -Action $action -Trigger $trigger -Principal $principal -Settings $settings -Description $Task.Description | Out-Null
    
    Write-Log "✓ 任务创建成功: $taskName" "SUCCESS"
}

# 查看所有任务
function View-ScheduledTasks {
    Write-Log "==========================================" "INFO"
    Write-Log "  百度文库工作流定时任务" "INFO"
    Write-Log "==========================================" "INFO"
    Write-Log ""
    
    foreach ($task in $TaskConfig.Tasks) {
        $taskName = "$($TaskConfig.TaskPrefix)-$($task.Name)"
        $scheduledTask = Get-ScheduledTask -TaskName $taskName -ErrorAction SilentlyContinue
        
        if ($scheduledTask) {
            $info = Get-ScheduledTaskInfo -TaskName $taskName -ErrorAction SilentlyContinue
            
            Write-Host "----------------------------------------" -ForegroundColor Cyan
            Write-Host "任务名称: $($scheduledTask.TaskName)" -ForegroundColor White
            Write-Host "显示名称: $($task.DisplayName)" -ForegroundColor White
            Write-Host "描述: $($task.Description)" -ForegroundColor Gray
            
            if ($task.IntervalMinutes) {
                Write-Host "执行频率: 每隔 $($task.IntervalMinutes) 分钟" -ForegroundColor Yellow
            } else {
                Write-Host "执行时间: 每日 $($task.Time)" -ForegroundColor Yellow
            }
            
            if ($info) {
                Write-Host "状态: $($scheduledTask.State)" -ForegroundColor $(if ($scheduledTask.State -eq 'Ready') { 'Green' } else { 'Yellow' })
                if ($info.NextRunTime) {
                    Write-Host "下次运行: $($info.NextRunTime)" -ForegroundColor Cyan
                }
                if ($info.LastRunTime) {
                    Write-Host "上次运行: $($info.LastRunTime)" -ForegroundColor Gray
                }
            }
            
            Write-Host ""
        } else {
            Write-Host "----------------------------------------" -ForegroundColor Red
            Write-Host "任务名称: $taskName" -ForegroundColor White
            Write-Host "状态: 未创建" -ForegroundColor Red
            Write-Host ""
        }
    }
    
    Write-Host "==========================================" -ForegroundColor Gray
}

# 删除所有任务
function Remove-ScheduledTasks {
    Write-Log "开始删除定时任务..." "WARN"
    
    foreach ($task in $TaskConfig.Tasks) {
        $taskName = "$($TaskConfig.TaskPrefix)-$($task.Name)"
        
        try {
            $existingTask = Get-ScheduledTask -TaskName $taskName -ErrorAction SilentlyContinue
            if ($existingTask) {
                Unregister-ScheduledTask -TaskName $taskName -Confirm:$false
                Write-Log "✓ 已删除: $taskName" "SUCCESS"
            } else {
                Write-Log "任务不存在: $taskName" "WARN"
            }
        } catch {
            Write-Log "删除失败: $taskName - $($_.Exception.Message)" "ERROR"
        }
    }
    
    Write-Log "删除完成" "SUCCESS"
}

# 运行单个任务
function Run-ScheduledTaskNow {
    param([string]$TaskName)
    
    try {
        Start-ScheduledTask -TaskName $TaskName
        Write-Log "✓ 任务已启动: $TaskName" "SUCCESS"
    } catch {
        Write-Log "启动失败: $TaskName - $($_.Exception.Message)" "ERROR"
    }
}

# ============ 主程序 ============

Write-Host ""
Write-Host "╔════════════════════════════════════════════════════════════╗" -ForegroundColor Cyan
Write-Host "║     百度文库工作流 - 定时任务配置工具                     ║" -ForegroundColor Cyan
Write-Host "╚════════════════════════════════════════════════════════════╝" -ForegroundColor Cyan
Write-Host ""

# 检查管理员权限
$isAdmin = ([Security.Principal.WindowsPrincipal] [Security.Principal.WindowsIdentity]::GetCurrent()).IsInRole([Security.Principal.WindowsBuiltInRole]::Administrator)

if (-not $isAdmin) {
    Write-Log "提示：部分功能需要管理员权限" "WARN"
    Write-Log "建议以管理员身份运行此脚本" "WARN"
    Write-Host ""
}

# 检查脚本路径
if (-not (Test-Path $TaskConfig.ScriptPath)) {
    Write-Log "错误：工作流脚本不存在" "ERROR"
    Write-Log "路径: $($TaskConfig.ScriptPath)" "ERROR"
    exit 1
}

# 根据参数执行操作
if ($Setup) {
    Write-Log "==========================================" "INFO"
    Write-Log "  创建定时任务" "INFO"
    Write-Log "==========================================" "INFO"
    Write-Log ""
    
    foreach ($task in $TaskConfig.Tasks) {
        New-ScheduledTask -Task $task -Prefix $TaskConfig.TaskPrefix
    }
    
    Write-Log ""
    Write-Log "==========================================" "SUCCESS"
    Write-Log "  定时任务创建完成！" "SUCCESS"
    Write-Log "==========================================" "SUCCESS"
    Write-Log ""
    Write-Log "使用 -View 参数查看任务状态" "INFO"
    
} elseif ($View) {
    View-ScheduledTasks
    
} elseif ($Remove) {
    Write-Host ""
    $confirm = Read-Host "确定要删除所有百度文库相关定时任务吗? (Y/N)"
    if ($confirm -eq "Y" -or $confirm -eq "y") {
        Remove-ScheduledTasks
    } else {
        Write-Log "已取消" "WARN"
    }
    
} elseif ($RunNow) {
    Write-Log "选择要运行的任务：" "INFO"
    Write-Log "1. 上传任务 (Upload_0730)" "INFO"
    Write-Log "2. 清理任务 (Clean_AllDay)" "INFO"
    Write-Log "3. 美化任务 (Beautify_1830)" "INFO"
    Write-Log "4. 全部运行" "INFO"
    
    $choice = Read-Host "请输入选项 (1-4)"
    
    switch ($choice) {
        "1" { Run-ScheduledTaskNow -TaskName "$($TaskConfig.TaskPrefix)-Upload_0730" }
        "2" { Run-ScheduledTaskNow -TaskName "$($TaskConfig.TaskPrefix)-Clean_AllDay" }
        "3" { Run-ScheduledTaskNow -TaskName "$($TaskConfig.TaskPrefix)-Beautify_1830" }
        "4" {
            foreach ($task in $TaskConfig.Tasks) {
                Run-ScheduledTaskNow -TaskName "$($TaskConfig.TaskPrefix)-$($task.Name)"
            }
        }
        default { Write-Log "无效选项" "ERROR" }
    }
    
} else {
    Write-Host "使用参数指定操作：" -ForegroundColor Yellow
    Write-Host "  -Setup    : 创建定时任务" -ForegroundColor White
    Write-Host "  -View     : 查看定时任务" -ForegroundColor White
    Write-Host "  -Remove   : 删除定时任务" -ForegroundColor White
    Write-Host "  -RunNow   : 立即运行任务" -ForegroundColor White
    Write-Host ""
    Write-Host "示例：" -ForegroundColor Yellow
    Write-Host "  .\task-scheduler.ps1 -Setup" -ForegroundColor White
    Write-Host "  .\task-scheduler.ps1 -View" -ForegroundColor White
    Write-Host ""
    
    # 默认显示帮助信息
    View-ScheduledTasks
}

Write-Host ""