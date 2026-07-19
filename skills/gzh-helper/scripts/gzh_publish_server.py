#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
VPS 中转发布服务器
运行在腾讯云 VPS (119.29.168.239)，接收本机请求，代理调用微信 API
公众号 IP 白名单：只需把 VPS IP 加入白名单即可
"""

from flask import Flask, request, jsonify
import requests, time, os

app = Flask(__name__)

# ============ 公众号配置（两个号都支持） ============
ACCOUNTS = {
    "helper": {
        "name": "工程人的助手",
        "appid": "wx3a759e8e27b5be1f",
        "secret": "d8013d810cafdf0163e2892638b76140",
        "original_id": "gh_a5ef657dc2f8",
    },
    "everyday": {
        "name": "工程人的每一天",
        "appid": "wxa778fff8a7410da0",
        "secret": "65leCYalEBEoafZJ6KvfrEJQW9VZrIVgQspXTD9qcwA",
        "original_id": "gh_a91e62427591",
    }
}

TOKEN_CACHE = {}  # {account: (token, expires_at)}

def get_access_token(account_key):
    """获取 access_token，带缓存"""
    now = time.time()
    if account_key in TOKEN_CACHE:
        token, exp = TOKEN_CACHE[account_key]
        if now < exp - 300:  # 提前5分钟刷新
            return token

    cfg = ACCOUNTS[account_key]
    url = (f"https://api.weixin.qq.com/cgi-bin/token"
            f"?grant_type=client_credential&appid={cfg['appid']}&secret={cfg['secret']}")
    r = requests.get(url, timeout=10).json()
    if "access_token" not in r:
        return None, r
    token = r["access_token"]
    exp = now + r.get("expires_in", 7200)
    TOKEN_CACHE[account_key] = (token, exp)
    return token, None


@app.route("/publish/draft", methods=["POST"])
def publish_to_draft():
    """推送到草稿箱"""
    data = request.json
    account_key = data.get("account", "everyday")  # 默认：工程人的每一天
    title = data.get("title", "")
    author = data.get("author", "工程数字化老兵")
    digest = data.get("digest", "")
    content = data.get("content", "")
    thumb_media_id = data.get("thumb_media_id", "")

    token, err = get_access_token(account_key)
    if not token:
        return jsonify({"code": -1, "msg": "获取token失败", "detail": err}), 500

    url = f"https://api.weixin.qq.com/cgi-bin/draft/add?access_token={token}"
    payload = {
        "articles": [{
            "title": title,
            "author": author,
            "digest": digest,
            "content": content,
            "content_source_url": "",
            "thumb_media_id": thumb_media_id,
            "need_open_comment": 1,
            "only_fans_can_comment": 0,
        }]
    }
    r = requests.post(url, json=payload, timeout=30).json()
    return jsonify({"code": 0, "data": r})


@app.route("/publish/direct", methods=["POST"])
def publish_direct():
    """直接发布（群发）"""
    data = request.json
    account_key = data.get("account", "everyday")
    media_id = data.get("media_id", "")

    token, err = get_access_token(account_key)
    if not token:
        return jsonify({"code": -1, "msg": "获取token失败", "detail": err}), 500

    url = f"https://api.weixin.qq.com/cgi-bin/message/mass/sendall?access_token={token}"
    payload = {
        "filter": {"is_to_all": True},
        "msgtype": "mpnews",
        "mpnews": {"media_id": media_id}
    }
    r = requests.post(url, json=payload, timeout=30).json()
    return jsonify({"code": 0, "data": r})


@app.route("/convert/md2html", methods=["POST"])
def md_to_html():
    """Markdown → 公众号 HTML（简单版）"""
    import re
    md = request.json.get("markdown", "")
    lines = md.split("\n")
    html, in_code, table = [], False, []

    for line in lines:
        if line.startswith("> ") or re.match(r"^-{3,}$", line.strip()):
            continue
        if line.strip().startswith("```"):
            if not in_code:
                html.append("<pre><code>")
            else:
                html.append("</code></pre>")
            in_code = not in_code
            continue
        if in_code:
            line = line.replace("<", "&lt;").replace(">", "&gt;")
            html.append(line)
            continue
        if "|" in line and line.strip().startswith("|"):
            cells = [c.strip() for c in line.strip().strip("|").split("|")]
            if all(re.match(r"^[-:]+$", c.replace(" ", "")) for c in cells):
                continue
            table.append(cells)
            continue
        else:
            if table:
                h = table[0]
                rows = table[1:]
                t = '<table border="1" cellpadding="8" style="border-collapse:collapse;width:100%;font-size:14px;margin:12px 0">'
                t += "<thead><tr>" + "".join(f'<th style="background:#1A3328;color:white;padding:8px">{c}</th>' for c in h) + "</tr></thead><tbody>"
                for row in rows:
                    t += "<tr>" + "".join(f'<td style="padding:8px;border:1px solid #ddd">{c}</td>' for c in row) + "</tr>"
                t += "</tbody></table>"
                html.append(t)
                table = []

        h = re.match(r"^(#{1,3}) (.+)$", line)
        if h:
            lvl = len(h.group(1))
            txt = h.group(2)
            sizes = {1: "22px", 2: "18px", 3: "16px"}
            html.append(f'<h{lvl} style="font-size:{sizes.get(lvl,"16px")};color:#1A3328;margin:16px 0 8px">{txt}</h{lvl}>')
            continue

        if line.strip().startswith("- ") or line.strip().startswith("* "):
            html.append(f"<li>{line.strip()[2:]}</li>")
            continue

        if line.strip():
            html.append(f'<p style="font-size:15px;line-height:1.9;color:#1a1a1a;margin:8px 0">{line}</p>')

    if table:  # 未闭合的表格
        h = table[0]
        rows = table[1:]
        t = '<table border="1" cellpadding="8" style="border-collapse:collapse;width:100%">...'  # 同上
        html.append(t)

    result = (
        '<div style="font-family:-apple-system,BlinkMacSystemFont,Segoe UI,Roboto,sans-serif;'
        'padding:16px;max-width:680px;margin:0 auto">'
        + "\n".join(html)
        + "</div>"
    )
    return jsonify({"code": 0, "html": result})


@app.route("/health", methods=["GET"])
def health():
    return jsonify({"status": "ok", "accounts": list(ACCOUNTS.keys())})


if __name__ == "__main__":
    port = int(os.environ.get("GZH_PUBLISH_PORT", 8010))
    print(f"[GZH-Publish] 启动，端口 {port}")
    print(f"[GZH-Publish] 支持公众号：{list(ACCOUNTS.keys())}")
    app.run(host="0.0.0.0", port=port, debug=False)
