"""
Helper script for graphify batch extraction.
Reads a batch of files and extracts knowledge graph nodes/edges/hyperedges.
Called by extraction subagents.
Usage: python graphify_extract_batch.py <batch_index>
"""
import json
import os
import sys
from pathlib import Path
import re
import hashlib
from datetime import datetime

def extract_frontmatter(text):
    """Extract YAML frontmatter from markdown."""
    fm = {}
    if text.startswith('---'):
        end = text.find('---', 3)
        if end != -1:
            fm_text = text[3:end]
            for line in fm_text.strip().split('\n'):
                line = line.strip()
                if ':' in line:
                    key, _, value = line.partition(':')
                    key = key.strip()
                    value = value.strip().strip('"').strip("'")
                    # Handle lists [a, b, c]
                    if value.startswith('[') and value.endswith(']'):
                        value = [v.strip().strip('"').strip("'") for v in value[1:-1].split(',')]
                    fm[key] = value
    return fm

def make_node_id(source_file, label):
    """Create a stable node ID from source file and label."""
    stem = Path(source_file).stem
    # Clean label for id
    clean_label = re.sub(r'[^\w]', '_', label)[:30]
    return f"{stem}_{clean_label}"

def extract_content(text):
    """Extract body content after frontmatter."""
    if text.startswith('---'):
        end = text.find('---', 3)
        if end != -1:
            return text[end+3:].strip()
    return text.strip()

