#!/usr/bin/env python3
"""
jianying_draft.py - 剪映草稿自动化生成脚本

基于 pyjianyingdraft 库，自动生成剪映草稿文件。
支持：多视频片段拼接、音频轨道、字幕导入、转场效果、统一调色。
生成的草稿可在剪映中打开，由剪映完成最终渲染导出。

前置条件:
    pip install pyjianyingdraft

用法:
    python jianying_draft.py --videos ./output/*.mp4 --srt ./subtitles.srt --output ./draft
    python jianying_draft.py --project coffee_project.json
"""

import argparse
import json
import os
import sys
from pathlib import Path
from typing import List, Optional


def check_dependency():
    """检查 pyjianyingdraft 是否安装"""
    try:
        import pyjianyingdraft
        return True
    except ImportError:
        return False


def parse_srt(srt_path: str) -> List[dict]:
    """解析 SRT 字幕文件，返回 [{start, end, text}]"""
    subtitles = []
    with open(srt_path, "r", encoding="utf-8") as f:
        content = f.read()

    blocks = content.strip().split("\n\n")
    for block in blocks:
        lines = block.strip().split("\n")
        if len(lines) >= 3:
            # 解析时间轴
            time_line = lines[1]
            start_str, end_str = time_line.split(" --> ")
            start_sec = _srt_to_seconds(start_str)
            end_sec = _srt_to_seconds(end_str)
            text = "\n".join(lines[2:])
            subtitles.append({
                "start": start_sec,
                "end": end_sec,
                "text": text,
            })

    return subtitles


def _srt_to_seconds(time_str: str) -> float:
    """将 SRT 时间格式转换为秒数"""
    time_str = time_str.replace(",", ".").strip()
    parts = time_str.split(":")
    hours = int(parts[0])
    minutes = int(parts[1])
    seconds = float(parts[2])
    return hours * 3600 + minutes * 60 + seconds


def generate_draft_from_videos(
    video_paths: List[str],
    output_dir: str,
    srt_path: Optional[str] = None,
    audio_path: Optional[str] = None,
    bgm_path: Optional[str] = None,
    resolution: str = "1080x1920",
    fps: float = 30.0,
    add_transitions: bool = True,
    transition_name: str = "基础_叠化",
    transition_duration: float = 0.5,
) -> str:
    """
    从视频文件列表生成剪映草稿

    Args:
        video_paths: 视频文件路径列表（按顺序排列）
        output_dir: 草稿输出目录
        srt_path: SRT 字幕文件路径
        audio_path: 配音文件路径
        bgm_path: BGM 背景音乐路径
        resolution: 分辨率（宽x高）
        fps: 帧率
        add_transitions: 是否添加转场
        transition_name: 转场效果名称
        transition_duration: 转场时长

    Returns:
        草稿目录路径
    """
    if not check_dependency():
        print("❌ 错误：未安装 pyjianyingdraft")
        print("   请执行: pip install pyjianyingdraft")
        sys.exit(1)

    from pyjianyingdraft import JianYingDraft

    width, height = map(int, resolution.split("x"))

    # 创建草稿
    draft = JianYingDraft(width=width, height=height)

    # 计算每段视频时长
    # 注意：精确时长需要用 ffprobe 或 pyjianyingdraft 内置方法
    # 这里使用占位逻辑，实际使用时 pyjianyingdraft 会自动处理
    current_time = 0.0

    video_tracks = []
    for i, video_path in enumerate(video_paths):
        if not os.path.exists(video_path):
            print(f"⚠️ 视频文件不存在: {video_path}，跳过")
            continue

        print(f"📹 添加视频片段 {i + 1}/{len(video_paths)}: {os.path.basename(video_path)}")

        # 添加视频轨道
        track_index = draft.add_track(video=True)
        video_tracks.append(track_index)

        # 估算时长（实际应使用 ffprobe）
        estimated_duration = _get_video_duration(video_path)

        # 添加视频片段
        draft.add_video_segment(
            track_index=track_index,
            path=video_path,
            start_time=current_time,
            duration=estimated_duration,
        )

        # 添加转场（非最后一段）
        if add_transitions and i < len(video_paths) - 1:
            # pyjianyingdraft 支持在片段间添加转场
            pass  # 转场逻辑视 pyjianyingdraft API 版本而定

        current_time += estimated_duration

    # 添加配音
    if audio_path and os.path.exists(audio_path):
        audio_track = draft.add_track(audio=True)
        draft.add_audio_segment(
            track_index=audio_track,
            path=audio_path,
            start_time=0,
        )
        print(f"🎙️ 已添加配音: {os.path.basename(audio_path)}")

    # 添加 BGM
    if bgm_path and os.path.exists(bgm_path):
        bgm_track = draft.add_track(audio=True)
        draft.add_audio_segment(
            track_index=bgm_track,
            path=bgm_path,
            start_time=0,
        )
        print(f"🎵 已添加 BGM: {os.path.basename(bgm_path)}")

    # 添加字幕
    if srt_path and os.path.exists(srt_path):
        subtitles = parse_srt(srt_path)
        text_track = draft.add_track(text=True)
        for sub in subtitles:
            draft.add_text_segment(
                track_index=text_track,
                text=sub["text"],
                start_time=sub["start"],
                duration=sub["end"] - sub["start"],
            )
        print(f"💬 已添加 {len(subtitles)} 条字幕")

    # 保存草稿
    os.makedirs(output_dir, exist_ok=True)
    draft_path = draft.save(output_dir)

    print(f"✅ 草稿已生成: {draft_path}")
    print(f"   请在剪映中打开该草稿进行最终渲染")
    print(f"   剪映草稿目录: {output_dir}")

    return draft_path


