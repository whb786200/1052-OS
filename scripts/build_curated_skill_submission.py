#!/usr/bin/env python3
"""Create a final three-tracks-by-three-skills submission shortlist."""

from __future__ import annotations

import csv
import importlib.util
import json
import re
import shutil
import zipfile
from pathlib import Path


WORKSPACE = Path(__file__).resolve().parents[1]
SOURCE = WORKSPACE / "artifacts" / "astron-skillhub" / "competition-portfolio-18-20260717"
CREATOR_SKILL = WORKSPACE / "artifacts" / "astron-skillhub" / "creator-content-system-orchestrator"
CREATOR_SUBMISSION = WORKSPACE / "artifacts" / "astron-skillhub" / "creator-content-system-orchestrator-submission"
ENTERPRISE_SKILL = WORKSPACE / "artifacts" / "astron-skillhub" / "ecommerce-enterprise-decision-research"
ENTERPRISE_SUBMISSION = WORKSPACE / "artifacts" / "astron-skillhub" / "ecommerce-enterprise-decision-research-submission"
SPOKEN_SKILL = WORKSPACE / "artifacts" / "astron-skillhub" / "real-spoken-content-pipeline"
SPOKEN_SUBMISSION = WORKSPACE / "artifacts" / "astron-skillhub" / "real-spoken-content-pipeline-submission"
OUTPUT = WORKSPACE / "artifacts" / "astron-skillhub" / "curated-submission-9-20260717"
DESKTOP = Path("D:/Users/19586/Desktop/讯飞AI开发者大赛-最终优选9个Skill-20260717")
SCREENSHOTS = WORKSPACE / "artifacts" / "astron-skillhub" / "submission-screenshots-20260717"
PLATFORM_TERM_RE = re.compile(r"openai|chatgpt|\bgpt(?:-|\d)|claude|codex|workbuddy|qoder|kimi", re.IGNORECASE)
TEXT_EXTENSIONS = {".md", ".txt", ".json", ".yaml", ".yml", ".py", ".js", ".ts", ".csv", ".html", ".css", ".xml"}
SKIP_NAMES = {"agents", "__pycache__", ".git", ".DS_Store"}
SKIP_FILES = {"quality-report.json", "creator-memory.updated.json", "score-report.json", "topic-score-report.json"}


SELECTION = (
    {
        "track_order": 1,
        "track": "全场景内容智能创作",
        "url": "https://challenge.xfyun.cn/h5/detail?type=FSCIC-Skill&ch=2026dsDW2",
        "skills": (
            ("创作者内容系统编排器", "主作品：以思想核、显式创作者记忆和人工决策点保留个人声音，贯通创作、分发与复盘。"),
            ("评论需求选题策划器", "真实需求驱动：把评论区高意图问题变成有证据的选题池。"),
            ("真实口播脚本生产线", "真人表达闭环：先做选题门禁和思想核，再生成逐句口播、证据镜头、发布 QA 与复盘资产。"),
        ),
    },
    {
        "track_order": 2,
        "track": "电商内容智能生成与用户洞察",
        "url": "https://challenge.xfyun.cn/h5/detail?type=ECGI-skill&ch=2026dsDW2",
        "skills": (
            ("电商企业决策调研器", "主作品：核验公司、品牌、店铺、商品和供应商实体，建立证据账本、竞品矩阵、准入评分与行动建议。"),
            ("评论需求证据分析器", "用户洞察：基于评论与回复计算需求量、急迫度、预算线索和研发优先级。"),
            ("商品卖点证据编译器", "内容与合规兼顾：只从参数、检测、评论和竞品证据生成卖点。"),
        ),
    },
    {
        "track_order": 3,
        "track": "政务公文智能处理",
        "url": "https://challenge.xfyun.cn/h5/detail?type=GDS-skill&ch=2026dsDW2",
        "skills": (
            ("采购文件歧义审校器", "主作品：定位采购文件中的资格、报价、结算和废标歧义。"),
            ("评审证据留痕整理器", "审计价值明确：把澄清、价格修正和决定依据整理成证据链。"),
            ("专家入库材料核验器", "真实办事痛点：减少注册、证书、推荐书和盖章材料反复退回。"),
        ),
    },
)


