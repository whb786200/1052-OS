#!/usr/bin/env python3
"""
1052-OS 多平台Cookie自动提取工具
================================
从Chrome/Edge浏览器中提取五大AI视频平台的Cookie:
  海螺MiniMax | HappyHorse | 豆包 | 即梦 | 可灵

基于原即梦提取工具(jiumeng-auto-video)扩展，支持多平台批量提取。
"""

import os, sys, json, sqlite3, shutil, tempfile, base64, time
from pathlib import Path

# ========== 平台配置 ==========
PLATFORMS = {
    "hailuo": {
        "name": "海螺 MiniMax",
        "domains": ["hailuoai.com", "minimax.com", "api.minimaxi.com"],
        "key_cookies": ["token", "session", "authorization", "minimax_token", "user_id"]
    },
    "happyhorse": {
        "name": "HappyHorse",
        "domains": ["happyhorse.app", "happyhor.se", "happyhourse.com"],
        "key_cookies": ["token", "session", "auth_token", "jwt"]
    },
    "doubao": {
        "name": "豆包",
        "domains": ["doubao.com", "bytedance.com", "volcengine.com"],
        "key_cookies": ["sessionid", "session_token", "csrf_token", "passport_csrf", "sid_tt", "uid_tt"]
    },
    "jimeng": {
        "name": "即梦",
        "domains": ["jimeng.jianying.com", "jianying.com", "bytedance.com", "douyin.com"],
        "key_cookies": ["sessionid", "sessionid_ss", "uid_tt", "sid_tt", "sid_guard",
                        "session_token", "csrf_token", "passport_csrf", "msToken"]
    },
    "kling": {
        "name": "可灵 Kling",
        "domains": ["klingai.com", "kuaishou.com", "app.klingai.com", "platform.klingai.com"],
        "key_cookies": ["token", "session", "kuaishou_token", "userId", "did"]
    }
}

CONFIG_DIR = Path(__file__).resolve().parent.parent / "config"


# ========== Cookie 提取核心 ==========

def get_chrome_db_path():
    local = os.environ.get("LOCALAPPDATA", "")
    for prof in ["Default", "Profile 1", "Profile 2", "Profile 3"]:
        p = Path(local) / "Google" / "Chrome" / "User Data" / prof / "Cookies"
        if p.exists():
            return str(p), f"Chrome {prof}"
    return None, None


def get_edge_db_path():
    local = os.environ.get("LOCALAPPDATA", "")
    for prof in ["Default", "Profile 1", "Profile 2", "Profile 3"]:
        p = Path(local) / "Microsoft" / "Edge" / "User Data" / prof / "Cookies"
        if p.exists():
            return str(p), f"Edge {prof}"
    return None, None


def extract_sqlite(cookie_db_path, domains):
    """直接读SQLite Cookie DB（需关闭浏览器）"""
    cookies = []
    try:
        tmp_fd, tmp_path = tempfile.mkstemp(suffix=".db")
        os.close(tmp_fd)
        shutil.copy2(cookie_db_path, tmp_path)

        conn = sqlite3.connect(tmp_path)
        conn.text_factory = bytes
        cur = conn.cursor()

        for domain in domains:
            cur.execute(
                "SELECT host_key, name, encrypted_value, value, path, expires_utc, is_secure "
                "FROM cookies WHERE host_key LIKE ?",
                (f"%{domain}%",)
            )
            for row in cur.fetchall():
                host, name, enc_val, dec_val, path, expires, secure = row
                try:
                    value = dec_val.decode("utf-8", errors="ignore")
                except:
                    value = str(dec_val)
                name_str = name if isinstance(name, str) else name.decode("utf-8", errors="ignore")
                host_str = host if isinstance(host, str) else host.decode("utf-8", errors="ignore")
                path_str = path.decode("utf-8", errors="ignore") if isinstance(path, bytes) else str(path)

                cookies.append({
                    "name": name_str,
                    "value": value,
                    "domain": host_str,
                    "path": path_str,
                    "expires": expires,
                    "secure": bool(secure),
                    "httpOnly": False
                })

        conn.close()
        os.unlink(tmp_path)
    except Exception:
        pass
    return cookies


