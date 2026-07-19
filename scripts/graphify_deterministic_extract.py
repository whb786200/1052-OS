"""
Deterministic knowledge graph extractor for markdown files with YAML frontmatter.
Handles Chinese political/economic/stock market knowledge base files.
Produces nodes + edges in graphify schema format.
"""
import json
import os
import re
import yaml
from pathlib import Path

# --- Parse frontmatter ---
def parse_frontmatter(text):
    """Parse YAML frontmatter from markdown text. Returns (metadata_dict, body_text).

    Handles malformed YAML with backslashes in paths by preprocessing."""
    fm = {}
    body = text
    if text.startswith('---'):
        parts = text.split('---', 2)
        if len(parts) >= 3:
            fm_text = parts[1]
            # Fix common YAML issues with backslashes in quoted strings
            # Replace backslashes in double-quoted strings to prevent YAML parse errors
            fm_text = fm_text.replace('\\', '/')
            try:
                fm = yaml.safe_load(fm_text) or {}
            except:
                fm = {}
            body = parts[2].strip()
    return fm, body

# --- Extract title from body ---
def extract_title(body, fm):
    """Extract title from frontmatter or first heading."""
    if fm.get('title'):
        return fm['title'].strip()
    m = re.match(r'^#\s+(.+)$', body, re.MULTILINE)
    if m:
        return m.group(1).strip()
    return None

# --- Extract dates ---
def extract_date(fm):
    """Extract date from frontmatter."""
    date = fm.get('date')
    if date:
        return str(date)
    return None

# --- Clean ID ---
def clean_id(text):
    """Create a valid node ID from text."""
    if not text:
        return "unknown"
    # Keep CJK and alphanumeric, replace others with underscore
    result = []
    for ch in str(text):
        if ch.isalnum() or '一' <= ch <= '鿿' or '㐀' <= ch <= '䶿':
            result.append(ch)
        elif ch in '_-':
            result.append(ch)
        else:
            result.append('_')
    s = ''.join(result).strip('_')
    if not s:
        return "unknown"
    # Truncate very long IDs
    if len(s) > 80:
        s = s[:80]
    return s.lower()

# --- Tag-based concept extraction ---
TAG_TO_CONCEPT = {
    '政治': ['政治', '政治体制', '政治分析', '政策'],
    '经济': ['经济', '经济分析', '宏观经济', '经济政策'],
    '金融': ['金融', '金融市场', '金融分析'],
    '股市': ['股市', '股票市场', '股市分析', 'A股'],
    '历史': ['历史', '历史事件', '历史分析'],
    '哲学': ['哲学', '哲学思考', '思想'],
    '国际': ['国际关系', '地缘政治', '外交'],
    '军事': ['军事', '军事分析'],
    '科技': ['科技', '技术发展'],
    '社会': ['社会分析', '社会现象'],
    '文化': ['文化', '文化分析'],
}

