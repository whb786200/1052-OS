"""
IMA 视频/音频 → Markdown 批量转录器
====================================
功能:
  - 扫描视频/音频文件, 提取音频 → Whisper 语音识别 → Markdown
  - ffmpeg 提取音频 + faster-whisper 转录
  - tqdm 进度条
  - JSON 断点续传
  - 多线程并行 (ThreadPoolExecutor)
  - 完成后可选删除源文件

用法:
  python convert_media_to_md.py [--model base] [--device cpu] [--workers 2] [--delete-source]

模型选择 (速度 vs 精度):
  tiny:    最快, ~1GB VRAM, 适合短音频
  base:    推荐平衡, ~1GB VRAM
  small:   ~2GB VRAM
  medium:  ~5GB VRAM
  large:   最准确, ~10GB VRAM

断点续传:
  状态在 {输出目录}/.media_checkpoint.json
"""

import os
import sys
import json
import hashlib
import argparse
import subprocess
import shutil
from pathlib import Path
from datetime import datetime
from concurrent.futures import ThreadPoolExecutor, as_completed
from threading import Lock

# ====== Windows 长路径支持 ======

def win_path(path):
    if sys.platform == 'win32' and len(path) > 240 and not path.startswith('\\\\?\\'):
        return '\\\\?\\' + os.path.abspath(path)
    return path

def safe_stat(path):
    return os.stat(win_path(path))

def safe_exists(path):
    return os.path.exists(win_path(path))

def safe_walk(top):
    top = win_path(top)
    for root, dirs, files in os.walk(top):
        yield root, dirs, files

def safe_makedirs(path):
    os.makedirs(win_path(path), exist_ok=True)

def safe_remove(path):
    try:
        os.remove(win_path(path))
    except:
        pass

def safe_open_write(path):
    return open(win_path(path), 'w', encoding='utf-8')

def safe_open_read(path):
    return open(win_path(path), 'r', encoding='utf-8')

try:
    from tqdm import tqdm
except ImportError:
    os.system(f"{sys.executable} -m pip install tqdm -q")
    from tqdm import tqdm

# ====== 配置 ======
SOURCE_DIR = r"F:\IMA知识库上传"
OUTPUT_DIR = r"F:\Civil Engineering Knowledge-base\IMA_Upload"
AUDIO_CACHE_DIR = os.path.join(OUTPUT_DIR, ".audio_cache")
CHECKPOINT_FILE = os.path.join(OUTPUT_DIR, ".media_checkpoint.json")
LOG_FILE = os.path.join(OUTPUT_DIR, ".media_conversion_log.txt")

MEDIA_EXTENSIONS = {
    '.mp4', '.mov', '.avi', '.mkv', '.wmv', '.flv', '.webm', '.rmvb', '.mpg', '.mpeg',
    '.mp3', '.wav', '.wma', '.aac', '.flac', '.ogg', '.m4a', '.m4v', '.3gp',
}

print_lock = Lock()
progress_lock = Lock()


def log(msg):
    with print_lock:
        ts = datetime.now().strftime("%H:%M:%S")
        line = f"[{ts}] {msg}"
        print(line)
        try:
            with open(LOG_FILE, 'a', encoding='utf-8') as f:
                f.write(line + '\n')
        except:
            pass


def file_signature(filepath):
    st = safe_stat(filepath)
    return f"{hashlib.md5(filepath.encode()).hexdigest()[:12]}_{st.st_size}_{int(st.st_mtime)}"


def load_checkpoint():
    if safe_exists(CHECKPOINT_FILE):
        try:
            with safe_open_read(CHECKPOINT_FILE) as f:
                return json.load(f)
        except:
            return {}
    return {}


def save_checkpoint(cp):
    safe_makedirs(os.path.dirname(CHECKPOINT_FILE))
    with safe_open_write(CHECKPOINT_FILE) as f:
        json.dump(cp, f, ensure_ascii=False, indent=2)


def get_output_path(source_path):
    rel = os.path.relpath(source_path, SOURCE_DIR)
    safe = rel.replace(':', '：').replace('?', '？').replace('*', '＊')
    name = os.path.splitext(safe)[0] + '.md'
    return os.path.join(OUTPUT_DIR, name)


def extract_audio(video_path, audio_path):
    """用 ffmpeg 提取音频为 16kHz WAV"""
    safe_makedirs(os.path.dirname(audio_path))
    cmd = [
        'ffmpeg', '-y', '-i', video_path,
        '-vn', '-acodec', 'pcm_s16le',
        '-ar', '16000', '-ac', '1',
        '-loglevel', 'error',
        audio_path
    ]
    subprocess.run(cmd, check=True, capture_output=True)


def transcribe_audio(audio_path, model, device):
    """用 faster-whisper 转录"""
    try:
        from faster_whisper import WhisperModel
    except ImportError:
        log("正在安装 faster-whisper...")
        os.system(f"{sys.executable} -m pip install faster-whisper -q")
        from faster_whisper import WhisperModel

    model_obj = WhisperModel(model, device=device, compute_type="int8" if device == "cpu" else "float16")
    segments, info = model_obj.transcribe(audio_path, language="zh", beam_size=5)
    text_parts = []
    for seg in segments:
        text_parts.append(f"[{format_time(seg.start)}] {seg.text.strip()}")
    return "\n".join(text_parts), info


