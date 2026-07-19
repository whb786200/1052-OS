#!/usr/bin/env python3
"""Create a numbered, categorized working-material archive from WeChat MD files.

This produces a cleaned research/materials library. It does not overwrite the
original archive and keeps source attribution in a manifest instead of article
body copy.
"""

from __future__ import annotations

import argparse
import csv
import hashlib
import json
import os
import re
import shutil
from dataclasses import dataclass
from datetime import datetime
from pathlib import Path


MD_IMAGE_RE = re.compile(r"!\[([^\]]*)\]\(([^)\n]+)\)")
HEADING_RE = re.compile(r"^#\s+(.+?)\s*$", re.MULTILINE)
TIMESTAMP_RE = re.compile(r"^\[(\d{8,14})\](.*)$")
BAD_FILENAME_RE = re.compile(r'[<>:"/\\|?*\x00-\x1f]')
MOJIBAKE_RE = re.compile(r"[锟ÃÂ]{2,}|璇|鍏|涓")


CATEGORIES = [
    {
        "code": "EA",
        "name": "工程AI应用",
        "keywords": [
            "土木",
            "工程",
            "建筑",
            "施工",
            "监理",
            "BIM",
            "CAD",
            "Revit",
            "AutoCAD",
            "审图",
            "项目管理",
            "建造",
            "中交",
            "建筑业",
        ],
    },
    {
        "code": "CA",
        "name": "造价与合同AI",
        "keywords": [
            "造价",
            "清单",
            "计价",
            "结算",
            "审核",
            "投标",
            "报价",
            "承包商",
            "合同",
            "工程量",
            "EPC",
            "计日工",
            "甲供",
        ],
    },
    {
        "code": "PM",
        "name": "项目管理与PMP",
        "keywords": ["PMP", "项目管理", "过程组", "项目负责人", "沟通", "计划", "复盘", "里程碑"],
    },
    {
        "code": "MA",
        "name": "地产营销AI",
        "keywords": ["地产", "房产", "营销", "销售", "销冠", "客户", "开单", "获客", "逼单", "案场"],
    },
    {
        "code": "KM",
        "name": "知识管理与第二大脑",
        "keywords": [
            "知识库",
            "第二大脑",
            "Obsidian",
            "IMA",
            "笔记",
            "收藏",
            "记录",
            "知识管理",
            "Markdown",
        ],
    },
    {
        "code": "AT",
        "name": "AI工具与教程",
        "keywords": [
            "AI工具",
            "教程",
            "Claude",
            "ChatGPT",
            "DeepSeek",
            "Codex",
            "Agent",
            "MCP",
            "Cursor",
            "提示词",
            "工作流",
            "自动化",
            "图生",
            "视频",
        ],
    },
    {
        "code": "LC",
        "name": "法律合同与风险",
        "keywords": ["法律", "律师", "诉讼", "判决", "承诺书", "风险", "纠纷", "索赔", "证据"],
    },
    {
        "code": "GR",
        "name": "成长记录与随笔",
        "keywords": ["成长", "妈妈", "家庭", "教育", "生活", "外婆", "孩子", "沟通", "情绪", "记录"],
    },
]

DEFAULT_CATEGORY = {"code": "ZZ", "name": "待二次归类"}


AUTHOR_OR_SOURCE_LINE_RE = re.compile(
    r"(原创|作者|编辑|来源|发布于|微信号|公众号|阅读原文|继续滑动|喜欢此内容的人还喜欢|看一看|赞|在看|分享|关注|扫码|二维码)"
)

PROJECT_INFO_RE = re.compile(
    r"(项目招募|社群|训练营|报名|课程|咨询|私信|加我|微信|联系|入群|下载链接|领取|后台回复|回复关键词|知识星球|星球|小报童|付费|优惠|转发)"
)

REMOTE_IMAGE_NOISE_RE = re.compile(r"(wx\.qlogo\.cn|qlogo|/64(?:\?|$)|mmbiz\.qpic\.cn|res\.wx\.qq\.com)")

GLOBAL_DROP_RE = re.compile(
    r"("
    r"关注该公众号|关注本公众号|关注公众号|扫二维码|二维码｜关注|微信公众号｜|公众号后台回复|"
    r"后台回复|回复关键词|一键领取|领取资料|添加我微信|加我微信|加微信|我的微信|"
    r"私信[「“\"]?|拉你进群|加入群聊|进群交流|知识星球|小报童|付费社群|"
    r"点击公众号进入后台|进入公众号后台私信|扫码关注|关注我哦|点个[“\"]?赞|在看"
    r")"
)


@dataclass
class CleanResult:
    seq: int
    code: str
    category: str
    title: str
    source_account: str
    source_path: str
    output_path: str
    image_count: int
    removed_lines: int
    removed_images: int
    warning: str = ""


def parse_args() -> argparse.Namespace:
    parser = argparse.ArgumentParser()
    parser.add_argument("--input", required=True, help="Input archive root.")
    parser.add_argument("--output", required=True, help="Cleaned output root.")
    return parser.parse_args()


