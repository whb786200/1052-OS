#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
本机 → VPS 中转 → 公众号草稿箱
支持两个公众号：helper(工程人的助手) / everyday(工程人的每一天)
用法：python publish_to_draft.py --md 文章.md --title 标题 --vps 119.29.168.239 --account helper
"""
import sys, os, json, argparse, re, requests

VPS_PORT = 8899   # VPS 中转服务端口（wechat-publisher wx_server.py）
DEFAULT_AUTHOR = "工程数字化老兵"

# 两个号的 VPS 中转配置（VPS 上已内置凭证，本机无需知道 AppSecret）
ACCOUNT_NAMES = {
    "helper":   "工程人的助手",
    "everyday": "工程人的每一天",
}

def read_md(path):
    with open(path, "r", encoding="utf-8") as f:
        content = f.read()
    # 去掉 YAML front matter
    if content.startswith("---"):
        idx = content.find("---", 3)
        if idx != -1:
            content = content[idx+3:]
    return content.strip()

def md_to_html(md):
    """Markdown → 公众号 HTML（含完整样式包装）"""
    lines = md.split("\n")
    html, in_code, table, body = [], False, [], []
    i = 0
    while i < len(lines):
        line = lines[i]
        # 代码块
        if line.strip().startswith("```"):
            if not in_code:
                body.append('<pre><code>')
            else:
                body.append('</code></pre>')
            in_code = not in_code
            i += 1
            continue
        if in_code:
            s = line.replace("<", "&lt;").replace(">", "&gt;")
            body.append(s)
            i += 1
            continue
        # 表格
        if "|" in line and line.strip().startswith("|"):
            cells = [c.strip() for c in line.strip().strip("|").split("|")]
            if all(re.match(r"^[-:]+$", c.replace(" ", "")) for c in cells):
                i += 1
                continue
            table.append(cells)
            i += 1
            continue
        else:
            if table:
                h = table[0]
                rows = table[1:]
                t = '<table border="1" cellpadding="8" style="border-collapse:collapse;width:100%;font-size:14px;margin:12px 0"><thead><tr>'
                t += "".join(f'<th style="background:#1A3328;color:white;padding:8px">{c}</th>' for c in h)
                t += "</tr></thead><tbody>"
                for r in rows:
                    t += "<tr>" + "".join(f'<td style="padding:8px;border:1px solid #ddd">{c}</td>' for c in r) + "</tr>"
                t += "</tbody></table>"
                body.append(t)
                table = []
        # 标题
        h = re.match(r"^(#{1,3}) (.+)$", line)
        if h:
            lvl = len(h.group(1))
            sizes = {1: "22px", 2: "18px", 3: "16px"}
            body.append(f'<h{lvl} style="font-size:{sizes[lvl]};color:#1A3328;margin:16px 0 8px">{h.group(2)}</h{lvl}>')
            i += 1
            continue
        # 加粗 / 斜体 / 行内代码
        line = re.sub(r"\*\*(.+?)\*\*", r"<strong>\1</strong>", line)
        line = re.sub(r"\*(.+?)\*", r"<em>\1</em>", line)
        line = re.sub(r"`(.+?)`", r'<code style="background:#f5f5f5;padding:2px 6px;border-radius:3px;font-size:13px">\1</code>', line)
        line = re.sub(r"\[(.+?)\]\((.+?)\)", r'<a href="\2" style="color:#C44536">\1</a>', line)
        # 列表
        if line.strip().startswith(("- ", "* ")):
            body.append(f"<p style='margin:4px 0'>• {line.strip()[2:]}</p>")
        elif line.strip():
            body.append(f'<p style="font-size:15px;line-height:1.9;color:#1a1a1a;margin:8px 0">{line}</p>')
        else:
            body.append('<p></p>')
        i += 1
    if table:  # 兜底
        h = table[0]
        rows = table[1:]
        t = '<table border="1" cellpadding="8" style="border-collapse:collapse;width:100%">...'
        body.append(t)
    return "\n".join(body)


def wrap_full_html(title, author, body_html):
    """包装为完整 HTML 页面（公众号草稿需要完整 HTML）"""
    style = """