def extract_cookie3(browser_name):
    """用 browser_cookie3 提取（自动解密）"""
    try:
        import browser_cookie3
        cj = browser_cookie3.chrome() if browser_name == "Chrome" else browser_cookie3.edge()
        if cj is None:
            return []
        cookies = []
        for c in cj:
            cookies.append({
                "name": c.name,
                "value": c.value,
                "domain": c.domain,
                "path": c.path,
                "expires": getattr(c, "expires", -1),
                "secure": getattr(c, "secure", False)
            })
        return cookies
    except (ImportError, Exception):
        return []


def extract_all():
    """批量提取所有平台Cookie"""
    results = {}

    # 方法1: browser_cookie3 (首选)
    for browser in ["Chrome", "Edge"]:
        all_cookies = extract_cookie3(browser)
        if all_cookies:
            for plat_id, plat_cfg in PLATFORMS.items():
                matched = [c for c in all_cookies
                           if any(d in c["domain"] for d in plat_cfg["domains"])]
                if matched and plat_id not in results:
                    results[plat_id] = matched
                    print(f"  ✓ [{browser}+cookie3] {plat_cfg['name']}: {len(matched)} cookies")

    # 方法2: SQLite直读（备用，用于cookie3未覆盖的平台）
    for name_extractor, browser_label in [
        (get_chrome_db_path, "Chrome"),
        (get_edge_db_path, "Edge")
    ]:
        db_path, prof_name = name_extractor()
        if not db_path:
            continue
        for plat_id, plat_cfg in PLATFORMS.items():
            if plat_id in results:
                continue
            cookies = extract_sqlite(db_path, plat_cfg["domains"])
            if cookies:
                results[plat_id] = cookies
                print(f"  ✓ [{browser_label}+SQLite] {plat_cfg['name']}: {len(cookies)} cookies")

    return results


# ========== 输出格式化 ==========

def cookies_to_netscape(cookies):
    """Netscape HTTP Cookie格式（Playwright通用）"""
    lines = ["# Netscape HTTP Cookie File", "# https://curl.haxx.se/rfc/cookie_spec.html"]
    for c in cookies:
        domain = c["domain"]
        flag = "TRUE" if domain.startswith(".") else "FALSE"
        secure = "TRUE" if c.get("secure") else "FALSE"
        lines.append(
            f"{domain}\t{flag}\t{c.get('path', '/')}\t{secure}\t"
            f"{c.get('expires', 9999999999)}\t{c['name']}\t{c['value']}"
        )
    return "\n".join(lines)


def cookies_to_json(cookies):
    """Playwright cookie数组格式"""
    simplified = []
    for c in cookies:
        simplified.append({
            "name": c["name"],
            "value": c["value"],
            "domain": c["domain"],
            "path": c.get("path", "/"),
            "httpOnly": c.get("httpOnly", False),
            "secure": c.get("secure", False),
            "expires": c.get("expires", -1)
        })
    return json.dumps(simplified, ensure_ascii=False, indent=2)


def cookies_to_header(cookies):
    """HTTP Cookie Header格式"""
    return "; ".join([f"{c['name']}={c['value']}" for c in cookies])


def save_platform(plat_id, cookies):
    """保存单个平台的Cookie配置"""
    plat_cfg = PLATFORMS[plat_id]
    out_dir = CONFIG_DIR
    out_dir.mkdir(parents=True, exist_ok=True)

    # Netscape格式
    netscape_path = out_dir / f"{plat_id}_cookies.txt"
    with open(netscape_path, "w", encoding="utf-8") as f:
        f.write(cookies_to_netscape(cookies))

    # JSON格式
    json_path = out_dir / f"{plat_id}_cookies.json"
    with open(json_path, "w", encoding="utf-8") as f:
        f.write(cookies_to_json(cookies))

    # 环境变量格式
    env_path = out_dir / f"{plat_id}_cookie_env.txt"
    with open(env_path, "w", encoding="utf-8") as f:
        f.write(f"{plat_id.upper()}_COOKIE={cookies_to_header(cookies)}\n")

    # 汇报
    key_found = [c for c in cookies if any(k in c["name"].lower() for k in plat_cfg["key_cookies"])]
    print(f"\n  [{plat_cfg['name']}]")
    print(f"    总计: {len(cookies)} cookies")
    if key_found:
        print(f"    关键: {', '.join(set(c['name'] for c in key_found))}")
    print(f"    保存: {netscape_path.name} | {json_path.name} | {env_path.name}")

    return netscape_path, json_path, env_path