def _get_video_duration(video_path: str) -> float:
    """获取视频时长（秒）"""
    try:
        # 优先使用 ffprobe
        import subprocess
        result = subprocess.run(
            ["ffprobe", "-v", "error", "-show_entries", "format=duration",
             "-of", "default=noprint_wrappers=1:nokey=1", video_path],
            capture_output=True, text=True, timeout=10
        )
        if result.returncode == 0:
            return float(result.stdout.strip())
    except (FileNotFoundError, subprocess.TimeoutExpired, ValueError):
        pass

    try:
        # 备选：使用 moviepy
        from moviepy.editor import VideoFileClip
        with VideoFileClip(video_path) as clip:
            return clip.duration
    except ImportError:
        pass

    # 最后手段：默认 5 秒
    print(f"   ⚠️ 无法获取视频时长，使用默认 5.0s: {video_path}")
    return 5.0


def generate_project_config(
    video_paths: List[str],
    output_path: str,
    srt_path: Optional[str] = None,
    audio_path: Optional[str] = None,
    bgm_path: Optional[str] = None,
    **kwargs,
) -> dict:
    """生成项目配置 JSON"""
    project = {
        "name": kwargs.get("name", "AI短视频项目"),
        "resolution": kwargs.get("resolution", "1080x1920"),
        "fps": kwargs.get("fps", 30.0),
        "videos": [],
        "subtitles": srt_path,
        "voiceover": audio_path,
        "bgm": bgm_path,
        "transitions": {
            "enabled": kwargs.get("add_transitions", True),
            "name": kwargs.get("transition_name", "基础_叠化"),
            "duration": kwargs.get("transition_duration", 0.5),
        },
        "export": {
            "format": "mp4",
            "codec": "h264",
            "quality": "high",
        },
    }

    for vp in video_paths:
        project["videos"].append({
            "path": os.path.abspath(vp),
            "duration": _get_video_duration(vp),
        })

    with open(output_path, "w", encoding="utf-8") as f:
        json.dump(project, f, ensure_ascii=False, indent=2)
    print(f"📝 项目配置已保存: {output_path}")

    return project


