#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
工程人的智库 - 微信公众号文章发布中转站
一个带Web管理界面的轻量级服务器，支持：
  - 浏览器/手机访问查看文章列表
  - 上传新的 Markdown 文章
  - 一键发布文章到微信公众号草稿箱
  - 支持封面图自动生成

用法：python wx_server.py
"""
import json, time, os, sys, io, re, traceback, uuid
from http.server import HTTPServer, BaseHTTPRequestHandler
from urllib.parse import parse_qs, unquote
import urllib.request, ssl, socket

# ==================== 配置 ====================
SERVER_HOST = "0.0.0.0"
SERVER_PORT = 8899
ADMIN_PASSWORD = "gcren2026"  # 管理密码，可自行修改
ARTICLE_DIR = os.path.join(os.path.dirname(os.path.abspath(__file__)), "articles")
DATA_FILE = os.path.join(os.path.dirname(os.path.abspath(__file__)), "publish_log.json")

ctx = ssl.create_default_context()

# ==================== 多账号配置 ====================
ACCOUNTS = {
    "default": {
        "appid": "wxad5dd45a26c1ae29",
        "secret": "d8013d810cafdf0163e2892638b76140",
        "name": "工程人的智库",
    },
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

_token_cache = {}  # {key: (token, expire_time)}

os.makedirs(ARTICLE_DIR, exist_ok=True)

# ==================== 微信API ====================
def get_token(key="default"):
    """获取指定账号的 access_token（带缓存）"""
    global _token_cache
    now = time.time()
    if key in _token_cache:
        tok, exp = _token_cache[key]
        if now < exp - 300:
            return tok
    cfg = ACCOUNTS[key]
    url = (f"https://api.weixin.qq.com/cgi-bin/token"
           f"?grant_type=client_credential&appid={cfg['appid']}&secret={cfg['secret']}")
    with urllib.request.urlopen(url, context=ctx, timeout=15) as r:
        d = json.loads(r.read().decode())
    if "access_token" not in d:
        raise Exception("Token获取失败: " + json.dumps(d, ensure_ascii=False))
    _token_cache[key] = (d["access_token"], now + d.get("expires_in", 7200))
    return d["access_token"]

def make_cover(title):
    from PIL import Image, ImageDraw, ImageFont
    w, h = 900, 500
    img = Image.new("RGB", (w, h), "#2B6CB0")
    font = small = None
    font_paths = []
    if sys.platform == "win32":
        windir = os.environ.get("WINDIR", "C:\\Windows")
        font_paths = [
            os.path.join(windir, "Fonts", "msyh.ttc"),
            os.path.join(windir, "Fonts", "msyhbd.ttc"),
            os.path.join(windir, "Fonts", "simhei.ttf"),
            os.path.join(windir, "Fonts", "simsun.ttc"),
        ]
    else:
        font_paths = [
            "/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf",
            "/usr/share/fonts/truetype/wqy/wqy-zenhei.ttc",
            "/usr/share/fonts/wqy-zenhei/wqy-zenhei.ttc",
        ]
    for fp in font_paths:
        try:
            font = ImageFont.truetype(fp, 44)
            small = ImageFont.truetype(fp, 22)
            break
        except:
            continue
    if not font:
        font = small = ImageFont.load_default()
    draw = ImageDraw.Draw(img)
    overlay = Image.new("RGBA", (w, h), (0, 0, 0, 0))
    od = ImageDraw.Draw(overlay)
    od.rectangle([(0, 0), (w, 10)], fill=(72, 187, 120, 255))
    od.rectangle([(0, h - 10), (w, h)], fill=(72, 187, 120, 255))
    img = Image.alpha_composite(img.convert("RGBA"), overlay).convert("RGB")
    draw = ImageDraw.Draw(img)
    text = title[:20]
    line2 = ""
    if len(text) > 12:
        mid = len(text) // 2
        line1 = text[:mid]
        line2 = text[mid:]
    else:
        line1 = text
    if line2:
        b1 = draw.textbbox((0, 0), line1, font=font)
        b2 = draw.textbbox((0, 0), line2, font=font)
        tw1, th1 = b1[2] - b1[0], b1[3] - b1[1]
        tw2, th2 = b2[2] - b2[0], b2[3] - b2[1]
        yy = (h - th1 - th2 - 10) // 2
        draw.text(((w - tw1) // 2, yy), line1, fill="white", font=font)
        draw.text(((w - tw2) // 2, yy + th1 + 10), line2, fill="white", font=font)
    else:
        bb = draw.textbbox((0, 0), line1, font=font)
        tw, th = bb[2] - bb[0], bb[3] - bb[1]
        draw.text(((w - tw) // 2, (h - th) // 2 - 20), line1, fill="white", font=font)
    buf = io.BytesIO()
    img.save(buf, format="JPEG", quality=92)
    buf.seek(0)
    return buf.getvalue()

def upload_thumb(token, img_data):
    boundary = "----WxB" + str(int(time.time() * 1000))
    body = ("--" + boundary + "\r\n" +
            'Content-Disposition: form-data; name="media"; filename="cover.jpg"\r\n' +
            "Content-Type: image/jpeg\r\n\r\n").encode() + img_data + ("\r\n--" + boundary + "--\r\n").encode()
    url = "https://api.weixin.qq.com/cgi-bin/media/upload?access_token=" + token + "&type=thumb"
    req = urllib.request.Request(url, data=body, headers={"Content-Type": "multipart/form-data; boundary=" + boundary})
    with urllib.request.urlopen(req, context=ctx, timeout=60) as r:
        d = json.loads(r.read().decode())
    if "thumb_media_id" in d:
        return d["thumb_media_id"]
    raise Exception("封面上传失败: " + json.dumps(d, ensure_ascii=False))

def md2html(md):
    lines = md.split("\n")
    parts = []
    in_code = False
    code_buf = []
    in_table = False
    tbody = []
    fm = 0
    for line in lines:
        if fm < 2 and line.strip() == "---":
            fm += 1
            continue
        if fm == 1:
            continue
        if line.startswith("title:") or line.startswith("cover:"):
            continue
        if line.startswith("# ") and not line.startswith("## "):
            continue
        if line.strip().startswith("```"):
            if in_code:
                in_code = False
                parts.append('<pre style="background:#f6f8fa;padding:16px;border-radius:8px;overflow-x:auto;font-size:14px;line-height:1.6;border:1px solid #e2e8f0;"><code>' + "".join(code_buf) + '</code></pre>')
                code_buf = []
            else:
                in_code = True
            continue
        if in_code:
            code_buf.append(line.replace("&", "&amp;").replace("<", "&lt;").replace(">", "&gt;"))
            continue
        if "|" in line and line.strip().startswith("|"):
            if "---" in line:
                continue
            cells = [c.strip() for c in line.strip().split("|")[1:-1]]
            tag = "th" if not in_table else "td"
            st = "border:1px solid #e2e8f0;padding:8px 12px;font-size:14px;"
            if tag == "th":
                st += "background:#f7fafc;font-weight:bold;text-align:center;color:#2D3748;"
            else:
                st += "color:#4A5568;"
            tbody.append("<tr>" + "".join('<' + tag + ' style="' + st + '">' + c + '</' + tag + '>' for c in cells) + "</tr>")
            in_table = True
            continue
        if in_table:
            parts.append('<table style="border-collapse:collapse;width:100%;margin:20px 0;">' + "".join(tbody) + '</table>')
            in_table = False
            tbody = []
        if not line.strip():
            continue
        t = line.strip()
        t = re.sub(r"\*\*(.*?)\*\*", r'<strong style="color:#1A202C;">\1</strong>', t)
        t = re.sub(r"`(.*?)`", r'<code style="background:#EDF2F7;padding:2px 6px;border-radius:3px;font-size:13px;color:#E53E3E;">\1</code>', t)
        if t.startswith("## "):
            parts.append('<h2 style="font-size:20px;font-weight:bold;color:#1A202C;margin:32px 0 16px;padding-bottom:8px;border-bottom:2px solid #48BB78;">' + t[3:] + '</h2>')
        elif t.startswith("### "):
            parts.append('<h3 style="font-size:17px;font-weight:bold;color:#2D3748;margin:24px 0 12px;padding-left:12px;border-left:3px solid #48BB78;">' + t[4:] + '</h3>')
        elif t.startswith(">"):
            qt = t.lstrip(">").strip()
            qt = re.sub(r"\*\*(.*?)\*\*", r"<strong>\1</strong>", qt)
            parts.append('<blockquote style="margin:16px 0;padding:12px 16px;background:#F0FFF4;border-left:4px solid #48BB78;color:#2D3748;font-size:15px;line-height:1.8;border-radius:0 8px 8px 0;">' + qt + '</blockquote>')
        elif re.match(r"^[-*]\s", t):
            c = re.sub(r"^[-*]\s", "", t)
            parts.append('<p style="margin:4px 0;padding-left:20px;font-size:15px;line-height:1.8;color:#4A5568;"><span style="color:#48BB78;margin-right:8px;">●</span>' + c + '</p>')
        elif re.match(r"^\d+\.\s", t):
            c = re.sub(r"^\d+\.\s", "", t)
            parts.append('<p style="margin:4px 0;padding-left:20px;font-size:15px;line-height:1.8;color:#4A5568;">' + c + '</p>')
        elif t.strip() == "---":
            parts.append('<hr style="border:none;height:1px;background:linear-gradient(to right,transparent,#48BB78,transparent);margin:28px 0;">')
        else:
            t2 = re.sub(r"\*(.*?)\*", r"<em>\1</em>", t)
            parts.append('<p style="margin:8px 0;font-size:15px;line-height:2;color:#4A5568;text-align:justify;">' + t2 + '</p>')
    if in_table:
        parts.append('<table style="border-collapse:collapse;width:100%;margin:20px 0;">' + "".join(tbody) + '</table>')
    return '<div style="font-family:-apple-system,BlinkMacSystemFont,\'Helvetica Neue\',\'PingFang SC\',\'Hiragino Sans GB\',\'Microsoft YaHei\',sans-serif;padding:20px 16px;color:#4A5568;">' + "\n".join(parts) + "</div>"

def add_draft(token, title, html, thumb_id):
    return add_draft_ext(token, title, "工程人的智库", title[:50], html, thumb_id)

def add_draft_ext(token, title, author, digest, content, thumb_id):
    payload = {
        "articles": [{
            "title": title,
            "author": author,
            "digest": digest,
            "content": content,
            "content_source_url": "",
            "thumb_media_id": thumb_id,
            "need_open_comment": 1,
            "only_fans_can_comment": 0
        }]
    }
    body = json.dumps(payload, ensure_ascii=False).encode("utf-8")
    url = "https://api.weixin.qq.com/cgi-bin/draft/add?access_token=" + token
    req = urllib.request.Request(url, data=body, headers={"Content-Type": "application/json; charset=utf-8"})
    with urllib.request.urlopen(req, context=ctx, timeout=30) as r:
        d = json.loads(r.read().decode())
    if "media_id" in d:
        return d["media_id"]
    raise Exception("发布草稿失败: " + json.dumps(d, ensure_ascii=False))

# ==================== 文章管理 ====================
def load_publish_log():
    if os.path.exists(DATA_FILE):
        with open(DATA_FILE, "r", encoding="utf-8") as f:
            return json.load(f)
    return {}

def save_publish_log(log):
    with open(DATA_FILE, "w", encoding="utf-8") as f:
        json.dump(log, f, ensure_ascii=False, indent=2)

def list_articles():
    articles = []
    if os.path.isdir(ARTICLE_DIR):
        for fn in sorted(os.listdir(ARTICLE_DIR)):
            if fn.endswith(".md"):
                fp = os.path.join(ARTICLE_DIR, fn)
                title = fn.replace(".md", "").replace("_", " ")
                # Try to read title from frontmatter
                with open(fp, "r", encoding="utf-8") as f:
                    for line in f:
                        if line.startswith("title:"):
                            title = line.split(":", 1)[1].strip()
                            break
                        if line.strip() == "---":
                            continue
                articles.append({"id": fn, "title": title})
    return articles

def publish_article(filename, account_key="default"):
    """发布本地文件到指定账号"""
    fp = os.path.join(ARTICLE_DIR, filename)
    if not os.path.exists(fp):
        raise Exception("文件不存在: " + filename)

    with open(fp, "r", encoding="utf-8") as f:
        md = f.read()

    # Extract title
    title = filename.replace(".md", "")
    for line in md.split("\n"):
        if line.startswith("title:"):
            title = line.split(":", 1)[1].strip()
            break

    # Remove frontmatter
    lines = md.split("\n")
    cleaned = []
    fm_count = 0
    for line in lines:
        if line.strip() == "---" and fm_count < 2:
            fm_count += 1
            continue
        if fm_count == 1:
            continue
        cleaned.append(line)
    md_clean = "\n".join(cleaned).strip()

    token = get_token(account_key)
    img = make_cover(title)
    thumb = upload_thumb(token, img)
    html = md2html(md_clean)
    media_id = add_draft(token, title, html, thumb)

    # Save log (仅 default 账号写本地日志)
    if account_key == "default":
        log = load_publish_log()
        log[filename] = {
            "title": title,
            "media_id": media_id,
            "time": time.strftime("%Y-%m-%d %H:%M:%S"),
            "status": "ok"
        }
        save_publish_log(log)

    return {"title": title, "media_id": media_id}


def publish_article_ext(account_key, title, content):
    """从外部直接发布文章（gzh-helper/gzh-everyday 调用）"""
    if account_key not in ACCOUNTS:
        raise Exception("未知账号: " + account_key)
    token = get_token(account_key)
    img = make_cover(title)
    thumb = upload_thumb(token, img)
    html = md2html(content)
    author = ACCOUNTS[account_key]["name"]
    media_id = add_draft_ext(token, title, author, title[:50], html, thumb)
    return {"title": title, "media_id": media_id, "account": author}

# ==================== HTML 页面 ====================
def page_index():
    articles = list_articles()
    log = load_publish_log()
    art_html = ""
    for a in articles:
        status = ""
        if a["id"] in log:
            rec = log[a["id"]]
            status = '<span style="color:#48BB78;">✓ 已发布 ' + rec.get("time", "") + '</span>'
        else:
            status = '<span style="color:#A0AEC0;">未发布</span>'
        art_html += '''
        <div style="display:flex;align-items:center;justify-content:space-between;padding:16px 20px;background:white;border-radius:12px;margin-bottom:8px;border:1px solid #E2E8F0;">
            <div>
                <div style="font-size:16px;font-weight:600;color:#1A202C;">''' + a["title"] + '''</div>
                <div style="font-size:13px;color:#A0AEC0;margin-top:4px;">''' + a["id"] + '''</div>
            </div>
            <div style="display:flex;align-items:center;gap:12px;">
                ''' + status + '''
                <button onclick="publishArticle(\'''' + a["id"] + '''\')" style="padding:8px 20px;background:#48BB78;color:white;border:none;border-radius:8px;font-size:14px;cursor:pointer;">发布到草稿箱</button>
            </div>
        </div>'''

    return '''<!DOCTYPE html>
<html lang="zh-CN">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width,initial-scale=1.0">
<title>工程人的智库 - 文章管理</title>
<style>
*{margin:0;padding:0;box-sizing:border-box;}
body{background:#F7FAFC;font-family:-apple-system,BlinkMacSystemFont,'Helvetica Neue','PingFang SC','Microsoft YaHei',sans-serif;min-height:100vh;}
.header{background:linear-gradient(135deg,#2B6CB0,#2C5282);color:white;padding:32px 20px;text-align:center;}
.header h1{font-size:28px;font-weight:700;margin-bottom:8px;}
.header p{opacity:0.85;font-size:15px;}
.container{max-width:900px;margin:24px auto;padding:0 16px;}
.section-title{font-size:18px;font-weight:600;color:#2D3748;margin:24px 0 16px;padding-left:12px;border-left:4px solid #48BB78;}
.toolbar{display:flex;gap:12px;margin-bottom:16px;flex-wrap:wrap;}
.btn{padding:10px 20px;border:none;border-radius:8px;font-size:14px;cursor:pointer;font-weight:500;}
.btn-primary{background:#2B6CB0;color:white;}
.btn-success{background:#48BB78;color:white;}
.btn-outline{background:white;color:#2D3748;border:1px solid #CBD5E0;}
.modal{display:none;position:fixed;top:0;left:0;width:100%;height:100%;background:rgba(0,0,0,0.5);z-index:100;align-items:center;justify-content:center;}
.modal.active{display:flex;}
.modal-box{background:white;border-radius:16px;padding:32px;max-width:600px;width:90%;max-height:80vh;overflow-y:auto;}
.modal-box h2{margin-bottom:20px;font-size:20px;color:#1A202C;}
.modal-box textarea{width:100%;height:400px;border:1px solid #E2E8F0;border-radius:8px;padding:16px;font-size:14px;font-family:monospace;resize:vertical;}
.modal-box input{width:100%;border:1px solid #E2E8F0;border-radius:8px;padding:10px 16px;font-size:14px;margin-bottom:12px;}
.modal-actions{display:flex;gap:12px;margin-top:16px;justify-content:flex-end;}
#result{padding:12px 16px;border-radius:8px;margin-top:12px;display:none;font-size:14px;}
#result.success{display:block;background:#F0FFF4;color:#276749;border:1px solid #C6F6D5;}
#result.error{display:block;background:#FFF5F5;color:#C53030;border:1px solid #FED7D7;}
.stats{display:flex;gap:16px;margin:16px 0;}
.stat-card{flex:1;background:white;border-radius:12px;padding:20px;text-align:center;border:1px solid #E2E8F0;}
.stat-card .num{font-size:32px;font-weight:700;color:#2B6CB0;}
.stat-card .label{font-size:13px;color:#A0AEC0;margin-top:4px;}
</style>
</head>
<body>
<div class="header">
    <h1>🏗️ 工程人的智库</h1>
    <p>微信公众号文章管理中心</p>
</div>
<div class="container">
    <div class="stats">
        <div class="stat-card"><div class="num">''' + str(len(articles)) + '''</div><div class="label">文章总数</div></div>
        <div class="stat-card"><div class="num">''' + str(len(log)) + '''</div><div class="label">已发布</div></div>
        <div class="stat-card"><div class="num">''' + str(len(articles) - len(log)) + '''</div><div class="label">待发布</div></div>
    </div>
    <div class="toolbar">
        <button class="btn btn-primary" onclick="showUpload()">📤 上传新文章</button>
        <button class="btn btn-success" onclick="publishAll()">🚀 一键全部发布</button>
        <button class="btn btn-outline" onclick="batchUpload()">📁 批量上传(MD)</button>
        <input type="file" id="batchInput" multiple accept=".md" style="display:none;" onchange="handleBatch(this.files)">
    </div>
    <div class="section-title">📋 文章列表</div>
    ''' + art_html + '''
    <div id="result"></div>
</div>

<!-- 上传弹窗 -->
<div class="modal" id="uploadModal">
<div class="modal-box">
    <h2>📤 上传新文章</h2>
    <input id="articleTitle" placeholder="文章标题">
    <textarea id="articleContent" placeholder="粘贴 Markdown 内容..."></textarea>
    <div class="modal-actions">
        <button class="btn btn-outline" onclick="closeModal('uploadModal')">取消</button>
        <button class="btn btn-primary" onclick="uploadArticle()">保存</button>
    </div>
</div>
</div>

<script>
function showUpload(){document.getElementById('uploadModal').classList.add('active');}
function closeModal(id){document.getElementById(id).classList.remove('active');}

function uploadArticle(){
    var title=document.getElementById('articleTitle').value.trim();
    var content=document.getElementById('articleContent').value.trim();
    if(!title||!content){showResult('请填写标题和内容','error');return;}
    var body=JSON.stringify({title:title,content:content});
    fetch('/api/upload',{method:'POST',headers:{'Content-Type':'application/json'},body:body})
    .then(r=>r.json()).then(d=>{
        if(d.ok){showResult('文章已保存: '+d.file,'success');closeModal('uploadModal');setTimeout(()=>location.reload(),1000);}
        else showResult('保存失败: '+d.error,'error');
    }).catch(e=>showResult('网络错误: '+e,'error'));
}

function publishArticle(fileId){
    if(!confirm('确认发布这篇文章到草稿箱？'))return;
    showResult('正在发布...','');
    var body=JSON.stringify({file:fileId});
    fetch('/api/publish',{method:'POST',headers:{'Content-Type':'application/json'},body:body})
    .then(r=>r.json()).then(d=>{
        if(d.ok)showResult('发布成功！media_id: '+d.media_id,'success');
        else showResult('发布失败: '+d.error,'error');
    }).catch(e=>showResult('网络错误: '+e,'error'));
}

function publishAll(){
    if(!confirm('确认发布全部未发布的文章？'))return;
    showResult('正在批量发布...','');
    fetch('/api/publish_all',{method:'POST'})
    .then(r=>r.json()).then(d=>{
        showResult(d.ok?'全部发布成功！成功'+d.success+'篇，失败'+d.fail+'篇':'发布失败: '+d.error,
            d.ok?'success':'error');
    }).catch(e=>showResult('网络错误: '+e,'error'));
}

function batchUpload(){document.getElementById('batchInput').click();}

function handleBatch(files){
    var fd=new FormData();
    for(var i=0;i<files.length;i++)fd.append('files',files[i]);
    showResult('正在上传 '+files.length+' 个文件...','');
    fetch('/api/batch_upload',{method:'POST',body:fd})
    .then(r=>r.json()).then(d=>{
        if(d.ok){showResult('上传成功！共'+d.count+'个文件','success');setTimeout(()=>location.reload(),1000);}
        else showResult('上传失败: '+d.error,'error');
    }).catch(e=>showResult('网络错误: '+e,'error'));
}

function showResult(msg,type){
    var el=document.getElementById('result');
    el.textContent=msg;
    el.className=type;
}
</script>
</body>
</html>'''

# ==================== HTTP Handler ====================
class RequestHandler(BaseHTTPRequestHandler):
    def do_GET(self):
        if self.path == "/" or self.path == "/index.html":
            self._html(page_index())
        elif self.path == "/api/status":
            self._json({"status": "ok", "time": time.strftime("%Y-%m-%d %H:%M:%S")})
        elif self.path.startswith("/api/article/"):
            fid = unquote(self.path[13:])
            fp = os.path.join(ARTICLE_DIR, fid)
            if os.path.exists(fp):
                with open(fp, "r", encoding="utf-8") as f:
                    self._json({"title": fid.replace(".md", ""), "content": f.read()})
            else:
                self._json({"error": "not found"})
        elif self.path == "/api/articles":
            self._json({"articles": list_articles(), "log": load_publish_log()})
        else:
            self._html("404 Not Found", 404)

    def _parse_body(self, body):
        """解析 JSON 请求体，空 body 时返回明确错误"""
        if not body or not body.strip():
            raise ValueError("请求体为空，请提供有效的 JSON 数据")
        return json.loads(body.decode("utf-8"))

    def do_POST(self):
        length = int(self.headers.get("Content-Length", 0))
        body = self.rfile.read(length) if length else b""

        if self.path == "/api/upload":
            try:
                d = self._parse_body(body)
                title = d.get("title", "untitled")
                content = d.get("content", "")
                fn = str(int(time.time())) + "_" + title[:30].replace("/", "-").replace("\\", "-").replace(" ", "_") + ".md"
                fp = os.path.join(ARTICLE_DIR, fn)
                with open(fp, "w", encoding="utf-8") as f:
                    f.write("---\ntitle: " + title + "\n---\n\n" + content)
                self._json({"ok": True, "file": fn})
            except Exception as e:
                self._json({"ok": False, "error": str(e)})

        elif self.path == "/api/publish":
            try:
                d = self._parse_body(body)
                result = publish_article(d["file"])
                self._json({"ok": True, "media_id": result["media_id"], "title": result["title"]})
            except Exception as e:
                self._json({"ok": False, "error": str(e)})

        elif self.path == "/api/publish_ext":
            # 外部多账号发布接口（gzh-helper/gzh-everyday 调用）
            try:
                d = self._parse_body(body)
                account_key = d.get("account", "default")  # helper / everyday / default
                title = d.get("title", "")
                content = d.get("content", "")
                result = publish_article_ext(account_key, title, content)
                self._json({"ok": True, "media_id": result["media_id"], "title": result["title"], "account": result["account"]})
            except Exception as e:
                self._json({"ok": False, "error": str(e)})

        elif self.path == "/api/publish_all":
            try:
                articles = list_articles()
                log = load_publish_log()
                ok = fail = 0
                for a in articles:
                    if a["id"] not in log:
                        try:
                            publish_article(a["id"])
                            ok += 1
                            time.sleep(2)
                        except Exception as e:
                            fail += 1
                self._json({"ok": True, "success": ok, "fail": fail})
            except Exception as e:
                self._json({"ok": False, "error": str(e)})

        elif self.path == "/api/batch_upload":
            import cgi, tempfile
            try:
                ctype = self.headers.get("Content-Type", "")
                if "multipart/form-data" in ctype:
                    boundary = ctype.split("boundary=")[-1].strip()
                    parts = body.split(boundary.encode())
                    count = 0
                    for part in parts:
                        if b"filename=" in part and b".md" in part:
                            # Extract filename
                            fn_match = re.search(rb'filename="([^"]+)"', part)
                            if fn_match:
                                fn = fn_match.group(1).decode("utf-8")
                                # Extract content
                                content_match = re.search(rb'\r\n\r\n(.+?)\r\n--', part, re.DOTALL)
                                if content_match:
                                    content = content_match.group(1).decode("utf-8")
                                    fp = os.path.join(ARTICLE_DIR, fn)
                                    with open(fp, "w", encoding="utf-8") as f:
                                        f.write(content)
                                    count += 1
                    self._json({"ok": True, "count": count})
                else:
                    self._json({"ok": False, "error": "invalid content type"})
            except Exception as e:
                self._json({"ok": False, "error": str(e)})

        else:
            self._json({"error": "unknown endpoint"})

    def do_OPTIONS(self):
        self.send_response(200)
        self.send_header("Access-Control-Allow-Origin", "*")
        self.send_header("Access-Control-Allow-Methods", "GET,POST,OPTIONS")
        self.send_header("Access-Control-Allow-Headers", "Content-Type")
        self.end_headers()

    def _json(self, data, code=200):
        body = json.dumps(data, ensure_ascii=False).encode("utf-8")
        self.send_response(code)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Access-Control-Allow-Origin", "*")
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def _html(self, html, code=200):
        body = html.encode("utf-8")
        self.send_response(code)
        self.send_header("Content-Type", "text/html; charset=utf-8")
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def log_message(self, fmt, *args):
        print("[%s] %s" % (time.strftime("%H:%M:%S"), self.path))

# ==================== 启动 ====================
if __name__ == "__main__":
    # 预创建 articles 目录
    os.makedirs(ARTICLE_DIR, exist_ok=True)

    # 内置5篇验证文章
    builtin = {
        "001_AI整理30年工程经验.md": """---
