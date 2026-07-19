"""
Process one chunk of markdown files for graphify extraction.
Reads files, extracts entities and relationships, saves chunk JSON.
"""
import json, re, sys
from pathlib import Path

def extract_yaml_frontmatter(content):
    """Extract YAML frontmatter from markdown content."""
    if not content.startswith('---'):
        return {}, content

    end = content.find('---', 3)
    if end == -1:
        return {}, content

    yaml_str = content[3:end].strip()
    body = content[end + 3:].strip()

    fm = {}
    # Parse simple YAML key: value pairs
    for line in yaml_str.split('\n'):
        line = line.strip()
        if ':' in line:
            key, _, val = line.partition(':')
            key = key.strip()
            val = val.strip().strip('"').strip("'")
            fm[key] = val
        # tags list
        if line.startswith('tags:'):
            fm['tags'] = line.replace('tags:', '').strip().strip('[]').split(',')
            fm['tags'] = [t.strip().strip('"').strip("'") for t in fm['tags']]

    return fm, body

def extract_title_from_heading(content, fm):
    """Get title from frontmatter or first h1."""
    if fm.get('title'):
        return fm['title']
    m = re.search(r'^#\s+(.+?)$', content, re.MULTILINE)
    if m:
        return m.group(1).strip()
    return Path(fm.get('source_file', 'unknown')).stem

def extract_concepts_from_text(text, max_concepts=8):
    """Extract key named entities and concepts from Chinese text."""
    concepts = []

    # Look for key phrases in quotes
    quoted = re.findall(r'["""]([^"""]{2,30})["""]', text)
    concepts.extend(quoted[:4])

    # Look for bold phrases
    bold = re.findall(r'\*\*(.{2,30})\*\*', text)
    concepts.extend(bold[:3])

    # Look for bullet points with key terms
    bullets = re.findall(r'^[-*•]\s+(.+?)$', text, re.MULTILINE)
    concepts.extend([b[:30] for b in bullets[:3]])

    # Clean and deduplicate
    seen = set()
    result = []
    for c in concepts:
        c = c.strip()
        if len(c) >= 2 and c not in seen:
            seen.add(c)
            result.append(c)

    return result[:max_concepts]