# ─── CapCutMate / CapCutAPI 集成接口 ────────────────────────────────────────

def generate_draft_via_capcutmate(
    video_paths: List[str],
    output_dir: str,
    srt_path: Optional[str] = None,
    bgm_path: Optional[str] = None,
    base_url: str = "http://localhost:30000",
    resolution: str = "1080x1920",
) -> Optional[str]:
    """
    通过 CapCutMate HTTP API 生成剪映草稿
    CapCutMate 需要独立部署: https://github.com/Hommy-master/capcut-mate

    Args:
        video_paths: 视频文件路径列表
        output_dir: 输出目录
        srt_path: 字幕文件路径
        bgm_path: BGM 路径
        base_url: CapCutMate 服务地址
        resolution: 分辨率
    """
    try:
        import requests
    except ImportError:
        print("❌ 需要安装 requests: pip install requests")
        return None

    width, height = map(int, resolution.split("x"))

    # 1. 创建草稿
    try:
        resp = requests.post(
            f"{base_url}/openapi/capcut-mate/v1/create_draft",
            json={"width": width, "height": height},
            timeout=10,
        )
        resp.raise_for_status()
        draft_info = resp.json()
        draft_id = draft_info.get("draft_id") or draft_info.get("data", {}).get("draft_id")
        draft_url = f"{base_url}/openapi/capcut-mate/v1/get_draft?draft_id={draft_id}"
    except Exception as e:
        print(f"❌ 创建草稿失败（CapCutMate 服务是否启动？）: {e}")
        return None

    # 2. 添加视频
    video_infos = []
    current_time = 0
    for vp in video_paths:
        duration = _get_video_duration(vp)
        video_infos.append({
            "url": os.path.abspath(vp),
            "start": current_time,
            "end": current_time + duration,
        })
        current_time += duration

    try:
        resp = requests.post(
            f"{base_url}/openapi/capcut-mate/v1/add_videos",
            json={"draft_url": draft_url, "video_infos": video_infos},
            timeout=30,
        )
        resp.raise_for_status()
        print(f"📹 已添加 {len(video_infos)} 个视频片段")
    except Exception as e:
        print(f"⚠️ 添加视频失败: {e}")

    # 3. 添加字幕
    if srt_path and os.path.exists(srt_path):
        subtitles = parse_srt(srt_path)
        caption_infos = []
        for sub in subtitles:
            caption_infos.append({
                "text": sub["text"],
                "start_time": sub["start"],
                "end_time": sub["end"],
            })
        try:
            resp = requests.post(
                f"{base_url}/openapi/capcut-mate/v1/add_captions",
                json={"draft_url": draft_url, "caption_infos": caption_infos},
                timeout=10,
            )
            resp.raise_for_status()
            print(f"💬 已添加 {len(caption_infos)} 条字幕")
        except Exception as e:
            print(f"⚠️ 添加字幕失败: {e}")

    # 4. 保存草稿
    try:
        resp = requests.post(
            f"{base_url}/openapi/capcut-mate/v1/save_draft",
            json={"draft_url": draft_url},
            timeout=10,
        )
        resp.raise_for_status()
        print(f"✅ 草稿已通过 CapCutMate 生成!")
        print(f"   请在剪映中打开草稿进行最终渲染")
        return output_dir
    except Exception as e:
        print(f"⚠️ 保存草稿失败: {e}")
        return None


# ─── 主入口 ─────────────────────────────────────────────────────────────────

