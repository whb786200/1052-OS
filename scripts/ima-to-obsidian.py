r"""
IMA知识库 -> Obsidian Markdown + 图床 转化管线
==============================================

Obsidian Vault: F:\A knowledge base on traditional Chinese medicine and health preservation

输出结构:
  vault/
  ├── 1.raw/                    原始文档归档（按分类）
  ├── 2.wiki/                   转化后的 MD 笔记
  │   ├── index.md              全局索引
  │   ├── 安全培训/
  │   │   ├── index.md          分类索引
  │   │   └── 培训PPT.md        每个文档→一篇笔记
  │   └── 建筑工程/
  │       └── ...
  ├── 3.outputs/                汇总输出
  │   ├── image-link-index.json  图片↔文字映射
  │   └── image-link-index.md    可读版索引
  └── 5.attachments/            ★ 图床
      ├── 安全培训/
      │   ├── 培训PPT/
      │   │   ├── image001.png
      │   │   └── image002.png
      │   └── 安全手册/
      │       └── 示意图.png
      └── ...

图片链接: MD 中使用相对路径指向 5.attachments/
  如: ![](../../5.attachments/安全培训/培训PPT/image001.png)

图片↔文字索引: 记录每张图片的上下文文字
"""

import os
import sys
import json
import subprocess
import shutil
import re
import zipfile
from html import unescape
from pathlib import Path
from datetime import datetime
from collections import defaultdict

try:
    sys.stdout.reconfigure(encoding='utf-8', errors='replace')
    sys.stderr.reconfigure(encoding='utf-8', errors='replace')
except AttributeError:
    pass

# ============================================================
# 配置
# ============================================================
SOURCE_ROOT = Path(os.environ.get("IMA_SOURCE_ROOT", r"F:\IMA知识库上传"))
VAULT_ROOT   = Path(os.environ.get("IMA_OBSIDIAN_VAULT", r"F:\Civil Engineering Knowledge-base"))

# Obsidian 目录
RAW_DIR         = VAULT_ROOT / "1.raw"           # 源文件归档 (压缩包/大文件不归档)
WIKI_DIR        = VAULT_ROOT / "2.wiki" / "IMA原始资料"  # MD 笔记，单独命名空间避免覆盖现有索引
OUTPUTS_DIR     = VAULT_ROOT / "3.outputs"       # 汇总索引/报告
ATTACHMENTS_DIR = VAULT_ROOT / "5.attachments"   # ★ 图床
TEMP_DIR        = OUTPUTS_DIR / "conversion-temp"

# Pandoc 路径
PANDOC = r"C:\Users\19586\AppData\Local\Microsoft\WinGet\Packages\JohnMacFarlane.Pandoc_Microsoft.Winget.Source_8wekyb3d8bbwe\pandoc-3.9.0.2\pandoc.exe"

# 跳过模式
SKIP_PATTERNS = [
    r'\.zip$', r'\.rar$', r'\.7z$', r'\.mp4$', r'\.mov$', r'\.avi$',
    r'各类软件', r'\.git',
]

# 支持 Pandoc 转换的扩展名
CONVERT_EXTS = {'.docx', '.doc', '.pptx', '.ppt'}

# 归档到 1.raw/ 的文件扩展名
ARCHIVE_EXTS = {'.docx', '.doc', '.pptx', '.ppt', '.pdf', '.txt', '.xls', '.xlsx'}

# 限制: 大于此大小的文件跳过 Pandoc 转换（MB）
MAX_FILE_MB = 50

# ============================================================
# 统计
# ============================================================
stats = {
    'total_files': 0,
    'converted': 0,
    'archived': 0,
    'skipped': 0,
    'failed': 0,
    'images_extracted': 0,
}

IMAGE_EXTS = {'.png', '.jpg', '.jpeg', '.gif', '.bmp', '.webp', '.tiff', '.svg'}
IMAGE_LINK_RE = re.compile(
    r'!\[(.*?)\]\((.*?\.(?:png|jpe?g|gif|bmp|webp|tiff?|svg))\)',
    re.IGNORECASE,
)


def should_skip(name: str) -> bool:
    for p in SKIP_PATTERNS:
        if re.search(p, name, re.IGNORECASE):
            return True
    return False


def ensure_dir(d: Path):
    d.mkdir(parents=True, exist_ok=True)


def consume_new_note_budget(new_doc_budget: list[int] | None):
    if new_doc_budget is not None and new_doc_budget[0] > 0:
        new_doc_budget[0] -= 1


def target_reached(new_doc_budget: list[int] | None) -> bool:
    return new_doc_budget is not None and new_doc_budget[0] <= 0


def safe_name(name: str) -> str:
    """清理文件名中的非法字符"""
    return re.sub(r'[<>:"/\\|?*]', '_', name).strip().strip('.')


