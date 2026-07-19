#!/usr/bin/env python3
"""
generate_video.py - 即梦 Seedance 2.0 视频生成脚本

支持通过火山引擎 API 或中转站调用 Seedance 2.0 进行图片转视频(I2V)和文本转视频(T2V)。
兼容火山方舟直连、MuAPI 中转、Atlas Cloud 中转等多种接入方式。

用法:
    python generate_video.py --prompt "缓慢推近" --image ./storyboard.png --output ./output
    python generate_video.py --scene storyboard --image ./storyboard.png --style cinematic
    python generate_video.py --config project.json
"""

import argparse
import json
import os
import sys
import time
import urllib.request
import urllib.error
from pathlib import Path
from typing import Optional

# ─── 默认配置 ───────────────────────────────────────────────────────────────

DEFAULT_CONFIG = {
    "api": {
        "base_url": os.environ.get("VIDEO_API_BASE_URL", "https://ark.ap-southeast.bytepluses.com/api/v3"),
        "api_key": os.environ.get("VIDEO_API_KEY", ""),
        "model": os.environ.get("VIDEO_MODEL", "dreamina-seedance-2-0-260128"),
        "provider": os.environ.get("VIDEO_PROVIDER", "volcengine"),  # volcengine / muapi / atlascloud
        "timeout": 30,
        "poll_interval": 5,
        "max_poll_time": 600,
    },
    "output": {
        "dir": "./output",
        "auto_download": True,
    },
    "video": {
        "ratio": "16:9",
        "resolution": "720p",
        "duration": 5,
        "generate_audio": False,
    },
}

# ─── 视频提示词模板 ──────────────────────────────────────────────────────────

VIDEO_TEMPLATES = {
    "storyboard": {
        "name": "故事板直出",
        "template": "将故事板内容@{image}转化成视频。保持人物外观一致、服装一致、画面风格一致。镜头运动：{motion}。氛围：{style}。时长：{duration}秒。画面稳定，不要突然变焦，不要换脸，不要新增人物。",
        "motions": {
            "push": "缓慢推近",
            "pan": "轻微横移",
            "stable": "稳定手持，不抖",
            "tilt": "轻微摇镜",
        },
    },
    "storyboard_film": {
        "name": "故事板-影视",
        "template": "将故事板内容@{image}转化成视频，不需要字幕。保持人物外观一致、服装一致、画面风格一致。镜头运动：{motion}。氛围：{style}。画面稳定，电影级质感。",
    },
    "storyboard_edu": {
        "name": "故事板-科普",
        "template": "将故事板内容@{image}转化成专业的科普视频。保持人物外观一致、服装一致。镜头运动：{motion}。动作清晰，信息传达准确。画面稳定。",
    },
    "storyboard_tutorial": {
        "name": "故事板-教程",
        "template": "将故事板内容@{image}转化成教程演示视频，动作清晰。保持人物外观一致。镜头运动：{motion}。画面稳定，步骤展示清楚。",
    },
    "storyboard_ad": {
        "name": "故事板-广告",
        "template": "将故事板内容@{image}转化成产品广告视频，节奏紧凑。保持人物外观一致、画面风格一致。镜头运动：{motion}。氛围：{style}。画面稳定。",
    },
    "custom": {
        "name": "自定义",
        "template": "{prompt}",
    },
}

# ─── 风格词 ─────────────────────────────────────────────────────────────────

STYLE_WORDS = {
    "cinematic": "写实电影感，柔和自然光，低饱和，轻胶片颗粒",
    "anime": "日本动漫风格，鲜艳色彩",
    "cyberpunk": "赛博朋克，霓虹灯光，暗色调",
    "warm": "温暖色调，柔和光线",
    "cool": "冷色调，清新感",
    "dramatic": "戏剧性光影，高对比度",
}


