#!/usr/bin/env python3
"""
Obsidian 知识库批量 OCR 转化脚本
支持 PDF、图片（png/jpg/jpeg/tiff/bmp）

使用方法：
    python batch_ocr_obsidian.py --source "F:\Civil Engineering Knowledge-base" --output "F:\Civil Engineering Knowledge-base_OCR"

参数：
    --source      源目录（默认：F:\Civil Engineering Knowledge-base）
    --output      输出目录（默认：{source}_OCR）
    --lang        OCR 语言（默认：chi_sim）
    --skip-existing  跳过已存在的文件（默认：False）
    --dry-run     仅显示将要处理的文件，不执行 OCR
"""

import argparse
import os
import sys
import json
import subprocess
from pathlib import Path
from datetime import datetime
from typing import List, Tuple

try:
    from PIL import Image
    import fitz  # PyMuPDF
except ImportError as e:
    print(f"❌ 缺少依赖：{e}")
    print("请安装：pip install Pillow PyMuPDF")
    sys.exit(1)


# 支持的文件扩展名
IMAGE_EXTENSIONS = {'.png', '.jpg', '.jpeg', '.tiff', '.tif', '.bmp', '.webp'}
PDF_EXTENSIONS = {'.pdf'}

# Obsidian Frontmatter 模板
def generate_frontmatter(file_path: str, ocr_lang: str) -> str:
    """生成 Obsidian 格式的 Frontmatter"""
    filename = Path(file_path).stem
    source_rel = file_path
    ocr_date = datetime.now().strftime('%Y-%m-%d')

    frontmatter = f"""---
title: "{filename}"
source: "{source_rel}"
ocr_engine: "tesseract"
ocr_lang: "{ocr_lang}"
ocr_date: "{ocr_date}"
tags: [ocr, civil-engineering]
---

"""
    return frontmatter


def check_tesseract() -> bool:
    """检查 Tesseract 是否安装"""
    try:
        result = subprocess.run(
            ['tesseract', '--version'],
            capture_output=True,
            text=True,
            timeout=5
        )
        if result.returncode == 0:
            version = result.stdout.split('\n')[0]
            print(f"✅ Tesseract 已安装：{version}")
            return True
        else:
            print("❌ Tesseract 未正确安装")
            return False
    except FileNotFoundError:
        print("❌ Tesseract 未找到，请先安装并添加到 PATH")
        return False
    except Exception as e:
        print(f"❌ 检查 Tesseract 时出错：{e}")
        return False


def pdf_to_images(pdf_path: str, output_dir: str, dpi: int = 300) -> List[str]:
    """将 PDF 转换为图片"""
    image_paths = []
    try:
        doc = fitz.open(pdf_path)
        print(f"  📄 PDF 共 {len(doc)} 页")

        for page_num in range(len(doc)):
            page = doc[page_num]
            # 提高分辨率以获得更好的 OCR 效果
            mat = fitz.Matrix(dpi / 72, dpi / 72)
            pix = page.get_pixmap(matrix=mat)

            # 保存图片
            image_path = os.path.join(
                output_dir,
                f"{Path(pdf_path).stem}_page_{page_num + 1:04d}.png"
            )
            pix.save(image_path)
            image_paths.append(image_path)
            print(f"    ✅ 第 {page_num + 1}/{len(doc)} 页已转换")

        doc.close()
    except Exception as e:
        print(f"  ❌ PDF 转换失败：{e}")

    return image_paths


def ocr_image(image_path: str, lang: str = 'chi_sim') -> str:
    """使用 Tesseract 对图片进行 OCR"""
    try:
        result = subprocess.run(
            ['tesseract', image_path, 'stdout', '-l', lang, '--psm', '6'],
            capture_output=True,
            text=True,
            timeout=60
        )

        if result.returncode == 0:
            return result.stdout.strip()
        else:
            print(f"    ⚠️ OCR 警告：{result.stderr[:200]}")
            return result.stdout.strip()
    except subprocess.TimeoutExpired:
        print(f"    ⏰ OCR 超时（60秒）")
        return ""
    except Exception as e:
        print(f"    ❌ OCR 失败：{e}")
        return ""


