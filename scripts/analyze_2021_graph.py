import json, sys
from pathlib import Path
from collections import Counter

# Use utf-8 stdout
sys.stdout.reconfigure(encoding='utf-8')

data = json.loads(Path(r'D:\1052-OS\graphify-out\extract_raw_2021_merged.json').read_text(encoding='utf-8'))

# Count entity mentions (most common entities)
entities = [n for n in data['nodes'] if n['id'].startswith('entity_')]
entity_counts = Counter(n['label'] for n in entities)
print(f'Unique entity labels: {len(entity_counts)}')
print(f'Top 50 entities:')
for label, count in entity_counts.most_common(50):
    print(f'  {label}: {count}')

# Check date coverage
dates = [n for n in data['nodes'] if n['id'].startswith('date_')]
print(f'\nDate range: {min(d["label"] for d in dates)} to {max(d["label"] for d in dates)}')

# Check years referenced
years = [n for n in data['nodes'] if n['id'].startswith('year_')]
print(f'Years referenced: {sorted([y["label"] for y in years])}')

# Edge statistics
print(f'\nMost connected nodes (by out-degree):')
out_degree = Counter(e['source'] for e in data['edges'])
for nid, deg in out_degree.most_common(10):
    node = next((n for n in data['nodes'] if n['id'] == nid), None)
    if node:
        print(f'  {node["label"]}: degree={deg}')

# Tag coverage
tag_nodes = [n for n in data['nodes'] if n['id'].startswith('tag_')]
print(f'\nTag nodes: {len(tag_nodes)}')
for tn in tag_nodes:
    print(f'  {tn["label"]}: {tn["id"]}')

print('\n=== GRAPH SUMMARY ===')
print(f'Total unique nodes: {len(data["nodes"])}')
print(f'Total edges: {len(data["edges"])}')
print(f'Total hyperedges: {len(data.get("hyperedges", []))}')
print(f'Total files: {data.get("total_files", "unknown")}')
print(f'Node types:')
types = Counter()
for n in data['nodes']:
    prefix = n['id'].split('_')[0] if '_' in n['id'] else 'other'
    types[prefix] += 1
for t, c in types.most_common():
    print(f'  {t}: {c}')
