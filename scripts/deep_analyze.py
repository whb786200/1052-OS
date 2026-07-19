#!/usr/bin/env python3
"""
深度解析微信文章 - 检查原始HTML结构
"""

from pathlib import Path
from bs4 import BeautifulSoup, Tag, NavigableString
import re

html_file = Path.home() / "Desktop" / "wechat_article_debug.html"

with open(html_file, 'r', encoding='utf-8') as f:
    html = f.read()

soup = BeautifulSoup(html, 'html.parser')
content = soup.select_one('#js_content')

if not content:
    print("未找到 #js_content")
    exit(1)

print(f"找到 #js_content")
print(f"直接子元素: {len(list(content.children))}")

# 遍历所有子元素，查看结构
def print_tree(elem, indent=0, max_depth=5):
    """打印元素树"""
    if indent > max_depth:
        return

    prefix = "  " * indent

    if isinstance(elem, NavigableString):
        text = str(elem).strip()
        if text:
            print(f"{prefix}[TEXT] {text[:80]}")
    elif isinstance(elem, Tag):
        attrs = ""
        if elem.get('class'):
            attrs = f" .{' '.join(elem['class'])}"
        if elem.get('id'):
            attrs += f" #{elem['id']}"

        text_preview = ""
        if elem.name in ['p', 'h1', 'h2', 'h3', 'h4', 'strong', 'span']:
            text_preview = f" = {elem.get_text(strip=True)[:50]}"

        print(f"{prefix}<{elem.name}{attrs}>{text_preview}")

        for child in elem.children:
            print_tree(child, indent + 1, max_depth)

print("\n=== 元素树 (深度3) ===")
print_tree(content, 0, 3)

# 统计所有文本长度
all_text = content.get_text()
print(f"\n=== 统计 ===")
print(f"总字符数: {len(all_text)}")
print(f"总文本: {all_text[:200]}...")

# 查找所有section
sections = content.find_all('section')
print(f"\n<section> 标签数: {len(sections)}")

# 展示前10个section的内容
print("\n前10个section:")
for i, sec in enumerate(sections[:10], 1):
    text = sec.get_text(strip=True)
    if text:
        print(f"{i}. {text[:100]}")
        print(f"   子元素数: {len(list(sec.children))}")
