#!/usr/bin/env python3
"""Collect downloaded WeChat Markdown articles into a local asset archive.

The script keeps source directories read-only. It copies Markdown files and
matching local images into a new archive, rewrites Markdown image links to local
relative paths, and skips QR-code images.
"""

from __future__ import annotations

import argparse
import csv
import hashlib
import json
import os
import re
import shutil
import sys
from dataclasses import dataclass, field
from datetime import datetime
from pathlib import Path
from typing import Iterable


IMAGE_EXTS = {".jpg", ".jpeg", ".png", ".gif", ".webp", ".bmp"}
MD_IMAGE_RE = re.compile(r"!\[([^\]]*)\]\(([^)\n]+)\)")
TIMESTAMP_RE = re.compile(r"^\[(\d{8,14})\](.*)$")
NUM_SUFFIX_RE = re.compile(r"_(\d+)(?:\.[^.]+)?$")
WINDOWS_BAD_CHARS_RE = re.compile(r'[<>:"/\\|?*\x00-\x1f]')


try:
    import cv2  # type: ignore
    import numpy as np  # type: ignore

    CV2_AVAILABLE = True
except Exception:
    cv2 = None
    np = None
    CV2_AVAILABLE = False


@dataclass
class ImageDecision:
    is_qr: bool
    reason: str = ""
    decoded: str = ""


@dataclass
class ArticleResult:
    account: str
    title: str
    timestamp: str
    source_md: str
    output_md: str
    output_assets_dir: str
    local_images_linked: int = 0
    local_images_extra: int = 0
    qr_images_removed: int = 0
    unmatched_image_links: int = 0
    copied_cover: bool = False


@dataclass
class SourceIndex:
    source_dir: Path
    image_root: Path
    cover_root: Path
    image_dirs: list[Path] = field(default_factory=list)
    image_files: list[Path] = field(default_factory=list)
    cover_files: list[Path] = field(default_factory=list)


def parse_args() -> argparse.Namespace:
    parser = argparse.ArgumentParser()
    parser.add_argument("--output", required=True, help="Archive output directory.")
    parser.add_argument("--source", action="append", default=[], help="Source account directory.")
    parser.add_argument(
        "--append-extra-images",
        action=argparse.BooleanOptionalAction,
        default=True,
        help="Append non-QR local images that were not referenced in Markdown.",
    )
    parser.add_argument(
        "--qr-mode",
        choices=("fast", "full", "none"),
        default="fast",
        help="QR detection mode. fast scans likely QR images only; full scans every image.",
    )
    parser.add_argument(
        "--clean-output",
        action=argparse.BooleanOptionalAction,
        default=True,
        help="Clean generated archive folders before running.",
    )
    return parser.parse_args()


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


def safe_filename(name: str, fallback: str = "untitled", max_len: int = 110) -> str:
    cleaned = WINDOWS_BAD_CHARS_RE.sub("_", name).strip().strip(".")
    cleaned = re.sub(r"\s+", " ", cleaned)
    cleaned = cleaned or fallback
    if len(cleaned) <= max_len:
        return cleaned
    suffix = Path(cleaned).suffix
    stem = cleaned[: -len(suffix)] if suffix else cleaned
    digest = hashlib.sha1(cleaned.encode("utf-8")).hexdigest()[:8]
    reserved = len(suffix) + len(digest) + 1
    keep = max(20, max_len - reserved)
    return f"{stem[:keep]}-{digest}{suffix}"


def normalize_name(name: str) -> str:
    stem = Path(name).stem
    stem = TIMESTAMP_RE.sub(r"\2", stem)
    return "".join(ch.lower() for ch in stem if ch.isalnum())


def parse_article_name(md_path: Path) -> tuple[str, str]:
    stem = md_path.stem
    match = TIMESTAMP_RE.match(stem)
    if not match:
        return "", stem
    timestamp = match.group(1)
    title = match.group(2).strip() or stem
    return timestamp, title


def unique_path(path: Path) -> Path:
    if not path.exists():
        return path
    stem = path.stem
    suffix = path.suffix
    for idx in range(2, 10000):
        candidate = path.with_name(f"{stem}-{idx}{suffix}")
        if not candidate.exists():
            return candidate
    raise RuntimeError(f"Could not make unique path for {path}")