body{font-family:-apple-system,'PingFang SC','Microsoft YaHei',sans-serif;font-size:16px;line-height:1.8;color:#333;max-width:680px;margin:0 auto;padding:20px;background:#F2EDE3}
h1{font-size:22px;color:#1A3328;border-left:4px solid #C44536;padding-left:12px}
h2{font-size:18px;color:#1A3328;margin-top:20px}
h3{font-size:16px;color:#1A3328}
table{border-collapse:collapse;width:100%;margin:12px 0;font-size:14px}
th{background:#1A3328;color:white;padding:8px}
td{padding:8px;border:1px solid #ddd}
pre{background:#0F1F18;color:#D4DDD7;padding:16px;border-radius:8px;overflow-x:auto;font-size:13px}
code{background:#f0f0f0;padding:2px 6px;border-radius:3px;font-size:13px}
a{color:#C44536}
.author{text-align:center;color:#7A8C80;font-size:13px;margin:20px 0;padding:12px;background:rgba(26,51,40,0.08);border-radius:6px}
.footer{text-align:center;color:#7A8C80;font-size:12px;margin-top:30px;padding-top:16px;border-top:1px solid #D4DDD7}
"""
    return (f'<!DOCTYPE html><html lang="zh-CN"><head><meta charset="UTF-8">'
            f'<title>{title}</title><style>{style}</style></head><body>'
            f'{body_html}'
            f'<div class="author">作者：{author} | 公众号：工程人的助手</div>'
            f'<div class="footer">工程人的助手 · 原创内容 · 欢迎转发</div>'
            f'</body></html>')


def push_to_vps(account_key, title, author, digest, html_content, vps_ip):
    """通过 VPS 中转推送到草稿箱"""
    url = f"http://{vps_ip}:{VPS_PORT}/api/publish_ext"
    payload = {
        "account": account_key,
        "title": title,
        "content": html_content,
    }
    print(f"  -> POST {url}")
    try:
        r = requests.post(url, json=payload, timeout=60)
        return r.json()
    except requests.exceptions.ConnectTimeout:
        print("  [FAIL] VPS connection timeout")
        print(f"    1. Check VPS 119.29.168.239:{VPS_PORT} status")
        print(f"    2. Check Tencent Cloud security group rules for port {VPS_PORT}")
        return {"code": -1, "msg": "VPS timeout"}
    except Exception as e:
        return {"code": -1, "msg": str(e)}


def main():
    parser = argparse.ArgumentParser(description="公众号草稿箱推送（VPS 中转）")
    parser.add_argument("--md", required=True, help="Markdown 文章路径")
    parser.add_argument("--title", required=True, help="文章标题")
    parser.add_argument("--digest", default="", help="文章摘要")
    parser.add_argument("--author", default=DEFAULT_AUTHOR)
    parser.add_argument("--account", default="helper", choices=["helper", "everyday"],
                        help="helper=工程人的助手 / everyday=工程人的每一天")
    parser.add_argument("--vps", default="119.29.168.239", help="VPS IP 地址")
    args = parser.parse_args()

    print("=" * 50)
    acct_name = ACCOUNT_NAMES[args.account]
    print(f"推送到：{acct_name}")
    print("=" * 50)

    # Step 1: 读取 Markdown
    print(f"\n[1/3] 读取 Markdown: {args.md}")
    if not os.path.exists(args.md):
        print(f"  ❌ 文件不存在: {args.md}")
        sys.exit(1)
    md_content = read_md(args.md)
    print(f"  长度: {len(md_content)} 字符")

    # Step 2: Markdown → HTML
    print(f"\n[2/3] Markdown → 公众号 HTML ...")
    body_html = md_to_html(md_content)
    full_html = wrap_full_html(args.title, args.author, body_html)
    print(f"  HTML 长度: {len(full_html)} 字符")

    # 保存 HTML 备份
    html_path = args.md.replace(".md", "_wechat.html")
    with open(html_path, "w", encoding="utf-8") as f:
        f.write(full_html)
    print(f"  HTML 备份: {html_path}")

    # Step 3: 通过 VPS 中转推送
    print(f"\n[3/3] 通过 VPS {args.vps}:{VPS_PORT} 推送到草稿箱 ...")
    result = push_to_vps(args.account, args.title, args.author, args.digest, full_html, args.vps)

    print(f"  Response: {result}")

    if result.get("ok"):
        print("\n[OK] Published! media_id: " + str(result.get("media_id", "")))
        print("  Account: " + str(result.get("account", "")))
    else:
        print("\n[FAIL] " + str(result.get("error", result)))

if __name__ == "__main__":
    main()
