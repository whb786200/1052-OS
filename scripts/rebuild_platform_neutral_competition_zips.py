#!/usr/bin/env python3
"""Rebuild competition ZIPs without platform-specific metadata or naming."""

from __future__ import annotations

import argparse
import importlib.util
import json
import re
import shutil
import zipfile
from pathlib import Path


WORKSPACE = Path(__file__).resolve().parents[1]
ARTIFACTS = WORKSPACE / "artifacts" / "astron-skillhub"
PORTFOLIO = ARTIFACTS / "competition-portfolio-18-20260717"
VALIDATOR = PORTFOLIO / "validate_skillhub_submission.py"
PLATFORM_TERM_RE = re.compile(r"openai|chatgpt|\bgpt(?:-|\d)|claude|codex|workbuddy|qoder|kimi", re.IGNORECASE)
TEXT_EXTENSIONS = {".md", ".txt", ".json", ".yaml", ".yml", ".py", ".js", ".ts", ".csv", ".html", ".css", ".xml"}
SKIP_NAMES = {"agents", "__pycache__", ".git", ".DS_Store"}
SKIP_FILES = {"quality-report.json", "creator-memory.updated.json", "score-report.json", "topic-score-report.json"}

STANDALONE = (
    (
        ARTIFACTS / "creator-content-system-orchestrator",
        ARTIFACTS / "creator-content-system-orchestrator-submission",
        "创作者内容系统编排器",
    ),
    (
        ARTIFACTS / "ecommerce-enterprise-decision-research",
        ARTIFACTS / "ecommerce-enterprise-decision-research-submission",
        "电商企业决策调研器",
    ),
    (
        ARTIFACTS / "real-spoken-content-pipeline",
        ARTIFACTS / "real-spoken-content-pipeline-submission",
        "真实口播脚本生产线",
    ),
)


def load_validator():
    spec = importlib.util.spec_from_file_location("skillhub_validator", VALIDATOR)
    if spec is None or spec.loader is None:
        raise RuntimeError("无法加载赛事验证器")
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    return module


def iter_files(source_dir: Path):
    for path in sorted(source_dir.rglob("*")):
        if not path.is_file():
            continue
        relative = path.relative_to(source_dir)
        if any(part in SKIP_NAMES for part in relative.parts):
            continue
        if path.name in SKIP_FILES or path.suffix.lower() in {".pyc", ".zip"}:
            continue
        yield path, relative


def check_platform_neutral(path: Path, relative: Path) -> None:
    if PLATFORM_TERM_RE.search(relative.as_posix()):
        raise RuntimeError(f"文件路径包含平台命名: {relative}")
    if path.suffix.lower() not in TEXT_EXTENSIONS:
        return
    text = path.read_text(encoding="utf-8")
    match = PLATFORM_TERM_RE.search(text)
    if match:
        raise RuntimeError(f"文件正文包含平台命名 {match.group(0)}: {path}")


def package(source_dir: Path, zip_path: Path, skill_name: str) -> dict[str, object]:
    if not (source_dir / "SKILL.md").exists():
        raise RuntimeError(f"缺少 SKILL.md: {source_dir}")
    zip_path.parent.mkdir(parents=True, exist_ok=True)
    with zipfile.ZipFile(zip_path, "w", compression=zipfile.ZIP_DEFLATED) as archive:
        for path, relative in iter_files(source_dir):
            check_platform_neutral(path, relative)
            archive.write(path, (Path(skill_name) / relative).as_posix())
    return {"zip": str(zip_path), "size_bytes": zip_path.stat().st_size}


def find_portfolio_sources() -> dict[str, Path]:
    result: dict[str, Path] = {}
    for skill_file in PORTFOLIO.rglob("SKILL.md"):
        if "ZIP提交包" in skill_file.parts:
            continue
        source_dir = skill_file.parent
        text = skill_file.read_text(encoding="utf-8")
        match = re.search(r"^name:\s*(.+)$", text, re.MULTILINE)
        if not match:
            continue
        name = match.group(1).strip()
        if name in result:
            raise RuntimeError(f"Skill 名称重复: {name}")
        result[name] = source_dir
    return result


def rebuild(include_archive: bool) -> dict[str, object]:
    built: list[dict[str, object]] = []
    for source_dir, output_dir, skill_name in STANDALONE:
        built.append(package(source_dir, output_dir / f"{skill_name}.zip", skill_name))

    if include_archive:
        sources = find_portfolio_sources()
        for zip_path in sorted((PORTFOLIO / "ZIP提交包").rglob("*.zip")):
            skill_name = zip_path.stem
            source_dir = sources.get(skill_name)
            if source_dir is None:
                raise RuntimeError(f"找不到 ZIP 对应源目录: {skill_name}")
            built.append(package(source_dir, zip_path, skill_name))

    validator = load_validator()
    failures: dict[str, list[str]] = {}
    for item in built:
        zip_path = Path(str(item["zip"]))
        errors = validator.validate_zip(zip_path)
        if errors:
            failures[str(zip_path)] = errors
    return {"passed": not failures, "zip_count": len(built), "failures": failures, "built": built}


def main() -> int:
    parser = argparse.ArgumentParser()
    parser.add_argument("--skip-archive", action="store_true")
    parser.add_argument("--report")
    args = parser.parse_args()
    report = rebuild(include_archive=not args.skip_archive)
    rendered = json.dumps(report, ensure_ascii=False, indent=2)
    if args.report:
        Path(args.report).write_text(rendered + "\n", encoding="utf-8")
    print(rendered)
    return 0 if report["passed"] else 1


if __name__ == "__main__":
    raise SystemExit(main())