def process_file(
    file_path: str,
    output_dir: str,
    lang: str,
    temp_dir: str,
    skip_existing: bool = False
) -> Tuple[bool, str]:
    """
    处理单个文件（PDF 或图片）

    Returns:
        (success, output_path)
    """
    file_path = Path(file_path)
    output_md = Path(output_dir) / f"{file_path.stem}.md"

    # 检查是否跳过已存在
    if skip_existing and output_md.exists():
        print(f"  ⏭️ 跳过（已存在）：{file_path.name}")
        return True, str(output_md)

    # 确保输出目录存在
    output_md.parent.mkdir(parents=True, exist_ok=True)

    # 生成 Frontmatter
    frontmatter = generate_frontmatter(str(file_path), lang)
    content_parts = [frontmatter, f"# {file_path.stem}\n"]

    try:
        if file_path.suffix.lower() in PDF_EXTENSIONS:
            # 处理 PDF
            print(f"  📄 转换 PDF：{file_path.name}")
            image_paths = pdf_to_images(str(file_path), temp_dir)

            if not image_paths:
                return False, ""

            print(f"  🔍 开始 OCR（{len(image_paths)} 页）...")
            for i, img_path in enumerate(image_paths, 1):
                print(f"    [{i}/{len(image_paths)}] 识别中...", end=" ")
                text = ocr_image(img_path, lang)

                if text:
                    content_parts.append(f"\n## 第 {i} 页\n\n{text}\n")
                    print("✅")
                else:
                    content_parts.append(f"\n## 第 {i} 页\n\n*（未识别到文字）*\n")
                    print("⚠️ 无文字")

                # 清理临时图片
                try:
                    os.remove(img_path)
                except:
                    pass

        elif file_path.suffix.lower() in IMAGE_EXTENSIONS:
            # 处理图片
            print(f"  🖼️ OCR 图片：{file_path.name}")
            text = ocr_image(str(file_path), lang)

            if text:
                content_parts.append(f"\n{text}\n")
                print(f"  ✅ OCR 完成（{len(text)} 字符）")
            else:
                content_parts.append("\n*（未识别到文字）*\n")
                print(f"  ⚠️ 无文字")

        else:
            print(f"  ⚠️ 不支持的文件类型：{file_path.suffix}")
            return False, ""

        # 保存 Markdown
        output_md.write_text('\n'.join(content_parts), encoding='utf-8')
        print(f"  💾 已保存：{output_md.name}")
        return True, str(output_md)

    except Exception as e:
        print(f"  ❌ 处理失败：{e}")
        return False, ""


def find_files(source_dir: str) -> List[Path]:
    """查找所有需要 OCR 的文件"""
    source_path = Path(source_dir)
    files = []

    # 遍历所有子目录
    for ext in IMAGE_EXTENSIONS | PDF_EXTENSIONS:
        files.extend(source_path.rglob(f"*{ext}"))

    # 按路径排序
    return sorted(files)


def main():
    parser = argparse.ArgumentParser(description='Obsidian 知识库批量 OCR 转化')
    parser.add_argument('--source', default=r'F:\Civil Engineering Knowledge-base',
                        help='源目录')
    parser.add_argument('--output', default=None,
                        help='输出目录（默认：{source}_OCR）')
    parser.add_argument('--lang', default='chi_sim',
                        help='OCR 语言（默认：chi_sim）')
    parser.add_argument('--skip-existing', action='store_true',
                        help='跳过已存在的文件')
    parser.add_argument('--dry-run', action='store_true',
                        help='仅显示文件列表，不执行 OCR')
    parser.add_argument('--limit', type=int, default=0,
                        help='限制处理文件数（0=全部）')

    args = parser.parse_args()

    # 设置输出目录
    if args.output is None:
        args.output = f"{args.source}_OCR"

    # 检查 Tesseract
    if not args.dry_run and not check_tesseract():
        print("\n请先安装 Tesseract OCR：")
        print("  查看：TESSERACT_INSTALL.md")
        sys.exit(1)

    # 查找文件
    print(f"\n🔍 扫描目录：{args.source}")
    files = find_files(args.source)
    print(f"📊 找到 {len(files)} 个文件")

    if args.limit > 0:
        files = files[:args.limit]
        print(f"🔢 限制处理前 {args.limit} 个文件")

    if args.dry_run:
        print("\n=== Dry Run 模式 ===")
        for i, f in enumerate(files, 1):
            print(f"{i}. {f.relative_to(args.source)}")
        print(f"\n共 {len(files)} 个文件")
        return

    # 创建临时目录
    temp_dir = os.path.join(args.output, '.temp_ocr')
    os.makedirs(temp_dir, exist_ok=True)

    # 处理文件
    print(f"\n🚀 开始 OCR 转化")
    print(f"📁 输出目录：{args.output}\n")

    success_count = 0
    fail_count = 0

    for i, file_path in enumerate(files, 1):
        print(f"[{i}/{len(files)}] {file_path.relative_to(args.source)}")
        success, _ = process_file(
            str(file_path),
            args.output,
            args.lang,
            temp_dir,
            args.skip_existing
        )

        if success:
            success_count += 1
        else:
            fail_count += 1
        print()

    # 清理临时目录
    try:
        os.rmdir(temp_dir)
    except:
        pass

    # 统计
    print("\n" + "="*50)
    print(f"✅ 成功：{success_count}")
    print(f"❌ 失败：{fail_count}")
    print(f"📊 总计：{len(files)}")
    print(f"📁 输出：{args.output}")
    print("="*50)


if __name__ == '__main__':
    main()
