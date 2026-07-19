#!/usr/bin/env python3
"""
auto_publish.py - 工程人智库公众号一键发布脚本

功能：
1. 从 drafts/ 目录读取最新文章
2. 检查配置（aws.env, config.yaml）
3. 依次执行：上传封面 → 上传正文图 → 创建草稿
4. 输出草稿 media_id

用法：
  python auto_publish.py                    # 发布最新一篇
  python auto_publish.py --all              # 发布 drafts/ 下所有未发布的文章
  python auto_publish.py --draft drafts/xxx # 发布指定目录
"""

import os
import sys
import glob
import subprocess
import argparse
from pathlib import Path

# ── 路径设置 ─────────────────────────────────────
SKILL_DIR = Path(__file__).parent.parent
PUBLISH_SCRIPT = Path("C:/Users/19586/.workbuddy/skills/aws-wechat-article-publish/scripts/publish.py")
WORKSPACE = Path("c:/Users/19586/WorkBuddy/20260504103925")


def find_latest_draft():
    """找到 drafts/ 下最新的文章目录"""
    drafts_dir = WORKSPACE / "drafts"
    if not drafts_dir.exists():
        return None
    subdirs = sorted(drafts_dir.iterdir(), key=os.path.getmtime, reverse=True)
    for d in subdirs:
        if d.is_dir() and (d / "article.html").exists():
            return d
    return None


def find_all_drafts():
    """找到 drafts/ 下所有有 article.html 的目录"""
    drafts_dir = WORKSPACE / "drafts"
    if not drafts_dir.exists():
        return []
    result = []
    for d in drafts_dir.iterdir():
        if d.is_dir() and (d / "article.html").exists():
            result.append(d)
    return sorted(result, key=os.path.getmtime, reverse=True)


def publish_draft(draft_dir: Path) -> bool:
    """发布单篇文章到草稿箱"""
    print(f"\n{'='*50}")
    print(f"📤 正在发布：{draft_dir.name}")
    print(f"{'='*50}")

    if not PUBLISH_SCRIPT.exists():
        print(f"❌ 找不到发布脚本：{PUBLISH_SCRIPT}")
        return False

    cmd = [
        "python", str(PUBLISH_SCRIPT),
        "full", str(draft_dir)
    ]

    result = subprocess.run(
        cmd,
        cwd=str(WORKSPACE),
        capture_output=False,
        text=True
    )

    if result.returncode == 0:
        print(f"✅ 发布成功：{draft_dir.name}")
        return True
    else:
        print(f"❌ 发布失败：{draft_dir.name}")
        return False


def check_config():
    """检查必要配置文件是否存在"""
    aws_env = WORKSPACE / "aws.env"
    config_yaml = WORKSPACE / ".aws-article" / "config.yaml"

    print("🔍 检查配置文件...")
    ok = True
    if aws_env.exists():
        print(f"  ✅ aws.env")
    else:
        print(f"  ❌ aws.env 不存在，请先配置公众号密钥")
        ok = False

    if config_yaml.exists():
        print(f"  ✅ config.yaml")
    else:
        print(f"  ❌ config.yaml 不存在，请先运行初始化")
        ok = False

    return ok


def main():
    parser = argparse.ArgumentParser(description="工程人智库公众号一键发布")
    parser.add_argument("--all", action="store_true", help="发布所有未发布的文章")
    parser.add_argument("--draft", type=str, help="发布指定目录（相对 drafts/ 的路径）")
    args = parser.parse_args()

    print("🚀 工程人智库 · 一键发布")
    print(f"   工作区：{WORKSPACE}")

    # 检查配置
    if not check_config():
        print("\n❌ 配置不完整，请先完成配置。")
        sys.exit(1)

    # 确定要发布的文章
    if args.draft:
        draft_dir = WORKSPACE / args.draft
        if not draft_dir.exists():
            print(f"❌ 目录不存在：{draft_dir}")
            sys.exit(1)
        drafts_to_publish = [draft_dir]
    elif args.all:
        drafts_to_publish = find_all_drafts()
        if not drafts_to_publish:
            print("❌ drafts/ 下没有找到任何文章。")
            sys.exit(1)
        print(f"📋 找到 {len(drafts_to_publish)} 篇文章待发布")
    else:
        latest = find_latest_draft()
        if not latest:
            print("❌ 没有找到任何文章，请先创建文章。")
            sys.exit(1)
        drafts_to_publish = [latest]
        print(f"📝 最新文章：{latest.name}")

    # 执行发布
    success = 0
    failed = 0
    for draft_dir in drafts_to_publish:
        if publish_draft(draft_dir):
            success += 1
        else:
            failed += 1

    # 汇总
    print(f"\n{'='*50}")
    print(f"📊 发布汇总")
    print(f"{'='*50}")
    print(f"  ✅ 成功：{success}")
    print(f"  ❌ 失败：{failed}")
    print(f"{'='*50}")

    sys.exit(0 if failed == 0 else 1)


if __name__ == "__main__":
    main()
