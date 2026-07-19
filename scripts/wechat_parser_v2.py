#!/usr/bin/env python3
"""
微信公众号文章解析器 V2 - 增强版
更好的去重和内容提取
"""

import re
import sys
from pathlib import Path
from datetime import datetime
from collections import OrderedDict

try:
    import requests
    from bs4 import BeautifulSoup, NavigableString, Tag
except ImportError:
    print("安装依赖中...")
    import subprocess
    subprocess.check_call([sys.executable, "-m", "pip", "install", "requests", "beautifulsoup4", "-q"])
    import requests
    from bs4 import BeautifulSoup, NavigableString, Tag


class WeChatArticleParserV2:
    """微信公众号文章解析器 V2"""

    def __init__(self):
        self.session = requests.Session()
        self.session.headers.update({
            'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36',
            'Accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
            'Accept-Language': 'zh-CN,zh;q=0.9,en;q=0.8',
        })

    def parse_article(self, url: str, output_dir: str = None) -> str:
        """解析文章并生成MD"""
        print(f"[INFO] 抓取文章: {url}")

        try:
            response = self.session.get(url, timeout=30)
            response.raise_for_status()
            response.encoding = 'utf-8'

            soup = BeautifulSoup(response.text, 'html.parser')

            # 元数据
            title = self._clean_title(self._extract_text(soup, ['h1.rich_media_title', 'h2.rich_media_title', '#activity_name']))
            account = self._extract_text(soup, ['.profile_nickname', '#js_name'])
            pub_time = self._extract_time(soup)
            author = self._extract_author(soup)

            print(f"[OK] 标题: {title}")
            print(f"[OK] 公众号: {account}")

            # 解析正文
            content_sections = self._parse_content(soup)

            # 生成MD
            md = self._build_markdown(title, account, author, pub_time, url, content_sections)

            # 保存
            if output_dir is None:
                output_dir = str(Path.home() / "Desktop")
            filepath = Path(output_dir) / self._safe_filename(title)
            filepath.write_text(md, encoding='utf-8')

            print(f"[OK] 已保存: {filepath} ({len(md)} bytes)")
            return str(filepath)

        except Exception as e:
            print(f"[ERROR] {e}")
            import traceback
            traceback.print_exc()
            return None

    def _extract_text(self, soup, selectors):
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
        title = re.sub(r'\s*[-–—\|｜]\s*山东诚迈律师事务所$', '', title)
        title = re.sub(r'\s*\|\s*.*?Law\s*Firm$', '', title, flags=re.IGNORECASE)
        return title.strip()

    def _extract_time(self, soup):
        """提取时间"""
        text = soup.get_text()
        patterns = [
            r'(\d{4}年\d{1,2}月\d{1,2}日)',
            r'(\d{4}-\d{2}-\d{2})',
        ]
        for pattern in patterns:
            match = re.search(pattern, text)
            if match:
                return match.group(1)

        # 从meta标签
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

    def _extract_author(self, soup):
        """提取作者"""
        text = soup.get_text()
        # 从文本中查找"程晓东"等作者名
        match = re.search(r'([一-龥]{2,4})\s*(?:律师|合伙人|作者)', text)
        if match:
            return match.group(1)
        return ""

    def _parse_content(self, soup):
        """解析正文内容 - 改进版"""
        # 找到正文容器
        content = soup.select_one('#js_content') or soup.select_one('.rich_media_content')

        if not content:
            return []

        # 收集所有段落并去重
        sections = []
        seen_texts = set()

        # 处理所有直接子元素
        for elem in content.children:
            if not isinstance(elem, Tag):
                continue

            tag_name = elem.name.lower()

            # 标题
            if tag_name in ['h1', 'h2', 'h3', 'h4', 'strong', 'b']:
                text = elem.get_text(strip=True)
                if text and len(text) > 1 and text not in seen_texts:
                    # 判断是否是司法解释条文
                    if re.match(r'^第[一二三四五六七八九十\d]+条', text):
                        sections.append(('article', text))
                        seen_texts.add(text)
                    elif len(text) < 100:  # 短标题
                        sections.append(('heading', text))
                        seen_texts.add(text)

            # 段落
            elif tag_name == 'p':
                text = elem.get_text(strip=True)
                if text and len(text) > 5 and text not in seen_texts:
                    # 清理微信特有的内容
                    text = self._clean_wechat_text(text)
                    if text:
                        sections.append(('paragraph', text))
                        seen_texts.add(text)

            # section 标签
            elif tag_name == 'section':
                # 递归处理
                for child in elem.find_all(['p', 'h1', 'h2', 'h3', 'h4']):
                    if child.name in ['h1', 'h2', 'h3', 'h4']:
                        text = child.get_text(strip=True)
                        if text and len(text) < 100 and text not in seen_texts:
                            sections.append(('heading', text))
                            seen_texts.add(text)
                    elif child.name == 'p':
                        text = child.get_text(strip=True)
                        if text and len(text) > 5 and text not in seen_texts:
                            text = self._clean_wechat_text(text)
                            if text:
                                sections.append(('paragraph', text))
                                seen_texts.add(text)

        # 如果提取太少，尝试直接提取所有段落
        if len([s for s in sections if s[0] == 'paragraph']) < 10:
            paragraphs = content.find_all('p')
            for p in paragraphs:
                text = p.get_text(strip=True)
                if text and len(text) > 5 and text not in seen_texts:
                    text = self._clean_wechat_text(text)
                    if text:
                        sections.append(('paragraph', text))
                        seen_texts.add(text)

        return sections

    def _clean_wechat_text(self, text):
        """清理微信特有内容"""
        # 移除微信logo、二维码提示等
        text = re.sub(r'点击.*?关注', '', text)
        text = re.sub(r'长按.*?二维码', '', text)
        text = re.sub(r'扫描.*?二维码', '', text)
        text = re.sub(r'关注我们', '', text)
        text = re.sub(r'阅读原文', '', text)
        # 清理多余空格
        text = re.sub(r'\s+', ' ', text).strip()
        return text

    def _build_markdown(self, title, account, author, pub_time, url, sections):
        """构建Markdown文档"""
        md = f"""# {title}

**发布公众号**: {account}
**作者**: {author if author else account}
**发布时间**: {pub_time}
**原文链接**: {url}

---

"""

        # 检测是否是司法解释
        is_legal = '解释' in title or '司法解释' in title or '最高人民法院' in title

        if is_legal:
            # 提取司法解释基本信息
            md += "## 司法解释信息\n\n"
            if '最高人民法院' in title:
                md += f"**发布机关**: 最高人民法院\n\n"

            # 查找生效日期
            full_text = ' '.join([s[1] for s in sections])
            date_match = re.search(r'(\d{4}年\d{1,2}月\d{1,2}日)\s*(?:起施行|生效|实施)', full_text)
            if date_match:
                md += f"**生效日期**: {date_match.group(1)}\n\n"

            md += "---\n\n## 正文内容\n\n"

        # 添加内容
        in_interpretation = False
        interpretation_items = []

        for section_type, text in sections:
            if section_type == 'article':
                # 司法解释条文
                md += f"### {text}\n\n"
                in_interpretation = True
            elif section_type == 'heading':
                md += f"### {text}\n\n"
            elif section_type == 'paragraph':
                if in_interpretation:
                    interpretation_items.append(text)
                    md += f"{text}\n\n"
                else:
                    md += f"{text}\n\n"

        md += f"\n---\n\n*提取时间: {datetime.now().strftime('%Y-%m-%d %H:%M:%S')}*\n"
        md += "*提取工具: WeChat Article Parser V2*\n"

        return md

    def _safe_filename(self, title):
        """生成安全文件名"""
        safe = re.sub(r'[<>:"/\\|?*]', '_', title)
        safe = re.sub(r'\s+', '_', safe)
        return f"{safe[:80]}.md"


def main():
    if len(sys.argv) < 2:
        print("用法: python wechat_parser_v2.py <URL> [输出目录]")
        sys.exit(1)

    url = sys.argv[1]
    output_dir = sys.argv[2] if len(sys.argv) > 2 else str(Path.home() / "Desktop")

    parser = WeChatArticleParserV2()
    result = parser.parse_article(url, output_dir)

    if result:
        print(f"\n[SUCCESS] {result}")
        sys.exit(0)
    else:
        print("\n[FAILED]")
        sys.exit(1)


if __name__ == '__main__':
    main()
