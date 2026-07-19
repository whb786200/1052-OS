#!/usr/bin/env python3
"""Create a numbered, categorized cleaned archive for AI learning Markdown files."""

from __future__ import annotations

import argparse
import csv
import json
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
        "code": "TR",
        "name": "AI趋势观察",
        "keywords": [
            "趋势",
            "时代",
            "未来",
            "AGI",
            "AI正在",
            "革命",
            "浪潮",
            "行业",
            "资本",
            "泡沫",
            "广告",
            "商业化",
            "分裂",
        ],
    },
    {
        "code": "PR",
        "name": "AI产品与商业",
        "keywords": [
            "产品",
            "商业",
            "创业",
            "公司",
            "用户",
            "增长",
            "MVP",
            "SaaS",
            "广告主",
            "收入",
            "付费",
            "平台",
        ],
    },
    {
        "code": "AG",
        "name": "Agent与编程",
        "keywords": [
            "Agent",
            "Claude",
            "Claude Code",
            "Codex",
            "Cursor",
            "MCP",
            "代码",
            "编程",
            "开发",
            "自动化",
            "工作流",
            "工具调用",
        ],
    },
    {
        "code": "IM",
        "name": "AI图像视频",
        "keywords": [
            "图像",
            "图片",
            "视频",
            "动画",
            "剪辑",
            "电影",
            "海报",
            "Midjourney",
            "即梦",
            "可灵",
            "Runway",
            "Veo",
            "生成图",
        ],
    },
    {
        "code": "KM",
        "name": "知识管理Obsidian",
        "keywords": [
            "Obsidian",
            "Vault",
            "Markdown",
            "双向链接",
            "元数据",
            "第二大脑",
            "知识库",
            "笔记",
            "知识管理",
        ],
    },
    {
        "code": "PM",
        "name": "提示词与方法论",
        "keywords": [
            "提示词",
            "Prompt",
            "方法论",
            "教程",
            "入门",
            "指南",
            "实战",
            "步骤",
            "怎么",
            "复盘",
        ],
    },
    {
        "code": "OF",
        "name": "AI办公学习",
        "keywords": [
            "办公",
            "学习",
            "效率",
            "PPT",
            "表格",
            "文档",
            "读书",
            "课程",
            "老师",
            "学生",
            "教育",
        ],
    },
]

DEFAULT_CATEGORY = {"code": "ZZ", "name": "待二次归类"}

GLOBAL_DROP_RE = re.compile(
    r"("
    r"关注该公众号|关注本公众号|关注公众号|扫二维码|二维码｜关注|微信公众号｜|公众号后台回复|"
    r"后台回复|回复关键词|一键领取|领取资料|添加我微信|加我微信|加微信|我的微信|"
    r"私信[「“\"]?|拉你进群|加入群聊|进群交流|知识星球|小报童|付费社群|"
    r"点击公众号进入后台|进入公众号后台私信|扫码关注|关注我哦|点个[“\"]?赞|在看|"
    r"项目招募|训练营报名|报名链接|转发本文|星球见|社群里|课程购买|购买链接"
    r")"
)

