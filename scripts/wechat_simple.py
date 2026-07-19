#!/usr/bin/env python3
"""
微信公众号文章提取器 - 精简高效版
专门针对司法解释类文章优化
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


class WeChatExtractor:
    """微信文章提取器"""

    def __init__(self):
        self.session = requests.Session()
        self.session.headers.update({
            'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36'
        })

    def fetch_and_parse(self, url: str) -> dict:
        """抓取并解析文章"""
        print(f"[INFO] 抓取: {url}")

        response = self.session.get(url, timeout=30)
        response.encoding = 'utf-8'

        soup = BeautifulSoup(response.text, 'html.parser')

        # 元数据
        title = self._get_text(soup, ['h1.rich_media_title', 'h2.rich_media_title'])
        title = self._clean_title(title)
        account = self._get_text(soup, ['.profile_nickname', '#js_name'])
        author = self._find_author(soup.get_text())
        pub_time = self._find_date(soup.get_text())

        print(f"[OK] 标题: {title}")
        print(f"[OK] 公众号: {account}")

        # 正文
        paragraphs = self._extract_paragraphs(soup)
        print(f"[OK] 段落数: {len(paragraphs)}")

        return {
            'title': title,
            'account': account,
            'author': author,
            'pub_time': pub_time,
            'paragraphs': paragraphs,
            'url': url,
        }

    def _get_text(self, soup, selectors):
        """从多个选择器提取文本"""
        for sel in selectors:
            elem = soup.select_one(sel)
            if elem:
                text = elem.get_text(strip=True)
                if text:
                    return text
        return ""

    def _clean_title(self, title):
        """清理标题"""
        title = re.sub(r'\s*[-–—\|\|｜]\s*.*?(?:Law\s*Firm|律师事务所)?$', '', title, flags=re.IGNORECASE)
        return title.strip()

    def _find_author(self, text):
        """查找作者"""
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

    def _find_date(self, text):
        """查找日期"""
        match = re.search(r'(\d{4}年\d{1,2}月\d{1,2}日)', text)
        return match.group(1) if match else datetime.now().strftime('%Y年%m月%d日')

    def _extract_paragraphs(self, soup):
        """提取段落"""
        content = soup.select_one('#js_content') or soup.select_one('.rich_media_content')

        if not content:
            return []

        paragraphs = []
        seen = set()

        # 提取所有<p>标签
        for p in content.find_all('p'):
            text = p.get_text(separator=' ', strip=True)
            text = re.sub(r'\s+', ' ', text).strip()
            text = text.replace('\xa0', ' ')  # 替换non-breaking space

            # 过滤
            if not text or len(text) < 3:
                continue
            if text in seen:
                continue
            if re.search(r'点击关注|长按|二维码|阅读原文', text):
                continue

            paragraphs.append(text)
            seen.add(text)

        return paragraphs

    def to_markdown(self, article: dict) -> str:
        """转换为Markdown"""
        md = f"""# {article['title']}

**发布公众号**: {article['account']}
**作者**: {article['author'] if article['author'] else article['account']}
**发布时间**: {article['pub_time']}
**原文链接**: {article['url']}

---

"""

        # 判断是否是司法解释
        is_legal = any(kw in article['title'] for kw in ['解释', '规定', '意见', '通知', '批复', '解答'])

        if is_legal:
            md += "## 基本信息\n\n"
            if '最高人民法院' in article['title'] or '最高法' in article['title']:
                md += "**发布机关**: 最高人民法院\n\n"

            # 查找生效日期
            full_text = ' '.join(article['paragraphs'])
            eff_match = re.search(r'(\d{4}年\d{1,2}月\d{1,2}日)\s*(?:起施行|生效|实施)', full_text)
            if eff_match:
                md += f"**生效日期**: {eff_match.group(1)}\n\n"

            doc_match = re.search(r'[（(]\d{4}[）)][^\n]*?号', full_text)
            if doc_match:
                md += f"**文号**: {doc_match.group(0)}\n\n"

            md += "---\n\n## 正文\n\n"

        # 正文段落
        for para in article['paragraphs']:
            md += f"{para}\n\n"

        md += f"---\n\n*提取时间: {datetime.now().strftime('%Y-%m-%d %H:%M:%S')}*\n"

        return md

    def save(self, article: dict, output_dir: str = None) -> str:
        """保存到文件"""
        if output_dir is None:
            output_dir = str(Path.home() / "Desktop")

        md = self.to_markdown(article)

        # 生成文件名
        safe_title = re.sub(r'[<>:"/\\|?*]', '_', article['title'])[:60]
        if not safe_title:
            safe_title = "extracted_article"
        filename = f"{safe_title}.md"

        output_path = Path(output_dir) / filename
        output_path.write_text(md, encoding='utf-8')

        print(f"[OK] 已保存: {output_path} ({len(md)} bytes, {len(article['paragraphs'])} 段)")
        return str(output_path)


def main():
    if len(sys.argv) < 2:
        print("用法: python wechat_simple.py <URL> [输出目录]")
        sys.exit(1)

    url = sys.argv[1]
    output_dir = sys.argv[2] if len(sys.argv) > 2 else str(Path.home() / "Desktop")

    extractor = WeChatExtractor()
    article = extractor.fetch_and_parse(url)
    result = extractor.save(article, output_dir)

    print(f"\n[SUCCESS] {result}")
    return result


if __name__ == '__main__':
    main()