def load_config(config_path: Optional[str] = None) -> dict:
    """加载配置"""
    config = json.loads(json.dumps(DEFAULT_CONFIG))
    if config_path and Path(config_path).exists():
        with open(config_path, "r", encoding="utf-8") as f:
            user_config = json.load(f)
        _deep_merge(config, user_config)
    return config


def _deep_merge(base: dict, override: dict) -> dict:
    for key, value in override.items():
        if key in base and isinstance(base[key], dict) and isinstance(value, dict):
            _deep_merge(base[key], value)
        else:
            base[key] = value
    return base


def build_video_prompt(
    scene: str,
    image_path: str,
    motion: str = "push",
    style: Optional[str] = None,
    duration: int = 5,
    custom_prompt: Optional[str] = None,
) -> str:
    """构建视频生成提示词"""
    tmpl_info = VIDEO_TEMPLATES.get(scene, VIDEO_TEMPLATES["custom"])
    template = tmpl_info["template"]

    # 获取运镜描述
    if scene != "custom" and "motions" in VIDEO_TEMPLATES[scene]:
        motion_text = VIDEO_TEMPLATES[scene]["motions"].get(motion, "缓慢推近")
    elif motion == "push":
        motion_text = "缓慢推近"
    elif motion == "pan":
        motion_text = "轻微横移"
    elif motion == "stable":
        motion_text = "稳定手持，不抖"
    else:
        motion_text = motion

    # 获取风格描述
    style_text = STYLE_WORDS.get(style, "写实电影感") if style else "写实电影感"

    prompt = template.replace("{image}", os.path.basename(image_path))
    prompt = prompt.replace("{motion}", motion_text)
    prompt = prompt.replace("{style}", style_text)
    prompt = prompt.replace("{duration}", str(duration))
    if "{prompt}" in prompt:
        prompt = prompt.replace("{prompt}", custom_prompt or "")

    return prompt


def create_task_volcengine(prompt: str, image_url: str, config: dict) -> str:
    """火山引擎 API 创建视频生成任务"""
    api_conf = config["api"]
    video_conf = config["video"]
    endpoint = f"{api_conf['base_url'].rstrip('/')}/contents/generations/tasks"

    content = [{"type": "text", "text": prompt}]
    if image_url:
        content.append({"type": "image_url", "image_url": {"url": image_url}})

    payload = {
        "model": api_conf["model"],
        "content": content,
        "ratio": video_conf["ratio"],
        "resolution": video_conf["resolution"],
        "duration": video_conf["duration"],
    }
    if "generate_audio" in video_conf:
        payload["generate_audio"] = video_conf["generate_audio"]

    return _api_call(endpoint, payload, api_conf, "task_id")


def create_task_muapi(prompt: str, image_url: str, config: dict) -> str:
    """MuAPI 中转创建 I2V 任务"""
    api_conf = config["api"]
    video_conf = config["video"]
    endpoint = f"{api_conf['base_url'].rstrip('/')}/api/v1/seedance-v2.0-i2v"

    payload = {
        "prompt": prompt,
        "images_list": [image_url] if image_url else [],
        "aspect_ratio": video_conf["ratio"],
        "duration": video_conf["duration"],
        "quality": "high" if video_conf["resolution"] in ("1080p", "2k") else "basic",
    }

    return _api_call(endpoint, payload, api_conf, "request_id")


def create_task_atlascloud(prompt: str, image_url: str, config: dict) -> str:
    """Atlas Cloud 中转创建任务"""
    api_conf = config["api"]
    video_conf = config["video"]
    endpoint = f"{api_conf['base_url'].rstrip('/')}/model/generateVideo"

    payload = {
        "model": "bytedance/seedance-2.0/image-to-video",
        "prompt": prompt,
        "image_url": image_url,
        "aspect_ratio": video_conf["ratio"],
        "resolution": video_conf["resolution"],
        "duration": video_conf["duration"],
    }

    return _api_call(endpoint, payload, api_conf, "id")


