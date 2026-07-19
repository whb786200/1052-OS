# GitHub 发布脚本
# 将百度文库工作流Skill发布到GitHub

param(
    [string]$GitHubUser = "",
    [string]$RepoName = "baidu-wenku-workflow",
    [string]$Branch = "main"
)

Write-Host ""
Write-Host "========================================" -ForegroundColor Cyan
Write-Host "  百度文库工作流 - GitHub 发布工具" -ForegroundColor Cyan
Write-Host "========================================" -ForegroundColor Cyan
Write-Host ""

$LocalPath = $PSScriptRoot
$RemoteUrl = "https://github.com/$GitHubUser/$RepoName.git"

# 检查参数
if ([string]::IsNullOrEmpty($GitHubUser)) {
    Write-Host "错误：请提供 GitHub 用户名" -ForegroundColor Red
    Write-Host "用法：.\github-publish.ps1 -GitHubUser '你的用户名'" -ForegroundColor Yellow
    exit 1
}

# 检查本地路径
if (-not (Test-Path $LocalPath)) {
    Write-Host "错误：本地路径不存在" -ForegroundColor Red
    exit 1
}

# 检查Git
$gitVersion = git --version
if (-not $gitVersion) {
    Write-Host "错误：Git 未安装" -ForegroundColor Red
    Write-Host "请先安装 Git: https://git-scm.com/download/win" -ForegroundColor Yellow
    exit 1
}
Write-Host "[OK] Git 已安装" -ForegroundColor Green

# 进入工作目录
Set-Location $LocalPath

# 初始化Git仓库
if (-not (Test-Path ".git")) {
    Write-Host "[INFO] 初始化 Git 仓库..." 
    git init -b $Branch
    Write-Host "[OK] Git 仓库初始化完成" -ForegroundColor Green
} else {
    Write-Host "[OK] 已是 Git 仓库" -ForegroundColor Green
}

# 创建 .gitignore
$gitignore = @"
# PowerShell
*.ps1~
*.psd1
*.psm1
# 系统文件
.DS_Store
Thumbs.db
# 临时文件
*.tmp
*.temp
*.log
# 备份
backup/
已上传/
# IDE
.vscode/
.idea/
"@

if (-not (Test-Path ".gitignore")) {
    $gitignore | Out-File -FilePath ".gitignore" -Encoding UTF8
    Write-Host "[OK] 创建 .gitignore" -ForegroundColor Green
}

# 创建 README.md
if (-not (Test-Path "README.md")) {
    $readmeContent = @"
# 百度文库运营自动化工作流

> 百度文库店铺自动化运营工具，实现文档上传、清理、美化的全自动化工作流

## 功能特性

- 📤 **自动上传**：每日07:30自动上传待发布文档
- 🗑️ **智能清理**：持续删除未通过文档，腾出空间
- ✨ **PPT美化**：每日18:30根据审核规则美化PPT
- ⏰ **定时执行**：Windows计划任务自动调度

## 快速开始

### 1. 配置文件夹

\`\`\`
C:\百度文库\
├── 待上传\          # 放入待上传的文档
├── PPT仓库\         # 放入需要美化的PPT
├── 已美化\          # 美化后输出位置
└── 备份\            # 原始文件备份
\`\`\`

### 2. 设置定时任务

\`\`\`powershell
.\scripts\task-scheduler.ps1 -Setup
\`\`\`

## 工作流时间表

| 时间 | 任务 | 说明 |
|------|------|------|
| 07:30 | 📤 上传文档 | 从待上传文件夹上传到百度文库 |
| 全天 | 🗑️ 清理未通过 | 删除未通过文档 |
| 18:30 | ✨ PPT美化 | 根据审核规则美化PPT |

## License

MIT License
"@
    $readmeContent | Out-File -FilePath "README.md" -Encoding UTF8
    Write-Host "[OK] 创建 README.md" -ForegroundColor Green
}

# 添加文件
Write-Host "[INFO] 添加文件到 Git..." 
git add .

# 提交
$commitMessage = "feat: 百度文库运营自动化工作流 v1.0"
Write-Host "[INFO] 提交更改..." 
git commit -m $commitMessage
Write-Host "[OK] 提交完成" -ForegroundColor Green

# 配置远程仓库
Write-Host "[INFO] 配置远程仓库..." 

$existingRemote = git remote -v 2>$null
if ($existingRemote) {
    Write-Host "[INFO] 远程仓库已存在" -ForegroundColor Yellow
} else {
    git remote add origin $RemoteUrl
    Write-Host "[OK] 添加远程仓库: $RemoteUrl" -ForegroundColor Green
}

# 推送到GitHub
Write-Host "[INFO] 推送到 GitHub..." 
Write-Host ""

try {
    git push -u origin $Branch --force
    Write-Host ""
    Write-Host "========================================" -ForegroundColor Green
    Write-Host "  ✓ 发布成功！" -ForegroundColor Green
    Write-Host "========================================" -ForegroundColor Green
    Write-Host ""
    Write-Host "仓库地址: https://github.com/$GitHubUser/$RepoName" -ForegroundColor Cyan
    Write-Host ""
} catch {
    Write-Host ""
    Write-Host "[ERROR] 推送失败" -ForegroundColor Red
    Write-Host "请确保仓库已创建，可手动执行：" -ForegroundColor Yellow
    Write-Host "  git push -u origin $Branch" -ForegroundColor White
}

Pop-Location
Write-Host ""
