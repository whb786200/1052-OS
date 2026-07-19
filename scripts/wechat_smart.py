#!/usr/bin/env python3
"""
微信文章提取器 - 简单暴力有效版
获取所有文本然后智能分段
"""

import re
import sys
from pathlib import Path
from datetime import datetime

try:
    import requests
    from bs4 import BeautifulSoup
except ImportError:
    import subprocess
    subprocess.check_call([sys.executable, "-m", "pip", "install", "requests", "beautifulsoup4", "-q"])
    import requests
    from bs4 import BeautifulSoup


def extract_article(url: str, output_dir: str = None) -> str:
    print(f"[INFO] 抓取: {url}")

    session = requests.Session()
    session.headers.update({
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36'
    })

    response = session.get(url, timeout=30)
    response.encoding = 'utf-8'

    soup = BeautifulSoup(response.text, 'html.parser')

    # 元数据
    print("[INFO] 提取元数据...")
    title = clean_title(get_text(soup, ['h1.rich_media_title', 'h2.rich_media_title']))
    account = get_text(soup, ['.profile_nickname', '#js_name'])
    author = find_author(soup.get_text())
    pub_time = find_time(soup.get_text())

    print(f"[OK] 标题: {title}")
    print(f"[OK] 公众号: {account}")

    # 提取正文
    print("[INFO] 提取正文...")
    content = soup.select_one('#js_content') or soup.select_one('.rich_media_content')

    if not content:
        print("[ERROR] 未找到正文")
        return ""

    # 获取所有文本
    raw_text = content.get_text(separator='\n', strip=True)

    # 清理
    lines = []
    for line in raw_text.split('\n'):
        line = re.sub(r'\s+', ' ', line).strip()
        line = line.replace('\xa0', ' ').replace('&nbsp;', ' ').replace('　', ' ')
        if line and len(line) > 2:
            lines.append(line)

    # 合并短的片段（可能是一个长句被section分割了）
    merged = []
    buffer = ""

    for line in lines:
        # 过滤掉明显的噪音
        if re.search(r'^[0-9\s\.\,\:\;\-–—…]+$', line):
            continue
        if re.search(r'点击关注|长按|二维码|阅读原文|关注我们', line):
            continue

        # 如果buffer很短且新行也很短，合并
        if buffer and len(buffer) < 20 and len(line) < 30:
            buffer += line
        else:
            if buffer:
                merged.append(buffer)
            buffer = line

    if buffer:
        merged.append(buffer)

    # 去重
    paragraphs = []
    seen = set()
    for text in merged:
        if text not in seen and len(text) > 5:
            paragraphs.append(text)
            seen.add(text)

    print(f"[OK] 段落数: {len(paragraphs)}")

    # 生成MD
    print("[INFO] 生成Markdown...")
    md = gen_md(title, account, author, pub_time, url, paragraphs)

    # 保存
    if output_dir is None:
        output_dir = str(Path.home() / "Desktop")

    safe_name = re.sub(r'[<>:"/\\|?*]', '_', title)[:50] or "未命名"
    output_path = Path(output_dir) / f"{safe_name}.md"
    output_path.write_text(md, encoding='utf-8')

    print(f"[OK] 保存: {output_path} ({len(md)} bytes)")
    return str(output_path)


def get_text(soup, selectors):
    for sel in selectors:
        elem = soup.select_one(sel)
        if elem:
            text = elem.get_text(strip=True)
            if text:
                return text
    return ""


def clean_title(title):
    title = re.sub(r'\s*[-–—|｜]\s*.*?律师事务所\s*$', '', title, flags=re.IGNORECASE)
    return title.strip()


def find_author(text):
    patterns = [r'([一-龥]{2,4})\s*律师', r'文[：:]\s*([一-龥]{2,4})', r'作者[：:]\s*([一-龥]{2,4})']
    for p in patterns:
        m = re.search(p, text)
        if m:
            return m.group(1)
    return ""


def find_time(text):
    m = re.search(r'(\d{4}年\d{1,2}月\d{1,2}日)', text)
    return m.group(1) if m else datetime.now().strftime('%Y年%m月%d日')


def gen_md(title, account, author, pub_time, url, paragraphs):
    md = f"""# {title}

**发布公众号**: {account}
**作者**: {author or account}
**发布时间**: {pub_time}
**原文链接**: {url}

---

"""

    # 法律文档标记
    is_legal = any(kw in title for kw in ['解释', '规定', '意见', '通知', '批复'])

    if is_legal:
        md += "## 文件信息\n\n"
        if '最高人民法院' in title or '最高法' in title:
            md += "**发布机关**: 最高人民法院\n\n"

        full = ' '.join(paragraphs)
        eff = re.search(r'(\d{4}年\d{1,2}月\d{1,2}日)\s*(?:起施行|生效|实施)', full)
        if eff:
            md += f"**生效日期**: {eff.group(1)}\n\n"

        doc = re.search(r'[（(]\d{4}[）)][^\n]*?号', full)
        if doc:
            md += f"**文号**: {doc.group(0)}\n\n"

        md += "---\n\n## 正文\n\n"

    for p in paragraphs:
        md += f"{p}\n\n"

    md += f"---\n\n*提取时间: {datetime.now().strftime('%Y-%m-%d %H:%M:%S')}*\n"
    return md


def main():
    if len(sys.argv) < 2:
        print("用法: python wechat_smart.py <URL> [输出目录]")
        sys.exit(1)

    url = sys.argv[1]
    output_dir = sys.argv[2] if len(sys.argv) > 2 else str(Path.home() / "Desktop")

    try:
        result = extract_article(url, output_dir)
        if result:
            print(f"\n[SUCCESS] {result}")
            sys.exit(0)
    except Exception as e:
        print(f"\n[ERROR] {e}")
        import traceback
        traceback.print_exc()
        sys.exit(1)


if __name__ == '__main__':
    main()