def _api_call(endpoint: str, payload: dict, api_conf: dict, id_field: str) -> str:
    """通用 API 调用"""
    provider = api_conf.get("provider", "volcengine")

    headers = {
        "Content-Type": "application/json",
    }
    # 不同中转站的认证方式
    if provider == "muapi":
        headers["x-api-key"] = api_conf["api_key"]
    else:
        headers["Authorization"] = f"Bearer {api_conf['api_key']}"

    req = urllib.request.Request(
        endpoint,
        data=json.dumps(payload).encode("utf-8"),
        headers=headers,
        method="POST",
    )

    try:
        with urllib.request.urlopen(req, timeout=api_conf.get("timeout", 30)) as resp:
            result = json.loads(resp.read().decode("utf-8"))
    except urllib.error.HTTPError as e:
        body = e.read().decode("utf-8", errors="replace")
        raise RuntimeError(f"API 请求失败 [HTTP {e.code}]: {body}") from e

    # 提取任务 ID
    task_id = result.get(id_field)
    if not task_id:
        raise ValueError(f"响应中未找到 {id_field}: {json.dumps(result, ensure_ascii=False)[:300]}")

    return task_id


def poll_task(task_id: str, config: dict) -> dict:
    """轮询任务状态直到完成"""
    api_conf = config["api"]
    provider = api_conf.get("provider", "volcengine")
    poll_interval = api_conf.get("poll_interval", 5)
    max_time = api_conf.get("max_poll_time", 600)
    start_time = time.time()

    # 不同中转站的状态查询端点
    if provider == "volcengine":
        poll_url = f"{api_conf['base_url'].rstrip('/')}/contents/generations/tasks/{task_id}"
    elif provider == "muapi":
        poll_url = f"{api_conf['base_url'].rstrip('/')}/api/v1/seedance-v2.0/result/{task_id}"
    elif provider == "atlascloud":
        poll_url = f"{api_conf['base_url'].rstrip('/')}/model/prediction/{task_id}"
    else:
        poll_url = f"{api_conf['base_url'].rstrip('/')}/contents/generations/tasks/{task_id}"

    headers = {}
    if provider == "muapi":
        headers["x-api-key"] = api_conf["api_key"]
    else:
        headers["Authorization"] = f"Bearer {api_conf['api_key']}"

    print(f"⏳ 任务已提交: {task_id}")
    print(f"   开始轮询状态（间隔 {poll_interval}s，最长 {max_time}s）...")

    while time.time() - start_time < max_time:
        try:
            req = urllib.request.Request(poll_url, headers=headers, method="GET")
            with urllib.request.urlopen(req, timeout=30) as resp:
                result = json.loads(resp.read().decode("utf-8"))
        except urllib.error.HTTPError as e:
            print(f"   ⚠️ 轮询请求失败 [HTTP {e.code}]，继续等待...")
            time.sleep(poll_interval)
            continue

        status = result.get("status", "")

        if status in ("succeeded", "completed", "success"):
            print(f"✅ 任务完成!")
            return result
        elif status in ("failed", "error"):
            error_msg = result.get("error", {}).get("message", str(result))
            raise RuntimeError(f"视频生成失败: {error_msg}")
        elif status in ("expired", "cancelled"):
            raise RuntimeError(f"任务已{status}")
        else:
            # queued / running / pending / processing
            elapsed = int(time.time() - start_time)
            print(f"   [{elapsed}s] 状态: {status}，继续等待...")
            time.sleep(poll_interval)

    raise TimeoutError(f"任务超时（{max_time}s），任务 ID: {task_id}")


