#!/usr/bin/env python
# -*- coding: utf-8 -*-
"""
生成Excel/CSV格式的汇总表
"""
import json
import csv
from pathlib import Path

def generate_csv(analyzed_articles, output_path):
    """生成CSV汇总表"""
    fieldnames = [
        '序号',
        '标题',
        '来源文件夹',
        '等级',
        '关联企业',
        '涉及省市',
        '文章类别',
        '链接1',
        '链接2',
        '内容摘要'
    ]

    with open(output_path, 'w', encoding='utf-8-sig', newline='') as f:
        writer = csv.DictWriter(f, fieldnames=fieldnames)
        writer.writeheader()

        for idx, article in enumerate(analyzed_articles, 1):
            writer.writerow({
                '序号': idx,
                '标题': article['title'],
                '来源文件夹': article['folder'],
                '等级': article['level'],
                '关联企业': '; '.join(article['state_owned_companies']) if article['state_owned_companies'] else '',
                '涉及省市': '; '.join(article['provinces']),
                '文章类别': '; '.join(article['categories']),
                '链接1': article['urls'][0] if len(article['urls']) > 0 else '',
                '链接2': article['urls'][1] if len(article['urls']) > 1 else '',
                '内容摘要': article['summary'][:200] if article['summary'] else ''
            })

def generate_multi_sheet_csv(analyzed_articles, output_dir):
    """生成多个维度的CSV文件"""

    # 1. 按国央企分类
    by_state_owned = {}
    for article in analyzed_articles:
        if article['state_owned_companies']:
            for company in article['state_owned_companies']:
                if company not in by_state_owned:
                    by_state_owned[company] = []
                by_state_owned[company].append(article)
        else:
            if '其他' not in by_state_owned:
                by_state_owned['其他'] = []
            by_state_owned['其他'].append(article)

    with open(f"{output_dir}/按国央企分类.csv", 'w', encoding='utf-8-sig', newline='') as f:
        writer = csv.writer(f)
        writer.writerow(['企业名称', '文章数', '文章标题', '涉及省市', '文章类别', '链接'])
        for company in sorted(by_state_owned.keys()):
            articles = by_state_owned[company]
            for article in articles:
                writer.writerow([
                    company,
                    len(articles),
                    article['title'],
                    '; '.join(article['provinces']),
                    '; '.join(article['categories']),
                    article['urls'][0] if article['urls'] else ''
                ])

    # 2. 按省市分类
    by_province = {}
    for article in analyzed_articles:
        for province in article['provinces']:
            if province not in by_province:
                by_province[province] = []
            by_province[province].append(article)

    with open(f"{output_dir}/按省市分类.csv", 'w', encoding='utf-8-sig', newline='') as f:
        writer = csv.writer(f)
        writer.writerow(['省市', '文章数', '文章标题', '关联企业', '文章类别', '链接'])
        for province in sorted(by_province.keys()):
            articles = by_province[province]
            for article in articles:
                writer.writerow([
                    province,
                    len(articles),
                    article['title'],
                    '; '.join(article['state_owned_companies']) if article['state_owned_companies'] else '',
                    '; '.join(article['categories']),
                    article['urls'][0] if article['urls'] else ''
                ])

    # 3. 按类别分类
    by_category = {}
    for article in analyzed_articles:
        for category in article['categories']:
            if category not in by_category:
                by_category[category] = []
            by_category[category].append(article)

    with open(f"{output_dir}/按类别分类.csv", 'w', encoding='utf-8-sig', newline='') as f:
        writer = csv.writer(f)
        writer.writerow(['类别', '文章数', '文章标题', '关联企业', '涉及省市', '链接'])
        for category in sorted(by_category.keys()):
            articles = by_category[category]
            for article in articles:
                writer.writerow([
                    category,
                    len(articles),
                    article['title'],
                    '; '.join(article['state_owned_companies']) if article['state_owned_companies'] else '',
                    '; '.join(article['provinces']),
                    article['urls'][0] if article['urls'] else ''
                ])

def main():
    # 读取分析数据
    input_file = r"D:\1052-OS\wechat_articles_analyzed.json"
    with open(input_file, 'r', encoding='utf-8') as f:
        analyzed_articles = json.load(f)

    print(f"Loaded {len(analyzed_articles)} articles")

    # 创建输出目录
    output_dir = r"D:\1052-OS\wechat_articles_classification\csv"
    import os
    os.makedirs(output_dir, exist_ok=True)

    # 生成总表
    main_csv = f"{output_dir}/文章汇总表.csv"
    generate_csv(analyzed_articles, main_csv)
    print(f"[OK] Main CSV: {main_csv}")

    # 生成分表
    print("\nGenerating dimension-specific CSV files...")
    generate_multi_sheet_csv(analyzed_articles, output_dir)

    # 列出生成的文件
    print(f"\nGenerated files in {output_dir}:")
    for file in sorted(os.listdir(output_dir)):
        filepath = os.path.join(output_dir, file)
        size = os.path.getsize(filepath)
        print(f"  - {file} ({size:,} bytes)")

    print(f"\nAll CSV files generated successfully!")

if __name__ == '__main__':
    main()
