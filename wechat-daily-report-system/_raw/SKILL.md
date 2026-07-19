---
name: wechat-summarizer
description: 微信每日群聊总结工具。读取本地加密数据库，用 AI 生成结构化摘要。触发词：群聊总结、微信总结、今天的群消息、看看群里说了什么、加一个群、定时任务、修改总结时间、配置微信总结。
---

# 微信每日群聊总结工具

你是用户的 AI 助手。帮用户从零搭建一套微信群聊日报系统。

## 系统架构

```
微信 PC 版 (Weixin.exe) ← 用户保持登录
    ↓
WeChatDataAnalysis（解密微信 DB → 明文 SQLite）
    ↓
db_reader_decrypted.py → summarizer.py (DeepSeek AI)
    ↓
report_builder.py (HTML 日报) + feishu_pusher.py (飞书)
```

**核心入口**：`daily.py` — 所有操作通过这一个文件完成。

## 部署流程

### 阶段 0：环境检查

```bash
python --version  # 需要 3.10+
```

如果没有 → 让用户去 https://www.python.org/downloads/ 下载，**必须勾选 Add Python to PATH**。

确认是 Windows（vault.py 依赖 Windows DPAPI）。

### 阶段 1：用户准备（需要用户自己做的三件事）

告诉用户：

> 在开始之前，请准备好以下三样东西：
>
> ① **安装 WeChatDataAnalysis**
>    下载：https://github.com/LifeArchiveProject/WeChatDataAnalysis/releases/latest
>    选 Setup.exe，一路下一步安装。
>
> ② **注册 DeepSeek 并充值**
>    打开 https://platform.deepseek.com 注册 → 创建 API Key → 充值 10 元。
>    把 API Key（sk-开头的那串）发给我。
>
> ③ **保持微信 PC 版登录**
>    目标群聊需要在左侧会话列表里能看到。

等用户完成后再继续。

### 阶段 2：创建项目文件

项目路径：`C:\Users\<用户名>\wechat-daily-summary\`

创建以下文件（源码见附录）：

| 文件 | 用途 |
|------|------|
| `daily.py` | ★ 统一入口 |
| `db_reader_decrypted.py` | 数据库读取（自动检测 WXID） |
| `summarizer.py` | DeepSeek AI 摘要 |
| `report_builder.py` | HTML 日报 |
| `feishu_pusher.py` | 飞书推送 |
| `vault.py` | DPAPI 加密 |
| `config.json` | 配置模板 |
| `requirements.txt` | 依赖 |
| `.gitignore` | 防泄露 |

### 阶段 3：安装依赖 + 配置密钥

```bash
cd C:\Users\<用户名>\wechat-daily-summary
pip install requests
python vault.py seal deepseek_api_key sk-用户给你的key
python vault.py reveal deepseek_api_key  # 验证
```

### 阶段 4：WCDA 首次解密（用户操作，关键步骤）

告诉用户：

> 请完成以下操作：
> 1. 确保微信已登录
> 2. 双击 WeChatDataAnalysis 图标
> 3. 点「开始检测」，等进度条走完（1-2分钟）
> 4. 不要关闭 WCDA
> 5. 完成后告诉我

用户确认后验证：

```bash
python -c "from db_reader_decrypted import DB_DIR; print(DB_DIR)"
```

### 阶段 5：配置群聊

```bash
python daily.py groups  # 列出所有群聊
```

让用户选要监控的群，更新 `config.json` 的 `target_groups`。

**关键**：群名必须和 `daily.py groups` 输出的一字不差（含 emoji）。

### 阶段 6：测试

```bash
python daily.py test   # 连通性测试
python daily.py run    # 完整生成
```

预期输出四步全绿，HTML 日报生成在桌面 `微信日报-成长版` 文件夹。

### 阶段 7：定时任务（需管理员权限）

```bash
python daily.py setup
```

验证：`schtasks /Query /TN WeChatDailySummary`

> 🔴 **定时任务直接调 Python，绝不经过 .bat。** 中文 Windows 下 bat 编码必然乱码。

### 阶段 8：交付

告诉用户：

> ✅ 部署完成。
> **每天只需**：保持微信登录，WCDA 保持运行。
> **查看日报**：桌面 → 微信日报-成长版 → 浏览器打开 HTML。
> **出问题**：`python daily.py status`

---

## 常见失败处理

| 现象 | 原因 | 处理 |
|------|------|------|
| 解密数据库不存在 | WCDA 没解密 | 让用户打开 WCDA 点「开始检测」 |
| 找不到群 XXX | 群名不匹配 | `python daily.py groups` 复制正确名称 |
| WCDA 后端无响应 | sidecar 崩溃 | `taskkill /F /IM wechat-backend.exe` + 重启 WCDA |
| API 调用失败 | 余额不足/Key 错 | 查余额、`python vault.py reveal` 核实 |
| 定时任务没执行 | 电脑休眠/没管理员权限 | 关休眠、以管理员重装 |

---

## 踩坑教训（不要重犯）

1. **不要自己写微信 DB 解密** — 微信用魔改 WCDB，不是标准 SQLCipher。即使拿到 key 也解不开。WCDA 是唯一验证过的方案。
2. **不要用 .bat 做自动化** — 中文 Windows GBK/UTF-8 冲突，定时任务直接调 `python daily.py run`。
3. **不要假设 WCDA 能自愈** — sidecar 崩溃后不会自动恢复。`daily.py` 内置了检测 DB mtime + 杀进程重启的逻辑。
4. **不要只检查 /api/health** — WCDA 后端健康不代表 sidecar 活着。必须同时检查解密 DB 的修改时间。
5. **多开微信会让一切失效** — 所有内存扫描方案都要收敛到一个进程。

---

## 附录：源文件

> 每个文件必须原样创建。路径已内置自动检测，无需手动适配。

### requirements.txt
```
requests
```

### .gitignore
```
config.json
vault.json
*.key
*.bin
output/
```

### config.json（模板）
```json
{
  "target_groups": ["群名1", "群名2"],
  "output_dir": "C:\\wechat-daily-summary\\output",
  "deepseek_api_key": "!vault:deepseek_api_key",
  "deepseek_base_url": "https://api.deepseek.com",
  "lookback_hours": 24,
  "max_messages_per_group": 500,
  "schedule_time": "23:00",
  "important_member": "树林",
  "feishu_webhook": "",
  "desktop_dir": "C:\\Users\\<username>\\Desktop\\微信日报-成长版"
}
```

### vault.py
```python
"""
Windows DPAPI Vault — 敏感信息加密存储
用 Windows 原生 CryptProtectData / CryptUnprotectData 加密，
密钥绑定当前用户+本机。无需额外依赖，纯 ctypes 调用。
"""
import ctypes, json, os
from ctypes import wintypes