def get_category_name(category_path: Path) -> str:
    return category_path.name


def relative_path_to_attachment(category: str, doc_stem: str, img_name: str) -> str:
    """
    从 2.wiki/{category}/{doc_stem}.md 到 5.attachments/{category}/{doc_stem}/{img_name} 的相对路径。
    vault 内统一用 markdown 相对路径。
    """
    target = ATTACHMENTS_DIR / category / doc_stem / img_name
    from_dir = WIKI_DIR / category
    return Path(os.path.relpath(target, from_dir)).as_posix()


def write_placeholder_note(output_md: Path, title: str, source_file: Path, reason: str, details: list[str] | None = None):
    """为无法完整转换的文件生成可检索占位页，避免索引断链。"""
    ensure_dir(output_md.parent)
    lines = [
        f"# {title}",
        "",
        "> 自动转换占位页：源文件已识别，但未生成完整 Markdown 正文。",
        "",
        f"- 状态：{reason}",
        f"- 源文件：`{source_file}`",
        f"- 记录时间：{datetime.now().strftime('%Y-%m-%d %H:%M')}",
    ]
    if details:
        lines.append("")
        lines.append("## 说明")
        lines.append("")
        lines.extend(f"- {item}" for item in details)
    output_md.write_text("\n".join(lines) + "\n", encoding="utf-8")


# ── 转换引擎 ──────────────────────────────────────────────
# 策略:
#   PPTX/PPT → pptx2md (避免 Pandoc 的 Windows 绝对路径/括号问题)
#   DOCX/DOC → mammoth (输出比 Pandoc 更干净)
#   PDF      → Pandoc (文字型 PDF, 扫描型跳过需 OCR)

import mammoth
from pptx2md import ConversionConfig, convert as pptx2md_convert


def extract_pptx_zip_text(file_path: Path) -> list[str]:
    """从 PPTX zip 包的 slide XML 中抽取文本，绕开缺失图片/关系导致的转换失败。"""
    if not zipfile.is_zipfile(file_path):
        return []

    chunks = []
    try:
        with zipfile.ZipFile(file_path) as zf:
            names = sorted(
                n for n in zf.namelist()
                if re.match(r"ppt/(slides|notesSlides)/.+\.xml$", n, re.IGNORECASE)
            )
            for name in names:
                xml = zf.read(name).decode("utf-8", errors="ignore")
                for text in re.findall(r"<a:t[^>]*>(.*?)</a:t>", xml, flags=re.DOTALL):
                    text = unescape(re.sub(r"<[^>]+>", "", text))
                    text = re.sub(r"\s+", " ", text).strip()
                    if text:
                        chunks.append(text)
    except Exception:
        return []
    return chunks


def convert_legacy_ppt_text(file_path: Path, output_md: Path) -> bool:
    """PPT 兜底：抽取可读文本，生成可检索 Markdown。"""
    try:
        data = file_path.read_bytes()
    except OSError as e:
        print(f"      [WARN] 读取旧版 PPT 失败: {e}")
        return False

    chunks = extract_pptx_zip_text(file_path)
    if not chunks:
        decoded_parts = []
        for encoding in ("utf-16-le", "utf-8", "gb18030"):
            decoded_parts.append(data.decode(encoding, errors="ignore"))
        decoded = "\n".join(decoded_parts)

        # 二进制 PPT 中常混有控制字符，这里只保留较长的中英数文本块。
        chunks = re.findall(r"[\u4e00-\u9fffA-Za-z0-9][\u4e00-\u9fffA-Za-z0-9，。；：、（）()《》<>/\\_.%+\-\s]{3,}", decoded)

    seen = set()
    cleaned = []
    for chunk in chunks:
        chunk = re.sub(r"\s+", " ", chunk).strip()
        if len(chunk) < 4 or chunk in seen:
            continue
        seen.add(chunk)
        cleaned.append(chunk)
        if len(cleaned) >= 300:
            break

    if not cleaned:
        return False

    ensure_dir(output_md.parent)
    title = file_path.stem
    lines = [
        f"# {title}",
        "",
        "> PPT 自动兜底转换：主转换器无法完整解析该文件；本页保留抽取到的可检索文本块。",
        "",
        f"- 源文件：`{file_path}`",
        f"- 抽取文本块：{len(cleaned)}",
        "",
        "## 抽取文本",
        "",
    ]
    lines.extend(f"- {chunk}" for chunk in cleaned)
    output_md.write_text("\n".join(lines) + "\n", encoding="utf-8")
    return True


