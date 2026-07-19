"""Quick test for media transcription failure"""
import sys, os
sys.path.insert(0, "D:\\1052-OS\\scripts")
import convert_media_to_md as m

src = "F:\\IMA知识库上传"
count = 0
for root, dirs, files in os.walk(src):
    for f in files:
        if f.lower().endswith(".mp4"):
            fp = os.path.join(root, f)
            sz = os.path.getsize(fp)
            if sz < 50 * 1024 * 1024:  # <50MB
                print(f"Test file: {f} ({sz/1024/1024:.1f}MB)")
                try:
                    result = m.process_media(fp, {}, "base", "cpu", False)
                    print(f"Result: {result}")
                except Exception as e:
                    import traceback
                    print(f"Exception: {e}")
                    traceback.print_exc()
                count += 1
                if count >= 1:
                    break
    if count >= 1:
        break
if count == 0:
    print("No small MP4 found")
