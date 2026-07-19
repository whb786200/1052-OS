"""
IMA知识库 → Markdown + 图床 转化管线
====================================
输入: F:\IMA知识库上传\ （各类工程建筑资料）
输出: F:\IMA知识库-MD\ （结构化 Markdown + 图床）

工作流:
  1. 扫描源目录，按分类文件夹分批处理
  2. DOCX/PPTX → Pandoc 转 MD，自动提取内嵌图片
  3. PDF → 文字型用 Pandoc，扫描型跳过（需 OCR 单独处理）
  4. 图片统一存入 image-bed/ 目录（图床）
  5. MD 中引用路径指向图床
  6. 生成完整的 图片↔文字 索引
"""

import os
import sys
import json
import subprocess
import shutil
import re
from pathlib import Path
from datetime import datetime

# ============================================================
# 配置
# ============================================================
SOURCE_ROOT = Path(r"F:\IMA知识库上传")
OUTPUT_ROOT = Path(r"F:\IMA知识库-MD")
IMAGE_BED_DIR = OUTPUT_ROOT / "image-bed"  # 图床根目录
INDEX_FILE = OUTPUT_ROOT / "image-link-index.json"

# Pandoc 路径（WinGet 安装）
PANDOC = r"C:\Users\19586\AppData\Local\Microsoft\WinGet\Packages\JohnMacFarlane.Pandoc_Microsoft.Winget.Source_8wekyb3d8bbwe\pandoc-3.9.0.2\pandoc.exe"

# 跳过这些文件/目录
SKIP_PATTERNS = [
    r'\.zip$', r'\.rar$', r'\.7z$', r'\.mp4$', r'\.mov$', r'\.avi$',
    r'各类软件', r'\.git',
]

# 支持转换的扩展名
CONVERT_EXTS = {'.docx', '.doc', '.pptx', '.ppt', '.pdf'}

# ============================================================
# 统计
# ============================================================
stats = {
    'total_docs': 0,
    'converted': 0,
    'skipped': 0,
    'failed': 0,
    'images_extracted': 0,
}


def should_skip(name: str) -> bool:
    for p in SKIP_PATTERNS:
        if re.search(p, name, re.IGNORECASE):
            return True
    return False


def ensure_dir(d: Path):
    d.mkdir(parents=True, exist_ok=True)


def get_category_name(category_path: Path) -> str:
    """获取分类名（目录名）"""
    return category_path.name


def convert_with_pandoc(file_path: Path, output_md: Path, image_dir: Path) -> bool:
    """
    用 Pandoc 转换文件为 Markdown，图片提取到 image_dir。
    返回 True 表示成功。
    """
    ext = file_path.suffix.lower()

    # PDF 用 pandoc 的原生 reader（仅文字型 PDF 有效）
    # DOCX/PPTX 直接用 pandoc
    ensure_dir(image_dir)

    cmd = [
        PANDOC,
        str(file_path),
        '-f', 'docx' if ext in ('.docx', '.doc') else 'pptx' if ext in ('.pptx', '.ppt') else 'pdf',
        '-t', 'markdown',
        '--extract-media', str(image_dir),
        '-o', str(output_md),
        '--wrap', 'none',
    ]

    try:
        result = subprocess.run(cmd, capture_output=True, text=True, timeout=120)
        if result.returncode != 0:
            # stderr 可能只是警告，检查输出文件是否存在
            if not output_md.exists() or output_md.stat().st_size == 0:
                print(f"    ⚠️  Pandoc 失败: {result.stderr[:200]}")
                return False
        return True
    except subprocess.TimeoutExpired:
        print(f"    ⚠️  超时: {file_path.name}")
        return False
    except Exception as e:
        print(f"    ⚠️  错误: {e}")
        return False


def organize_images(image_dir: Path, doc_stem: str, category_name: str) -> dict:
    """
    将 pandoc 提取的图片整理到 image-bed，返回 {old_name: new_rel_path} 映射。
    Pandoc --extract-media 会把图片放到 image_dir/media/ 下。
    我们将其复制到 image-bed/{category}/{doc_stem}/ 下。
    """
    media_dir = image_dir / 'media'
    if not media_dir.exists():
        return {}

    target_dir = IMAGE_BED_DIR / category_name / doc_stem
    ensure_dir(target_dir)

    mapping = {}
    for img_file in sorted(media_dir.iterdir()):
        if img_file.is_file() and img_file.suffix.lower() in ('.png', '.jpg', '.jpeg', '.gif', '.bmp', '.webp'):
            # 保持原名，冲突时加序号
            target = target_dir / img_file.name
            if target.exists():
                stem = target.stem
                suffix = target.suffix
                counter = 1
                while target.exists():
                    target = target_dir / f"{stem}_{counter}{suffix}"
                    counter += 1

            shutil.copy2(img_file, target)
            stats['images_extracted'] += 1

            # 记录旧名→新路径映射（相对 image-bed 的路径）
            rel_path = f"image-bed/{category_name}/{doc_stem}/{target.name}"
            mapping[img_file.name] = rel_path

    return mapping