def convert_pptx(file_path: Path, output_md: Path, image_dir: Path) -> bool:
    """pptx2md 转换 PPTX 为 Markdown。图片转到 image_dir（简化名）。"""
    ensure_dir(image_dir)

    # 步骤1: 先用 pptx2md 转到一个临时子目录
    raw_img_dir = image_dir / '_raw'
    ensure_dir(raw_img_dir)

    try:
        config = ConversionConfig(
            pptx_path=Path(str(file_path)),
            output_path=Path(str(output_md)),
            image_dir=Path(str(raw_img_dir)),
            title_path=None,
            image_width=None,
            page=None,
            disable_image=False,
            disable_wmf=True,
            disable_color=False,
            disable_escaping=False,
            disable_notes=False,
            enable_slides=False,
            min_block_size=15,
        )
        pptx2md_convert(config)

        if not output_md.exists() or output_md.stat().st_size == 0:
            return False

        # 步骤2: 将图片重命名为简化名，写入 image_dir
        _rename_and_relink_images(output_md, raw_img_dir, image_dir)
        return True
    except Exception as e:
        print(f"      [WARN] pptx2md: {e}")
        print("      -> 使用 PPT 文本抽取兜底")
        return convert_legacy_ppt_text(file_path, output_md)


def _rename_and_relink_images(md_path: Path, raw_img_dir: Path, clean_img_dir: Path):
    """
    将 raw_img_dir 中的图片更名为 img_0001.ext 等简化名，
    复制到 clean_img_dir，
    按顺序替换 md 中的 ![]() 引用。
    """
    valid_exts = {'.png', '.jpg', '.jpeg', '.gif', '.bmp', '.webp', '.tiff', '.svg'}
    images = sorted([f for f in raw_img_dir.iterdir()
                     if f.is_file() and f.suffix.lower() in valid_exts])

    if not images:
        return

    content = md_path.read_text(encoding='utf-8', errors='replace')
    lines = content.split('\n')
    new_lines = []
    img_idx = 0

    for line in lines:
        stripped = line.strip()
        if stripped.startswith('!['):
            if img_idx < len(images):
                ext = images[img_idx].suffix.lower()
                simple = f'img_{img_idx+1:04d}{ext}'
                dst = clean_img_dir / simple
                if dst.exists():
                    simple = f'img_{img_idx+1:04d}_{ext.replace(".","")}.png'
                    dst = clean_img_dir / simple
                shutil.copy2(images[img_idx], dst)
                img_idx += 1

                # 替换整行图片引用为简化名
                # 找到 ]( 部分
                bracket = stripped.rfind('](')
                alt_text = stripped[2:bracket] if bracket > 0 else ''
                new_lines.append(f'![{alt_text}]({simple})')
                continue
        new_lines.append(line)

    md_path.write_text('\n'.join(new_lines), encoding='utf-8')


def convert_docx(file_path: Path, output_md: Path, image_dir: Path) -> bool:
    """mammoth 转换 DOCX 为 Markdown。图片写入 image_dir（简化名）。"""
    ensure_dir(image_dir)

    image_counter = [0]  # 闭包计数器

    def handle_image(image):
        """mammoth 图片回调：写入简化名"""
        ext_map = {
            'image/png': '.png', 'image/jpeg': '.jpg', 'image/gif': '.gif',
            'image/bmp': '.bmp', 'image/tiff': '.tiff', 'image/webp': '.webp',
        }
        ext = ext_map.get(image.content_type, '.png')
        image_counter[0] += 1
        name = f'img_{image_counter[0]:04d}{ext}'
        img_path = image_dir / name
        if img_path.exists():
            name = f'img_{image_counter[0]:04d}_{ext.replace(".","")}.png'
            img_path = image_dir / name
        with image.open() as img_stream:
            with open(img_path, 'wb') as f:
                f.write(img_stream.read())
        return {"src": name}

    try:
        with open(file_path, 'rb') as f:
            result = mammoth.convert_to_markdown(
                f,
                convert_image=mammoth.images.img_element(handle_image)
            )
        output_md.write_text(result.value, encoding='utf-8')
        return True
    except Exception as e:
        print(f"      [WARN] mammoth: {e}")
        return False


def convert_pdf(file_path: Path, output_md: Path, image_dir: Path) -> bool:
    """Pandoc 转换 PDF 为 Markdown（仅文字型 PDF 有效）"""
    ensure_dir(image_dir)
    cmd = [
        PANDOC, str(file_path),
        '-f', 'pdf',
        '-t', 'markdown',
        '--extract-media', str(image_dir),
        '-o', str(output_md),
        '--wrap', 'none',
        '--eol', 'lf',
    ]
    try:
        result = subprocess.run(cmd, capture_output=True, text=True, timeout=120)
        if result.returncode != 0:
            if not output_md.exists() or output_md.stat().st_size == 0:
                return False
        # Pandoc 输出路径复杂，用 rename+relink
        media_dir_candidates = [image_dir / 'media', image_dir / 'ppt' / 'media']
        for mc in media_dir_candidates:
            if mc.exists():
                _rename_and_relink_images(output_md, mc, image_dir)
                break
        return True
    except subprocess.TimeoutExpired:
        return False
    except Exception:
        return False


