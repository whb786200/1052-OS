import json, os
from graphify.cache import check_semantic_cache
from pathlib import Path

dir_path = 'F:/政治+经济+股市知识思维框架知识库/raw/2018'
all_files = [os.path.join(dir_path, f) for f in os.listdir(dir_path) if f.endswith('.md')]
# Normalize path separators
all_files = [f.replace('\\', '/') for f in all_files]

cached_nodes, cached_edges, cached_hyperedges, uncached = check_semantic_cache(all_files)
Path('.graphify_uncached_2018.txt').write_text('\n'.join(uncached), encoding='utf-8')
if cached_nodes or cached_edges or cached_hyperedges:
    Path('.graphify_cached_2018.json').write_text(
        json.dumps({'nodes': cached_nodes, 'edges': cached_edges, 'hyperedges': cached_hyperedges}, ensure_ascii=False),
        encoding='utf-8'
    )
print(f'Cache: {len(all_files)-len(uncached)} hit, {len(uncached)} need extraction (total {len(all_files)})')
