#!/usr/bin/env python3
"""
generate_storyboard.py - GPT Image 2 宫格故事板生成脚本

支持通过 OpenAI 兼容 API（中转站）调用 GPT Image 2 生成宫格故事板图片。
兼容 LXJ 中转站、老张 API、速创 API 等所有 OpenAI 兼容中转站。

用法:
    python generate_storyboard.py --prompt "广告故事板..." --output ./output
    python generate_storyboard.py --scene advertising --topic "耳机" --product-image ./earphone.jpg --output ./output
    python generate_storyboard.py --config project.yaml --output ./output
"""

import argparse
import base64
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
        "base_url": os.environ.get("IMAGE_API_BASE_URL", "https://api.lxj.asia/v1"),
        "api_key": os.environ.get("IMAGE_API_KEY", ""),
        "model": os.environ.get("IMAGE_MODEL", "gpt-image-2"),
        "timeout": 120,
    },
    "output": {
        "dir": "./output",
        "format": "png",  # png 或 webp
    },
    "storyboard": {
        "size": "1536x1024",       # 16:9 宫格默认尺寸
        "quality": "high",
        "style": "写实电影感",
    },
}

# ─── 场景提示词模板 ──────────────────────────────────────────────────────────

SCENE_TEMPLATES = {
    "advertising": {
        "name": "广告类",
        "template": "参考@{product_image}帮我生成{topic}广告的故事板，16:9横版，包含角色设定、场景设计、镜头调度、分镜画面，排版干净统一，专业影视前期故事板风格。",
        "default_topic": "产品广告",
    },
    "filmmaking": {
        "name": "影视类",
        "template": "生成一张{topic}，16:9横版故事板设定图，包含角色设定、场景设计、镜头调度、分镜画面，排版干净统一，专业影视前期故事板风格。",
        "default_topic": "好莱坞电影预告",
    },
    "education": {
        "name": "科普类",
        "template": '帮我制作一个"{topic}"完整科普故事板，16:9横版，包含角色设定、场景设计、镜头调度、分镜画面，排版干净统一，专业影视前期故事板风格。',
        "default_topic": "地下水是从哪里来的",
    },
    "tutorial": {
        "name": "教程类",
        "template": "帮我制作一个{topic}的完整制作教程故事板，3D动漫风格，16:9横版，包含角色设定、场景设计、镜头调度、分镜画面，排版干净统一，专业影视前期故事板风格。",
        "default_topic": "重庆小面制作教程",
    },
    "product": {
        "name": "产品类",
        "template": "帮我制作一个{topic}的完整故事板，16:9横版，包含角色设定、场景设计、镜头调度、分镜画面，排版干净统一，专业影视前期故事板风格。",
        "default_topic": "云南小粒咖啡从种植到成品上桌",
    },
    "livestream": {
        "name": "直播带货类",
        "template": "制作一个{topic}故事板，剧情中植入@{product_image}广告，16:9横版，包含角色设定、场景设计、镜头调度、分镜画面，台词对话，排版干净统一，专业影视前期故事板风格。",
        "default_topic": "武打剧情",
    },
    "custom": {
        "name": "自定义",
        "template": "{prompt}",
        "default_topic": "",
    },
}

# ─── 风格修饰词 ─────────────────────────────────────────────────────────────

STYLE_MODIFIERS = {
    "anime": "日本动漫风格，吉卜力色彩",
    "superhero": "美式超级英雄漫画风格",
    "cinematic": "写实电影感，16:9，8K",
    "cyberpunk": "赛博朋克霓虹灯光，暗色调",
    "japanese": "日系小清新，柔和光线，低饱和",
    "3d": "3D渲染风格，Blender质感",
    "watercolor": "水彩画风格，柔和边缘，手绘质感",
    "noir": "黑色电影风格，高对比度黑白，戏剧性光影",
    "studio": "棚拍质感，专业灯光，纯色背景",
    "vintage": "复古胶片风格，颗粒感，暖色调",
}

# ─── 尺寸预设 ───────────────────────────────────────────────────────────────