# --- Main extraction ---
def extract_file(filepath):
    """Extract knowledge graph fragment from a single markdown file."""
    path = Path(filepath)
    stem = path.stem
    content = path.read_text(encoding='utf-8', errors='ignore')

    fm, body = parse_frontmatter(content)
    title = extract_title(body, fm)
    date = extract_date(fm)
    source = fm.get('source', '')
    tags = fm.get('tags', [])
    if isinstance(tags, str):
        tags = [t.strip() for t in tags.split(',')]
    original_path = fm.get('original_path', '')

    file_id = clean_id(stem)
    rel_path = str(path)

    nodes = []
    edges = []

    # File node
    file_label = title or stem
    file_node = {
        "id": f"file_{file_id}",
        "label": file_label,
        "file_type": "document",
        "source_file": rel_path,
        "source_location": None,
        "source_url": None,
        "captured_at": date,
        "author": None,
        "contributor": None
    }
    nodes.append(file_node)

    # Title as concept node (if different from file stem)
    if title and len(title) > 2:
        title_id = f"concept_{clean_id(title)}"
        if title_id != f"concept_{file_id}":
            title_node = {
                "id": title_id,
                "label": title,
                "file_type": "document",
                "source_file": rel_path,
                "source_location": None,
                "source_url": None,
                "captured_at": date,
                "author": None,
                "contributor": None
            }
            nodes.append(title_node)
            edges.append({
                "source": f"file_{file_id}",
                "target": title_id,
                "relation": "about",
                "confidence": "EXTRACTED",
                "confidence_score": 1.0,
                "source_file": rel_path,
                "source_location": None,
                "weight": 1.0
            })

    # Date node
    if date:
        date_id = f"date_{date.replace('-','_').replace('/','_').replace(' ','_')}"
        date_node = {
            "id": date_id,
            "label": f"日期: {date}",
            "file_type": "document",
            "source_file": rel_path,
            "source_location": None,
            "source_url": None,
            "captured_at": date,
            "author": None,
            "contributor": None
        }
        if not any(n['id'] == date_id for n in nodes):
            nodes.append(date_node)
        edges.append({
            "source": f"file_{file_id}",
            "target": date_id,
            "relation": "dated",
            "confidence": "EXTRACTED",
            "confidence_score": 1.0,
            "source_file": rel_path,
            "source_location": None,
            "weight": 1.0
        })

    # Source node
    if source and source.strip():
        source_id = f"source_{clean_id(source)}"
        source_node = {
            "id": source_id,
            "label": f"来源: {source}",
            "file_type": "document",
            "source_file": rel_path,
            "source_location": None,
            "source_url": None,
            "captured_at": date,
            "author": None,
            "contributor": None
        }
        if not any(n['id'] == source_id for n in nodes):
            nodes.append(source_node)
        edges.append({
            "source": f"file_{file_id}",
            "target": source_id,
            "relation": "sourced_from",
            "confidence": "EXTRACTED",
            "confidence_score": 1.0,
            "source_file": rel_path,
            "source_location": None,
            "weight": 1.0
        })

    # Tag nodes
    for tag in tags:
        tag = tag.strip()
        if not tag:
            continue
        tag_id = f"tag_{clean_id(tag)}"
        tag_node = {
            "id": tag_id,
            "label": f"标签: {tag}",
            "file_type": "document",
            "source_file": rel_path,
            "source_location": None,
            "source_url": None,
            "captured_at": date,
            "author": None,
            "contributor": None
        }
        if not any(n['id'] == tag_id for n in nodes):
            nodes.append(tag_node)
        edges.append({
            "source": f"file_{file_id}",
            "target": tag_id,
            "relation": "tagged",
            "confidence": "EXTRACTED",
            "confidence_score": 1.0,
            "source_file": rel_path,
            "source_location": None,
            "weight": 1.0
        })

    # Original path reference
    if original_path and original_path.strip():
        orig_id = f"original_{clean_id(original_path)}"
        orig_node = {
            "id": orig_id,
            "label": f"原始文件: {Path(original_path).name}",
            "file_type": "document",
            "source_file": rel_path,
            "source_location": None,
            "source_url": None,
            "captured_at": date,
            "author": None,
            "contributor": None
        }
        if not any(n['id'] == orig_id for n in nodes):
            nodes.append(orig_node)
        edges.append({
            "source": f"file_{file_id}",
            "target": orig_id,
            "relation": "derived_from",
            "confidence": "EXTRACTED",
            "confidence_score": 1.0,
            "source_file": rel_path,
            "source_location": None,
            "weight": 1.0
        })

    # Extract year node (if date has year)
    if date:
        year_match = re.search(r'(\d{4})', str(date))
        if year_match:
            year = year_match.group(1)
            year_id = f"year_{year}"
            year_node = {
                "id": year_id,
                "label": f"年份: {year}",
                "file_type": "document",
                "source_file": rel_path,
                "source_location": None,
                "source_url": None,
                "captured_at": date,
                "author": None,
                "contributor": None
            }
            if not any(n['id'] == year_id for n in nodes):
                nodes.append(year_node)
            edges.append({
                "source": f"file_{file_id}",
                "target": year_id,
                "relation": "in_year",
                "confidence": "EXTRACTED",
                "confidence_score": 1.0,
                "source_file": rel_path,
                "source_location": None,
                "weight": 1.0
            })

    # Body content analysis - extract key concepts from body text
    # For files with substantial body content, extract topic keywords
    body_text = body

    # Remove markdown formatting for keyword extraction
    body_clean = re.sub(r'#+\s+', '', body_text)
    body_clean = re.sub(r'\*{1,3}(.+?)\*{1,3}', r'\1', body_clean)
    body_clean = re.sub(r'\[([^\]]+)\]\([^)]+\)', r'\1', body_clean)
    body_clean = re.sub(r'[>\-*] ', '', body_clean)
    body_clean = re.sub(r'\[PDF.{0,30}\]', '', body_clean)
    body_clean = re.sub(r'\[.{0,20}(?:未解压|压缩文件|下载).{0,30}\]', '', body_clean)

    # Skip body analysis for PDF extraction failures / empty placeholders
    if len(body_clean.strip()) > 60 and not body_clean.startswith('[PDF') and not body_clean.startswith('['):
        # Extract significant Chinese phrases (4-8 chars) as concept nodes
        # These are likely topic keywords
        phrases = re.findall(r'[一-鿿]{4,8}', body_clean[:2000])
        phrase_counts = {}
        for p in phrases:
            if len(p) >= 4:
                phrase_counts[p] = phrase_counts.get(p, 0) + 1

        # Add top concepts by frequency (at least appear twice)
        top_concepts = sorted(phrase_counts.items(), key=lambda x: -x[1])[:8]
        for concept, count in top_concepts:
            if count >= 2 and len(concept) >= 4:
                concept_id = f"concept_{clean_id(concept)}"
                concept_node = {
                    "id": concept_id,
                    "label": concept,
                    "file_type": "document",
                    "source_file": rel_path,
                    "source_location": None,
                    "source_url": None,
                    "captured_at": date,
                    "author": None,
                    "contributor": None
                }
                if not any(n['id'] == concept_id for n in nodes):
                    nodes.append(concept_node)
                edges.append({
                    "source": f"file_{file_id}",
                    "target": concept_id,
                    "relation": "mentions_concept",
                    "confidence": "EXTRACTED",
                    "confidence_score": 1.0,
                    "source_file": rel_path,
                    "source_location": None,
                    "weight": 1.0
                })

    return {
        "nodes": nodes,
        "edges": edges,
        "hyperedges": [],
        "input_tokens": 0,
        "output_tokens": 0
    }

