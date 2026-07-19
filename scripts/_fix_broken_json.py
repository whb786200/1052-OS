"""Fix broken JSON chunk files where filenames contain unescaped double quotes."""
import json, os, re, glob

out_dir = r'D:\1052-OS\graphify-out'
chunk_files = sorted(glob.glob(os.path.join(out_dir, 'extract_raw_dgby_chunk*.json')))

for cf in chunk_files:
    basename = os.path.basename(cf)
    # First try to load as-is
    try:
        with open(cf, encoding='utf-8') as f:
            text = f.read()
        json.loads(text)
        print(f'{basename}: OK, skipping')
        continue
    except json.JSONDecodeError as e:
        print(f'{basename}: BROKEN at pos {e.pos}, attempting fix...')

    with open(cf, encoding='utf-8') as f:
        text = f.read()

    # The issue: filenames like .../20181219_11.28"战狼之王"乌克兰.md
    # have literal ASCII " inside JSON string values
    # Strategy: find patterns where a " appears inside a source_file value
    # that looks like a filename path with quotes

    # More robust: iterate through the file and fix unmatched quotes inside
    # source_file values by replacing " chars that appear inside file paths

    # Simple approach: find all source_file values and escape any internal "
    # Pattern: "source_file": "..."
    import re

    def fix_source_file(match):
        """Fix a source_file entry by escaping internal double quotes in the value."""
        prefix = match.group(1)  # "source_file": "
        path = match.group(2)    # the path value
        suffix = match.group(3)  # ", (closing quote and comma)
        # Escape any " chars in the path
        escaped_path = path.replace('"', '\\"')
        return prefix + escaped_path + suffix

    # Pattern: "source_file":"<path>" (with optional comma)
    pattern = r'("source_file"\s*:\s*")([^"]*(?:"[^"]*)*?)(",)(?=\s*[,\}\]])'

    # Simpler approach: just find the broken spots manually and fix
    # The JSON structure is: nodes array of objects, edges array, hyperedges array
    # Each object has "source_file": "path"
    # Problem: path contains unescaped "

    # Let's try a different approach: parse line-by-line
    # Actually the whole file is one line. Let's try to fix by replacing
    # the problematic " with \" inside source_file values

    # Since this is one-line JSON, we need a different approach
    # We'll find all instances of source_file values with broken quotes

    # Pattern: "source_file":".../filename..."rest".md"  where the ... is broken
    # Better: just replace all " that appear within Chinese filename contexts
    # Pattern: Chinese char + " + more chars + " that's inside a source_file value

    fixed_count = 0
    lines = text.split('\n')
    new_lines = []

    for line in lines:
        new_line = line
        # Find all "source_file":"..." patterns and fix internal quotes
        # Pattern: looks for "source_file":"<anything>" where <anything> contains "
        idx = 0
        result_parts = []
        while True:
            needle = '"source_file":"'
            pos = new_line.find(needle, idx)
            if pos == -1:
                result_parts.append(new_line[idx:])
                break

            result_parts.append(new_line[idx:pos + len(needle)])
            rest = new_line[pos + len(needle):]

            # Find the closing " of this source_file value
            # But there might be " inside. Scan forward looking for
            # the pattern ", which would be the end of the value
            # Strategy: find next ", that follows a path-like ending (.md", .html.md", etc)
            end_patterns = ['.md",', '.html.md",', '.txt",', '.json",']
            best_end = -1
            for ep in end_patterns:
                ep_pos = rest.find(ep)
                if ep_pos != -1 and (best_end == -1 or ep_pos < best_end):
                    best_end = ep_pos

            if best_end == -1:
                # fallback: look for ",
                ep_pos = rest.find('",')
                if ep_pos != -1:
                    best_end = ep_pos

            if best_end == -1:
                # Can't find the end, just append rest
                result_parts.append(rest)
                break

            value_part = rest[:best_end]
            # Escape any " inside
            escaped = value_part.replace('"', '\\"')
            result_parts.append(escaped)
            result_parts.append('",')
            fixed_count += value_part.count('"')
            idx = 0
            new_line = rest[best_end + 2:]  # +2 to skip ",

        new_lines.append(''.join(result_parts) if result_parts else new_line)

    fixed_text = '\n'.join(new_lines)

    # Verify fix
    try:
        json.loads(fixed_text)
        print(f'  Fixed {fixed_count} unescaped quotes -> valid JSON')
        # Write fixed version
        with open(cf, 'w', encoding='utf-8') as f:
            f.write(fixed_text)
    except json.JSONDecodeError as e2:
        print(f'  Fixed {fixed_count} quotes but STILL BROKEN at pos {e2.pos}')
        # Show context
        start = max(0, e2.pos - 40)
        end = min(len(fixed_text), e2.pos + 40)
        print(f'  Error ctx: {repr(fixed_text[start:end])}')
        # Try more aggressive fixing
        with open(cf, 'w', encoding='utf-8') as f:
            f.write(fixed_text)

print('\nDone fixing JSON files.')
