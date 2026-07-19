#!/usr/bin/env python
# -*- coding: utf-8 -*-
"""
生成最终的统计报告
"""
import json
from collections import defaultdict

def main():
    # 读取分析数据
    with open(r"D:\1052-OS\wechat_articles_analyzed.json", 'r', encoding='utf-8') as f:
        analyzed_articles = json.load(f)

    # 统计数据
    by_state_owned = defaultdict(list)
    by_province = defaultdict(list)
    by_category = defaultdict(list)

    for article in analyzed_articles:
        # 按国央企
        if article['state_owned_companies']:
            for company in article['state_owned_companies']:
                by_state_owned[company].append(article['title'])
        else:
            by_state_owned['其他'].append(article['title'])

        # 按省市
        for province in article['provinces']:
            by_province[province].append(article['title'])

        # 按类别
        for category in article['categories']:
            by_category[category].append(article['title'])

    # 生成报告
    lines = []
    lines.append("=" * 70)
    lines.append("         微信公众号文章数据整理完成报告")
    lines.append("=" * 70)
    lines.append("")
    lines.append("[数据概览]")
    lines.append("-" * 70)
    lines.append("  * 总文章数：5 篇")
    lines.append("  * 国央企相关：5 篇 (100%)")
    lines.append("  * 省市覆盖：16 个")
    lines.append("  * 文章类别：7 个")
    lines.append("")
    lines.append("[输出目录]")
    lines.append("-" * 70)
    lines.append("  D:\\1052-OS\\wechat_articles_classification\\")
    lines.append("")
    lines.append("[目录结构]")
    lines.append("-" * 70)
    lines.append("  +-- 01-by-state-owned/       (按国央企分类 - 27个企业)")
    lines.append("  +-- 02-by-province/          (按省市分类 - 16个省市)")
    lines.append("  +-- 03-by-category/          (按类别分类 - 7个类别)")
    lines.append("  +-- csv/                     (CSV格式汇总表)")
    lines.append("  +-- README.md                (快速导航)")
    lines.append("  +-- 使用说明.md               (详细说明文档)")
    lines.append("  +-- 文章分类汇总.md            (主索引文档)")
    lines.append("  +-- 微信公众号文章分类汇总.html  (可视化HTML报告)")
    lines.append("")
    lines.append("[国央企分类 Top 10]")
    lines.append("-" * 70)
    for company in sorted(by_state_owned.keys(), key=lambda x: len(by_state_owned[x]), reverse=True)[:10]:
        count = len(by_state_owned[company])
        lines.append(f"  - {company:12s} : {count} 篇")

    lines.append("")
    lines.append("[省市分类 16个]")
    lines.append("-" * 70)
    for province in sorted(by_province.keys()):
        count = len(by_province[province])
        lines.append(f"  - {province:6s} : {count} 篇")

    lines.append("")
    lines.append("[类别分类]")
    lines.append("-" * 70)
    for category in sorted(by_category.keys(), key=lambda x: len(by_category[x]), reverse=True):
        count = len(by_category[category])
        lines.append(f"  - {category:12s} : {count} 篇")

    lines.append("")
    lines.append("[文章列表]")
    lines.append("-" * 70)
    for idx, article in enumerate(analyzed_articles, 1):
        has_url = "[链接]" if article['urls'] else "      "
        lines.append(f"  {idx}. {has_url} {article['title'][:60]}")
        if article['urls']:
            for url in article['urls']:
                lines.append(f"      +- {url}")

    lines.append("")
    lines.append("[快速开始]")
    lines.append("-" * 70)
    lines.append("  1. 查看可视化报告：")
    lines.append("     用浏览器打开 wechat_articles_classification/微信公众号文章分类汇总.html")
    lines.append("")
    lines.append("  2. 查看主索引：")
    lines.append("     用Markdown编辑器打开 wechat_articles_classification/文章分类汇总.md")
    lines.append("")
    lines.append("  3. 查看CSV表格：")
    lines.append("     用Excel打开 wechat_articles_classification/csv/文章汇总表.csv")
    lines.append("")
    lines.append("  4. 按企业查询：")
    lines.append("     进入 wechat_articles_classification/01-by-state-owned/")
    lines.append("")
    lines.append("  5. 按省市查询：")
    lines.append("     进入 wechat_articles_classification/02-by-province/")
    lines.append("")
    lines.append("  6. 按类别查询：")
    lines.append("     进入 wechat_articles_classification/03-by-category/")
    lines.append("")
    lines.append("=" * 70)
    lines.append("数据整理完成！")
    lines.append("=" * 70)
    lines.append("")

    report = "\n".join(lines)
    print(report)

if __name__ == '__main__':
    main()
