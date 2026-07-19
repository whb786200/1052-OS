from __future__ import annotations

import argparse
from dataclasses import dataclass
from datetime import date
from pathlib import Path
import re


SLOTS = ["01-main", "02-iceberg", "03-game", "04-event", "05-fate"]
BASE_NAMES = {f"{slot}.png" for slot in SLOTS}
VERSION_RE = re.compile(r"^(v\d+)-(01-main|02-iceberg|03-game|04-event|05-fate)\.png$", re.IGNORECASE)


@dataclass
class PersonStatus:
    category: str
    person: str
    has_base: bool
    has_v2: bool
    has_v3: bool


def person_dirs(root: Path) -> list[Path]:
    dirs: list[Path] = []
    for category in sorted([p for p in root.iterdir() if p.is_dir()]):
        people = [p for p in category.iterdir() if p.is_dir()]
        dirs.extend(sorted(people, key=lambda p: p.name))
    return dirs


def detect_versions(files: list[str]) -> dict[str, set[str]]:
    found: dict[str, set[str]] = {}
    for name in files:
        match = VERSION_RE.match(name)
        if not match:
            continue
        version, slot = match.groups()
        found.setdefault(version.lower(), set()).add(slot)
    return found


def inspect_person(path: Path) -> PersonStatus:
    files = [p.name for p in path.iterdir() if p.is_file()]
    versions = detect_versions(files)
    return PersonStatus(
        category=path.parent.name,
        person=path.name,
        has_base=BASE_NAMES.issubset(set(files)),
        has_v2=set(SLOTS).issubset(versions.get("v2", set())),
        has_v3=set(SLOTS).issubset(versions.get("v3", set())),
    )


def build_markdown(root: Path, statuses: list[PersonStatus]) -> str:
    total = len(statuses)
    done_v2 = sum(1 for s in statuses if s.has_v2)
    done_v3 = sum(1 for s in statuses if s.has_v3)
    pending_v3 = [s for s in statuses if not s.has_v3]
    completed_v3 = [s for s in statuses if s.has_v3]

    lines: list[str] = []
    lines.append("# 项目进度盘点")
    lines.append("")
    lines.append(f"更新日期：{date.today().isoformat()}")
    lines.append("")
    lines.append("## 当前状态")
    lines.append("")
    lines.append(f"- 工作目录：`{root}`")
    lines.append(f"- 人物总数：{total}")
    lines.append(f"- 已完成 `v2` 五张组图：{done_v2} / {total}")
    lines.append(f"- 已完成 `v3` 五张组图：{done_v3} / {total}")
    lines.append(f"- 待补 `v3` 五张组图：{len(pending_v3)} / {total}")
    lines.append("")
    lines.append("## 已完成到 v3 的人物")
    lines.append("")
    if completed_v3:
        current_category = None
        for item in completed_v3:
            if item.category != current_category:
                current_category = item.category
                lines.append(f"### {current_category}")
                lines.append("")
            lines.append(f"- {item.person}")
        lines.append("")
    else:
        lines.append("- 暂无")
        lines.append("")

    lines.append("## 待补 v3 的人物")
    lines.append("")
    if pending_v3:
        current_category = None
        for item in pending_v3:
            if item.category != current_category:
                current_category = item.category
                lines.append(f"### {current_category}")
                lines.append("")
            lines.append(f"- {item.person}")
        lines.append("")
    else:
        lines.append("- 无")
        lines.append("")

    lines.append("## 建议续做顺序")
    lines.append("")
    if pending_v3:
        top = ", ".join(item.person for item in pending_v3[:6])
        lines.append(f"- 优先补已有早期稿但缺 `v3` 的人物：{top}")
        lines.append("- 再按传播优先级和叙事连续性继续补齐剩余人物")
    else:
        lines.append("- 当前没有待补 `v3` 人物")
    lines.append("")
    return "\n".join(lines)


def main() -> int:
    parser = argparse.ArgumentParser(description="Inventory a history iceberg series workspace.")
    parser.add_argument("root", help="Workspace root path")
    parser.add_argument("--write-markdown", action="store_true", help="Write a dated markdown progress note")
    args = parser.parse_args()

    root = Path(args.root)
    if not root.exists() or not root.is_dir():
        raise SystemExit(f"Workspace root does not exist or is not a directory: {root}")

    statuses = [inspect_person(path) for path in person_dirs(root)]
    total = len(statuses)
    done_v2 = sum(1 for s in statuses if s.has_v2)
    done_v3 = sum(1 for s in statuses if s.has_v3)

    print(f"Workspace: {root}")
    print(f"Total people: {total}")
    print(f"Complete v2 sets: {done_v2}/{total}")
    print(f"Complete v3 sets: {done_v3}/{total}")
    print("Pending v3:")
    for item in statuses:
        if not item.has_v3:
            print(f"- {item.category} / {item.person}")

    if args.write_markdown:
        output = root / f"03_项目进度盘点-{date.today().isoformat()}.md"
        output.write_text(build_markdown(root, statuses), encoding="utf-8")
        print(f"Wrote: {output}")

    return 0


if __name__ == "__main__":
    raise SystemExit(main())
