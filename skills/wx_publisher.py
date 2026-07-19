# -*- coding: utf-8 -*-
"""
wx_publisher.py - 微信公众号多账号发布工具
支持：工程人的助手、工程人的每一天（从 .env 读取配置）

用法：
  python wx_publisher.py 工程人的助手 articles/xxx.md
  python wx_publisher.py 工程人的每一天 --title "自定义标题" --cover "封面标题"
  python wx_publisher.py --test                      # 测试API连接
  python wx_publisher.py --list                     # 查看发布记录
"""

import os
import sys
import json
import time
import random
import re
from pathlib import Path
from datetime import datetime
from PIL import Image, ImageDraw, ImageFont

# ─── 编码设置 ──────────────────────────────────────
sys.stdout = __import__('io').TextIOWrapper(sys.stdout.buffer, encoding='utf-8', errors='replace')
sys.stderr = __import__('io').TextIOWrapper(sys.stderr.buffer, encoding='utf-8', errors='replace')

# ─── 账号配置 ──────────────────────────────────────
SKILL_BASE = Path(__file__).parent

def load_config(account_name: str) -> dict:
    env_path = SKILL_BASE / account_name / '.env'
    if not env_path.exists():
        raise FileNotFoundError(f"配置文件不存在: {env_path}")
    config = {}
    for line in env_path.read_text(encoding='utf-8').splitlines():
        line = line.strip()
        if '=' in line and not line.startswith('#'):
            key, val = line.split('=', 1)
            config[key.strip()] = val.strip()
    return config

# ─── 微信 API ──────────────────────────────────────
WX_API = "https://api.weixin.qq.com"

def get_access_token(appid: str, secret: str) -> str:
    import urllib.request
    url = f"{WX_API}/cgi-bin/token?grant_type=client_credential&appid={appid}&secret={secret}"
    try:
        with urllib.request.urlopen(url, timeout=15) as resp:
            data = json.loads(resp.read().decode('utf-8'))
        if 'access_token' in data:
            print(f"[OK] Access Token 获取成功，有效期 {data.get('expires_in', 0)} 秒")
            return data['access_token']
        else:
            print(f"[ERR] 获取Token失败: {data}")
            return None
    except Exception as e:
        print(f"[ERR] 网络请求失败: {e}")
        return None


def upload_thumb(account_name: str, token: str, cover_title: str) -> str:
    import urllib.request
    cover_path = SKILL_BASE / account_name / 'articles' / '_temp_cover.jpg'
    generate_cover(cover_title, str(cover_path))
    url = f"{WX_API}/cgi-bin/media/upload?access_token={token}&type=thumb"
    boundary = '----FormBoundary7MA4YWxkTrZu0gW'
    with open(cover_path, 'rb') as f:
        file_data = f.read()
    body = (f'--{boundary}\r\n'
            f'Content-Disposition: form-data; name="media"; filename="_temp_cover.jpg"\r\n'
            f'Content-Type: image/jpeg\r\n\r\n').encode('utf-8') + file_data + f'\r\n--{boundary}--\r\n'.encode('utf-8')
    req = urllib.request.Request(url, data=body, method='POST')
    req.add_header('Content-Type', f'multipart/form-data; boundary={boundary}')
    try:
        with urllib.request.urlopen(req, timeout=30) as resp:
            result = json.loads(resp.read().decode('utf-8'))
        if 'thumb_media_id' in result:
            print(f"[OK] 封面图上传成功: {result['thumb_media_id']}")
            return result['thumb_media_id']
        else:
            print(f"[ERR] 封面上传失败: {result}")
            return None
    except Exception as e:
        print(f"[ERR] 封面上传异常: {e}")
        return None
    finally:
        if cover_path.exists():
            try:
                cover_path.unlink()
            except:
                pass


def submit_draft(account_name: str, token: str, title: str, content: str, thumb_media_id: str, author: str = "") -> dict:
    import urllib.request
    url = f"{WX_API}/cgi-bin/draft/add?access_token={token}"
    payload = {
        "articles": [{
            "title": title,
            "author": author,
            "digest": content[:54] + "..." if len(content) > 54 else content,
            "content": content,
            "content_source_url": "",
            "thumb_media_id": thumb_media_id,
            "need_open_comment": 1,
            "only_fans_can_comment": 0
        }]
    }
    data = json.dumps(payload, ensure_ascii=False).encode('utf-8')
    req = urllib.request.Request(url, data=data, method='POST')
    req.add_header('Content-Type', 'application/json')
    try:
        with urllib.request.urlopen(req, timeout=30) as resp:
            result = json.loads(resp.read().decode('utf-8'))
        return result
    except Exception as e:
        return {"errcode": -1, "errmsg": str(e)}


