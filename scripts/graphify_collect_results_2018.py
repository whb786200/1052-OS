"""
Extract JSON knowledge graph results from graphify agent task output files.
Scans .output files in the tasks directory and extracts valid JSON fragments.
"""
import json
import os
import re
import sys
from pathlib import Path

TASKS_DIR = Path("D:/Temp/claude/D--1052-OS/e3639c76-1446-4749-b2c9-7d14f5910a84/tasks")
OUT_DIR = Path("D:/1052-OS/graphify-out")

def extract_json_from_text(text):
    """Find and parse the largest valid JSON object containing 'nodes' and 'edges'."""
    # Find all { } blocks that look like graphify output
    # Strategy: find all positions of '"nodes"' and try parsing backward to find the enclosing {
    candidates = []

    for m in re.finditer(r'"nodes"\s*:\s*\[', text):
        start_pos = m.start()
        # Find the opening brace
        brace_pos = text.rfind('{', 0, start_pos)
        if brace_pos < 0:
            continue

        # Find matching closing brace
        depth = 0
        end_pos = -1
        for i in range(brace_pos, len(text)):
            if text[i] == '{':
                depth += 1
            elif text[i] == '}':
                depth -= 1
                if depth == 0:
                    end_pos = i + 1
                    break

        if end_pos > 0:
            json_str = text[brace_pos:end_pos]
            try:
                obj = json.loads(json_str)
                if 'nodes' in obj and 'edges' in obj:
                    candidates.append(obj)
            except json.JSONDecodeError:
                continue

    # Return the largest valid result (most nodes)
    if candidates:
        candidates.sort(key=lambda x: len(x.get('nodes', [])), reverse=True)
        return candidates[0]
    return None

def main():
    OUT_DIR.mkdir(parents=True, exist_ok=True)

    task_files = sorted(TASKS_DIR.glob("*.output"))
    print(f"Found {len(task_files)} task output files")

    all_nodes = []
    all_edges = []
    all_hyperedges = []
    total_input_tokens = 0
    total_output_tokens = 0
    chunk_count = 0
    failed = 0

    for tf in task_files:
        try:
            content = tf.read_text(encoding='utf-8')
        except:
            print(f"  SKIP {tf.name}: cannot read")
            continue

        result = extract_json_from_text(content)

        if result is None:
            # Try a broader approach - find any JSON that has nodes
            # Look for "nodes": pattern and grab surrounding context
            m = re.search(r'\{\s*"nodes"\s*:\s*\[\s*\]', content)
            if m:
                # Empty nodes - this is a failure
                print(f"  EMPTY {tf.name}: agent returned empty nodes (failed)")
                failed += 1
                continue

            m = re.search(r'"nodes"\s*:\s*\[', content)
            if m:
                # Has nodes but couldn't parse - try wider bounds
                start = max(0, m.start() - 500)
                end = min(len(content), m.end() + 50000)
                wider = content[start:end]
                # Find the first { before nodes
                brace = wider.find('{')
                if brace >= 0:
                    # Count braces
                    depth = 0
                    for i in range(brace, len(wider)):
                        if wider[i] == '{': depth += 1
                        elif wider[i] == '}':
                            depth -= 1
                            if depth == 0:
                                try:
                                    result = json.loads(wider[brace:i+1])
                                    if 'nodes' in result:
                                        break
                                except:
                                    result = None
                                    continue
                    if result is None:
                        print(f"  PARSE_ERR {tf.name}: nodes found but JSON parse failed")
                        failed += 1
                        continue
                else:
                    print(f"  PARSE_ERR {tf.name}: nodes found but JSON parse failed")
                    failed += 1
                    continue
            else:
                print(f"  NO_JSON {tf.name}: no nodes pattern found")
                failed += 1
                continue

        nodes = result.get('nodes', [])
        edges = result.get('edges', [])
        hyperedges = result.get('hyperedges', [])
        input_tok = result.get('input_tokens', 0)
        output_tok = result.get('output_tokens', 0)

        if not nodes:
            print(f"  EMPTY {tf.name}: 0 nodes")
            failed += 1
            continue

        # Save individual chunk
        chunk_num = len([f for f in OUT_DIR.glob("extract_raw_2018_chunk*.json")]) + 1
        chunk_path = OUT_DIR / f"extract_raw_2018_chunk{chunk_num}.json"
        chunk_path.write_text(json.dumps(result, ensure_ascii=False, indent=2), encoding='utf-8')

        all_nodes.extend(nodes)
        all_edges.extend(edges)
        all_hyperedges.extend(hyperedges)
        total_input_tokens += input_tok
        total_output_tokens += output_tok
        chunk_count += 1

        print(f"  OK {tf.name}: {len(nodes)} nodes, {len(edges)} edges, {len(hyperedges)} hyperedges -> {chunk_path.name}")

    # Deduplicate nodes by id
    seen_ids = set()
    deduped_nodes = []
    dupes = 0
    for n in all_nodes:
        nid = n.get('id', '')
        if nid not in seen_ids:
            seen_ids.add(nid)
            deduped_nodes.append(n)
        else:
            dupes += 1

    # Merge
    merged = {
        'nodes': deduped_nodes,
        'edges': all_edges,
        'hyperedges': all_hyperedges,
        'input_tokens': total_input_tokens,
        'output_tokens': total_output_tokens,
    }

    merged_path = OUT_DIR / "extract_raw_2018_merged.json"
    merged_path.write_text(json.dumps(merged, ensure_ascii=False, indent=2), encoding='utf-8')

    print(f"\nTotal: {len(task_files)} task files")
    print(f"  Successful chunks: {chunk_count}")
    print(f"  Failed/empty: {failed}")
    print(f"  Total nodes: {len(deduped_nodes)} (dupes removed: {dupes})")
    print(f"  Total edges: {len(all_edges)}")
    print(f"  Total hyperedges: {len(all_hyperedges)}")
    print(f"  Input tokens: {total_input_tokens:,}")
    print(f"  Output tokens: {total_output_tokens:,}")
    print(f"\nMerged JSON saved to: {merged_path}")

if __name__ == '__main__':
    main()
