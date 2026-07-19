"""
IMA知识库 → Obsidian Markdown 批量转换器
=========================================
功能:
  - 批量转换 PDF/DOCX/PPTX/XLSX/TXT/RTF/HTML → Markdown
  - 图片 OCR (JPG/PNG/BMP/TIF) → Markdown
  - tqdm 进度条显示
  - JSON 断点续传 (中断后重新运行从断点继续)
  - 多线程并行处理 (ThreadPoolExecutor)
  - 保持原始目录结构输出到 Obsidian 知识库
  - 转换完成后可选删除源文件

用法:
  python convert_docs_to_md.py [--workers 4] [--delete-source]

断点续传:
  状态文件保存在 {输出目录}/.conversion_checkpoint.json
  已成功的文件会自动跳过，只需重新运行即可继续
"""

import os
import sys
import json
import hashlib
import argparse
import stat as stat_module
import signal
from pathlib import Path
from datetime import datetime
from concurrent.futures import ThreadPoolExecutor, as_completed
from threading import Lock


def win_path(path):
    """Windows 长路径支持：超过 260 字符时加 \\\\?\\ 前缀"""
    if sys.platform == 'win32' and len(path) > 240 and not path.startswith('\\\\?\\'):
        return '\\\\?\\' + os.path.abspath(path)
    return path


def safe_stat(path):
    """带长路径支持的 os.stat"""
    return os.stat(win_path(path))


def safe_exists(path):
    """带长路径支持的 os.path.exists"""
    return os.path.exists(win_path(path))


def safe_walk(top):
    """带长路径支持的 os.walk"""
    top = win_path(top)
    for root, dirs, files in os.walk(top):
        # 把 \\?\ 前缀去掉再 yield，避免路径越来越长
        yield root, dirs, files


def safe_makedirs(path):
    """带长路径支持的 makedirs"""
    os.makedirs(win_path(path), exist_ok=True)


def safe_remove(path):
    """带长路径支持的 remove"""
    try:
        os.remove(win_path(path))
    except:
        pass


def safe_open_write(path):
    """带长路径支持的 open for write"""
    return open(win_path(path), 'w', encoding='utf-8')


def safe_open_read(path):
    """带长路径支持的 open for read"""
    return open(win_path(path), 'r', encoding='utf-8')

try:
    from tqdm import tqdm
except ImportError:
    print("正在安装 tqdm...")
    os.system(f"{sys.executable} -m pip install tqdm -q")
    from tqdm import tqdm

try:
    from markitdown import MarkItDown
except ImportError:
    print("正在安装 markitdown...")
    os.system(f"{sys.executable} -m pip install markitdown -q")
    from markitdown import MarkItDown

# ====== 配置 ======
SOURCE_DIR = r"F:\IMA知识库上传"
OUTPUT_DIR = r"F:\Civil Engineering Knowledge-base\IMA_Upload"
CHECKPOINT_FILE = os.path.join(OUTPUT_DIR, ".conversion_checkpoint.json")
LOG_FILE = os.path.join(OUTPUT_DIR, ".conversion_log.txt")

# 支持的文档扩展名（MarkItDown 能直接处理的）
DOC_EXTENSIONS = {
    '.pdf', '.docx', '.pptx', '.xlsx', '.xls',
    '.txt', '.rtf', '.html', '.htm', '.csv',
    '.json', '.xml', '.md',
}

# 图片扩展名（走 OCR）
IMAGE_EXTENSIONS = {'.jpg', '.jpeg', '.png', '.bmp', '.tif', '.tiff', '.gif', '.webp'}

# 需要解压的压缩包
ARCHIVE_EXTENSIONS = {'.zip', '.rar', '.7z'}

# 跳过处理的扩展名（二进制/无法转MD的格式）
MAX_FILE_SIZE_MB = 100  # 超过此大小的文件跳过转换（PDF/PPT 大文件耗时过长）

SKIP_EXTENSIONS = {
    '.dwg', '.dxf', '.dwf',  # CAD
    '.doc',  # 旧版 Word 格式 (MarkItDown 不支持)
    '.exe', '.dll', '.msi', '.bin',  # 二进制
    '.mp4', '.mov', '.avi', '.mkv', '.wmv', '.flv', '.webm', '.rmvb', '.mpg',  # 视频（单独处理）
    '.mp3', '.wav', '.wma', '.aac', '.flac', '.ogg', '.m4a',  # 音频（单独处理）
    '.zip', '.rar', '.7z',  # 压缩包（需解压后处理）
    '.psd', '.ai', '.cdr', '.skp', '.rvt', '.rfa', '.max', '.obj',  # 设计文件
    '.mpp', '.mdb', '.pst', '.vsd',  # 其他格式
    '.ttf', '.otf',  # 字体
    '.iso', '.vob',  # 光盘
    '.bak', '.tmp', '.log', '.dat',  # 临时/日志
    '.DS_Store', '.url', '.lnk',  # 系统文件
}

