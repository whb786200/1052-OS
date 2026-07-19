#!/usr/bin/env python3
"""Build one platform-neutral Skill ZIP for each of three distinct daily tracks."""

from __future__ import annotations

import argparse
import csv
import hashlib
import importlib.util
import json
import os
import shutil
import subprocess
import sys
from pathlib import Path


WORKSPACE = Path(__file__).resolve().parents[1]
ARTIFACTS = WORKSPACE / "artifacts" / "astron-skillhub"
REBUILD_SCRIPT = WORKSPACE / "scripts" / "rebuild_platform_neutral_competition_zips.py"
AUDIT_SCRIPT = WORKSPACE / "scripts" / "audit_platform_neutral_skill_zips.py"


def load_module(path: Path, name: str):
    spec = importlib.util.spec_from_file_location(name, path)
    if spec is None or spec.loader is None:
        raise RuntimeError(f"无法加载模块: {path}")
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    return module


def write_text(path: Path, text: str) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(text.rstrip() + "\n", encoding="utf-8")


def safe_replace_directory(path: Path, allowed_parent: Path, replace: bool) -> None:
    resolved = path.resolve()
    parent = allowed_parent.resolve()
    if parent not in resolved.parents:
        raise RuntimeError(f"目标目录超出允许范围: {resolved}")
    if resolved.exists():
        if not replace:
            raise RuntimeError(f"目标目录已存在，使用 --replace 更新: {resolved}")
        shutil.rmtree(resolved)
    resolved.mkdir(parents=True, exist_ok=True)


def run_skill_test(source_dir: Path) -> dict[str, object]:
    test_file = source_dir / "scripts" / "test_skill.py"
    if not test_file.exists():
        return {"passed": False, "error": "缺少 scripts/test_skill.py"}
    completed = subprocess.run(
        [sys.executable, str(test_file)],
        cwd=source_dir,
        text=True,
        encoding="utf-8",
        env={**os.environ, "PYTHONIOENCODING": "utf-8", "PYTHONUTF8": "1"},
        capture_output=True,
        timeout=60,
        check=False,
    )
    return {
        "passed": completed.returncode == 0,
        "returncode": completed.returncode,
        "stdout": completed.stdout.strip(),
        "stderr": completed.stderr.strip(),
    }


def copy_platform_neutral_source(rebuild_module, source_dir: Path, target_dir: Path) -> None:
    target_dir.mkdir(parents=True, exist_ok=True)
    for path, relative in rebuild_module.iter_files(source_dir):
        rebuild_module.check_platform_neutral(path, relative)
        destination = target_dir / relative
        destination.parent.mkdir(parents=True, exist_ok=True)
        shutil.copy2(path, destination)


def build_readme(config: dict, rows: list[dict[str, str]]) -> str:
    lines = [
        f"# {config['date']} 今日三个赛道上传包",
        "",
        f"规则：{config['rule']}。本目录只保留今天应提交的三个平台中立 ZIP。",
        "",
        "| 顺序 | 赛道 | Skill | 优选依据 |",
        "| ---: | --- | --- | --- |",
    ]
    for row in rows:
        lines.append(f"| {row['顺序']} | {row['赛道']} | {row['Skill名称']} | {row['优选依据']} |")
    lines.extend(
        [
            "",
            "## 提交步骤",
            "",
            "1. 从赛题页面进入作品提交，不要绕过赛题页面直接在技能市场上传。",
            "2. 页面作品名称必须与 ZIP 文件名和 `SKILL.md` 中的 `name` 完全一致。",
            "3. 每个作品保存赛题页面、ZIP 文件名、作品名称和提交结果截图。",
            "4. 三个作品提交后完成训练营打卡并保存截图。",
            "",
            "## 本地校验",
            "",
            "- 三个 Skill 的测试脚本全部通过。",
            "- ZIP 不包含 `agents/` 等平台专属元数据。",
            "- ZIP 内无平台命名残留、嵌套压缩包、凭证或非 UTF-8 文本。",
            "- frontmatter 仅包含 `name` 和 `description`。",
        ]
    )
    return "\n".join(lines)