def format_time(seconds):
    h = int(seconds // 3600)
    m = int((seconds % 3600) // 60)
    s = int(seconds % 60)
    if h > 0:
        return f"{h}:{m:02d}:{s:02d}"
    return f"{m}:{s:02d}"


def get_video_duration(video_path):
    """用 ffprobe 获取视频时长"""
    cmd = [
        'ffprobe', '-v', 'error', '-show_entries',
        'format=duration', '-of', 'default=noprint_wrappers=1:nokey=1',
        video_path
    ]
    try:
        result = subprocess.run(cmd, capture_output=True, text=True)
        return float(result.stdout.strip())
    except:
        return 0


def process_media(filepath, checkpoint, model, device, delete_source):
    """处理单个视频/音频文件"""
    try:
        sig = file_signature(filepath)
    except (FileNotFoundError, OSError):
        return "error", f"{filepath}: 文件不存在"
    output_path = get_output_path(filepath)

    # 断点续传检查
    if output_path in checkpoint and checkpoint[output_path] == sig:
        return "skipped", filepath

    safe_makedirs(os.path.dirname(output_path))
    os.makedirs(AUDIO_CACHE_DIR, exist_ok=True)

    try:
        # 获取时长
        duration = get_video_duration(filepath)
        base_name = os.path.splitext(os.path.basename(filepath))[0]

        # 提取音频
        audio_path = os.path.join(AUDIO_CACHE_DIR, f"{base_name}_{os.urandom(4).hex()}.wav")
        if os.path.splitext(filepath)[1].lower() not in ('.mp3', '.wav', '.m4a', '.flac', '.ogg', '.aac'):
            extract_audio(filepath, audio_path)
        else:
            # 已经是音频文件，直接复制
            import shutil
            os.makedirs(os.path.dirname(audio_path), exist_ok=True)
            shutil.copy2(filepath, audio_path)

        # 转录
        text, info = transcribe_audio(audio_path, model, device)

        # 生成 Markdown
        md_content = f"""# {base_name}

> **来源**: `{filepath}`
> **时长**: {format_time(duration)}
> **转录模型**: {model}
> **转录时间**: {datetime.now().strftime('%Y-%m-%d %H:%M:%S')}

---

## 转录全文

{text}

---
*由 faster-whisper ({model}) 自动转录生成*
"""
        with safe_open_write(output_path) as f:
            f.write(md_content)

        # 清理缓存音频
        safe_remove(audio_path)

        # 更新 checkpoint
        with progress_lock:
            checkpoint[output_path] = sig
            save_checkpoint(checkpoint)

        # 删除源文件
        if delete_source:
            safe_remove(filepath)

        return "success", filepath

    except Exception as e:
        return "error", f"{filepath}: {str(e)}"


def scan_media():
    """扫描所有需要转换的媒体文件"""
    all_files = []
    log(f"正在扫描媒体文件: {SOURCE_DIR}")
    pbar = tqdm(desc="扫描媒体", unit="file", unit_scale=True, ncols=100, mininterval=0.5)
    for root, dirs, files in safe_walk(SOURCE_DIR):
        dirs[:] = [d for d in dirs if not d.startswith('.')]
        for fname in files:
            pbar.update(1)
            ext = os.path.splitext(fname)[1].lower()
            if ext in MEDIA_EXTENSIONS:
                all_files.append(os.path.join(root, fname))

    pbar.close()
    log(f"找到 {len(all_files)} 个媒体文件")
    return all_files


def main():
    parser = argparse.ArgumentParser(description="视频/音频 → Markdown 批量转录器")
    parser.add_argument('--model', default='base', choices=['tiny', 'base', 'small', 'medium', 'large'],
                        help='Whisper 模型大小 (默认: base)')
    parser.add_argument('--device', default='cpu', choices=['cpu', 'cuda'],
                        help='计算设备 (默认: cpu, 有 NVIDIA GPU 用 cuda)')
    parser.add_argument('--workers', type=int, default=1, help='并行线程数 (默认: 1)')
    parser.add_argument('--delete-source', action='store_true', help='转录完成后删除源文件')
    args = parser.parse_args()

    safe_makedirs(OUTPUT_DIR)
    safe_makedirs(AUDIO_CACHE_DIR)

    log(f"输出目录: {OUTPUT_DIR}")
    log(f"Whisper 模型: {args.model}, 设备: {args.device}")
    log(f"工作线程: {args.workers}")
    log("=" * 60)

    checkpoint = load_checkpoint()
    log(f"已加载断点续传: {len(checkpoint)} 个已完成")

    all_files = scan_media()
    if not all_files:
        log("没有媒体文件需要转换！")
        return

    remaining = []
    skipped = 0
    for fp in all_files:
        try:
            sig = file_signature(fp)
        except (FileNotFoundError, OSError):
            continue
        op = get_output_path(fp)
        if op in checkpoint and checkpoint[op] == sig:
            skipped += 1
        else:
            remaining.append(fp)

    log(f"已完成: {skipped}, 待转换: {len(remaining)}, 总计: {len(all_files)}")

    if not remaining:
        log("所有媒体文件已转换完成！")
        return

    stats = {"success": 0, "error": 0, "skipped": 0}

    with ThreadPoolExecutor(max_workers=args.workers) as executor:
        futures = {
            executor.submit(process_media, fp, checkpoint, args.model, args.device, args.delete_source): fp
            for fp in remaining
        }
        with tqdm(total=len(remaining), desc="转录进度", unit="file", ncols=100) as pbar:
            for future in as_completed(futures):
                status, path = future.result()
                stats[status] = stats.get(status, 0) + 1
                pbar.update(1)
                if stats.get("success", 0) % 20 == 0 and stats.get("success", 0) > 0:
                    pbar.set_postfix(stats=stats)

    log("=" * 60)
    log("转录完成!")
    for k, v in stats.items():
        log(f"  {k}: {v}")
    log(f"  断点续传: {CHECKPOINT_FILE}")


if __name__ == '__main__':
    main()