# ====== 工具函数 ======

print_lock = Lock()
progress_lock = Lock()

def log(msg):
    with print_lock:
        timestamp = datetime.now().strftime("%H:%M:%S")
        line = f"[{timestamp}] {msg}"
        print(line)
        try:
            with open(LOG_FILE, 'a', encoding='utf-8') as f:
                f.write(line + '\n')
        except:
            pass


def file_signature(filepath):
    """生成文件唯一签名，用于断点续传检测"""
    st = safe_stat(filepath)
    # 用 路径哈希 + 大小 + 修改时间 作为签名
    path_hash = hashlib.md5(filepath.encode('utf-8')).hexdigest()[:12]
    return f"{path_hash}_{st.st_size}_{int(st.st_mtime)}"


def load_checkpoint():
    """加载断点续传状态"""
    if safe_exists(CHECKPOINT_FILE):
        try:
            with safe_open_read(CHECKPOINT_FILE) as f:
                return json.load(f)
        except:
            return {}
    return {}


def save_checkpoint(checkpoint):
    """保存断点续传状态"""
    safe_makedirs(os.path.dirname(CHECKPOINT_FILE))
    with safe_open_write(CHECKPOINT_FILE) as f:
        json.dump(checkpoint, f, ensure_ascii=False, indent=2)


def get_output_path(source_path):
    """生成输出路径，保持目录结构"""
    rel_path = os.path.relpath(source_path, SOURCE_DIR)
    # 替换非法文件名字符
    safe_name = rel_path.replace(':', '：').replace('?', '？').replace('*', '＊')
    # 替换扩展名为 .md
    md_name = os.path.splitext(safe_name)[0] + '.md'
    return os.path.join(OUTPUT_DIR, md_name)


def convert_with_markitdown(filepath):
    """使用 MarkItDown 转换单个文件"""
    try:
        md = MarkItDown()
        result = md.convert(filepath)
        if result and result.text_content:
            return result.text_content
        return None
    except Exception as e:
        return None


def convert_image_with_markitdown(filepath):
    """使用 MarkItDown 转换图片 (OCR) - 默认只创建引用，OCR模式才识别文字"""
    try:
        md = MarkItDown()
        result = md.convert(filepath)
        if result and result.text_content and len(result.text_content.strip()) > 10:
            return result.text_content
    except:
        pass
    # OCR 失败或无内容时返回图片引用+文件名
    fname = os.path.basename(filepath)
    return f"# 图片: {fname}\n\n![]({filepath})\n\n> 文件: `{filepath}`\n> 大小: {os.path.getsize(filepath)} bytes\n> (此图片未提取文字，需 OCR 模式处理)\n"


def process_file(filepath, checkpoint, delete_source, ocr=False):
    """处理单个文件 - 供线程池调用"""
    try:
        sig = file_signature(filepath)
    except (FileNotFoundError, OSError):
        return "error", f"{filepath}: 文件不存在或路径不可用"
    ext = os.path.splitext(filepath)[1].lower()
    output_path = get_output_path(filepath)

    # 断点续传检查：如果已成功转换且文件未变化，跳过
    if output_path in checkpoint and checkpoint[output_path] == sig:
        return "skipped", filepath

    # 跳过超大文件（PDF/PPT > 100MB 耗时过长且结果差）
    try:
        fsize = safe_stat(filepath).st_size
        if fsize > MAX_FILE_SIZE_MB * 1024 * 1024:
            return "skipped", f"{filepath} (>{MAX_FILE_SIZE_MB}MB, 跳过)"
    except:
        pass

    # 确保输出目录存在
    safe_makedirs(os.path.dirname(output_path))

    try:
        if ext in DOC_EXTENSIONS:
            content = convert_with_markitdown(filepath)
        elif ext in IMAGE_EXTENSIONS:
            if ocr:
                content = convert_image_with_markitdown(filepath)
            else:
                # 非OCR模式：只创建图片引用
                fname = os.path.basename(filepath)
                content = f"# 图片: {fname}\n\n![]({filepath})\n\n> 文件: `{filepath}`\n> (OCR模式关闭，未提取文字)\n"
        else:
            return "unsupported", filepath

        if content:
            with safe_open_write(output_path) as f:
                f.write(content)

            # 更新断点续传状态
            with progress_lock:
                checkpoint[output_path] = sig
                save_checkpoint(checkpoint)

            # 删除源文件（如果指定）
            if delete_source:
                safe_remove(filepath)

            return "success", filepath
        else:
            return "failed", filepath

    except Exception as e:
        return "error", f"{filepath}: {str(e)}"