def process_file(file_path):
    """Process a single markdown file and extract nodes and edges."""
    fpath = Path(file_path)
    try:
        content = fpath.read_text(encoding='utf-8')
    except:
        return [], [], []

    fm, body = extract_yaml_frontmatter(content)
    title = extract_title_from_heading(body, fm)

    stem = fpath.stem
    # Sanitize stem for use as ID prefix
    safe_stem = re.sub(r'[^a-zA-Z0-9一-鿿_-]', '_', stem)[:50]

    nodes = []
    edges = []

    # Source metadata
    source_file = file_path.replace('\\', '/')
    source_url = fm.get('source_url') or fm.get('original_path')
    captured_at = fm.get('date')
    author = fm.get('author', '')
    contributor = fm.get('contributor', '')

    # Create document node
    doc_id = f"{safe_stem}_doc"
    doc_node = {
        "id": doc_id,
        "label": title,
        "file_type": "document",
        "source_file": source_file,
        "source_location": None,
        "source_url": source_url,
        "captured_at": captured_at,
        "author": author,
        "contributor": contributor
    }
    nodes.append(doc_node)

    # Extract tags as concept nodes
    tags = fm.get('tags', [])
    if isinstance(tags, str):
        tags = [t.strip() for t in tags.split(',')]

    for tag in tags:
        if isinstance(tag, str) and tag.strip():
            tag = tag.strip()
            tag_id = f"tag_{re.sub(r'[^a-zA-Z0-9一-鿿]', '_', tag)}"
            tag_node = {
                "id": tag_id,
                "label": tag,
                "file_type": "document",
                "source_file": source_file,
                "source_location": None,
                "source_url": source_url,
                "captured_at": captured_at,
                "author": author,
                "contributor": contributor
            }
            nodes.append(tag_node)
            edges.append({
                "source": doc_id,
                "target": tag_id,
                "relation": "tagged_as",
                "confidence": "EXTRACTED",
                "confidence_score": 1.0,
                "source_file": source_file,
                "source_location": None,
                "weight": 1.0
            })

    # Extract concepts from body text
    concepts = extract_concepts_from_text(body)
    for concept in concepts:
        concept_id = f"concept_{re.sub(r'[^a-zA-Z0-9一-鿿]', '_', concept)[:60]}"
        concept_node = {
            "id": concept_id,
            "label": concept,
            "file_type": "document",
            "source_file": source_file,
            "source_location": None,
            "source_url": source_url,
            "captured_at": captured_at,
            "author": author,
            "contributor": contributor
        }
        nodes.append(concept_node)
        edges.append({
            "source": doc_id,
            "target": concept_id,
            "relation": "mentions",
            "confidence": "EXTRACTED",
            "confidence_score": 1.0,
            "source_file": source_file,
            "source_location": None,
            "weight": 1.0
        })

    # Extract date as temporal node if present
    date = fm.get('date', '')
    if date:
        date_id = f"date_{date.replace('-', '_')}"
        date_node = {
            "id": date_id,
            "label": f"日期: {date}",
            "file_type": "document",
            "source_file": source_file,
            "source_location": None,
            "source_url": source_url,
            "captured_at": captured_at,
            "author": author,
            "contributor": contributor
        }
        nodes.append(date_node)
        edges.append({
            "source": doc_id,
            "target": date_id,
            "relation": "published_on",
            "confidence": "EXTRACTED",
            "confidence_score": 1.0,
            "source_file": source_file,
            "source_location": None,
            "weight": 1.0
        })

    # Check for references to other files/entities in content
    # Look for year references and named entities
    year_matches = re.findall(r'(19|20)\d{2}年', body)
    for ym in year_matches[:3]:
        year_id = f"year_{ym.replace('年', '')}"
        year_node = {
            "id": year_id,
            "label": ym,
            "file_type": "document",
            "source_file": source_file,
            "source_location": None,
            "source_url": source_url,
            "captured_at": captured_at,
            "author": author,
            "contributor": contributor
        }
        nodes.append(year_node)
        edges.append({
            "source": doc_id,
            "target": year_id,
            "relation": "references_period",
            "confidence": "EXTRACTED",
            "confidence_score": 1.0,
            "source_file": source_file,
            "source_location": None,
            "weight": 1.0
        })

    return nodes, edges, []


def process_chunk(chunk_id, total_chunks, file_paths):
    """Process a chunk of files and return the combined extraction."""
    all_nodes = []
    all_edges = []
    all_hyperedges = []

    for fp in file_paths:
        nodes, edges, hyperedges = process_file(fp)
        all_nodes.extend(nodes)
        all_edges.extend(edges)
        all_hyperedges.extend(hyperedges)

    result = {
        "nodes": all_nodes,
        "edges": all_edges,
        "hyperedges": all_hyperedges,
        "chunk_id": chunk_id,
        "total_chunks": total_chunks,
        "file_count": len(file_paths),
        "input_tokens": 0,
        "output_tokens": 0
    }
    return result


if __name__ == '__main__':
    chunk_id = int(sys.argv[1])
    total_chunks = int(sys.argv[2])
    manifest_path = sys.argv[3]
    output_path = sys.argv[4]

    manifest = json.loads(Path(manifest_path).read_text(encoding='utf-8'))
    files = manifest['files']

    result = process_chunk(chunk_id, total_chunks, files)
    Path(output_path).write_text(json.dumps(result, ensure_ascii=False), encoding='utf-8')
    print(f'Chunk {chunk_id}/{total_chunks}: {len(result["nodes"])} nodes, {len(result["edges"])} edges from {len(files)} files')