SIZE_PRESETS = {
    "16:9": {
        "1k": "1280x720",
        "2k": "2048x1152",
        "4k": "3840x2160",
    },
    "9:16": {
        "1k": "720x1280",
        "2k": "1152x2048",
        "4k": "2160x3840",
    },
    "1:1": {
        "1k": "1280x1280",
        "2k": "2048x2048",
        "4k": "2880x2880",
    },
    "4:3": {
        "1k": "1280x960",
        "2k": "2048x1536",
        "4k": "3312x2480",
    },
    "21:9": {
        "1k": "1280x544",
        "2k": "2048x864",
        "4k": "3840x1632",
    },
}


def load_config(config_path: Optional[str] = None) -> dict:
    """加载配置文件，合并默认值"""
    config = json.loads(json.dumps(DEFAULT_CONFIG))  # 深拷贝

    if config_path and Path(config_path).exists():
        with open(config_path, "r", encoding="utf-8") as f:
            user_config = json.load(f)
        # 深度合并
        _deep_merge(config, user_config)

    return config


def _deep_merge(base: dict, override: dict) -> dict:
    """深度合并两个字典"""
    for key, value in override.items():
        if key in base and isinstance(base[key], dict) and isinstance(value, dict):
            _deep_merge(base[key], value)
        else:
            base[key] = value
    return base


def build_prompt(
    scene: str,
    topic: str,
    style: Optional[str] = None,
    product_image_desc: Optional[str] = None,
    custom_prompt: Optional[str] = None,
) -> str:
    """根据场景和参数构建提示词"""
    template_info = SCENE_TEMPLATES.get(scene, SCENE_TEMPLATES["custom"])
    template = template_info["template"]

    # 替换模板变量
    prompt = template.replace("{topic}", topic or template_info["default_topic"])
    if "{product_image}" in prompt:
        prompt = prompt.replace("{product_image}", product_image_desc or "产品图片")
    if "{prompt}" in prompt:
        prompt = prompt.replace("{prompt}", custom_prompt or "")

    # 添加风格修饰
    if style and style in STYLE_MODIFIERS:
        prompt += f"，{STYLE_MODIFIERS[style]}"

    return prompt


def call_image_api(
    prompt: str,
    config: dict,
    image_path: Optional[str] = None,
    size: Optional[str] = None,
) -> dict:
    """
    调用 OpenAI 兼容的图像生成 API

    Args:
        prompt: 提示词
        config: API 配置
        image_path: 本地图片路径（用于图改图 / 参考图）
        size: 图片尺寸，如 "1536x1024"

    Returns:
        API 响应 JSON
    """
    api_conf = config["api"]
    base_url = api_conf["base_url"].rstrip("/")

    if image_path and os.path.exists(image_path):
        # 图改图模式
        endpoint = f"{base_url}/images/edits"
        return _call_edit_api(endpoint, prompt, image_path, api_conf, size)
    else:
        # 文生图模式
        endpoint = f"{base_url}/images/generations"
        return _call_generate_api(endpoint, prompt, api_conf, size)


def _call_generate_api(endpoint: str, prompt: str, api_conf: dict, size: Optional[str]) -> dict:
    """文生图 API 调用"""
    payload = {
        "model": api_conf["model"],
        "prompt": prompt,
        "n": 1,
        "response_format": "b64_json",
    }
    if size:
        payload["size"] = size

    headers = {
        "Content-Type": "application/json",
        "Authorization": f"Bearer {api_conf['api_key']}",
    }

    req = urllib.request.Request(
        endpoint,
        data=json.dumps(payload).encode("utf-8"),
        headers=headers,
        method="POST",
    )

    return _execute_request(req, api_conf.get("timeout", 120))


