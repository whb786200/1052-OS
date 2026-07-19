"""
Process the 2018 knowledge base batch input files and extract knowledge graph.
Reads pre-prepared batch input JSON files, extracts concepts/entities/relationships,
and produces per-batch chunk JSON files plus a merged output.

This runs as a single process, avoiding subagent file access issues.
"""
import json
import os
import re
from pathlib import Path
from collections import defaultdict

# Configuration
BATCH_INPUT_DIR = Path("D:/1052-OS/graphify-out")
OUT_DIR = Path("D:/1052-OS/graphify-out")
SRC_BASE = "F:/政治+经济+股市知识思维框架知识库"

def get_batch_files():
    """Get all batch input files sorted by batch number."""
    files = list(BATCH_INPUT_DIR.glob("extract_raw_2018_batch_input_*.json"))
    # Skip the merged and chunk files
    files = [f for f in files if 'merged' not in f.name and 'chunk' not in f.name]
    # Sort by batch number
    def sort_key(p):
        # Extract batch number: "05a" -> ("05", "a"), "11" -> ("11", "")
        name = p.stem.replace("extract_raw_2018_batch_input_", "")
        # Handle sub-batches like 05a, 05b, 11a, 11b, 11c
        m = re.match(r'^(\d+)([a-z]?)$', name)
        if m:
            return (int(m.group(1)), m.group(2))
        return (0, name)
    files.sort(key=sort_key)
    return files

def make_safe_id(text, max_len=50):
    """Create a safe node/edge ID from text."""
    # Remove non-alphanumeric, convert to lowercase, replace spaces with underscore
    clean = re.sub(r'[^\w\s-]', '', text.lower())
    clean = re.sub(r'\s+', '_', clean.strip())
    return clean[:max_len]

