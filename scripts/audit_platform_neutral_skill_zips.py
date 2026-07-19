#!/usr/bin/env python3
"""Strict pre-submission audit for platform-neutral Agent Skill ZIPs."""

from __future__ import annotations

import argparse
import importlib.util
import json
import re
import zipfile
from pathlib import Path, PurePosixPath


WORKSPACE = Path(__file__).resolve().parents[1]
VALIDATOR_PATH = WORKSPACE / "artifacts" / "astron-skillhub" / "competition-portfolio-18-20260717" / "validate_skillhub_submission.py"
PLATFORM_TERM_RE = re.compile(r"openai|chatgpt|\bgpt(?:-|\d)|claude|codex|workbuddy|qoder|kimi", re.IGNORECASE)
TEXT_EXTENSIONS = {".md", ".txt", ".json", ".yaml", ".yml", ".py", ".js", ".ts", ".csv", ".html", ".css", ".xml"}
SECRET_PATTERNS = {
    "aws_key": re.compile(r"AKIA[A-Z0-9]{16}"),
    "github_token": re.compile(r"ghp_[A-Za-z0-9]{20,}"),
    "model_api_key": re.compile(r"sk-[A-Za-z0-9_-]{20,}"),
    "generic_secret": re.compile(r"(?i)(api_key|access_key|secret|password|token)\s*[:=]\s*[\"']?[^\s\"']{12,}"),
}
PLACEHOLDER_RE = re.compile(r"your|example|sample|placeholder|changeme|replace|dummy|mock|test|fake|todo|xxx|redacted", re.IGNORECASE)


def load_validator():
    spec = importlib.util.spec_from_file_location("skillhub_validator", VALIDATOR_PATH)
    if spec is None or spec.loader is None:
        raise RuntimeError("无法加载赛事验证器")
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    return module


def parse_frontmatter(text: str) -> tuple[dict[str, str], list[str]]:
    errors: list[str] = []
    match = re.match(r"^---\r?\n(.*?)\r?\n---\r?\n", text, re.DOTALL)
    if not match:
        return {}, ["SKILL.md 缺少标准 YAML frontmatter"]
    fields: dict[str, str] = {}
    keys: list[str] = []
    for line in match.group(1).splitlines():
        if not line.strip():
            continue
        if ":" not in line:
            errors.append(f"frontmatter 行格式错误: {line}")
            continue
        key, value = line.split(":", 1)
        key = key.strip()
        keys.append(key)
        fields[key] = value.strip()
    if keys != ["name", "description"]:
        errors.append(f"frontmatter 只能按顺序包含 name、description，当前为 {keys}")
    return fields, errors


def scan_secret(text: str) -> list[str]:
    hits: list[str] = []
    for label, pattern in SECRET_PATTERNS.items():
        for match in pattern.finditer(text):
            value = match.group(0)
            if not PLACEHOLDER_RE.search(value) and not re.fullmatch(r"[xX*\-]+", value):
                hits.append(label)
                break
    return hits


def audit_zip(zip_path: Path, official_validator) -> list[str]:
    errors = list(official_validator.validate_zip(zip_path))
    try:
        archive = zipfile.ZipFile(zip_path)
    except zipfile.BadZipFile:
        return errors + ["ZIP 文件损坏"]
    with archive:
        names = [name for name in archive.namelist() if not name.endswith("/")]
        top_levels = {PurePosixPath(name).parts[0] for name in names if PurePosixPath(name).parts}
        if len(top_levels) != 1:
            errors.append(f"ZIP 必须只有一个顶层目录，当前为 {sorted(top_levels)}")
        for name in names:
            path = PurePosixPath(name)
            lower_parts = {part.lower() for part in path.parts}
            if "agents" in lower_parts:
                errors.append(f"包含平台专属 agents 目录: {name}")
            if PLATFORM_TERM_RE.search(name):
                errors.append(f"文件路径包含平台命名: {name}")
            if path.suffix.lower() == ".zip":
                errors.append(f"包含嵌套 ZIP: {name}")
            if path.suffix.lower() not in TEXT_EXTENSIONS:
                continue
            try:
                text = archive.read(name).decode("utf-8")
            except UnicodeDecodeError:
                errors.append(f"文本不是 UTF-8: {name}")
                continue
            match = PLATFORM_TERM_RE.search(text)
            if match:
                errors.append(f"正文包含平台命名 {match.group(0)}: {name}")
            secrets = scan_secret(text)
            if secrets:
                errors.append(f"疑似凭证 {sorted(set(secrets))}: {name}")

        skill_entries = [name for name in names if PurePosixPath(name).name == "SKILL.md"]
        if len(skill_entries) != 1:
            errors.append(f"SKILL.md 数量必须为 1，当前为 {len(skill_entries)}")
            return sorted(set(errors))
        skill_text = archive.read(skill_entries[0]).decode("utf-8")
        fields, frontmatter_errors = parse_frontmatter(skill_text)
        errors.extend(frontmatter_errors)
        name = fields.get("name", "")
        description = fields.get("description", "")
        if name != zip_path.stem:
            errors.append(f"ZIP 文件名与 frontmatter name 不一致: {zip_path.stem} != {name}")
        if description.count("；") != 2:
            errors.append("description 必须使用两个中文分号分成三段")
        if "触发词：" not in description:
            errors.append("description 缺少触发词段")
        else:
            triggers = [item.strip() for item in description.split("触发词：", 1)[1].split("、") if item.strip()]
            if len(triggers) < 6:
                errors.append(f"触发词少于 6 个: {len(triggers)}")
    return sorted(set(errors))


def main() -> int:
    parser = argparse.ArgumentParser()
    parser.add_argument("zip_root")
    parser.add_argument("--report")
    args = parser.parse_args()
    root = Path(args.zip_root)
    validator = load_validator()
    zip_files = sorted(root.rglob("*.zip"))
    results = {str(path): audit_zip(path, validator) for path in zip_files}
    failures = {path: errors for path, errors in results.items() if errors}
    report = {"passed": bool(zip_files) and not failures, "zip_count": len(zip_files), "failures": failures}
    rendered = json.dumps(report, ensure_ascii=False, indent=2)
    if args.report:
        Path(args.report).write_text(rendered + "\n", encoding="utf-8")
    print(rendered)
    return 0 if report["passed"] else 1


if __name__ == "__main__":
    raise SystemExit(main())