def rel_link(from_file: Path, to_file: Path) -> str:
    rel = os.path.relpath(to_file, start=from_file.parent)
    return rel.replace(os.sep, "/")


def iter_image_files(root: Path) -> Iterable[Path]:
    if not root.exists():
        return []
    return (p for p in root.rglob("*") if p.is_file() and p.suffix.lower() in IMAGE_EXTS)


def build_source_index(source_dir: Path) -> SourceIndex:
    image_root = source_dir / "图片"
    cover_root = source_dir / "封面"
    image_dirs = [p for p in image_root.iterdir() if p.is_dir()] if image_root.exists() else []
    image_files = list(iter_image_files(image_root)) if image_root.exists() else []
    cover_files = list(iter_image_files(cover_root)) if cover_root.exists() else []
    return SourceIndex(
        source_dir=source_dir,
        image_root=image_root,
        cover_root=cover_root,
        image_dirs=image_dirs,
        image_files=image_files,
        cover_files=cover_files,
    )


def file_hash(path: Path) -> str:
    h = hashlib.sha256()
    with path.open("rb") as fh:
        for chunk in iter(lambda: fh.read(1024 * 1024), b""):
            h.update(chunk)
    return h.hexdigest()


def find_cover_file(index: SourceIndex, timestamp: str, title: str) -> Path | None:
    if not index.cover_files:
        return None
    norm_title = normalize_name(title)
    scored: list[tuple[int, Path]] = []
    for path in index.cover_files:
        score = 0
        name = path.name
        norm_name = normalize_name(name)
        if timestamp and name.startswith(f"[{timestamp}]"):
            score += 100
        if norm_title and norm_title in norm_name:
            score += 40
        if norm_title and norm_name in norm_title:
            score += 20
        if score:
            scored.append((score, path))
    if not scored:
        return None
    scored.sort(key=lambda item: (item[0], -len(item[1].name)), reverse=True)
    return scored[0][1]


def image_sort_key(path: Path) -> tuple[int, str]:
    match = NUM_SUFFIX_RE.search(path.name)
    if match:
        return (int(match.group(1)), path.name)
    return (10_000, path.name)


def find_article_image_files(index: SourceIndex, timestamp: str, title: str) -> list[Path]:
    norm_title = normalize_name(title)
    scored_dirs: list[tuple[int, Path]] = []
    for directory in index.image_dirs:
        norm_dir = normalize_name(directory.name)
        score = 0
        if norm_title and norm_dir == norm_title:
            score += 100
        elif norm_title and (norm_title in norm_dir or norm_dir in norm_title) and min(
            len(norm_title), len(norm_dir)
        ) >= 6:
            score += 70
        if timestamp:
            try:
                if any(p.is_file() and timestamp in p.name for p in directory.iterdir()):
                    score += 90
            except OSError:
                pass
        if score:
            scored_dirs.append((score, directory))

    if scored_dirs:
        scored_dirs.sort(key=lambda item: item[0], reverse=True)
        files = [
            p
            for p in scored_dirs[0][1].rglob("*")
            if p.is_file() and p.suffix.lower() in IMAGE_EXTS
        ]
        if timestamp and any(timestamp in p.name for p in files):
            files = [p for p in files if timestamp in p.name]
        return sorted(files, key=image_sort_key)

    if timestamp:
        files = [p for p in index.image_files if timestamp in p.name]
        return sorted(files, key=image_sort_key)
    return []


def looks_like_qr_candidate(path: Path) -> bool:
    lowered = path.name.lower()
    if any(token in lowered for token in ("qrcode", "qr-code", "_qr.")):
        return True
    if any(token in path.name for token in ("二维码", "扫码", "微信", "关注", "联系我", "私信")):
        return True
    try:
        size = path.stat().st_size
    except OSError:
        return False
    return size <= 180_000


