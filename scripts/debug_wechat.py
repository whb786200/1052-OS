#!/usr/bin/env python3
"""
调试用 - 保存微信文章HTML供分析
"""

import requests
from pathlib import Path

url = "https://mp.weixin.qq.com/s/OfgoyICc4XglRMhum5vL7A"

session = requests.Session()
session.headers.update({
    'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36',
})

response = session.get(url, timeout=30)
response.encoding = 'utf-8'

output = Path.home() / "Desktop" / "wechat_article_debug.html"
output.write_text(response.text, encoding='utf-8')

print(f"HTML已保存: {output}")
print(f"大小: {len(response.text)} bytes")

# 简单统计
from bs4 import BeautifulSoup
soup = BeautifulSoup(response.text, 'html.parser')

print("\n=== 页面结构 ===")
print(f"标题: {soup.title.string if soup.title else 'N/A'}")

# 查找主要内容
content = soup.select_one('#js_content')
if content:
    print(f"\n找到正文容器 #js_content")
    print(f"子元素数量: {len(list(content.children))}")

    # 列出前20个子元素
    print("\n前20个子元素:")
    for i, elem in enumerate(list(content.children)[:20]):
        if hasattr(elem, 'name'):
            print(f"{i+1}. <{elem.name}> {elem.get_text(strip=True)[:80]}")
        else:
            print(f"{i+1}. [文本/空格]")

    # 查找所有段落
    paragraphs = content.find_all('p')
    print(f"\n段落总数: {len(paragraphs)}")

    # 显示前10个段落
    print("\n前10个段落:")
    for i, p in enumerate(paragraphs[:10]):
        text = p.get_text(strip=True)
        if text:
            print(f"{i+1}. {text[:100]}")
else:
    print("\n未找到 #js_content 容器")
    # 查找其他可能的容器
    for sel in ['.rich_media_content', '.article_content', '#js_article']:
        elem = soup.select_one(sel)
        if elem:
            print(f"找到: {sel}")