def safe_name(text: str, max_len: int = 88) -> str:
    cleaned = BAD_FILENAME_RE.sub("_", text).strip().strip(".")
    cleaned = re.sub(r"\s+", " ", cleaned)
    if not cleaned:
        cleaned = "untitled"
    if len(cleaned) <= max_len:
        return cleaned
    digest = hashlib.sha1(cleaned.encode("utf-8")).hexdigest()[:8]
    return f"{cleaned[: max_len - 9]}-{digest}"


def read_text(path: Path) -> str:
    for encoding in ("utf-8-sig", "utf-8", "gb18030"):
        try:
            return path.read_text(encoding=encoding)
        except UnicodeDecodeError:
            continue
    return path.read_text(encoding="utf-8", errors="replace")


def write_text(path: Path, text: str) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(text, encoding="utf-8", newline="\n")


def strip_timestamp(stem: str) -> tuple[str, str]:
    match = TIMESTAMP_RE.match(stem)
    if not match:
        return "", stem
    return match.group(1), (match.group(2).strip() or stem)


def extract_title(path: Path, text: str) -> str:
    match = HEADING_RE.search(text)
    if match:
        title = re.sub(r"\s+", " ", match.group(1)).strip()
        if title:
            return title
    _ts, title = strip_timestamp(path.stem)
    return title


def categorize(title: str, text: str) -> tuple[str, str]:
    haystack = f"{title}\n{text[:4000]}".lower()
    best = (0, DEFAULT_CATEGORY["code"], DEFAULT_CATEGORY["name"])
    for cat in CATEGORIES:
        score = 0
        for keyword in cat["keywords"]:
            key = keyword.lower()
            if key in haystack:
                score += 3 if key in title.lower() else 1
        if score > best[0]:
            best = (score, cat["code"], cat["name"])
    return best[1], best[2]


def is_remote_url(url: str) -> bool:
    return bool(re.match(r"^[a-zA-Z][a-zA-Z0-9+.-]*:", url.strip()))


def resolve_local_image(md_path: Path, url: str) -> Path | None:
    clean = url.strip().strip("<>")
    if is_remote_url(clean):
        return None
    path = (md_path.parent / clean).resolve()
    if path.exists() and path.is_file():
        return path
    return None


def should_drop_line(line: str, line_no: int, total_lines: int) -> bool:
    stripped = line.strip()
    if not stripped:
        return False
    if GLOBAL_DROP_RE.search(stripped):
        return True
    compact = re.sub(r"\s+", "", stripped)
    if compact in {
        "在小说阅读器读本章",
        "去阅读",
        "阅读原文",
        "继续滑动看下一个",
        "喜欢此内容的人还喜欢",
    }:
        return True
    if line_no <= 12 and AUTHOR_OR_SOURCE_LINE_RE.search(stripped):
        return True
    if line_no >= max(1, total_lines - 35) and PROJECT_INFO_RE.search(stripped):
        return True
    if re.fullmatch(r"[_\-\*\s]{3,}", stripped):
        return True
    return False


def clean_markdown_text(text: str) -> tuple[str, int]:
    text = text.replace("javascript:void\\(0\\);", "").replace("javascript:void(0);", "")
    text = re.sub(r"\[([^\]]+)\]\(javascript:[^)]+\)", r"\1", text)
    lines = text.splitlines()
    kept: list[str] = []
    removed = 0
    for idx, line in enumerate(lines, start=1):
        if should_drop_line(line, idx, len(lines)):
            removed += 1
            continue
        kept.append(line.rstrip())
    text = "\n".join(kept)
    text = re.sub(r"\n{4,}", "\n\n\n", text)
    return text.strip() + "\n", removed


def copy_and_relink_images(
    text: str,
    source_md: Path,
    output_md: Path,
    assets_dir: Path,
) -> tuple[str, int, int]:
    image_count = 0
    removed_images = 0
    copied: dict[Path, Path] = {}

    def repl(match: re.Match[str]) -> str:
        nonlocal image_count, removed_images
        alt = match.group(1).strip()
        url = match.group(2).strip().strip("<>")
        local = resolve_local_image(source_md, url)
        if local is None:
            removed_images += 1
            return ""
        if REMOTE_IMAGE_NOISE_RE.search(url):
            removed_images += 1
            return ""
        if local not in copied:
            image_count += 1
            ext = local.suffix.lower() or ".jpg"
            dest = assets_dir / f"img-{image_count:03d}{ext}"
            assets_dir.mkdir(parents=True, exist_ok=True)
            shutil.copy2(local, dest)
            copied[local] = dest
        rel = os.path.relpath(copied[local], start=output_md.parent).replace(os.sep, "/")
        return f"![{alt}]({rel})"

    return MD_IMAGE_RE.sub(repl, text), image_count, removed_images


