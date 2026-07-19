"""
使用Playwright自动获取夸克网盘Cookie
"""
import json
import asyncio
from playwright.async_api import async_playwright

async def get_cookie():
    print("[1/4] 启动浏览器...")
    async with async_playwright() as p:
        # 启动带持久化存储的浏览器
        context = await p.chromium.launch_persistent_context(
            user_data_dir="./chrome_profile",
            headless=False,
            args=['--disable-blink-features=AutomationControlled']
        )
        
        page = context.pages[0] if context.pages else await context.new_page()
        
        print("[2/4] 访问夸克网盘...")
        await page.goto("https://pan.quark.cn", timeout=60000)
        
        print("[3/4] 等待登录...请扫码或手动登录")
        print("      登录成功后按回车继续...")
        input()
        
        # 获取所有Cookie
        cookies = await context.cookies()
        cookie_str = "; ".join([f"{c['name']}={c['value']}" for c in cookies])
        
        print(f"[4/4] 获取到 {len(cookies)} 个Cookie")
        
        # 保存Cookie
        with open('config/settings.json', 'r', encoding='utf-8') as f:
            config = json.load(f)
        
        config['quark_cookie'] = cookie_str
        
        with open('config/settings.json', 'w', encoding='utf-8') as f:
            json.dump(config, f, ensure_ascii=False, indent=4)
        
        print(f"✅ Cookie已保存到 config/settings.json")
        print(f"   Cookie长度: {len(cookie_str)} 字符")
        
        # 验证Cookie
        from quark_share import QuarkShare
        quark = QuarkShare(config['quark_cookie'])
        if quark.validate_cookie():
            print("✅ Cookie验证成功！")
        else:
            print("⚠️ Cookie验证失败，请重新登录获取")
        
        await context.close()
        return cookie_str

if __name__ == "__main__":
    asyncio.run(get_cookie())