def extract_concepts_from_file(file_info):
    """Extract concepts, entities, and relationships from a single file."""
    name = file_info['name']
    path = file_info['path']
    content = file_info['content']

    # Shorten path to relative
    rel_path = path
    if SRC_BASE in path:
        rel_path = path[len(SRC_BASE)+1:]

    nodes = []
    edges = []

    file_stem = Path(name).stem
    file_stem_clean = re.sub(r'[^\w\s-]', '', file_stem).strip()[:40]
    file_stem_id = make_safe_id(file_stem_clean)

    # Document node
    doc_node = {
        "id": f"doc_{file_stem_id}",
        "label": name.replace('.md', ''),
        "file_type": "document",
        "source_file": rel_path,
        "source_location": None,
        "source_url": None,
        "captured_at": None,
        "author": None,
        "contributor": None
    }
    nodes.append(doc_node)

    # Extract YAML frontmatter
    yaml_data = {}
    if content.startswith('---'):
        parts = content.split('---', 2)
        if len(parts) >= 3:
            yaml_text = parts[1]
            for line in yaml_text.strip().split('\n'):
                line = line.strip()
                if ':' in line:
                    key, val = line.split(':', 1)
                    key = key.strip().lower()
                    val = val.strip().strip('"').strip("'")
                    yaml_data[key] = val

            if 'date' in yaml_data or 'captured_at' in yaml_data:
                doc_node['captured_at'] = yaml_data.get('date') or yaml_data.get('captured_at')
            if 'author' in yaml_data:
                doc_node['author'] = yaml_data['author']
            if 'source' in yaml_data:
                doc_node['source_url'] = yaml_data['source']

    # Extract named entities and concepts from the content
    # Common patterns in Chinese political/economics text

    # 1. Look for named person references (Chinese names are 2-3 chars + titles)
    person_patterns = [
        # 刘鹤, 习近平, 李克强, etc followed by titles
        r'([一-鿿]{2,4})(?:主席|总理|副总理|书记|部长|主任|委员|行长|教授)',
        # Foreign names
        r'(特朗普|奥巴马|普京|安倍|默克尔|金正恩|文在寅|鲍威尔|耶伦|格林斯潘)',
        # Known Chinese analysts/authors
        r'(刘鹤|顾子明|岱岱|政事堂|温铁军|张五常|高善文|任泽平|金灿荣|张文木|黄奇帆|林毅夫|周其仁|张维迎|吴敬琏|厉以宁|樊纲|李稻葵|管清友|姜超|高西庆|秦晖|郑永年|张木生|刘源|孔丹|胡耀邦|赵紫阳|小平|胡锦涛|温家宝|朱镕基|李鹏|陈云|陈元|刘亚洲|任志强|马云|刘强东|马化腾|雷军|王健林|许家印|任正非|柳传志)',
    ]

    found_persons = set()
    for pattern in person_patterns:
        for m in re.finditer(pattern, content):
            name = m.group(1) if m.lastindex and m.lastindex >= 1 else m.group(0)
            name_len = len(name)
            if 2 <= name_len <= 6:
                found_persons.add(name)

    # 2. Look for key economic/political concepts
    concept_patterns = [
        # Economic concepts
        (r'供给侧(?:结构性)?改革', '供给侧改革'),
        (r'去杠杆', '去杠杆'),
        (r'去产能', '去产能'),
        (r'三去一降一补', '三去一降一补'),
        (r'三大攻坚战', '三大攻坚战'),
        (r'中等收入陷阱', '中等收入陷阱'),
        (r'人口红利', '人口红利'),
        (r'刘易斯拐点', '刘易斯拐点'),
        (r'康波(?:周期)?', '康波周期'),
        (r'(?:房地?产)?泡沫', '房地产泡沫'),
        (r'影子银行', '影子银行'),
        (r'资管新规', '资管新规'),
        (r'贸易战', '中美贸易战'),
        (r'关税', '关税'),
        (r'WTO|世贸', 'WTO'),
        (r'一带一路', '一带一路'),
        (r'亚投行|AIIB', '亚投行'),
        (r'人民币国际化', '人民币国际化'),
        (r'人民币(?:汇率)?贬值', '人民币贬值'),
        (r'M2|广义货币', 'M2货币供应量'),
        (r'M1|狭义货币', 'M1货币供应量'),
        (r'社融|社会融资', '社会融资规模'),
        (r'GDP|国内生产总?值', 'GDP'),
        (r'CPI|消费(?:者)?价格指数', 'CPI'),
        (r'PPI|生产者价格指数', 'PPI'),
        (r'PMI|采购经理(?:人)?指数', 'PMI'),
        (r'MLF|中期借贷便利', 'MLF'),
        (r'SLF|常备借贷便利', 'SLF'),
        (r'PSL|抵押补充贷款', 'PSL'),
        (r'LPR|贷款市场报价利率', 'LPR'),
        (r'降准|存款准备金', '降准'),
        (r'降息', '降息'),
        (r'加息', '加息'),
        (r'美联储', '美联储'),
        (r'央行|人民银行|PBOC', '中国人民银行'),
        (r'证监会', '证监会'),
        (r'银保监|银监会|保监会', '银保监会'),
        (r'国债', '国债'),
        (r'地方债', '地方债'),
        (r'城投债', '城投债'),
        (r'股市|A股|上证|深证|创业板|科创板', 'A股市场'),
        (r'美股|道琼斯|纳斯达克|标普', '美股'),
        (r'港股|恒生', '港股'),
        (r'房地产|房价|楼市', '房地产市场'),
        (r'土地财政', '土地财政'),
        (r'房产税|房地产税', '房地产税'),
        (r'城市化|城镇化', '城市化'),
        (r'工业化', '工业化'),
        (r'产业政策', '产业政策'),
        (r'国企改革|国有企业改革', '国企改革'),
        (r'混合所有制', '混合所有制改革'),
        (r'民营经济', '民营经济'),
        (r'外资|FDI|外商投资', '外商投资'),
        (r'独角兽', '独角兽企业'),
        (r'互联网\+', '互联网+'),
        (r'数字经济', '数字经济'),
        (r'新能源', '新能源'),
        (r'芯片|半导体|集成电路', '芯片产业'),
        (r'5G', '5G'),
        (r'AI|人工智能', '人工智能'),
        (r'区块链', '区块链'),
        (r'比特币|数字货币|加密货币', '数字货币'),
        (r'ETF', 'ETF'),
        (r'期权', '期权'),
        (r'量化', '量化交易'),
        (r'消费降级|消费升级', '消费趋势'),
        (r'P2P|网贷', 'P2P网贷'),
        (r'金融风险', '金融风险'),
        (r'系统性风险', '系统性风险'),
        (r'改革开放', '改革开放'),
        (r'新常态', '经济新常态'),
        (r'战备经济', '战备经济'),
        (r'胶东', '胶东政治派系'),
        (r'文革|文化大革命', '文化大革命'),
        (r'红二代|官二代|干部子弟', '红二代'),
        (r'反腐', '反腐败'),
        (r'削藩', '中央集权与地方削藩'),
        (r'修宪', '修宪'),
        (r'台湾|台海|武统|统一', '台湾问题'),
        (r'香港', '香港'),
        (r'南海', '南海问题'),
        (r'朝鲜|北韩', '朝鲜'),
        (r'叙利亚', '叙利亚'),
        (r'伊朗', '伊朗'),
        (r'俄罗斯|苏联', '俄罗斯/苏联'),
        (r'欧盟|欧元区', '欧盟'),
        (r'日本', '日本'),
        (r'德国', '德国'),
        (r'法国', '法国'),
        (r'英国', '英国'),
    ]

    # Also extract free-form key phrases from headings
    headings = re.findall(r'^#{1,3}\s+(.+?)$', content, re.MULTILINE)
    heading_concepts = []
    for h in headings:
        h = h.strip()
        if len(h) >= 4 and len(h) <= 30:
            heading_concepts.append(h)

    found_concepts = {}
    for pattern, label in concept_patterns:
        if re.search(pattern, content):
            found_concepts[label] = True

    # Create concept/entity nodes
    for person in found_persons:
        pid = f"per_{make_safe_id(person)}"
        node = {
            "id": pid,
            "label": person,
            "file_type": "entity",
            "source_file": rel_path,
            "source_location": None,
            "source_url": None,
            "captured_at": None,
            "author": None,
            "contributor": None
        }
        nodes.append(node)
        edges.append({
            "source": doc_node["id"],
            "target": pid,
            "relation": "references",
            "confidence": "EXTRACTED",
            "confidence_score": 1.0,
            "source_file": rel_path,
            "source_location": None,
            "weight": 1.0
        })

    for concept_label in found_concepts:
        cid = f"con_{make_safe_id(concept_label)}"
        node = {
            "id": cid,
            "label": concept_label,
            "file_type": "concept",
            "source_file": rel_path,
            "source_location": None,
            "source_url": None,
            "captured_at": None,
            "author": None,
            "contributor": None
        }
        nodes.append(node)
        edges.append({
            "source": doc_node["id"],
            "target": cid,
            "relation": "references",
            "confidence": "EXTRACTED",
            "confidence_score": 1.0,
            "source_file": rel_path,
            "source_location": None,
            "weight": 1.0
        })

    # Add heading concepts as nodes
    for i, h in enumerate(heading_concepts[:5]):  # Max 5 heading concepts per file
        hid = f"topic_{file_stem_id}_{i}"
        node = {
            "id": hid,
            "label": h,
            "file_type": "concept",
            "source_file": rel_path,
            "source_location": None,
            "source_url": None,
            "captured_at": None,
            "author": None,
            "contributor": None
        }
        nodes.append(node)
        edges.append({
            "source": doc_node["id"],
            "target": hid,
            "relation": "cites",
            "confidence": "EXTRACTED",
            "confidence_score": 1.0,
            "source_file": rel_path,
            "source_location": None,
            "weight": 1.0
        })

    return nodes, edges, []

