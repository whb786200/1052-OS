# Tesseract OCR 安装指南

## 📥 下载地址

**官方下载（推荐）**：
- https://github.com/UB-Mannheim/tesseract/wiki
- 选择：**tesseract-ocr-w64-setup-5.4.0.20240606.exe**

**备用下载**：
- https://digi.bib.uni-mannheim.de/tesseract/tesseract-ocr-w64-setup-5.4.0.20240606.exe

## 📝 安装步骤

### 1. 下载安装程序
点击上方链接下载 `tesseract-ocr-w64-setup-5.4.0.20240606.exe`（约 100 MB）

### 2. 运行安装
- **安装路径**：建议 `C:\Program Files\Tesseract-OCR`
- **勾选组件**：
  - ✅ Tesseract OCR 核心
  - ✅ 附加语言数据（中文）
  - ✅ 勾选 `chi_sim`（简体中文）和 `chi_tra`（繁体中文）
- **记住安装路径**：后续配置需要

### 3. 添加到系统 PATH
安装完成后，将以下路径添加到系统环境变量 PATH：
```
C:\Program Files\Tesseract-OCR
```

### 4. 验证安装
打开新的终端窗口，运行：
```bash
tesseract --version
tesseract --list-langs  # 查看已安装语言，确认 chi_sim 出现
```

---

## ⏭️ 安装完成后

回到这里，我会帮你：
1. ✅ 配置 1052 OS 的 `settings.json`
2. ✅ 创建批处理脚本对 `F:\Civil Engineering Knowledge-base` 进行 OCR
3. ✅ 生成符合 Obsidian 格式的 Markdown 文件