def copy_images_to_attachments(image_dir: Path, category: str, doc_stem: str) -> dict:
    """
    将转换后的简化名图片复制到 5.attachments/{category}/{doc_stem}/。
    返回 {simple_name: attachment_rel_path} 映射。
    """
    if not image_dir or not image_dir.exists():
        return {}

    target_dir = ATTACHMENTS_DIR / category / doc_stem
    ensure_dir(target_dir)

    valid_exts = {'.png', '.jpg', '.jpeg', '.gif', '.bmp', '.webp', '.tiff', '.svg'}
    mapping = {}

    for img_file in sorted(image_dir.iterdir()):
        if not img_file.is_file() or img_file.suffix.lower() not in valid_exts:
            continue
        dst = target_dir / img_file.name
        if dst.exists():
            stem = img_file.stem
            ext = img_file.suffix.lower()
            counter = 1
            while dst.exists():
                dst = target_dir / f'{stem}_{counter}{ext}'
                counter += 1
        shutil.copy2(img_file, dst)
        stats['images_extracted'] += 1
        mapping[img_file.name] = relative_path_to_attachment(category, doc_stem, dst.name)

    return mapping


def rewrite_md_links_simple(output_md: Path, mapping: dict):
    """
    重写 MD 中的图片路径指向 attachments 图床。
    简化名匹配: ![](img_0001.png) → ![](../../5.attachments/.../img_0001.png)
    """
    if not mapping:
        return

    content = output_md.read_text(encoding='utf-8', errors='replace')
    for simple_name, new_rel in mapping.items():
        content = content.replace(f']({simple_name})', f']({new_rel})')
    output_md.write_text(content, encoding='utf-8')


# ── 索引构建 ──────────────────────────────────────────────

def build_image_entries(category: str, doc_stem: str, output_md: Path, mapping: dict) -> list:
    """解析 MD 中图片引用，提取上下文"""
    entries = []
    if not mapping:
        return entries

    content = output_md.read_text(encoding='utf-8', errors='replace')
    lines = content.split('\n')

    for i, line in enumerate(lines):
        # Paths often contain Chinese titles with parentheses, and some converted
        # notes place multiple images on one line. Anchor parsing on the image
        # extension instead of a bare ")" so index entries stay precise.
        for m in IMAGE_LINK_RE.finditer(line):
            alt_text = m.group(1)
            img_path = m.group(2)

            # 上下各取 2 行
            before = []
            after = []
            for j in range(i - 1, max(i - 3, -1), -1):
                if j >= 0 and lines[j].strip():
                    before.insert(0, lines[j].strip()[:120])
            for j in range(i + 1, min(i + 3, len(lines))):
                if lines[j].strip():
                    after.append(lines[j].strip()[:120])

            entries.append({
                'image_path': img_path,
                'alt_text': alt_text,
                'doc_path': (WIKI_DIR / category / f"{doc_stem}.md").relative_to(VAULT_ROOT).as_posix(),
                'category': category,
                'context_before': before,
                'context_after': after,
                'line_number': i + 1,
            })

    return entries


# ── 处理一个分类 ──────────────────────────────────────────

