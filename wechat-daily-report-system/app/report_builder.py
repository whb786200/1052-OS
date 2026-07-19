"""日报 HTML 生成器 — 微信绿主题 · 米白纸感 · 暖金强调"""
import os, re, html as html_lib
from datetime import datetime

def esc(value):
    return html_lib.escape(str(value), quote=True)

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

    stats_html = f'<div class="stats"><div class="stat"><div class="n">{esc(stats.get("total","?"))}</div><div class="l">总消息</div></div><div class="stat"><div class="n">{esc(stats.get("senders","?"))}</div><div class="l">活跃成员</div></div><div class="stat"><div class="n">{esc(stats.get("forest",0))}</div><div class="l">🌲 树林</div></div><div class="stat"><div class="n">{esc(stats.get("topics","?"))}</div><div class="l">核心话题</div></div></div>'

    highlight_html = ''
    if highlight_text:
        items = parse_list_items(highlight_text)
        if not items: items = [l for l in highlight_text.split('\n') if l.strip()][:8]
        lis = '\n'.join(f'<li>{esc(h)}</li>' for h in items[:10])
        highlight_html = f'<div class="card gold"><h3>💡 高价值内容</h3><ul>{lis}</ul></div>'

    tools_html = ''
    if tools_text:
        items = parse_list_items(tools_text)
        lis = '\n'.join(f'<li>{esc(t)}</li>' for t in items[:8])
        tools_html = f'<div class="card cool"><h3>🛠 工具与资源</h3><ul>{lis}</ul></div>'

    opp_html = ''
    if opportunity_text:
        items = parse_list_items(opportunity_text)
        lis = '\n'.join(f'<li>{esc(o)}</li>' for o in items[:5])
        opp_html = f'<div class="card gold"><h3>🚀 机会线索</h3><ul>{lis}</ul></div>'

    risk_html = ''
    if risk_text:
        items = parse_list_items(risk_text)
        lis = '\n'.join(f'<li>{esc(r)}</li>' for r in items[:5])
        risk_html = f'<div class="card warn"><h3>⚠️ 风险与避坑</h3><ul>{lis}</ul></div>'

    forest_html = ''
    if forest_text:
        items = parse_list_items(forest_text)
        if items:
            rows = ''.join(f'<div style="display:flex;align-items:center;gap:10px;padding:8px 0;border-bottom:1px solid #f0f0f0"><span style="color:#3FA66B;font-weight:600;min-width:60px">{esc(t.split("：")[0] if "：" in t else t[:20])}</span><span style="font-size:.82rem;color:#555">{esc("：".join(t.split("：")[1:]) if "：" in t else "")}</span></div>' for t in items[:15])
            forest_html = f'<div class="card green"><h3>🌲 树林今日发言</h3>{rows}</div>'

    contrib_html = ''
    if contributor_text:
        rows = ''.join(f'<div style="display:flex;align-items:center;gap:10px;padding:8px 0;border-bottom:1px solid #f0f0f0"><span style="font-size:1.1rem;font-weight:700;color:#3A506B;min-width:24px">#{i+1}</span><span style="font-size:.82rem;color:#555">{esc(line.strip().lstrip("- *•")[:120])}</span></div>' for i, line in enumerate(contributor_text.split('\n')[:8]) if line.strip())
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
                kws += f'<div class="kw"><span class="word">{esc(word[:16])}</span>'
                if why: kws += f'<span class="why">{esc(why[:40])}</span>'
                kws += '</div>'
            kw_html = f'<div class="card cool"><h3>🔑 今日关键词</h3><div class="keywords">{kws}</div></div>'

    grow_html = ''
    if grow_text:
        items = parse_list_items(grow_text)
        if items:
            icons = ['📖','⚡','🎯','🧠','💪']
            rows = ''.join(f'<div class="grow-item"><span class="icon">{icons[i%5]}</span><span class="text">{esc(g[:200])}</span></div>' for i, g in enumerate(items[:6]))
            grow_html = f'<div class="card green"><h3>🌱 个人成长建议</h3>{rows}</div>'

    quote_html = ''
    if quote_text:
        q = quote_text.replace('>','').replace('"','').strip()[:200]
        if q: quote_html = f'<div style="background:linear-gradient(135deg,#FEF9E7,#FDEBD0);border-radius:12px;padding:16px 20px;margin-top:20px;text-align:center;border:1px solid #F2C94C"><p style="font-size:.92rem;color:#92400E;font-style:italic;">"{esc(q)}"</p></div>'

    todo_html = ''
    if todo_text:
        items = parse_list_items(todo_text)
        lis = '\n'.join(f'<li>☐ {esc(t)}</li>' for t in items[:8])
        todo_html = f'<div class="card"><h3>📝 待办与跟进</h3><ul>{lis}</ul></div>'

    return f'''<!DOCTYPE html><html lang="zh-CN"><head><meta charset="UTF-8"><meta name="viewport" content="width=device-width,initial-scale=1.0"><title>{esc(group_name)} · {esc(date_str)} 日报</title><style>{CSS}</style></head><body><div class="container"><div class="conclusion"><div class="label">今日核心结论</div><p>{esc(conclusion_text[:300] or '今日群聊日报')}</p></div>{stats_html}{forest_html}{highlight_html}{tools_html}{opp_html}{risk_html}{kw_html}{contrib_html}{todo_html}{grow_html}{quote_html}<div class="footer">🤖 DeepSeek AI 自动生成 · 每晚 23:00 更新<br>数据来源：{esc(group_name)}微信群</div></div></body></html>'''

def save_html(group_name, summary_md, stats, out_dir, desktop_dir=None):
    today = datetime.now().strftime("%Y-%m-%d")
    date_zh = datetime.now().strftime("%Y年%m月%d日")
    html = build_html(group_name, date_zh, summary_md, stats)
    dirs = [out_dir]
    if desktop_dir and os.path.exists(desktop_dir): dirs.append(desktop_dir)
    for d in dirs:
        os.makedirs(d, exist_ok=True)
        with open(os.path.join(d, f"微信日报_{today}.html"), "w", encoding="utf-8") as f: f.write(html)
    return html
