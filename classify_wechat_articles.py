#!/usr/bin/env python
# -*- coding: utf-8 -*-
"""
分析微信公众号文章，按国央企、省市、类别分类
"""
import json
import os
import re
from pathlib import Path

# 国央企关键词
STATE_OWNED_KEYWORDS = [
    '中建', '中铁', '中交', '中冶', '中国建筑', '中国铁建', '中国交建', '中国中铁',
    '中国电建', '中国能建', '中国核建', '中国化学', '中国中冶',
    '央企', '国企', '国有', '国家队',
    '中建三局', '中建五局', '中建八局', '中建国际',
    '中铁二院', '中铁五局',
    '中国铁建', '中国建筑国际', '中国能建', '中国电建',
    '安徽交控', '浙江交投', '深智城', '低碳城',
    '广联达', '品茗', '天正', '清华', '同济', '哈工大', '东南大学', '天津大学',
    '卡耐基梅隆', 'CMU', '清华大学', '同济大学'
]

# 省市关键词
PROVINCE_KEYWORDS = {
    '北京': ['北京', '京', '清华', '北航', '北理工'],
    '上海': ['上海', '沪'],
    '广东': ['广东', '粤', '广州', '深圳', '深智城', '龙华', '宝安', '南山'],
    '浙江': ['浙江', '浙', '杭州', '宁波', '浙江交投'],
    '江苏': ['江苏', '苏', '南京', '苏州', '无锡', '常州'],
    '四川': ['四川', '川', '蜀', '成都', '中铁二院'],
    '湖北': ['湖北', '鄂', '武汉', '黄石', '宜昌'],
    '山东': ['山东', '鲁', '济南', '青岛', '烟台'],
    '福建': ['福建', '闽', '厦门', '福州'],
    '安徽': ['安徽', '皖', '合肥', '芜湖', '安徽交控'],
    '湖南': ['湖南', '湘', '长沙'],
    '河南': ['河南', '豫', '郑州'],
    '河北': ['河北', '冀', '石家庄'],
    '陕西': ['陕西', '陕', '西安', '咸阳'],
    '重庆': ['重庆', '渝'],
    '天津': ['天津', '津'],
    '香港': ['香港', '港', '中建国际'],
    '澳门': ['澳门', '澳'],
    '台湾': ['台湾', '台', '台北', '高雄'],
    '山西': ['山西', '晋', '太原'],
    '辽宁': ['辽宁', '辽', '沈阳', '大连'],
    '吉林': ['吉林', '吉', '长春'],
    '黑龙江': ['黑龙江', '黑', '哈尔滨'],
    '江西': ['江西', '赣', '南昌'],
    '广西': ['广西', '桂', '南宁'],
    '云南': ['云南', '滇', '昆明'],
    '贵州': ['贵州', '黔', '贵阳'],
    '海南': ['海南', '琼', '海口'],
    '甘肃': ['甘肃', '甘', '兰州'],
    '青海': ['青海', '青', '西宁'],
    '内蒙古': ['内蒙古', '蒙', '呼和浩特'],
    '新疆': ['新疆', '新', '乌鲁木齐'],
    '西藏': ['西藏', '藏', '拉萨'],
    '宁夏': ['宁夏', '宁', '银川']
}