def extract_from_file(filepath):
    """Extract knowledge graph from a single markdown file."""
    try:
        raw = Path(filepath).read_text(encoding='utf-8', errors='replace')
    except Exception:
        return [], [], []

    fm = extract_frontmatter(raw)
    content = extract_content(raw)

    rel_path = filepath.replace('\\', '/')
    stem = Path(filepath).stem
    title = fm.get('title', stem)
    author = fm.get('author', None)
    source_url = fm.get('source', None)
    category = fm.get('category', None)
    tags = fm.get('tags', [])
    year = fm.get('year', None)

    # Normalize year
    if year:
        try:
            year_val = year
        except:
            year_val = year
    else:
        # Try to extract from filename
        ym = re.match(r'^(\d{4})\d{4}', Path(filepath).stem)
        year_val = ym.group(1) if ym else None

    nodes = []
    edges = []
    hyperedges = []

    # 1. Document node
    doc_id = make_node_id(rel_path, title[:30] if title else stem)
    label = title if title and len(title) < 80 else (title[:77] + '...' if title else stem[:80])

    nodes.append({
        "id": doc_id,
        "label": label,
        "file_type": "document",
        "source_file": rel_path,
        "source_location": None,
        "source_url": source_url,
        "captured_at": fm.get('import_date', None),
        "author": author,
        "contributor": None
    })

    # 2. Author node
    if author:
        author_id = f"author_{re.sub(r'[^\w]', '_', author)[:40]}"
        nodes.append({
            "id": author_id,
            "label": author,
            "file_type": "document",
            "source_file": rel_path,
            "source_location": None,
            "source_url": None,
            "captured_at": None,
            "author": None,
            "contributor": None
        })
        edges.append({
            "source": author_id,
            "target": doc_id,
            "relation": "authored",
            "confidence": "EXTRACTED",
            "confidence_score": 1.0,
            "source_file": rel_path,
            "source_location": None,
            "weight": 1.0
        })

    # 3. Category node
    if category:
        cat_id = f"category_{re.sub(r'[^\w]', '_', category)[:40]}"
        nodes.append({
            "id": cat_id,
            "label": category,
            "file_type": "document",
            "source_file": rel_path,
            "source_location": None,
            "source_url": None,
            "captured_at": None,
            "author": None,
            "contributor": None
        })
        edges.append({
            "source": doc_id,
            "target": cat_id,
            "relation": "belongs_to_category",
            "confidence": "EXTRACTED",
            "confidence_score": 1.0,
            "source_file": rel_path,
            "source_location": None,
            "weight": 1.0
        })

    # 4. Tag nodes
    if tags and isinstance(tags, list):
        for tag in tags:
            tag = tag.strip()
            if tag:
                tag_id = f"tag_{re.sub(r'[^\w]', '_', tag)[:40]}"
                nodes.append({
                    "id": tag_id,
                    "label": tag,
                    "file_type": "document",
                    "source_file": rel_path,
                    "source_location": None,
                    "source_url": None,
                    "captured_at": None,
                    "author": None,
                    "contributor": None
                })
                edges.append({
                    "source": doc_id,
                    "target": tag_id,
                    "relation": "tagged_with",
                    "confidence": "EXTRACTED",
                    "confidence_score": 1.0,
                    "source_file": rel_path,
                    "source_location": None,
                    "weight": 1.0
                })

    # 5. Year node
    if year_val:
        year_id = f"year_{year_val}"
        nodes.append({
            "id": year_id,
            "label": f"Year {year_val}",
            "file_type": "document",
            "source_file": rel_path,
            "source_location": None,
            "source_url": None,
            "captured_at": None,
            "author": None,
            "contributor": None
        })
        edges.append({
            "source": doc_id,
            "target": year_id,
            "relation": "published_in",
            "confidence": "EXTRACTED",
            "confidence_score": 1.0,
            "source_file": rel_path,
            "source_location": None,
            "weight": 1.0
        })

    # 6. Extract key concepts from content (Chinese NLP - basic keyword extraction)
    # Look for important Chinese phrases: 改革, 经济, 政策, 市场, etc.
    concept_patterns = [
        (r'(供给侧|结构性改革|改革开放|体制改革)', 'reform'),
        (r'(一带一路|丝绸之路|海上丝绸之路)', 'belt_and_road'),
        (r'(房地产市场|房价|楼市|房地产税)', 'real_estate'),
        (r'(股市|A股|股票市场|资本市场|注册制)', 'stock_market'),
        (r'(货币政策|降准|降息|人民币|汇率|外汇)', 'monetary_policy'),
        (r'(财政政策|减税|地方债|赤字)', 'fiscal_policy'),
        (r'(中美|中美贸易|中美关系|贸易战)', 'us_china_relations'),
        (r'(军工|国防|军队|军事)', 'military'),
        (r'(互联网|科技|人工智能|大数据|5G|芯片)', 'technology'),
        (r'(金融|银行|保险|券商|信托)', 'finance_sector'),
        (r'(国企|央企|国企改革|混改)', 'state_owned_enterprise'),
        (r'(民营企业|民营经济|企业家)', 'private_sector'),
        (r'(外交|国际关系|地缘政治)', 'international_relations'),
        (r'(能源|石油|天然气|新能源)', 'energy'),
        (r'(人口|老龄化|生育|人口政策)', 'demographics'),
        (r'(教育|医疗|社保|养老)', 'social_welfare'),
        (r'(疫情|新冠|防疫|公共卫生)', 'pandemic'),
        (r'(内需|消费|投资|出口|GDP|增长)', 'macroeconomy'),
        (r'(政治局|国务院|发改委|人民银行)', 'government_institutions'),
        (r'(共同富裕|扶贫|脱贫攻坚|乡村振兴)', 'common_prosperity'),
        (r'(碳中和|碳达峰|环保|绿色)', 'environment'),
        (r'(产业链|供应链|制造业|工业)', 'industry_chain'),
        (r'(东北|大湾区|长三角|区域发展)', 'regional_development'),
    ]

    concept_ids = []
    for pattern, relation_type in concept_patterns:
        matches = re.findall(pattern, content)
        if matches:
            # Deduplicate
            unique_matches = list(set(matches))
            for match in unique_matches[:3]:  # Max 3 per concept type per file
                concept_id = f"concept_{re.sub(r'[^\w]', '_', match)[:50]}"
                if concept_id not in [n['id'] for n in nodes]:
                    nodes.append({
                        "id": concept_id,
                        "label": match,
                        "file_type": "document",
                        "source_file": rel_path,
                        "source_location": None,
                        "source_url": None,
                        "captured_at": None,
                        "author": None,
                        "contributor": None
                    })
                edges.append({
                    "source": doc_id,
                    "target": concept_id,
                    "relation": "mentions",
                    "confidence": "EXTRACTED",
                    "confidence_score": 1.0,
                    "source_file": rel_path,
                    "source_location": None,
                    "weight": 0.8
                })
                concept_ids.append(concept_id)

    # 7. Extract year references and create edges between years (chronological)
    year_refs = re.findall(r'(1[89]\d{2}|20[0-2]\d)\s*年', content[:500])
    found_years = set(int(y) for y in year_refs if 1980 <= int(y) <= 2026)
    for y in found_years:
        if y != year_val:
            ref_year_id = f"year_{y}"
            # Don't create duplicate nodes - just edges
            edges.append({
                "source": doc_id,
                "target": ref_year_id,
                "relation": "references_year",
                "confidence": "EXTRACTED",
                "confidence_score": 0.9,
                "source_file": rel_path,
                "source_location": None,
                "weight": 0.5
            })

    # 8. Named entity extraction - Chinese names (2-3 chars surname+name)
    # Look for known political figures and institutions
    entity_patterns = [
        (r'(习近平|习总书记|习主席)', 'political_leader'),
        (r'(李克强|李总理)', 'political_leader'),
        (r'(特朗普|川普)', 'us_president'),
        (r'(拜登)', 'us_president'),
        (r'(普京)', 'russia_president'),
        (r'(刘鹤|易纲|周小川|郭树清)', 'economic_official'),
        (r'(王毅|杨洁篪)', 'diplomatic_official'),
    ]

    for pattern, rel_type in entity_patterns:
        matches = re.findall(pattern, content)
        if matches:
            unique_matches = list(set(matches))
            for match in unique_matches[:2]:
                entity_id = f"entity_{re.sub(r'[^\w]', '_', match)[:40]}"
                if entity_id not in [n['id'] for n in nodes]:
                    nodes.append({
                        "id": entity_id,
                        "label": match,
                        "file_type": "document",
                        "source_file": rel_path,
                        "source_location": None,
                        "source_url": None,
                        "captured_at": None,
                        "author": None,
                        "contributor": None
                    })
                edges.append({
                    "source": doc_id,
                    "target": entity_id,
                    "relation": "mentions_entity",
                    "confidence": "EXTRACTED",
                    "confidence_score": 1.0,
                    "source_file": rel_path,
                    "source_location": None,
                    "weight": 0.7
                })

    return nodes, edges, hyperedges


