---
name: ima-to-obsidian
description: >
  将 IMA 知识库上传目录 (F:\IMA知识库上传) 批量转换为 Markdown 并导入 Obsidian 知识库 (F:\Civil Engineering Knowledge-base)。
  支持 PDF/DOCX/PPTX/XLSX/TXT/RTF/HTML → MD (MarkItDown) 以及视频/音频 → 转录文本 → MD (ffmpeg + faster-whisper)。
  带有 tqdm 进度条、JSON 断点续传、多线程并行处理。
  触发关键词："IMA转MD"、"知识库转换"、"批量转换"、"转换文档到知识库"、"导入IMA"。
author: claude
version: "1.0.1"
tags: ['ima', 'obsidian', 'conversion', 'markdown', 'markitdown', 'whisper', 'batch']
metadata:
  requires:
    python: [markitdown, faster-whisper, tqdm]
    bins: [ffmpeg]
---

# IMA → Obsidian 知识库转换器

将 F:\IMA知识库上传 中的全部文件批量转换为 Markdown，导入 F:\Civil Engineering Knowledge-base (Obsidian 知识库)。

## 工具链

| 文件类型 | 工具 | 脚本 |
|---------|------|------|
| PDF/DOCX/PPTX/XLSX/TXT/HTML/图片 | MarkItDown | `scripts/convert_docs_to_md.py` |
| MP4/MOV/AVI/MP3/音频/视频 | ffmpeg + faster-whisper | `scripts/convert_media_to_md.py` |

## 使用方式

### 文档转换 (脚本内部并行)

```bash
cd D:\1052-OS

# 4线程并行 (默认)
python scripts/convert_docs_to_md.py --workers 4

# 8线程 + 转换后删除源文件
python scripts/convert_docs_to_md.py --workers 8 --delete-source
```

### 视频/音频转录

```bash
# CPU 模式 (base模型，单线程)
python scripts/convert_media_to_md.py --model base --device cpu --workers 1

# GPU 模式 (有 NVIDIA 显卡时)
python scripts/convert_media_to_md.py --model small --device cuda --workers 1
```

### 完整流程

由 Claude 分别启动两个脚本（内部自行并行处理），先转文档再转媒体：

```bash
cd D:\1052-OS

# Step 1: 文档转换 (4线程)
Start-Process powershell -ArgumentList '-NoExit -Command "cd D:\1052-OS; python scripts/convert_docs_to_md.py --workers 4"'

# Step 2: 媒体转录 (完成后手动启动)
Start-Process powershell -ArgumentList '-NoExit -Command "cd D:\1052-OS; python scripts/convert_media_to_md.py --model base --device cpu --workers 1"'
```

`Start-Process` 会在新窗口中打开，能看到 tqdm 实时进度条。后台任务可通过 `Get-Process python*` 检查。

## 断点续传

两个脚本都会在输出目录生成 `.conversion_checkpoint.json` / `.media_checkpoint.json`。
中断后重新运行相同的命令会自动跳过已完成的文件，从断点继续。

## 日志

- `F:\Civil Engineering Knowledge-base\IMA_Upload\.conversion_log.txt`
- `F:\Civil Engineering Knowledge-base\IMA_Upload\.media_conversion_log.txt`

## 进度条

两个脚本都使用 tqdm 显示实时进度条，包括成功/失败/跳过统计。
