#!/usr/bin/env python3
"""
build_enemies_v3.py
Original lineless color-block pixel-art battle monsters for 《帶著我的DNA前進吧》 v0.2.0.
- 5 Civilizations x (1 Minion 48x48 + 1 Boss 64x64) = 10 original pixel monsters
- 0% black outlines: pure multi-tone color clusters + rim highlights
- 100% facing LEFT toward the player's slime party
- Smooth 6-frame idle_breathe, 6-frame attack, 4-frame hit spritesheets
"""
import os, json, math
from PIL import Image, ImageDraw

OUT_DIR = "/workspace/kuda_work/slime_clan/assets/battle_enemies_v3"
os.makedirs(OUT_DIR, exist_ok=True)

def rgba(hex_s, a=255):
    hex_s = hex_s.lstrip("#")
    return (int(hex_s[0:2],16), int(hex_s[2:4],16), int(hex_s[4:6],16), a)

def px(draw, x, y, col):
    draw.point((int(round(x)), int(round(y))), fill=col)

def rect(draw, x0, y0, x1, y1, col):
    draw.rectangle([int(round(x0)), int(round(y0)), int(round(x1)), int(round(y1))], fill=col)

def ell(draw, x0, y0, x1, y1, col):
    draw.ellipse([int(round(x0)), int(round(y0)), int(round(x1)), int(round(y1))], fill=col)

def poly(draw, pts, col):
    draw.polygon([(int(round(x)), int(round(y))) for x, y in pts], fill=col)

def draw_shadow(draw, cx, by, rx, ry):
    ell(draw, cx - rx, by - ry, cx + rx, by + ry, (48, 36, 28, 70))

