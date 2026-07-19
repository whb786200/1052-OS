#!/usr/bin/env python
# -*- coding: utf-8 -*-
"""
生成分类文件夹结构和Markdown索引文档
"""
import json
import os
from pathlib import Path
from collections import defaultdict

def generate_markdown_index(analyzed_articles, output_dir):
    """生成Markdown索引文档"""

    # 1. 按国央企分类
    by_state_owned = defaultdict(list)
    # 2. 按省市分类
    by_province = defaultdict(list)
    # 3. 按类别分类
    by_category = defaultdict(list)

    for article in analyzed_articles:
        # 按国央企
        if article['state_owned_companies']:
            for company in article['state_owned_companies']:
                by_state_owned[company].append(article)
        else:
            by_state_owned['其他'].append(article)

        # 按省市
        for province in article['provinces']:
            by_province[province].append(article)

        # 按类别
        for category in article['categories']:
            by_category[category].append(article)

    # ========== 生成主索引 ==========
    md = """# 📚 微信公众号文章分类汇总

> 共 {} 篇文章 | 来源：土木工程Ai 公众号
> 生成时间：2026-07-08

---

## 📊 数据概览

| 维度 | 数量 | 说明 |
|------|------|------|
| **总文章数** | {} | 全部文档 |
| **国央企相关** | {} | 涉及央企国企的文章 |
| **省市覆盖** | {} | 涉及{}个省市自治区 |
| **文章类别** | {} | 共{}个不同类别 |

---

## 🔗 快速导航

### 按国央企分类
""".format(
        len(analyzed_articles),
        len(analyzed_articles),
        sum(1 for a in analyzed_articles if a['level'] == '国央企'),
        len(by_province),
        len(by_province),
        len(by_category),
        len(by_category)
    )

    # 按国央企分类列表
    for company in sorted(by_state_owned.keys()):
        articles = by_state_owned[company]
        if len(articles) > 0:
            md += f"- **{company}** ({len(articles)}篇)\n"

    md += "\n### 按省市分类\n\n"
    for province in sorted(by_province.keys()):
        articles = by_province[province]
        if len(articles) > 0:
            md += f"- **{province}** ({len(articles)}篇)\n"

    md += "\n### 按类别分类\n\n"
    for category in sorted(by_category.keys()):
        articles = by_category[category]
        if len(articles) > 0:
            md += f"- **{category}** ({len(articles)}篇)\n"

    # ========== 详细列表 ==========
    md += "\n\n---\n\n## 📄 文章详情\n\n"

    for idx, article in enumerate(analyzed_articles, 1):
        md += f"### {idx}. {article['title']}\n\n"

        # 基本信息
        md += f"**来源：** {article['folder']}\n\n"
        md += f"**等级：** {article['level']}\n\n"

        if article['state_owned_companies']:
            md += f"**关联企业：** {', '.join(article['state_owned_companies'])}\n\n"

        md += f"**涉及省市：** {', '.join(article['provinces'])}\n\n"
        md += f"**文章类别：** {', '.join(article['categories'])}\n\n"

        # 链接
        if article['urls']:
            md += "**相关链接：**\n\n"
            for url in article['urls']:
                md += f"- [{url}]({url})\n"
            md += "\n"
        else:
            md += "**相关链接：** 暂无\n\n"

        # 摘要
        if article['summary']:
            md += f"**内容摘要：**\n\n{article['summary']}...\n\n"

        md += "---\n\n"

    # 保存主索引
    output_file = os.path.join(output_dir, "文章分类汇总.md")
    with open(output_file, 'w', encoding='utf-8') as f:
        f.write(md)

    return {
        'by_state_owned': dict(by_state_owned),
        'by_province': dict(by_province),
        'by_category': dict(by_category)
    }

