---
name: baidu-wenku-workflow
disable: true
allowed-tools: 
---

# 百度文库运营自动化工作流 Skill

## 概述

百度文库店铺自动化运营工具，实现文档上传、清理、美化的全自动化工作流。

---

## 工作流时间表

| 时间 | 任务 | 说明 |
|------|------|------|
| **07:30** | 📤 上传文档 | 从待上传文件夹自动上传到百度文库 |
| **全天** | 🗑️ 清理未通过 | 持续删除未通过文档，腾出空间 |
| **18:30** | ✨ PPT清洗美化 | 根据审核规则美化PPT，确保明天有内容上传 |

---

## 目录结构

```
baidu-wenku-workflow/
├── SKILL.md                      # 本文件
├── scripts/
│   ├── workflow.ps1              # 主工作流脚本
│   └── task-scheduler.ps1         # 定时任务配置脚本
└── docs/
    ├── workflow-guide.md          # 使用指南
    └── audit-rules.md             # 审核规则（引用自baidu-wenku-cleaner）
```

---

## 快速开始

### 1. 配置文件夹

首次使用前，请创建以下文件夹：

```
C:\百度文库\
├── 待上传\          # 放入待上传的文档（PDF/PPT/DOC）
├── PPT仓库\         # 放入需要美化的PPT源文件
├── 已美化\          # 美化后的PPT输出位置
└── 备份\            # 原始PPT备份
```

### 2. 设置定时任务

运行定时任务配置脚本（需要管理员权限）：

```powershell
& "D:\1052-os\skills\baidu-wenku-workflow\scripts\task-scheduler.ps1" -Setup
```

这将创建三个Windows计划任务：
- `BaiduWenku_Upload_0730` - 每日07:30执行上传
- `BaiduWenku_Clean_AllDay` - 持续执行清理
- `BaiduWenku_Beautify_1830` - 每日18:30执行美化

### 3. 手动运行

```powershell
# 进入工作目录
cd "D:\1052-os\skills\baidu-wenku-workflow\scripts"

# 仅上传
.\workflow.ps1 -UploadOnly

# 仅清理
.\workflow.ps1 -CleanOnly

# 仅美化
.\workflow.ps1 -BeautifyOnly

# 完整工作流
.\workflow.ps1 -FullWorkflow
```

---

## 功能模块

### 模块1：文档上传（07:30）

**功能：**
- 自动扫描待上传文件夹
- 执行审核预检（标题、格式、大小）
- 用户确认后开始上传
- 上传成功自动移动到已上传文件夹

**上传前检查：**
- [ ] 文件格式：PDF/PPTX/DOCX
- [ ] 文件大小：100KB-50MB
- [ ] 文件名包含关键词：方案/标准/规范/指南/流程/技术/施工
- [ ] 文件名长度：10-50字

**使用方式：**
```powershell
.\workflow.ps1 -UploadOnly
```

### 模块2：未通过文档清理（全天候）

**功能：**
- 自动遍历1-54页删除未通过文档
- 自动重试网络连接
- 实时显示删除进度

**安全规则：**
- ❌ 禁止删除"审核中"状态的文档
- ❌ 禁止删除"已上架"状态的文档
- ✅ 仅删除"未通过"状态的文档

**使用方式：**
```powershell
.\workflow.ps1 -CleanOnly
```

### 模块3：PPT清洗美化（18:30）

**功能：**
- 扫描PPT仓库中的所有PPT
- 根据审核规则检测问题
- 生成美化建议报告
- 自动备份原始文件

**美化检查项：**
- [ ] 标题包含专业关键词
- [ ] 每页内容≥5行
- [ ] 图文比例适当
- [ ] 统一字体配色
- [ ] 页数10-200页

**使用方式：**
```powershell
.\workflow.ps1 -BeautifyOnly
```

---

## 定时任务配置

### 查看定时任务

```powershell
# 查看所有百度文库相关任务
Get-ScheduledTask | Where-Object { $_.TaskName -like "*BaiduWenku*" }
```

### 删除定时任务

```powershell
& "D:\1052-os\skills\baidu-wenku-workflow\scripts\task-scheduler.ps1" -Remove
```

### 修改执行时间

编辑 `task-scheduler.ps1` 中的时间配置：

```powershell
$Schedule = @{
    UploadTime = "07:30"    # 修改上传时间
    BeautifyTime = "18:30"  # 修改美化时间
    CleanInterval = 30      # 清理间隔（分钟）
}
```

---

## 审核规则

### 标题优化

#### ❌ 导致不通过
- 标题过于简单（如"PPT"、"培训"、"总结"）
- 缺少专业关键词

#### ✅ 优质标题模板
```
[企业名称]+[具体主题]+[页数]+[年份]
[行业]+[专业术语]+[标准/规范/指南]+[页数]
```

#### 📝 示例
- `中建五局住宅项目施工总承包技术标128页2025`
- `建设工程消防验收现场评定技术标准89页`

### 内容质量

| 指标 | 最低要求 | 建议标准 |
|------|----------|----------|
| 每页文字 | ≥5行 | 8-15行 |
| 页数 | ≥10页 | 20-100页 |
| 配图 | 1-3张/页 | 清晰相关 |

### 格式规范

| 项目 | 要求 |
|------|------|
| 文件格式 | PDF / PPTX / DOCX |
| 文件大小 | 100KB - 50MB |

### 通过率提升技巧

1. **PDF优先**：PDF格式通过率更高
2. **页数适中**：20-100页为宜
3. **图文并茂**：专业配图提升质量感
4. **关键词**：使用行业标准术语

---

## 常见问题

### Q1: 上传脚本无法打开文件对话框
A: 自动化文件上传需要特殊处理，建议使用浏览器扩展或API方式上传。

### Q2: 清理任务运行中断怎么办？
A: 工作流支持断点续传，重新运行会从中断位置继续。

### Q3: PPT美化需要人工介入吗？
A: 当前版本自动检测问题并备份，美化需要使用专业工具。

### Q4: 如何查看工作日志？
A: 日志会实时输出到控制台，可使用 `| Out-File` 导出到文件。

---

## 版本历史

- v1.0 (2026-04-29): 初始版本
  - 支持定时上传、清理、美化
  - 内置审核规则
  - Windows计划任务集成

---

## GitHub

如果此项目对你有帮助，欢迎Star！
https://github.com/你的用户名/baidu-wenku-workflow
