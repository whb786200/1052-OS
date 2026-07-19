"""
Enhanced graphify extraction for Chinese political/economic/stock market markdown files.
Extracts structured metadata from YAML frontmatter AND key concepts from body text.
"""
import json, re, sys, hashlib
from pathlib import Path
from collections import Counter

# Expanded stop words for Chinese text
STOP_WORDS = set('''
的 了 在 是 我 有 和 就 不 人 都 一 一个 上 也 很 到 说 要 去 你 会 着 没有 看 好 自己 这 他 她 它 们 那 些 什么 而 为 所以 因为 但是 可以 这个 那个 已经 如果 虽然 然后 或者 及 与 之 等 中 被 把 从 对 并 但 却 且 以 能 将 已 更 了 着 过 吧 吗 呢 啊 哦 嗯 呀 哎 哈 嘛 啦 哇 呵
是 的 在 和 了 有 中 这
'''.split())

# Key entity patterns for Chinese political/economic text
ENTITY_PATTERNS = [
    # Countries and regions
    r'(?:中国|美国|俄罗斯|日本|韩国|朝鲜|印度|英国|法国|德国|澳大利亚|加拿大|巴西|伊朗|沙特|以色列|台湾|香港|澳门|欧盟|东盟|北约)',
    # Chinese political entities
    r'(?:国务院|发改委|央行|银保监会|证监会|财政部|商务部|外交部|国防部|中纪委|中央|政治局|常委会|两会|人大|政协)',
    # Economic concepts
    r'(?:GDP|CPI|PPI|PMI|M2|LPR|MLF|逆回购|降准|降息|加息|通胀|通缩|滞胀|汇率|利率|国债|地方债|城投债|信用债|房地产|股市|A股|港股|美股|科创板|创业板|北交所|上证|深证|沪深300|中证500)',
    # Key political/economic terms
    r'(?:一带一路|双循环|碳中和|碳达峰|共同富裕|内循环|外循环|供给侧|需求侧|新基建|数字经济|芯片|半导体|新能源|光伏|锂电池|电动车|人工智能|5G|区块链|元宇宙)',
    # Stock market concepts
    r'(?:牛市|熊市|震荡市|价值投资|成长股|蓝筹股|白马股|赛道股|概念股|周期股|防御性|进攻性|成交量|北向资金|南向资金|主力资金|散户|机构|游资)',
]

# Named entity detection - finds capitalized Chinese proper nouns
def extract_entities(text):
    """Extract named entities from Chinese text using patterns."""
    entities = set()

    for pattern in ENTITY_PATTERNS:
        matches = re.findall(pattern, text)
        entities.update(matches)

    # Extract from bold markers
    bold_items = re.findall(r'\*\*(.{2,40})\*\*', text)
    entities.update(b.strip() for b in bold_items[:5] if len(b.strip()) >= 2)

    # Extract headings
    headings = re.findall(r'^#{1,3}\s+(.+?)$', text, re.MULTILINE)
    entities.update(h.strip() for h in headings[:5] if 2 <= len(h.strip()) <= 40)

    return list(entities)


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
    in_tags = False
    tag_values = []

    for line in yaml_str.split('\n'):
        line_stripped = line.strip()

        # Handle multi-line tags
        if in_tags:
            if line_stripped.startswith('- '):
                tag_values.append(line_stripped[2:].strip().strip('"').strip("'"))
                continue
            else:
                in_tags = False
                if tag_values:
                    fm['tags'] = tag_values

        if ':' in line_stripped:
            key, _, val = line_stripped.partition(':')
            key = key.strip()
            val = val.strip().strip('"').strip("'")

            if key == 'tags':
                # Check if inline list: [a, b] or multi-line
                if val.startswith('['):
                    val = val.strip('[]')
                    fm['tags'] = [t.strip().strip('"').strip("'") for t in val.split(',') if t.strip()]
                elif val == '':
                    in_tags = True
                    tag_values = []
                else:
                    fm['tags'] = [val]
            else:
                fm[key] = val

    # Handle trailing multi-line tags
    if in_tags and tag_values:
        fm['tags'] = tag_values

    return fm, body


def extract_title(fm, body):
    """Get title from frontmatter or first h1."""
    if fm.get('title'):
        return fm['title']
    m = re.search(r'^#\s+(.+?)$', body, re.MULTILINE)
    if m:
        return m.group(1).strip()
    return 'unknown'


def make_safe_id(text, prefix=''):
    """Create a safe node ID from text, preserving Chinese characters."""
    # Keep alphanumeric, Chinese chars, underscore, hyphen
    safe = re.sub(r'[^a-zA-Z0-9一-鿿㐀-䶿_-]', '_', text.strip())
    safe = safe[:80]  # limit length
    if prefix:
        return f'{prefix}_{safe}'
    return safe


