"""
Batch process all 60 chunks for 2021 corpus extraction.
Uses enhanced extraction with entity patterns, YAML frontmatter, and content analysis.
"""
import json, sys, os
from pathlib import Path
from collections import Counter

# Add scripts dir to path
sys.path.insert(0, str(Path(__file__).parent))
from graphify_extract_enhanced_2021 import process_chunk

def main():
    out_dir = Path(r'D:\1052-OS\graphify-out')

    all_nodes = []
    all_edges = []
    all_hyperedges = []
    total_files = 0

    for i in range(60):
        manifest_path = out_dir / f'chunk_manifest_2021_{i:04d}.json'
        output_path = out_dir / f'extract_raw_2021_chunk{i:04d}.json'

        try:
            manifest = json.loads(manifest_path.read_text(encoding='utf-8'))
            result = process_chunk(i, 60, manifest['files'])

            # Save individual chunk
            output_path.write_text(json.dumps(result, ensure_ascii=False, indent=2), encoding='utf-8')

            all_nodes.extend(result['nodes'])
            all_edges.extend(result['edges'])
            all_hyperedges.extend(result.get('hyperedges', []))
            total_files += result['file_count']

            if (i + 1) % 10 == 0 or i == 0:
                print(f'Chunk {i+1}/60 done: chunk had {len(result["nodes"])} nodes, {len(result["edges"])} edges')
                print(f'  Cumulative: {len(all_nodes)} nodes, {len(all_edges)} edges from {total_files} files')

        except Exception as e:
            print(f'ERROR on chunk {i}: {e}')
            import traceback
            traceback.print_exc()

    # Deduplicate nodes by ID (keep first occurrence)
    seen = {}
    for n in all_nodes:
        nid = n['id']
        if nid not in seen:
            seen[nid] = n

    deduped_nodes = list(seen.values())

    # Save merged
    merged = {
        'nodes': deduped_nodes,
        'edges': all_edges,
        'hyperedges': all_hyperedges,
        'input_tokens': 0,
        'output_tokens': 0,
        'total_files': total_files,
        'chunks_processed': 60
    }

    merged_path = out_dir / 'extract_raw_2021_merged.json'
    merged_path.write_text(json.dumps(merged, ensure_ascii=False), encoding='utf-8')

    print(f'\n=== FINAL RESULTS ===')
    print(f'Total files processed: {total_files}')
    print(f'Total nodes (raw): {len(all_nodes)}')
    print(f'Unique nodes (deduped): {len(deduped_nodes)}')
    print(f'Total edges: {len(all_edges)}')
    print(f'Total hyperedges: {len(all_hyperedges)}')

    # Stats
    id_prefixes = Counter(n['id'].split('_')[0] if '_' in n['id'] else 'other' for n in deduped_nodes)
    print(f'\nNode types:')
    for prefix, count in id_prefixes.most_common():
        print(f'  {prefix}: {count}')

    edge_types = Counter(e['relation'] for e in all_edges)
    print(f'\nEdge types:')
    for rtype, count in edge_types.most_common():
        print(f'  {rtype}: {count}')

    # All confidence levels
    confs = Counter(e['confidence'] for e in all_edges)
    print(f'\nConfidence distribution:')
    for conf, count in confs.most_common():
        print(f'  {conf}: {count}')

    print(f'\nSaved to: {merged_path}')

if __name__ == '__main__':
    main()
