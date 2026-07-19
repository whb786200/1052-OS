#!/usr/bin/env python3
"""
微信公众号文章解析器 - 专门提取司法解释内容
"""

import re
import sys
from pathlib import Path
from datetime import datetime

try:
    import requests
    from bs4 import BeautifulSoup
except ImportError:
    print("安装依赖中...")
    import subprocess
    subprocess.check_call([sys.executable, "-m", "pip", "install", "requests", "beautifulsoup4", "-q"])
    import requests
    from bs4 import BeautifulSoup


class WeChatLegalArticleExtractor:
    """微信公众号法律文章提取器 - 专门针对司法解释"""

    def __init__(self):
        self.session = requests.Session()
        self.session.headers.update({
            'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36',
            'Accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
            'Accept-Language': 'zh-CN,zh;q=0.9,en;q=0.8',
        })

    def extract_legal_interpretation(self, url: str, output_dir: str = None) -> str:
        """
        提取司法解释文章并生成结构化MD文档

        Args:
            url: 文章URL
            output_dir: 输出目录

        Returns:
            输出文件路径
        """
        print(f"[INFO] 正在抓取: {url}")

        try:
            response = self.session.get(url, timeout=30)
            response.raise_for_status()
            response.encoding = 'utf-8'

            soup = BeautifulSoup(response.text, 'html.parser')

            # 提取元数据
            title = self._extract_title(soup)
            account = self._extract_account(soup)
            author = self._extract_author(soup)
            pub_time = self._extract_publish_time(soup)

            print(f"[OK] 标题: {title}")
            print(f"[OK] 公众号: {account}")

            # 提取正文并解析司法解释结构
            content_structure = self._parse_legal_content(soup)

            # 生成 Markdown
            md = self._generate_markdown(
                title=title,
                account=account,
                author=author,
                pub_time=pub_time,
                url=url,
                structure=content_structure
            )

            # 保存文件
            if output_dir is None:
                output_dir = str(Path.home() / "Desktop")
            output_path = Path(output_dir) / self._safe_filename(title)
            output_path.write_text(md, encoding='utf-8')

            print(f"[OK] 已保存: {output_path}")
            return str(output_path)

        except Exception as e:
            print(f"[ERROR] 提取失败: {e}")
            import traceback
            traceback.print_exc()
            return None

    def _extract_title(self, soup: BeautifulSoup) -> str:
        """提取标题"""
        selectors = [
            'h1.rich_media_title',
            'h2.rich_media_title',
            '#activity_name',
            'title',
        ]
        for sel in selectors:
            elem = soup.select_one(sel)
            if elem:
                text = elem.get_text(strip=True)
                if text:
                    # 清理微信公众号标题后缀
                    text = re.sub(r'\s*[-–—]\s*山东诚迈律师事务所$', '', text)
                    return text
        return "未知标题"

    def _extract_account(self, soup: BeautifulSoup) -> str:
        """提取公众号名称"""
        selectors = [
            '.profile_nickname',
            '#js_name',
            '.rich_media_meta_nickname',
        ]
        for sel in selectors:
            elem = soup.select_one(sel)
            if elem:
                return elem.get_text(strip=True)
        return "未知公众号"

    def _extract_author(self, soup: BeautifulSoup) -> str:
        """提取作者"""
        # 尝试从文本中查找作者信息
        text = soup.get_text()
        patterns = [
            r'作者[：:]\s*(\S+)',
            r'文[：:]\s*(\S+)',
        ]
        for pattern in patterns:
            match = re.search(pattern, text)
            if match:
                return match.group(1).strip()
        return self._extract_account(soup)

    def _extract_publish_time(self, soup: BeautifulSoup) -> str:
        """提取发布时间"""
        # 从文本中查找日期
        text = soup.get_text()
        patterns = [
            r'(\d{4}年\d{1,2}月\d{1,2}日)',
            r'(\d{4}-\d{2}-\d{2})',
            r'(\d{4}/\d{2}/\d{2})',
        ]
        for pattern in patterns:
            match = re.search(pattern, text)
            if match:
                return match.group(1)

        # 从 meta 标签提取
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

    def _parse_legal_content(self, soup: BeautifulSoup) -> dict:
        """
        解析法律文章结构

        Returns:
            结构化内容字典
        """
        # 获取正文容器
        content_elem = (
            soup.select_one('#js_content') or
            soup.select_one('.rich_media_content') or
            soup
        )

        if not content_elem:
            return {'type': 'unknown', 'content': ''}

        # 提取所有段落
        sections = []
        current_section = None

        # 查找所有有意义的标签
        for elem in content_elem.find_all(['p', 'h1', 'h2', 'h3', 'h4', 'section']):
            text = elem.get_text(strip=True)
            if not text or len(text) < 2:
                continue

            # 判断是否为标题
            is_heading = elem.name in ['h1', 'h2', 'h3', 'h4']
            is_section_title = False

            # 司法解释条文的典型格式
            if re.match(r'^第[一二三四五六七八九十百千]+条\s*[\(（]', text):
                is_section_title = True
            elif re.match(r'^第\d+条\s*[\(（]', text):
                is_section_title = True
            elif re.match(r'^[一二三四五六七八九十]+[、\.．\s]', text) and len(text) < 100:
                is_section_title = True
            elif elem.name in ['h2', 'h3']:
                is_section_title = True

            if is_heading or is_section_title:
                if current_section:
                    sections.append(current_section)
                current_section = {
                    'title': text,
                    'level': elem.name if is_heading else 'section',
                    'content': []
                }
            elif current_section:
                current_section['content'].append(text)
            else:
                # 前言或引言
                if not sections:
                    sections.append({
                        'title': '前言',
                        'level': 'intro',
                        'content': [text]
                    })
                else:
                    current_section = {
                        'title': '正文',
                        'level': 'body',
                        'content': [text]
                    }
                    sections.append(current_section)

        if current_section and current_section not in sections:
            sections.append(current_section)

        # 提取关键信息
        key_info = self._extract_legal_metadata(content_elem)

        return {
            'type': 'legal_interpretation',
            'metadata': key_info,
            'sections': sections
        }

    def _extract_legal_metadata(self, elem) -> dict:
        """提取法律文件元数据"""
        text = elem.get_text()

        metadata = {
            'law_name': '',
            'issuing_authority': '',
            'doc_number': '',
            'effective_date': '',
        }

        # 提取法律名称
        patterns = [
            r'《([^》]+)》',
            r'([^《]*?解释(?:二)?[^》]*)',
        ]
        for pattern in patterns:
            match = re.search(pattern, text)
            if match and '最高人民法院' in match.group(1):
                metadata['law_name'] = match.group(0).strip('《》')
                break

        # 提取发布机关
        if '最高人民法院' in text:
            metadata['issuing_authority'] = '最高人民法院'

        # 提取文号
        match = re.search(r'[（(]\d{4}.*?法.*?[）)][\d号]+', text)
        if match:
            metadata['doc_number'] = match.group(0)

        # 提取生效日期
        date_patterns = [
            r'(\d{4}年\d{1,2}月\d{1,2}日)\s*(?:起施行|生效|实施)',
            r'本解释.*?(\d{4}年\d{1,2}月\d{1,2}日)',
        ]
        for pattern in date_patterns:
            match = re.search(pattern, text)
            if match:
                metadata['effective_date'] = match.group(1)
                break

        return metadata

    def _generate_markdown(self, title: str, account: str, author: str,
                          pub_time: str, url: str, structure: dict) -> str:
        """生成结构化 Markdown 文档"""

        md = f"""# {title}

**发布公众号**: {account}
**作者**: {author}
**发布时间**: {pub_time}
**原文链接**: {url}

---

"""

        # 添加元数据
        if structure.get('type') == 'legal_interpretation':
            metadata = structure.get('metadata', {})
            if metadata.get('law_name'):
                md += f"**司法解释名称**: 《{metadata['law_name']}》\n\n"
            if metadata.get('issuing_authority'):
                md += f"**发布机关**: {metadata['issuing_authority']}\n\n"
            if metadata.get('doc_number'):
                md += f"**文号**: {metadata['doc_number']}\n\n"
            if metadata.get('effective_date'):
                md += f"**生效日期**: {metadata['effective_date']}\n\n"

            md += "---\n\n"

        # 添加正文内容
        sections = structure.get('sections', [])
        for section in sections:
            title = section.get('title', '')
            level = section.get('level', 'section')
            content_lines = section.get('content', [])

            # 根据层级选择标题格式
            if level == 'h1':
                md += f"# {title}\n\n"
            elif level == 'h2':
                md += f"## {title}\n\n"
            elif level == 'h3':
                md += f"### {title}\n\n"
            elif level == 'h4':
                md += f"#### {title}\n\n"
            elif level == 'intro':
                md += f"## 前言\n\n"
            else:
                md += f"## {title}\n\n"

            # 添加内容
            for line in content_lines:
                # 清理重复内容
                line = line.strip()
                if line and len(line) > 1:
                    md += f"{line}\n\n"

        md += f"\n---\n\n*文档提取时间: {datetime.now().strftime('%Y-%m-%d %H:%M:%S')}*\n"
        md += f"*提取工具: WeChat Legal Article Extractor*\n"

        return md

    def _safe_filename(self, title: str) -> str:
        """生成安全的文件名"""
        # 移除非法字符
        safe = re.sub(r'[<>:"/\\|?*]', '_', title)
        # 限制长度
        safe = safe[:80]
        return f"{safe}.md"


def main():
    if len(sys.argv) < 2:
        print("用法: python wechat_legal_extractor.py <文章URL> [输出目录]")
        print("示例: python wechat_legal_extractor.py https://mp.weixin.qq.com/s/xxx")
        sys.exit(1)

    url = sys.argv[1]
    output_dir = sys.argv[2] if len(sys.argv) > 2 else str(Path.home() / "Desktop")

    extractor = WeChatLegalArticleExtractor()
    result = extractor.extract_legal_interpretation(url, output_dir)

    if result:
        print(f"\n[SUCCESS] 司法解释文档已生成: {result}")
        sys.exit(0)
    else:
        print("\n[FAILED] 提取失败")
        sys.exit(1)


if __name__ == '__main__':
    main()