title: 一个建造师30年的工程经验，被AI整理成了143张知识卡片
---
我干了30年工程，从基层技术员做到项目经理，经手过的项目大大小小不下百个。

这些年积攒的资料——施工方案、技术交底、质量检查记录、事故分析报告——堆满了好几个书架。每次想找个参考，都得翻半天。

今年，我做了一个决定：把这些经验全部数字化。

## 143张卡片，覆盖工程全流程

我用IMA知识库系统，把30年的工程经验整理成了143张技能卡片。

- 施工技术（混凝土、钢筋、模板、防水）
- 质量管理（检查要点、通病防治、验收标准）
- 安全管理（安全规程、应急预案、事故案例）
- 项目管理（进度控制、成本管理、合同管理）
- 资料管理（竣工资料、签证变更、档案归档）

每张卡片都是一个独立的知识单元，可以在手机上随时查阅。

## 为什么要做这件事？

说实话，不是为了炫技。

我见过太多年轻工程师，理论知识不错，但一到现场就懵。原因很简单——书本上教的和实际做的，差距太大了。

学校教你混凝土强度等级有C15到C80，但不会告诉你夏天浇筑混凝土要注意什么。书本上有钢筋绑扎的示意图，但不会提醒你梁柱节点处的钢筋密得插不进振捣棒怎么办。