def load_manifest(input_root: Path) -> dict[str, dict[str, str]]:
    manifest_path = input_root / "manifest.csv"
    if not manifest_path.exists():
        return {}
    with manifest_path.open("r", encoding="utf-8-sig", newline="") as fh:
        rows = list(csv.DictReader(fh))
    return {row["output_md"]: row for row in rows if row.get("output_md")}


def main() -> int:
    args = parse_args()
    input_root = Path(args.input)
    output_root = Path(args.output)
    source_articles = input_root / "articles"
    if not source_articles.exists():
        raise RuntimeError(f"Missing source articles directory: {source_articles}")

    if output_root.exists():
        resolved = output_root.resolve()
        if resolved == input_root.resolve() or input_root.resolve() in resolved.parents:
            shutil.rmtree(output_root)
        else:
            raise RuntimeError(f"Refusing to clean unexpected output path: {output_root}")
    output_root.mkdir(parents=True, exist_ok=True)

    original_manifest = load_manifest(input_root)
    md_files = sorted(source_articles.rglob("*.md"), key=lambda p: str(p))
    results: list[CleanResult] = []
    category_counts: dict[str, int] = {}

    for index, md_path in enumerate(md_files, start=1):
        source_account = md_path.relative_to(source_articles).parts[0]
        raw = read_text(md_path)
        title = extract_title(md_path, raw)
        code, category = categorize(title, raw)
        category_counts[code] = category_counts.get(code, 0) + 1
        local_seq = category_counts[code]
        global_id = f"{code}-{local_seq:04d}"
        clean_title = safe_name(title)
        category_dir = output_root / "articles" / f"{code}-{category}"
        output_md = category_dir / f"{global_id}-{clean_title}.md"
        assets_dir = category_dir / "assets" / global_id

        cleaned, removed_lines = clean_markdown_text(raw)
        cleaned, image_count, removed_images = copy_and_relink_images(
            cleaned, md_path, output_md, assets_dir
        )
        if not HEADING_RE.search(cleaned):
            cleaned = f"# {title}\n\n{cleaned}"
        cleaned = f"<!-- material_id: {global_id}; category: {category} -->\n\n{cleaned}"
        write_text(output_md, cleaned)

        warning = "mojibake_possible" if MOJIBAKE_RE.search(cleaned[:1000]) else ""
        original = original_manifest.get(str(md_path), {})
        results.append(
            CleanResult(
                seq=index,
                code=global_id,
                category=category,
                title=title,
                source_account=source_account,
                source_path=original.get("source_md", str(md_path)),
                output_path=str(output_md),
                image_count=image_count,
                removed_lines=removed_lines,
                removed_images=removed_images,
                warning=warning,
            )
        )

    manifest_path = output_root / "manifest.csv"
    with manifest_path.open("w", encoding="utf-8-sig", newline="") as fh:
        fieldnames = [
            "seq",
            "code",
            "category",
            "title",
            "source_account",
            "source_path",
            "output_path",
            "image_count",
            "removed_lines",
            "removed_images",
            "warning",
        ]
        writer = csv.DictWriter(fh, fieldnames=fieldnames)
        writer.writeheader()
        for result in results:
            writer.writerow(result.__dict__)

    summary = {
        "created_at": datetime.now().isoformat(timespec="seconds"),
        "input_root": str(input_root),
        "output_root": str(output_root),
        "articles": len(results),
        "categories": {},
        "images_kept": sum(r.image_count for r in results),
        "images_removed": sum(r.removed_images for r in results),
        "lines_removed": sum(r.removed_lines for r in results),
        "warnings": sum(1 for r in results if r.warning),
    }
    for code, count in sorted(category_counts.items()):
        name = next((c["name"] for c in CATEGORIES if c["code"] == code), DEFAULT_CATEGORY["name"])
        summary["categories"][f"{code}-{name}"] = count
    write_text(output_root / "summary.json", json.dumps(summary, ensure_ascii=False, indent=2))
    write_text(
        output_root / "README.md",
        "\n".join(
            [
                "# 工程人数字化AI - 整理版素材库",
                "",
                f"创建时间：{summary['created_at']}",
                f"文章数量：{summary['articles']}",
                f"保留本地图片：{summary['images_kept']}",
                f"删除远程/头像/推广图片引用：{summary['images_removed']}",
                f"删除公众号元信息/推广行：{summary['lines_removed']}",
                "",
                "## 说明",
                "",
                "这是用于学习、选题和二次创作的素材库。正文已去掉公众号作者行、推广信息、项目招募、远程头像和无效图片链接。",
                "来源保存在 `manifest.csv`，用于内部追溯。对外发布时应基于素材重新组织、加入自己的经验和判断，不应直接冒充原创。",
                "",
                "## 目录",
                "",
                "- `articles/`：按分类编号后的 Markdown 与本地图片。",
                "- `manifest.csv`：编号、分类、原始来源和输出路径。",
                "- `summary.json`：统计信息。",
                "",
            ]
        ),
    )
    print(json.dumps(summary, ensure_ascii=False, indent=2))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
