import os
from pathlib import Path

base = Path("F:/政治+经济+股市知识思维框架知识库")
exclude = {'.obsidian', '.claude', '.graphify_input', 'graphify-out', 'scripts/__pycache__', 'YOLO/.yolo_json_db', '核心理念/.obsidian'}

counts = {}
for item in sorted(base.iterdir()):
    if item.is_dir() and not any(ex in str(item) for ex in exclude):
        count = sum(1 for _ in item.rglob('*.md'))
        if count > 0:
            counts[str(item.relative_to(base))] = count

# Sort by count descending
sorted_counts = sorted(counts.items(), key=lambda x: x[1], reverse=True)
for name, count in sorted_counts[:15]:
    print(f"{name:50s} {count:6d} files")
