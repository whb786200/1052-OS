#!/usr/bin/env python3
"""
验证 Tesseract OCR 安装
"""
import subprocess
import sys

def main():
    print("="*60)
    print("Tesseract OCR 安装验证")
    print("="*60)

    # 检查 Tesseract
    print("\n1️⃣ 检查 Tesseract 命令...")
    try:
        result = subprocess.run(
            ['tesseract', '--version'],
            capture_output=True,
            text=True,
            timeout=5
        )
        if result.returncode == 0:
            version = result.stdout.split('\n')[0]
            print(f"   ✅ {version}")
        else:
            print("   ❌ Tesseract 返回错误")
            sys.exit(1)
    except FileNotFoundError:
        print("   ❌ Tesseract 未找到")
        print("\n请安装 Tesseract：")
        print("  https://github.com/UB-Mannheim/tesseract/wiki")
        sys.exit(1)

    # 检查语言包
    print("\n2️⃣ 检查语言包...")
    try:
        result = subprocess.run(
            ['tesseract', '--list-langs'],
            capture_output=True,
            text=True,
            timeout=5
        )
        if result.returncode == 0:
            langs = result.stdout.strip().split('\n')
            print(f"   📊 已安装 {len(langs)} 种语言：")

            # 检查中文
            if 'chi_sim' in langs:
                print("   ✅ 简体中文 (chi_sim)")
            else:
                print("   ❌ 缺少简体中文 (chi_sim)")

            if 'chi_tra' in langs:
                print("   ✅ 繁体中文 (chi_tra)")

            # 显示前 10 种
            for lang in langs[:10]:
                print(f"   • {lang}")
            if len(langs) > 10:
                print(f"   ... 还有 {len(langs) - 10} 种")
        else:
            print("   ❌ 无法获取语言列表")
    except Exception as e:
        print(f"   ❌ {e}")

    # 测试 OCR
    print("\n3️⃣ 测试 OCR...")
    try:
        # 创建一个简单的测试图片
        from PIL import Image, ImageDraw, ImageFont

        img = Image.new('RGB', (200, 50), color='white')
        draw = ImageDraw.Draw(img)
        try:
            font = ImageFont.truetype("arial.ttf", 24)
        except:
            font = ImageFont.load_default()

        draw.text((10, 10), "Hello 世界", fill='black', font=font)
        img.save('test_ocr.png')

        # OCR 测试
        result = subprocess.run(
            ['tesseract', 'test_ocr.png', 'stdout', '-l', 'chi_sim'],
            capture_output=True,
            text=True,
            timeout=10
        )

        if result.returncode == 0:
            text = result.stdout.strip()
            print(f"   ✅ OCR 结果：{text}")
        else:
            print(f"   ⚠️ OCR 测试失败：{result.stderr[:200]}")

        # 清理
        import os
        os.remove('test_ocr.png')

    except ImportError:
        print("   ⚠️ 需要 Pillow 库：pip install Pillow")
    except Exception as e:
        print(f"   ❌ 测试失败：{e}")

    print("\n" + "="*60)
    print("✅ 验证完成！")
    print("="*60)
    print("\n下一步：")
    print("  1. 配置 1052 OCR 设置")
    print("  2. 运行批量 OCR：python scripts/batch_ocr_obsidian.py")

if __name__ == '__main__':
    main()
