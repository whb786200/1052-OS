# -*- coding: utf-8 -*-
"""
图片智能分类主脚本
功能：将混合图片按内容分类到7类目录，文字/网址照片提取信息后删除
用法：python -X utf8 image_classify.py <图片目录> [--dry-run] [--no-delete]
"""
import sys, io, os, json, time, base64, re, shutil, argparse, urllib.request, urllib.parse
from pathlib import Path
from datetime import datetime
from PIL import Image
from PIL.ExifTags import TAGS

sys.stdout = io.TextIOWrapper(sys.stdout.buffer, encoding="utf-8", errors="replace")

# ========== 配置 ==========
SCRIPT_DIR = Path(__file__).parent
CONFIG_FILE = SCRIPT_DIR / "image_classify_config.json"

# 百度OCR配置（从huyu-project skill复用）
BAIDU_OCR_API_KEY = os.environ.get('BAIDU_OCR_API_KEY', 'EgrmQaHCpEam3Lr5Eiyezig3')
BAIDU_OCR_SECRET_KEY = os.environ.get('BAIDU_OCR_SECRET_KEY', 'mQUCapuKYtknQtYcf9z6O9ZtLF85G2ZM')

IMAGE_EXTENSIONS = {".jpg", ".jpeg", ".png", ".webp", ".bmp", ".gif"}


def load_config():
    if CONFIG_FILE.exists():
        with open(CONFIG_FILE, "r", encoding="utf-8") as f:
            return json.load(f)
    return {
        "provider": "local_clip",
        "delete_after_extract": True,
        "ocr_delay": 0.5,
        "categories": ["施工类", "风景类", "人物类", "动物类"],
        "construction_keywords": ["塔吊", "安全帽", "工地", "脚手架", "混凝土", "钢筋", "模板", "施工", "建筑", "搅拌车", "挖掘机"]
    }


# ========== 百度OCR ==========
def get_baidu_access_token():
    """获取百度OCR access_token（带缓存）"""
    url = f"https://aip.baidubce.com/oauth/2.0/token?grant_type=client_credentials&client_id={BAIDU_OCR_API_KEY}&client_secret={BAIDU_OCR_SECRET_KEY}"
    try:
        req = urllib.request.Request(url)
        with urllib.request.urlopen(req, timeout=10) as resp:
            return json.loads(resp.read().decode())["access_token"]
    except Exception as e:
        print(f"  [WARN] 百度OCR token获取失败: {e}")
        return None


def ocr_image(image_path: str, token: str) -> str:
    """调用百度OCR识别图片文字"""
    url = f"https://aip.baidubce.com/rest/2.0/ocr/v1/general_basic?access_token={token}"
    
    with open(image_path, "rb") as f:
        img_data = base64.b64encode(f.read()).decode()
    
    body = f"image={urllib.parse.quote_plus(img_data)}".encode("utf-8")
    req = urllib.request.Request(url, data=body, headers={"Content-Type": "application/x-www-form-urlencoded"})
    
    try:
        with urllib.request.urlopen(req, timeout=15) as resp:
            result = json.loads(resp.read().decode())
            words = [item["words"] for item in result.get("words_result", [])]
            return "\n".join(words)
    except Exception as e:
        print(f"  [WARN] OCR失败: {image_path} - {e}")
        return ""