def process_file(file_path):
    """Process a single markdown file and extract nodes and edges."""
    fpath = Path(file_path)
    try:
        content = fpath.read_text(encoding='utf-8')
    except Exception:
        return [], [], []

    fm, body = extract_yaml_frontmatter(content)
    title = extract_title(fm, body)

    # Source metadata
    source_file = file_path.replace('\\', '/')
    source_url = fm.get('source_url') or fm.get('original_path', '')
    captured_at = fm.get('date', '')
    author = fm.get('author', '')

    # Create safe stem for IDs
    stem = fpath.stem
    safe_stem = make_safe_id(stem)

    nodes = []
    edges = []

    # 1. Document node
    doc_id = f'doc_{safe_stem}'
    doc_node = {
        "id": doc_id,
        "label": title,
        "file_type": "document",
        "source_file": source_file,
        "source_location": None,
        "source_url": source_url if source_url else None,
        "captured_at": captured_at if captured_at else None,
        "author": author if author else None,
        "contributor": fm.get('contributor') if fm.get('contributor') else None
    }
    nodes.append(doc_node)

    # 2. Tag nodes
    tags = fm.get('tags', [])
    if isinstance(tags, str):
        tags = [tags]

    for tag in tags:
        if tag and tag.strip():
            tag = tag.strip()
            tag_id = make_safe_id(tag, 'tag')
            tag_node = {
                "id": tag_id,
                "label": tag,
                "file_type": "document",
                "source_file": source_file,
                "source_location": None,
                "source_url": source_url if source_url else None,
                "captured_at": captured_at if captured_at else None,
                "author": author if author else None,
                "contributor": None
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

    # 3. Date node
    date = fm.get('date', '')
    if date:
        date_id = f'date_{date}'
        date_node = {
            "id": date_id,
            "label": date,
            "file_type": "document",
            "source_file": source_file,
            "source_location": None,
            "source_url": None,
            "captured_at": captured_at if captured_at else None,
            "author": None,
            "contributor": None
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

        # Extract year and month for temporal hierarchy
        parts = date.split('-')
        if len(parts) >= 2:
            year_month = f'{parts[0]}-{parts[1]}'
            year_month_id = f'period_{year_month}'
            year_month_node = {
                "id": year_month_id,
                "label": year_month,
                "file_type": "document",
                "source_file": source_file,
                "source_location": None,
                "source_url": None,
                "captured_at": None,
                "author": None,
                "contributor": None
            }
            nodes.append(year_month_node)
            edges.append({
                "source": doc_id,
                "target": year_month_id,
                "relation": "published_in_period",
                "confidence": "EXTRACTED",
                "confidence_score": 1.0,
                "source_file": source_file,
                "source_location": None,
                "weight": 1.0
            })

    # 4. Source node (original_path)
    source = fm.get('source', '')
    if source and source.strip():
        source_id = make_safe_id(source.strip(), 'source')
        source_node = {
            "id": source_id,
            "label": source.strip(),
            "file_type": "document",
            "source_file": source_file,
            "source_location": None,
            "source_url": None,
            "captured_at": None,
            "author": None,
            "contributor": None
        }
        nodes.append(source_node)
        edges.append({
            "source": doc_id,
            "target": source_id,
            "relation": "sourced_from",
            "confidence": "EXTRACTED",
            "confidence_score": 1.0,
            "source_file": source_file,
            "source_location": None,
            "weight": 1.0
        })

    # 5. Entity nodes from body text
    entities = extract_entities(body)
    for entity in entities[:10]:  # limit entities per doc
        entity_id = make_safe_id(entity, 'entity')
        entity_node = {
            "id": entity_id,
            "label": entity,
            "file_type": "document",
            "source_file": source_file,
            "source_location": None,
            "source_url": None,
            "captured_at": None,
            "author": None,
            "contributor": None
        }
        nodes.append(entity_node)
        edges.append({
            "source": doc_id,
            "target": entity_id,
            "relation": "mentions",
            "confidence": "EXTRACTED",
            "confidence_score": 1.0,
            "source_file": source_file,
            "source_location": None,
            "weight": 1.0
        })

    # 6. Year references in body
    year_matches = set(re.findall(r'((?:19|20)\d{2})年', body))
    for year in list(year_matches)[:3]:
        year_id = f'year_{year}'
        year_node = {
            "id": year_id,
            "label": f'{year}年',
            "file_type": "document",
            "source_file": source_file,
            "source_location": None,
            "source_url": None,
            "captured_at": None,
            "author": None,
            "contributor": None
        }
        nodes.append(year_node)
        edges.append({
            "source": doc_id,
            "target": year_id,
            "relation": "references_year",
            "confidence": "EXTRACTED",
            "confidence_score": 1.0,
            "source_file": source_file,
            "source_location": None,
            "weight": 1.0
        })

    return nodes, edges, []


def process_chunk(chunk_id, total_chunks, file_paths):
    """Process a chunk of files."""
    all_nodes = []
    all_edges = []

    for i, fp in enumerate(file_paths):
        nodes, edges, _ = process_file(fp)
        all_nodes.extend(nodes)
        all_edges.extend(edges)

    result = {
        "nodes": all_nodes,
        "edges": all_edges,
        "hyperedges": [],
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
    Path(output_path).write_text(json.dumps(result, ensure_ascii=False, indent=2), encoding='utf-8')

    # Count unique node types
    id_prefixes = Counter(n['id'].split('_')[0] for n in result['nodes'] if '_' in n['id'])
    edge_types = Counter(e['relation'] for e in result['edges'])
    print(f'Chunk {chunk_id}/{total_chunks}: {len(result["nodes"])} nodes, {len(result["edges"])} edges')
    print(f'  Node types: {dict(id_prefixes)}')
    print(f'  Edge types: {dict(edge_types)}')