这些经验，要么靠老师傅手把手教，要么靠自己踩坑。

我想做的，就是把这两条路之外，再开一条——用AI把经验整理成随时可查的知识库。

## AI怎么整理工程经验？

整个过程分三步：

### 第一步：资料数字化

把纸质资料扫描成PDF，再用MarkItDown转成Markdown格式。这一步主要是体力活，但AI帮了大忙——OCR识别准确率比几年前高了太多。

### 第二步：知识提取

用AI从文档中提取关键知识点，按照"问题-原因-对策"的结构整理成卡片。

### 第三步：结构化存储

把卡片按专业分类，存入IMA知识库。支持关键词搜索，在工地上遇到问题，掏出手机一搜就能找到答案。

## 给同行的建议

如果你也想整理自己的工程经验，我建议从这几个方面入手：

1. **先整理最常用的**——不要试图一次性把所有资料都数字化
2. **用"问题导向"组织内容**——按实际工作中遇到的问题来组织
3. **保持更新**——工程技术和规范在持续更新，知识库也要跟着更新
4. **善用AI工具**——AI不是要替代你的经验，而是帮你更好地组织和检索经验

30年的经验值多少钱？不好说。但如果这些经验能帮到更多工程人，那它的价值就远不止于此。

---

*如果你也想搭建自己的工程知识库，欢迎在公众号后台留言交流。*""",

        "002_工地安全管理痛点.md": """---