# ========== 图片分析 ==========
def get_image_info(image_path):
    """获取图片尺寸和EXIF时间"""
    try:
        with Image.open(image_path) as img:
            width, height = img.size
            ratio = width / height if height > 0 else 1
            
            exif_time = None
            if hasattr(img, "_getexif") and img._getexif():
                for tag_id, value in img._getexif().items():
                    tag = TAGS.get(tag_id, tag_id)
                    if tag == "DateTimeOriginal":
                        try:
                            exif_time = datetime.strptime(value, "%Y:%m:%d %H:%M:%S")
                        except:
                            pass
            
            file_time = datetime.fromtimestamp(os.path.getmtime(image_path))
            
            return {
                "width": width,
                "height": height,
                "ratio": ratio,
                "exif_time": exif_time,
                "file_time": file_time,
                "sort_time": exif_time or file_time
            }
    except Exception as e:
        print(f"  [WARN] 无法读取图片信息: {image_path} - {e}")
        return {
            "width": 0, "height": 0, "ratio": 1,
            "exif_time": None,
            "file_time": datetime.fromtimestamp(os.path.getmtime(image_path)),
            "sort_time": datetime.fromtimestamp(os.path.getmtime(image_path))
        }


def is_wechat_screenshot(filename, ratio):
    """判断是否为微信截图"""
    name_lower = filename.lower()
    if any(kw in name_lower for kw in ["截图", "screenshot", "capture", "wechat"]):
        return True
    if ratio > 2.5:
        return True
    return False


def is_url_photo(text):
    """判断OCR文字是否包含网址"""
    patterns = [
        r"https?://[^\s]+",
        r"www\.[^\s]+",
        r"点击链接",
        r"复制链接",
        r"扫码",
        r"长按识别",
        r"访问网址",
    ]
    for p in patterns:
        if re.search(p, text, re.IGNORECASE):
            return True
    return False


def is_text_photo(text):
    """判断是否为文字照片（文字行数>=5）"""
    lines = [l.strip() for l in text.strip().split("\n") if l.strip()]
    return len(lines) >= 5


def extract_useful_info(text):
    """从文字中提取有用信息"""
    urls = re.findall(r"https?://[^\s]+", text, re.IGNORECASE)
    urls += re.findall(r"www\.[^\s]+\.[a-z]{2,}", text, re.IGNORECASE)
    
    lines = [l.strip() for l in text.strip().split("\n") if l.strip()]
    
    result = []
    if urls:
        result.append("=== 提取的链接 ===")
        for u in urls:
            result.append(u)
    if lines:
        result.append("=== 图片文字内容 ===")
        result.extend(lines)
    
    return "\n".join(result)


# ========== 多模态模型分类 ==========
def classify_with_multimodal(image_path: str, config: dict) -> str:
    """调用多模态模型分类图片"""
    provider = config.get("provider", "local_clip")
    categories = config.get("categories", ["施工类", "风景类", "人物类", "动物类"])
    keywords = config.get("construction_keywords", [])
    
    if provider == "local_clip":
        return classify_with_clip(image_path, categories, keywords)
    
    # API方式
    try:
        api_key = config.get("api_key", "")
        api_base = config.get("api_base", "")
        model = config.get("model", "qwen-vl-max")
        
        if not api_key:
            return "未分类"
        
        # 图片转base64
        ext = Path(image_path).suffix.lower()
        mime_map = {".jpg": "image/jpeg", ".jpeg": "image/jpeg", ".png": "image/png", ".webp": "image/webp", ".bmp": "image/bmp", ".gif": "image/gif"}
        mime = mime_map.get(ext, "image/jpeg")
        
        with open(image_path, "rb") as f:
            img_b64 = base64.b64encode(f.read()).decode()
        
        prompt = f"请判断这张图片属于以下哪一类，只回复类别名称，不要有任何其他文字：{', '.join(categories)}"
        
        payload = {
            "model": model,
            "messages": [
                {
                    "role": "user",
                    "content": [
                        {"type": "image_url", "image_url": {"url": f"data:{mime};base64,{img_b64}"}},
                        {"type": "text", "text": prompt}
                    ]
                }
            ],
            "max_tokens": 50,
            "temperature": 0
        }
        
        url = f"{api_base.rstrip('/')}/chat/completions"
        data = json.dumps(payload, ensure_ascii=False).encode("utf-8")
        req = urllib.request.Request(url, data=data, headers={
            "Content-Type": "application/json",
            "Authorization": f"Bearer {api_key}"
        })
        
        with urllib.request.urlopen(req, timeout=30) as resp:
            result = json.loads(resp.read().decode())
            content = result["choices"][0]["message"]["content"].strip()
            
            # 匹配类别
            for cat in categories:
                if cat in content:
                    return cat
            
            return content if content in categories else "未分类"
            
    except Exception as e:
        print(f"  [WARN] 多模态分类失败: {image_path} - {e}")
        return "未分类"