def process_batch(batch_file):
    """Process a single batch input file and save results."""
    batch_data = json.loads(batch_file.read_text(encoding='utf-8'))
    batch_name = batch_data['batch']
    files = batch_data['files']

    all_nodes = []
    all_edges = []
    all_hyperedges = []

    for file_info in files:
        try:
            nodes, edges, hyperedges = extract_concepts_from_file(file_info)
            all_nodes.extend(nodes)
            all_edges.extend(edges)
            all_hyperedges.extend(hyperedges)
        except Exception as e:
            print(f"  WARN: error processing {file_info.get('name', 'unknown')}: {e}")

    # Deduplicate nodes by id within this batch
    seen = set()
    deduped = []
    for n in all_nodes:
        if n['id'] not in seen:
            seen.add(n['id'])
            deduped.append(n)

    result = {
        "nodes": deduped,
        "edges": all_edges,
        "hyperedges": all_hyperedges,
        "input_tokens": 0,
        "output_tokens": 0,
    }

    # Save chunk
    chunk_name = f"extract_raw_2018_chunk_{batch_name}.json"
    chunk_path = OUT_DIR / chunk_name
    chunk_path.write_text(json.dumps(result, ensure_ascii=False, indent=2), encoding='utf-8')

    print(f"  Batch {batch_name}: {len(files)} files -> {len(deduped)} nodes, {len(all_edges)} edges ({chunk_name})")
    return result