def find_skill_dir(name: str) -> Path:
    if name == "创作者内容系统编排器":
        if not (CREATOR_SKILL / "SKILL.md").exists():
            raise RuntimeError(f"Skill 目录不存在: {CREATOR_SKILL}")
        return CREATOR_SKILL
    if name == "电商企业决策调研器":
        if not (ENTERPRISE_SKILL / "SKILL.md").exists():
            raise RuntimeError(f"Skill 目录不存在: {ENTERPRISE_SKILL}")
        return ENTERPRISE_SKILL
    if name == "真实口播脚本生产线":
        if not (SPOKEN_SKILL / "SKILL.md").exists():
            raise RuntimeError(f"Skill 目录不存在: {SPOKEN_SKILL}")
        return SPOKEN_SKILL
    matches = [path for path in SOURCE.rglob(name) if path.is_dir() and (path / "SKILL.md").exists()]
    if len(matches) != 1:
        raise RuntimeError(f"Skill 目录匹配异常 {name}: {matches}")
    return matches[0]


def find_zip(name: str) -> Path:
    if name == "创作者内容系统编排器":
        path = CREATOR_SUBMISSION / f"{name}.zip"
        if not path.exists():
            raise RuntimeError(f"ZIP 不存在: {path}")
        return path
    if name == "电商企业决策调研器":
        path = ENTERPRISE_SUBMISSION / f"{name}.zip"
        if not path.exists():
            raise RuntimeError(f"ZIP 不存在: {path}")
        return path
    if name == "真实口播脚本生产线":
        path = SPOKEN_SUBMISSION / f"{name}.zip"
        if not path.exists():
            raise RuntimeError(f"ZIP 不存在: {path}")
        return path
    matches = list((SOURCE / "ZIP提交包").rglob(f"{name}.zip"))
    if len(matches) != 1:
        raise RuntimeError(f"ZIP 匹配异常 {name}: {matches}")
    return matches[0]


def write_text(path: Path, content: str) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(content.rstrip() + "\n", encoding="utf-8")


def iter_submission_files(source_dir: Path):
    for path in sorted(source_dir.rglob("*")):
        if not path.is_file():
            continue
        relative = path.relative_to(source_dir)
        if any(part in SKIP_NAMES for part in relative.parts):
            continue
        if path.name in SKIP_FILES or path.suffix.lower() in {".pyc", ".zip"}:
            continue
        yield path, relative


def validate_platform_neutral(path: Path, relative: Path) -> None:
    if PLATFORM_TERM_RE.search(relative.as_posix()):
        raise RuntimeError(f"文件路径包含平台命名残留: {relative}")
    if path.suffix.lower() not in TEXT_EXTENSIONS:
        return
    text = path.read_text(encoding="utf-8")
    match = PLATFORM_TERM_RE.search(text)
    if match:
        raise RuntimeError(f"文件正文包含平台命名残留 {match.group(0)}: {path}")


def copy_submission_source(source_dir: Path, target_dir: Path) -> None:
    target_dir.mkdir(parents=True, exist_ok=True)
    for path, relative in iter_submission_files(source_dir):
        validate_platform_neutral(path, relative)
        destination = target_dir / relative
        destination.parent.mkdir(parents=True, exist_ok=True)
        shutil.copy2(path, destination)


def package_submission(source_dir: Path, zip_path: Path, skill_name: str) -> None:
    zip_path.parent.mkdir(parents=True, exist_ok=True)
    with zipfile.ZipFile(zip_path, "w", compression=zipfile.ZIP_DEFLATED) as archive:
        for path, relative in iter_submission_files(source_dir):
            validate_platform_neutral(path, relative)
            archive.write(path, (Path(skill_name) / relative).as_posix())


def build_readme(rows: list[dict[str, str]]) -> str:
    lines = [
        "# 讯飞 AI 开发者大赛最终优选 9 个 Skill",
        "",
        "本目录按三个赛道分别保留三个作品，共 9 个。每个 Skill 都是独立目录，并提供可直接上传的 ZIP。",
        "",
        "## 优选原则",
        "",
        "1. 必须有本地评论与回复中的真实需求证据。",
        "2. 输入、处理动作和输出产物必须具体，避免泛助手。",
        "3. 同一赛道三个作品不重复，分别覆盖生成、分析或质量控制。",
        "4. 优先选择能演示事实引用、质量门禁和安全边界的作品。",
        "",
        "## 最终清单",
        "",
        "| 赛道 | Skill | 定位 |",
        "| --- | --- | --- |",
    ]
    for row in rows:
        lines.append(f"| {row['赛道']} | {row['Skill名称']} | {row['优选理由']} |")
    lines.extend(
        [
            "",
            "## 提交提示",
            "",
            "- 大赛页面填写的名称必须与对应 `SKILL.md` frontmatter 中的 `name` 完全一致。",
            "- 如果只参加 Datawhale 的“三个不同赛道作品”任务，优先上传每个赛道标记为主作品的第一项。",
            "- 每个 ZIP 已通过 SkillHub 官方大小、路径、扩展名、UTF-8、slug 和密钥扫描。",
        ]
    )
    return "\n".join(lines)