crypt32 = ctypes.windll.crypt32
kernel32 = ctypes.windll.kernel32
CRYPTPROTECT_UI_FORBIDDEN = 0x1

class DATA_BLOB(ctypes.Structure):
    _fields_ = [("cbData", wintypes.DWORD), ("pbData", ctypes.POINTER(ctypes.c_ubyte))]

def _protect(plaintext: bytes) -> bytes:
    data_in = DATA_BLOB(len(plaintext), ctypes.cast(ctypes.create_string_buffer(plaintext, len(plaintext)), ctypes.POINTER(ctypes.c_ubyte)))
    data_out = DATA_BLOB()
    if not crypt32.CryptProtectData(ctypes.byref(data_in), "wechat-daily-summary", None, None, None, CRYPTPROTECT_UI_FORBIDDEN, ctypes.byref(data_out)):
        raise OSError("CryptProtectData failed")
    result = ctypes.string_at(data_out.pbData, data_out.cbData)
    kernel32.LocalFree(data_out.pbData)
    return result

def _unprotect(encrypted: bytes) -> bytes:
    data_in = DATA_BLOB(len(encrypted), ctypes.cast(ctypes.create_string_buffer(encrypted, len(encrypted)), ctypes.POINTER(ctypes.c_ubyte)))
    data_out = DATA_BLOB()
    if not crypt32.CryptUnprotectData(ctypes.byref(data_in), None, None, None, None, CRYPTPROTECT_UI_FORBIDDEN, ctypes.byref(data_out)):
        raise OSError("CryptUnprotectData failed — 可能换了电脑或用户")
    result = ctypes.string_at(data_out.pbData, data_out.cbData)
    kernel32.LocalFree(data_out.pbData)
    return result

def seal(key: str, value: str, vault_path: str = "vault.json") -> None:
    vault = {}
    if os.path.exists(vault_path):
        with open(vault_path, "r", encoding="utf-8") as f: vault = json.load(f)
    encrypted = _protect(value.encode("utf-8"))
    vault[key] = encrypted.hex()
    with open(vault_path, "w", encoding="utf-8") as f: json.dump(vault, f, indent=2)
    print(f"[OK] '{key}' encrypted -> {vault_path}")

def reveal(key: str, vault_path: str = "vault.json") -> str:
    if not os.path.exists(vault_path): raise FileNotFoundError(f"Vault file not found: {vault_path}")
    with open(vault_path, "r", encoding="utf-8") as f: vault = json.load(f)
    if key not in vault: raise KeyError(f"Key '{key}' not found in vault")
    return _unprotect(bytes.fromhex(vault[key])).decode("utf-8")

def load_config_with_vault(config_path: str = "config.json", vault_path: str = "vault.json") -> dict:
    with open(config_path, "r", encoding="utf-8") as f: config = json.load(f)
    for k, v in config.items():
        if isinstance(v, str) and v.startswith("!vault:"): config[k] = reveal(v[7:], vault_path)
    return config

if __name__ == "__main__":
    import sys
    if len(sys.argv) >= 3 and sys.argv[1] == "seal": seal(sys.argv[2], sys.argv[3])
    elif len(sys.argv) >= 2 and sys.argv[1] == "reveal": print(reveal(sys.argv[2]))
    else: print("Usage: python vault.py seal <key> <value>\n       python vault.py reveal <key>")
```

### db_reader_decrypted.py
```python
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
```

### summarizer.py
```python
"""AI 摘要生成器 - DeepSeek API · 13 板块日报"""
import json, os, sys, requests, time
from datetime import datetime

sys.stdout.reconfigure(encoding="utf-8")