def generate_category_markdown(category_name, articles, output_dir):
    """生成单个类别的Markdown文档"""
    md = f"""# {category_name}

> 共 {len(articles)} 篇文章

---

"""

    for idx, article in enumerate(articles, 1):
        md += f"## {idx}. {article['title']}\n\n"
        md += f"**来源：** {article['folder']}\n\n"
        md += f"**等级：** {article['level']}\n\n"

        if article['state_owned_companies']:
            md += f"**关联企业：** {', '.join(article['state_owned_companies'])}\n\n"

        md += f"**涉及省市：** {', '.join(article['provinces'])}\n\n"

        # 链接
        if article['urls']:
            md += "**相关链接：**\n\n"
            for url in article['urls']:
                md += f"- [{url}]({url})\n"
            md += "\n"
        else:
            md += "**相关链接：** 暂无\n\n"

        md += "---\n\n"

    # 保存文件
    filename = f"{category_name}.md"
    # 替换文件名中的特殊字符
    filename = filename.replace('/', '_').replace('\\', '_').replace(':', '_')
    filepath = os.path.join(output_dir, filename)
    with open(filepath, 'w', encoding='utf-8') as f:
        f.write(md)

def generate_state_owned_markdown(company_name, articles, output_dir):
    """生成单个国央企的Markdown文档"""
    md = f"""# {company_name}

> 共 {len(articles)} 篇文章

---

"""

    for idx, article in enumerate(articles, 1):
        md += f"## {idx}. {article['title']}\n\n"
        md += f"**来源：** {article['folder']}\n\n"

        md += f"**涉及省市：** {', '.join(article['provinces'])}\n\n"
        md += f"**文章类别：** {', '.join(article['categories'])}\n\n"

        # 链接
        if article['urls']:
            md += "**相关链接：**\n\n"
            for url in article['urls']:
                md += f"- [{url}]({url})\n"
            md += "\n"
        else:
            md += "**相关链接：** 暂无\n\n"

        md += "---\n\n"

    # 保存文件
    filename = f"{company_name}.md"
    # 替换文件名中的特殊字符
    filename = filename.replace('/', '_').replace('\\', '_').replace(':', '_')
    filepath = os.path.join(output_dir, filename)
    with open(filepath, 'w', encoding='utf-8') as f:
        f.write(md)

def generate_province_markdown(province_name, articles, output_dir):
    """生成单个省市的Markdown文档"""
    md = f"""# {province_name}

> 共 {len(articles)} 篇文章

---

"""

    for idx, article in enumerate(articles, 1):
        md += f"## {idx}. {article['title']}\n\n"
        md += f"**来源：** {article['folder']}\n\n"
        md += f"**等级：** {article['level']}\n\n"

        if article['state_owned_companies']:
            md += f"**关联企业：** {', '.join(article['state_owned_companies'])}\n\n"

        md += f"**文章类别：** {', '.join(article['categories'])}\n\n"

        # 链接
        if article['urls']:
            md += "**相关链接：**\n\n"
            for url in article['urls']:
                md += f"- [{url}]({url})\n"
            md += "\n"
        else:
            md += "**相关链接：** 暂无\n\n"

        md += "---\n\n"

    # 保存文件
    filename = f"{province_name}.md"
    # 替换文件名中的特殊字符
    filename = filename.replace('/', '_').replace('\\', '_').replace(':', '_')
    filepath = os.path.join(output_dir, filename)
    with open(filepath, 'w', encoding='utf-8') as f:
        f.write(md)