title: 工地安全管理痛点：那些年我们踩过的坑
---
做了这么多年工程，要说哪个环节最让人提心吊胆，不是质量、不是进度、不是成本——是安全。

今天把这些年安全管理中遇到的痛点总结一下。

## 痛点一：安全教育流于形式

三级安全教育，大家都在做。但实际效果如何？

很多工地的入场安全教育就是放个视频、签个字、拍张照。

**我的做法**：

- 每月组织一次专项安全培训
- 培训后现场考核，不通过的不能上岗
- 把典型事故案例做成展板

## 痛点二：安全检查走马观花

架子工的安全带挂了没有？塔吊的限位器灵不灵？临边防护牢不牢？

**我的做法**：

- 制定检查清单（Checklist），逐项打勾
- 重点检查"三宝四口五临边"
- 对高危作业实行旁站监督

## 痛点三：工人安全意识薄弱

很多工人觉得安全防护"碍事"——安全帽闷热、安全带束缚。

**我的做法**：

- 抓典型、树标杆
- 让安全做得好的老工人带新工人
- 把安全与绩效挂钩

## 写在最后

安全管理没有捷径，靠的是细心、耐心和恒心。与其事后追悔，不如事前预防。

---

*工程安全无小事，你觉得工地安全管理最大的难题是什么？*""",

        "003_施工组织设计指南.md": """---