def download_video(result: dict, config: dict, prefix: str = "video") -> str:
    """从结果中提取视频 URL 并下载"""
    output_dir = config["output"]["dir"]
    os.makedirs(output_dir, exist_ok=True)

    # 尝试多种字段名提取视频 URL
    video_url = None
    for key in ("video_url", "url", "output", "outputs"):
        val = result.get(key)
        if val:
            if isinstance(val, list) and len(val) > 0:
                video_url = val[0] if isinstance(val[0], str) else val[0].get("url")
            elif isinstance(val, str):
                video_url = val
            elif isinstance(val, dict):
                video_url = val.get("url", val.get("video_url"))
            if video_url:
                break

    # 检查 content 字段
    if not video_url and "content" in result:
        content = result["content"]
        if isinstance(content, list):
            for item in content:
                if isinstance(item, dict) and item.get("type") == "video_url":
                    video_url = item.get("video_url", {}).get("url")
                    break

    if not video_url:
        print(f"⚠️ 未找到视频 URL，原始响应已保存")
        meta_path = os.path.join(output_dir, f"{prefix}_{time.strftime('%Y%m%d_%H%M%S')}_result.json")
        with open(meta_path, "w", encoding="utf-8") as f:
            json.dump(result, f, ensure_ascii=False, indent=2)
        return meta_path

    # 下载视频
    timestamp = time.strftime("%Y%m%d_%H%M%S")
    filename = f"{prefix}_{timestamp}.mp4"
    filepath = os.path.join(output_dir, filename)

    print(f"📥 正在下载视频: {video_url[:80]}...")
    urllib.request.urlretrieve(video_url, filepath)
    file_size = os.path.getsize(filepath)
    print(f"✅ 视频已保存: {filepath} ({file_size // 1024}KB)")

    return filepath


# ─── 主入口 ─────────────────────────────────────────────────────────────────