def classify_with_clip(image_path, categories, keywords):
    """本地CLIP分类（降级方案）"""
    # 简单基于文件名和目录名推断（不依赖CLIP库）
    name = Path(image_path).stem.lower()
    parent = Path(image_path).parent.name.lower()
    combined = name + " " + parent
    
    for kw in keywords:
        if kw in combined:
            return "施工类"
    
    for kw in ["风景", "风景照", "landscape", "湖", "山", "海", " sunset", "日出"]:
        if kw in combined:
            return "风景类"
    
    return "未分类"


# ========== 主流程 ==========
def collect_images(source_dir: Path):
    """收集所有图片文件"""
    images = []
    for f in source_dir.iterdir():
        if f.is_file() and f.suffix.lower() in IMAGE_EXTENSIONS:
            images.append(f)
    return sorted(images, key=lambda x: x.name)


def classify_images(source_dir: Path, dry_run=False, no_delete=False, config=None):
    """主分类流程"""
    if config is None:
        config = load_config()
    
    images = collect_images(source_dir)
    total = len(images)
    if total == 0:
        print("未找到图片文件")
        return {}
    
    print(f"找到 {total} 张图片，开始分类...")
    
    # 获取百度OCR token
    ocr_token = get_baidu_access_token()
    if not ocr_token:
        print("[WARN] 百度OCR不可用，文字/网址照片将无法自动识别")
    
    results = {
        "微信截图": [], "文字照片": [], "网址照片": [],
        "施工类": [], "风景类": [], "人物类": [], "动物类": [],
        "未分类": []
    }
    extracted_texts = []
    deleted_count = 0
    
    for i, img_path in enumerate(images, 1):
        name = img_path.name
        print(f"  [{i}/{total}] {name}...", end=" ")
        
        # 获取图片信息
        info = get_image_info(str(img_path))
        
        # 1. 判断微信截图
        if is_wechat_screenshot(name, info["ratio"]):
            results["微信截图"].append({"path": str(img_path), "time": info["sort_time"]})
            print("微信截图")
            continue
        
        # 2. OCR判断文字/网址照片
        category = None
        if ocr_token:
            text = ocr_image(str(img_path), ocr_token)
            time.sleep(config.get("ocr_delay", 0.5))
            
            if is_url_photo(text):
                category = "网址照片"
            elif is_text_photo(text):
                category = "文字照片"
        
        if category in ("网址照片", "文字照片"):
            results[category].append({"path": str(img_path), "time": info["sort_time"]})
            # 提取文字
            useful = extract_useful_info(text)
            txt_path = str(img_path).rsplit(".", 1)[0] + ".txt"
            extracted_texts.append({"img": str(img_path), "txt": txt_path, "content": useful})
            
            if not dry_run and not no_delete and config.get("delete_after_extract", True):
                try:
                    with open(txt_path, "w", encoding="utf-8") as f:
                        f.write(useful)
                    os.remove(str(img_path))
                    deleted_count += 1
                    print(f"{category} (已提取文字并删除)")
                except Exception as e:
                    print(f"{category} (提取失败: {e})")
            else:
                print(f"{category} (已提取文字)")
            continue
        
        # 3. 多模态模型分类
        cat = classify_with_multimodal(str(img_path), config)
        if cat not in results:
            cat = "未分类"
        results[cat].append({"path": str(img_path), "time": info["sort_time"]})
        print(cat)
    
    # 施工类按时间排序
    results["施工类"].sort(key=lambda x: x["time"])
    
    # 输出报告
    print("\n" + "=" * 50)
    print("分类报告")
    print("=" * 50)
    total_classified = 0
    for cat, items in results.items():
        if items:
            print(f"  {cat}: {len(items)} 张")
            total_classified += len(items)
    print(f"  合计: {total_classified} 张")
    print(f"  已提取文字并删除: {deleted_count} 张")
    print(f"  剩余图片: {total - deleted_count} 张")
    
    return results