# 类别关键词
CATEGORY_KEYWORDS = {
    'AI大赛': ['大赛', '竞赛', '比赛', '创新大赛', 'AI创新', '智能体创新'],
    'AI模型': ['大模型', 'AI模型', '语言模型', 'Qwen', 'Claude', 'ChatGPT', 'Codex', 'DeepSeek'],
    'CAD/BIM': ['CAD', 'BIM', 'Revit', 'AutoCAD', 'SketchUp', '天正', '参数化', '出图'],
    '智能建造': ['智能建造', '智慧工地', '数字孪生', '数字化工地'],
    'AI审图': ['审图', 'AI审图', '图纸审查', 'BIM审查'],
    'AI应用案例': ['应用案例', '应用场景', '特训营', '实践'],
    '行业报告': ['报告', '研报', '白皮书', '统计', '分析报告'],
    '招聘信息': ['招聘', '岗位', '求职', '人才'],
    '政策法规': ['政策', '法规', '通知', '工作方案', '住建局', '专项行动'],
    '学术研究': ['论文', '研究', '大学', '高校', '学', '博士', '硕士'],
    '企业动态': ['企业', '公司', '集团', '发布会', '启动', '成立'],
    '技术工具': ['工具', '平台', '软件', 'Skills', '开源'],
    '培训教育': ['培训', '课程', '讲座', '直播', '学习'],
    '论文下载': ['论文下载', '下载', '原文下载'],
    '合作交流': ['合作', '交流', '研讨', '调研', '会议', '论坛']
}

def classify_state_owned(content, title):
    """判断是否为国央企相关"""
    text = content + title
    matched = []
    for keyword in STATE_OWNED_KEYWORDS:
        if keyword in text:
            matched.append(keyword)
    return matched if matched else None

def classify_province(content, title):
    """判断涉及的省市"""
    text = content + title
    matched_provinces = []

    # 首先检查是否明确提到地点
    for province, keywords in PROVINCE_KEYWORDS.items():
        for keyword in keywords:
            if keyword in text:
                if province not in matched_provinces:
                    matched_provinces.append(province)
                break

    return matched_provinces if matched_provinces else ['全国']

def classify_category(content, title):
    """判断文章类别"""
    text = content + title
    matched_categories = []

    for category, keywords in CATEGORY_KEYWORDS.items():
        score = 0
        for keyword in keywords:
            if keyword in text:
                score += 1
        if score > 0:
            matched_categories.append((category, score))

    # 按得分排序
    matched_categories.sort(key=lambda x: x[1], reverse=True)

    if matched_categories:
        return [cat for cat, score in matched_categories[:3]]  # 返回前3个类别
    return ['其他']

def extract_urls(content):
    """提取所有URL"""
    url_pattern = r'https?://[^\s<>"\)]+'
    urls = re.findall(url_pattern, content)
    # 清理URL末尾的标点
    cleaned_urls = []
    for url in urls:
        url = url.rstrip('.,;:!?)]}')
        if url not in cleaned_urls:
            cleaned_urls.append(url)
    return cleaned_urls

def analyze_article(article):
    """分析单篇文章"""
    content = article.get('full_content', '')
    title = article.get('title', '')
    filename = article.get('filename', '')

    # 提取URL
    urls = extract_urls(content)

    # 分类
    state_owned = classify_state_owned(content, title)
    provinces = classify_province(content, title)
    categories = classify_category(content, title)

    # 判断等级
    level = '普通'
    if state_owned:
        level = '国央企'

    # 主要内容摘要（前200字）
    summary = content[:200].strip() if content else ''

    return {
        'filename': filename,
        'title': title,
        'folder': article.get('folder', ''),
        'level': level,
        'state_owned_companies': state_owned if state_owned else [],
        'provinces': provinces,
        'categories': categories,
        'urls': urls,
        'summary': summary
    }