# ════════════════════════════════════════════════════════════════
# 1. CHINA MINION (48x48): 青銅符靈 (Bronze Talisman Spirit)
# ════════════════════════════════════════════════════════════════
def draw_china_minion(phase, mode="idle"):
    img = Image.new("RGBA", (48, 48), (0,0,0,0))
    d = ImageDraw.Draw(img)
    bob = int(round(math.sin(phase * math.tau) * 2.0))
    lunge = -5 if (mode == "attack" and 0.35 <= phase <= 0.65) else (2 if mode == "hit" else 0)
    cx, cy = 24 + lunge, 23 + bob
    draw_shadow(d, 24 + lunge//2, 43, 11, 3)

    # Jade spirit aura behind (soft teal color blocks)
    ell(d, cx-12, cy-11, cx+13, cy+13, rgba("#2f7e75", 130))
    ell(d, cx-9, cy-13, cx+10, cy+9, rgba("#53b3a2", 160))

    # Floating bronze bell-like body (facing left)
    # Deep bronze shadow right, bright patina left
    poly(d, [(cx-10, cy+10), (cx-8, cy-9), (cx+8, cy-9), (cx+11, cy+10)], rgba("#4c6e62"))
    poly(d, [(cx-10, cy+10), (cx-8, cy-9), (cx+2, cy-9), (cx+1, cy+10)], rgba("#6d9987"))
    # Rim light on left edge (facing slime)
    rect(d, cx-9, cy-7, cx-7, cy+8, rgba("#a7d6be"))
    # Gold inlaid cloud-thunder band
    rect(d, cx-9, cy+5, cx+10, cy+7, rgba("#d9a94e"))
    rect(d, cx-8, cy+6, cx-4, cy+6, rgba("#f7d88b"))
    rect(d, cx-8, cy-9, cx+8, cy-7, rgba("#c9953b"))
    # Top bronze loop crown
    ell(d, cx-4, cy-15, cx+4, cy-8, rgba("#c9953b"))
    ell(d, cx-2, cy-13, cx+2, cy-10, rgba("#f7d88b"))

    # Glowing amber eyes looking LEFT
    rect(d, cx-7, cy-3, cx-4, cy-1, rgba("#fff0b5"))
    px(d, cx-7, cy-2, rgba("#e65c2e"))
    rect(d, cx-2, cy-3, cx+1, cy-1, rgba("#fff0b5"))
    px(d, cx-2, cy-2, rgba("#e65c2e"))

    # Fluttering vermilion talisman ribbon trailing RIGHT
    wave = int(round(math.sin(phase * math.tau + 1.2) * 2))
    poly(d, [(cx+9, cy-4), (cx+17, cy-6+wave), (cx+18, cy+2+wave), (cx+10, cy+3)], rgba("#c9382b"))
    rect(d, cx+11, cy-3+wave//2, cx+15, cy-1+wave//2, rgba("#f5d57a"))
    return img

# ════════════════════════════════════════════════════════════════
# 2. CHINA BOSS (64x64): 饕餮青銅將 (Taotie Bronze General)
# ════════════════════════════════════════════════════════════════
def draw_china_boss(phase, mode="idle"):
    img = Image.new("RGBA", (64, 64), (0,0,0,0))
    d = ImageDraw.Draw(img)
    br = int(round(math.sin(phase * math.tau) * 1.8))
    lunge = -7 if (mode == "attack" and 0.35 <= phase <= 0.65) else (3 if mode == "hit" else 0)
    cx, cy = 33 + lunge, 34
    draw_shadow(d, 33 + lunge//2, 58, 21, 5)

    # Back spirit flames (jade + gold)
    fw = int(round(math.cos(phase * math.tau) * 2))
    poly(d, [(cx+10, cy-14), (cx+23, cy-25+fw), (cx+25, cy-8+fw), (cx+14, cy+4)], rgba("#398c7c"))
    poly(d, [(cx+12, cy-10), (cx+20, cy-18+fw), (cx+21, cy-6+fw), (cx+14, cy+2)], rgba("#7fd6be"))

    # Heavy bronze legs & claws
    rect(d, cx-14, cy+12, cx-6, cy+22, rgba("#3f5c53"))
    rect(d, cx-15, cy+19, cx-7, cy+23, rgba("#c9953b"))
    rect(d, cx+5, cy+12, cx+13, cy+22, rgba("#344d45"))
    rect(d, cx+4, cy+19, cx+12, cy+23, rgba("#a6782a"))

    # Massive Taotie torso & pauldron
    ell(d, cx-18, cy-14+br, cx+18, cy+16, rgba("#3c5e54"))
    ell(d, cx-18, cy-14+br, cx+6, cy+14, rgba("#5a8778"))
    # Left rim highlight
    ell(d, cx-18, cy-11+br, cx-11, cy+8, rgba("#8cc2ad"))

    # Ornate curved bronze horns sweeping up & left
    poly(d, [(cx-12, cy-12+br), (cx-22, cy-24+br), (cx-15, cy-27+br), (cx-7, cy-14+br)], rgba("#c9953b"))
    poly(d, [(cx-19, cy-23+br), (cx-15, cy-26+br), (cx-10, cy-16+br), (cx-13, cy-15+br)], rgba("#f7d88b"))
    poly(d, [(cx+2, cy-14+br), (cx+10, cy-27+br), (cx+16, cy-23+br), (cx+8, cy-12+br)], rgba("#a8792b"))
    poly(d, [(cx+6, cy-16+br), (cx+11, cy-24+br), (cx+13, cy-22+br), (cx+8, cy-14+br)], rgba("#e6be6a"))

    # Gold Taotie mask crest & fierce brow facing LEFT
    rect(d, cx-15, cy-8+br, cx+4, cy-4+br, rgba("#d9a94e"))
    rect(d, cx-15, cy-8+br, cx-6, cy-6+br, rgba("#fae196"))
    # Fierce crimson-gold eyes staring LEFT
    rect(d, cx-14, cy-3+br, cx-9, cy+1+br, rgba("#fff0b5"))
    rect(d, cx-14, cy-2+br, cx-12, cy+0+br, rgba("#d93626"))
    rect(d, cx-5, cy-3+br, cx+0, cy+1+br, rgba("#fff0b5"))
    rect(d, cx-5, cy-2+br, cx-3, cy+0+br, rgba("#d93626"))

    # Wide fangs & vermilion maw
    rect(d, cx-14, cy+4+br, cx+1, cy+9+br, rgba("#9e2620"))
    poly(d, [(cx-13, cy+4+br), (cx-11, cy+9+br), (cx-9, cy+4+br)], rgba("#f5eedc"))
    poly(d, [(cx-4, cy+4+br), (cx-2, cy+9+br), (cx+0, cy+4+br)], rgba("#f5eedc"))

    # Left bronze halberd / ceremonial axe raised forward
    ax = -3 if mode == "attack" else 0
    rect(d, cx-24+ax, cy-12+br, cx-21+ax, cy+20, rgba("#7a4b2a"))
    poly(d, [(cx-28+ax, cy-10+br), (cx-21+ax, cy-14+br), (cx-21+ax, cy+2+br), (cx-27+ax, cy-1+br)], rgba("#d9a94e"))
    rect(d, cx-28+ax, cy-9+br, cx-26+ax, cy-2+br, rgba("#fff0b5"))
    return img

# ════════════════════════════════════════════════════════════════
# 3. JAPAN MINION (48x48): 紅紙提燈妖 (Vermilion Lantern Yokai)
# ════════════════════════════════════════════════════════════════
def draw_japan_minion(phase, mode="idle"):
    img = Image.new("RGBA", (48, 48), (0,0,0,0))
    d = ImageDraw.Draw(img)
    bob = int(round(math.sin(phase * math.tau) * 2.5))
    lunge = -5 if (mode == "attack" and 0.35 <= phase <= 0.65) else (2 if mode == "hit" else 0)
    cx, cy = 24 + lunge, 23 + bob
    draw_shadow(d, 24 + lunge//2, 43, 10, 3)

    # Top & bottom lacquer wood caps
    rect(d, cx-7, cy-13, cx+7, cy-10, rgba("#5c3224"))
    rect(d, cx-6, cy-13, cx+1, cy-11, rgba("#8c4e38"))
    rect(d, cx-6, cy+10, cx+6, cy+13, rgba("#5c3224"))
    # Top iron ring
    ell(d, cx-3, cy-17, cx+3, cy-12, rgba("#c89b3c"))

    # Paper lantern body (warm cream & vermilion bands)
    ell(d, cx-11, cy-11, cx+11, cy+11, rgba("#c9382b"))
    ell(d, cx-11, cy-11, cx+4, cy+10, rgba("#e6553e"))
    ell(d, cx-9, cy-9, cx+2, cy+8, rgba("#f5d9a6"))
    # Ribbed bands
    rect(d, cx-10, cy-5, cx+10, cy-4, rgba("#b52d22"))
    rect(d, cx-10, cy+5, cx+10, cy+6, rgba("#b52d22"))

    # Single expressive yokai eye staring LEFT
    ell(d, cx-9, cy-4, cx-2, cy+3, rgba("#fff9eb"))
    rect(d, cx-8, cy-2, cx-6, cy+1, rgba("#2e2038"))
    px(d, cx-7, cy-2, rgba("#f5c249"))

    # Playful pink tongue darting LEFT
    tw = int(round(math.sin(phase * math.tau * 2) * 1.5))
    poly(d, [(cx-9, cy+4), (cx-15, cy+7+tw), (cx-14, cy+10+tw), (cx-6, cy+7)], rgba("#e86f83"))
    rect(d, cx-14, cy+7+tw, cx-10, cy+8+tw, rgba("#ffadba"))

    # Floating spirit wisp behind right
    ell(d, cx+11, cy-8-bob//2, cx+16, cy-3-bob//2, rgba("#7ec8e3", 190))
    ell(d, cx+12, cy-7-bob//2, cx+15, cy-4-bob//2, rgba("#e3f8ff", 220))
    return img

# ════════════════════════════════════════════════════════════════
# 4. JAPAN BOSS (64x64): 緋尾妖狐大將 (Crimson Nine-Tail Fox General)
# ════════════════════════════════════════════════════════════════
def draw_japan_boss(phase, mode="idle"):
    img = Image.new("RGBA", (64, 64), (0,0,0,0))
    d = ImageDraw.Draw(img)
    br = int(round(math.sin(phase * math.tau) * 1.6))
    lunge = -7 if (mode == "attack" and 0.35 <= phase <= 0.65) else (3 if mode == "hit" else 0)
    cx, cy = 32 + lunge, 36
    draw_shadow(d, 32 + lunge//2, 58, 22, 5)

    # Fanning radiant fox tails behind (swaying with phase)
    sw = int(round(math.sin(phase * math.tau) * 2.5))
    tails = [
        [(cx+4, cy+6), (cx+18, cy-18+sw), (cx+26, cy-10+sw), (cx+14, cy+10)],
        [(cx+6, cy+8), (cx+26, cy-8-sw), (cx+29, cy+4-sw), (cx+14, cy+14)],
        [(cx-2, cy+2), (cx+6, cy-24+sw), (cx+16, cy-20+sw), (cx+8, cy+6)],
    ]
    for pts in tails:
        poly(d, pts, rgba("#d9432b"))
        # Cream-white fluffy tips
        tip = [pts[1], ((pts[1][0]+pts[2][0])//2, (pts[1][1]+pts[2][1])//2 - 2), pts[2],
               ((pts[0][0]+pts[1][0])//2, (pts[0][1]+pts[1][1])//2)]
        poly(d, tip, rgba("#fae8cc"))

    # Fox seated body (warm ivory fur + crimson-gold haori sash)
    ell(d, cx-13, cy-6+br, cx+13, cy+20, rgba("#e3cdb0"))
    ell(d, cx-13, cy-6+br, cx+4, cy+18, rgba("#faf0df"))
    # Crimson kimono collar & gold shimenawa cord
    poly(d, [(cx-12, cy+2+br), (cx+8, cy+4+br), (cx+6, cy+14), (cx-13, cy+12)], rgba("#b82925"))
    rect(d, cx-12, cy+6+br, cx+7, cy+8+br, rgba("#e8bc54"))

    # Front paws
    ell(d, cx-14, cy+16, cx-6, cy+22, rgba("#faf0df"))
    ell(d, cx-5, cy+17, cx+3, cy+22, rgba("#e3cdb0"))

    # Fox head facing LEFT (sharp snout, tall ears)
    ell(d, cx-17, cy-19+br, cx+3, cy-1+br, rgba("#faf0df"))
    # Snout protruding LEFT
    poly(d, [(cx-16, cy-12+br), (cx-24, cy-7+br), (cx-15, cy-3+br)], rgba("#faf0df"))
    px(d, cx-24, cy-7+br, rgba("#b82925"))

    # Tall pointed fox ears (crimson inner + ivory outer)
    poly(d, [(cx-11, cy-18+br), (cx-14, cy-30+br), (cx-5, cy-20+br)], rgba("#faf0df"))
    poly(d, [(cx-11, cy-19+br), (cx-13, cy-26+br), (cx-7, cy-20+br)], rgba("#d9432b"))
    poly(d, [(cx-2, cy-18+br), (cx+2, cy-30+br), (cx+6, cy-17+br)], rgba("#e3cdb0"))
    poly(d, [(cx+0, cy-19+br), (cx+2, cy-26+br), (cx+4, cy-18+br)], rgba("#b82925"))

    # Slanted golden-crimson kitsune eye staring LEFT + red kumadori cheek mark
    poly(d, [(cx-15, cy-11+br), (cx-10, cy-13+br), (cx-9, cy-9+br), (cx-14, cy-8+br)], rgba("#f5c249"))
    rect(d, cx-14, cy-11+br, cx-12, cy-9+br, rgba("#a81c1c"))
    rect(d, cx-13, cy-6+br, cx-8, cy-5+br, rgba("#d9432b"))

    # Floating foxfire orb in front left
    fx = cx - 22
    fy = cy + 2 - sw
    ell(d, fx-4, fy-4, fx+4, fy+4, rgba("#53c4d9", 200))
    ell(d, fx-2, fy-2, fx+2, fy+2, rgba("#e6fbff", 240))
    return img

# ════════════════════════════════════════════════════════════════
# 5. GREECE MINION (48x48): 銅盾蛇髮靈 (Bronze-Shield Gorgon Wisp)
# ════════════════════════════════════════════════════════════════
def draw_greece_minion(phase, mode="idle"):
    img = Image.new("RGBA", (48, 48), (0,0,0,0))
    d = ImageDraw.Draw(img)
    bob = int(round(math.sin(phase * math.tau) * 2.0))
    lunge = -5 if (mode == "attack" and 0.35 <= phase <= 0.65) else (2 if mode == "hit" else 0)
    cx, cy = 24 + lunge, 24 + bob
    draw_shadow(d, 24 + lunge//2, 43, 10, 3)

    # Wriggling emerald serpents crowning the bronze shield
    sw = int(round(math.sin(phase * math.tau) * 2))
    poly(d, [(cx-6, cy-10), (cx-12, cy-17+sw), (cx-8, cy-19+sw), (cx-2, cy-11)], rgba("#3a8f6a"))
    poly(d, [(cx+1, cy-11), (cx+7, cy-19-sw), (cx+11, cy-16-sw), (cx+6, cy-9)], rgba("#2b6e52"))
    poly(d, [(cx+9, cy-4), (cx+17, cy-7+sw), (cx+17, cy-2+sw), (cx+10, cy+1)], rgba("#3a8f6a"))
    px(d, cx-11, cy-18+sw, rgba("#fae17a"))
    px(d, cx+9, cy-17-sw, rgba("#fae17a"))

    # Round Hoplite Bronze Shield (facing left-3/4)
    ell(d, cx-11, cy-11, cx+12, cy+12, rgba("#9e6b2b"))
    ell(d, cx-11, cy-11, cx+7, cy+11, rgba("#d9a148"))
    ell(d, cx-9, cy-9, cx+4, cy+9, rgba("#f2ca74"))
    # Inner Aegean blue enamel ring
    ell(d, cx-7, cy-7, cx+4, cy+7, rgba("#2e5f8a"))
    ell(d, cx-6, cy-6, cx+2, cy+6, rgba("#4481b5"))

    # Marble Gorgon relief face looking LEFT
    ell(d, cx-5, cy-5, cx+2, cy+5, rgba("#e6dfd1"))
    rect(d, cx-5, cy-2, cx-3, cy+0, rgba("#fae17a"))
    rect(d, cx-1, cy-2, cx+1, cy+0, rgba("#fae17a"))
    return img

# ════════════════════════════════════════════════════════════════
# 6. GREECE BOSS (64x64): 金羽獅鷲大將 (Golden Griffin General)
# ════════════════════════════════════════════════════════════════
def draw_greece_boss(phase, mode="idle"):
    img = Image.new("RGBA", (64, 64), (0,0,0,0))
    d = ImageDraw.Draw(img)
    fl = int(round(math.sin(phase * math.tau) * 3.0))
    lunge = -7 if (mode == "attack" and 0.35 <= phase <= 0.65) else (3 if mode == "hit" else 0)
    cx, cy = 33 + lunge, 35
    draw_shadow(d, 33 + lunge//2, 58, 21, 5)

    # Majestic spreading golden-white eagle wings
    poly(d, [(cx+2, cy-6), (cx+22, cy-26+fl), (cx+27, cy-14+fl), (cx+12, cy+2)], rgba("#d9a441"))
    poly(d, [(cx+4, cy-6), (cx+20, cy-22+fl), (cx+23, cy-14+fl), (cx+10, cy+0)], rgba("#fae29c"))
    poly(d, [(cx-4, cy-8), (cx+8, cy-28-fl//2), (cx+15, cy-20-fl//2), (cx+4, cy-2)], rgba("#f2ead8"))

    # Lion hindquarters & golden tail
    ell(d, cx-6, cy+0, cx+19, cy+16, rgba("#c98d36"))
    ell(d, cx-4, cy+0, cx+14, cy+13, rgba("#e6b053"))
    poly(d, [(cx+17, cy+6), (cx+25, cy+14-fl//2), (cx+23, cy+17-fl//2), (cx+15, cy+10)], rgba("#c98d36"))
    ell(d, cx+22, cy+13-fl//2, cx+27, cy+18-fl//2, rgba("#f7d88b"))

    # Legs & talons
    rect(d, cx-13, cy+11, cx-7, cy+22, rgba("#e6b053"))
    rect(d, cx-16, cy+20, cx-8, cy+23, rgba("#fae29c"))
    rect(d, cx+8, cy+11, cx+14, cy+22, rgba("#b57a28"))
    rect(d, cx+6, cy+20, cx+13, cy+23, rgba("#d9a441"))

    # Feathered white-gold eagle chest & Aegean blue breastplate
    ell(d, cx-16, cy-8, cx+4, cy+14, rgba("#f5efe2"))
    poly(d, [(cx-14, cy+0), (cx+2, cy+0), (cx+0, cy+11), (cx-12, cy+11)], rgba("#2b5c8c"))
    rect(d, cx-13, cy+3, cx+1, cy+5, rgba("#f2ca74"))

    # Eagle head facing LEFT with hooked golden beak & crest
    ell(d, cx-18, cy-20, cx-3, cy-5, rgba("#ffffff"))
    poly(d, [(cx-12, cy-19), (cx-5, cy-26), (cx-2, cy-17)], rgba("#e6b053"))
    # Hooked beak pointing LEFT
    poly(d, [(cx-17, cy-15), (cx-27, cy-11), (cx-24, cy-7), (cx-16, cy-9)], rgba("#e6a82e"))
    poly(d, [(cx-17, cy-15), (cx-25, cy-11), (cx-17, cy-11)], rgba("#fff0b5"))
    # Piercing sapphire eye staring LEFT
    rect(d, cx-15, cy-14, cx-11, cy-11, rgba("#1e4e7a"))
    px(d, cx-14, cy-13, rgba("#8ce4ff"))
    return img

# ════════════════════════════════════════════════════════════════
# 7. NORSE MINION (48x48): 霜紋冰精 (Runic Frost Sprite)
# ════════════════════════════════════════════════════════════════
def draw_norse_minion(phase, mode="idle"):
    img = Image.new("RGBA", (48, 48), (0,0,0,0))
    d = ImageDraw.Draw(img)
    bob = int(round(math.sin(phase * math.tau) * 2.2))
    lunge = -5 if (mode == "attack" and 0.35 <= phase <= 0.65) else (2 if mode == "hit" else 0)
    cx, cy = 24 + lunge, 23 + bob
    draw_shadow(d, 24 + lunge//2, 43, 10, 3)

    # Faceted glacial crystal diamond body (no outlines, crisp color planes)
    poly(d, [(cx, cy-15), (cx+12, cy-1), (cx+3, cy+14), (cx-11, cy+2)], rgba("#437396"))
    poly(d, [(cx, cy-15), (cx+3, cy+14), (cx-11, cy+2)], rgba("#73b0d9"))
    poly(d, [(cx, cy-15), (cx-2, cy-1), (cx-11, cy+2)], rgba("#bce8ff"))
    # Orbiting ice shards
    sh = int(round(math.cos(phase * math.tau) * 2))
    poly(d, [(cx-15, cy-8+sh), (cx-12, cy-13+sh), (cx-10, cy-6+sh)], rgba("#bce8ff"))
    poly(d, [(cx+12, cy-10-sh), (cx+16, cy-5-sh), (cx+11, cy-2-sh)], rgba("#73b0d9"))

    # Glowing Norse rune eye looking LEFT
    rect(d, cx-8, cy-3, cx-3, cy+1, rgba("#e6fbff"))
    rect(d, cx-8, cy-2, cx-6, cy+0, rgba("#254a6e"))
    # Carved rune glow on flank
    rect(d, cx+2, cy-4, cx+3, cy+4, rgba("#a6ebff"))
    rect(d, cx+4, cy-2, cx+6, cy-1, rgba("#a6ebff"))
    return img

# ════════════════════════════════════════════════════════════════
# 8. NORSE BOSS (64x64): 霜鏈魔狼大將 (Frost-Chained Fenrir General)
# ════════════════════════════════════════════════════════════════
def draw_norse_boss(phase, mode="idle"):
    img = Image.new("RGBA", (64, 64), (0,0,0,0))
    d = ImageDraw.Draw(img)
    br = int(round(math.sin(phase * math.tau) * 1.6))
    lunge = -7 if (mode == "attack" and 0.35 <= phase <= 0.65) else (3 if mode == "hit" else 0)
    cx, cy = 33 + lunge, 36
    draw_shadow(d, 33 + lunge//2, 58, 23, 5)

    # Spiky frost mane & tail behind
    sw = int(round(math.sin(phase * math.tau) * 2))
    poly(d, [(cx+12, cy+2), (cx+26, cy-12+sw), (cx+27, cy+0+sw), (cx+16, cy+10)], rgba("#6e9ec2"))
    poly(d, [(cx+15, cy+2), (cx+24, cy-9+sw), (cx+24, cy-2+sw), (cx+17, cy+6)], rgba("#c2ebff"))

    # Muscular wolf torso (slate-indigo fur + frost highlights)
    ell(d, cx-16, cy-6+br, cx+18, cy+15, rgba("#3c4d66"))
    ell(d, cx-16, cy-7+br, cx+8, cy+12, rgba("#5a7191"))
    # Ice-crystal shoulder spikes
    poly(d, [(cx-6, cy-7+br), (cx-2, cy-20+br), (cx+4, cy-6+br)], rgba("#8cc8eb"))
    poly(d, [(cx+2, cy-6+br), (cx+9, cy-18+br), (cx+12, cy-4+br)], rgba("#5fa0c9"))

    # Powerful wolf legs
    rect(d, cx-15, cy+10, cx-9, cy+22, rgba("#5a7191"))
    rect(d, cx-17, cy+19, cx-10, cy+23, rgba("#c2ebff"))
    rect(d, cx+8, cy+10, cx+15, cy+22, rgba("#3c4d66"))
    rect(d, cx+6, cy+19, cx+13, cy+23, rgba("#8cc8eb"))

    # Runic bronze-iron collar & broken chain swinging
    rect(d, cx-15, cy-4+br, cx-6, cy+2+br, rgba("#8c7355"))
    rect(d, cx-14, cy-3+br, cx-10, cy+0+br, rgba("#d9bc8c"))
    ell(d, cx-18, cy+2+br+sw//2, cx-12, cy+8+br+sw//2, rgba("#a68c68"))

    # Fierce Fenrir wolf head facing LEFT
    poly(d, [(cx-19, cy-16+br), (cx-5, cy-19+br), (cx-3, cy-4+br), (cx-20, cy-4+br)], rgba("#5a7191"))
    # Long snarling wolf snout LEFT
    poly(d, [(cx-19, cy-12+br), (cx-28, cy-8+br), (cx-27, cy-4+br), (cx-17, cy-4+br)], rgba("#7e98ba"))
    # Fangs
    poly(d, [(cx-25, cy-4+br), (cx-24, cy-1+br), (cx-22, cy-4+br)], rgba("#ffffff"))
    poly(d, [(cx-20, cy-4+br), (cx-19, cy-1+br), (cx-17, cy-4+br)], rgba("#ffffff"))
    # Pointed wolf ears
    poly(d, [(cx-13, cy-17+br), (cx-15, cy-26+br), (cx-8, cy-18+br)], rgba("#7e98ba"))
    poly(d, [(cx-7, cy-18+br), (cx-6, cy-25+br), (cx-2, cy-17+br)], rgba("#3c4d66"))
    # Glowing icy-cyan wolf eye staring LEFT
    rect(d, cx-18, cy-13+br, cx-13, cy-10+br, rgba("#7ef2ff"))
    px(d, cx-18, cy-12+br, rgba("#ffffff"))
    return img

# ════════════════════════════════════════════════════════════════
# 9. EGYPT MINION (48x48): 青金聖甲蟲 (Lapis Scarab)
# ════════════════════════════════════════════════════════════════
def draw_egypt_minion(phase, mode="idle"):
    img = Image.new("RGBA", (48, 48), (0,0,0,0))
    d = ImageDraw.Draw(img)
    bob = int(round(math.sin(phase * math.tau) * 2.0))
    lunge = -5 if (mode == "attack" and 0.35 <= phase <= 0.65) else (2 if mode == "hit" else 0)
    cx, cy = 24 + lunge, 24 + bob
    draw_shadow(d, 24 + lunge//2, 43, 11, 3)

    # Shimmering translucent gold wings fluttering behind
    fw = int(round(math.sin(phase * math.tau * 2) * 3))
    poly(d, [(cx+2, cy-6), (cx+16, cy-16+fw), (cx+18, cy-7+fw), (cx+6, cy+0)], rgba("#f2ca6b", 210))
    poly(d, [(cx+4, cy-2), (cx+17, cy-4-fw), (cx+16, cy+5-fw), (cx+6, cy+4)], rgba("#d9a13b", 190))

    # Lapis lazuli carapace with gold trim (facing left)
    ell(d, cx-10, cy-8, cx+12, cy+10, rgba("#1e428a"))
    ell(d, cx-10, cy-8, cx+7, cy+7, rgba("#2e62bf"))
    ell(d, cx-8, cy-7, cx+2, cy+2, rgba("#5a96eb"))
    # Gold central ridge & collar
    rect(d, cx-10, cy+0, cx+11, cy+2, rgba("#e6b94c"))
    rect(d, cx-7, cy-8, cx-5, cy+9, rgba("#e6b94c"))

    # Glowing sun disk held in front mandibles (left)
    ell(d, cx-17, cy-5, cx-10, cy+2, rgba("#f5a623"))
    ell(d, cx-16, cy-4, cx-11, cy+1, rgba("#fff3b0"))
    # Golden eye staring LEFT
    rect(d, cx-9, cy-4, cx-7, cy-2, rgba("#fff3b0"))
    return img

# ════════════════════════════════════════════════════════════════
# 10. EGYPT BOSS (64x64): 冥殿胡狼大將 (Anubis Jackal Guardian)
# ════════════════════════════════════════════════════════════════
def draw_egypt_boss(phase, mode="idle"):
    img = Image.new("RGBA", (64, 64), (0,0,0,0))
    d = ImageDraw.Draw(img)
    br = int(round(math.sin(phase * math.tau) * 1.5))
    lunge = -7 if (mode == "attack" and 0.35 <= phase <= 0.65) else (3 if mode == "hit" else 0)
    cx, cy = 34 + lunge, 35
    draw_shadow(d, 34 + lunge//2, 58, 19, 5)

    # Golden sun halo disk behind head
    ell(d, cx-12, cy-28+br, cx+10, cy-6+br, rgba("#e6b33c", 180))
    ell(d, cx-9, cy-25+br, cx+7, cy-9+br, rgba("#fff0ad", 210))

    # Tall regal body: deep obsidian-indigo & gold-trimmed royal kilt
    poly(d, [(cx-11, cy-2+br), (cx+11, cy-2+br), (cx+14, cy+22), (cx-13, cy+22)], rgba("#272b47"))
    poly(d, [(cx-11, cy-2+br), (cx+2, cy-2+br), (cx+1, cy+22), (cx-13, cy+22)], rgba("#3c436b"))
    # Gold & lapis broad collar (Usekh)
    poly(d, [(cx-13, cy-4+br), (cx+12, cy-4+br), (cx+9, cy+5+br), (cx-11, cy+5+br)], rgba("#e6b94c"))
    rect(d, cx-10, cy-1+br, cx+8, cy+1+br, rgba("#2860b8"))
    # Royal white-gold shendyt apron
    poly(d, [(cx-8, cy+9), (cx+5, cy+9), (cx+3, cy+22), (cx-9, cy+22)], rgba("#f2e7cf"))
    rect(d, cx-4, cy+9, cx-1, cy+22, rgba("#e6b94c"))

    # Jackal head facing LEFT (sleek indigo-slate, never pure black!)
    ell(d, cx-12, cy-20+br, cx+5, cy-5+br, rgba("#323859"))
    # Long jackal snout pointing LEFT
    poly(d, [(cx-11, cy-15+br), (cx-23, cy-11+br), (cx-22, cy-7+br), (cx-10, cy-7+br)], rgba("#464e78"))
    # Tall upright jackal ears with gold rims
    poly(d, [(cx-5, cy-19+br), (cx-7, cy-31+br), (cx-1, cy-19+br)], rgba("#464e78"))
    rect(d, cx-6, cy-28+br, cx-5, cy-21+br, rgba("#e6b94c"))
    poly(d, [(cx+1, cy-19+br), (cx+4, cy-31+br), (cx+7, cy-18+br)], rgba("#323859"))
    rect(d, cx+3, cy-28+br, cx+4, cy-21+br, rgba("#c99834"))
    # Nemes striped headdress falling onto shoulders
    poly(d, [(cx+2, cy-16+br), (cx+13, cy-10+br), (cx+14, cy+4+br), (cx+4, cy+2+br)], rgba("#2860b8"))
    rect(d, cx+4, cy-12+br, cx+12, cy-10+br, rgba("#e6b94c"))
    rect(d, cx+5, cy-6+br, cx+13, cy-4+br, rgba("#e6b94c"))
    # Piercing amber Eye of Horus staring LEFT
    rect(d, cx-11, cy-14+br, cx-7, cy-11+br, rgba("#ffe875"))
    px(d, cx-11, cy-13+br, rgba("#b82925"))

    # Golden Was-scepter held forward on the left
    sx = -3 if mode == "attack" else 0
    rect(d, cx-22+sx, cy-14+br, cx-19+sx, cy+22, rgba("#e6b94c"))
    rect(d, cx-22+sx, cy-14+br, cx-21+sx, cy+22, rgba("#fff0ad"))
    ell(d, cx-25+sx, cy-19+br, cx-16+sx, cy-12+br, rgba("#46d9c8"))
    ell(d, cx-23+sx, cy-17+br, cx-18+sx, cy-14+br, rgba("#e3fffa"))
    return img

MONSTERS = [
    {"id": "china_minion", "civ": "china", "role": "minion", "name": "青銅符靈", "grid": "48x48", "fn": draw_china_minion},
    {"id": "china_boss",   "civ": "china", "role": "boss",   "name": "饕餮青銅將", "grid": "64x64", "fn": draw_china_boss},
    {"id": "japan_minion", "civ": "japan", "role": "minion", "name": "紅紙提燈妖", "grid": "48x48", "fn": draw_japan_minion},
    {"id": "japan_boss",   "civ": "japan", "role": "boss",   "name": "緋尾妖狐大將", "grid": "64x64", "fn": draw_japan_boss},
    {"id": "greece_minion","civ": "greece","role": "minion", "name": "銅盾蛇髮靈", "grid": "48x48", "fn": draw_greece_minion},
    {"id": "greece_boss",  "civ": "greece","role": "boss",   "name": "金羽獅鷲大將", "grid": "64x64", "fn": draw_greece_boss},
    {"id": "norse_minion", "civ": "norse", "role": "minion", "name": "霜紋冰精", "grid": "48x48", "fn": draw_norse_minion},
    {"id": "norse_boss",   "civ": "norse", "role": "boss",   "name": "霜鏈魔狼大將", "grid": "64x64", "fn": draw_norse_boss},
    {"id": "egypt_minion", "civ": "egypt", "role": "minion", "name": "青金聖甲蟲", "grid": "48x48", "fn": draw_egypt_minion},
    {"id": "egypt_boss",   "civ": "egypt", "role": "boss",   "name": "冥殿胡狼大將", "grid": "64x64", "fn": draw_egypt_boss},
]

def apply_hit_flash(im, idx):
    if idx not in (0, 1):
        return im
    out = im.copy()
    pix = out.load()
    w, h = out.size
    for y in range(h):
        for x in range(w):
            r, g, b, a = pix[x, y]
            if a > 30:
                mix = 0.65 if idx == 0 else 0.35
                pix[x, y] = (
                    int(r + (255 - r) * mix),
                    int(g + (242 - g) * mix),
                    int(b + (220 - b) * mix),
                    a
                )
    return out

manifest = []
# Also build a contact sheet to visually inspect all 10 monsters
sheet = Image.new("RGBA", (5 * 160, 2 * 160), rgba("#f3e8d2"))
sd = ImageDraw.Draw(sheet)

for i, m in enumerate(MONSTERS):
    sz = 64 if m["grid"] == "64x64" else 48
    anims = {}
    for anim_key, n_frames in [("idle_breathe", 6), ("attack", 6), ("hit", 4)]:
        strip = Image.new("RGBA", (sz * n_frames, sz), (0,0,0,0))
        for f in range(n_frames):
            ph = f / float(n_frames)
            frame = m["fn"](ph, "idle" if anim_key == "idle_breathe" else anim_key)
            if anim_key == "hit":
                frame = apply_hit_flash(frame, f)
            strip.paste(frame, (f * sz, 0), frame)
        fname = f"{m['id']}_{anim_key}.png"
        strip.save(os.path.join(OUT_DIR, fname))
        anims[anim_key] = {"file": fname, "frames": n_frames, "size": sz}

    # Paste 2x scaled preview into contact sheet
    prev = m["fn"](0.0, "idle").resize((sz * 2, sz * 2), Image.Resampling.NEAREST)
    col = i // 2
    row = i % 2
    ox = col * 160 + (160 - sz * 2) // 2
    oy = row * 160 + (160 - sz * 2) // 2
    sheet.paste(prev, (ox, oy), prev)

    manifest.append({
        "id": m["id"],
        "civ": m["civ"],
        "role": m["role"],
        "name": m["name"],
        "grid": m["grid"],
        "size": sz,
        "animations": anims,
    })

with open(os.path.join(OUT_DIR, "enemies_v3_manifest.json"), "w", encoding="utf-8") as f:
    json.dump(manifest, f, ensure_ascii=False, indent=2)

sheet.save(os.path.join(OUT_DIR, "contact_sheet_v3.png"))
print(f"Generated {len(manifest)} original lineless color-block monsters in {OUT_DIR}")