def decode_qr(path: Path, mode: str = "fast") -> ImageDecision:
    lowered = path.name.lower()
    if any(token in lowered for token in ("qrcode", "qr-code", "_qr.")):
        return ImageDecision(True, "filename_keyword", "")
    if mode == "none":
        return ImageDecision(False, "qr_scan_disabled", "")
    if mode == "fast" and not looks_like_qr_candidate(path):
        return ImageDecision(False, "not_qr_candidate_fast", "")
    if not CV2_AVAILABLE:
        return ImageDecision(False, "cv2_unavailable", "")
    try:
        data = np.fromfile(str(path), dtype=np.uint8)
        image = cv2.imdecode(data, cv2.IMREAD_COLOR)
        if image is None:
            return ImageDecision(False, "unreadable_image", "")
        detector = cv2.QRCodeDetector()
        ok, decoded_info, points, _ = detector.detectAndDecodeMulti(image)
        if ok and points is not None:
            decoded = " | ".join([item for item in decoded_info if item])
            return ImageDecision(True, "opencv_qr_multi", decoded)
        decoded, points, _ = detector.detectAndDecode(image)
        if decoded or points is not None:
            return ImageDecision(True, "opencv_qr", decoded or "")
    except Exception as exc:
        return ImageDecision(False, f"qr_scan_error:{exc.__class__.__name__}", "")
    return ImageDecision(False, "not_qr", "")


def copy_asset(src: Path, assets_dir: Path, preferred_name: str) -> Path:
    assets_dir.mkdir(parents=True, exist_ok=True)
    dest = unique_path(assets_dir / safe_filename(preferred_name, src.name))
    shutil.copy2(src, dest)
    return dest


def clean_wechat_boilerplate(text: str) -> str:
    text = re.sub(r"\[([^\]]+)\]\(javascript:[^)]+\)", r"\1", text)
    text = text.replace("javascript:void\\(0\\);", "")
    text = text.replace("javascript:void(0);", "")
    drop_lines = {
        "在小说阅读器读本章",
        "去阅读",
        "喜欢此内容的人还喜欢",
        "看一看",
        "阅读原文",
        "继续滑动看下一个",
    }
    cleaned_lines: list[str] = []
    for line in text.splitlines():
        if line.strip() in drop_lines:
            continue
        cleaned_lines.append(line.rstrip())
    text = "\n".join(cleaned_lines)
    text = re.sub(r"\n{4,}", "\n\n\n", text)
    return text.strip() + "\n"


def is_cover_link(alt: str, url: str, image_index: int) -> bool:
    lowered_alt = alt.lower()
    lowered_url = url.lower()
    if "cover" in lowered_alt:
        return True
    if image_index == 0 and "mmbiz.qpic.cn" in lowered_url and "/0?" in lowered_url:
        return True
    return False


def strip_url_wrapping(url: str) -> str:
    url = url.strip()
    if len(url) >= 2 and url[0] == "<" and url[-1] == ">":
        return url[1:-1].strip()
    return url


def local_path_from_url(md_path: Path, url: str) -> Path | None:
    clean = strip_url_wrapping(url)
    if re.match(r"^[a-zA-Z][a-zA-Z0-9+.-]*:", clean):
        return None
    candidate = (md_path.parent / clean).resolve()
    if candidate.exists() and candidate.is_file():
        return candidate
    return None