def process_batch(batch_index):
    """Process a single batch and save results."""
    batches_file = Path('D:/1052-OS/.graphify_batches_zt.json')
    batches = json.loads(batches_file.read_text(encoding='utf-8'))

    if batch_index >= len(batches):
        print(f"ERROR: batch_index {batch_index} out of range (max {len(batches)-1})")
        return

    batch = batches[batch_index]
    print(f"Processing batch {batch_index+1}/{len(batches)} ({len(batch)} files)")

    all_nodes = []
    all_edges = []
    all_hyperedges = []

    for i, filepath in enumerate(batch):
        try:
            nodes, edges, hyperedges = extract_from_file(filepath)
            all_nodes.extend(nodes)
            all_edges.extend(edges)
            all_hyperedges.extend(hyperedges)
        except Exception as e:
            print(f"  Error processing {filepath}: {e}")

        if (i + 1) % 5 == 0:
            print(f"  {i+1}/{len(batch)} files done")

    # Deduplicate nodes by ID
    seen_nodes = {}
    for node in all_nodes:
        nid = node['id']
        if nid not in seen_nodes:
            seen_nodes[nid] = node

    result = {
        "nodes": list(seen_nodes.values()),
        "edges": all_edges,
        "hyperedges": all_hyperedges,
        "input_tokens": 0,
        "output_tokens": 0
    }

    # Save chunk
    out_dir = Path('D:/1052-OS/graphify-out')
    out_dir.mkdir(exist_ok=True)
    chunk_file = out_dir / f'extract_raw_zt_chunk{batch_index:04d}.json'
    chunk_file.write_text(json.dumps(result, ensure_ascii=False, indent=2), encoding='utf-8')

    # Save cache
    try:
        from graphify.cache import save_semantic_cache
        save_semantic_cache(result['nodes'], result['edges'], result['hyperedges'])
    except Exception as e:
        print(f"  Warning: cache save failed: {e}")

    print(f"Chunk {batch_index}: {len(result['nodes'])} nodes, {len(result['edges'])} edges, saved to {chunk_file}")
    return result

if __name__ == '__main__':
    batch_idx = int(sys.argv[1])
    process_batch(batch_idx)