def build(config_path: Path, replace: bool) -> dict[str, object]:
    config = json.loads(config_path.read_text(encoding="utf-8"))
    skills = config.get("skills")
    if not isinstance(skills, list) or len(skills) != 3:
        raise RuntimeError("当天配置必须正好包含三个 Skill")
    tracks = [str(item.get("track", "")) for item in skills]
    names = [str(item.get("name", "")) for item in skills]
    if len(set(tracks)) != 3:
        raise RuntimeError(f"当天三个 Skill 必须来自不同赛道: {tracks}")
    if len(set(names)) != 3:
        raise RuntimeError(f"当天 Skill 名称重复: {names}")

    date_token = str(config["date"]).replace("-", "")
    batch_slug = str(config.get("batch_slug", "")).strip()
    batch_suffix = f"-{batch_slug}" if batch_slug else ""
    output = ARTIFACTS / f"daily-upload-{date_token}{batch_suffix}"
    desktop_label = str(
        config.get("desktop_label")
        or f"讯飞AI开发者大赛-今日上传3个Skill-{date_token}{batch_suffix}"
    )
    desktop = Path("D:/Users/19586/Desktop") / desktop_label
    safe_replace_directory(output, ARTIFACTS, replace)
    safe_replace_directory(desktop, Path("D:/Users/19586/Desktop"), replace)

    rebuild_module = load_module(REBUILD_SCRIPT, "neutral_rebuild")
    audit_module = load_module(AUDIT_SCRIPT, "neutral_audit")
    official_validator = audit_module.load_validator()
    rows: list[dict[str, str]] = []
    tests: dict[str, dict[str, object]] = {}
    strict_failures: dict[str, list[str]] = {}

    for item in sorted(skills, key=lambda value: int(value["order"])):
        source_dir = WORKSPACE / item["source"]
        name = str(item["name"])
        order = int(item["order"])
        track = str(item["track"])
        test_result = run_skill_test(source_dir)
        tests[name] = test_result
        if not test_result["passed"]:
            raise RuntimeError(f"Skill 测试失败 {name}: {test_result}")

        track_folder = f"{order:02d}-{track}"
        copy_platform_neutral_source(rebuild_module, source_dir, output / track_folder / name)
        zip_path = output / "ZIP提交包" / track_folder / f"{name}.zip"
        rebuild_module.package(source_dir, zip_path, name)
        errors = audit_module.audit_zip(zip_path, official_validator)
        if errors:
            strict_failures[str(zip_path.relative_to(output))] = errors
        screenshot_dir = output / "提交截图" / f"{order:02d}-{name}"
        screenshot_dir.mkdir(parents=True, exist_ok=True)
        rows.append(
            {
                "顺序": str(order),
                "赛道": track,
                "赛题链接": str(item["url"]),
                "Skill名称": name,
                "ZIP": str(zip_path.relative_to(output)),
                "SHA256": hashlib.sha256(zip_path.read_bytes()).hexdigest().upper(),
                "优选依据": str(item["reason"]),
                "提交状态": "待人工上传",
            }
        )

    report = {
        "passed": len(rows) == 3 and len(set(tracks)) == 3 and not strict_failures and all(item["passed"] for item in tests.values()),
        "date": config["date"],
        "track_count": len(set(tracks)),
        "skill_count": len(rows),
        "tests": tests,
        "strict_failures": strict_failures,
    }
    write_text(output / "README.md", build_readme(config, rows))
    write_text(output / "构建与审计结果.json", json.dumps(report, ensure_ascii=False, indent=2))
    with (output / "今日上传清单.csv").open("w", encoding="utf-8-sig", newline="") as handle:
        writer = csv.DictWriter(handle, fieldnames=list(rows[0].keys()))
        writer.writeheader()
        writer.writerows(rows)
    if not report["passed"]:
        raise RuntimeError(json.dumps(report, ensure_ascii=False))

    for row in rows:
        source_zip = output / row["ZIP"]
        shutil.copy2(source_zip, desktop / source_zip.name)
    return {**report, "output": str(output), "desktop": str(desktop)}


def main() -> int:
    parser = argparse.ArgumentParser()
    parser.add_argument("config")
    parser.add_argument("--replace", action="store_true")
    args = parser.parse_args()
    try:
        report = build(Path(args.config), args.replace)
    except (OSError, ValueError, json.JSONDecodeError, RuntimeError, subprocess.TimeoutExpired) as exc:
        print(json.dumps({"passed": False, "error": str(exc)}, ensure_ascii=False, indent=2))
        return 1
    print(json.dumps(report, ensure_ascii=False, indent=2))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