def process_article(
    md_path: Path,
    account: str,
    index: SourceIndex,
    output_root: Path,
    append_extra_images: bool,
    qr_mode: str,
    qr_rows: list[dict[str, str]],
    unmatched_rows: list[dict[str, str]],
) -> ArticleResult:
    timestamp, title = parse_article_name(md_path)
    article_stem = safe_filename(md_path.stem, max_len=80)
    account_articles_dir = output_root / "articles" / safe_filename(account, "account")
    assets_dir = account_articles_dir / "assets" / article_stem
    output_md = account_articles_dir / safe_filename(md_path.name, max_len=120)
    if assets_dir.exists():
        shutil.rmtree(assets_dir)

    text = clean_wechat_boilerplate(read_text(md_path))
    cover_file = find_cover_file(index, timestamp, title)
    image_files = find_article_image_files(index, timestamp, title)
    used_sources: set[Path] = set()
    copied_by_src: dict[Path, Path] = {}

    body_files: list[Path] = []
    for path in image_files:
        if cover_file and path.name == cover_file.name:
            continue
        if cover_file:
            try:
                if path.stat().st_size == cover_file.stat().st_size and normalize_name(path.name) == normalize_name(cover_file.name):
                    continue
            except OSError:
                pass
        body_files.append(path)

    result = ArticleResult(
        account=account,
        title=title,
        timestamp=timestamp,
        source_md=str(md_path),
        output_md=str(output_md),
        output_assets_dir=str(assets_dir),
    )

    body_cursor = 0
    image_index = 0

    def get_or_copy(src: Path, label: str) -> tuple[Path | None, ImageDecision]:
        mode = qr_mode
        if qr_mode == "fast" and not (label.startswith("extra-") or "qr" in src.name.lower()):
            mode = "none"
        decision = decode_qr(src, mode)
        if decision.is_qr:
            qr_rows.append(
                {
                    "account": account,
                    "article": md_path.name,
                    "source_image": str(src),
                    "reason": decision.reason,
                    "decoded": decision.decoded,
                }
            )
            result.qr_images_removed += 1
            used_sources.add(src)
            return None, decision
        if src in copied_by_src:
            return copied_by_src[src], decision
        preferred = f"{label}{src.suffix.lower()}"
        dest = copy_asset(src, assets_dir, preferred)
        copied_by_src[src] = dest
        used_sources.add(src)
        return dest, decision

    def replace_image(match: re.Match[str]) -> str:
        nonlocal body_cursor, image_index
        alt = match.group(1)
        url = strip_url_wrapping(match.group(2))
        mapped_src = local_path_from_url(md_path, url)
        label = f"image-{image_index + 1:03d}"

        if mapped_src is None and is_cover_link(alt, url, image_index) and cover_file:
            mapped_src = cover_file
            label = "cover"

        if mapped_src is None and not is_cover_link(alt, url, image_index):
            while body_cursor < len(body_files) and body_files[body_cursor] in used_sources:
                body_cursor += 1
            if body_cursor < len(body_files):
                mapped_src = body_files[body_cursor]
                body_cursor += 1

        image_index += 1

        if mapped_src is None:
            unmatched_rows.append(
                {
                    "account": account,
                    "article": md_path.name,
                    "image_url": url,
                    "note": "no_matching_local_asset",
                }
            )
            result.unmatched_image_links += 1
            return match.group(0)

        copied, decision = get_or_copy(mapped_src, label)
        if copied is None:
            return ""

        if label == "cover":
            result.copied_cover = True
        else:
            result.local_images_linked += 1
        return f"![{alt}]({rel_link(output_md, copied)})"

    rewritten = MD_IMAGE_RE.sub(replace_image, text)

    extra_links: list[str] = []
    if append_extra_images:
        extra_counter = 1
        for src in body_files:
            if src in used_sources:
                continue
            copied, decision = get_or_copy(src, f"extra-{extra_counter:03d}")
            if copied is None:
                continue
            result.local_images_extra += 1
            extra_links.append(f"![]({rel_link(output_md, copied)})")
            extra_counter += 1

    if extra_links:
        rewritten = rewritten.rstrip() + "\n\n## Extra local images\n\n" + "\n\n".join(extra_links) + "\n"

    write_text(output_md, rewritten)
    return result


def write_csv(path: Path, rows: list[dict[str, object]], fieldnames: list[str]) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    with path.open("w", encoding="utf-8-sig", newline="") as fh:
        writer = csv.DictWriter(fh, fieldnames=fieldnames)
        writer.writeheader()
        writer.writerows(rows)