def _call_edit_api(endpoint: str, prompt: str, image_path: str, api_conf: dict, size: Optional[str]) -> dict:
    """图改图 API 调用（multipart/form-data）"""
    import mimetypes

    boundary = "----PythonBoundary" + str(int(time.time()))
    body_parts = []

    # 添加文本字段
    fields = {"model": api_conf["model"], "prompt": prompt}
    if size:
        fields["size"] = size

    for key, value in fields.items():
        body_parts.append(f"--{boundary}\r\n".encode())
        body_parts.append(f'Content-Disposition: form-data; name="{key}"\r\n\r\n'.encode())
        body_parts.append(f"{value}\r\n".encode())

    # 添加图片文件
    mime_type = mimetypes.guess_type(image_path)[0] or "image/png"
    filename = os.path.basename(image_path)
    with open(image_path, "rb") as f:
        file_data = f.read()

    body_parts.append(f"--{boundary}\r\n".encode())
    body_parts.append(
        f'Content-Disposition: form-data; name="image"; filename="{filename}"\r\n'.encode()
    )
    body_parts.append(f"Content-Type: {mime_type}\r\n\r\n".encode())
    body_parts.append(file_data)
    body_parts.append(b"\r\n")

    body_parts.append(f"--{boundary}--\r\n".encode())
    body = b"".join(body_parts)

    headers = {
        "Content-Type": f"multipart/form-data; boundary={boundary}",
        "Authorization": f"Bearer {api_conf['api_key']}",
    }

    req = urllib.request.Request(
        endpoint,
        data=body,
        headers=headers,
        method="POST",
    )

    return _execute_request(req, api_conf.get("timeout", 120))


def _execute_request(req: urllib.request.Request, timeout: int) -> dict:
    """执行 HTTP 请求并解析响应"""
    try:
        with urllib.request.urlopen(req, timeout=timeout) as resp:
            return json.loads(resp.read().decode("utf-8"))
    except urllib.error.HTTPError as e:
        error_body = e.read().decode("utf-8", errors="replace")
        raise RuntimeError(f"API 请求失败 [HTTP {e.code}]: {error_body}") from e
    except urllib.error.URLError as e:
        raise RuntimeError(f"网络错误: {e.reason}") from e


def save_image(response: dict, output_dir: str, prefix: str = "storyboard", fmt: str = "png") -> str:
    """从 API 响应中提取并保存图片"""
    os.makedirs(output_dir, exist_ok=True)

    data = response.get("data", [{}])[0]

    # 尝试 b64_json
    b64_data = data.get("b64_json", "")
    if b64_data:
        # 处理 data URI 前缀
        if "," in b64_data:
            b64_data = b64_data.split(",", 1)[1]
        # 补齐 base64 padding
        b64_data += "=" * ((4 - len(b64_data) % 4) % 4)

        img_bytes = base64.b64decode(b64_data)
    elif data.get("url"):
        # 下载 URL 图片
        url = data["url"]
        with urllib.request.urlopen(url, timeout=60) as resp:
            img_bytes = resp.read()
    else:
        raise ValueError(f"API 响应中无图片数据: {json.dumps(response, ensure_ascii=False)[:200]}")

    # 生成文件名
    timestamp = time.strftime("%Y%m%d_%H%M%S")
    filename = f"{prefix}_{timestamp}.{fmt}"
    filepath = os.path.join(output_dir, filename)

    with open(filepath, "wb") as f:
        f.write(img_bytes)

    print(f"✅ 图片已保存: {filepath} ({len(img_bytes) // 1024}KB)")
    return filepath


def resolve_size(ratio: str, quality: str) -> str:
    """根据画幅和质量等级解析尺寸"""
    presets = SIZE_PRESETS.get(ratio, SIZE_PRESETS["16:9"])
    return presets.get(quality, presets.get("2k", "2048x1152"))


# ─── 主入口 ─────────────────────────────────────────────────────────────────