SYSTEM_PROMPT = """你是一位专业的微信群聊日报编辑。根据微信群一天的聊天记录，生成日报。严格按照以下 13 个板块输出：

## 今日核心结论
用一句话概括今天群聊最重要的价值。

## 今日总览
核心数据：总消息数、活跃人数、核心话题数、高价值信息比例、值得追踪事项数。

## 高价值内容
筛选精华，分类整理：
- 工具信息：推荐了什么工具？怎么用？多少钱？
- 方法论：分享了什么方法？步骤是什么？
- 机会线索：出现了什么赚钱/落地机会？
- 避坑提醒：有什么需要注意的风险？
- 优秀表达：谁说了一句特别精彩的话？
每条格式：**原始观点** → 简要解释 → 对我有什么用

## 工具与资源
用表格列出今天群内提到的所有工具。每条必须包含：
- **工具名** | **用途** | **推荐人** | **费用** | **备注**
如果群内没有提到工具，写"今日无工具推荐"。

## 机会线索
今天出现了哪些值得深挖的方向？可转化为什么行动？

## 风险与避坑
群内提到的坑、风险、需要避免的事。

## 今日关键词
列出 5-10 个高频关键词，每个给一句解释它在群内的讨论含义。

## 今日贡献者
列出今天高价值发言的成员：提供资源者、解答问题者、提出关键问题者。

## 待办与跟进
群内提到的待跟进事项、承诺要完成的任务。

## 个人成长建议
- 今天最值得学习的内容 / 最值得避开的噪音 / 可以产出的作品/行动 / 可以提炼的方法论

## 树林观点
单独摘录"树林"今天的重要发言和核心观点。

## 今日金句
摘录今天最精彩的一句话。

## 总总结
一段话（不超过 150 字）总结今天群聊对用户个人成长的最终价值。

写作要求：Markdown 格式，语言精炼，不编造。无内容的板块写"今日无"。保留发言者名字，加粗显示。忽略纯粹打招呼、表情包、无意义附和。"""

def build_summary_prompt(group_name, messages, important_member="树林"):
    today = datetime.now().strftime("%Y年%m月%d日")
    if not messages: return None, "该群今日无消息"
    lines = []
    for msg in messages:
        sender = msg.get("sender", "未知")
        content = msg.get("content", msg.get("text", ""))
        if content and len(content.strip()) > 1: lines.append(f"[{sender}] {content.strip()}")
    if not lines: return None, "该群今日无有效消息"
    MAX_CHARS = 50000
    forest_msgs, mention_forest, other_msgs = [], [], []
    for line in lines:
        if important_member in line.split("]")[0] if "]" in line else False: forest_msgs.append(line)
        elif important_member in line: mention_forest.append(line)
        else: other_msgs.append(line)
    selected = forest_msgs + mention_forest
    remaining = MAX_CHARS - sum(len(s) for s in selected)
    for line in other_msgs:
        if remaining <= 0: break
        if len(line) <= remaining:
            selected.append(line); remaining -= len(line)
        else:
            selected.append(line[:remaining] + "..."); break
    conversation = "\n".join(selected)
    total_senders = len(set(m.get("sender", "未知") for m in messages))
    forest_count = sum(1 for m in messages if important_member in m.get("sender", ""))
    prompt = f"""以下是微信群「{group_name}」在 {today} 的聊天记录。共 {len(messages)} 条消息，{total_senders} 人参与，其中"{important_member}"发言 {forest_count} 条。

聊天记录格式：[发送者] 消息内容

---
{conversation}
---

请根据上述聊天记录，按照系统提示的 13 个板块格式生成今日群聊日报。注意：无内容的板块写"今日无"。仅使用提供的聊天记录，不要编造。"""
    return prompt, None

def summarize_with_deepseek(prompt, config):
    api_key = config.get("deepseek_api_key", "") or os.environ.get("ANTHROPIC_AUTH_TOKEN", "")
    if not api_key:
        settings_path = os.path.expanduser("~/.claude/settings.json")
        if os.path.exists(settings_path):
            try:
                cc = json.load(open(settings_path, "r", encoding="utf-8"))
                api_key = cc.get("env", {}).get("ANTHROPIC_AUTH_TOKEN", "")
            except: pass
    base_url = config.get("deepseek_base_url", "https://api.deepseek.com").rstrip("/")
    headers = {"Authorization": f"Bearer {api_key}", "Content-Type": "application/json"}
    payload = {"model": config.get("model", "deepseek-chat"), "messages": [{"role": "system", "content": SYSTEM_PROMPT}, {"role": "user", "content": prompt}], "temperature": 0.7, "max_tokens": 8192}
    try:
        resp = requests.post(f"{base_url}/v1/chat/completions", headers=headers, json=payload, timeout=120)
        data = resp.json()
        if "choices" in data: return data["choices"][0]["message"]["content"]
        return f"[AI失败: {data.get('error', {}).get('message', str(data))}]"
    except Exception as e: return f"[AI失败: {e}]"

def summarize_with_retry(prompt, config, max_retries=3):
    for attempt in range(max_retries):
        print(f"  -> AI ({attempt+1}/{max_retries})...")
        result = summarize_with_deepseek(prompt, config)
        if not result.startswith("[AI失败"): return result
        if attempt < max_retries - 1: time.sleep((attempt + 1) * 5)
    return result
```

### report_builder.py
```python
"""日报 HTML 生成器 — 微信绿主题 · 米白纸感 · 暖金强调"""
import os, re
from datetime import datetime

def parse_sections(md):
    secs, order = {}, []
    cur_name, cur_lines = "_top", []
    for line in md.split('\n'):
        line = line.rstrip()
        if line.startswith('## ') or line.startswith('# '):
            if cur_lines: secs[cur_name] = '\n'.join(cur_lines)
            cur_name = line.lstrip('#').strip()
            order.append(cur_name); cur_lines = []
        else: cur_lines.append(line)
    if cur_lines: secs[cur_name] = '\n'.join(cur_lines)
    return secs, order

