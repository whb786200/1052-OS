#!/usr/bin/env python3
"""
测试解析器 - 直接使用已保存的HTML
"""

from pathlib import Path
from bs4 import BeautifulSoup
import re

html_file = Path.home() / "Desktop" / "wechat_article_debug.html"

with open(html_file, 'r', encoding='utf-8') as f:
    html = f.read()

soup = BeautifulSoup(html, 'html.parser')

print("=== 提取元数据 ===\n")

# 1. 标题
for sel in ['h1.rich_media_title', 'h2.rich_media_title', '#activity_name', 'title']:
    elem = soup.select_one(sel)
    if elem:
        title = elem.get_text(strip=True)
        print(f"标题 ({sel}): {title[:100]}")
        break

# 2. 公众号
for sel in ['.profile_nickname', '#js_name']:
    elem = soup.select_one(sel)
    if elem:
        account = elem.get_text(strip=True)
        print(f"公众号 ({sel}): {account}")
        break

# 3. 正文容器
print("\n=== 查找正文容器 ===")
for sel in ['#js_content', '.rich_media_content', '#js_article']:
    elem = soup.select_one(sel)
    if elem:
        print(f"找到: {sel}")
        print(f"  子元素数: {len(list(elem.children))}")

        # 查找所有段落
        ps = elem.find_all('p')
        print(f"  <p>标签数: {len(ps)}")

        if ps:
            print("\n前20个段落:")
            for i, p in enumerate(ps[:20], 1):
                text = p.get_text(strip=True)
                if text:
                    print(f"  {i:2d}. {text[:100]}")
        break
else:
    print("未找到正文容器")
