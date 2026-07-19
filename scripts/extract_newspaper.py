#!/usr/bin/env python3
"""
使用newspaper3k提取微信文章
"""

import sys
from pathlib import Path
from datetime import datetime

try:
    from newspaper import Article
except ImportError:
    print("正在安装 newspaper3k...")
    import subprocess
    subprocess.check_call([sys.executable, "-m", "pip", "install", "newspaper3k", "-q"])
    from newspaper import Article


def extract_with_newspaper(url: str, output_dir: str = None) -> str:
    """使用newspaper3k提取文章"""

    print(f"[INFO] 提取: {url}")

    article = Article(url)
    article.download()
    article.parse()

    print(f"[OK] 标题: {article.title}")
    print(f"[OK] 作者: {article.authors}")
    print(f"[OK] 发布日期: {article.publish_date}")

    # 生成Markdown
    md = f"""# {article.title}

**作者**: {', '.join(article.authors) if article.authors else '未知'}
**发布时间**: {article.publish_date.strftime('%Y-%m-%d') if article.publish_date else '未知'}
**原文链接**: {url}
**来源**: {article.source_url or ''}

---

"""

    # 正文
    md += "## 正文\n\n"
    md += article.text

    md += f"\n\n---\n\n*提取时间: {datetime.now().strftime('%Y-%m-%d %H:%M:%S')}*\n"
    md += "*提取工具: Newspaper3k*\n"

    # 保存
    if output_dir is None:
        output_dir = str(Path.home() / "Desktop")

    safe_title = article.title[:50] if article.title else "未命名"
    safe_title = ''.join(c if c not in '<>:"/\\|?*' else '_' for c in safe_title)

    output_path = Path(output_dir) / f"{safe_title}.md"
    output_path.write_text(md, encoding='utf-8')

    print(f"[OK] 保存: {output_path} ({len(md)} bytes)")
    return str(output_path)


def main():
    if len(sys.argv) < 2:
        print("用法: python extract_newspaper.py <URL> [输出目录]")
        sys.exit(1)

    url = sys.argv[1]
    output_dir = sys.argv[2] if len(sys.argv) > 2 else str(Path.home() / "Desktop")

    try:
        result = extract_with_newspaper(url, output_dir)
        print(f"\n[SUCCESS] {result}")
        sys.exit(0)
    except Exception as e:
        print(f"\n[ERROR] {e}")
        import traceback
        traceback.print_exc()
        sys.exit(1)


if __name__ == '__main__':
    main()
