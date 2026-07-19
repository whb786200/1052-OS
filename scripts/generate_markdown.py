"""
Generate structured Markdown document from the extracted PDF pages.
Embeds all 248 page images and OCR text (if available).
"""
import json
from pathlib import Path

DOC_DIR = Path(__file__).resolve().parent.parent / "data" / "documents" / "重大事故隐患清零承诺公示"
MD_FILE = DOC_DIR / "ocr_combined.md"
TEXT_FILE = DOC_DIR / "ocr_text.json"

page_dirs = sorted(
    [d for d in DOC_DIR.iterdir() if d.is_dir() and d.name.startswith("page_")],
    key=lambda d: int(d.name.split("_")[1]),
)
print(f"Pages: {len(page_dirs)}")

text_dict = {}
if TEXT_FILE.exists():
    with open(TEXT_FILE, encoding="utf-8") as f:
        text_dict = json.load(f)
print(f"OCR text ready: {len(text_dict)} pages")

lines = [
    "# 重大事故隐患清零承诺公示",
    "",
    "> 来源: 夸克扫描王 248页扫描件",
    f"> 共 {len(page_dirs)} 页 | OCR: {len(text_dict)} 页已完成",
    "> 原始 PDF: `夸克扫描王_重大事故隐患清零承诺公示.pdf` (188MB)",
    "",
    "---",
    "",
]

for i, page_dir in enumerate(page_dirs):
    img_path = page_dir / f"{page_dir.name}.png"
    rel = f"api/documents/重大事故隐患清零承诺公示/{page_dir.name}/{page_dir.name}.png"

    lines.append(f"## 第 {i+1} 页")
    lines.append("")
    lines.append(f"![第{i+1}页](/{rel})")
    lines.append("")

    ocr_text = text_dict.get(page_dir.name, "")
    if ocr_text:
        lines.append("```text")
        lines.append(ocr_text)
        lines.append("```")
    else:
        lines.append("*(等待 OCR 处理)*")
    lines.append("")
    lines.append("---")
    lines.append("")

MD_FILE.parent.mkdir(parents=True, exist_ok=True)
with open(MD_FILE, "w", encoding="utf-8") as f:
    f.write("\n".join(lines))

print(f"Markdown: {MD_FILE} ({MD_FILE.stat().st_size / 1024:.0f} KB)")
