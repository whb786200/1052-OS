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
DEFAULT_OUTPUT = str(PROJECT_DIR / "output")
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
    config = json.load(open(config_path, "r", encoding="utf-8-sig"))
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
    import re
    if not re.match(r"^\d{2}:\d{2}$", schedule_time):
        log.err(f"schedule_time 格式不合法: {schedule_time}，应为 HH:MM")
        return
    log.log(f"Python: {python_path}\n入口: {daily_path}\n时间: 每天 {schedule_time}\n")
    task_name = "WeChatDailySummary"
    task_run = f'"{python_path}" "{daily_path}" run --keep'
    cmd = ["schtasks", "/Create", "/SC", "DAILY", "/TN", task_name, "/TR", task_run, "/ST", schedule_time, "/F"]
    try:
        r = subprocess.run(cmd, capture_output=True, text=True, timeout=30)
        if r.returncode == 0: log.ok(f"定时任务已安装 — 每天 {schedule_time}")
        else: log.err(f"安装失败: {r.stderr or r.stdout}\n可能需要管理员权限")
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
