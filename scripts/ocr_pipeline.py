"""
OCR Pipeline for "重大事故隐患清零承诺公示" (248-page scanned document).

Usage:
  python scripts/ocr_pipeline.py                    # OCR using existing backend (UAPIs or configured provider)
  python scripts/ocr_pipeline.py --local            # OCR using local Tesseract (needs chi_sim.traineddata)
  python scripts/ocr_pipeline.py --check            # Check progress / which pages are done

Output:
  - data/documents/重大事故隐患清零承诺公示/ocr_text.json  # Full OCR text per page (append-only)
  - data/documents/重大事故隐患清零承诺公示/ocr_combined.md # Complete Markdown document
"""
import json
import os
import subprocess
import sys
import time
from pathlib import Path

PROJECT_ROOT = Path(__file__).resolve().parent.parent
DOC_DIR = PROJECT_ROOT / "data" / "documents" / "重大事故隐患清零承诺公示"
TEXT_FILE = DOC_DIR / "ocr_text.json"
MD_FILE = DOC_DIR / "ocr_combined.md"
BACKEND_URL = "http://127.0.0.1:10053"


def get_page_dirs():
    """Get all page directories sorted by page number."""
    dirs = sorted(
        [d for d in DOC_DIR.iterdir() if d.is_dir() and d.name.startswith("page_")],
        key=lambda d: int(d.name.split("_")[1]),
    )
    return dirs


def load_existing_text() -> dict:
    """Load already-OCR'd text (append-only, resume-safe)."""
    if TEXT_FILE.exists():
        with open(TEXT_FILE, "r", encoding="utf-8") as f:
            return json.load(f)
    return {}


def save_text(text_dict: dict):
    """Save OCR text dict atomically."""
    tmp = TEXT_FILE.with_suffix(".tmp")
    with open(tmp, "w", encoding="utf-8") as f:
        json.dump(text_dict, f, ensure_ascii=False, indent=2)
    tmp.replace(TEXT_FILE)


def ocr_via_backend(page_dir: Path) -> str | None:
    """OCR a single page image using the 1052 backend's agent OCR tool."""
    img_path = page_dir / f"{page_dir.name}.png"
    if not img_path.exists():
        # fallback: first .png in the dir
        pngs = list(page_dir.glob("*.png"))
        if not pngs:
            return None
        img_path = pngs[0]

    import urllib.request
    import urllib.error

    # Call the agent tool API endpoint directly
    # The backend exposes the OCR tool internally
    data = json.dumps({
        "imagePath": str(img_path.resolve()),
    }).encode("utf-8")

    req = urllib.request.Request(
        f"{BACKEND_URL}/api/agent/tools/ocr_recognize",
        data=data,
        headers={"Content-Type": "application/json"},
        method="POST",
    )
    try:
        with urllib.request.urlopen(req, timeout=300) as resp:
            result = json.loads(resp.read().decode("utf-8"))
            if isinstance(result, dict) and "result" in result:
                return result["result"]
            if isinstance(result, dict) and "text" in result:
                return result["text"]
            return str(result)
    except Exception as e:
        print(f"    Backend error: {e}")
        return None


def ocr_via_tesseract(page_dir: Path) -> str | None:
    """OCR a single page image using local Tesseract."""
    img_path = page_dir / f"{page_dir.name}.png"
    if not img_path.exists():
        pngs = list(page_dir.glob("*.png"))
        if not pngs:
            return None
        img_path = pngs[0]

    result = subprocess.run(
        ["tesseract", str(img_path), "stdout", "-l", "chi_sim+eng", "--psm", "3", "--oem", "3"],
        capture_output=True, text=True, timeout=120,
    )
    text = result.stdout.strip()
    if result.returncode != 0:
        print(f"    Tesseract error: {result.stderr.strip()}")
        return None
    return text if text else None


def generate_markdown(text_dict: dict, page_dirs: list):
    """Generate the combined Markdown document with images + OCR text."""
    print("Generating Markdown document...")
    lines = [
        "# 重大事故隐患清零承诺公示",
        "",
        f"> OCR 结果 — 共 {len(page_dirs)} 页",
        "> 状态: " + ("✅ 已完成" if all(f"page_{i+1:03d}" in text_dict for i in range(len(page_dirs))) else "⏳ 部分完成"),
        "",
        "---",
        "",
    ]

    for i, page_dir in enumerate(page_dirs):
        page_key = page_dir.name
        img_path = page_dir / f"{page_dir.name}.png"
        relative_path = img_path.relative_to(PROJECT_ROOT).as_posix()

        lines.append(f"## 第 {i+1} 页")
        lines.append("")
        lines.append(f"![第{i+1}页](/{relative_path})")
        lines.append("")

        ocr_text = text_dict.get(page_key, "")
        if ocr_text:
            lines.append("```text")
            lines.append(ocr_text)
            lines.append("```")
        else:
            lines.append("*(等待 OCR 处理)*")
        lines.append("")
        lines.append("---")
        lines.append("")

    with open(MD_FILE, "w", encoding="utf-8") as f:
        f.write("\n".join(lines))
    print(f"Markdown saved to: {MD_FILE}")


def main():
    mode = "backend"
    args = set(sys.argv[1:])
    if "--local" in args:
        mode = "tesseract"
    if "--check" in args:
        mode = "check"

    page_dirs = get_page_dirs()
    print(f"Total pages: {len(page_dirs)}")

    text_dict = load_existing_text()
    print(f"Already OCR'd: {len(text_dict)}/{len(page_dirs)} pages")

    if mode == "check":
        done = sum(1 for d in page_dirs if d.name in text_dict)
        print(f"\nProgress: {done}/{len(page_dirs)} pages done ({done * 100 // max(len(page_dirs), 1)}%)")
        if MD_FILE.exists():
            print(f"Markdown file: {MD_FILE} ({MD_FILE.stat().st_size / 1024:.0f} KB)")
        return

    # OCR remaining pages
    ocr_fn = ocr_via_tesseract if mode == "tesseract" else ocr_via_backend
    provider = "Tesseract" if mode == "tesseract" else "Backend"

    for i, page_dir in enumerate(page_dirs):
        page_key = page_dir.name
        if page_key in text_dict:
            continue  # skip already done

        print(f"  [{i+1}/{len(page_dirs)}] {page_key}... ", end="", flush=True)
        text = ocr_fn(page_dir)
        if text:
            text_dict[page_key] = text
            save_text(text_dict)
            print(f"✓ ({len(text)} chars)")
        else:
            text_dict[page_key] = ""
            save_text(text_dict)
            print("✗ (no text)")

        if (i + 1) % 10 == 0:
            generate_markdown(text_dict, page_dirs)

    # Final markdown
    generate_markdown(text_dict, page_dirs)
    print(f"\nDone! Processed {len(text_dict)}/{len(page_dirs)} pages")
    print(f"Text data: {TEXT_FILE}")
    print(f"Document:  {MD_FILE}")


if __name__ == "__main__":
    main()
