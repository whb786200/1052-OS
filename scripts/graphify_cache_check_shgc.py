import json, os, sys
from pathlib import Path

sys.path.insert(0, r'D:\1052-OS')
from graphify.cache import check_semantic_cache

dir_path = r'F:\政治+经济+股市知识思维框架知识库\raw\社会观察'
all_files = []
for f in os.listdir(dir_path):
    if f.endswith('.md'):
        full = os.path.join(dir_path, f).replace('\\', '/')
        all_files.append(full)

print(f"Total .md files found: {len(all_files)}")

cached_nodes, cached_edges, cached_hyperedges, uncached = check_semantic_cache(all_files)
uncached_path = Path(r'D:\1052-OS\.graphify_uncached_shgc.txt')
uncached_path.write_text('\n'.join(uncached), encoding='utf-8')
print(f'Cache: {len(all_files)-len(uncached)} hit, {len(uncached)} need extraction (total {len(all_files)})')