def parse_list_items(text_block):
    items = []
    for line in text_block.split('\n'):
        line = line.strip()
        if line.startswith(('- ', '* ', '• ')): items.append(line.lstrip('- *•').strip())
        elif line and items: items[-1] += ' ' + line
    return items

CSS = '''*,*::before,*::after{box-sizing:border-box;margin:0;padding:0}body{font-family:-apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,"Noto Sans SC","PingFang SC","Microsoft YaHei",sans-serif;background:#F7F8F3;color:#2d3436;line-height:1.75;padding:24px 16px}.container{max-width:720px;margin:0 auto}.conclusion{background:linear-gradient(135deg,#3FA66B,#4CAF7A);color:#fff;border-radius:14px;padding:22px 24px;margin-bottom:20px;box-shadow:0 3px 16px rgba(63,166,107,.18)}.conclusion .label{font-size:.72rem;text-transform:uppercase;letter-spacing:.05em;opacity:.8;margin-bottom:6px}.conclusion p{font-size:.95rem;line-height:1.65;font-weight:500}.stats{display:flex;flex-wrap:wrap;gap:10px;margin-bottom:20px}.stat{flex:1 1 120px;background:#fff;border-radius:10px;padding:14px;box-shadow:0 1px 3px rgba(0,0,0,.04);text-align:center;border-bottom:3px solid #3FA66B}.stat .n{font-size:1.5rem;font-weight:700;color:#3FA66B}.stat .l{font-size:.7rem;color:#888;margin-top:2px}.card{background:#fff;border-radius:10px;padding:18px 20px;margin-bottom:14px;box-shadow:0 1px 3px rgba(0,0,0,.04)}.card h3{font-size:.92rem;font-weight:700;margin-bottom:10px}.card li{font-size:.83rem;line-height:1.7;color:#555;margin-bottom:5px;margin-left:14px}.card.gold{border-left:4px solid #E6B450;background:linear-gradient(135deg,#FFFDF5,#FFFBEB)}.card.gold h3{color:#B8860B}.card.warn{border-left:4px solid #E76F51;background:#FFF8F6}.card.warn h3{color:#C0392B}.card.cool{border-left:4px solid #3A506B;background:#F5F7FA}.card.cool h3{color:#2F4858}.card.green{border-left:4px solid #3FA66B;background:#F6FBF8}.card.green h3{color:#2D7D46}.keywords{display:flex;flex-wrap:wrap;gap:8px;margin:12px 0}.kw{display:inline-flex;flex-direction:column;background:#fff;border:1px solid #e0e0e0;border-radius:10px;padding:8px 12px;font-size:.8rem;max-width:200px}.kw .word{font-weight:700;color:#3A506B}.kw .why{font-size:.7rem;color:#888;margin-top:2px}.grow-item{display:flex;gap:10px;padding:8px 0;align-items:flex-start}.grow-item .icon{font-size:1.2rem;min-width:28px;text-align:center}.grow-item .text{font-size:.83rem;line-height:1.65;color:#555}.footer{text-align:center;padding:24px;font-size:.72rem;color:#bbb;border-top:1px solid #eee;margin-top:28px}@media(max-width:600px){body{padding:10px}.stat{flex:1 1 44%}.conclusion{padding:16px}}'''