def process_category(category_path: Path, limit: int = 0, new_doc_budget: list[int] | None = None):
    category = get_category_name(category_path)
    print(f"\n{'='*60}")
    print(f"[{category}]")
    print(f"{'='*60}")

    # 收集可转换的文档
    all_files = []
    for ext in CONVERT_EXTS:
        all_files.extend(category_path.rglob(f'*{ext}'))

    # 排除明显不需要的
    all_files = sorted(
        [f for f in all_files if not should_skip(f.name)],
        key=lambda p: str(p).lower()
    )
    if limit > 0:
        all_files = all_files[:limit]

    if not all_files:
        print("  （无可转换文档）")
        return [], []

    # 准备输出目录
    wiki_cat_dir = WIKI_DIR / safe_name(category)
    raw_cat_dir  = RAW_DIR / safe_name(category)
    ensure_dir(wiki_cat_dir)
    ensure_dir(raw_cat_dir)

    print(f"  文档数: {len(all_files)}")
    if new_doc_budget is not None:
        print(f"  剩余目标额度: {new_doc_budget[0]} 篇新笔记")

    # 分类索引条目
    cat_index_items = []
    cat_image_entries = []
    conv_count = 0

    for i, fp in enumerate(all_files):
        if target_reached(new_doc_budget):
            print("  [STOP] 已达到总目标")
            break

        stats['total_files'] += 1
        doc_stem = safe_name(fp.stem)
        log_prefix = f"  [{i+1}/{len(all_files)}] {doc_stem[:50]}"

        # 输出
        output_md = wiki_cat_dir / f"{doc_stem}.md"

        # 跳过已转换的
        if output_md.exists() and output_md.stat().st_size > 10:
            img_count = 0
            att_dir = ATTACHMENTS_DIR / safe_name(category) / doc_stem
            if att_dir.exists():
                for f in att_dir.iterdir():
                    if f.is_file():
                        img_count += 1
                        stats['images_extracted'] += 1

            # 增量运行时，已转换文件也要回填图片索引，避免重写全局索引时丢失图片条目。
            if img_count:
                entries = build_image_entries(safe_name(category), doc_stem, output_md, {'existing': 'existing'})
                cat_image_entries.extend(entries)

            img_badge = f" img:{img_count}" if img_count else ""
            print(f"{log_prefix} [SKIP]{img_badge}")
            stats['skipped'] += 1

            cat_index_items.append((doc_stem, img_count))
            continue

        # 复制源文件到 1.raw/ 归档
        ext = fp.suffix.lower()
        if ext in ARCHIVE_EXTS:
            raw_target = raw_cat_dir / fp.name
            try:
                if not raw_target.exists():
                    shutil.copy2(fp, raw_target)
                stats['archived'] += 1
            except Exception as e:
                print(f"      [WARN] 归档失败: {e}")

        # 检查文件大小
        try:
            size_mb = fp.stat().st_size / (1024 * 1024)
            if size_mb > MAX_FILE_MB:
                write_placeholder_note(
                    output_md,
                    doc_stem,
                    fp,
                    "文件过大，跳过自动正文转换",
                    [f"文件大小约 {size_mb:.0f}MB，超过当前自动转换上限 {MAX_FILE_MB}MB。", "源文件已保留，可后续单独抽取或人工处理。"]
                )
                print(f"{log_prefix} [SKIP] 文件过大 ({size_mb:.0f}MB)")
                stats['skipped'] += 1
                cat_index_items.append((doc_stem, 0))
                consume_new_note_budget(new_doc_budget)
                if target_reached(new_doc_budget):
                    print("  [STOP] 已达到总目标")
                    break
                continue
        except OSError:
            pass

        print(f"{log_prefix}...", end=' ')

        # 选择转换引擎
        ext = fp.suffix.lower()
        convert_success = False
        temp_img_dir = TEMP_DIR / safe_name(category) / doc_stem

        # 转换引擎
        if ext in ('.pptx', '.ppt'):
            convert_success = convert_pptx(fp, output_md, temp_img_dir)
        elif ext in ('.docx', '.doc'):
            convert_success = convert_docx(fp, output_md, temp_img_dir)
        elif ext == '.pdf':
            convert_success = convert_pdf(fp, output_md, temp_img_dir)

        if not convert_success or not output_md.exists():
            print("[FAIL]")
            write_placeholder_note(
                output_md,
                doc_stem,
                fp,
                "自动转换失败",
                ["主转换器和文本兜底均未生成有效内容，保留占位页便于后续人工处理。"]
            )
            stats['failed'] += 1
            cat_index_items.append((doc_stem, 0))
            if temp_img_dir.exists():
                shutil.rmtree(temp_img_dir, ignore_errors=True)
            consume_new_note_budget(new_doc_budget)
            if target_reached(new_doc_budget):
                print("  [STOP] 已达到总目标")
                break
            continue

        stats['converted'] += 1
        conv_count += 1

        # 复制图片到图床
        mapping = copy_images_to_attachments(temp_img_dir, safe_name(category), doc_stem)

        # 重写 MD 链接（简化名匹配）
        rewrite_md_links_simple(output_md, mapping)

        # 索引
        entries = build_image_entries(safe_name(category), doc_stem, output_md, mapping)
        cat_image_entries.extend(entries)

        img_count = len(mapping)
        img_badge = f" [OK] img:{img_count}" if img_count else " [OK]"
        print(img_badge)

        # 清理临时目录
        if temp_img_dir.exists():
            shutil.rmtree(temp_img_dir, ignore_errors=True)

        cat_index_items.append((doc_stem, img_count))
        consume_new_note_budget(new_doc_budget)
        if target_reached(new_doc_budget):
            print("  [STOP] 已达到总目标")
            break

    # 写分类索引 index.md
    write_category_index(wiki_cat_dir, category, cat_index_items)

    return cat_index_items, cat_image_entries


