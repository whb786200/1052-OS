#!/usr/bin/env python3
"""
从已保存的HTML文件提取微信文章内容
"""

import re
from pathlib import Path
from datetime import datetime
from html import unescape

try:
    from bs4 import BeautifulSoup
except ImportError:
    import subprocess
    subprocess.check_call(["python", "-m", "pip", "install", "beautifulsoup4", "-q"])
    from bs4 import BeautifulSoup


def extract_from_html_file(html_path: str, output_dir: str = None) -> str:
    """从HTML文件提取文章"""

    html_path = Path(html_path)
    if not html_path.exists():
        print(f"[ERROR] 文件不存在: {html_path}")
        return ""

    print(f"[INFO] 读取HTML: {html_path}")

    with open(html_path, 'r', encoding='utf-8') as f:
        html = f.read()

    soup = BeautifulSoup(html, 'html.parser')

    # 元数据
    title = ""
    for sel in ['h1.rich_media_title', 'h2.rich_media_title', '#activity_name']:
        elem = soup.select_one(sel)
        if elem:
            title = elem.get_text(strip=True)
            title = re.sub(r'\s*[-–—\|\|｜]\s*.*?(?:Law\s*Firm|律师事务所)?\s*$', '', title, flags=re.IGNORECASE)
            break

    account = ""
    for sel in ['.profile_nickname', '#js_name']:
        elem = soup.select_one(sel)
        if elem:
            account = elem.get_text(strip=True)
            break

    # 时间
    pub_time = ""
    text_all = soup.get_text()
    m = re.search(r'(\d{4}年\d{1,2}月\d{1,2}日)', text_all)
    if m:
        pub_time = m.group(1)

    print(f"[OK] 标题: {title}")
    print(f"[OK] 公众号: {account}")

    # 提取正文 - 找到所有section和p标签
    content = soup.select_one('#js_content')
    if not content:
        print("[ERROR] 未找到正文")
        return ""

    print("[INFO] 解析正文...")

    # 提取所有有意义的段落
    paragraphs = []
    seen = set()

    # 1. 提取所有 <p> 标签
    for p in content.find_all('p'):
        text = p.get_text(separator=' ', strip=True)
        text = re.sub(r'\s+', ' ', text).strip()
        text = unescape(text).replace('\xa0', ' ')

        if text and len(text) > 3 and text not in seen:
            if not re.search(r'点击关注|长按|二维码', text):
                paragraphs.append(text)
                seen.add(text)

    # 2. 如果段落太少，尝试提取section的文本
    if len(paragraphs) < 20:
        sections = content.find_all('section')
        for sec in sections:
            # 递归获取section内所有文本
            texts = []

            def get_all_text(elem):
                if isinstance(elem, str):
                    t = elem.strip()
                    if t:
                        texts.append(t)
                elif hasattr(elem, 'children'):
                    for child in elem.children:
                        get_all_text(child)

            get_all_text(sec)

            # 合并
            full = ' '.join(texts)
            full = re.sub(r'\s+', ' ', full).strip()
            full = unescape(full).replace('\xa0', ' ')

            if full and len(full) > 10 and full not in seen:
                if not re.search(r'click|follow|qr|关注', full, re.IGNORECASE):
                    paragraphs.append(full)
                    seen.add(full)

    print(f"[OK] 段落数: {len(paragraphs)}")

    # 生成Markdown
    is_legal = any(kw in title for kw in ['解释', '规定', '意见', '通知', '批复'])

    md = f"""# {title}

**发布公众号**: {account}
**发布时间**: {pub_time}
**原文链接**: https://mp.weixin.qq.com/s/OfgoyICc4XglRMhum5vL7A

---

"""

    if is_legal:
        md += "## 文件信息\n\n"
        if '最高人民法院' in title:
            md += "**发布机关**: 最高人民法院\n\n"

        full_text = ' '.join(paragraphs)
        eff = re.search(r'(\d{4}年\d{1,2}月\d{1,2}日)\s*(?:起施行|生效|实施)', full_text)
        if eff:
            md += f"**生效日期**: {eff.group(1)}\n\n"

        doc = re.search(r'[（(]\d{4}[）)][^\n]*?号', full_text)
        if doc:
            md += f"**文号**: {doc.group(0)}\n\n"

        md += "---\n\n## 正文\n\n"

    for p in paragraphs:
        md += f"{p}\n\n"

    md += f"\n---\n\n*提取时间: {datetime.now().strftime('%Y-%m-%d %H:%M:%S')}*\n"

    # 保存
    if output_dir is None:
        output_dir = str(Path.home() / "Desktop")

    safe = re.sub(r'[<>:"/\\|?*]', '_', title)[:50] or "未命名"
    output_path = Path(output_dir) / f"{safe}.md"
    output_path.write_text(md, encoding='utf-8')

    print(f"[OK] 保存: {output_path} ({len(md)} bytes, {len(paragraphs)} 段)")
    return str(output_path)


if __name__ == '__main__':
    import sys
    if len(sys.argv) < 2:
        print("用法: python html_to_md.py <HTML文件路径> [输出目录]")
        sys.exit(1)

    html_file = sys.argv[1]
    output_dir = sys.argv[2] if len(sys.argv) > 2 else str(Path.home() / "Desktop")

    result = extract_from_html_file(html_file, output_dir)

    if result:
        print(f"\n[SUCCESS] {result}")
    else:
        print("\n[FAILED]")
