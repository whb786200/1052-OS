import json, sys
from pathlib import Path
from collections import Counter

sys.stdout.reconfigure(encoding='utf-8')

data = json.loads(Path(r'D:\1052-OS\graphify-out\extract_raw_2021_merged.json').read_text(encoding='utf-8'))

print('=' * 60)
print('GRAPHIFY EXTRACTION REPORT: raw/2021/')
print('=' * 60)

print(f'\nSource: F:\\政治+经济+股市知识思维框架知识库\\raw\\2021\\')
print(f'Total files processed: {data.get("total_files", "Unknown")}')
print(f'Chunks processed: {data.get("chunks_processed", "Unknown")}')

print(f'\n--- Graph Structure ---')
print(f'Unique nodes: {len(data["nodes"])}')
print(f'Total edges: {len(data["edges"])}')
print(f'Total hyperedges: {len(data.get("hyperedges", []))}')

# Node types
types = Counter()
for n in data['nodes']:
    prefix = n['id'].split('_')[0] if '_' in n['id'] else 'other'
    types[prefix] += 1

print(f'\n--- Node Types ---')
for t, c in types.most_common():
    suffix = ''
    if t == 'entity':
        # show top entities
        entities = Counter(n['label'] for n in data['nodes'] if n['id'].startswith('entity_'))
        top = [f'{l}({c}c)' for l, c in entities.most_common(5)]
        suffix = f' [top: {", ".join(top)}]'
    if t == 'doc':
        suffix = f' [= files in corpus]'
    if t == 'tag':
        tags = [n['label'] for n in data['nodes'] if n['id'].startswith('tag_')]
        suffix = f': {tags}'
    if t == 'date':
        dates = sorted([n['label'] for n in data['nodes'] if n['id'].startswith('date_')])
        suffix = f' [range: {dates[0] if dates else "?"} to {dates[-1] if dates else "?"}]'
    if t == 'year':
        years = sorted([n['label'] for n in data['nodes'] if n['id'].startswith('year_')])
        suffix = f' [earliest: {years[0] if years else "?"}]'
    print(f'  {t}: {c}{suffix}')

# Edge types
edge_types = Counter(e['relation'] for e in data['edges'])
print(f'\n--- Edge Relations ---')
for r, c in edge_types.most_common():
    print(f'  {r}: {c}')

# Cross-document connections
entity_nodes = [n for n in data['nodes'] if n['id'].startswith('entity_')]
entity_degrees = {}
for en in entity_nodes:
    refs = [e for e in data['edges'] if e['target'] == en['id'] and e['relation'] == 'mentions']
    if len(refs) > 1:
        entity_degrees[en['label']] = len(refs)

print(f'\n--- Cross-Document Entities ---')
print(f'Entities referenced by >1 document: {len(entity_degrees)}/{len(entity_nodes)}')
for label, degree in sorted(entity_degrees.items(), key=lambda x: -x[1])[:20]:
    print(f'  {label}: {degree} documents')

# Date/month distribution
months = Counter()
for n in data['nodes']:
    if n['id'].startswith('period_'):
        months[n['label']] += 1

print(f'\n--- Monthly Distribution ---')
for month in sorted(months.keys())[:12]:
    print(f'  {month}: {months[month]} docs')

# Check if there are year/month nodes too
year_nodes = [n for n in data['nodes'] if n['id'].startswith('year_')]
print(f'\n--- Historical References ---')
print(f'Years referenced in text: {len(year_nodes)}')
print(f'Earliest: {min(n["label"] for n in year_nodes)}')
print(f'Latest: {max(n["label"] for n in year_nodes)}')

print(f'\n--- Output Files ---')
out_dir = Path(r'D:\1052-OS\graphify-out')
for f in sorted(out_dir.glob('extract_raw_2021_chunk*.json')):
    size = f.stat().st_size / 1024
    if size > 1024:
        size_str = f'{size/1024:.1f} MB'
    else:
        size_str = f'{size:.1f} KB'
print(f'  60 chunk files (extract_raw_2021_chunk0000.json - extract_raw_2021_chunk0059.json)')
print(f'  Merged: extract_raw_2021_merged.json ({Path(out_dir/"extract_raw_2021_merged.json").stat().st_size/1024/1024:.1f} MB)')