def generate_html_report(analyzed_articles, output_path):
    """生成HTML分类报告"""
    html = """<!DOCTYPE html>
<html lang="zh-CN">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <title>微信公众号文章分类汇总</title>
    <style>
        * {
            margin: 0;
            padding: 0;
            box-sizing: border-box;
        }
        body {
            font-family: "Microsoft YaHei", Arial, sans-serif;
            line-height: 1.6;
            padding: 20px;
            background: #f5f5f5;
        }
        .container {
            max-width: 1400px;
            margin: 0 auto;
            background: white;
            padding: 30px;
            border-radius: 8px;
            box-shadow: 0 2px 10px rgba(0,0,0,0.1);
        }
        h1 {
            color: #333;
            margin-bottom: 10px;
            border-bottom: 3px solid #1890ff;
            padding-bottom: 10px;
        }
        .stats {
            background: #f0f5ff;
            padding: 15px;
            border-radius: 5px;
            margin-bottom: 20px;
            border-left: 4px solid #1890ff;
        }
        .category-section {
            margin-bottom: 30px;
        }
        .category-title {
            background: #1890ff;
            color: white;
            padding: 10px 15px;
            border-radius: 5px 5px 0 0;
            font-size: 1.2em;
            font-weight: bold;
        }
        .article-list {
            border: 1px solid #e8e8e8;
            border-top: none;
            border-radius: 0 0 5px 5px;
        }
        .article-item {
            padding: 15px;
            border-bottom: 1px solid #e8e8e8;
            transition: background 0.2s;
        }
        .article-item:last-child {
            border-bottom: none;
        }
        .article-item:hover {
            background: #fafafa;
        }
        .article-title {
            font-size: 1.1em;
            font-weight: bold;
            color: #262626;
            margin-bottom: 8px;
        }
        .article-meta {
            font-size: 0.9em;
            color: #8c8c8c;
            margin-bottom: 5px;
        }
        .article-tags {
            margin: 8px 0;
        }
        .tag {
            display: inline-block;
            padding: 3px 10px;
            margin: 2px;
            border-radius: 3px;
            font-size: 0.85em;
        }
        .tag-level {
            background: #ffec3d;
            color: #d48806;
        }
        .tag-company {
            background: #95de64;
            color: #389e0d;
        }
        .tag-province {
            background: #69b1ff;
            color: #096dd9;
        }
        .tag-category {
            background: #ffa940;
            color: #d46b08;
        }
        .article-urls {
            margin-top: 8px;
        }
        .url-link {
            display: inline-block;
            color: #1890ff;
            text-decoration: none;
            margin-right: 10px;
            font-size: 0.9em;
        }
        .url-link:hover {
            text-decoration: underline;
        }
        .url-link::before {
            content: "🔗 ";
        }
        .article-summary {
            font-size: 0.9em;
            color: #595959;
            margin-top: 8px;
            line-height: 1.5;
        }
        .no-url {
            color: #bfbfbf;
            font-style: italic;
            font-size: 0.9em;
        }
        .toc {
            background: #fafafa;
            padding: 15px;
            border-radius: 5px;
            margin-bottom: 20px;
        }
        .toc h3 {
            margin-bottom: 10px;
            color: #262626;
        }
        .toc ul {
            list-style: none;
        }
        .toc li {
            padding: 5px 0;
        }
        .toc a {
            color: #1890ff;
            text-decoration: none;
        }
        .toc a:hover {
            text-decoration: underline;
        }
        @media (max-width: 768px) {
            .container {
                padding: 15px;
            }
        }
    </style>
</head>
<body>
    <div class="container">
        <h1>📚 微信公众号文章分类汇总</h1>
        <div class="stats">
            <strong>统计：</strong> 共 {total} 篇文章 |
            <span class="tag tag-level">国央企 {state_owned_count}</span> |
            <span class="tag tag-province">涉及 {province_count} 个省市</span>
        </div>

        <div class="toc">
            <h3>📑 目录</h3>
            <ul>
"""

    # 按类别分组
    by_category = {}
    for article in analyzed_articles:
        for cat in article['categories']:
            if cat not in by_category:
                by_category[cat] = []
            by_category[cat].append(article)

    # 添加目录
    for category in sorted(by_category.keys()):
        count = len(by_category[category])
        html += f'                <li><a href="#cat-{re.sub(r"[^a-zA-Z0-9一-龥]", "", category)}">{category} ({count}篇)</a></li>\n'

    html += """            </ul>
        </div>
"""

    # 按类别展示
    for category in sorted(by_category.keys()):
        articles = by_category[category]
        cat_id = re.sub(r'[^a-zA-Z0-9一-龥]', '', category)

        html += f"""
        <div class="category-section" id="cat-{cat_id}">
            <div class="category-title">{category} ({len(articles)}篇)</div>
            <div class="article-list">
"""

        for article in articles:
            # 标题
            html += f"""
                <div class="article-item">
                    <div class="article-title">{article['title']}</div>
                    <div class="article-meta">
                        来源: {article['folder']} |
                        等级: <span class="tag tag-level">{article['level']}</span>
                    </div>
                    <div class="article-tags">
"""

            # 国央企标签
            if article['state_owned_companies']:
                for company in article['state_owned_companies'][:5]:  # 最多显示5个
                    html += f'                        <span class="tag tag-company">{company}</span>\n'

            # 省市标签
            for province in article['provinces'][:3]:  # 最多显示3个
                html += f'                        <span class="tag tag-province">{province}</span>\n'

            # 类别标签
            for cat in article['categories']:
                html += f'                        <span class="tag tag-category">{cat}</span>\n'

            html += """                    </div>
"""

            # 网址链接
            if article['urls']:
                html += '                    <div class="article-urls">\n'
                for url in article['urls'][:3]:  # 最多显示3个链接
                    html += f'                        <a href="{url}" target="_blank" class="url-link">{url}</a>\n'
                html += '                    </div>\n'
            else:
                html += '                    <div class="article-urls"><span class="no-url">暂无链接</span></div>\n'

            # 摘要
            if article['summary']:
                html += f'                    <div class="article-summary">{article["summary"]}...</div>\n'

            html += """                </div>
"""

        html += """            </div>
        </div>
"""

    html += """
    </div>
</body>
</html>
"""

    with open(output_path, 'w', encoding='utf-8') as f:
        f.write(html)