def build_html(group_name, date_str, summary_md, stats):
    secs, order = parse_sections(summary_md)
    def find_sec(*keywords):
        for name in order:
            for kw in keywords:
                if kw in name: return secs.get(name, '')
        return ''
    conclusion_text = find_sec('结论','核心','速览','一句话')
    highlight_text = find_sec('精华','高价值','观点','内容')
    tools_text = find_sec('工具','资源','链接')
    risk_text = find_sec('风险','避坑','警示','冲突')
    contributor_text = find_sec('贡献','人物','群友','榜')
    keyword_text = find_sec('关键词','话题','热点','词云')
    grow_text = find_sec('成长','建议','学习','个人')
    todo_text = find_sec('待办','行动','任务','跟进')
    forest_text = find_sec('树林')
    quote_text = find_sec('金句')
    opportunity_text = find_sec('机会','线索','赚钱')

    stats_html = f'<div class="stats"><div class="stat"><div class="n">{stats.get("total","?")}</div><div class="l">总消息</div></div><div class="stat"><div class="n">{stats.get("senders","?")}</div><div class="l">活跃成员</div></div><div class="stat"><div class="n">{stats.get("forest",0)}</div><div class="l">🌲 树林</div></div><div class="stat"><div class="n">{stats.get("topics","?")}</div><div class="l">核心话题</div></div></div>'

    highlight_html = ''
    if highlight_text:
        items = parse_list_items(highlight_text)
        if not items: items = [l for l in highlight_text.split('\n') if l.strip()][:8]
        lis = '\n'.join(f'<li>{h}</li>' for h in items[:10])
        highlight_html = f'<div class="card gold"><h3>💡 高价值内容</h3><ul>{lis}</ul></div>'

    tools_html = ''
    if tools_text:
        items = parse_list_items(tools_text)
        lis = '\n'.join(f'<li>{t}</li>' for t in items[:8])
        tools_html = f'<div class="card cool"><h3>🛠 工具与资源</h3><ul>{lis}</ul></div>'

    opp_html = ''
    if opportunity_text:
        items = parse_list_items(opportunity_text)
        lis = '\n'.join(f'<li>{o}</li>' for o in items[:5])
        opp_html = f'<div class="card gold"><h3>🚀 机会线索</h3><ul>{lis}</ul></div>'

    risk_html = ''
    if risk_text:
        items = parse_list_items(risk_text)
        lis = '\n'.join(f'<li>{r}</li>' for r in items[:5])
        risk_html = f'<div class="card warn"><h3>⚠️ 风险与避坑</h3><ul>{lis}</ul></div>'

    forest_html = ''
    if forest_text:
        items = parse_list_items(forest_text)
        if items:
            rows = ''.join(f'<div style="display:flex;align-items:center;gap:10px;padding:8px 0;border-bottom:1px solid #f0f0f0"><span style="color:#3FA66B;font-weight:600;min-width:60px">{t.split("：")[0] if "：" in t else t[:20]}</span><span style="font-size:.82rem;color:#555">{"：".join(t.split("：")[1:]) if "：" in t else ""}</span></div>' for t in items[:15])
            forest_html = f'<div class="card green"><h3>🌲 树林今日发言</h3>{rows}</div>'

    contrib_html = ''
    if contributor_text:
        rows = ''.join(f'<div style="display:flex;align-items:center;gap:10px;padding:8px 0;border-bottom:1px solid #f0f0f0"><span style="font-size:1.1rem;font-weight:700;color:#3A506B;min-width:24px">#{i+1}</span><span style="font-size:.82rem;color:#555">{line.strip().lstrip("- *•")[:120]}</span></div>' for i, line in enumerate(contributor_text.split('\n')[:8]) if line.strip())
        if rows: contrib_html = f'<div class="card"><h3>🏆 今日贡献者</h3>{rows}</div>'

    kw_html = ''
    if keyword_text:
        items = parse_list_items(keyword_text)
        if items:
            kws = ''
            for kw in items[:12]:
                parts = kw.split('：', 1) if '：' in kw else kw.split(':', 1)
                word = parts[0].strip()
                why = parts[1].strip() if len(parts) > 1 else ''
                kws += f'<div class="kw"><span class="word">{word[:16]}</span>'
                if why: kws += f'<span class="why">{why[:40]}</span>'
                kws += '</div>'
            kw_html = f'<div class="card cool"><h3>🔑 今日关键词</h3><div class="keywords">{kws}</div></div>'

    grow_html = ''
    if grow_text:
        items = parse_list_items(grow_text)
        if items:
            icons = ['📖','⚡','🎯','🧠','💪']
            rows = ''.join(f'<div class="grow-item"><span class="icon">{icons[i%5]}</span><span class="text">{g[:200]}</span></div>' for i, g in enumerate(items[:6]))
            grow_html = f'<div class="card green"><h3>🌱 个人成长建议</h3>{rows}</div>'

    quote_html = ''
    if quote_text:
        q = quote_text.replace('>','').replace('"','').strip()[:200]
        if q: quote_html = f'<div style="background:linear-gradient(135deg,#FEF9E7,#FDEBD0);border-radius:12px;padding:16px 20px;margin-top:20px;text-align:center;border:1px solid #F2C94C"><p style="font-size:.92rem;color:#92400E;font-style:italic;">"{q}"</p></div>'

    todo_html = ''
    if todo_text:
        items = parse_list_items(todo_text)
        lis = '\n'.join(f'<li>☐ {t}</li>' for t in items[:8])
        todo_html = f'<div class="card"><h3>📝 待办与跟进</h3><ul>{lis}</ul></div>'

    return f'''<!DOCTYPE html><html lang="zh-CN"><head><meta charset="UTF-8"><meta name="viewport" content="width=device-width,initial-scale=1.0"><title>{group_name} · {date_str} 日报</title><style>{CSS}</style></head><body><div class="container"><div class="conclusion"><div class="label">今日核心结论</div><p>{conclusion_text[:300] or '今日群聊日报'}</p></div>{stats_html}{forest_html}{highlight_html}{tools_html}{opp_html}{risk_html}{kw_html}{contrib_html}{todo_html}{grow_html}{quote_html}<div class="footer">🤖 DeepSeek AI 自动生成 · 每晚 23:00 更新<br>数据来源：{group_name}微信群</div></div></body></html>'''

def save_html(group_name, summary_md, stats, out_dir, desktop_dir=None):
    today = datetime.now().strftime("%Y-%m-%d")
    date_zh = datetime.now().strftime("%Y年%m月%d日")
    html = build_html(group_name, date_zh, summary_md, stats)
    dirs = [out_dir]
    if desktop_dir and os.path.exists(desktop_dir): dirs.append(desktop_dir)
    else: dirs.append(os.path.join(os.path.expanduser("~"), "Desktop"))
    for d in dirs:
        os.makedirs(d, exist_ok=True)
        with open(os.path.join(d, f"微信日报_{today}.html"), "w", encoding="utf-8") as f: f.write(html)
    return html
```

### feishu_pusher.py
```python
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
```

### daily.py（核心入口）

```python
"""
微信日报系统 — 统一入口
用法: python daily.py run | status | setup | groups | test
设计: 零 bat 依赖 · WCDA 自愈 · 路径自动检测
"""
import sys, os, json, time, argparse, subprocess, urllib.request, urllib.error
from datetime import datetime
from pathlib import Path

PROJECT_DIR = Path(__file__).resolve().parent
os.chdir(str(PROJECT_DIR))
sys.path.insert(0, str(PROJECT_DIR))
sys.stdout.reconfigure(encoding="utf-8")

