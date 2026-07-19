import argparse
import json
import os
from pathlib import Path

import pandas as pd
from rapidocr_onnxruntime import RapidOCR


def normalize_result(result):
    rows = []
    if not result:
        return rows
    for item in result:
        # RapidOCR item: [box, text, score]
        try:
            box, text, score = item[0], item[1], float(item[2])
            xs = [p[0] for p in box]
            ys = [p[1] for p in box]
            rows.append({
                "text": str(text),
                "score": round(score, 4),
                "x1": round(min(xs), 2),
                "y1": round(min(ys), 2),
                "x2": round(max(xs), 2),
                "y2": round(max(ys), 2),
            })
        except Exception:
            continue
    rows.sort(key=lambda r: (r["y1"], r["x1"]))
    return rows


def make_lines(rows, y_threshold=12):
    lines = []
    for r in rows:
        cy = (r["y1"] + r["y2"]) / 2
        placed = False
        for line in lines:
            if abs(line["cy"] - cy) <= y_threshold:
                line["items"].append(r)
                line["cy"] = (line["cy"] + cy) / 2
                placed = True
                break
        if not placed:
            lines.append({"cy": cy, "items": [r]})
    lines.sort(key=lambda l: l["cy"])
    text_lines = []
    for line in lines:
        items = sorted(line["items"], key=lambda r: r["x1"])
        text_lines.append(" ".join(i["text"] for i in items))
    return text_lines


def main():
    ap = argparse.ArgumentParser(description="Local OCR for screenshots/images using RapidOCR")
    ap.add_argument("image", help="image path")
    ap.add_argument("--out", default=None, help="output directory")
    args = ap.parse_args()

    image_path = Path(args.image)
    if not image_path.exists():
        raise FileNotFoundError(str(image_path))

    out_dir = Path(args.out) if args.out else image_path.parent / (image_path.stem + "_ocr")
    out_dir.mkdir(parents=True, exist_ok=True)

    engine = RapidOCR()
    result, elapse = engine(str(image_path))
    rows = normalize_result(result)
    lines = make_lines(rows)

    txt_path = out_dir / "ocr_text.txt"
    csv_path = out_dir / "ocr_items.csv"
    xlsx_path = out_dir / "ocr_items.xlsx"
    json_path = out_dir / "ocr_items.json"

    txt_path.write_text("\n".join(lines), encoding="utf-8")
    pd.DataFrame(rows).to_csv(csv_path, index=False, encoding="utf-8-sig")
    pd.DataFrame(rows).to_excel(xlsx_path, index=False)
    json_path.write_text(json.dumps({"image": str(image_path), "elapse": elapse, "lines": lines, "items": rows}, ensure_ascii=False, indent=2), encoding="utf-8")

    print("OCR完成")
    print(f"image: {image_path}")
    print(f"out: {out_dir}")
    print(f"txt: {txt_path}")
    print(f"csv: {csv_path}")
    print(f"xlsx: {xlsx_path}")
    print("--- 识别文本预览 ---")
    print("\n".join(lines[:80]))


if __name__ == "__main__":
    main()