title: 项目经理必备：一份超实用的施工组织设计编制指南
---
施工组织设计，每个工程项目都绕不开。

今天系统梳理一下施工组织设计的编制要点，建议收藏。

## 施工组织设计的三个层次

| 层次 | 适用范围 | 编制要求 |
|------|---------|---------|
| 施工组织总设计 | 大型项目、群体工程 | 全面、系统 |
| 单位工程施工组织设计 | 单位工程 | 针对性强 |
| 施工方案 | 分部分项工程 | 可操作、可执行 |

## 核心章节怎么写？

### 一、施工部署
回答"怎么干"的问题。包括施工总体安排、施工流程、施工分区、资源配置计划。

### 二、施工进度计划
关键线路要标注清楚，要考虑季节性因素，资源需求要均衡。

### 三、施工平面布置
塔吊覆盖范围、材料堆放位置、施工道路、临时设施布局。

### 四、主要施工方案
每个分部工程都要有针对性方案。

## 一份好的施组长什么样？

用三个词概括：**实用、可操作、有针对性**。

---

*你的施工组织设计是怎么编的？欢迎交流。*""",

        "004_混凝土施工全攻略.md": """---
title: 混凝土施工全攻略：从配合比到养护的实战经验
---
混凝土，建筑工程最基础的材料，也是最容易被忽视的。