def build_upload_order() -> str:
    lines = [
        "# 自动上传顺序",
        "",
        "## 第一轮：三个赛道主作品",
        "",
        "1. 全场景内容智能创作：`创作者内容系统编排器.zip`",
        "2. 电商内容智能生成与用户洞察：`电商企业决策调研器.zip`",
        "3. 政务公文智能处理：`采购文件歧义审校器.zip`",
        "",
        "## 第二轮：每个赛道补足三个",
        "",
    ]
    for track in SELECTION:
        lines.append(f"### {track['track']}")
        lines.append("")
        lines.append(f"赛道链接：{track['url']}")
        lines.append("")
        for index, (name, _) in enumerate(track["skills"], 1):
            lines.append(f"{index}. `{name}.zip`")
        lines.append("")
    lines.extend(
        [
            "## 当前页面状态",
            "",
            "自动化检查时，全场景内容智能创作页面已经显示三个提交记录：长文证据引用提炼器、图表数据叙事生成器、截图信息结构成稿器。",
            "",
            "为遵守“每个赛道只要三个”的最新要求，未继续向该赛道新增作品。提交前应先决定保留现有三项，还是联系平台确认能否替换。",
        ]
    )
    return "\n".join(lines)


def load_official_validator():
    validator_path = SOURCE / "validate_skillhub_submission.py"
    spec = importlib.util.spec_from_file_location("skillhub_validator", validator_path)
    if spec is None or spec.loader is None:
        raise RuntimeError("无法加载 SkillHub 官方规范验证器")
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    return module


def build() -> None:
    for target in (OUTPUT, DESKTOP):
        if target.exists() and any(target.iterdir()):
            raise RuntimeError(f"目标目录已存在且非空，拒绝覆盖: {target}")
    OUTPUT.mkdir(parents=True, exist_ok=True)
    rows: list[dict[str, str]] = []
    for track in SELECTION:
        track_dir = OUTPUT / f"{track['track_order']:02d}-{track['track']}"
        for index, (name, reason) in enumerate(track["skills"], 1):
            source_dir = find_skill_dir(name)
            copy_submission_source(source_dir, track_dir / name)
            zip_target = OUTPUT / "ZIP提交包" / f"{track['track_order']:02d}-{track['track']}" / f"{name}.zip"
            package_submission(source_dir, zip_target, name)
            rows.append(
                {
                    "赛道序号": str(track["track_order"]),
                    "赛道": track["track"],
                    "赛道链接": track["url"],
                    "赛道内顺序": str(index),
                    "Skill名称": name,
                    "优选理由": reason,
                    "ZIP": str(zip_target.relative_to(OUTPUT)),
                }
            )

    write_text(OUTPUT / "README.md", build_readme(rows))
    write_text(OUTPUT / "自动上传顺序.md", build_upload_order())
    with (OUTPUT / "最终提交清单.csv").open("w", encoding="utf-8-sig", newline="") as handle:
        writer = csv.DictWriter(handle, fieldnames=list(rows[0].keys()))
        writer.writeheader()
        writer.writerows(rows)

    if SCREENSHOTS.exists():
        screenshot_target = OUTPUT / "提交截图" / "当前全场景赛道提交记录.png"
        screenshot_target.parent.mkdir(parents=True, exist_ok=True)
        source = SCREENSHOTS / "01-contest-page-initial.png"
        if source.exists():
            shutil.copy2(source, screenshot_target)

    validator = load_official_validator()
    failures: dict[str, list[str]] = {}
    zip_files = sorted((OUTPUT / "ZIP提交包").rglob("*.zip"))
    for zip_path in zip_files:
        errors = validator.validate_zip(zip_path)
        if errors:
            failures[str(zip_path.relative_to(OUTPUT))] = errors
    counts = {track["track"]: 0 for track in SELECTION}
    for row in rows:
        counts[row["赛道"]] += 1
    report = {
        "passed": len(rows) == 9 and len(zip_files) == 9 and all(value == 3 for value in counts.values()) and not failures,
        "skills": len(rows),
        "zips": len(zip_files),
        "track_counts": counts,
        "failures": failures,
    }
    write_text(OUTPUT / "优选验证结果.json", json.dumps(report, ensure_ascii=False, indent=2))
    if not report["passed"]:
        raise RuntimeError(json.dumps(report, ensure_ascii=False))

    DESKTOP.parent.mkdir(parents=True, exist_ok=True)
    shutil.copytree(OUTPUT, DESKTOP)
    print(json.dumps({**report, "output": str(OUTPUT), "desktop": str(DESKTOP)}, ensure_ascii=False, indent=2))


if __name__ == "__main__":
    build()
