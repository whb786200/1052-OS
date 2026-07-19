#!/usr/bin/env python3
"""
最终版 - 微信公众号司法解释文章提取器
"""

import re
import sys
from pathlib import Path
from datetime import datetime
from html import unescape

try:
    from bs4 import BeautifulSoup
except ImportError:
    import subprocess
    subprocess.check_call([sys.executable, "-m", "pip", "install", "beautifulsoup4", "-q"])
    from bs4 import BeautifulSoup


def extract_article_from_html(html_path: str) -> dict:
    """从保存的HTML文件提取文章"""

    with open(html_path, 'r', encoding='utf-8') as f:
        html = f.read()

    soup = BeautifulSoup(html, 'html.parser')

    result = {
        'title': '',
        'account': '',
        'author': '',
        'pub_time': '',
        'sections': [],
        'raw_content': ''
    }

    # 1. 提取标题
    for sel in ['h1.rich_media_title', 'h2.rich_media_title', '#activity_name']:
        elem = soup.select_one(sel)
        if elem:
            result['title'] = elem.get_text(strip=True)
            # 清理标题
            result['title'] = re.sub(r'\s*[-–—\|｜｜]\s*.*?(?:Law\s*Firm|律师事务所)?$', '', result['title']).strip()
            break

    # 2. 提取公众号
    for sel in ['.profile_nickname', '#js_name']:
        elem = soup.select_one(sel)
        if elem:
            result['account'] = elem.get_text(strip=True)
            break

    # 3. 提取时间
    text_all = soup.get_text()
    date_match = re.search(r'(\d{4}年\d{1,2}月\d{1,2}日)', text_all)
    if date_match:
        result['pub_time'] = date_match.group(1)

    # 4. 提取作者
    author_match = re.search(r'([一-龥]{2,4})\s*(?:律师|合伙人|主任)', text_all)
    if author_match:
        result['author'] = author_match.group(1)

    # 5. 提取正文内容
    content_elem = soup.select_one('#js_content')
    if not content_elem:
        content_elem = soup.select_one('.rich_media_content')

    if content_elem:
        # 提取所有<p>标签的文本
        paragraphs = []
        seen = set()

        for p in content_elem.find_all(['p', 'section']):
            text = p.get_text(separator=' ', strip=True)
            text = unescape(text)
            text = re.sub(r'\s+', ' ', text).strip()

            # 过滤太短或重复的内容
            if text and len(text) > 3 and text not in seen:
                # 过滤掉二维码、logo等噪音
                if not re.search(r'点击关注|长按识别|扫描二维码|阅读原文', text):
                    paragraphs.append(text)
                    seen.add(text)

        result['raw_content'] = '\n'.join(paragraphs)
        result['sections'] = paragraphs

    return result


def format_as_legal_markdown(article: dict, url: str) -> str:
    """格式化为法律文档Markdown"""

    md = f"""# {article['title']}

**发布公众号**: {article['account']}
**作者**: {article['author'] if article['author'] else article['account']}
**发布时间**: {article['pub_time']}
**原文链接**: {url}

---

"""

    # 判断是否是司法解释
    is_legal = any(kw in article['title'] for kw in ['解释', '规定', '意见', '通知', '批复'])

    if is_legal:
        md += "## 文件基本信息\n\n"

        if '最高人民法院' in article['title'] or '最高法' in article['title']:
            md += "**发布机关**: 最高人民法院\n\n"

        # 查找生效日期
        full_text = ' '.join(article['sections'])
        eff_match = re.search(r'(\d{4}年\d{1,2}月\d{1,2}日)\s*(?:起施行|生效|实施|开始执行)', full_text)
        if eff_match:
            md += f"**生效日期**: {eff_match.group(1)}\n\n"

        doc_match = re.search(r'[（(]\d{4}.*?[)）][\d\s]*号', full_text)
        if doc_match:
            md += f"**文号**: {doc_match.group(0)}\n\n"

        md += "---\n\n## 正文\n\n"

    # 添加正文段落
    md += article['raw_content']

    md += f"\n\n---\n\n*提取时间: {datetime.now().strftime('%Y-%m-%d %H:%M:%S')}*\n"

    return md


def main():
    if len(sys.argv) < 2:
        print("用法: python extract_legal_final.py <HTML文件路径> [输出目录]")
        sys.exit(1)

    html_path = sys.argv[1]
    output_dir = sys.argv[2] if len(sys.argv) > 2 else str(Path.home() / "Desktop")

    # 如果传入的是URL，先抓取
    if html_path.startswith('http'):
        import requests
        print(f"[INFO] 抓取网页: {html_path}")
        response = requests.get(html_path, timeout=30)
        response.encoding = 'utf-8'

        temp_html = Path(output_dir) / '_temp_wechat.html'
        temp_html.write_text(response.text, encoding='utf-8')
        html_path = str(temp_html)

        url = html_path
    else:
        url = f"file://{html_path}"

    # 提取文章
    print(f"[INFO] 解析HTML: {html_path}")
    article = extract_article_from_html(html_path)

    print(f"[OK] 标题: {article['title']}")
    print(f"[OK] 公众号: {article['account']}")
    print(f"[OK] 段落数: {len(article['sections'])}")

    # 生成Markdown
    md = format_as_legal_markdown(article, url)

    # 保存
    safe_title = re.sub(r'[<>:"/\\|?*]', '_', article['title'])[:60]
    output_path = Path(output_dir) / f"{safe_title}.md"
    output_path.write_text(md, encoding='utf-8')

    print(f"[OK] 已保存: {output_path} ({len(md)} bytes)")

    # 清理临时文件
    temp_file = Path(output_dir) / '_temp_wechat.html'
    if temp_file.exists():
        temp_file.unlink()

    return str(output_path)


if __name__ == '__main__':
    result = main()
    if result:
        print(f"\n[SUCCESS] {result}")
        sys.exit(0)
    else:
        sys.exit(1)
