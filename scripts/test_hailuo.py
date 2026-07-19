import json, os, time
from playwright.sync_api import sync_playwright

cookies = json.load(open(r"D:\1052-OS\config\hailuo_pw_cookies.json"))
img_path = r"D:\1052-OS\data\agent-workspace\峡谷萌宠系列\04_images\ep01\shot01_stargate_glow.png"

with sync_playwright() as p:
    b = p.chromium.launch(
        executable_path=r"C:\Program Files\Google\Chrome\Application\chrome.exe",
        headless=False, args=["--no-sandbox"]
    )
    ctx = b.new_context()
    ctx.add_cookies(cookies)
    page = ctx.new_page()
    
    print("Open hailuoai.com/video/create")
    page.goto("https://hailuoai.com/video/create", timeout=30000)
    page.wait_for_timeout(3000)
    print("Title:", page.title())
    page.screenshot(path=r"D:\1052-OS\data\agent-workspace\hw1.png")
    
    # Find file upload input
    inp = page.locator("input[type=file]")
    n = inp.count()
    print("File inputs found:", n)
    
    # Try to upload image if input exists
    if n > 0 and os.path.exists(img_path):
        inp.nth(0).set_input_files(img_path)
        page.wait_for_timeout(5000)
        page.screenshot(path=r"D:\1052-OS\data\agent-workspace\hw2.png")
        print("Image uploaded. Screenshot saved.")
    
    # Try JS to find and click generate button
    result = page.evaluate("""() => {
        // Try to find generate button
        const btns = document.querySelectorAll("button");
        for (const btn of btns) {
            const text = btn.innerText || btn.textContent;
            if (text.includes("生成") || text.includes("创建") || text.includes("视频")) {
                return "Button found: " + text;
            }
        }
        return "No generate button found. Check page manually.";
    }""")
    print("JS check:", result)
    
    print("Browser open. Check screenshots at D:\\1052-OS\\data\\agent-workspace\\hw1.png")
    print("Press ENTER to close browser...")
    try:
        input()
    except:
        pass
    
    b.close()
    print("Done")