def rewrite_md_links(output_md: Path, image_mapping: dict):
    """重写 MD 中的图片链接，指向 image-bed 路径"""
    if not image_mapping:
        return

    content = output_md.read_text(encoding='utf-8', errors='replace')

    for old_name, new_rel_path in image_mapping.items():
        # 替换 Pandoc 生成的图片引用: ![alt](media/xxx.png)
        # 也处理可能的路径前缀
        old_patterns = [
            f'media/{old_name}',
            f'./media/{old_name}',
            f'../media/{old_name}',
            old_name,
        ]
        for pattern in old_patterns:
            # 只替换图片 markdown 语法中的路径
            content = content.replace(f']({pattern})', f']({new_rel_path})')
            content = content.replace(f'\\]({pattern})', f'\\]({new_rel_path})')

    output_md.write_text(content, encoding='utf-8')


def build_image_index(category_name: str, doc_stem: str, output_md: Path, image_mapping: dict) -> list:
    """
    构建图片↔文档映射索引。
    分析 MD 文件中图片出现的上下文（前后文本），记录映射关系。
    """
    entries = []
    if not image_mapping:
        return entries

    content = output_md.read_text(encoding='utf-8', errors='replace')
    lines = content.split('\n')

    for i, line in enumerate(lines):
        # 查找图片引用行: ![alt](path)
        img_match = re.match(r'!\[(.*?)\]\((.+?)\)', line)
        if img_match:
            alt_text = img_match.group(1)
            img_path = img_match.group(2)

            # 提取上下文（前后各 2 行非空行）
            context_before = []
            context_after = []
            for j in range(i-1, max(i-3, -1), -1):
                if j >= 0 and lines[j].strip():
                    context_before.insert(0, lines[j].strip()[:100])
            for j in range(i+1, min(i+3, len(lines))):
                if lines[j].strip():
                    context_after.append(lines[j].strip()[:100])

            entry = {
                'image_path': img_path,
                'alt_text': alt_text,
                'doc_file': str(output_md.relative_to(OUTPUT_ROOT)),
                'category': category_name,
                'context_before': context_before,
                'context_after': context_after,
                'line_number': i + 1,
            }
            entries.append(entry)

    return entries


def process_category(category_path: Path):
    """处理一个分类目录"""
    category_name = get_category_name(category_path)
    print(f"\n{'='*60}")
    print(f"📂 分类: {category_name}")
    print(f"{'='*60}")

    cat_output_dir = OUTPUT_ROOT / category_name
    ensure_dir(cat_output_dir)

    # 收集该分类下所有可转换的文件
    all_files = []
    for ext in CONVERT_EXTS:
        all_files.extend(category_path.rglob(f'*{ext}'))

    # 排除压缩包内的文件
    all_files = [f for f in all_files if not any(
        re.search(r'\.(zip|rar|7z)\b', str(p.relative_to(category_path)), re.IGNORECASE)
        for p in [f]
    )]

    if not all_files:
        print("  该分类下没有可转换的文档")
        return

    print(f"  找到 {len(all_files)} 个文档")

    # 创建分类级的索引 MD
    cat_index_lines = [f"# {category_name}\n", f"\n> 转化时间: {datetime.now().strftime('%Y-%m-%d %H:%M')}\n", f"> 来源: {category_path}\n", "\n---\n"]

    category_image_entries = []

    for i, file_path in enumerate(all_files):
        stats['total_docs'] += 1
        doc_stem = file_path.stem
        # 清理文件名中的非法字符
        safe_stem = re.sub(r'[<>:"/\\|?*]', '_', doc_stem)

        print(f"  [{i+1}/{len(all_files)}] {safe_stem}...", end=' ')

        # 输出路径
        output_md = cat_output_dir / f"{safe_stem}.md"
        image_dir = cat_output_dir / f"{safe_stem}_pandoc"

        # 跳过已转换的
        if output_md.exists() and output_md.stat().st_size > 0:
            print("⏭️  已存在")
            stats['skipped'] += 1
            # 即使跳过也重建索引
            if image_dir.exists():
                mapping = organize_images(image_dir, safe_stem, category_name)
                rewrite_md_links(output_md, mapping)
                entries = build_image_index(category_name, safe_stem, output_md, mapping)
                category_image_entries.extend(entries)
            continue

        # 转换
        success = convert_with_pandoc(file_path, output_md, image_dir)

        if not success or not output_md.exists():
            print("❌ 失败")
            stats['failed'] += 1
            continue

        stats['converted'] += 1

        # 整理图片到图床
        mapping = organize_images(image_dir, safe_stem, category_name)

        # 重写 MD 链接
        rewrite_md_links(output_md, mapping)

        # 构建索引
        entries = build_image_index(category_name, safe_stem, output_md, mapping)
        category_image_entries.extend(entries)

        # 添加到分类索引
        img_count = len(mapping)
        img_badge = f" 🖼️{img_count}" if img_count else ""
        cat_index_lines.append(f"- [{safe_stem}]({safe_stem}.md){img_badge}")

        print(f"✅{img_badge}")

        # 清理临时 pandoc 目录
        if image_dir.exists():
            shutil.rmtree(image_dir, ignore_errors=True)

    # 写分类索引
    if len(cat_index_lines) > 3:  # 至少有一个文档
        # 统计
        cat_index_lines.extend([
            "\n---\n",
            f"**总计:** {len(all_files)} 个文档 | "
            f"已转换: {stats['converted']} | "
            f"图片: {len(category_image_entries)} 张\n"
        ])
        with open(cat_output_dir / 'index.md', 'w', encoding='utf-8') as f:
            f.write('\n'.join(cat_index_lines))

    return category_image_entries