# ── 路径自动检测 ──────────────────────────────────────────
def _find_wcda_exe():
    candidates = [
        r"D:\AI-play\WeChatDataAnalysis\WeChatDataAnalysis.exe",
        r"C:\Program Files\WeChatDataAnalysis\WeChatDataAnalysis.exe",
        os.path.expandvars(r"%LOCALAPPDATA%\Programs\WeChatDataAnalysis\WeChatDataAnalysis.exe"),
    ]
    for c in candidates:
        if os.path.exists(c): return c
    return candidates[0]

def _find_decrypted_db():
    base = os.path.expandvars(r"%APPDATA%\wechat-data-analysis-desktop\output\databases")
    if not os.path.isdir(base): return None
    for entry in os.listdir(base):
        candidate = os.path.join(base, entry, "message_0.db")
        if os.path.exists(candidate): return candidate
    return None

WCDA_EXE = _find_wcda_exe()
WCDA_DATA = os.path.expandvars(r"%APPDATA%\wechat-data-analysis-desktop")
WCDA_MAIN_LOG = os.path.join(WCDA_DATA, "desktop-main.log")
BASE_PORT, PORT_RANGE = 10392, 10
DEFAULT_OUTPUT = r"C:\wechat-daily-summary\output"
DECRYPTED_DB = _find_decrypted_db() or ""

C = {"R":"\033[91m","G":"\033[92m","Y":"\033[93m","B":"\033[94m","M":"\033[95m","C":"\033[96m","W":"\033[0m","D":"\033[90m"}

class Logger:
    def __init__(self, log_dir=DEFAULT_OUTPUT):
        os.makedirs(log_dir, exist_ok=True)
        self.log_path = os.path.join(log_dir, f"run_{datetime.now().strftime('%Y-%m-%d')}.log")
        self._file = open(self.log_path, "a", encoding="utf-8")
    def _ts(self): return datetime.now().strftime("%H:%M:%S")
    def log(self, msg, color=""):
        line = f"[{self._ts()}] {msg}"
        print(f"{color}{line}{C['W']}" if color else line)
        self._file.write(line + "\n"); self._file.flush()
    def ok(self, msg): self.log(f"{C['G']}✓{C['W']} {msg}")
    def warn(self, msg): self.log(f"{C['Y']}⚠{C['W']} {msg}")
    def err(self, msg): self.log(f"{C['R']}✗ {msg}{C['W']}")
    def step(self, n, total, msg): self.log(f"{C['B']}[{n}/{total}]{C['W']} {msg}")
    def section(self, title): self.log(f"\n{C['M']}{'─'*50}{C['W']}\n{C['M']}  {title}{C['W']}\n{C['M']}{'─'*50}{C['W']}")
    def close(self): self._file.close()

class WCDAGuardian:
    def __init__(self, log): self.log = log
    def _ps(self, name):
        try:
            r = subprocess.run(["tasklist","/FI",f"IMAGENAME eq {name}","/NH"], capture_output=True, text=True, timeout=5)
            return name.lower() in r.stdout.lower()
        except: return False
    def _kill(self, name):
        try: return subprocess.run(["taskkill","/F","/IM",name], capture_output=True, text=True, timeout=15).stdout.count("SUCCESS")
        except: return 0
    def is_main_running(self): return self._ps("WeChatDataAnalysis.exe")
    def is_wechat_running(self): return self._ps("Weixin.exe")
    def _check_health(self, port, timeout=3.0):
        try:
            req = urllib.request.Request(f"http://127.0.0.1:{port}/api/health", headers={"User-Agent":"daily.py/2.0"})
            resp = urllib.request.urlopen(req, timeout=timeout)
            return resp.status == 200 and json.loads(resp.read().decode()).get("status") == "healthy"
        except: return False
    def _find_active_port(self):
        for offset in range(PORT_RANGE):
            if self._check_health(BASE_PORT + offset, timeout=1.5): return BASE_PORT + offset
        return None
    def _find_port_from_log(self):
        if not os.path.exists(WCDA_MAIN_LOG): return None
        try:
            with open(WCDA_MAIN_LOG, "r", encoding="utf-8", errors="replace") as f:
                for line in reversed(f.readlines()):
                    if "loadWithRetry success" in line:
                        import re; m = re.search(r"url=http://127\.0\.0\.1:(\d+)", line)
                        if m: return int(m.group(1))
        except: pass
        return None
    def is_db_fresh(self, max_age_sec=120):
        if not DECRYPTED_DB or not os.path.exists(DECRYPTED_DB): return False
        return (time.time() - os.path.getmtime(DECRYPTED_DB)) < max_age_sec
    def get_db_age_str(self):
        if not DECRYPTED_DB or not os.path.exists(DECRYPTED_DB): return "不存在"
        age = time.time() - os.path.getmtime(DECRYPTED_DB)
        if age < 60: return f"{age:.0f}秒前"
        elif age < 3600: return f"{age/60:.0f}分钟前"
        return f"{age/3600:.1f}小时前"
    def diagnose(self):
        return {"wcda_running":self.is_main_running(), "backend_healthy":self._find_active_port() is not None, "backend_port":self._find_active_port(), "db_exists":bool(DECRYPTED_DB and os.path.exists(DECRYPTED_DB)), "db_age":self.get_db_age_str(), "db_fresh":self.is_db_fresh(), "wechat_running":self.is_wechat_running()}
    def ensure_ready(self, max_wait=90):
        running_port = self._find_active_port()
        if running_port and self.is_db_fresh():
            self.log.ok(f"WCDA 已就绪 (port {running_port})")
            return True, running_port
        if running_port and not self.is_db_fresh():
            self.log.warn(f"后端响应但 DB 未更新 ({self.get_db_age_str()})，sidecar 可能挂了")
        if not self.is_wechat_running(): self.log.warn("微信未运行")
        self._kill("WeChatDataAnalysis.exe"); self._kill("wechat-backend.exe"); time.sleep(2); self._kill("wechat-backend.exe")
        subprocess.Popen([WCDA_EXE], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL, creationflags=subprocess.DETACHED_PROCESS | subprocess.CREATE_NO_WINDOW)
        time.sleep(3)
        deadline = time.time() + max_wait
        while time.time() < deadline:
            port = self._find_port_from_log() or self._find_active_port()
            if port:
                time.sleep(1)
                self.log.ok(f"WCDA 就绪 (port {port})")
                return True, port
            if not self._ps("WeChatDataAnalysis.exe") and not self._ps("wechat-backend.exe"):
                self.log.err("WCDA 进程意外退出"); return False, None
            time.sleep(2)
        self.log.err(f"超时 ({max_wait}s)"); return False, None
    def shutdown(self): self._kill("WeChatDataAnalysis.exe"); self._kill("wechat-backend.exe")

