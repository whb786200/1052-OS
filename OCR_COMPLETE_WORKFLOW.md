# Tesseract OCR + Obsidian 批处理完整方案

## 📦 已准备好的文件

```
D:\1052-OS\
├── TESSERACT_INSTALL.md          ← Tesseract 安装指南
├── OBSIDIAN_OCR_GUIDE.md         ← 完整使用说明
├── scripts\
│   ├── verify_tesseract.py       ← 验证安装脚本
│   └── batch_ocr_obsidian.py     ← 批量 OCR 批处理脚本
└── backend\data\settings.json     ← 1052 OS 配置（待更新）
```

---

## 🎯 完整实施流程

### **阶段 1：安装 Tesseract（你手动完成）**

**下载安装**：
1. 打开 https://github.com/UB-Mannheim/tesseract/wiki
2. 下载 `tesseract-ocr-w64-setup-5.4.0.20240606.exe`
3. **安装路径**：`C:\Program Files\Tesseract-OCR`
4. **关键**：安装时勾选 ✅ **中文语言包（chi_sim, chi_tra）**
5. 将 `C:\Program Files\Tesseract-OCR` 添加到系统 PATH

**验证安装**：
```bash
# 打开新的终端窗口
tesseract --version
tesseract --list-langs  # 应该看到 chi_sim
```

---

### **阶段 2：验证 Tesseract（安装完成后执行）**

```bash
cd D:\1052-OS
python scripts/verify_tesseract.py
```

看到 ✅ 通过所有检查后，继续阶段 3。

---

### **阶段 3：配置 1052 OS OCR（我来帮你完成）**

**我会帮你**：
1. ✅ 更新 `backend/data/settings.json`
2. ✅ 启动后端服务
3. ✅ 测试 OCR API

**配置预览**（`backend/data/settings.json`）：
```json
{
  "happyhorse": {
    "apiKey": "sk-6895ed2fc5a843baaed809b58d3d93ea"
  },
  "ocr": {
    "provider": "tesseract",
    "customBaseUrl": "",
    "customModelId": "",
    "customApiKey": "",
    "tesseractPath": "tesseract",
    "tesseractLang": "chi_sim"
  }
}
```

---

### **阶段 4：批量 OCR 转化（我来帮你执行）**

**两种执行方式**：

#### **方式 A：独立脚本（快速开始）**
```bash
# 测试 1 个文件
python scripts/batch_ocr_obsidian.py --source "F:\Civil Engineering Knowledge-base" --limit 1

# 批量处理（跳过已处理）
python scripts/batch_ocr_obsidian.py --source "F:\Civil Engineering Knowledge-base" --skip-existing

# 只扫描不执行
python scripts/batch_ocr_obsidian.py --source "F:\Civil Engineering Knowledge-base" --dry-run
```

#### **方式 B：通过 1052 OS Agent 工具**
```bash
# 启动后端
cd backend && npm run dev

# 在 Agent 对话中使用 ocr_recognize 工具
# 或调用 API：POST /api/agent/tools/ocr_recognize
```

---

### **阶段 5：Obsidian 知识库整合**

**输出结构**：
```
F:\Civil Engineering Knowledge-base_OCR\
├── 📂 IMA原始资料\
│   ├── 安全管理\
│   │   ├── 0724【安全隐患】安全生产隐患识别口袋书.md
│   │   │   ├── title: "0724【安全隐患】安全生产隐患识别口袋书"
│   │   │   ├── source: "F:\Civil Engineering Knowledge-base\📂 IMA原始资料\安全管理\..."
│   │   │   ├── ocr_engine: "tesseract"
│   │   │   └── ocr_lang: "chi_sim"
│   │   └── ...
│   ├── 质量管理\
│   └── ...
├── 知识库转化状态.md  ← 自动生成转化日志
└── OCR_BATCH_REPORT.json  ← 批处理报告
```

---

## 📝 知识库特性

每个 OCR 文件包含：
- ✅ **Obsidian Frontmatter**（元数据）
- ✅ **YAML 格式标签**
- ✅ **原始文件名作为标题**
- ✅ **完整 OCR 识别内容**
- ✅ **分页分隔符**（PDF）
- ✅ **OCR 引擎信息**

---

## ⚠️ 注意事项

### **PDF 转换额外依赖**

如果需要 OCR PDF，还需要 **Poppler**：
1. 下载：https://github.com/oschwartz10612/poppler-windows/releases/
2. 解压到 `C:\poppler`
3. 将 `C:\poppler\bin` 添加到 PATH

### **性能预估**

| 文件类型 | 平均耗时 | 100个 PDF（各10页） |
|---------|---------|---------------------|
| 图片 | 2-5 秒 | ~1-2 小时 |
| PDF | 30-60 秒 | ~3-5 小时 |

### **中文 OCR 优化**

如果识别准确率低，可以：
1. 提高 DPI（在脚本中改为 400-600）
2. 预处理图片（灰度化、去噪、二值化）
3. 调整 Tesseract 参数（`--psm` 模式）

---

## 🆘 常见问题

**Q: tesseract 命令找不到**
A: 重启终端或检查 PATH 环境变量

**Q: chi_sim 语言包缺失**
A: 重新运行 Tesseract 安装程序，勾选中文语言包

**Q: PDF 转换失败**
A: 安装 Poppler（见上方说明）

**Q: OCR 准确率低**
A: 提高 DPI，或尝试 PaddleOCR（百度开源，中文效果更好）

---

## 📞 需要帮助？

安装完成后告诉我，我会帮你：
1. ✅ 验证 Tesseract
2. ✅ 配置 1052 OS
3. ✅ 执行批量 OCR
4. ✅ 整合到 Obsidian 知识库
