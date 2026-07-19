#!/usr/bin/env python3
"""
认知蒸馏批量脚本 v1.0
读取 raw_harvest MD → 调用 MiniMax LLM 蒸馏 → 写入 brain/distilled/
"""

import os
import json
import re
import sys
from pathlib import Path
from datetime import datetime

# === 路径配置 ===
BASE_DIR = Path(r"D:\1052-OS")
RAW_DIR = BASE_DIR / "brain" / "raw_harvest"
DISTILLED_DIR = BASE_DIR / "brain" / "distilled"
CONFIG_FILE = BASE_DIR / "brain" / "pipeline_config.json"

# === LLM 配置（从 pipeline_config 读取，fallback 到默认值）===
try:
    with open(CONFIG_FILE, "r", encoding="utf-8") as f:
        cfg = json.load(f)
    LLM_CFG = cfg.get("llm_settings", {})
except Exception:
    LLM_CFG = {}
    cfg = {}

API_URL = LLM_CFG.get("base_url", "https://api.minimaxi.com/v1")
API_KEY = os.environ.get("MINIMAX_API_KEY", "your-key-here")  # 从环境变量读取
MODEL = LLM_CFG.get("model", "MiniMax-M2.7")
TEMPERATURE = LLM_CFG.get("temperature", 0.3)
MAX_TOKENS = LLM_CFG.get("max_tokens", 4096)

# === 蒸馏 Prompt 模板 ===
DISTILL_PROMPT = """你是一个认知蒸馏专家。请从以下公众号文章中提取结构化知识，严格按照格式输出。

## 提取要求

1. **核心主题**：一句话概括文章讲什么
2. **方法论/框架**：文章提出了什么可复用的方法论、框架、思维模型（如无则写"无"）
3. **工具链**：文章涉及哪些AI工具/平台/产品，列出名称和用途
4. **操作流**：如果是教程类文章，提炼关键步骤（3-7步）
5. **金句**：摘录文章中最有价值的1-3句话
6. **适用场景**：这套方法适合谁用、在什么场景下用
7. **来源信息**：保留标题、作者、日期

## 输出格式（Markdown）

---
title: [文章标题]
source: [来源公众号]
date: [日期]
tags: [标签1, 标签2, 标签3]
type: distilled
distilled_at: {today}
---

# [文章标题]

## 核心主题
[一句话]

## 方法论/认知框架
[框架名称]：[说明]
- 要点1
- 要点2

（如无方法论，写"无"）

## 工具链
| 工具 | 用途 | 费用 |
|------|------|------|
| 工具名 | 用途 | 免费/付费 |

## 操作流
### 第一步：[步骤名]
[说明]

### 第二步：[步骤名]
[说明]

（非教程类可省略）

## 金句
> "[原文金句]"

## 适用场景
[谁适合用，什么场景]

## 文章摘要
[3-5句概括全文核心信息]

---

现在请蒸馏以下文章：

{article_content}
"""

def call_minimax(prompt: str) -> str:
    """调用 MiniMax API"""
    import requests
    headers = {
        "Authorization": f"Bearer {API_KEY}",
        "Content-Type": "application/json"
    }
    payload = {
        "model": MODEL,
        "messages": [
            {"role": "user", "content": prompt}
        ],
        "temperature": TEMPERATURE,
        "max_tokens": MAX_TOKENS
    }
    url = f"{API_URL}/chat/completions"
    resp = requests.post(url, headers=headers, json=payload, timeout=60)
    resp.raise_for_status()
    data = resp.json()
    return data["choices"][0]["message"]["content"]

def read_raw_file(filepath: Path) -> str:
    """读取 raw MD 文件，跳过乱码"""
    with open(filepath, "r", encoding="utf-8") as f:
        content = f.read()
    # 检查是否乱码（大量无意义字符）
    if len(content) < 100:
        return None
    garbage_patterns = ["参数错误", "轻点两下", "赞\n", "在看\n"]
    if sum(p in content for p in garbage_patterns) >= 3:
        return None
    return content

def distill_file(raw_path: Path) -> bool:
    """蒸馏单个文件"""
    rel_name = raw_path.name
    distilled_path = DISTILLED_DIR / rel_name

    # 如果已存在蒸馏产物，跳过
    if distilled_path.exists():
        print(f"  ⊙ 已存在，跳过: {rel_name}")
        return True

    print(f"  → 蒸馏: {rel_name}")

    content = read_raw_file(raw_path)
    if content is None:
        print(f"  ✗ 内容无效/乱码: {rel_name}")
        return False

    try:
        prompt = DISTILL_PROMPT.format(
            today=datetime.now().strftime("%Y-%m-%d"),
            article_content=content[:6000]  # 限制长度
        )
        result = call_minimax(prompt)
        # 写入蒸馏产物
        with open(distilled_path, "w", encoding="utf-8") as f:
            f.write(result)
        print(f"  ✓ 完成: {rel_name}")
        return True
    except Exception as e:
        print(f"  ✗ 失败: {rel_name} | {e}")
        return False

def main():
    DISTILLED_DIR.mkdir(parents=True, exist_ok=True)

    # 收集需要蒸馏的文件
    files = sorted(RAW_DIR.glob("*.md"))
    # 跳过 v3/ v4 子目录
    files = [f for f in files if not f.name.startswith("v") or "v" not in f.name[:2]]
    # 跳过乱码文件
    files = [f for f in files if f.name not in ("[202605172032].md",)]

    print(f"共 {len(files)} 个文件待蒸馏\n")

    success = 0
    failed = 0
    skipped = 0

    for i, fpath in enumerate(files, 1):
        print(f"[{i}/{len(files)}] {fpath.name}")
        result = distill_file(fpath)
        if result is True:
            success += 1
        elif result is False:
            failed += 1
        else:
            skipped += 1

    print(f"\n完成：成功 {success}，失败 {failed}，跳过 {skipped}")

if __name__ == "__main__":
    main()