HEADER_DROP_RE = re.compile(r"(原创|作者|编辑|来源|发布于|微信号|公众号|阅读原文)")
TAIL_DROP_RE = re.compile(
    r"(关注|扫码|二维码|微信|私信|报名|课程|社群|训练营|知识星球|小报童|领取|后台回复|阅读原文|赞赏|转发)"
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
    return cleaned[:max_len].rstrip()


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


def strip_timestamp(stem: str) -> str:
    match = TIMESTAMP_RE.match(stem)
    if not match:
        return stem
    return match.group(2).strip() or stem


def extract_title(path: Path, text: str) -> str:
    match = HEADING_RE.search(text)
    if match:
        title = re.sub(r"\s+", " ", match.group(1)).strip()
        if title:
            return title
    return strip_timestamp(path.stem)


def categorize(title: str, text: str) -> tuple[str, str]:
    haystack = f"{title}\n{text[:5000]}".lower()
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


def should_drop_line(line: str, line_no: int, total_lines: int) -> bool:
    stripped = line.strip()
    if not stripped:
        return False
    if "![" in stripped and ("http" in stripped or "res.wx.qq.com" in stripped):
        return True
    if "res.wx.qq.com" in stripped or "mmbiz.qpic.cn" in stripped or "wx.qlogo.cn" in stripped:
        return True
    compact = re.sub(r"\s+", "", stripped)
    if compact in {
        "阅读原文",
        "继续滑动看下一个",
        "喜欢此内容的人还喜欢",
        "关注该公众号",
        "在小说阅读器读本章",
        "去阅读",
        "预览时标签不可点",
    }:
        return True
    if GLOBAL_DROP_RE.search(stripped):
        return True
    if line_no <= 14 and HEADER_DROP_RE.search(stripped):
        return True
    if line_no >= max(1, total_lines - 45) and TAIL_DROP_RE.search(stripped):
        return True
    if re.fullmatch(r"[_\-\*\s]{3,}", stripped):
        return True
    return False


def clean_text(text: str) -> tuple[str, int, int]:
    text = text.replace("javascript:void\\(0\\);", "").replace("javascript:void(0);", "")
    text = re.sub(r"\[([^\]]+)\]\(javascript:[^)]+\)", r"\1", text)
    removed_images = len(MD_IMAGE_RE.findall(text))
    text = MD_IMAGE_RE.sub("", text)
    lines = text.splitlines()
    kept: list[str] = []
    removed_lines = 0
    for idx, line in enumerate(lines, start=1):
        if should_drop_line(line, idx, len(lines)):
            removed_lines += 1
            continue
        kept.append(line.rstrip())
    text = "\n".join(kept)
    text = re.sub(r"\n{4,}", "\n\n\n", text)
    return text.strip() + "\n", removed_lines, removed_images


def load_manifest(input_root: Path) -> dict[str, dict[str, str]]:
    path = input_root / "manifest.csv"
    if not path.exists():
        return {}
    with path.open("r", encoding="utf-8-sig", newline="") as fh:
        rows = list(csv.DictReader(fh))
    return {row["OutputMd"]: row for row in rows if row.get("OutputMd")}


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

    manifest = load_manifest(input_root)
    md_files = sorted(source_articles.rglob("*.md"), key=lambda p: str(p))
    category_counts: dict[str, int] = {}
    results: list[CleanResult] = []

    for seq, md_path in enumerate(md_files, start=1):
        raw = read_text(md_path)
        title = extract_title(md_path, raw)
        code, category = categorize(title, raw)
        category_counts[code] = category_counts.get(code, 0) + 1
        material_id = f"{code}-{category_counts[code]:04d}"
        source_account = md_path.relative_to(source_articles).parts[0]
        out_dir = output_root / "articles" / f"{code}-{category}"
        out_path = out_dir / f"{material_id}-{safe_name(title)}.md"

        cleaned, removed_lines, removed_images = clean_text(raw)
        if not HEADING_RE.search(cleaned):
            cleaned = f"# {title}\n\n{cleaned}"
        cleaned = f"<!-- material_id: {material_id}; category: {category} -->\n\n{cleaned}"
        write_text(out_path, cleaned)

        source_row = manifest.get(str(md_path), {})
        results.append(
            CleanResult(
                seq=seq,
                code=material_id,
                category=category,
                title=title,
                source_account=source_account,
                source_path=source_row.get("SourceMd", str(md_path)),
                output_path=str(out_path),
                removed_lines=removed_lines,
                removed_images=removed_images,
                warning="mojibake_possible" if MOJIBAKE_RE.search(cleaned[:1000]) else "",
            )
        )

    with (output_root / "manifest.csv").open("w", encoding="utf-8-sig", newline="") as fh:
        fieldnames = [
            "seq",
            "code",
            "category",
            "title",
            "source_account",
            "source_path",
            "output_path",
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
        "images_removed": sum(r.removed_images for r in results),
        "lines_removed": sum(r.removed_lines for r in results),
        "warnings": sum(1 for r in results if r.warning),
        "note": "源目录仅含Markdown，未发现本地图片；整理版已删除Markdown中的远程图片引用。",
    }
    for code, count in sorted(category_counts.items()):
        name = next((c["name"] for c in CATEGORIES if c["code"] == code), DEFAULT_CATEGORY["name"])
        summary["categories"][f"{code}-{name}"] = count
    write_text(output_root / "summary.json", json.dumps(summary, ensure_ascii=False, indent=2))
    write_text(
        output_root / "README.md",
        "\n".join(
            [
                "# 学习AI教程 - 整理版素材库",
                "",
                f"创建时间：{summary['created_at']}",
                f"文章数量：{summary['articles']}",
                f"删除远程图片/头像/表情引用：{summary['images_removed']}",
                f"删除作者导流/项目推广等文本行：{summary['lines_removed']}",
                "",
                "## 说明",
                "",
                "这是用于学习、选题和二次创作的素材库。正文已去掉原作者导流、项目推广、二维码、远程图片等发布噪声。",
                "来源保存在 `manifest.csv`，用于内部追溯。对外发布时应基于素材重新组织、加入自己的经验和判断，不应直接冒充原创。",
                "",
                "## 目录",
                "",
                "- `articles/`：按分类编号后的 Markdown。",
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