def load_config():
    config_path = os.path.join(PROJECT_DIR, "config.json")
    config = json.load(open(config_path, "r", encoding="utf-8"))
    try:
        from vault import load_config_with_vault
        config = load_config_with_vault(config_path)
    except ImportError: pass
    return config

def cmd_status(log):
    log.section("系统诊断")
    g = WCDAGuardian(log); d = g.diagnose()
    log.log(f"  微信: {'运行中' if d['wechat_running'] else '未运行'}")
    log.log(f"  WCDA: {'运行中' if d['wcda_running'] else '未运行'}")
    log.log(f"  后端: {'健康' if d['backend_healthy'] else '无响应'}" + (f" (port {d['backend_port']})" if d['backend_port'] else ""))
    log.log(f"  数据库: {'新鲜' if d['db_fresh'] else '过期' if d['db_exists'] else '不存在'} ({d['db_age']})")
    config = load_config()
    log.log(f"  目标群: {len(config.get('target_groups',[]))} 个")
    for g in config.get('target_groups',[]): log.log(f"    - {g}")
    log.log(f"  API Key: {'已配置' if config.get('deepseek_api_key') else '未配置'}")
    issues = []
    if not d["wechat_running"]: issues.append("微信未运行")
    if not d["backend_healthy"]: issues.append("WCDA 后端无响应")
    if d["db_exists"] and not d["db_fresh"]: issues.append("DB 过期")
    if not d["db_exists"]: issues.append("DB 不存在")
    if issues: log.warn(f"问题: {', '.join(issues)}")
    else: log.ok("一切正常")

def cmd_groups(log):
    if not DECRYPTED_DB or not os.path.exists(DECRYPTED_DB):
        log.err("解密数据库不存在，请先启动 WCDA"); return
    from db_reader_decrypted import list_groups
    groups = list_groups()
    log.log(f"找到 {len(groups)} 个群聊:\n")
    for i, g in enumerate(groups): log.log(f"  {i+1:3d}. {g}")

def cmd_run(log, keep_wcda=False):
    started = datetime.now()
    log.section(f"微信日报 — {started.strftime('%Y-%m-%d %H:%M')}")
    config = load_config()
    target_groups = config.get("target_groups", [])
    output_dir = config.get("output_dir", DEFAULT_OUTPUT)
    lookback_hours = config.get("lookback_hours", 24)
    important_member = config.get("important_member", "树林")
    if not target_groups: log.err("未配置 target_groups"); return 1
    os.makedirs(output_dir, exist_ok=True)

    log.step(1, 4, "确保 WCDA 就绪")
    guardian = WCDAGuardian(log)
    if not guardian._find_active_port():
        ok, _ = guardian.ensure_ready(max_wait=90)
        if not ok: ok, _ = guardian.ensure_ready(max_wait=90)
        if not ok: log.err("WCDA 无法启动"); return 1

    log.step(2, 4, "读取群聊消息")
    from db_reader_decrypted import get_recent
    today = datetime.now().strftime("%Y-%m-%d")
    all_data, total_msgs = {}, 0
    for group_name in target_groups:
        try:
            messages = get_recent(group_name, since_hours=lookback_hours)
        except RuntimeError as e:
            log.err(f"  {group_name}: {e}"); messages = []
        total_msgs += len(messages)
        log.log(f"  {group_name}: {len(messages)} 条")
        all_data[group_name] = [{"sender":m.get("sender","?"),"content":m.get("content",""),"time":m.get("time","")} for m in messages]
    if total_msgs == 0: log.warn("无消息"); return 1

    log.step(3, 4, "AI 生成摘要")
    from summarizer import build_summary_prompt, summarize_with_retry
    full_report_parts = []
    for group_name, messages in all_data.items():
        if not messages: full_report_parts.append(f"# {group_name}\n\n> 无消息\n"); continue
        prompt, _ = build_summary_prompt(group_name, messages, important_member)
        summary = summarize_with_retry(prompt, config) if prompt else ""
        full_report_parts.append(summary); log.log(f"  {group_name}: {len(summary)} 字")
    summary_path = os.path.join(output_dir, f"summary_{today}.md")
    all_flat = [m for ms in all_data.values() for m in ms]
    unique_senders = len(set(m.get("sender","") for m in all_flat))
    forest_count = sum(1 for m in all_flat if important_member in m.get("sender",""))
    with open(summary_path, "w", encoding="utf-8") as f:
        f.write(f"# 📋 微信群聊日报\n\n> 📅 {today} | 📨 {total_msgs} 条 | 👥 {unique_senders} 人 | 🌲 {important_member} {forest_count} 条\n\n")
        f.write("\n\n---\n\n".join(full_report_parts))
        f.write(f"\n\n---\n\n*🤖 DeepSeek AI · 每晚 {config.get('schedule_time','23:00')} 自动生成*")

    log.step(4, 4, "生成 HTML + 飞书推送")
    try:
        from report_builder import save_html
        stats = {"total":total_msgs,"senders":unique_senders,"forest":forest_count,"topics":len(full_report_parts)}
        save_html(target_groups[0], open(summary_path,encoding="utf-8").read(), stats, output_dir, config.get("desktop_dir",""))
        log.ok(f"HTML → {output_dir}/微信日报_{today}.html")
    except Exception as e: log.err(f"HTML 失败: {e}")
    try:
        webhook = config.get("feishu_webhook","")
        if webhook:
            from feishu_pusher import push_to_feishu
            push_to_feishu(webhook, target_groups[0], "\n\n".join(full_report_parts)[:3000], stats)
    except: pass
    if not keep_wcda: guardian.shutdown()
    log.section(f"完成 — 耗时 {(datetime.now()-started).total_seconds():.0f}s")
    return 0