## 一、配合比：不是实验室的事

| 因素 | 调整方向 |
|------|---------|
| 砂含水率 | 每天测定，调整用水量和砂用量 |
| 气温变化 | 夏季适当提高坍落度，冬季适当降低 |
| 运输距离 | 远距离运输适当提高坍落度 |

切记：不要在施工现场私自加水！

## 二、运输：时间就是质量

- 普通混凝土：出料到浇筑不超过2小时
- 夏季高温时：不超过1.5小时
- 坍落度偏差超过正负30mm，直接退场

## 三、浇筑：分层分段是关键

振捣要点："快插慢拔"，振捣时间以混凝土表面泛浆、不冒气泡为准。

## 四、养护：三分浇七分养

养护不到位，强度能降低30%以上。

- 普通硅酸盐水泥：不少于7天
- 矿渣、火山灰水泥：不少于14天

---

*混凝土施工看似简单，细节决定成败。*""",

        "005_工程签证索赔实战.md": """---
title: 工程签证索赔实战：从3万到300万的进阶之路
---
做工程的都知道，签合同是赚预期的钱，签证索赔才是赚"额外"的钱。

## 签证和索赔不是一回事

| 对比项 | 工程签证 | 工程索赔 |
|--------|---------|---------|
| 性质 | 双方确认的事实变更 | 一方主张的权利要求 |
| 时机 | 事前或事中 | 事件发生后 |
| 难度 | 相对容易 | 较难 |