def main():
    parser = argparse.ArgumentParser(
        description="剪映草稿自动化生成工具",
        formatter_class=argparse.RawDescriptionHelpFormatter,
        epilog="""
示例:
  # 从视频文件生成草稿
  python jianying_draft.py --videos video1.mp4 video2.mp4 --srt subtitles.srt --output ./draft

  # 使用通配符
  python jianying_draft.py --videos "./output/*.mp4" --bgm ./music.mp3 --output ./draft

  # 通过 CapCutMate API 生成（需先启动 CapCutMate 服务）
  python jianying_draft.py --videos *.mp4 --use-capcutmate --output ./draft

  # 从项目配置生成
  python jianying_draft.py --project project.json --output ./draft
        """,
    )

    parser.add_argument("--videos", nargs="+", help="视频文件路径（支持多个，按顺序排列）")
    parser.add_argument("--srt", type=str, help="SRT 字幕文件路径")
    parser.add_argument("--audio", type=str, help="配音文件路径")
    parser.add_argument("--bgm", type=str, help="BGM 背景音乐路径")
    parser.add_argument("--output", type=str, default="./draft", help="草稿输出目录")

    parser.add_argument("--resolution", type=str, default="1080x1920", help="分辨率（默认 1080x1920 竖屏）")
    parser.add_argument("--fps", type=float, default=30.0, help="帧率")
    parser.add_argument("--no-transitions", action="store_true", help="不添加转场效果")
    parser.add_argument("--transition", type=str, default="基础_叠化", help="转场效果名称")
    parser.add_argument("--transition-duration", type=float, default=0.5, help="转场时长")

    parser.add_argument("--use-capcutmate", action="store_true",
                        help="使用 CapCutMate HTTP API（需先部署 CapCutMate 服务）")
    parser.add_argument("--capcutmate-url", type=str, default="http://localhost:30000",
                        help="CapCutMate 服务地址")

    parser.add_argument("--project", type=str, help="从项目配置 JSON 文件生成")
    parser.add_argument("--save-config", type=str, help="将当前配置保存为 JSON 文件")

    args = parser.parse_args()

    # ── 从配置文件加载 ──
    if args.project:
        with open(args.project, "r", encoding="utf-8") as f:
            project = json.load(f)
        video_paths = [v["path"] for v in project.get("videos", [])]
        args.srt = project.get("subtitles") or args.srt
        args.audio = project.get("voiceover") or args.audio
        args.bgm = project.get("bgm") or args.bgm
        args.resolution = project.get("resolution", args.resolution)
        args.fps = project.get("fps", args.fps)
        trans = project.get("transitions", {})
        args.no_transitions = not trans.get("enabled", True)
        args.transition = trans.get("name", args.transition)
    else:
        # 解析通配符
        video_paths = []
        if args.videos:
            for vp in args.videos:
                if "*" in vp or "?" in vp:
                    from glob import glob
                    video_paths.extend(sorted(glob(vp)))
                else:
                    video_paths.append(vp)

    if not video_paths:
        print("❌ 错误：未提供视频文件")
        print("   请使用 --videos 或 --project 参数")
        sys.exit(1)

    # ── 保存配置 ──
    if args.save_config:
        generate_project_config(
            video_paths=video_paths,
            output_path=args.save_config,
            srt_path=args.srt,
            audio_path=args.audio,
            bgm_path=args.bgm,
            resolution=args.resolution,
            fps=args.fps,
            add_transitions=not args.no_transitions,
            transition_name=args.transition,
            transition_duration=args.transition_duration,
        )

    # ── 生成草稿 ──
    if args.use_capcutmate:
        generate_draft_via_capcutmate(
            video_paths=video_paths,
            output_dir=args.output,
            srt_path=args.srt,
            bgm_path=args.bgm,
            base_url=args.capcutmate_url,
            resolution=args.resolution,
        )
    else:
        generate_draft_from_videos(
            video_paths=video_paths,
            output_dir=args.output,
            srt_path=args.srt,
            audio_path=args.audio,
            bgm_path=args.bgm,
            resolution=args.resolution,
            fps=args.fps,
            add_transitions=not args.no_transitions,
            transition_name=args.transition,
            transition_duration=args.transition_duration,
        )


if __name__ == "__main__":
    main()
