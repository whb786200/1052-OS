"""启动Playwright浏览器登录夸克，提取Cookie"""
import asyncio
import json
import os

from playwright.async_api import async_playwright


async def main():
    pw = await async_playwright().start()
    browser = await pw.chromium.launch(headless=False, slow_mo=500)
    context = await browser.new_context()
    page = await context.new_page()

    # Open quark drive - user will login if needed
    await page.goto("https://pan.quark.cn/", wait_until="networkidle")
    
    # Wait for user to confirm login (or auto-detect)
    print("Browser opened. Waiting 5 seconds for page to settle...")
    await asyncio.sleep(3)

    current_url = page.url
    print(f"Current URL: {current_url}")

    # Get cookies from pan.quark.cn domain
    cookies = await context.cookies("https://pan.quark.cn/")
    
    cookie_parts = []
    for c in cookies:
        cookie_parts.append(c["name"] + "=" + c["value"])
    cookie_str = "; ".join(cookie_parts)

    print(f"\nCookie fields found: {len(cookies)}")
    for c in cookies:
        val = c["value"][:40] + "..." if len(c.get("value", "")) > 40 else c.get("value", "")
        print(f"  {c['name']}: {val}")
    print(f"\nTotal length: {len(cookie_str)}")

    # Save config with both cookie and group id
    config_file = "config/settings.json"
    config = {}
    if os.path.exists(config_file):
        with open(config_file, "r", encoding="utf-8") as f:
            config = json.load(f)
    config["quark_cookie"] = cookie_str
    config["zsxq_group_id"] = "20629403"

    os.makedirs("config", exist_ok=True)
    with open(config_file, "w", encoding="utf-8") as f:
        json.dump(config, f, ensure_ascii=False, indent=2)

    print("\nConfig saved!")

    # Validate cookie
    import requests
    headers = {
        "Cookie": cookie_str,
        "User-Agent": "Mozilla/5.0",
        "Referer": "https://pan.quark.cn/",
    }
    params = {
        "_input_charset": "utf-8",
        "_output_charset": "utf-8",
    }
    resp = requests.get(
        "https://drive-pc.quark.cn/1/clouddrive/config",
        headers=headers,
        params=params,
        timeout=10,
    )
    result = resp.json()
    code = result.get("code", -1)
    msg = result.get("message", "")
    if code == 0:
        print("VALIDATION: PASS - Cookie is working!")
    else:
        print(f"VALIDATION: FAIL - code={code}, msg={msg}")

    input("Press Enter to close browser...")
    await browser.close()
    await pw.stop()
    print("Done.")


if __name__ == "__main__":
    asyncio.run(main())
