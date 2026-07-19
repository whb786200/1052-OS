#!/usr/bin/env python3
"""
微信公众号文章抓取工具
基于 wechatpy 和 requests-html
"""

import re
import sys
from pathlib import Path
from typing import Optional

try:
    import requests
    from bs4 import BeautifulSoup
except ImportError as e:
    print(f"缺少依赖: {e}")
    print("正在安装依赖...")
    import subprocess
    subprocess.check_call([sys.executable, "-m", "pip", "install", "requests", "beautifulsoup4", "-q"])
    import requests
    from bs4 import BeautifulSoup


class WeChatArticleExtractor:
    """微信公众号文章提取器"""

    def __init__(self):
        self.session = requests.Session()
        self.session.headers.update({
            'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
            'Accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,image/webp,*/*;q=0.8',
            'Accept-Language': 'zh-CN,zh;q=0.8,en-US;q=0.5,en;q=0.3',
            'Accept-Encoding': 'gzip, deflate',
            'Connection': 'keep-alive',
            'Upgrade-Insecure-Requests': '1',
        })

    def extract_article(self, url: str) -> Optional[dict]:
        """
        从微信公众号文章URL提取内容

        Args:
            url: 微信公众号文章链接

        Returns:
            包含文章信息的字典，失败返回None
        """
        try:
            print(f"正在抓取文章: {url}")
            response = self.session.get(url, timeout=30)
            response.raise_for_status()
            response.encoding = 'utf-8'

            soup = BeautifulSoup(response.text, 'html.parser')

            # 提取文章信息
            article = {
                'url': url,
                'title': self._extract_title(soup),
                'author': self._extract_author(soup),
                'account': self._extract_account(soup),
                'publish_time': self._extract_publish_time(soup),
                'content': self._extract_content(soup),
                'html': response.text,
            }

            print(f"[OK] 成功提取文章: {article['title']}")
            return article

        except Exception as e:
            print(f"[ERROR] 提取失败: {e}")
            return None

    def _extract_title(self, soup: BeautifulSoup) -> str:
        """提取文章标题"""
        # 尝试多种选择器
        selectors = [
            'h1.rich_media_title',
            'h2.rich_media_title',
            '#activity_name',
            '.rich_media_meta_nickname',
        ]
        for selector in selectors:
            elem = soup.select_one(selector)
            if elem:
                return elem.get_text(strip=True)
        return "未知标题"

    def _extract_author(self, soup: BeautifulSoup) -> str:
        """提取作者"""
        selectors = [
            '#js_name',
            '.rich_media_meta_nickname',
            '.profile_nickname',
        ]
        for selector in selectors:
            elem = soup.select_one(selector)
            if elem:
                return elem.get_text(strip=True)
        return "未知作者"

    def _extract_account(self, soup: BeautifulSoup) -> str:
        """提取公众号名称"""
        selectors = [
            '.profile_nickname',
            '#js_name',
            '.rich_media_meta_nickname',
        ]
        for selector in selectors:
            elem = soup.select_one(selector)
            if elem:
                return elem.get_text(strip=True)
        return "未知公众号"

    def _extract_publish_time(self, soup: BeautifulSoup) -> str:
        """提取发布时间"""
        selectors = [
            '#publish_time',
            '.rich_media_meta_text',
            '#js_publish_time',
        ]
        for selector in selectors:
            elem = soup.select_one(selector)
            if elem:
                text = elem.get_text(strip=True)
                if text:
                    return text

        # 尝试从 script 标签提取
        scripts = soup.find_all('script')
        for script in scripts:
            text = script.string or ''
            match = re.search(r'var\s+ct\s*=\s*"(\d+)"', text)
            if match:
                from datetime import datetime
                timestamp = int(match.group(1))
                return datetime.fromtimestamp(timestamp).strftime('%Y-%m-%d %H:%M:%S')

        return "未知时间"

    def _extract_content(self, soup: BeautifulSoup) -> str:
        """提取正文内容"""
        # 微信文章正文容器
        content_elem = (
            soup.select_one('#js_content') or
            soup.select_one('.rich_media_content') or
            soup.select_one('#js_article') or
            soup.select_one('.article_content')
        )

        if content_elem:
            # 清理脚本、样式、二维码等无关元素
            for elem in content_elem(['script', 'style', 'iframe', 'video']):
                elem.decompose()

            # 移除微信特定的提示元素
            for elem in content_elem.find_all(class_=re.compile(r'qr_code|weapp|rich_media_tool')):
                elem.decompose()

            # 获取所有段落
            paragraphs = []
            for p in content_elem.find_all(['p', 'section']):
                text = p.get_text(strip=True)
                if text and len(text) > 1:  # 过滤空行和单字符
                    paragraphs.append(text)

            # 如果段落太少，尝试直接获取所有文本
            if len(paragraphs) < 5:
                text = content_elem.get_text(separator='\n', strip=True)
                lines = [line.strip() for line in text.split('\n') if line.strip() and len(line.strip()) > 1]
                return '\n\n'.join(lines)

            return '\n\n'.join(paragraphs)

        # 如果都失败了，尝试提取body
        body = soup.find('body')
        if body:
            return body.get_text(separator='\n', strip=True)

        return "无法提取正文内容"

    def extract_to_markdown(self, url: str, output_dir: Optional[Path] = None) -> Optional[Path]:
        """
        提取文章并保存为 Markdown 文件

        Args:
            url: 微信公众号文章链接
            output_dir: 输出目录，默认为当前目录

        Returns:
            保存的文件路径，失败返回None
        """
        article = self.extract_article(url)
        if not article:
            return None

        if output_dir is None:
            output_dir = Path.cwd()
        else:
            output_dir = Path(output_dir)
            output_dir.mkdir(parents=True, exist_ok=True)

        # 生成安全的文件名
        title = article['title']
        safe_title = re.sub(r'[<>:"/\\|?*]', '_', title)[:100]
        filename = f"{safe_title}.md"
        filepath = output_dir / filename

        # 生成 Markdown 内容
        md_content = f"""# {article['title']}

**公众号**: {article['account']}
**作者**: {article['author']}
**发布时间**: {article['publish_time']}
**原文链接**: {article['url']}

---

## 正文

{article['content']}

---

*提取时间: {self._get_current_time()}*
"""

        filepath.write_text(md_content, encoding='utf-8')
        print(f"[OK] 文章已保存: {filepath}")
        return filepath

    def _get_current_time(self) -> str:
        from datetime import datetime
        return datetime.now().strftime('%Y-%m-%d %H:%M:%S')


def main():
    """命令行入口"""
    if len(sys.argv) < 2:
        print("用法: python wechat_extractor.py <文章URL> [输出目录]")
        print("示例: python wechat_extractor.py https://mp.weixin.qq.com/s/xxx ./output")
        sys.exit(1)

    url = sys.argv[1]
    output_dir = Path(sys.argv[2]) if len(sys.argv) > 2 else None

    extractor = WeChatArticleExtractor()
    result = extractor.extract_to_markdown(url, output_dir)

    if result:
        print(f"\n[OK] 提取完成: {result}")
        sys.exit(0)
    else:
        print(f"\n[ERROR] 提取失败")
        sys.exit(1)


if __name__ == '__main__':
    main()