# ─── Markdown → HTML ────────────────────────────────
def md_to_html(md_content: str) -> str:
    html = md_content
    if html.startswith('---'):
        end = html.find('---', 3)
        if end != -1:
            html = html[end+3:].strip()
    rules = [
        (r'```(\w*)\n(.*?)```', '<pre><code>\\2</code></pre>'),
        (r'^#### (.+)$', '<h4>\\1</h4>'),
        (r'^### (.+)$', '<h3>\\1</h3>'),
        (r'^## (.+)$', '<h2>\\1</h2>'),
        (r'^# (.+)$', '<h1>\\1</h1>'),
        (r'\*\*(.+?)\*\*', '<strong>\\1</strong>'),
        (r'\*(.+?)\*', '<em>\\1</em>'),
        (r'~~(.+?)~~', '<del>\\1</del>'),
        (r'!\[(.*?)\]\((.+?)\)', '<img src="\\2" alt="\\1" style="max-width:100%;"/>'),
        (r'\[(.+?)\]\((.+?)\)', '<a href="\\2">\\1</a>'),
        (r'^---+$', '<hr/>'),
        (r'^> (.+)$', '<blockquote>\\1</blockquote>'),
        (r'^- (.+)$', '<li>\\1</li>'),
        (r'^\d+\. (.+)$', '<li>\\1</li>'),
    ]
    for pattern, replacement in rules:
        html = re.sub(pattern, replacement, html, flags=re.MULTILINE | re.DOTALL)
    # 表格
    html = re.sub(r'\|(.+)\|', lambda m: '<tr>' + ''.join('<td>' + c.strip() + '</td>' for c in m.group(1).split('|') if c.strip()) + '</tr>', html, flags=re.MULTILINE)
    # 段落
    lines = html.split('\n')
    result = []
    in_list = False
    in_table = False
    for line in lines:
        line = line.strip()
        if not line:
            if in_list:
                result.append('</ul>')
                in_list = False
            if in_table:
                result.append('</table>')
                in_table = False
            continue
        if line.startswith('<li>'):
            if not in_list:
                result.append('<ul>')
                in_list = True
            result.append(line)
        elif line.startswith('<tr>'):
            if not in_table:
                result.append('<table border="1" cellpadding="8" cellspacing="0" style="border-collapse:collapse;width:100%;">')
                in_table = True
            result.append(line)
        elif not any(line.startswith(x) for x in ('<h', '<ul', '<li', '<blockquote', '<pre', '<hr', '<img', '<table', '</table>', '</ul>')):
            result.append('<p>' + line + '</p>')
        else:
            result.append(line)
    if in_list:
        result.append('</ul>')
    if in_table:
        result.append('</table>')
    return '\n'.join(result)


