from __future__ import annotations

from pathlib import Path

from PIL import Image, ImageDraw, ImageFont


ROOT = Path(r"D:\1052-os")
PROJECT_DIR = ROOT / "data" / "agent-workspace" / "冰山读史·秦汉风云"
SOURCE = PROJECT_DIR / "01_帝王" / "冰山读史-秦始皇-v2-复古信息图.png"
OUTPUT = PROJECT_DIR / "01_帝王" / "冰山读史-秦始皇-v4-对应版.png"

W = 1080
H = 1920
BG = "#e8d6b5"
PAPER = "#f4e7cf"
INK = "#2f231b"
ACCENT = "#7f3522"
LINE = "#9a6f52"
MUTED = "#6a5546"
TAG_BG = "#f7eddc"

TITLE = "秦始皇真正厉害的"
TITLE2 = "不是统一六国"
SUB = "冰山系统视角：表面是征服，水下是制度。"
FOOT = "你看到的是始皇帝，你没看到的是帝国机器。"

CALLOUTS = [
    ((95, 610, 485, 760), "六国归一", "表面看是吞并战争，本质是把旧封建格局打碎。"),
    ((598, 610, 980, 760), "武力压服", "军事胜利只是结果，真正关键是持续动员与执行力。"),
    ((120, 1188, 490, 1350), "标准化治理", "道路、文字、度量衡，让帝国第一次低成本运转。"),
    ((620, 1180, 985, 1355), "冰山水下部分", "郡县制、法家官僚、中央穿透地方，这才是秦最深的底牌。"),
]


def font(path: str, size: int):
    return ImageFont.truetype(path, size)


def fit_lines(draw: ImageDraw.ImageDraw, text: str, fnt, max_width: int) -> list[str]:
    lines: list[str] = []
    current = ""
    for ch in text:
        test = current + ch
        if draw.textlength(test, font=fnt) <= max_width:
            current = test
        else:
            if current:
                lines.append(current)
            current = ch
    if current:
        lines.append(current)
    return lines


def draw_lines(draw: ImageDraw.ImageDraw, x: int, y: int, lines: list[str], fnt, fill: str, gap: int) -> int:
    for line in lines:
        draw.text((x, y), line, font=fnt, fill=fill)
        y += fnt.size + gap
    return y


def translucent_box(base: Image.Image, box, fill_rgba):
    overlay = Image.new("RGBA", base.size, (0, 0, 0, 0))
    od = ImageDraw.Draw(overlay)
    od.rounded_rectangle(box, radius=18, fill=fill_rgba, outline=(154, 111, 82, 235), width=2)
    return Image.alpha_composite(base.convert("RGBA"), overlay)


def main():
    if not SOURCE.exists():
        raise SystemExit(f"Missing source image: {SOURCE}")

    title_font = font(r"C:\Windows\Fonts\simhei.ttf", 48)
    title2_font = font(r"C:\Windows\Fonts\simhei.ttf", 56)
    sub_font = font(r"C:\Windows\Fonts\msyh.ttc", 24)
    head_font = font(r"C:\Windows\Fonts\simhei.ttf", 30)
    body_font = font(r"C:\Windows\Fonts\msyh.ttc", 22)
    foot_font = font(r"C:\Windows\Fonts\simhei.ttf", 30)

    canvas = Image.new("RGB", (W, H), BG)
    draw = ImageDraw.Draw(canvas)
    draw.rounded_rectangle((34, 34, W - 34, H - 34), radius=28, outline=LINE, width=3, fill=BG)

    art = Image.open(SOURCE).convert("RGB")
    art_w = 960
    art_h = int(art.height * art_w / art.width)
    art = art.resize((art_w, art_h), Image.Resampling.LANCZOS)
    art_x = (W - art_w) // 2
    art_y = 280

    draw.rounded_rectangle((art_x - 8, art_y - 8, art_x + art_w + 8, art_y + art_h + 8), radius=20, fill="#e1c79f", outline=LINE, width=3)
    canvas.paste(art, (art_x, art_y))

    draw.text((86, 64), TITLE, font=title_font, fill=ACCENT)
    draw.text((86, 118), TITLE2, font=title2_font, fill=ACCENT)
    draw.text((90, 196), SUB, font=sub_font, fill=MUTED)

    rgba = canvas.convert("RGBA")
    for box, heading, body in CALLOUTS:
        rgba = translucent_box(rgba, box, (247, 237, 220, 218))
        draw = ImageDraw.Draw(rgba)
        x1, y1, x2, y2 = box
        draw.text((x1 + 18, y1 + 14), heading, font=head_font, fill=ACCENT)
        lines = fit_lines(draw, body, body_font, (x2 - x1) - 36)
        draw_lines(draw, x1 + 18, y1 + 56, lines[:3], body_font, INK, 4)

    draw = ImageDraw.Draw(rgba)
    foot_y = H - 92
    draw.rounded_rectangle((72, foot_y - 18, W - 72, H - 52), radius=18, fill=(244, 231, 207, 235), outline=LINE, width=2)
    draw.text((102, foot_y), FOOT, font=foot_font, fill=ACCENT)

    final = rgba.convert("RGB")
    OUTPUT.parent.mkdir(parents=True, exist_ok=True)
    final.save(OUTPUT, quality=95)
    print(OUTPUT)


if __name__ == "__main__":
    main()
