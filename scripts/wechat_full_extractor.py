#!/usr/bin/env python3
"""
微信公众号文章提取器 - 完整版
遍历所有文本节点提取内容
"""

import re
import sys
from pathlib import Path
from datetime import datetime

try:
    import requests
    from bs4 import BeautifulSoup, NavigableString, Tag
except ImportError:
    import subprocess
    subprocess.check_call([sys.executable, "-m", "pip", "install", "requests", "beautifulsoup4", "-q"])
    import requests
    from bs4 import BeautifulSoup, NavigableString, Tag


def extract_wechat_article(url: str, output_dir: str = None) -> str:
    """
    提取微信公众号文章

    Args:
        url: 文章URL
        output_dir: 输出目录

    Returns:
        输出文件路径
    """
    print(f"[INFO] 抓取: {url}")

    session = requests.Session()
    session.headers.update({
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36'
    })

    response = session.get(url, timeout=30)
    response.encoding = 'utf-8'

    soup = BeautifulSoup(response.text, 'html.parser')

    # 提取元数据
    print("[INFO] 提取元数据...")
    title = extract_title(soup)
    account = extract_account(soup)
    author = extract_author(soup.get_text())  # 传入soup.get_text()
    pub_time = extract_pub_time(soup)

    print(f"[OK] 标题: {title}")
    print(f"[OK] 公众号: {account}")

    # 提取正文
    print("[INFO] 提取正文...")
    paragraphs = extract_content(soup)

    print(f"[OK] 段落数: {len(paragraphs)}")

    # 生成Markdown
    print("[INFO] 生成Markdown...")
    md = generate_markdown(title, account, author, pub_time, url, paragraphs)

    # 保存
    if output_dir is None:
        output_dir = str(Path.home() / "Desktop")

    safe_title = re.sub(r'[<>:"/\\|?*]', '_', title)[:50]
    if not safe_title:
        safe_title = "未命名文章"

    output_path = Path(output_dir) / f"{safe_title}.md"
    output_path.write_text(md, encoding='utf-8')

    print(f"[OK] 保存: {output_path}")
    print(f"[INFO] 大小: {len(md)} bytes")

    return str(output_path)


def extract_title(soup) -> str:
    """提取标题"""
    selectors = ['h1.rich_media_title', 'h2.rich_media_title', '#activity_name']
    for sel in selectors:
        elem = soup.select_one(sel)
        if elem:
            title = elem.get_text(strip=True)
            title = re.sub(r'\s*[-–—|｜]\s*.*?律师事务所\s*$', '', title, flags=re.IGNORECASE)
            return title.strip()
    return "未知标题"


def extract_account(soup) -> str:
    """提取公众号"""
    selectors = ['.profile_nickname', '#js_name']
    for sel in selectors:
        elem = soup.select_one(sel)
        if elem:
            return elem.get_text(strip=True)
    return "未知公众号"


def extract_author(text: str) -> str:
    """提取作者"""
    patterns = [
        r'([一-龥]{2,4})\s*律师',
        r'文[：:]\s*([一-龥]{2,4})',
        r'作者[：:]\s*([一-龥]{2,4})',
    ]
    for pattern in patterns:
        match = re.search(pattern, text)
        if match:
            return match.group(1)
    return ""


def extract_pub_time(soup) -> str:
    """提取发布时间"""
    text = soup.get_text()
    match = re.search(r'(\d{4}年\d{1,2}月\d{1,2}日)', text)
    if match:
        return match.group(1)

    # 尝试从meta提取
    for meta in soup.find_all('meta'):
        if meta.get('property') == 'article:published_time':
            content = meta.get('content', '')
            if content:
                try:
                    dt = datetime.fromisoformat(content.replace('Z', '+00:00'))
                    return dt.strftime('%Y年%m月%d日')
                except:
                    pass

    return datetime.now().strftime('%Y年%m月%d日')


