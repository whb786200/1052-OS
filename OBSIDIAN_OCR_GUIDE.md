# Obsidian 知识库批量 OCR 转化指南

## 🎯 目标

将 `F:\Civil Engineering Knowledge-base` 目录中的所有 PDF、图片等文档进行 OCR，生成符合 Obsidian 格式的 Markdown 知识库。

## 📋 准备工作

### 1. Tesseract OCR 安装

**请按照 `TESSERACT_INSTALL.md` 的步骤安装 Tesseract**

安装完成后验证：
```bash
tesseract --version
tesseract --list-langs  # 确认输出包含 chi_sim
```

### 2. 安装 Python 依赖

```bash
pip install pdf2image Pillow
```

如果需要处理 PDF，还需要安装 Poppler：
- 下载：https://github.com/oschwartz10612/poppler-windows/releases/
- 解压到 `C:\poppler`
- 将 `C:\poppler\bin` 添加到 PATH

---

## 🚀 使用方式

### 方式一：使用 1052 OS 内置 OCR（推荐）

**优势**：
- ✅ 统一管理 OCR 配置
- ✅ 可通过 API 调用
- ✅ 支持 Agent 工具集成

**步骤**：
1. 完成 Tesseract 安装
2. 告诉我，我会帮你：
   - 配置 `settings.json`
   - 启动后端服务
   - 创建批处理脚本调用 `/api/ocr` 或 Agent 工具

### 方式二：独立 Python 脚本（快速测试）

直接运行我为你准备的脚本：
```bash
python scripts/batch_ocr_obsidian.py --source "F:\Civil Engineering Knowledge-base" --output "F:\Civil Engineering Knowledge-base_OCR"
```

---

## 📊 知识库结构

源目录结构：
```
F:\Civil Engineering Knowledge-base\
├── 📂 IMA原始资料\     ← 需要 OCR 的主要资料
├── 安全管理\           ← 已有 Markdown
├── 质量管理\           ← 已有 Markdown
├── BIM技术\            ← 已有 Markdown
└── ...
```

OCR 后输出结构：
```
F:\Civil Engineering Knowledge-base_OCR\
├── 📂 IMA原始资料\
│   ├── 安全管理\
│   │   ├── 0724【安全隐患】安全生产隐患识别口袋书.md
│   │   └── ...
│   ├── 质量管理\
│   └── ...
├── 0.Inbox\            ← OCR 识别的新增文件
└── ...
```

---

## ⚙️ 配置说明

### Obsidian Frontmatter 格式

每个 OCR 生成的 Markdown 文件将包含：

```markdown
---
title: "原始文件名"
source: "F:\Civil Engineering Knowledge-base\📂 IMA原始资料\..."
ocr_engine: "tesseract"
ocr_lang: "chi_sim"
ocr_date: "2026-06-26"
tags: [ocr, civil-engineering, 安全管理]
---

# 原始文件名

[OCR 识别的正文内容...]
```

---

## 🔧 下一步

1. **完成 Tesseract 安装**
2. **回到这里**，我会帮你：
   - 更新 `backend/data/settings.json` 配置 OCR
   - 创建批处理脚本
   - 启动 1052 OS 服务
   - 执行批量 OCR 任务

---

## 📝 注意事项

- PDF 转换需要 Poppler（见上方说明）
- 中文 OCR 准确率取决于原文档质量
- 建议先测试 1-2 个文件验证效果
- 大批量处理（数百个 PDF）可能需要数小时
