import json, os, sys
sys.path.insert(0, 'D:/1052-OS')
from graphify.cache import check_semantic_cache
from pathlib import Path

dir_path = r'F:\政治+经济+股市知识思维框架知识库\raw\2022'
all_files = [os.path.join(dir_path, f).replace('\\', '/') for f in os.listdir(dir_path) if f.endswith('.md')]
cached_nodes, cached_edges, cached_hyperedges, uncached = check_semantic_cache(all_files)
Path(r'D:\1052-OS\.graphify_uncached_2022.txt').write_text('\n'.join(uncached), encoding='utf-8')
print(f'Total: {len(all_files)}, Cached: {len(all_files)-len(uncached)}, Need extraction: {len(uncached)}')
