#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
VPS 中转发布服务器
部署在 119.29.168.239，接收本机 HTTP 请求，代理调用微信 API
运行: python vps_server.py （建议用 nssm 注册为 Windows 服务）
"""
from flask import Flask, request, jsonify
import requests, time, os

app = Flask(__name__)
VPS_PORT = int(os.environ.get("GZH_PORT", 8010))

# 两个公众号配置
ACCOUNTS = {
    "helper": {
        "appid": "wx3a759e8e27b5be1f",
        "secret": "d8013d810cafdf0163e2892638b76140",
        "name": "工程人的助手",
    },
    "everyday": {
        "appid": "wxa778fff8a7410da0",
        "secret": "65leCYalEBEoafZJ6KvfrEJQW9VZrIVgQspXTD9qcwA",
        "name": "工程人的每一天",
    },
}

TOKEN_CACHE = {}

def get_token(key):
    now = time.time()
    if key in TOKEN_CACHE:
        tok, exp = TOKEN_CACHE[key]
        if now < exp - 300:
            return tok
    cfg = ACCOUNTS[key]
    url = (f"https://api.weixin.qq.com/cgi-bin/token"
            f"?grant_type=client_credential&appid={cfg['appid']}&secret={cfg['secret']}")
    r = requests.get(url, timeout=10).json()
    if "access_token" not in r:
        return None
    TOKEN_CACHE[key] = (r["access_token"], now + r.get("expires_in", 7200))
    return r["access_token"]


@app.route("/publish/draft", methods=["POST"])
def pub_draft():
    d = request.json
    acct = d.get("account", "everyday")
    title = d.get("title", "")
    author = d.get("author", "工程数字化老兵")
    digest = d.get("digest", "")
    content = d.get("content", "")
    thumb = d.get("thumb_media_id", "")

    token = get_token(acct)
    if not token:
        return jsonify({"code": -1, "msg": "token获取失败"}), 500

    url = f"https://api.weixin.qq.com/cgi-bin/draft/add?access_token={token}"
    payload = {"articles": [{
        "title": title, "author": author, "digest": digest,
        "content": content, "content_source_url": "",
        "thumb_media_id": thumb, "need_open_comment": 1, "only_fans_can_comment": 0,
    }]}
    r = requests.post(url, json=payload, timeout=30).json()
    return jsonify({"code": 0, "data": r, "account": ACCOUNTS[acct]["name"]})


@app.route("/publish/direct", methods=["POST"])
def pub_direct():
    d = request.json
    acct = d.get("account", "everyday")
    media_id = d.get("media_id", "")
    token = get_token(acct)
    if not token:
        return jsonify({"code": -1, "msg": "token获取失败"}), 500
    url = f"https://api.weixin.qq.com/cgi-bin/message/mass/sendall?access_token={token}"
    payload = {"filter": {"is_to_all": True}, "msgtype": "mpnews", "mpnews": {"media_id": media_id}}
    r = requests.post(url, json=payload, timeout=30).json()
    return jsonify({"code": 0, "data": r})


@app.route("/health", methods=["GET"])
def health():
    return jsonify({"status": "ok", "port": VPS_PORT, "accounts": list(ACCOUNTS.keys())})


if __name__ == "__main__":
    print(f"[VPS-Publish] 启动，端口 {VPS_PORT}")
    print(f"[VPS-Publish] 支持: {list(ACCOUNTS.keys())}")
    app.run(host="0.0.0.0", port=VPS_PORT, debug=False)