def main():
    # 读取分析数据
    input_file = r"D:\1052-OS\wechat_articles_analyzed.json"
    with open(input_file, 'r', encoding='utf-8') as f:
        analyzed_articles = json.load(f)

    print(f"Loaded {len(analyzed_articles)} analyzed articles")

    # 创建输出目录
    output_base_dir = r"D:\1052-OS\wechat_articles_classification"
    os.makedirs(output_base_dir, exist_ok=True)

    # 创建子目录
    state_owned_dir = os.path.join(output_base_dir, "01-by-state-owned")
    province_dir = os.path.join(output_base_dir, "02-by-province")
    category_dir = os.path.join(output_base_dir, "03-by-category")

    os.makedirs(state_owned_dir, exist_ok=True)
    os.makedirs(province_dir, exist_ok=True)
    os.makedirs(category_dir, exist_ok=True)

    # 生成分类数据
    by_state_owned = defaultdict(list)
    by_province = defaultdict(list)
    by_category = defaultdict(list)

    for article in analyzed_articles:
        if article['state_owned_companies']:
            for company in article['state_owned_companies']:
                by_state_owned[company].append(article)
        else:
            by_state_owned['其他'].append(article)

        for province in article['provinces']:
            by_province[province].append(article)

        for category in article['categories']:
            by_category[category].append(article)

    # 生成主索引
    print("\nGenerating main index...")
    stats = generate_markdown_index(analyzed_articles, output_base_dir)
    print(f"[OK] Main index: {os.path.join(output_base_dir, '文章分类汇总.md')}")

    # 生成国央企分类文档
    print("\nGenerating state-owned company documents...")
    for company in sorted(stats['by_state_owned'].keys()):
        articles = stats['by_state_owned'][company]
        if len(articles) > 0:
            generate_state_owned_markdown(company, articles, state_owned_dir)
            print(f"  - {company}: {len(articles)} articles")

    # 生成省市分类文档
    print("\nGenerating province documents...")
    for province in sorted(stats['by_province'].keys()):
        articles = stats['by_province'][province]
        if len(articles) > 0:
            generate_province_markdown(province, articles, province_dir)
            print(f"  - {province}: {len(articles)} articles")

    # 生成类别分类文档
    print("\nGenerating category documents...")
    for category in sorted(stats['by_category'].keys()):
        articles = stats['by_category'][category]
        if len(articles) > 0:
            generate_category_markdown(category, articles, category_dir)
            print(f"  - {category}: {len(articles)} articles")

    # 生成README
    print("\nGenerating README...")
    readme = f"""# WeChat Articles Classification

> Total {len(analyzed_articles)} articles
> Generated: 2026-07-08

## Directory Structure

```
wechat_articles_classification/
├── wechat_articles_classification.html  (Visual HTML Report)
├── 文章分类汇总.md                          (Main Index in Chinese)
├── 01-by-state-owned/                   ({len(stats['by_state_owned'])} Companies)
├── 02-by-province/                      ({len(stats['by_province'])} Provinces)
├── 03-by-category/                      ({len(stats['by_category'])} Categories)
└── README.md                            (This file)
```

## Statistics

- **State-owned related**: {sum(1 for a in analyzed_articles if a['level'] == '国央企')}
- **Provinces covered**: {len(stats['by_province'])}
- **Categories**: {len(stats['by_category'])}

## Quick Navigation

### State-Owned Companies ({len(stats['by_state_owned'])})

{chr(10).join(f"- [{c}](01-by-state-owned/{c}.md) ({len(stats['by_state_owned'][c])})" for c in sorted(stats['by_state_owned'].keys()) if stats['by_state_owned'][c])}

### Provinces ({len(stats['by_province'])})

{chr(10).join(f"- [{p}](02-by-province/{p}.md) ({len(stats['by_province'][p])})" for p in sorted(stats['by_province'].keys()) if stats['by_province'][p])}

### Categories ({len(stats['by_category'])})

{chr(10).join(f"- [{c}](03-by-category/{c}.md) ({len(stats['by_category'][c])})" for c in sorted(stats['by_category'].keys()) if stats['by_category'][c])}

---

## Notes

1. Main index: `文章分类汇总.md` contains detailed information for all articles
2. HTML visual report: `微信公众号文章汇总.html` can be opened in browser
3. Subdirectories contain detailed lists by state-owned company/province/category
4. All links are clickable
"""

    readme_path = os.path.join(output_base_dir, "README.md")
    with open(readme_path, 'w', encoding='utf-8') as f:
        f.write(readme)

    print(f"[OK] README: {readme_path}")

    print(f"\n{'='*60}")
    print(f"All documents generated successfully!")
    print(f"Output directory: {output_base_dir}")
    print(f"{'='*60}")

if __name__ == '__main__':
    main()