def write_category_index(wiki_cat_dir: Path, category: str, items: list):
    """写 2.wiki/{category}/index.md"""
    if not items:
        return

    total_img = sum(c for _, c in items)
    lines = [
        f"# {category}\n",
        f"> 来源: F:\\IMA知识库上传\\{category}\n",
        f"> 转化时间: {datetime.now().strftime('%Y-%m-%d %H:%M')}\n",
        f">\n",
        f"> 文档: {len(items)} | 图片: {total_img}\n",
        "\n---\n",
    ]

    for doc_stem, img_count in items:
        img_badge = f" 🖼{img_count}" if img_count else ""
        doc_link = (wiki_cat_dir / f"{doc_stem}.md").relative_to(VAULT_ROOT).as_posix().removesuffix(".md")
        lines.append(f"- [[{doc_link}|{doc_stem}]]{img_badge}")

    lines.append(f"\n\n_Generated by ima-to-obsidian pipeline_\n")

    (wiki_cat_dir / 'index.md').write_text('\n'.join(lines), encoding='utf-8')


def read_category_index_items(wiki_cat_dir: Path) -> list:
    """Read an existing category index so category-scoped reruns keep prior results visible."""
    index_path = wiki_cat_dir / 'index.md'
    indexed_counts = {}

    if index_path.exists():
        try:
            for line in index_path.read_text(encoding='utf-8', errors='replace').splitlines():
                m = re.match(r"- \[\[(?:[^\]|]+\|)?(.+?)\]\](?:\s+🖼(\d+))?", line)
                if not m:
                    continue
                indexed_counts[m.group(1)] = int(m.group(2) or 0)
        except OSError:
            indexed_counts = {}

    # Prefer actual Markdown files on disk. Existing category indexes can be stale
    # after interrupted or manually resumed conversions.
    try:
        md_files = sorted(
            [p for p in wiki_cat_dir.glob('*.md') if p.name.lower() != 'index.md'],
            key=lambda p: p.stem.lower()
        )
    except OSError:
        md_files = []

    if md_files:
        items = []
        for md_file in md_files:
            img_count = indexed_counts.get(md_file.stem)
            if img_count is None:
                img_count = count_attachment_images(wiki_cat_dir.name, md_file.stem)
            items.append((md_file.stem, img_count))
        return items

    if indexed_counts:
        return sorted(indexed_counts.items(), key=lambda item: item[0].lower())

    # Fallback for older or hand-written category folders without a parseable index.
    return []


def count_attachment_images(category: str, doc_stem: str) -> int:
    att_dir = ATTACHMENTS_DIR / category / doc_stem
    if not att_dir.exists():
        return 0
    try:
        return sum(1 for p in att_dir.iterdir() if p.is_file() and p.suffix.lower() in IMAGE_EXTS)
    except OSError:
        return 0


def collect_existing_category_items() -> dict:
    """Collect existing converted categories from disk before rewriting global indexes."""
    if not WIKI_DIR.exists():
        return {}

    existing = {}
    for cat_dir in sorted([p for p in WIKI_DIR.iterdir() if p.is_dir()], key=lambda p: p.name.lower()):
        items = read_category_index_items(cat_dir)
        if items:
            existing[cat_dir.name] = items
    return existing


def read_existing_image_entries(exclude_categories: set[str] | None = None) -> list:
    """Load prior image index entries, optionally dropping categories rebuilt in this run."""
    index_path = OUTPUTS_DIR / 'image-link-index.json'
    if not index_path.exists():
        return []

    try:
        data = json.loads(index_path.read_text(encoding='utf-8', errors='replace'))
    except (OSError, json.JSONDecodeError):
        return []

    entries = data.get('image_entries', [])
    if not isinstance(entries, list):
        return []

    if exclude_categories:
        entries = [e for e in entries if e.get('category') not in exclude_categories]
    return entries


def collect_image_entries_from_disk() -> list:
    """Rebuild image context entries from every current Markdown note."""
    if not WIKI_DIR.exists():
        return []

    entries = []
    for cat_dir in sorted([p for p in WIKI_DIR.iterdir() if p.is_dir()], key=lambda p: p.name.lower()):
        try:
            md_files = sorted(
                [p for p in cat_dir.glob('*.md') if p.name.lower() != 'index.md'],
                key=lambda p: p.stem.lower()
            )
        except OSError:
            continue
        for md_file in md_files:
            entries.extend(build_image_entries(cat_dir.name, md_file.stem, md_file, {'existing': 'existing'}))
    return entries


def dedupe_image_entries(entries: list) -> list:
    seen = set()
    deduped = []
    for entry in entries:
        key = (
            entry.get('image_path'),
            entry.get('doc_path'),
            entry.get('line_number'),
        )
        if key in seen:
            continue
        seen.add(key)
        deduped.append(entry)
    return deduped