def extract_content(soup) -> list:
    """
    提取正文内容 - 递归遍历所有文本节点
    """
    content_elem = soup.select_one('#js_content') or soup.select_one('.rich_media_content')

    if not content_elem:
        return []

    paragraphs = []
    seen_texts = set()

    # 递归提取所有文本
    def extract_text_nodes(elem):
        """递归提取文本节点"""
        results = []

        if isinstance(elem, NavigableString):
            text = str(elem).strip()
            if text:
                results.append(text)
        elif isinstance(elem, Tag):
            # 跳过脚本、样式等
            if elem.name in ['script', 'style', 'iframe', 'video', 'img', 'svg']:
                return results

            # 递归处理子元素
            for child in elem.children:
                results.extend(extract_text_nodes(child))

        return results

    # 提取所有内容
    all_texts = extract_text_nodes(content_elem)

    # 合并连续的文本片段（处理被分割的段落）
    merged_texts = []
    current = ""

    for text in all_texts:
        # 清理
        text = re.sub(r'\s+', ' ', text).strip()
        text = text.replace('\xa0', ' ')
        text = text.replace('&nbsp;', ' ')
        text = text.replace('　', ' ')

        if not text or len(text) < 2:
            continue

        # 如果当前片段很短，可能是前一个片段的延续
        if len(current) < 10 and current:
            current += text
        else:
            if current:
                merged_texts.append(current)
            current = text

    if current:
        merged_texts.append(current)

    # 去重和过滤
    for text in merged_texts:
        # 过滤太短的
        if len(text) < 5:
            continue

        # 过滤重复
        if text in seen_texts:
            continue

        # 过滤微信噪音
        if re.search(r'点击关注|长按.*?二维码|扫描.*?二维码|阅读原文|关注我们', text):
            continue

        # 过滤纯装饰性文字
        if re.match(r'^[0-9\s\.\,\:\;\-–—]+$', text):
            continue

        paragraphs.append(text)
        seen_texts.add(text)

    return paragraphs


def generate_markdown(title: str, account: str, author: str, pub_time: str, url: str, paragraphs: list) -> str:
    """生成Markdown文档"""

    md = f"""# {title}

**发布公众号**: {account}
**作者**: {author if author else account}
**发布时间**: {pub_time}
**原文链接**: {url}

---

"""

    # 检测是否是司法解释类文档
    is_legal = any(kw in title for kw in ['解释', '规定', '意见', '通知', '批复', '解答', '实施细则'])

    if is_legal:
        md += "## 文件信息\n\n"

        if '最高人民法院' in title or '最高法' in title:
            md += "**发布机关**: 最高人民法院\n\n"

        # 查找生效日期
        full_text = ' '.join(paragraphs)
        eff_match = re.search(r'(\d{4}年\d{1,2}月\d{1,2}日)\s*(?:起施行|生效|实施|开始执行)', full_text)
        if eff_match:
            md += f"**生效日期**: {eff_match.group(1)}\n\n"

        # 查找文号
        doc_match = re.search(r'[（(]\d{4}[）)][^\n]*?号', full_text)
        if doc_match:
            md += f"**文号**: {doc_match.group(0)}\n\n"

        md += "---\n\n## 正文\n\n"

    # 正文段落
    for para in paragraphs:
        md += f"{para}\n\n"

    md += f"\n---\n\n*提取时间: {datetime.now().strftime('%Y-%m-%d %H:%M:%S')}*\n"
    md += "*提取工具: WeChat Article Extractor*\n"

    return md


def main():
    if len(sys.argv) < 2:
        print("用法: python wechat_full_extractor.py <文章URL> [输出目录]")
        print("示例: python wechat_full_extractor.py https://mp.weixin.qq.com/s/xxx")
        sys.exit(1)

    url = sys.argv[1]
    output_dir = sys.argv[2] if len(sys.argv) > 2 else str(Path.home() / "Desktop")

    try:
        result = extract_wechat_article(url, output_dir)
        print(f"\n[SUCCESS] {result}")
        sys.exit(0)
    except Exception as e:
        print(f"\n[ERROR] {e}")
        import traceback
        traceback.print_exc()
        sys.exit(1)


if __name__ == '__main__':
    main()
