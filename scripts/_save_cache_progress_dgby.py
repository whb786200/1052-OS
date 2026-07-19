"""Save cache for completed chunks and track progress."""
import json, sys, os
sys.path.insert(0, r'D:\1052-OS')
from graphify.cache import save_semantic_cache
from pathlib import Path

out_dir = Path(r'D:\1052-OS\graphify-out')
chunk_files = sorted(out_dir.glob('extract_raw_dgby_chunk*.json'))

total_nodes = 0
total_edges = 0
total_hyperedges = 0
cached_files = 0
errors = []

for cf in chunk_files:
    try:
        data = json.loads(cf.read_text(encoding='utf-8'))
        nodes = data.get('nodes', [])
        edges = data.get('edges', [])
        hyperedges = data.get('hyperedges', [])
        if len(nodes) == 0 and len(edges) == 0:
            print(f'  {cf.name}: EMPTY - skipping cache')
            continue
        total_nodes += len(nodes)
        total_edges += len(edges)
        total_hyperedges += len(hyperedges)
        saved = save_semantic_cache(nodes, edges, hyperedges if hyperedges else None)
        cached_files += saved
        print(f'  {cf.name}: {len(nodes)} nodes, {len(edges)} edges, {len(hyperedges)} hyperedges -> cached {saved} files')
    except Exception as e:
        errors.append((cf.name, str(e)))
        print(f'  {cf.name}: ERROR - {e}')

print(f'\nTotal valid chunks: {total_nodes} nodes, {total_edges} edges, {total_hyperedges} hyperedges')
print(f'Files cached: {cached_files}')
if errors:
    print(f'Errors: {len(errors)} chunks')
    for name, err in errors:
        print(f'  {name}: {err}')
