import json, os, sys
sys.path.insert(0, 'D:/1052-OS')
from graphify.cache import check_semantic_cache
from pathlib import Path

dir_path = r'F:\政治+经济+股市知识思维框架知识库\raw\大国博弈'
all_files = [os.path.join(dir_path, f).replace('\\', '/') for f in os.listdir(dir_path) if f.endswith('.md')]
print(f'Total files found: {len(all_files)}')
cached_nodes, cached_edges, cached_hyperedges, uncached = check_semantic_cache(all_files)

output = '\n'.join(uncached)
Path(r'D:\1052-OS\.graphify_uncached_dgby.txt').write_text(output, encoding='utf-8')
print(f'Cache: {len(all_files)-len(uncached)} hit, {len(uncached)} need extraction (total {len(all_files)})')
