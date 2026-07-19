"""
Step-by-step knowledge graph extractor for the 2018 raw knowledge base.
Runs locally, reads files directly, saves per-batch JSON chunks.
"""
import json
import os
import sys
from pathlib import Path

SRC_DIR = "F:/政治+经济+股市知识思维框架知识库/raw/2018"
OUT_DIR = Path("D:/1052-OS/graphify-out")
BATCH_SIZE = 22

def get_all_md_files():
    all_files = sorted([
        os.path.join(SRC_DIR, f) for f in os.listdir(SRC_DIR) if f.endswith('.md')
    ])
    return all_files

def make_batches(files, size=BATCH_SIZE):
    return [files[i:i+size] for i in range(0, len(files), size)]

def save_batch_json(batch_idx, file_list):
    """Save a batch descriptor with file paths and contents for an agent to process."""
    batch_data = {
        "batch": batch_idx,
        "files": []
    }
    for fpath in file_list:
        try:
            content = open(fpath, encoding='utf-8').read()
        except Exception as e:
            content = f"ERROR reading file: {e}"
        batch_data["files"].append({
            "path": fpath,
            "name": os.path.basename(fpath),
            "content": content
        })

    out_path = OUT_DIR / f"extract_raw_2018_batch_input_{batch_idx:02d}.json"
    out_path.write_text(json.dumps(batch_data, ensure_ascii=False), encoding='utf-8')
    total_chars = sum(len(f['content']) for f in batch_data['files'])
    print(f"  Batch {batch_idx:02d}: {len(file_list)} files, {total_chars:,} chars total → {out_path}")
    return out_path

def main():
    OUT_DIR.mkdir(parents=True, exist_ok=True)

    all_files = get_all_md_files()
    print(f"Total .md files in source dir: {len(all_files)}")

    batches = make_batches(all_files)
    print(f"Batches: {len(batches)}")

    for i, batch_files in enumerate(batches):
        save_batch_json(i + 1, batch_files)

    print(f"\nSaved {len(batches)} batch input files to {OUT_DIR}/")

    # Also save a summary
    summary = {
        "total_files": len(all_files),
        "batches": len(batches),
        "batch_size": BATCH_SIZE,
        "batch_files": [
            str(OUT_DIR / f"extract_raw_2018_batch_input_{i+1:02d}.json")
            for i in range(len(batches))
        ]
    }
    (OUT_DIR / "extract_raw_2018_summary.json").write_text(
        json.dumps(summary, ensure_ascii=False, indent=2), encoding='utf-8'
    )
    print("Summary saved.")

if __name__ == '__main__':
    main()
