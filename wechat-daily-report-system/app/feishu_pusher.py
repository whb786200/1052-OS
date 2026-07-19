"""飞书推送模块"""
import json, os, requests
from datetime import datetime

def push_to_feishu(webhook_url, title, content_md, stats):
    if not webhook_url: return False
    today = datetime.now().strftime("%Y-%m-%d")
    body = {"msg_type":"interactive","card":{"header":{"title":{"tag":"plain_text","content":f"📋 {title} · {today}"},"template":"green"},"elements":[{"tag":"div","text":{"tag":"lark_md","content":f"📊 {stats.get('total','?')} 条消息 | 👥 {stats.get('senders','?')} 人 | 🌲 树林 {stats.get('forest',0)} 条\n\n{content_md[:3000]}"}},{"tag":"hr"},{"tag":"note","elements":[{"tag":"plain_text","content":"🤖 DeepSeek AI · 每晚 23:00 自动推送 · 完整版在桌面 HTML"}]}]}}
    try:
        resp = requests.post(webhook_url, json=body, timeout=10)
        return resp.status_code == 200 and resp.json().get("code") == 0
    except: return False
