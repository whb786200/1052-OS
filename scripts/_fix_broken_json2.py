"""Robustly fix all broken JSON chunk files.
Strategy: re-serialize the node/edge objects by reconstructing from the partially-valid data.
"""
import json, os, glob, re

out_dir = r'D:\1052-OS\graphify-out'
chunk_files = sorted(glob.glob(os.path.join(out_dir, 'extract_raw_dgby_chunk*.json')))

for cf in chunk_files:
    basename = os.path.basename(cf)

    # Try to load directly
    try:
        with open(cf, encoding='utf-8') as f:
            json.loads(f.read())
        print(f'{basename}: OK')
        continue
    except json.JSONDecodeError:
        pass

    print(f'{basename}: BROKEN, attempting repair...')

    with open(cf, encoding='utf-8') as f:
        text = f.read()

    # Strategy: extract nodes/edges/hyperedges arrays using regex
    # Find "nodes":[...] then "edges":[...] then "hyperedges":[...]
    # Then parse each array independently, reconstructing broken objects

    # First identify array boundaries
    nodes_match = re.search(r'"nodes"\s*:\s*\[', text)
    edges_match = re.search(r'"edges"\s*:\s*\[', text)
    hyperedges_match = re.search(r'"hyperedges"\s*:\s*\[', text)

    if not nodes_match:
        print(f'  Cannot find nodes array in {basename}')
        continue

    def extract_objects_robustly(text, array_start_pos, array_name):
        """Extract objects from a JSON array that may have malformed entries.
        Returns list of valid object strings."""
        # Find array content between [ and ]
        depth = 0
        start = array_start_pos  # position of [
        objects = []
        obj_start = -1
        obj_depth = 0
        in_string = False
        escape_next = False

        i = start + 1  # skip opening [
        while i < len(text):
            ch = text[i]

            if escape_next:
                escape_next = False
                i += 1
                continue

            if ch == '\\':
                escape_next = True
                i += 1
                continue

            if ch == '"' and not escape_next:
                in_string = not in_string
                i += 1
                continue

            if in_string:
                i += 1
                continue

            if ch == '{':
                if obj_depth == 0:
                    obj_start = i
                obj_depth += 1
            elif ch == '}':
                obj_depth -= 1
                if obj_depth == 0 and obj_start >= 0:
                    obj_text = text[obj_start:i+1]
                    # Try to parse as JSON object to validate
                    try:
                        parsed = json.loads(obj_text)
                        objects.append(parsed)
                    except json.JSONDecodeError:
                        # Try to fix common issues
                        try:
                            # Replace unescaped quotes in string values
                            # Common pattern: key "label" value ending with Chinese chars then unescaped "
                            fixed = re.sub(
                                r'("label"\s*:\s*"[^"]*)"([^"]*)"',
                                r'\1“\2”',
                                obj_text
                            )
                            parsed = json.loads(fixed)
                            objects.append(parsed)
                        except json.JSONDecodeError:
                            # Try one more: just strip the broken object
                            pass
                    obj_start = -1
            elif ch == ']' and obj_depth == 0:
                break

            i += 1

        return objects

    # Extract nodes
    nodes = extract_objects_robustly(text, nodes_match.end() - 1, 'nodes')
    print(f'  Extracted {len(nodes)} nodes')

    # Extract edges
    edges = []
    if edges_match:
        edges = extract_objects_robustly(text, edges_match.end() - 1, 'edges')
    print(f'  Extracted {len(edges)} edges')

    # Extract hyperedges
    hyperedges = []
    if hyperedges_match:
        hyperedges = extract_objects_robustly(text, hyperedges_match.end() - 1, 'hyperedges')
    print(f'  Extracted {len(hyperedges)} hyperedges')

    # Rebuild valid JSON
    result = {
        "nodes": nodes,
        "edges": edges,
        "hyperedges": hyperedges,
        "input_tokens": 0,
        "output_tokens": 0
    }

    with open(cf, 'w', encoding='utf-8') as f:
        json.dump(result, f, ensure_ascii=False)

    # Verify
    with open(cf, encoding='utf-8') as f:
        try:
            json.loads(f.read())
            print(f'  -> Fixed and verified OK')
        except json.JSONDecodeError as e:
            print(f'  -> STILL BROKEN after fix: {e}')

print('\nDone.')