def main() -> int:
    args = parse_args()
    output_root = Path(args.output)
    source_paths = [Path(item) for item in args.source]
    resolved_output = output_root.resolve()
    for source_path in source_paths:
        try:
            resolved_source = source_path.resolve()
        except OSError:
            continue
        if resolved_output == resolved_source or resolved_source in resolved_output.parents:
            raise RuntimeError(
                f"Output directory must not be inside a source directory: {output_root}"
            )
    output_root.mkdir(parents=True, exist_ok=True)
    if args.clean_output:
        for child_name in ("articles", "logs"):
            child = output_root / child_name
            if child.exists():
                shutil.rmtree(child)
        for file_name in ("manifest.csv", "summary.json", "README.md"):
            child = output_root / file_name
            if child.exists():
                child.unlink()
    logs_dir = output_root / "logs"
    logs_dir.mkdir(parents=True, exist_ok=True)

    missing_sources: list[str] = []
    results: list[ArticleResult] = []
    qr_rows: list[dict[str, str]] = []
    unmatched_rows: list[dict[str, str]] = []

    for source_arg in args.source:
        source_dir = Path(source_arg)
        if not source_dir.exists():
            missing_sources.append(source_arg)
            continue
        account = source_dir.name
        print(f"Processing {account}: {source_dir}", flush=True)
        index = build_source_index(source_dir)
        md_files = sorted(
            [
                p
                for p in source_dir.rglob("*.md")
                if p.is_file() and "图片" not in p.parts and "封面" not in p.parts
            ],
            key=lambda p: str(p),
        )
        print(f"  Markdown files: {len(md_files)}", flush=True)
        for md_path in md_files:
            results.append(
                process_article(
                    md_path,
                    account,
                    index,
                    output_root,
                    args.append_extra_images,
                    args.qr_mode,
                    qr_rows,
                    unmatched_rows,
                )
            )

    manifest_rows = [result.__dict__ for result in results]
    write_csv(
        output_root / "manifest.csv",
        manifest_rows,
        [
            "account",
            "title",
            "timestamp",
            "source_md",
            "output_md",
            "output_assets_dir",
            "local_images_linked",
            "local_images_extra",
            "qr_images_removed",
            "unmatched_image_links",
            "copied_cover",
        ],
    )
    write_csv(
        logs_dir / "removed_qr_images.csv",
        qr_rows,
        ["account", "article", "source_image", "reason", "decoded"],
    )
    write_csv(
        logs_dir / "unmatched_image_links.csv",
        unmatched_rows,
        ["account", "article", "image_url", "note"],
    )

    summary = {
        "created_at": datetime.now().isoformat(timespec="seconds"),
        "output_root": str(output_root),
        "sources_requested": args.source,
        "missing_sources": missing_sources,
        "articles": len(results),
        "local_images_linked": sum(r.local_images_linked for r in results),
        "local_images_extra": sum(r.local_images_extra for r in results),
        "qr_images_removed": sum(r.qr_images_removed for r in results),
        "unmatched_image_links": sum(r.unmatched_image_links for r in results),
        "cv2_available": CV2_AVAILABLE,
    }
    write_text(output_root / "summary.json", json.dumps(summary, ensure_ascii=False, indent=2))
    write_text(
        output_root / "README.md",
        "\n".join(
            [
                "# 工程人数字化 AI - 公众号素材库",
                "",
                f"创建时间：{summary['created_at']}",
                f"文章数量：{summary['articles']}",
                f"已在正文中本地化链接的图片：{summary['local_images_linked']}",
                f"已追加到文末的本地图片：{summary['local_images_extra']}",
                f"已剔除二维码图片：{summary['qr_images_removed']}",
                f"保留原远程链接的图片：{summary['unmatched_image_links']}",
                "",
                "## 目录说明",
                "",
                "- `articles/`：按公众号账号分组的清洗后 Markdown。",
                "- `articles/<账号>/assets/<文章名>/`：每篇文章对应的本地图片。",
                "- `manifest.csv`：文章索引，包含原始路径、输出路径、图片统计。",
                "- `logs/removed_qr_images.csv`：二维码图片删除记录。",
                "- `logs/unmatched_image_links.csv`：未匹配到本地文件、仍保留远程链接的图片。",
                "",
                "## 使用方式",
                "",
                "写公众号时直接打开 `articles/` 下的 Markdown。图片已改为相对路径，移动整篇文章及其 `assets/` 目录即可保持链接有效。",
                "",
            ]
        ),
    )

    print(json.dumps(summary, ensure_ascii=False, indent=2), flush=True)
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
