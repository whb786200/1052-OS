#!/usr/bin/env python3
"""
微信文章提取器 - 最终优化版
智能去重、分段、合并
"""

import re
import sys
from pathlib import Path
from datetime import datetime
from html import unescape

try:
    from bs4 import BeautifulSoup
    import requests
except ImportError:
    import subprocess
    subprocess.check_call([sys.executable, "-m", "pip", "install", "requests", "beautifulsoup4", "-q"])
    from bs4 import BeautifulSoup
    import requests


class WeChatExtractorPro:
    """专业微信文章提取器"""

    def extract(self, url: str, output_dir: str = None) -> str:
        """提取文章主函数"""
        print(f"[INFO] 抓取: {url}")

        response = requests.get(url, timeout=30, headers={
            'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36'
        })
        response.encoding = 'utf-8'

        soup = BeautifulSoup(response.text, 'html.parser')

        # 元数据
        title = self._extract_title(soup)
        account = self._extract_account(soup)
        pub_time = self._extract_time(soup)

        print(f"[OK] 标题: {title}")
        print(f"[OK] 公众号: {account}")

        # 提取正文
        paragraphs = self._extract_paragraphs(soup)
        print(f"[OK] 段落: {len(paragraphs)}")

        # 后处理
        paragraphs = self._smart_merge(paragraphs)
        paragraphs = self._deduplicate(paragraphs)
        print(f"[OK] 优化后: {len(paragraphs)} 段")

        # 生成MD
        md = self._gen_md(title, account, pub_time, url, paragraphs)

        # 保存
        if not output_dir:
            output_dir = str(Path.home() / "Desktop")

        safe = re.sub(r'[<>:"/\\|?*]', '_', title)[:50] or "未命名"
        output_path = Path(output_dir) / f"{safe}.md"
        output_path.write_text(md, encoding='utf-8')

        print(f"[OK] 保存: {output_path}")
        print(f"[INFO] 大小: {len(md)//1024}KB")
        return str(output_path)

    def _extract_title(self, soup) -> str:
        for sel in ['h1.rich_media_title', 'h2.rich_media_title', '#activity_name']:
            elem = soup.select_one(sel)
            if elem:
                t = elem.get_text(strip=True)
                t = re.sub(r'\s*[-–—\|\|｜]\s*.*?(?:Law\s*Firm|律师事务所)?\s*$', '', t, flags=re.IGNORECASE)
                return t.strip()
        return "未知标题"

    def _extract_account(self, soup) -> str:
        for sel in ['.profile_nickname', '#js_name']:
            elem = soup.select_one(sel)
            if elem:
                return elem.get_text(strip=True)
        return "未知公众号"

    def _extract_time(self, soup) -> str:
        text = soup.get_text()
        m = re.search(r'(\d{4}年\d{1,2}月\d{1,2}日)', text)
        return m.group(1) if m else datetime.now().strftime('%Y年%m月%d日')

    def _extract_paragraphs(self, soup) -> list:
        """提取段落"""
        content = soup.select_one('#js_content') or soup.select_one('.rich_media_content')
        if not content:
            return []

        # 获取所有<p>和<section>的文本
        raw_paragraphs = []

        # 1. <p> 标签
        for p in content.find_all('p'):
            text = self._clean_text(p.get_text(separator=' ', strip=True))
            if text:
                raw_paragraphs.append(text)

        # 2. <section> 标签内的所有文本
        for sec in content.find_all('section'):
            # 获取section内的所有文本节点
            all_text = []
            for text_node in sec.find_all(string=True):
                t = str(text_node).strip()
                if t:
                    all_text.append(t)

            # 合并
            combined = ' '.join(all_text)
            combined = self._clean_text(combined)
            if combined and len(combined) > 5:
                raw_paragraphs.append(combined)

        return raw_paragraphs

    def _clean_text(self, text: str) -> str:
        """清理文本"""
        text = re.sub(r'\s+', ' ', text).strip()
        text = text.replace('\xa0', ' ').replace('&nbsp;', ' ').replace('　', ' ')
        text = unescape(text)
        return text

    def _smart_merge(self, paragraphs: list) -> list:
        """智能合并短段落"""
        result = []
        buffer = ""

        for p in paragraphs:
            # 过滤噪音
            if len(p) < 2:
                continue
            if re.search(r'^\s*[0-9\s\.\,\:\;\-–—…]+\s*$', p):
                continue
            if re.search(r'点击关注|长按.*?二维码|扫描.*?二维码|阅读原文', p):
                continue

            # 合并短的片段
            if buffer:
                if len(buffer) < 15 or len(p) < 15:
                    buffer += ' ' + p
                else:
                    result.append(buffer)
                    buffer = p
            else:
                buffer = p

        if buffer:
            result.append(buffer)

        return result

    def _deduplicate(self, paragraphs: list) -> list:
        """去重"""
        result = []
        seen = set()
        for p in paragraphs:
            # 规范化用于比较
            normalized = re.sub(r'\s+', '', p)
            if normalized not in seen and len(p) > 5:
                result.append(p)
                seen.add(normalized)
        return result

    def _gen_md(self, title: str, account: str, pub_time: str, url: str, paragraphs: list) -> str:
        """生成Markdown"""

        md = f"""# {title}

**发布公众号**: {account}
**发布时间**: {pub_time}
**原文链接**: {url}

---

"""

        # 检测法律文件
        is_legal = any(kw in title for kw in ['解释', '规定', '意见', '通知', '批复', '解答'])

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
        print("用法: python wechat_pro.py <URL> [输出目录]")
        sys.exit(1)

    url = sys.argv[1]
    output_dir = sys.argv[2] if len(sys.argv) > 2 else str(Path.home() / "Desktop")

    try:
        extractor = WeChatExtractorPro()
        result = extractor.extract(url, output_dir)
        print(f"\n[SUCCESS] {result}")
        sys.exit(0)
    except Exception as e:
        print(f"\n[ERROR] {e}")
        import traceback
        traceback.print_exc()
        sys.exit(1)


if __name__ == '__main__':
    main()