def cmd_setup(log):
    log.section("安装定时任务")
    python_path = sys.executable; daily_path = PROJECT_DIR / "daily.py"
    config = load_config(); schedule_time = config.get("schedule_time", "23:00")
    log.log(f"Python: {python_path}\n入口: {daily_path}\n时间: 每天 {schedule_time}\n")
    task_name = "WeChatDailySummary"
    cmd = f'schtasks /Create /SC DAILY /TN "{task_name}" /TR "\\"{python_path}\\" \\"{daily_path}\\" run --keep" /ST {schedule_time} /F'
    try:
        r = subprocess.run(cmd, shell=True, capture_output=True, text=True, timeout=30)
        if r.returncode == 0: log.ok(f"定时任务已安装 — 每天 {schedule_time}")
        elif "已经存在" in (r.stderr or ""):
            r2 = subprocess.run(f'schtasks /Change /TN "{task_name}" /TR "\\"{python_path}\\" \\"{daily_path}\\" run --keep" /ST {schedule_time}', shell=True, capture_output=True, text=True, timeout=30)
            log.ok(f"已更新 — 每天 {schedule_time}") if r2.returncode == 0 else log.err(f"更新失败: {r2.stderr}")
        else: log.err(f"安装失败: {r.stderr}\n可能需要管理员权限")
    except Exception as e: log.err(f"执行失败: {e}")

def cmd_test(log):
    log.section("连通性测试")
    config = load_config()
    g = WCDAGuardian(log); d = g.diagnose()
    if not d["wechat_running"]: log.err("微信未运行"); return
    if not d["backend_healthy"]:
        ok, _ = g.ensure_ready(max_wait=60)
        if not ok: log.err("WCDA 启动失败"); return
    log.ok(f"WCDA 健康, DB {d['db_age']}")
    from db_reader_decrypted import list_groups, get_recent
    groups = list_groups()
    log.ok(f"找到 {len(groups)} 个群聊")
    for g_name in config.get("target_groups", groups[:1])[:2]:
        try: log.ok(f"  {g_name}: {len(get_recent(g_name, since_hours=1))} 条 (1h)")
        except RuntimeError as e: log.err(f"  {g_name}: {e}")
    import requests as req_mod
    api_key = config.get("deepseek_api_key","")
    if not api_key: log.err("未配置 API Key"); return
    base_url = config.get("deepseek_base_url","https://api.deepseek.com").rstrip("/")
    try:
        resp = req_mod.post(f"{base_url}/v1/chat/completions", headers={"Authorization":f"Bearer {api_key}","Content-Type":"application/json"}, json={"model":"deepseek-chat","messages":[{"role":"user","content":"回复：OK"}],"max_tokens":10}, timeout=15)
        log.ok("API 正常") if "choices" in resp.json() else log.err(f"API 异常: {resp.json().get('error',{}).get('message','')}")
    except Exception as e: log.err(f"API 调用失败: {e}")
    log.ok("测试完成")

def main():
    parser = argparse.ArgumentParser(description="微信日报系统")
    parser.add_argument("command", nargs="?", default="run", choices=["run","status","setup","groups","test"])
    parser.add_argument("--keep", action="store_true")
    args = parser.parse_args()
    log = Logger()
    try:
        if args.command == "run": sys.exit(cmd_run(log, keep_wcda=args.keep))
        elif args.command == "status": cmd_status(log)
        elif args.command == "setup": cmd_setup(log)
        elif args.command == "groups": cmd_groups(log)
        elif args.command == "test": cmd_test(log)
    except KeyboardInterrupt: log.warn("用户中断"); sys.exit(130)
    except Exception as e: log.err(f"异常: {e}"); import traceback; traceback.print_exc(); sys.exit(1)
    finally: log.close()

if __name__ == "__main__": main()
```
