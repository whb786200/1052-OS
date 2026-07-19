# -*- coding: utf-8 -*-
"""
批量OCR提取图片文字保存为txt
单独使用：python -X utf8 extract_text_from_images.py <图片目录>
"""
import sys, io, os, json, time, base64, re, argparse, urllib.request, urllib.parse
from pathlib import Path

sys.stdout = io.TextIOWrapper(sys.stdout.buffer, encoding="utf-8", errors="replace")

BAIDU_OCR_API_KEY = os.environ.get('BAIDU_OCR_API_KEY', 'EgrmQaHCpEam3Lr5Eiyezig3')
BAIDU_OCR_SECRET_KEY = os.environ.get('BAIDU_OCR_SECRET_KEY', 'mQUCapuKYtknQtYcf9z6O9ZtLF85G2ZM')
IMAGE_EXTENSIONS = {".jpg", ".jpeg", ".png", ".webp", ".bmp", ".gif"}


def get_baidu_access_token():
    url = f"https://aip.baidubce.com/oauth/2.0/token?grant_type=client_credentials&client_id={BAIDU_OCR_API_KEY}&client_secret={BAIDU_OCR_SECRET_KEY}"
    try:
        with urllib.request.urlopen(url, timeout=10) as resp:
            return json.loads(resp.read().decode())["access_token"]
    except Exception as e:
        print(f"[ERROR] token获取失败: {e}")
        sys.exit(1)


def ocr_image(image_path: str, token: str) -> str:
    url = f"https://aip.baidubce.com/rest/2.0/ocr/v1/general_basic?access_token={token}"
    with open(image_path, "rb") as f:
        img_data = base64.b64encode(f.read()).decode()
    body = f"image={urllib.parse.quote_plus(img_data)}".encode("utf-8")
    req = urllib.request.Request(url, data=body, headers={"Content-Type": "application/x-www-form-urlencoded"})
    try:
        with urllib.request.urlopen(req, timeout=15) as resp:
            result = json.loads(resp.read().decode())
            return "\n".join(item["words"] for item in result.get("words_result", []))
    except Exception as e:
        return f"[OCR失败: {e}]"


def main():
    parser = argparse.ArgumentParser(description="批量OCR提取图片文字")
    parser.add_argument("source_dir", help="图片目录")
    parser.add_argument("--output-dir", help="txt输出目录（默认与图片同目录）")
    parser.add_argument("--delay", type=float, default=0.5, help="OCR请求间隔秒数")
    args = parser.parse_args()

    source = Path(args.source_dir)
    if not source.exists():
        print(f"目录不存在: {source}")
        sys.exit(1)

    images = [f for f in source.iterdir() if f.is_file() and f.suffix.lower() in IMAGE_EXTENSIONS]
    print(f"找到 {len(images)} 张图片")

    token = get_baidu_access_token()
    output_dir = Path(args.output_dir) if args.output_dir else source
    output_dir.mkdir(parents=True, exist_ok=True)

    success = 0
    for i, img in enumerate(images, 1):
        print(f"  [{i}/{len(images)}] {img.name}...", end=" ")
        text = ocr_image(str(img), token)
        if text and not text.startswith("[OCR失败"):
            txt_path = output_dir / (img.stem + ".txt")
            with open(txt_path, "w", encoding="utf-8") as f:
                f.write(f"来源: {img.name}\n提取时间: {__import__('datetime').datetime.now().strftime('%Y-%m-%d %H:%M')}\n{'='*50}\n\n{text}")
            success += 1
            print(f"OK ({len(text)} 字)")
        else:
            print("FAIL")
        time.sleep(args.delay)

    print(f"\n完成: {success}/{len(images)} 张提取成功")
    print(f"txt保存于: {output_dir}")


if __name__ == "__main__":
    main()
