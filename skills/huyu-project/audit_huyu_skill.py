#!/usr/bin/env python
# -*- coding: utf-8 -*-
"""
鄠邑 skill 运行审计脚本。

作用：
1. 对照 SKILL.md 中声明的能力，检查仓库内是否存在对应脚本/资料。
2. 输出当前模块状态、缺口、自我进化能力判断。
3. 为后续资料补强提供统一审计口径。
"""

from __future__ import annotations

from dataclasses import dataclass
from pathlib import Path
import argparse
import json


ROOT = Path(__file__).resolve().parent
REFERENCES = ROOT / "references"


@dataclass
class ModuleCheck:
    name: str
    expected: list[str]
    description: str


MODULES = [
    ModuleCheck(
        name="文档生成主能力",
        expected=[
            "gen_sanwei_report.py",
            "update_sanwei_files.py",
            "regenerate_sanwei_files.py",
        ],
        description="当前仓库内实际存在的资料生成脚本，主要聚焦三违专项资料。",
    ),
    ModuleCheck(
        name="OCR能力",
        expected=[
            "scripts/baidu_ocr.py",
        ],
        description="SKILL.md 声明存在 OCR，但本目录下未见脚本时需判定为缺失。",
    ),
    ModuleCheck(
        name="施工日报联动",
        expected=[
            "gen_daily_inspector.py",
            "references/construction_progress.md",
        ],
        description="日报检查联动能力需要脚本和知识库同时存在。",
    ),
    ModuleCheck(
        name="会议/专项检查方案生成",
        expected=[
            "gen_meeting_planner.py",
        ],
        description="按施工阶段生成会议方案和专项检查方案。",
    ),
    ModuleCheck(
        name="桌面资料同步",
        expected=[
            "gen_desktop_folders.py",
        ],
        description="把生成资料同步到桌面考核资料目录。",
    ),
    ModuleCheck(
        name="项目知识库",
        expected=[
            "references/project_info.md",
            "references/construction_progress.md",
            "references/prerequisites.md",
        ],
        description="项目画像、进度、前置条件等静态知识库。",
    ),
]


def evaluate_modules() -> list[dict]:
    rows = []
    for module in MODULES:
        existing = []
        missing = []
        for relative in module.expected:
            target = ROOT / relative
            if target.exists():
                existing.append(relative)
            else:
                missing.append(relative)
        if not missing:
            status = "implemented"
        elif existing:
            status = "partial"
        else:
            status = "missing"
        rows.append(
            {
                "name": module.name,
                "status": status,
                "existing": existing,
                "missing": missing,
                "description": module.description,
            }
        )
    return rows


def evaluate_self_evolution() -> dict:
    local_kb = all(
        (REFERENCES / name).exists()
        for name in ["project_info.md", "construction_progress.md"]
    )
    external_memory_hint = Path(r"C:\Users\19586\.workbuddy\memory").exists()
    external_trace_hint = Path(r"C:\Users\19586\.workbuddy\traces").exists()
    missing_core_loop = [
        "没有发现自动读取 WorkBuddy 记忆/日志并反写 skill 的代码",
        "没有发现自动校验新资料后修订模板脚本的闭环",
        "没有发现执行结果回写知识库并触发下一步生成的统一调度器",
    ]
    level = "L1-辅助增强"
    conclusion = (
        "具备静态知识库和人工可调用脚本，但不具备自动观察、自动修订、自动验证的自我进化闭环。"
    )
    return {
        "level": level,
        "local_knowledge_base": local_kb,
        "external_memory_hint": external_memory_hint,
        "external_trace_hint": external_trace_hint,
        "missing_core_loop": missing_core_loop,
        "conclusion": conclusion,
    }


def render_markdown(module_rows: list[dict], evolution: dict) -> str:
    lines = [
        "# 鄠邑 Skill 运行审计报告",
        "",
        "## 1. 模块状态",
        "",
        "| 模块 | 状态 | 已存在 | 缺失 |",
        "|---|---|---|---|",
    ]
    for row in module_rows:
        existing = "<br>".join(row["existing"]) if row["existing"] else "-"
        missing = "<br>".join(row["missing"]) if row["missing"] else "-"
        lines.append(f"| {row['name']} | {row['status']} | {existing} | {missing} |")

    lines.extend(
        [
            "",
            "## 2. 自我进化判断",
            "",
            f"- 判定等级：`{evolution['level']}`",
            f"- 结论：{evolution['conclusion']}",
            f"- 本地知识库：`{evolution['local_knowledge_base']}`",
            f"- WorkBuddy 记忆目录可见：`{evolution['external_memory_hint']}`",
            f"- WorkBuddy trace 目录可见：`{evolution['external_trace_hint']}`",
            "",
            "## 3. 缺失闭环",
            "",
        ]
    )
    for item in evolution["missing_core_loop"]:
        lines.append(f"- {item}")

    lines.extend(
        [
            "",
            "## 4. 建议",
            "",
            "- 把新增资料来源、检查表、整改记录先固化到 references，再驱动脚本生成。",
            "- 先补 `gen_daily_inspector.py`、`gen_meeting_planner.py`、`gen_desktop_folders.py` 的最小可用版本。",
            "- 后续再接入 WorkBuddy 日志/记忆做半自动补强，不要先宣称已自进化。",
            "",
        ]
    )
    return "\n".join(lines)


def main() -> None:
    parser = argparse.ArgumentParser(description="Audit huyu-project skill status")
    parser.add_argument("--json", action="store_true", help="输出 JSON")
    parser.add_argument("--output", type=Path, help="输出到指定文件")
    args = parser.parse_args()

    module_rows = evaluate_modules()
    evolution = evaluate_self_evolution()

    payload = {
        "modules": module_rows,
        "self_evolution": evolution,
    }

    if args.json:
        content = json.dumps(payload, ensure_ascii=False, indent=2)
    else:
        content = render_markdown(module_rows, evolution)

    if args.output:
        args.output.write_text(content, encoding="utf-8")
    else:
        print(content)


if __name__ == "__main__":
    main()
