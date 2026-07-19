"""Quick test for doc conversion speed"""
import sys, os, time
sys.path.insert(0, "D:\\1052-OS\\scripts")
import convert_docs_to_md as d

src = "F:\\IMA知识库上传"
count = 0
for root, dirs, files in os.walk(src):
    for f in files:
        fp = os.path.join(root, f)
        sz = os.path.getsize(fp)
        fext = os.path.splitext(f)[1].lower()
        if fext in d.DOC_EXTENSIONS and 100 * 1024 < sz < 5 * 1024 * 1024:
            print(f"Test: {f} ({sz/1024:.0f}KB)")
            t0 = time.time()
            try:
                result = d.process_file(fp, {}, False, False)
                elapsed = time.time() - t0
                print(f"Result: {result[0]} ({elapsed:.2f}s)")
            except Exception as e:
                print(f"Exception: {e}")
            count += 1
            if count >= 3:
                break
    if count >= 3:
        break
if count == 0:
    print("No suitable test files found")
