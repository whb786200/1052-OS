"""
通过 CDP 连接已打开的 Chrome 浏览器提取夸克 Cookie
使用方式:
1. 先用以下命令启动Chrome(带远程调试):
   chrome.exe --remote-debugging-port=9222
2. 在Chrome中登录 pan.quark.cn
3. 运行本脚本: python get_cookie_cdp.py
"""
import json
import os
import requests
from playwright.sync_api import sync_playwright


def main():
    print("[1/4] 连接到Chrome (port 9222)...")
    pw = sync_playwright().start()
    
    try:
        browser = pw.chromium.connect_over_cdp("http://localhost:9222")
    except Exception as e:
        print(f"[ERROR] 无法连接Chrome CDP: {e}")
        print("请先用以下命令启动Chrome:")
        print('  "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe" --remote-debugging-port=9222')
        print("或者:")
        print('  "C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe" --remote-debugging-port=9222')
        pw.stop()
        return

    contexts = browser.contexts
    if not contexts:
        print("[ERROR] Chrome中没有打开的页面")
        browser.close()
        pw.stop()
        return

    print(f"[2/4] 找到 {len(contexts)} 个上下文")

    # 查找包含 pan.quark.cn 的页面
    quark_page = None
    for ctx in contexts:
        for page in ctx.pages:
            url = page.url
            if "pan.quark.cn" in url or "quark.cn" in url:
                quark_page = page
                break
        if quark_page:
            break

    if not quark_page:
        # 如果没找到, 用第一个页面的上下文来获取cookie
        print("[2/4] 未找到pan.quark.cn页面, 尝试从所有上下文获取Cookie...")
        all_cookies = []
        for ctx in contexts:
            cookies = ctx.cookies("https://pan.quark.cn/")
            all_cookies.extend(cookies)
        
        if not all_cookies:
            print("[ERROR] 没有获取到任何Cookie!")
            print("请先在Chrome中打开 https://pan.quark.cn 并登录")
            browser.close()
            pw.stop()
            return
    else:
        print(f"[2/4] 找到夸克页面: {quark_page.url}")
        ctx = quark_page.context
        all_cookies = ctx.cookies("https://pan.quark.cn/")
        
        # 也获取 drive-pc.quark.cn 的cookie
        drive_cookies = ctx.cookies("https://drive-pc.quark.cn/")
        all_cookies.extend(drive_cookies)

    print(f"[3/4] 获取到 {len(all_cookies)} 个Cookie字段")

    # 去重(同名cookie保留最后一个)
    seen = {}
    for c in all_cookies:
        seen[c["name"]] = c["value"]
    
    cookie_str = "; ".join([f"{k}={v}" for k, v in seen.items()])
    
    # 打印Cookie信息
    for name, val in seen.items():
        display_val = val[:40] + "..." if len(val) > 40 else val
        print(f"  {name}: {display_val}")
    print(f"\n总Cookie长度: {len(cookie_str)}")

    # 保存配置
    config_file = "config/settings.json"
    config = {}
    if os.path.exists(config_file):
        with open(config_file, "r", encoding="utf-8") as f:
            config = json.load(f)
    
    config["quark_cookie"] = cookie_str
    if not config.get("zsxq_group_id"):
        config["zsxq_group_id"] = "20629403"

    os.makedirs("config", exist_ok=True)
    with open(config_file, "w", encoding="utf-8") as f:
        json.dump(config, f, ensure_ascii=False, indent=2)

    print(f"[3/4] Cookie已保存到 {config_file}")

    # 验证
    print("[4/4] 验证Cookie...")
    headers = {
        "Cookie": cookie_str,
        "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36",
        "Referer": "https://pan.quark.cn/",
    }
    params = {
        "_input_charset": "utf-8",
        "_output_charset": "utf-8",
    }
    try:
        resp = requests.get(
            "https://drive-pc.quark.cn/1/clouddrive/config",
            headers=headers,
            params=params,
            timeout=10,
        )
        result = resp.json()
        code = result.get("code", -1)
        if code == 0:
            print("VALIDATION: PASS - Cookie有效!")
            # 显示用户信息
            data = result.get("data", {})
            nickname = data.get("nickname", "")
            used = data.get("used", 0)
            total = data.get("total", 0)
            if nickname:
                print(f"  用户: {nickname}")
            if total:
                print(f"  存储: {used/1024/1024/1024:.1f}GB / {total/1024/1024/1024:.1f}GB")
        else:
            msg = result.get("message", "")
            print(f"VALIDATION: FAIL - code={code}, msg={msg}")
    except Exception as e:
        print(f"验证异常: {e}")

    browser.close()
    pw.stop()
    print("\nDone!")


if __name__ == "__main__":
    main()
