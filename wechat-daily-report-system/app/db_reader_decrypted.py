"""从 WeChatDataAnalysis 解密后的明文数据库直接读取消息。自动检测 WCDA 解密输出目录。"""
import sqlite3, hashlib, os, sys
from datetime import datetime

def _find_db_dir():
    base = os.path.expandvars(r'%APPDATA%\wechat-data-analysis-desktop\output\databases')
    if not os.path.isdir(base):
        raise RuntimeError(f"WCDA 数据库目录不存在:\n  {base}\n请先启动 WeChatDataAnalysis 并完成解密（点「开始检测」）")
    for entry in os.listdir(base):
        candidate = os.path.join(base, entry)
        if os.path.isdir(candidate) and os.path.exists(os.path.join(candidate, 'message_0.db')):
            return candidate
    raise RuntimeError(f"在 {base} 下找不到包含 message_0.db 的子目录\n请确认 WeChatDataAnalysis 已完成解密")

DB_DIR = _find_db_dir()
MESSAGE_DB = os.path.join(DB_DIR, 'message_0.db')
CONTACT_DB = os.path.join(DB_DIR, 'contact.db')
sys.stdout.reconfigure(encoding='utf-8')

def _find_chatroom(con, name):
    for sql, args in (
        ("SELECT username FROM contact WHERE username LIKE '%@chatroom' AND (nick_name=? OR remark=?)", (name, name)),
        ("SELECT username FROM contact WHERE username LIKE '%@chatroom' AND nick_name LIKE ?", (f"%{name.strip()}%",)),
    ):
        row = con.execute(sql, args).fetchone()
        if row: return row[0]
    return None

def _msg_table(username): return "Msg_" + hashlib.md5(username.encode()).hexdigest()

def get_recent(group_name, since_hours=24):
    until = int(datetime.now().timestamp())
    since = until - since_hours * 3600
    con_c = sqlite3.connect(CONTACT_DB)
    chatroom = _find_chatroom(con_c, group_name)
    if not chatroom:
        con_c.close()
        raise RuntimeError(f"找不到群「{group_name}」")
    name_map = {u: (r or n or u) for u, n, r in con_c.execute("SELECT username, nick_name, remark FROM contact")}
    con_c.close()
    con_m = sqlite3.connect(MESSAGE_DB)
    table = _msg_table(chatroom)
    if not con_m.execute("SELECT 1 FROM sqlite_master WHERE type='table' AND name=?", (table,)).fetchone():
        con_m.close()
        raise RuntimeError(f"消息库中无表 {table}")
    id2wxid = {rid: u for rid, u in con_m.execute("SELECT rowid, user_name FROM Name2Id")}
    rows = con_m.execute(f'SELECT create_time, real_sender_id, message_content FROM "{table}" WHERE (local_type & 4294967295)=1 AND create_time BETWEEN ? AND ? ORDER BY create_time ASC', (since, until)).fetchall()
    con_m.close()
    messages = []
    for ct, sid, content in rows:
        if not content: continue
        if isinstance(content, bytes):
            try: content = content.decode('utf-8')
            except: continue
        if not content.strip(): continue
        wxid = id2wxid.get(sid, "")
        if wxid and content.startswith(wxid + ":"):
            content = content[len(wxid) + 1:].lstrip("\r\n")
        else:
            head, sep, tail = content.partition("\n")
            if sep and head.endswith(":") and ("@" in head or "_" in head): content = tail
        content = "".join(ch for ch in content if ch == "\n" or ch >= " ").strip()
        if not content: continue
        messages.append({"sender": name_map.get(wxid, wxid or "?"), "content": content, "time": datetime.fromtimestamp(ct).strftime("%H:%M")})
    return messages

def list_groups():
    con = sqlite3.connect(CONTACT_DB)
    rows = con.execute("SELECT nick_name FROM contact WHERE username LIKE '%@chatroom' ORDER BY nick_name").fetchall()
    con.close()
    return [r[0] for r in rows if r[0]]