def main():
    parser = argparse.ArgumentParser(
        description="GPT Image 2 宫格故事板生成工具",
        formatter_class=argparse.RawDescriptionHelpFormatter,
        epilog="""
示例:
  # 使用场景模板生成
  python generate_storyboard.py --scene product --topic "云南咖啡从种植到成品" --style cinematic

  # 使用自定义提示词
  python generate_storyboard.py --prompt "16:9故事板，包含角色设定、场景设计、镜头调度、分镜画面"

  # 使用产品参考图
  python generate_storyboard.py --scene advertising --topic "蓝牙耳机" --product-image ./earphone.jpg

  # 指定输出和尺寸
  python generate_storyboard.py --scene education --topic "太阳系形成" --ratio 16:9 --quality 2k --output ./my_video

  # 使用配置文件
  python generate_storyboard.py --config project.json
        """,
    )

    # 输入方式
    input_group = parser.add_mutually_exclusive_group(required=True)
    input_group.add_argument("--prompt", type=str, help="自定义提示词（直接使用）")
    input_group.add_argument("--scene", type=str, choices=list(SCENE_TEMPLATES.keys()),
                             help="使用场景模板（advertising/filmmaking/education/tutorial/product/livestream）")
    input_group.add_argument("--config", type=str, help="JSON 配置文件路径")

    # 模板参数
    parser.add_argument("--topic", type=str, help="主题描述（配合 --scene 使用）")
    parser.add_argument("--product-image", type=str, help="产品参考图路径（配合广告/直播场景使用）")

    # 风格和规格
    parser.add_argument("--style", type=str, choices=list(STYLE_MODIFIERS.keys()),
                        help="风格修饰（anime/cinematic/cyberpunk/3d/japanese/watercolor/noir/studio/vintage）")
    parser.add_argument("--ratio", type=str, default="16:9",
                        choices=list(SIZE_PRESETS.keys()), help="画幅比例（默认 16:9）")
    parser.add_argument("--quality", type=str, default="2k", choices=["1k", "2k", "4k"],
                        help="画质等级（默认 2k）")
    parser.add_argument("--custom-size", type=str, help="自定义尺寸（如 1536x1024），覆盖 ratio+quality")

    # 输出
    parser.add_argument("--output", type=str, default="./output", help="输出目录（默认 ./output）")
    parser.add_argument("--format", type=str, default="png", choices=["png", "webp"],
                        help="输出格式（默认 png）")

    # API 配置
    parser.add_argument("--api-base", type=str, help="API Base URL（默认读取环境变量 IMAGE_API_BASE_URL）")
    parser.add_argument("--api-key", type=str, help="API Key（默认读取环境变量 IMAGE_API_KEY）")
    parser.add_argument("--model", type=str, help="模型名称（默认 gpt-image-2）")

    args = parser.parse_args()

    # ── 加载配置 ──
    config = load_config(args.config)

    # 命令行覆盖 API 配置
    if args.api_base:
        config["api"]["base_url"] = args.api_base
    if args.api_key:
        config["api"]["api_key"] = args.api_key
    if args.model:
        config["api"]["model"] = args.model

    # ── 构建提示词 ──
    if args.prompt:
        final_prompt = args.prompt
        if args.style and args.style in STYLE_MODIFIERS:
            final_prompt += f"，{STYLE_MODIFIERS[args.style]}"
    elif args.scene:
        final_prompt = build_prompt(
            scene=args.scene,
            topic=args.topic,
            style=args.style,
            product_image_desc=args.product_image,
        )
    else:
        # config 模式
        cfg_topic = config.get("storyboard", {}).get("topic", "")
        cfg_scene = config.get("storyboard", {}).get("scene", "product")
        final_prompt = build_prompt(
            scene=cfg_scene,
            topic=cfg_topic,
            style=config.get("storyboard", {}).get("style"),
        )

    # ── 解析尺寸 ──
    size = args.custom_size or resolve_size(args.ratio, args.quality)

    # ── 检查 API Key ──
    if not config["api"]["api_key"]:
        print("❌ 错误：未设置 API Key")
        print("   请设置环境变量 IMAGE_API_KEY 或使用 --api-key 参数")
        sys.exit(1)

    # ── 调用 API ──
    print(f"🎨 正在生成故事板...")
    print(f"   模型: {config['api']['model']}")
    print(f"   尺寸: {size}")
    print(f"   提示词: {final_prompt[:100]}...")

    image_path = args.product_image if args.product_image else None
    response = call_image_api(final_prompt, config, image_path=image_path, size=size)

    # ── 保存图片 ──
    scene_name = args.scene or "custom"
    output_path = save_image(response, args.output, prefix=scene_name, fmt=args.format)

    # ── 保存元数据 ──
    meta = {
        "prompt": final_prompt,
        "model": config["api"]["model"],
        "size": size,
        "scene": scene_name,
        "timestamp": time.strftime("%Y-%m-%d %H:%M:%S"),
        "image_path": output_path,
    }
    meta_path = os.path.join(args.output, f"{scene_name}_{time.strftime('%Y%m%d_%H%M%S')}_meta.json")
    with open(meta_path, "w", encoding="utf-8") as f:
        json.dump(meta, f, ensure_ascii=False, indent=2)
    print(f"📝 元数据已保存: {meta_path}")

    return output_path


if __name__ == "__main__":
    main()