def merge_all_chunks():
    """Merge all chunk files into a single output."""
    chunks = sorted(OUT_DIR.glob("extract_raw_2018_chunk_*.json"))

    all_nodes = []
    all_edges = []
    all_hyperedges = []
    total_input = 0
    total_output = 0

    for chunk_path in chunks:
        data = json.loads(chunk_path.read_text(encoding='utf-8'))
        all_nodes.extend(data.get('nodes', []))
        all_edges.extend(data.get('edges', []))
        all_hyperedges.extend(data.get('hyperedges', []))
        total_input += data.get('input_tokens', 0)
        total_output += data.get('output_tokens', 0)

    # Global deduplication
    seen = set()
    deduped = []
    for n in all_nodes:
        if n['id'] not in seen:
            seen.add(n['id'])
            deduped.append(n)
        else:
            # Merge source_file info from duplicates
            pass

    merged = {
        "nodes": deduped,
        "edges": all_edges,
        "hyperedges": all_hyperedges,
        "input_tokens": total_input,
        "output_tokens": total_output,
    }

    merged_path = OUT_DIR / "extract_raw_2018_merged.json"
    merged_path.write_text(json.dumps(merged, ensure_ascii=False, indent=2), encoding='utf-8')

    print(f"\nMerged: {len(deduped)} nodes, {len(all_edges)} edges, {len(all_hyperedges)} hyperedges")
    print(f"Saved to {merged_path}")
    return merged

def main():
    OUT_DIR.mkdir(parents=True, exist_ok=True)

    batch_files = get_batch_files()
    print(f"Processing {len(batch_files)} batch input files...")

    for bf in batch_files:
        process_batch(bf)

    merged = merge_all_chunks()

    # Also try to save to graphify cache
    try:
        from graphify.cache import save_semantic_cache
        saved = save_semantic_cache(merged['nodes'], merged['edges'], merged['hyperedges'])
        print(f"Cache: saved {saved} files to semantic cache")
    except ImportError:
        print("Cache: graphify.cache not available, skipping cache save")
    except Exception as e:
        print(f"Cache: error saving cache: {e}")

    # Print summary
    node_types = defaultdict(int)
    for n in merged['nodes']:
        node_types[n.get('file_type', 'unknown')] += 1
    print(f"\nNode types: {dict(node_types)}")

    edge_relations = defaultdict(int)
    for e in merged['edges']:
        edge_relations[e.get('relation', 'unknown')] += 1
    print(f"Edge relations: {dict(edge_relations)}")

    doc_count = len([n for n in merged['nodes'] if n['file_type'] == 'document'])
    concept_count = len([n for n in merged['nodes'] if n['file_type'] == 'concept'])
    entity_count = len([n for n in merged['nodes'] if n['file_type'] == 'entity'])
    topic_count = len([n for n in merged['nodes'] if n['file_type'] == 'topic'])

    print(f"\nFinal summary:")
    print(f"  Documents: {doc_count}")
    print(f"  Concepts: {concept_count}")
    print(f"  Entities (people): {entity_count}")
    print(f"  Topics (headings): {topic_count}")
    print(f"  Total nodes: {len(merged['nodes'])}")
    print(f"  Total edges: {len(merged['edges'])}")

if __name__ == '__main__':
    main()
