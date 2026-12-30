#!/usr/bin/env python3
"""Generate clean labelled placeholder PNGs for assets/weapon_fx/gpt_parts/.

These are stand-ins until GPT's drawings are imported with tools/import_gpt_parts.py.
Each placeholder is a transparent PNG at the target in-game size, with a simple
shape hint and a short label so it is obvious which part is which.
"""
from pathlib import Path
from PIL import Image, ImageDraw, ImageFont

OUT = Path(__file__).resolve().parent.parent / "assets" / "weapon_fx" / "gpt_parts"
FONT = "/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf"

# name: (w, h, fill, outline, label)
PARTS = {
    "fist_front": (20, 18),
    "fist_back": (20, 18),
    "claw_upper": (38, 26),
    "claw_lower": (38, 26),
    "fx_slash": (48, 48),
    "fx_blunt": (48, 48),
    "fx_claw": (48, 48),
    "fx_pierce": (34, 34),
    "fx_blast": (62, 62),
    "fx_gust": (48, 48),
}


def label(d, text, box, fill=(255, 255, 255, 255)):
    size = 7 if box[3] - box[1] >= 30 else 6
    try:
        f = ImageFont.truetype(FONT, size)
    except Exception:
        f = ImageFont.load_default()
    x0, y0, x1, y1 = box
    bb = d.textbbox((0, 0), text, font=f)
    tw, th = bb[2] - bb[0], bb[3] - bb[1]
    d.text(((x0 + x1 - tw) / 2 - bb[0], (y0 + y1 - th) / 2 - bb[1]), text, font=f, fill=fill,
           stroke_width=1, stroke_fill=(20, 16, 24, 255))


def fist(name, back):
    w, h = PARTS[name]
    im = Image.new("RGBA", (w, h), (0, 0, 0, 0))
    d = ImageDraw.Draw(im)
    body = (150, 110, 190, 255) if not back else (120, 150, 200, 255)
    d.rounded_rectangle((1, 3, w - 6, h - 2), radius=4, fill=body, outline=(30, 22, 34, 255))
    d.rectangle((w - 7, 5, w - 2, h - 4), fill=(150, 70, 60, 255), outline=(30, 22, 34, 255))  # cuff
    if back:
        for y in (6, 9, 12):
            d.line((4, y, w - 9, y), fill=(80, 100, 150, 255))
    else:
        for y in (6, 9, 12):
            d.point((w - 8, y), fill=(60, 40, 80, 255))
    label(d, "FB" if back else "FF", (1, 3, w - 6, h - 2))
    return im


def claw(name, upper):
    w, h = PARTS[name]
    im = Image.new("RGBA", (w, h), (0, 0, 0, 0))
    d = ImageDraw.Draw(im)
    d.polygon([(1, 8), (16, 4), (20, 12), (16, 22), (1, 18)], fill=(60, 110, 190, 255), outline=(24, 24, 40, 255))
    for i in range(4):
        y = 4 + i * 5
        if upper:
            d.line((18, y + 4, w - 2, y - 1), fill=(40, 36, 48, 255), width=2)
        else:
            d.line((18, y, w - 2, y + 5), fill=(40, 36, 48, 255), width=2)
    label(d, "CU" if upper else "CL", (1, 6, 17, 20))
    return im


def fx(name):
    w, h = PARTS[name]
    im = Image.new("RGBA", (w, h), (0, 0, 0, 0))
    d = ImageDraw.Draw(im)
    cx, cy = w / 2, h / 2
    if name == "fx_slash":
        d.arc((3, 3, w - 4, h - 4), 200, 340, fill=(235, 245, 255, 255), width=4)
        d.arc((6, 6, w - 7, h - 7), 205, 335, fill=(120, 180, 240, 255), width=2)
        tag = "SLASH"
    elif name == "fx_blunt":
        import math
        pts = []
        for i in range(16):
            r = (w / 2 - 2) if i % 2 == 0 else (w / 4)
            a = -math.pi / 2 + i * math.pi / 8
            pts.append((cx + r * math.cos(a), cy + r * math.sin(a)))
        d.polygon(pts, fill=(255, 236, 160, 255), outline=(120, 80, 20, 255))
        tag = "BLUNT"
    elif name == "fx_claw":
        for i in range(4):
            o = (i - 1.5) * 7
            d.line((6 + o, h - 6, w - 8 + o, 6), fill=(220, 40, 40, 255), width=3)
            d.line((7 + o, h - 7, w - 9 + o, 7), fill=(255, 240, 240, 255), width=1)
        tag = "CLAW"
    elif name == "fx_pierce":
        d.line((1, cy, w - 2, cy), fill=(255, 220, 90, 255), width=3)
        d.line((cx, 4, cx, h - 5), fill=(255, 220, 90, 255), width=3)
        d.ellipse((cx - 3, cy - 3, cx + 3, cy + 3), fill=(255, 255, 255, 255))
        tag = "PIERCE"
    elif name == "fx_blast":
        d.ellipse((8, 8, w - 9, h - 9), fill=(240, 110, 40, 255), outline=(50, 40, 40, 255))
        d.ellipse((18, 18, w - 19, h - 19), fill=(255, 210, 90, 255))
        for p in ((4, 10), (w - 8, 6), (w - 6, h - 10), (8, h - 6)):
            d.rectangle((p[0], p[1], p[0] + 3, p[1] + 3), fill=(70, 64, 64, 255))
        tag = "BLAST"
    else:
        for i in range(3):
            x = 6 + i * 12
            d.arc((x, 6, x + 16, h - 6), 280, 80, fill=(210, 245, 220, 255), width=3)
        d.ellipse((8, h - 12, 12, h - 8), fill=(240, 150, 190, 255))
        d.ellipse((w - 14, 8, w - 10, 12), fill=(240, 150, 190, 255))
        tag = "GUST"
    label(d, tag, (0, 0, w, h))
    return im


def main():
    OUT.mkdir(parents=True, exist_ok=True)
    makers = {
        "fist_front": lambda: fist("fist_front", False),
        "fist_back": lambda: fist("fist_back", True),
        "claw_upper": lambda: claw("claw_upper", True),
        "claw_lower": lambda: claw("claw_lower", False),
    }
    for name in PARTS:
        im = makers[name]() if name in makers else fx(name)
        im.save(OUT / f"{name}.png")
        print(name, im.size)


if __name__ == "__main__":
    main()
