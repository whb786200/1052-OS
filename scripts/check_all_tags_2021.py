import json
from pathlib import Path

# Sample more files and check their tags
import glob
files = sorted(Path(r'F:\政治+经济+股市知识思维框架知识库\raw\2021').glob('*.md'))

tag_counts = {}
for f in files:
    content = f.read_text(encoding='utf-8')
    if not content.startswith('---'):
        continue
    fm_end = content.find('---', 3)
    if fm_end == -1:
        continue
    fm = content[3:fm_end]
    for line in fm.strip().split('\n'):
        line = line.strip()
        if line.startswith('tags:'):
            tag_part = line.replace('tags:', '').strip()
            tag_part = tag_part.strip('[]')
            tags = [t.strip().strip('"').strip("'") for t in tag_part.split(',')]
            for t in tags:
                if t:
                    tag_counts[t] = tag_counts.get(t, 0) + 1
            break

print(f'Total unique tags: {len(tag_counts)}')
for tag, count in sorted(tag_counts.items(), key=lambda x: -x[1])[:30]:
    print(f'  {tag!r}: {count}')

# Also check if any files have no tags
no_tags = sum(1 for v in tag_counts.values())
print(f'\nTotal tag occurrences: {no_tags}')
print(f'Files checked: {len(files)}')
