"""Merge all extraction chunks into a single merged JSON file."""
import json
import os
from pathlib import Path

CHUNKS_DIR = Path(r'D:\1052-OS\graphify-out\extract_chunks')
OUTPUT_FILE = Path(r'D:\1052-OS\graphify-out\extract_raw_shgc_merged.json')

all_nodes = []
all_edges = []
all_hyperedges = []
total_input_tokens = 0
total_output_tokens = 0

chunk_files = sorted(CHUNKS_DIR.glob('chunk_*.json'))
print(f'Found {len(chunk_files)} chunk files')

seen_node_ids = set()
seen_edge_keys = set()
seen_hyperedge_ids = set()

for cf in chunk_files:
    try:
        data = json.loads(cf.read_text(encoding='utf-8'))
    except (json.JSONDecodeError, FileNotFoundError) as e:
        print(f'  WARNING: {cf.name} - {e}')
        continue

    chunk_nodes = data.get('nodes', [])
    chunk_edges = data.get('edges', [])
    chunk_hyperedges = data.get('hyperedges', [])

    # Deduplicate nodes by id
    for n in chunk_nodes:
        if n['id'] not in seen_node_ids:
            seen_node_ids.add(n['id'])
            all_nodes.append(n)

    # Deduplicate edges by source+target+relation
    for e in chunk_edges:
        key = (e['source'], e['target'], e['relation'])
        if key not in seen_edge_keys:
            seen_edge_keys.add(key)
            all_edges.append(e)

    # Deduplicate hyperedges by id
    for h in chunk_hyperedges:
        hid = h.get('id', '')
        if hid and hid not in seen_hyperedge_ids:
            seen_hyperedge_ids.add(hid)
            all_hyperedges.append(h)

    total_input_tokens += data.get('input_tokens', 0)
    total_output_tokens += data.get('output_tokens', 0)
    print(f'  {cf.name}: {len(chunk_nodes)} nodes, {len(chunk_edges)} edges, {len(chunk_hyperedges)} hyperedges')

merged = {
    'nodes': all_nodes,
    'edges': all_edges,
    'hyperedges': all_hyperedges,
    'input_tokens': total_input_tokens,
    'output_tokens': total_output_tokens,
}

OUTPUT_FILE.write_text(json.dumps(merged, indent=2, ensure_ascii=False), encoding='utf-8')
print(f'\nMerged: {len(all_nodes)} nodes, {len(all_edges)} edges, {len(all_hyperedges)} hyperedges')
print(f'Tokens: {total_input_tokens:,} input, {total_output_tokens:,} output')
print(f'Saved to {OUTPUT_FILE}')