def main():
    print("=" * 60)
    print("  IMA 知识库 → Markdown + 图床 转化管线")
    print("=" * 60)
    print(f"  源目录: {SOURCE_ROOT}")
    print(f"  输出目录: {OUTPUT_ROOT}")
    print(f"  图床目录: {IMAGE_BED_DIR}")
    print(f"  Pandoc: {PANDOC}")
    print("=" * 60)
    print()

    start_time = datetime.now()

    # 获取所有分类目录（顶层子目录）
    categories = sorted([
        d for d in SOURCE_ROOT.iterdir()
        if d.is_dir() and not should_skip(d.name)
    ])

    print(f"发现 {len(categories)} 个分类目录\n")

    # 确保输出目录存在
    ensure_dir(OUTPUT_ROOT)
    ensure_dir(IMAGE_BED_DIR)

    # 处理每个分类
    all_image_entries = []
    for cat in categories:
        entries = process_category(cat)
        all_image_entries.extend(entries)

    # 写入全局图片索引
    print(f"\n{'='*60}")
    print("生成图片↔文字索引...")

    index_data = {
        'generated_at': start_time.isoformat(),
        'source': str(SOURCE_ROOT),
        'output': str(OUTPUT_ROOT),
        'stats': stats,
        'image_entries': all_image_entries,
    }

    with open(INDEX_FILE, 'w', encoding='utf-8') as f:
        json.dump(index_data, f, ensure_ascii=False, indent=2)

    # 同时生成可读的 MD 版本
    index_md_path = OUTPUT_ROOT / 'image-link-index.md'
    with open(index_md_path, 'w', encoding='utf-8') as f:
        f.write("# 图片↔文字链接索引\n\n")
        f.write(f"> 生成时间: {start_time.strftime('%Y-%m-%d %H:%M')}\n\n")
        f.write(f"## 统计\n\n")
        f.write(f"- 总计文档: {stats['total_docs']}\n")
        f.write(f"- 已转换: {stats['converted']}\n")
        f.write(f"- 失败: {stats['failed']}\n")
        f.write(f"- 已跳过（已存在）: {stats['skipped']}\n")
        f.write(f"- 提取图片: {stats['images_extracted']}\n\n")
        f.write("---\n\n")

        # 按分类分组
        from collections import defaultdict
        by_category = defaultdict(list)
        for entry in all_image_entries:
            by_category[entry['category']].append(entry)

        for cat_name, entries in sorted(by_category.items()):
            f.write(f"## {cat_name}\n\n")
            f.write(f"共 {len(entries)} 张图片\n\n")
            for entry in entries:
                ctx = ' | '.join(entry['context_before'][-1:])
                if entry['context_before']:
                    ctx = entry['context_before'][-1]
                elif entry['alt_text']:
                    ctx = entry['alt_text']
                else:
                    ctx = '(无上下文)'
                f.write(f'- ![]({entry["image_path"]}) ← 来自 `{entry["doc_file"]}` 第{entry["line_number"]}行\n')
                f.write(f'  - 上下文: {ctx}\n')
            f.write('\n')

    elapsed = (datetime.now() - start_time).total_seconds()

    print(f"\n{'='*60}")
    print(f"✅ 转化完成!")
    print(f"  耗时: {elapsed:.0f} 秒")
    print(f"  输出目录: {OUTPUT_ROOT}")
    print(f"  图床目录: {IMAGE_BED_DIR}")
    print(f"  图片索引: {INDEX_FILE}")
    print(f"  索引(MD): {index_md_path}")
    print(f"  \n  统计:")
    print(f"    - 总计文档: {stats['total_docs']}")
    print(f"    - 已转换: {stats['converted']}")
    print(f"    - 失败: {stats['failed']}")
    print(f"    - 提取图片: {stats['images_extracted']}")
    print(f"{'='*60}")


if __name__ == '__main__':
    main()