## 签证实战四步法

1. **养成"留痕"习惯**——施工日志、会议纪要、影像资料
2. **签证时机很重要**——趁早签，别等结算
3. **签证单怎么写**——事由、内容、依据、费用、工期
4. **跟进催办**——3天问进度，逾期发催办函

## 索赔的"黄金28天"

FIDIC合同规定事件发生后28天内提交索赔通知。错过时效，即使有理有据也可能丧失索赔权利。

## 三条黄金法则

1. **合同是根本**
2. **证据是命脉**
3. **时机是关键**

---

*你在项目上做过最成功的签证索赔是多少钱？*"""
    }

    count = 0
    for fn, content in builtin.items():
        fp = os.path.join(ARTICLE_DIR, fn)
        if not os.path.exists(fp):
            with open(fp, "w", encoding="utf-8") as f:
                f.write(content)
            count += 1

    if count > 0:
        print("[OK] 已内置 %d 篇示例文章到 articles/ 目录" % count)

    print("=" * 50)
    print("  工程人的智库 - 微信公众号中转服务")
    print("  访问地址: http://%s:%d" % (socket.gethostname(), SERVER_PORT))
    print("  外网访问: http://119.29.168.239:%d" % SERVER_PORT)
    print("=" * 50)

    srv = HTTPServer((SERVER_HOST, SERVER_PORT), RequestHandler)
    try:
        srv.serve_forever()
    except KeyboardInterrupt:
        print("\n服务已停止")