def main():
    # 读取数据
    input_path = r"D:\1052-OS\wechat_articles_data.json"
    with open(input_path, 'r', encoding='utf-8') as f:
        articles = json.load(f)

    print(f"Loaded {len(articles)} articles")

    # 分析每篇文章
    analyzed = []
    for article in articles:
        result = analyze_article(article)
        analyzed.append(result)
        print(f"[OK] {article['title'][:50]}... => Level:{result['level']}, Provinces:{result['provinces']}, Categories:{result['categories']}")

    # 保存分析结果
    output_json = r"D:\1052-OS\wechat_articles_analyzed.json"
    with open(output_json, 'w', encoding='utf-8') as f:
        json.dump(analyzed, f, ensure_ascii=False, indent=2)

    # 生成HTML报告
    output_html = r"D:\1052-OS\微信公众号文章分类汇总.html"
    generate_html_report(analyzed, output_html)

    print(f"\n[OK] JSON data saved: {output_json}")
    print(f"[OK] HTML report generated: {output_html}")

    # 统计信息
    state_owned_count = sum(1 for a in analyzed if a['level'] == '国央企')
    all_provinces = set()
    for a in analyzed:
        all_provinces.update(a['provinces'])

    print(f"\n=== Statistics ===")
    print(f"Total articles: {len(analyzed)}")
    print(f"State-owned related: {state_owned_count}")
    print(f"Involved provinces: {len(all_provinces)}")
    print(f"  {', '.join(sorted(all_provinces))}")

    # Statistics by category
    by_category = {}
    for a in analyzed:
        for cat in a['categories']:
            by_category[cat] = by_category.get(cat, 0) + 1

    print(f"\nBy category:")
    for cat, count in sorted(by_category.items(), key=lambda x: x[1], reverse=True):
        print(f"  {cat}: {count}")

    # Articles with URLs
    with_url = sum(1 for a in analyzed if a['urls'])
    print(f"\nArticles with URLs: {with_url}")

if __name__ == '__main__':
    main()
