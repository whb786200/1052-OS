#!/usr/bin/env python
# -*- coding: utf-8 -*-
"""
提取微信公众号文章Word文档内容
"""
import os
import sys
from pathlib import Path
from docx import Document
import json
import re

def extract_docx_content(docx_path):
    """提取docx文件的文本内容"""
    try:
        doc = Document(docx_path)
        full_text = []

        # 提取段落文本
        for para in doc.paragraphs:
            if para.text.strip():
                full_text.append(para.text)

        # 提取表格内容
        for table in doc.tables:
            for row in table.rows:
                row_text = []
                for cell in row.cells:
                    if cell.text.strip():
                        row_text.append(cell.text.strip())
                if row_text:
                    full_text.append(' | '.join(row_text))

        return '\n'.join(full_text)
    except Exception as e:
        return f"Error reading {docx_path}: {str(e)}"

def extract_wechat_info(text, filename):
    """从文本中提取微信公众号相关信息"""
    info = {
        'filename': filename,
        'source': '',
        'title': '',
        'url': '',
        'content_preview': ''
    }

    # 尝试提取来源（通常在开头）
    lines = text.split('\n')
    for i, line in enumerate(lines[:5]):  # 检查前5行
        if '来源' in line or '公众号' in line or '发布' in line:
            info['source'] = line.strip()
            break

    # 第一行通常是标题
    if lines:
        info['title'] = lines[0].strip()

    # 提取URL
    url_pattern = r'https?://[^\s<>"]+|www\.[^\s<>"]+'
    urls = re.findall(url_pattern, text)
    if urls:
        info['url'] = urls[0]  # 取第一个URL

    # 内容预览（前500字）
    info['content_preview'] = text[:500]

    return info

def main():
    base_dir = r"D:\ruanjian\微信公众号文章批量下载工具\微信公众号批量下载工具4.6\下载"

    # 要处理的文件夹
    target_folders = [
        '宁哥哥入库指路',
        '土木工程Ai',
        '一名忙碌的评标人',
        '招投标专家号',
        '专家入库信息皇',
        '专家养成记',
        '工程小猛哥'
    ]

    all_results = []

    for folder in target_folders:
        folder_path = os.path.join(base_dir, folder)
        print(f"\n处理文件夹: {folder}")

        if not os.path.exists(folder_path):
            print(f"  文件夹不存在，跳过")
            continue

        # 查找所有docx文件
        docx_files = []
        for root, dirs, files in os.walk(folder_path):
            for file in files:
                if file.lower().endswith('.docx'):
                    docx_files.append(os.path.join(root, file))

        print(f"  找到 {len(docx_files)} 个docx文件")

        for docx_file in docx_files:
            print(f"  读取: {os.path.basename(docx_file)}")
            content = extract_docx_content(docx_file)
            info = extract_wechat_info(content, os.path.basename(docx_file))
            info['folder'] = folder
            info['full_content'] = content
            all_results.append(info)

    # 保存结果为JSON
    output_path = r"D:\1052-OS\wechat_articles_data.json"
    with open(output_path, 'w', encoding='utf-8') as f:
        json.dump(all_results, f, ensure_ascii=False, indent=2)

    print(f"\n[OK] Data saved to: {output_path}")
    print(f"  Total processed: {len(all_results)} documents")

    # 打印摘要
    print("\n=== 数据摘要 ===")
    for item in all_results:
        print(f"\n文件夹: {item['folder']}")
        print(f"文件名: {item['filename']}")
        print(f"标题: {item['title']}")
        print(f"来源: {item['source']}")
        print(f"URL: {item['url']}")
        print("-" * 80)

if __name__ == '__main__':
    main()
