# -*- coding: utf-8 -*-
"""
百度OCR工具：支持图片识别和PDF识别
用法：
  python baidu_ocr.py image <图片路径> [--output <输出文件>]
  python baidu_ocr.py pdf <PDF路径> [--pages <页码范围>] [--output <输出文件>]
  
页码范围示例：1-3, 5, 7-10（默认全部页码）
"""

import sys
import os
import json
import base64
import requests

# 百度OCR API凭证（优先从环境变量读取，未设置时使用默认值）
API_KEY = os.environ.get('BAIDU_OCR_API_KEY', 'EgrmQaHCpEam3Lr5Eiyezig3')
SECRET_KEY = os.environ.get('BAIDU_OCR_SECRET_KEY', 'mQUCapuKYtknQtYcf9z6O9ZtLF85G2ZM')

TOKEN_URL = 'https://aip.baidubce.com/oauth/2.0/token'
ACCURATE_URL = 'https://aip.baidubce.com/rest/2.0/ocr/v1/accurate_basic'
PDF_URL = 'https://aip.baidubce.com/rest/2.0/ocr/v1/doc_analysis'

# 全局token缓存
_token = None


def get_access_token():
    """获取百度API access_token"""
    global _token
    if _token:
        return _token
    params = {
        'grant_type': 'client_credentials',
        'client_id': API_KEY,
        'client_secret': SECRET_KEY
    }
    resp = requests.get(TOKEN_URL, params=params)
    resp.raise_for_status()
    result = resp.json()
    _token = result['access_token']
    return _token


def ocr_image(image_path):
    """
    高精度图片OCR识别
    返回: list of dict, 每项 {'text': str, 'location': {...}}
    """
    if not os.path.exists(image_path):
        print('[ERROR] file not found: ' + image_path, file=sys.stderr)
        sys.exit(1)

    with open(image_path, 'rb') as f:
        img_base64 = base64.b64encode(f.read()).decode('utf-8')

    token = get_access_token()
    url = ACCURATE_URL + '?access_token=' + token

    headers = {'Content-Type': 'application/x-www-form-urlencoded'}
    data = {
        'image': img_base64,
        'detect_direction': 'true',
        'paragraph': 'false',
    }

    resp = requests.post(url, headers=headers, data=data)
    resp.raise_for_status()
    result = resp.json()

    if 'error_code' in result:
        print('[ERROR] Baidu OCR: ' + str(result), file=sys.stderr)
        sys.exit(1)

    return result.get('words_result', [])


def ocr_pdf(pdf_path, page_range=None):
    """
    PDF文档OCR识别（每页最多3000字）
    page_range: 页码列表 [1,2,3,...]（从1开始），None表示全部
    返回: dict {page_num: {'words_result': [...], 'words_result_num': int}}
    """
    if not os.path.exists(pdf_path):
        print('[ERROR] file not found: ' + pdf_path, file=sys.stderr)
        sys.exit(1)

    with open(pdf_path, 'rb') as f:
        pdf_base64 = base64.b64encode(f.read()).decode('utf-8')

    token = get_access_token()
    url = PDF_URL + '?access_token=' + token

    headers = {'Content-Type': 'application/x-www-form-urlencoded'}

    # 百度PDF OCR单次最多处理3000页，按50页分批
    all_results = {}
    batch_size = 50
    start_page = 1

    while True:
        if page_range:
            # 过滤当前批次的页码
            batch_pages = [p for p in page_range if start_page <= p < start_page + batch_size]
            if not batch_pages:
                break
            pdf_num = str(batch_pages[0])
        else:
            pdf_num = str(start_page)

        data = {
            'pdf_file': pdf_base64,
            'pdf_file_num': pdf_num,
        }

        resp = requests.post(url, headers=headers, data=data)
        resp.raise_for_status()
        result = resp.json()

        if 'error_code' in result:
            print('[ERROR] Baidu PDF OCR: ' + str(result), file=sys.stderr)
            sys.exit(1)

        results = result.get('words_result', [])
        for item in results:
            page_num = item.get('page_num', start_page)
            all_results[page_num] = item

        # 判断是否还有更多页
        if result.get('is_end', True):
            break
        next_start = result.get('next_page', start_page + batch_size)
        if next_start <= start_page:
            break
        start_page = next_start

    return all_results


def format_ocr_image(results):
    """格式化图片OCR结果为可读文本"""
    lines = []
    for item in results:
        text = item.get('words', '').strip()
        if text:
            lines.append(text)
    return '\n'.join(lines)


def format_ocr_pdf(results):
    """格式化PDF OCR结果为可读文本"""
    all_text = []
    for page_num in sorted(results.keys()):
        page = results[page_num]
        all_text.append('========== 第 %d 页 ==========' % page_num)
        for block in page.get('words_result', []):
            words = block.get('words', '').strip()
            if words:
                all_text.append(words)
        all_text.append('')
    return '\n'.join(all_text)


def parse_page_range(range_str):
    """解析页码范围字符串，如 '1-3,5,7-10' -> [1,2,3,5,7,8,9,10]"""
    pages = []
    if not range_str:
        return None
    for part in range_str.split(','):
        part = part.strip()
        if '-' in part:
            a, b = part.split('-', 1)
            pages.extend(range(int(a), int(b) + 1))
        else:
            pages.append(int(part))
    return sorted(set(pages))


def main():
    if len(sys.argv) < 3:
        print('Usage:')
        print('  python baidu_ocr.py image <image_path> [--output <file>]')
        print('  python baidu_ocr.py pdf <pdf_path> [--pages 1-3,5,7-10] [--output <file>]')
        sys.exit(1)

    mode = sys.argv[1].lower()
    file_path = sys.argv[2]
    output_file = None
    page_range = None

    i = 3
    while i < len(sys.argv):
        if sys.argv[i] == '--output' and i + 1 < len(sys.argv):
            output_file = sys.argv[i + 1]
            i += 2
        elif sys.argv[i] == '--pages' and i + 1 < len(sys.argv):
            page_range = parse_page_range(sys.argv[i + 1])
            i += 2
        else:
            i += 1

    if mode == 'image':
        print('[INFO] Recognizing image: ' + file_path, file=sys.stderr)
        results = ocr_image(file_path)
        text = format_ocr_image(results)
    elif mode == 'pdf':
        print('[INFO] Recognizing PDF: ' + file_path, file=sys.stderr)
        if page_range:
            print('[INFO] Pages: ' + str(page_range), file=sys.stderr)
        results = ocr_pdf(file_path, page_range)
        text = format_ocr_pdf(results)
    else:
        print('[ERROR] Unknown mode: ' + mode + '. Use "image" or "pdf".', file=sys.stderr)
        sys.exit(1)

    if output_file:
        with open(output_file, 'w', encoding='utf-8') as f:
            f.write(text)
        print('[OK] Output saved to: ' + output_file, file=sys.stderr)
    else:
        print(text)


if __name__ == '__main__':
    main()