def scan_files():
    """扫描所有需要转换的文件"""
    all_files = []
    skipped_ext_count = {}

    log(f"正在扫描目录: {SOURCE_DIR}")
    pbar = tqdm(desc="扫描文件", unit="file", unit_scale=True, ncols=100, mininterval=0.5)
    for root, dirs, files in safe_walk(SOURCE_DIR):
        # 跳过隐藏目录
        dirs[:] = [d for d in dirs if not d.startswith('.') and not d.startswith('$')]

        for fname in files:
            filepath = os.path.join(root, fname)
            ext = os.path.splitext(fname)[1].lower()
            pbar.update(1)

            if ext in SKIP_EXTENSIONS:
                skipped_ext_count[ext] = skipped_ext_count.get(ext, 0) + 1
                continue

            if ext in DOC_EXTENSIONS or ext in IMAGE_EXTENSIONS:
                all_files.append(filepath)
            else:
                skipped_ext_count[ext] = skipped_ext_count.get(ext, 0) + 1

    pbar.close()
    log(f"找到 {len(all_files)} 个可转换文件")
    if skipped_ext_count:
        total_skipped = sum(skipped_ext_count.values())
        top_skipped = sorted(skipped_ext_count.items(), key=lambda x: -x[1])[:10]
        log(f"跳过 {total_skipped} 个不支持的文件 (前10: {dict(top_skipped)})")

    return all_files


def main():
    parser = argparse.ArgumentParser(description="IMA 知识库 → Obsidian Markdown 批量转换器")
    parser.add_argument('--workers', type=int, default=4, help='并行工作线程数 (默认: 4)')
    parser.add_argument('--ocr', action='store_true', help='对图片运行 OCR (默认只创建图片引用链接)')
    parser.add_argument('--delete-source', action='store_true', help='转换完成后删除源文件')
    args = parser.parse_args()

    os.makedirs(OUTPUT_DIR, exist_ok=True)
    log(f"输出目录: {OUTPUT_DIR}")
    log(f"工作线程: {args.workers}")
    log(f"图片OCR: {'开启' if args.ocr else '关闭(仅引用)'}")
    log(f"删除源文件: {args.delete_source}")
    log("=" * 60)

    # 加载断点续传
    checkpoint = load_checkpoint()
    log(f"已加载断点续传状态: {len(checkpoint)} 个已完成文件")

    # 扫描文件
    all_files = scan_files()
    if not all_files:
        log("没有需要转换的文件！")
        return

    # 过滤掉已完成的文件
    remaining = []
    skipped_count = 0
    for fp in all_files:
        try:
            sig = file_signature(fp)
        except (FileNotFoundError, OSError):
            continue
        op = get_output_path(fp)
        if op in checkpoint and checkpoint[op] == sig:
            skipped_count += 1
        else:
            remaining.append(fp)

    log(f"已完成: {skipped_count}, 待转换: {len(remaining)}, 总计: {len(all_files)}")

    if not remaining:
        log("所有文件已转换完成！")
        return

    # 多线程并行转换
    stats = {"success": 0, "failed": 0, "skipped": 0, "error": 0}

    with ThreadPoolExecutor(max_workers=args.workers) as executor:
        futures = {executor.submit(process_file, fp, checkpoint, args.delete_source, args.ocr): fp for fp in remaining}

        with tqdm(total=len(remaining), desc="转换进度", unit="file", ncols=100) as pbar:
            for future in as_completed(futures):
                status, path = future.result()
                stats[status] = stats.get(status, 0) + 1
                pbar.update(1)
                if status == "success" and stats["success"] % 100 == 0 and stats["success"] > 0:
                    pbar.set_postfix(stats=stats)

    # 汇总报告
    log("=" * 60)
    log("转换完成!")
    log(f"  成功: {stats.get('success', 0)}")
    log(f"  跳过(已存在): {stats.get('skipped', 0)}")
    log(f"  失败: {stats.get('failed', 0)}")
    log(f"  错误: {stats.get('error', 0)}")
    log(f"  断点续传状态: {CHECKPOINT_FILE}")
    log(f"  转换日志: {LOG_FILE}")

    # 最后保存一次 checkpoint
    save_checkpoint(checkpoint)


if __name__ == '__main__':
    main()