# ========== 手动粘贴模式 ==========

def manual_input(plat_id):
    """手动粘贴Cookie字符串"""
    plat_cfg = PLATFORMS[plat_id]
    print(f"\n{'='*60}")
    print(f"  {plat_cfg['name']} - 手动输入Cookie")
    print(f"{'='*60}")
    print(f"\n步骤:")
    print(f"  1. 浏览器打开 {plat_cfg['name']} 并登录")
    print(f"  2. F12 → Network(网络) → F5 刷新")
    print(f"  3. 点击任意该域名的请求")
    print(f"  4. Request Headers → Cookie: 行 → 复制值")
    print(f"  5. 粘贴到下方，按回车\n")
    try:
        cookie_str = input("> ").strip()
    except (KeyboardInterrupt, EOFError):
        print("  跳过")
        return None

    if not cookie_str:
        print("  跳过")
        return None

    # 去掉 "cookie: " 前缀
    lower = cookie_str.lower()
    for sep in ["cookie:", "cookie :", "cookie ="]:
        if sep in lower:
            idx = lower.index(sep) + len(sep)
            cookie_str = cookie_str[idx:].strip()
            break

    # 解析为cookie列表
    cookies = []
    for pair in cookie_str.split(";"):
        pair = pair.strip()
        if "=" not in pair:
            continue
        name, value = pair.split("=", 1)
        cookies.append({
            "name": name.strip(),
            "value": value.strip(),
            "domain": plat_cfg["domains"][0],
            "path": "/",
            "expires": 9999999999,
            "secure": True,
            "httpOnly": False
        })

    print(f"  ✓ 解析出 {len(cookies)} 条cookie")
    return cookies


# ========== 主流程 ==========

def main():
    print("\n  ╔════════════════════════════════════╗")
    print("  ║  1052-OS 多平台Cookie提取工具    ║")
    print("  ╚════════════════════════════════════╝\n")
    print("  平台: 海螺 | HappyHorse | 豆包 | 即梦 | 可灵\n")

    # Step 1: 自动提取
    print("─" * 50)
    print("  [阶段1] 自动提取 (从浏览器SQLite)\n")
    print("  ⚠ 注意: 浏览器必须已关闭，否则数据库被锁定\n")
    auto_results = extract_all()

    # Step 2: 自动保存
    print(f"\n  [阶段2] 保存配置 → {CONFIG_DIR}\n")
    for plat_id, cookies in auto_results.items():
        save_platform(plat_id, cookies)

    # Step 3: 缺失平台 - 手动输入
    missing = [pid for pid in PLATFORMS if pid not in auto_results]
    if missing:
        print(f"\n{'─'*50}")
        print(f"  [阶段3] 以下平台未自动提取，可手动粘贴:\n")
        for pid in missing:
            print(f"    - {PLATFORMS[pid]['name']} ({pid})")
        print(f"\n  选择操作:")
        print(f"    1 = 逐个手动输入")
        print(f"    2 = 跳过，稍后浏览器F12手动提取")
        try:
            choice = input("\n> ").strip()
        except (KeyboardInterrupt, EOFError):
            choice = "2"

        if choice == "1":
            for pid in missing:
                cookies = manual_input(pid)
                if cookies:
                    save_platform(pid, cookies)

    # Step 4: 汇总
    print(f"\n{'='*60}")
    print(f"  [完成] 配置文件列表:\n")
    for plat_id in PLATFORMS:
        txt = CONFIG_DIR / f"{plat_id}_cookies.txt"
        json_f = CONFIG_DIR / f"{plat_id}_cookies.json"
        status_txt = "✓" if txt.exists() else "✗"
        status_json = "✓" if json_f.exists() else "✗"
        print(f"  [{status_txt}] {plat_id}_cookies.txt  ({PLATFORMS[plat_id]['name']})")
        print(f"  [{status_json}] {plat_id}_cookies.json")

    print(f"\n  Cookie有效期: 通常7-30天，过期需重新提取")
    print(f"  使用: 自动化脚本读取 config/{'{platform}'}_cookies.txt\n")


if __name__ == "__main__":
    main()