def generate_cover(title: str, output_path: str, width=900, height=500):
    font_paths = [
        r'C:\Windows\Fonts\msyh.ttc',
        r'C:\Windows\Fonts\simsun.ttc',
        r'C:\Windows\Fonts\SIMHEI.ttf',
    ]
    font_path = next((p for p in font_paths if Path(p).exists()), None)
    img = Image.new('RGB', (width, height), color='#1a7c3c')
    draw = ImageDraw.Draw(img)
    display_title = title if len(title) <= 16 else title[:14] + '...'
    if font_path:
        try:
            font = ImageFont.truetype(font_path, 60)
            font_sub = ImageFont.truetype(font_path, 36)
        except:
            font = ImageFont.load_default()
            font_sub = ImageFont.load_default()
    else:
        font = ImageFont.load_default()
        font_sub = ImageFont.load_default()
    bbox = draw.textbbox((0, 0), display_title, font=font)
    text_width = bbox[2] - bbox[0]
    x = (width - text_width) // 2
    y = (height - 80) // 2
    draw.text((x, y), display_title, fill='white', font=font)
    draw.text((width//2 - 120, height - 100), '工程人的智库', fill='#cccccc', font=font_sub)
    img.save(output_path, 'JPEG', quality=90)
    print(f"[OK] 封面图生成: {output_path}")


# ─── 主逻辑 ────────────────────────────────────────
def publish_article(account_name: str, md_file: str, custom_title: str = None, cover_title: str = None):
    config = load_config(account_name)
    appid = config['WX_APP_ID']
    secret = config['WX_APP_SECRET']
    print(f"\n{'='*60}")
    print(f"公众号: {account_name}")
    print(f"AppID:  {appid}")
    print(f"{'='*60}")
    md_path = Path(md_file)
    if not md_path.exists():
        print(f"[ERR] 文章不存在: {md_file}")
        return False
    md_content = md_path.read_text(encoding='utf-8')
    title = custom_title
    if not title:
        title = md_path.stem
        match = re.search(r'^---\s*\n.*?title:\s*"?(.+?)"?\s*\n', md_content, re.DOTALL)
        if match:
            title = match.group(1).strip()
    print(f"文章标题: {title}")
    html = md_to_html(md_content)
    print(f"[OK] Markdown 转 HTML 完成 ({len(html)} 字符)")
    token = get_access_token(appid, secret)
    if not token:
        return False
    cv_title = cover_title or title
    thumb_id = upload_thumb(account_name, token, cv_title)
    if not thumb_id:
        return False
    print("[...] 正在提交草稿箱...")
    result = submit_draft(account_name, token, title, html, thumb_id)
    if result.get('errcode') == 0:
        print(f"\n{'='*60}")
        print(f"[OK] 发布成功!")
        print(f"   公众号: {account_name}")
        print(f"   标题: {title}")
        print(f"   草稿箱: https://mp.weixin.qq.com")
        print(f"{'='*60}\n")
        log_file = SKILL_BASE / account_name / 'publish_log.json'
        logs = []
        if log_file.exists():
            logs = json.loads(log_file.read_text(encoding='utf-8'))
        logs.insert(0, {
            'title': title,
            'file': str(md_path),
            'time': datetime.now().strftime('%Y-%m-%d %H:%M'),
            'status': 'draft'
        })
        log_file.write_text(json.dumps(logs, ensure_ascii=False, indent=2), encoding='utf-8')
        return True
    else:
        print(f"[ERR] 发布失败: {result}")
        return False


def test_connection(account_name: str):
    config = load_config(account_name)
    appid = config['WX_APP_ID']
    secret = config['WX_APP_SECRET']
    print(f"\n测试 {account_name} API连接...")
    token = get_access_token(appid, secret)
    if token:
        print(f"[OK] API连接正常! Token: {token[:20]}...")
        return True
    else:
        print(f"[ERR] API连接失败")
        return False


def list_articles(account_name: str):
    log_file = SKILL_BASE / account_name / 'publish_log.json'
    if log_file.exists():
        logs = json.loads(log_file.read_text(encoding='utf-8'))
        print(f"\n{'='*60}")
        print(f"{account_name} - 已发布文章 ({len(logs)} 篇)")
        print(f"{'='*60}")
        for i, log in enumerate(logs, 1):
            print(f"  {i}. [{log['time']}] {log['title']}")
            print(f"     文件: {log['file']}")
    else:
        print(f"[INFO] 暂无发布记录")


if __name__ == '__main__':
    args = sys.argv[1:]
    if not args or args[0] in ('--help', '-h'):
        print(__doc__)
        sys.exit(0)
    if args[0] == '--test':
        base = Path(__file__).parent
        for d in base.iterdir():
            if d.is_dir() and not d.name.startswith('_'):
                env = d / '.env'
                if env.exists():
                    print(f"\n测试: {d.name}")
                    test_connection(d.name)
        sys.exit(0)
    if args[0] == '--list':
        base = Path(__file__).parent
        for d in base.iterdir():
            if d.is_dir() and not d.name.startswith('_'):
                env = d / '.env'
                if env.exists():
                    list_articles(d.name)
        sys.exit(0)
    if len(args) < 2:
        print("[ERR] 参数不足。用法: python wx_publisher.py <账号名> <文章.md> [--title xxx]")
        sys.exit(1)
    account = args[0]
    md_file = args[1]
    custom_title = None
    cover_title = None
    for i, arg in enumerate(args[2:], 2):
        if arg == '--title' and i+1 < len(args):
            custom_title = args[i+1]
        if arg == '--cover' and i+1 < len(args):
            cover_title = args[i+1]
    success = publish_article(account, md_file, custom_title, cover_title)
    sys.exit(0 if success else 1)