def write_global_index(all_items: dict, all_image_entries: list):
    """
    写全局索引:
      - 2.wiki/index.md   (所有分类概览)
      - 3.outputs/index.md (详细报告)
    """
    # ── 2.wiki/index.md ──
    total_docs = sum(len(items) for items in all_items.values())
    total_imgs = sum(sum(c for _, c in items) for items in all_items.values())
    lines = [
        "# 📚 知识库索引\n",
        f"> 转化时间: {datetime.now().strftime('%Y-%m-%d %H:%M')}\n",
        f"> 来源: F:\\IMA知识库上传\n",
        "\n## 分类\n",
    ]
    for cat, items in sorted(all_items.items()):
        img_c = sum(c for _, c in items)
        badge = f" 📄{len(items)} 🖼{img_c}" if img_c else f" 📄{len(items)}"
        cat_link = (WIKI_DIR / safe_name(cat) / "index.md").relative_to(VAULT_ROOT).as_posix().removesuffix(".md")
        lines.append(f"- [[{cat_link}|{cat}]]{badge}")

    lines.extend([
        "\n## 统计\n",
        f"- 分类: {len(all_items)}\n",
        f"- 文档: {total_docs}\n",
        f"- 图片: {total_imgs}\n",
    ])
    ensure_dir(WIKI_DIR)
    (WIKI_DIR / 'index.md').write_text('\n'.join(lines), encoding='utf-8')

    # ── 3.outputs/image-link-index.json ──
    ensure_dir(OUTPUTS_DIR)
    idx_data = {
        'generated_at': datetime.now().isoformat(),
        'vault': str(VAULT_ROOT),
        'source': str(SOURCE_ROOT),
        'stats': {
            **{k: v for k, v in stats.items()},
            'indexed_categories': len(all_items),
            'indexed_docs': total_docs,
            'indexed_images': total_imgs,
        },
        'image_entries': all_image_entries,
    }
    (OUTPUTS_DIR / 'image-link-index.json').write_text(
        json.dumps(idx_data, ensure_ascii=False, indent=2), encoding='utf-8')

    # ── 3.outputs/image-link-index.md ──
    by_cat = defaultdict(list)
    for e in all_image_entries:
        by_cat[e['category']].append(e)

    md_lines = [
        "# 🖼 图片↔文字链接索引\n",
        f"> 生成时间: {datetime.now().strftime('%Y-%m-%d %H:%M')}\n",
        "\n## 统计\n",
        f"- 文档: {stats['converted']} 已转换 / {stats['failed']} 失败 / {stats['skipped']} 跳过\n",
        f"- 图片: {total_imgs}\n",
        "\n## 图片列表\n\n",
    ]
    for cat, entries in sorted(by_cat.items()):
        md_lines.append(f"### {cat} ({len(entries)} 张)\n")
        for e in entries:
            ctx = (e['context_before'][-1:] + e['context_after'][:1])
            ctx_str = ' | '.join(ctx) if ctx else (e['alt_text'] or '(无上下文)')
            md_lines.append(
                f"- `{e['image_path']}` ← `{e['doc_path']}` L{e['line_number']}\n"
                f"  - 📝 {ctx_str[:120]}\n"
            )
        md_lines.append('\n')

    (OUTPUTS_DIR / 'image-link-index.md').write_text(''.join(md_lines), encoding='utf-8')

    print(f"\n  索引已写入:")
    print(f"    - {WIKI_DIR.relative_to(VAULT_ROOT).as_posix()}/index.md")
    print(f"    - {OUTPUTS_DIR.relative_to(VAULT_ROOT).as_posix()}/image-link-index.json")
    print(f"    - {OUTPUTS_DIR.relative_to(VAULT_ROOT).as_posix()}/image-link-index.md")


# ── 主流程 ──────────────────────────────────────────────

