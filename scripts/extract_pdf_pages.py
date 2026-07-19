"""
Extract all pages from the scanned PDF as high-resolution images.
Preserves original quality — no data loss.
"""
import pymupdf
from pathlib import Path

PDF_PATH = "D:/Users/19586/Desktop/总包资料/夸克扫描王_重大事故隐患清零承诺公示.pdf"
OUTPUT_DIR = Path(__file__).resolve().parent.parent / "data" / "documents" / "重大事故隐患清零承诺公示"

DPI = 300  # High resolution for OCR quality

doc = pymupdf.open(PDF_PATH)
total = doc.page_count
print(f"Total pages: {total}")

for i in range(total):
    page = doc[i]
    # Render page at high DPI
    pix = page.get_pixmap(dpi=DPI)
    page_dir = OUTPUT_DIR / f"page_{i+1:03d}"
    page_dir.mkdir(parents=True, exist_ok=True)

    # Save full page image
    img_path = page_dir / f"page_{i+1:03d}.png"
    pix.save(str(img_path))

    # Also extract embedded images if any
    for idx, img in enumerate(page.get_images(full=True)):
        xref = img[0]
        base_img = doc.extract_image(xref)
        img_bytes = base_img["image"]
        ext = base_img["ext"]
        img_file = page_dir / f"embedded_{idx+1}.{ext}"
        with open(img_file, "wb") as f:
            f.write(img_bytes)

    if (i + 1) % 10 == 0:
        print(f"  Extracted {i+1}/{total} pages...")

doc.close()
print(f"\nDone! All {total} pages saved to: {OUTPUT_DIR}")