def execute_classify(source_dir: Path, results: dict, dry_run=False):
    """执行分类移动/重命名"""
    if dry_run:
        print("\n[DRY RUN] 以下为模拟操作，不实际执行:")
        for cat, items in results.items():
            if not items:
                continue
            target = source_dir / cat
            print(f"\n  → {cat}/ ({len(items)} 张)")
            for item in items[:5]:
                print(f"    {Path(item['path']).name}")
            if len(items) > 5:
                print(f"    ... 还有 {len(items)-5} 张")
        return
    
    for cat, items in results.items():
        if not items:
            continue
        
        target = source_dir / cat
        target.mkdir(parents=True, exist_ok=True)
        
        if cat == "施工类":
            # 按时间重命名
            for i, item in enumerate(items, 1):
                t = item["time"]
                ext = Path(item["path"]).suffix
                new_name = f"施工_{t.strftime('%Y%m%d')}_{i:03d}{ext}"
                new_path = target / new_name
                
                if str(item["path"]) != str(new_path):
                    try:
                        shutil.move(item["path"], new_path)
                    except Exception as e:
                        print(f"  [ERROR] 移动失败: {item['path']} → {new_path}: {e}")
        else:
            for item in items:
                try:
                    new_path = target / Path(item["path"]).name
                    if not new_path.exists():
                        shutil.move(item["path"], new_path)
                    else:
                        # 重名处理
                        stem = Path(item["path"]).stem
                        ext = Path(item["path"]).suffix
                        new_path = target / f"{stem}_1{ext}"
                        shutil.move(item["path"], new_path)
                except Exception as e:
                    print(f"  [ERROR] 移动失败: {item['path']}: {e}")
    
    print(f"\n分类完成！已创建目录：微信截图/ 文字照片/ 网址照片/ 施工类/ 风景类/ 人物类/ 动物类/ 未分类/")


def save_report(source_dir: Path, results: dict, report_file: str):
    """保存分类报告"""
    report = {
        "source_dir": str(source_dir),
        "timestamp": datetime.now().isoformat(),
        "total": sum(len(v) for v in results.values()),
        "classified": {k: len(v) for k, v in results.items() if v},
        "details": {}
    }
    for cat, items in results.items():
        if items:
            report["details"][cat] = [
                {"file": Path(i["path"]).name, "time": i["time"].strftime("%Y-%m-%d %H:%M:%S")}
                for i in items
            ]
    
    with open(report_file, "w", encoding="utf-8") as f:
        json.dump(report, f, ensure_ascii=False, indent=2)
    print(f"\n报告已保存: {report_file}")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description="图片智能分类")
    parser.add_argument("source_dir", help="图片目录路径")
    parser.add_argument("--dry-run", action="store_true", help="只生成报告不执行")
    parser.add_argument("--no-delete", action="store_true", help="不删除文字/网址照片原图")
    args = parser.parse_args()
    
    source = Path(args.source_dir)
    if not source.exists():
        print(f"目录不存在: {source}")
        sys.exit(1)
    
    config = load_config()
    results = classify_images(source, dry_run=args.dry_run, no_delete=args.no_delete, config=config)
    
    # 保存报告
    report_file = SCRIPT_DIR / f"classify_report_{datetime.now().strftime('%Y%m%d_%H%M%S')}.json"
    save_report(source, results, str(report_file))
    
    if not args.dry_run:
        execute_classify(source, results, dry_run=args.dry_run)