def main():
    import argparse
    parser = argparse.ArgumentParser(description='IMA -> Obsidian pipeline')
    parser.add_argument('--category', help='只处理指定分类（模糊匹配）')
    parser.add_argument('--dry-run', action='store_true', help='仅统计，不转换')
    parser.add_argument('--limit', type=int, default=0, help='每分类最多处理 N 个文件')
    parser.add_argument('--target-total-docs', type=int, default=0, help='达到 vault 内 IMA Markdown 总数 N 后停止')
    parser.add_argument('--rebuild-image-index', action='store_true', help='从当前 Markdown 全量重建图片上下文索引')
    args = parser.parse_args()

    print("=" * 60)
    print("  IMA -> Obsidian 转化管线")
    print("=" * 60)
    print(f"  源:     {SOURCE_ROOT}")
    print(f"  Vault:  {VAULT_ROOT}")
    print(f"  图床:   {ATTACHMENTS_DIR}")
    if args.dry_run:     print("  模式:   仅统计（--dry-run）")
    if args.category:    print(f"  筛选:   分类包含 \"{args.category}\"")
    if args.limit:       print(f"  限制:   每分类最多 {args.limit} 个文件")
    if args.target_total_docs: print(f"  目标:   IMA Markdown 总数达到 {args.target_total_docs} 篇")
    if args.rebuild_image_index: print("  索引:   全量重建图片上下文索引")
    print("=" * 60)

    start = datetime.now()

    all_cats = sorted([
        d for d in SOURCE_ROOT.iterdir()
        if d.is_dir() and not should_skip(d.name)
    ])
    if args.category:
        kw = args.category.lower()
        categories = [c for c in all_cats if kw in c.name.lower()]
    else:
        categories = all_cats

    # ── Dry run ──
    if args.dry_run:
        print(f"\n  DRY RUN - 仅扫描统计\n")
        cats_data = []
        for cat in categories:
            docx = sum(1 for _ in cat.rglob('*.docx')) + sum(1 for _ in cat.rglob('*.doc'))
            pptx = sum(1 for _ in cat.rglob('*.pptx')) + sum(1 for _ in cat.rglob('*.ppt'))
            pdf = sum(1 for _ in cat.rglob('*.pdf'))
            imgs = sum(1 for _ in cat.rglob('*.png')) + sum(1 for _ in cat.rglob('*.jpg')) + sum(1 for _ in cat.rglob('*.jpeg'))
            conv = docx + pptx
            cats_data.append((cat.name, docx, pptx, pdf, imgs, conv))

        total_conv = sum(c[5] for c in cats_data)
        total_pdf = sum(c[3] for c in cats_data)
        total_img = sum(c[4] for c in cats_data)
        print(f"  总计: 可转换DOCX+PPTX: {total_conv} | PDF: {total_pdf} | 图片: {total_img}")
        print(f"\n  分类详情（按可转换文档数降序）:")
        cats_data.sort(key=lambda x: -x[5])
        for name, docx, pptx, pdf, imgs, conv in cats_data:
            line = f"    {name[:45]:45s} DOCX:{docx:4d}  PPT:{pptx:3d}  PDF:{pdf:5d}  图片:{imgs:4d}  >>{conv}"
            print(line[:120])
        print(f"\n  Dry run 完成。移除 --dry-run 来执行转换。")
        return

    # ── 实际处理 ──
    print(f"\n分类目录数: {len(categories)}\n")

    for d in [RAW_DIR, WIKI_DIR, OUTPUTS_DIR, ATTACHMENTS_DIR, TEMP_DIR]:
        ensure_dir(d)

    new_doc_budget = None
    if args.target_total_docs:
        existing_before = collect_existing_category_items()
        existing_before_docs = sum(len(items) for items in existing_before.values())
        remaining = args.target_total_docs - existing_before_docs
        print(f"当前 IMA Markdown: {existing_before_docs} 篇")
        if remaining <= 0:
            print(f"已达到目标 {args.target_total_docs} 篇，本次只刷新索引。")
            categories = []
        else:
            new_doc_budget = [remaining]
            print(f"本次最多新增: {remaining} 篇")

    all_cat_items = {}
    all_image_entries = []

    for cat in categories:
        if target_reached(new_doc_budget):
            break
        items, entries = process_category(cat, args.limit, new_doc_budget)
        if items:
            all_cat_items[get_category_name(cat)] = items
        all_image_entries.extend(entries)

    current_categories = {safe_name(cat) for cat in all_cat_items}
    existing_items = collect_existing_category_items()
    existing_items.update(all_cat_items)
    all_cat_items = existing_items

    if args.rebuild_image_index:
        print("\n重建图片上下文索引...")
        all_image_entries = collect_image_entries_from_disk()
    else:
        existing_image_entries = read_existing_image_entries(current_categories)
        all_image_entries = dedupe_image_entries(existing_image_entries + all_image_entries)

    # 全局索引
    write_global_index(all_cat_items, all_image_entries)

    elapsed = (datetime.now() - start).total_seconds()

    print(f"\n{'='*60}")
    print(f"  完成! ({elapsed:.0f}s)")
    print(f"{'='*60}")
    print(f"  统计:")
    print(f"    总文件:     {stats['total_files']}")
    print(f"    已转换:     {stats['converted']}")
    print(f"    已归档:     {stats['archived']}")
    print(f"    已跳过:     {stats['skipped']}")
    print(f"    失败:       {stats['failed']}")
    print(f"    提取图片:   {stats['images_extracted']}")
    print(f"{'='*60}")
    print(f"  Obsidian vault: {VAULT_ROOT}")
    print(f"  笔记在 {WIKI_DIR.relative_to(VAULT_ROOT).as_posix()}/, 图床在 {ATTACHMENTS_DIR.relative_to(VAULT_ROOT).as_posix()}/")
    print(f"{'='*60}")


if __name__ == '__main__':
    main()