def main():
    parser = argparse.ArgumentParser(
        description="即梦 Seedance 2.0 视频生成工具",
        formatter_class=argparse.RawDescriptionHelpFormatter,
        epilog="""
示例:
  # 故事板图片转视频
  python generate_video.py --image ./storyboard.png --motion push --style cinematic

  # 使用场景模板
  python generate_video.py --scene storyboard_edu --image ./storyboard.png

  # 自定义提示词 + 纯文生视频
  python generate_video.py --prompt "赛博朋克城市雨夜，霓虹灯" --t2v

  # 使用配置文件
  python generate_video.py --config project.json
        """,
    )

    # 输入方式
    input_group = parser.add_mutually_exclusive_group(required=True)
    input_group.add_argument("--prompt", type=str, help="自定义视频提示词")
    input_group.add_argument("--scene", type=str, choices=list(VIDEO_TEMPLATES.keys()),
                             help="使用场景模板")
    input_group.add_argument("--config", type=str, help="JSON 配置文件路径")

    # 图片输入
    parser.add_argument("--image", type=str, help="故事板/参考图路径")
    parser.add_argument("--image-url", type=str, help="故事板/参考图 URL（需公网可访问）")

    # 视频参数
    parser.add_argument("--motion", type=str, default="push",
                        choices=["push", "pan", "stable", "tilt", "custom"],
                        help="运镜方式（默认 push=缓慢推近）")
    parser.add_argument("--custom-motion", type=str, help="自定义运镜描述")
    parser.add_argument("--style", type=str, choices=list(STYLE_WORDS.keys()),
                        help="风格（cinematic/anime/cyberpunk/warm/cool/dramatic）")
    parser.add_argument("--ratio", type=str, default="16:9",
                        help="画幅比例（默认 16:9）")
    parser.add_argument("--resolution", type=str, default="720p",
                        choices=["480p", "720p", "1080p"],
                        help="分辨率（默认 720p）")
    parser.add_argument("--duration", type=int, default=5, help="时长秒数（默认 5）")
    parser.add_argument("--t2v", action="store_true", help="纯文本生视频模式（无需图片）")
    parser.add_argument("--audio", action="store_true", help="生成音频")

    # 输出
    parser.add_argument("--output", type=str, default="./output", help="输出目录")

    # API 配置
    parser.add_argument("--api-base", type=str, help="API Base URL")
    parser.add_argument("--api-key", type=str, help="API Key")
    parser.add_argument("--provider", type=str,
                        choices=["volcengine", "muapi", "atlascloud"],
                        help="API 提供商（volcengine/muapi/atlascloud）")
    parser.add_argument("--model", type=str, help="模型名称")

    args = parser.parse_args()

    # ── 加载配置 ──
    config = load_config(args.config)
    if args.api_base:
        config["api"]["base_url"] = args.api_base
    if args.api_key:
        config["api"]["api_key"] = args.api_key
    if args.provider:
        config["api"]["provider"] = args.provider
    if args.model:
        config["api"]["model"] = args.model
    config["video"]["ratio"] = args.ratio
    config["video"]["resolution"] = args.resolution
    config["video"]["duration"] = args.duration
    config["video"]["generate_audio"] = args.audio

    # ── 检查 API Key ──
    if not config["api"]["api_key"]:
        print("❌ 错误：未设置 API Key")
        print("   请设置环境变量 VIDEO_API_KEY 或使用 --api-key 参数")
        sys.exit(1)

    # ── 构建提示词 ──
    if args.prompt:
        final_prompt = args.prompt
    elif args.scene:
        image_ref = args.image or args.image_url or ""
        final_prompt = build_video_prompt(
            scene=args.scene,
            image_path=image_ref,
            motion=args.custom_motion if args.custom_motion else args.motion,
            style=args.style,
            duration=args.duration,
        )
    else:
        final_prompt = config.get("video", {}).get("prompt", "")

    if not final_prompt:
        print("❌ 错误：请提供 --prompt 或 --scene 参数")
        sys.exit(1)

    # ── 获取图片 URL ──
    image_url = args.image_url
    if not image_url and args.image and os.path.exists(args.image):
        # 本地图片需要公网 URL 才能传给 Seedance API
        print("⚠️ 提示：Seedance API 需要公网可访问的图片 URL")
        print(f"   本地图片 {args.image} 需先上传到图床/对象存储")
        print("   或者使用 --image-url 参数提供公网 URL")
        image_url = ""

    # ── 创建任务 ──
    provider = config["api"].get("provider", "volcengine")
    print(f"🎬 正在提交视频生成任务...")
    print(f"   提供商: {provider}")
    print(f"   模型: {config['api']['model']}")
    print(f"   画幅: {args.ratio} | 分辨率: {args.resolution} | 时长: {args.duration}s")
    print(f"   提示词: {final_prompt[:100]}...")

    try:
        if provider == "volcengine":
            task_id = create_task_volcengine(final_prompt, image_url, config)
        elif provider == "muapi":
            task_id = create_task_muapi(final_prompt, image_url, config)
        elif provider == "atlascloud":
            task_id = create_task_atlascloud(final_prompt, image_url, config)
        else:
            task_id = create_task_volcengine(final_prompt, image_url, config)
    except Exception as e:
        print(f"❌ 任务创建失败: {e}")
        sys.exit(1)

    # ── 轮询等待 ──
    try:
        result = poll_task(task_id, config)
    except (RuntimeError, TimeoutError) as e:
        print(f"❌ {e}")
        sys.exit(1)

    # ── 下载视频 ──
    scene_name = args.scene or "custom"
    output_path = download_video(result, config, prefix=scene_name)

    # ── 保存元数据 ──
    meta = {
        "prompt": final_prompt,
        "model": config["api"]["model"],
        "provider": provider,
        "task_id": task_id,
        "ratio": args.ratio,
        "resolution": args.resolution,
        "duration": args.duration,
        "timestamp": time.strftime("%Y-%m-%d %H:%M:%S"),
        "video_path": output_path,
    }
    meta_path = os.path.join(args.output, f"{scene_name}_{time.strftime('%Y%m%d_%H%M%S')}_meta.json")
    with open(meta_path, "w", encoding="utf-8") as f:
        json.dump(meta, f, ensure_ascii=False, indent=2)
    print(f"📝 元数据已保存: {meta_path}")

    return output_path


if __name__ == "__main__":
    main()
