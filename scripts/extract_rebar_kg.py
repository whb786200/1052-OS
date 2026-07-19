#!/usr/bin/env python3
"""
Extract text from PDF and PPTX files and build knowledge graph
Accepts file paths as command line arguments
"""
import subprocess
import sys
import json
import re
from pathlib import Path
from typing import List, Dict
import xml.etree.ElementTree as ET

def extract_text_from_pdf(pdf_path: str) -> str:
    """Extract text from PDF using pdftotext"""
    try:
        result = subprocess.run(
            ['pdftotext', pdf_path, '-'],
            capture_output=True,
            timeout=60
        )
        # Try to decode with utf-8, fallback to gbk, then ignore errors
        try:
            return result.stdout.decode('utf-8')
        except UnicodeDecodeError:
            try:
                return result.stdout.decode('gbk')
            except UnicodeDecodeError:
                return result.stdout.decode('utf-8', errors='ignore')
    except Exception as e:
        print(f"Error extracting text from {pdf_path}: {e}", file=sys.stderr)
        return ""

def extract_text_from_pptx(pptx_path: str) -> str:
    """Extract text from PPTX by parsing XML"""
    try:
        import zipfile

        with zipfile.ZipFile(pptx_path, 'r') as zip_ref:
            text_parts = []
            for file in zip_ref.namelist():
                if 'ppt/slides/slide' in file and file.endswith('.xml'):
                    with zip_ref.open(file) as xml_file:
                        tree = ET.parse(xml_file)
                        root = tree.getroot()
                        for elem in root.iter():
                            if elem.tag == '{http://schemas.openxmlformats.org/drawingml/2006/main}t':
                                if elem.text:
                                    text_parts.append(elem.text)
            return '\n'.join(text_parts)
    except Exception as e:
        print(f"Error extracting text from {pptx_path}: {e}", file=sys.stderr)
        return ""

def extract_text(file_path: str) -> str:
    """Extract text based on file type"""
    if file_path.lower().endswith('.pdf'):
        return extract_text_from_pdf(file_path)
    elif file_path.lower().endswith('.pptx'):
        return extract_text_from_pptx(file_path)
    else:
        return ""

def extract_key_concepts(text: str, source_file: str) -> List[Dict]:
    """Extract key concepts and entities from text"""
    concepts = []

    concept_patterns = [
        # Companies/Organizations
        (r'(中建[一二三四五六七八九]局|中建科工|中建新疆|中建八局|中南集团|名企)', 'company'),
        # Technologies/Methods
        (r'(钢筋优化|钢筋翻样|钢筋精算|钢筋放样|双优化|不平衡报价|设计优化|施工优化|技术创效|降本创效|精益管控)', 'technology'),
        # Documents/Standards
        (r'(G101|22G101|11G101|16G101|规范|图集|标准|手册|指导|策划)', 'standard'),
        # Structural elements
        (r'(梁|柱|板|墙|基础|筏板|框架结构|剪力墙|钢结构|钢管柱|环梁|节点|锚固|搭接)', 'structure'),
        # Steel grades
        (r'(HRB400|HRB500|HPB300|CRB|带E钢筋|抗震钢筋)', 'steel_grade'),
        # Optimization techniques
        (r'(余料利用|废料利用|定尺加工|现场加工|集中加工|BIM|翻样|下料|配料)', 'technique'),
        # Cost/benefit
        (r'(创效|降本|成本控制|节约|损耗率|损耗|经济性|效益|盈利)', 'economic'),
        # Process/Management
        (r'(施工管理|过程管控|规范化|标准化|信息化|数字化|审图|深化设计|技术交底)', 'management'),
        # Quality/Safety
        (r'(质量|安全|验收|检测|试验|检验|合规|合规优化)', 'quality'),
    ]

    found_concepts = set()
    for pattern, concept_type in concept_patterns:
        matches = re.finditer(pattern, text)
        for match in matches:
            concept = match.group(0)
            if concept not in found_concepts:
                found_concepts.add(concept)
                concepts.append({
                    'text': concept,
                    'type': concept_type,
                    'source_file': source_file
                })

    return concepts