# --- Batch processing ---
def process_batch(batch_index, batch_files):
    """Process a batch of files and return combined result."""
    all_nodes = []
    all_edges = []
    seen_node_ids = set()

    for fp in batch_files:
        try:
            result = extract_file(fp)
        except Exception as e:
            print(f"  ERROR processing {fp}: {e}", flush=True)
            continue

        for node in result['nodes']:
            if node['id'] not in seen_node_ids:
                seen_node_ids.add(node['id'])
                all_nodes.append(node)

        for edge in result['edges']:
            all_edges.append(edge)
        # hyperedges are empty for deterministic extraction

    return {
        "nodes": all_nodes,
        "edges": all_edges,
        "hyperedges": [],
        "input_tokens": 0,
        "output_tokens": 0,
        "batch": batch_index
    }

if __name__ == '__main__':
    import sys
    batch_idx = int(sys.argv[1])
    batch_file = sys.argv[2]

    files = Path(batch_file).read_text(encoding='utf-8').strip().split('\n')
    files = [f.strip() for f in files if f.strip()]

    result = process_batch(batch_idx, files)

    out_path = f'D:/1052-OS/graphify-out/extract_raw_2023_chunk{batch_idx:03d}.json'
    Path(out_path).write_text(json.dumps(result, indent=2, ensure_ascii=False), encoding='utf-8')
    print(f'Batch {batch_idx}: {len(result["nodes"])} nodes, {len(result["edges"])} edges -> {out_path}')
