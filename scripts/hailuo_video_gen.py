import json, os, time
from playwright.sync_api import sync_playwright

# === 配置 ===
cookies = json.load(open(r"D:\1052-OS\config\hailuo_pw_cookies.json"))
img_path = r"D:\1052-OS\data\agent-workspace\峡谷萌宠系列\04_images\ep01\shot01_stargate_glow.png"
video_prompt = "峡谷萌宠系列第一集，小动物们在发光传送门前汇聚，超写实风格，电影感，动态镜头"
out_dir = r"D:\1052-OS\data\agent-workspace\video_output"
os.makedirs(out_dir, exist_ok=True)

def wait_for_video_url(page, timeout=300):
    """轮询等待视频URL出现"""
    start = time.time()
    while time.time() - start < timeout:
        url = page.evaluate("""() => {
            // 查找视频预览区域的URL
            const videos = document.querySelectorAll("video");
            for (const v of videos) {
                const src = v.src || v.querySelector("source")?.src;
                if (src && src.startsWith("http")) return src;
            }
            // 查找下载链接
            const links = document.querySelectorAll("a[href*=mp4], a[href*=video]");
            for (const l of links) {
                if (l.href && l.href.includes("mp4")) return "download:" + l.href;
            }
            return null;
        }""")
        if url:
            return url
        time.sleep(5)
    return None

with sync_playwright() as p:
    print("Launch Chrome...")
    browser = p.chromium.launch(
        executable_path=r"C:\Program Files\Google\Chrome\Application\chrome.exe",
        headless=False, args=["--no-sandbox"]
    )
    ctx = browser.new_context()
    ctx.add_cookies(cookies)
    page = ctx.new_page()
    
    print("Open hailuoai.com/video/create")
    page.goto("https://hailuoai.com/video/create", timeout=30000)
    page.wait_for_timeout(2000)
    page.screenshot(path=os.path.join(out_dir, "step1_page.png"))
    
    # === 上传图片 ===
    print("Upload image...")
    inp = page.locator("input[type=file]").first
    inp.set_input_files(img_path)
    page.wait_for_timeout(6000)
    page.screenshot(path=os.path.join(out_dir, "step2_uploaded.png"))
    
    # === 填写提示词 ===
    print("Fill prompt...")
    textarea = page.locator("textarea").first
    if textarea.count() > 0:
        textarea.fill(video_prompt)
        page.wait_for_timeout(500)
    
    page.screenshot(path=os.path.join(out_dir, "step3_prompt.png"))
    
    # === 点击生成 ===
    print("Click generate button...")
    gen_btn = page.locator("button").filter(has_text="生成视频").first
    if gen_btn.count() > 0:
        gen_btn.click()
        print("Generate button clicked! Waiting for video...")
    else:
        print("WARNING: Generate button not found by text. Trying JS click...")
        page.evaluate("""() => {
            const btns = document.querySelectorAll("button");
            for (const btn of btns) {
                if (btn.innerText.includes("生成") && btn.innerText.includes("视频")) {
                    btn.click();
                    return;
                }
            }
        }""")
    
    page.wait_for_timeout(5000)
    page.screenshot(path=os.path.join(out_dir, "step4_generating.png"))
    
    # === 轮询视频结果 ===
    print("Polling for video URL (max 5 min)...")
    video_url = wait_for_video_url(page, timeout=300)
    
    if video_url:
        print(f"Video URL found: {video_url[:100]}...")
        # 下载视频
        if video_url.startswith("download:"):
            video_url = video_url.replace("download:", "")
        filename = os.path.join(out_dir, "ep01_shot01_hailuo.mp4")
        import urllib.request
        urllib.request.urlretrieve(video_url, filename)
        print(f"Video saved to: {filename}")
    else:
        print("Video URL not found in 5 minutes. Check step4_generating.png for status.")
        page.screenshot(path=os.path.join(out_dir, "step5_final.png"))
    
    page.wait_for_timeout(2000)
    print("Done!")
    browser.close()