def find_relationships(concepts: List[Dict], source_file: str) -> List[Dict]:
    """Find relationships based on concept co-occurrence in the same file"""
    relationships = []

    # Group concepts by type
    by_type = {}
    for concept in concepts:
        ctype = concept['type']
        if ctype not in by_type:
            by_type[ctype] = []
        by_type[ctype].append(concept)

    # Create relationships between different types with confidence scores
    relation_rules = [
        ('company', 'technology', 'implements', 0.8),
        ('technology', 'standard', 'references', 0.7),
        ('technology', 'technique', 'uses', 0.75),
        ('technology', 'economic', 'achieves', 0.6),
        ('management', 'technology', 'applies', 0.7),
        ('structure', 'technology', 'applied_to', 0.7),
        ('technology', 'structure', 'optimizes', 0.7),
    ]

    for type1, type2, relation, confidence in relation_rules:
        if type1 in by_type and type2 in by_type:
            for c1 in by_type[type1]:
                for c2 in by_type[type2]:
                    relationships.append({
                        'source': c1['text'],
                        'target': c2['text'],
                        'relation': relation,
                        'confidence': 'INFERRED',
                        'confidence_score': confidence,
                        'source_file': source_file
                    })

    return relationships

def process_file(file_path: str) -> Dict:
    """Process a single file and extract graph data"""
    print(f"Processing {file_path}...", file=sys.stderr)

    text = extract_text(file_path)
    if not text:
        print(f"  No text extracted", file=sys.stderr)
        return {'nodes': [], 'edges': []}

    print(f"  Extracted {len(text)} characters", file=sys.stderr)

    concepts = extract_key_concepts(text, file_path)
    print(f"  Found {len(concepts)} concepts", file=sys.stderr)

    relationships = find_relationships(concepts, file_path)

    # Convert to graph format
    nodes = []
    edges = []

    for concept in concepts:
        # Create node ID from concept text
        node_id = f"{concept['text']}"
        node_id = re.sub(r'[^a-zA-Z0-9_一-鿿]', '_', node_id)

        nodes.append({
            'id': node_id,
            'label': concept['text'],
            'type': concept['type'],
            'file_type': 'pdf' if file_path.lower().endswith('.pdf') else 'pptx',
            'source_file': file_path
        })

    # Create a mapping from text to node_id
    text_to_id = {}
    for node in nodes:
        text_to_id[node['label']] = node['id']

    # Create edges
    for rel in relationships:
        if rel['source'] in text_to_id and rel['target'] in text_to_id:
            edges.append({
                'source': text_to_id[rel['source']],
                'target': text_to_id[rel['target']],
                'relation': rel['relation'],
                'confidence': rel['confidence'],
                'confidence_score': rel['confidence_score'],
                'source_file': rel['source_file']
            })

    return {'nodes': nodes, 'edges': edges}

def main():
    if len(sys.argv) < 2:
        print("Usage: python extract_rebar_kg.py <file1> [file2] ...", file=sys.stderr)
        sys.exit(1)

    file_paths = sys.argv[1:]

    all_nodes = []
    all_edges = []

    for file_path in file_paths:
        result = process_file(file_path)
        all_nodes.extend(result['nodes'])
        all_edges.extend(result['edges'])

    # Deduplicate nodes by id
    seen_nodes = {}
    for node in all_nodes:
        if node['id'] not in seen_nodes:
            seen_nodes[node['id']] = node

    # Deduplicate edges
    seen_edges = set()
    unique_edges = []
    for edge in all_edges:
        edge_key = (edge['source'], edge['target'], edge['relation'])
        if edge_key not in seen_edges:
            seen_edges.add(edge_key)
            unique_edges.append(edge)

    graph = {
        'nodes': list(seen_nodes.values()),
        'edges': unique_edges,
        'hyperedges': [],
        'input_tokens': 0,
        'output_tokens': 0
    }

    output_path = Path('/d/1052-OS/graphify-out/rebars_kg.json')
    output_path.parent.mkdir(parents=True, exist_ok=True)

    with open(output_path, 'w', encoding='utf-8') as f:
        json.dump(graph, f, ensure_ascii=False, indent=2)

    print(f"\nKnowledge graph saved to {output_path}", file=sys.stderr)
    print(f"Total nodes: {len(graph['nodes'])}", file=sys.stderr)
    print(f"Total edges: {len(graph['edges'])}", file=sys.stderr)

    # Also print to stdout
    print(json.dumps(graph, ensure_ascii=False))

if __name__ == '__main__':
    main()
