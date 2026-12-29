#!/usr/bin/env python3
"""
《帶著我的DNA前進吧》初代史萊姆 v8 全角度＋全戰鬥動作精靈包生成器
100% 沿用已核准 v8 像素網格 (64x64) 與雙風格渲染引擎：
  - Style 1: 深色多色階粗輪廓 (2px 雙色受光/背光深藍框 + 4階賽璐珞色塊)
  - Style 2: 無邊線高質感透亮色塊 (零黑線 + 曲面3D弧光 + 1px透色邊 + 水光淺瞳)
輸出路徑: /workspace/kuda_work/slime_clan/assets/slime_v8_rig/
"""

import os
import sys
import json
import math
import numpy as np
from PIL import Image, ImageDraw, ImageFont

# Import approved v8 core constants/palettes/masks directly so we stay 100% faithful
V8_DIR = "/workspace/kuda_work/slime_clan/protagonist_proto/v8"
sys.path.insert(0, V8_DIR)
from build_v8_sprites import (
    GRID,
    PALETTES_S1,
    PALETTES_S2,
    hex_rgba,
    clean_mask_bumps,
    build_body_mask,
    compute_outline,
    compute_inner_border,
    render_body_s1,
    render_body_s2,
    stamp_template,
    compose,
    EYE_DARK_4x7,
    EYE_DARK_3x7,
    EYE_DARK_4x5,
    EYE_DARK_3x5,
    EYE_LUM_5x8,
    EYE_LUM_4x8,
    EYE_LUM_5x6,
    EYE_LUM_4x6,
)

OUT_ROOT = "/workspace/kuda_work/slime_clan/assets/slime_v8_rig"
FONT_BOLD = "/usr/share/fonts/opentype/noto/NotoSansCJK-Bold.ttc"
FONT_REG = "/usr/share/fonts/opentype/noto/NotoSansCJK-Regular.ttc"

def f_bold(sz): return ImageFont.truetype(FONT_BOLD, sz)
def f_reg(sz): return ImageFont.truetype(FONT_REG, sz)

# Additional expressive pixel-art eye templates (crisp, zero stray pixels)
EYE_DARK_PROFILE_3x6 = [
    ".X.",
    "XHX",
    "XXX",
    "XXX",
    "XXX",
    ".X.",
]
EYE_DARK_PROFILE_3x4 = [
    ".X.",
    "XHX",
    "XXX",
    ".X.",
]
EYE_LUM_PROFILE_4x7 = [
    ".RR.",
    "RGGR",
    "RGGR",
    "RGGR",
    "RGGR",
    "RGGR",
    ".RR.",
]
EYE_LUM_PROFILE_4x5 = [
    ".RR.",
    "RGGR",
    "RGGR",
    "RGGR",
    ".RR.",
]

# Wince / hit eye (> or <)
EYE_HIT_R = [
    "XX..",
    ".XX.",
    "..XX",
    ".XX.",
    "XX..",
]
EYE_HIT_L = [
    "..XX",
    ".XX.",
    "XX..",
    ".XX.",
    "..XX",
]

# Happy curved victory eye (^)
EYE_HAPPY_5x4 = [
    ".XXX.",
    "XX.XX",
    "X...X",
    ".....",
]
EYE_HAPPY_4x3 = [
    ".XX.",
    "X..X",
    "....",
]

# Dying / drowsy half-closed eye
EYE_DYING_4x3 = [
    "XXXX",
    ".XX.",
    "....",
]
EYE_DYING_3x3 = [
    "XXX",
    ".X.",
    "...",
]

# Front 3/4 eye looking directly at camera (centered bright highlight)
EYE_CAM_DARK_4x7 = [
    ".XX.",
    "XHHX",
    "XXXX",
    "XXXX",
    "XXXX",
    "XXXX",
    ".XX.",
]
EYE_CAM_LUM_5x8 = [
    ".RRR.",
    "RGGGR",
    "RGWGR",
    "RGGGR",
    "RGGGR",
    "RGGGR",
    "RGGGR",
    ".RRR.",
]


def render_body_styled(style, mask, nx_map, ny_map, pal, view="side_right",
                       spec_shift=(0.0, 0.0), flash_white=0.0, desaturate=0.0):
    """Render style 1 or style 2 body with optional hit-flash or low-HP decay tint."""
    base_view = "back" if view in ("up", "back") else ("front" if view in ("down", "front_34") else "side_right")
    if style == 1:
        im = render_body_s1(mask, nx_map, ny_map, pal, view=base_view, spec_shift=spec_shift)
    else:
        im = render_body_s2(mask, nx_map, ny_map, pal, view=base_view, spec_shift=spec_shift)

    if flash_white > 0.0 or desaturate > 0.0:
        arr = np.array(im, dtype=np.float32)
        alpha_mask = arr[:, :, 3] > 0
        if desaturate > 0.0:
            # Subtle pale withered decay shift (cool desaturated slightly dimmer)
            lum = 0.299 * arr[:, :, 0] + 0.587 * arr[:, :, 1] + 0.114 * arr[:, :, 2]
            for c in range(3):
                arr[:, :, c] = np.where(
                    alpha_mask,
                    arr[:, :, c] * (1.0 - desaturate) + lum * desaturate * 0.88,
                    arr[:, :, c],
                )
        if flash_white > 0.0:
            for c in range(3):
                arr[:, :, c] = np.where(
                    alpha_mask,
                    arr[:, :, c] * (1.0 - flash_white) + 255.0 * flash_white,
                    arr[:, :, c],
                )
        im = Image.fromarray(np.clip(arr, 0, 255).astype(np.uint8), "RGBA")
    return im


def render_core_layered(mask, pal, cx_offset=0, cy_offset=0, boost=0.0, dim=0.0):
    """Render translucent inner DNA core with optional skill-cast glow boost or dying dim."""
    img = np.zeros((GRID, GRID, 4), dtype=np.uint8)
    ys, xs = np.where(mask)
    if len(ys) == 0:
        return Image.fromarray(img, "RGBA"), (32, 42)
    cx = int(round(xs.mean())) + int(round(cx_offset))
    cy = int(round(ys.min() + (ys.max() - ys.min()) * 0.63)) + int(round(cy_offset))

    rad = 2 if boost < 0.35 else (3 if boost < 0.75 else 4)
    c_in = list(pal["core_in"])
    c_out = list(pal["core_out"])
    if boost > 0.0:
        c_in[3] = min(245, int(c_in[3] + 135 * boost))
        c_out[3] = min(200, int(c_out[3] + 110 * boost))
        c_in[0] = min(255, int(c_in[0] + 40 * boost))
        c_in[1] = min(255, int(c_in[1] + 20 * boost))
        c_in[2] = 255
    if dim > 0.0:
        c_in[3] = max(25, int(c_in[3] * (1.0 - 0.65 * dim)))
        c_out[3] = max(15, int(c_out[3] * (1.0 - 0.70 * dim)))

    for dy in range(-rad, rad + 1):
        for dx in range(-rad, rad + 1):
            d = abs(dx) + abs(dy)
            y, x = cy + dy, cx + dx
            if 0 <= y < GRID and 0 <= x < GRID and mask[y, x]:
                if d <= max(1, rad - 1):
                    img[y, x] = tuple(c_in)
                elif d <= rad:
                    img[y, x] = tuple(c_out)
    return Image.fromarray(img, "RGBA"), (cx, cy)


def render_eyes_layered(mask, pal, style, view="battle_back_right",
                        expr="normal", shift=(0.0, 0.0), scale_y=1.0):
    """
    Render eyes for any view and expression.
    Views:
      - battle_back_right: Oreshika 2 back-right 3/4 view; single crisp profile eye on far-right cheek facing upper-right enemy
      - side_right / right: two eyes on right side facing right
      - left: two eyes on left side facing left
      - front_34 / down: two symmetrical eyes looking directly at camera
      - up / back: no eyes (pure back view)
    Expressions: normal, attack, cast, hit, dying, happy
    """
    arr = np.zeros((GRID, GRID, 4), dtype=np.uint8)
    ys, xs = np.where(mask)
    if len(ys) == 0 or view in ("up", "back"):
        return Image.fromarray(arr, "RGBA"), (32, 38)

    x_min, x_max = xs.min(), xs.max()
    y_min, y_max = ys.min(), ys.max()
    w = x_max - x_min + 1
    h = y_max - y_min + 1
    squashed = scale_y < 0.85

    is_lum = (style == 2)
    col_dark = pal.get("eye", pal.get("eye_dark"))
    col_hi = pal.get("eye_hi", pal.get("eye_dark_hi"))
    cmap_dark = {"X": col_dark, "H": col_hi}
    cmap_lum = {
        "R": pal.get("eye_ring", col_dark),
        "G": pal.get("eye_glow", (245, 254, 255, 255)),
        "W": (255, 255, 255, 255),
    }

    if view == "battle_back_right":
        # 3/4 rear-right battle view: body turned toward upper-right enemy,
        # showing the right-side cheek eye cleanly inside the silhouette
        ex = x_min + w * 0.81 + shift[0]
        ey = y_min + h * 0.44 + shift[1]
        anchor = (int(round(ex)), int(round(ey)))
        if expr == "hit":
            cmap = {"X": pal["eye_ring"] if is_lum else col_dark}
            stamp_template(arr, EYE_HIT_R, ex - 1, ey, cmap)
        elif expr == "happy":
            cmap = {"X": pal["eye_ring"] if is_lum else col_dark}
            stamp_template(arr, EYE_HAPPY_4x3, ex, ey, cmap)
        elif expr == "dying":
            cmap = {"X": pal["eye_ring"] if is_lum else col_dark}
            stamp_template(arr, EYE_DYING_3x3, ex, ey + 1, cmap)
        else:
            if is_lum:
                tmpl = EYE_LUM_PROFILE_4x5 if squashed else EYE_LUM_PROFILE_4x7
                stamp_template(arr, tmpl, ex, ey, cmap_lum)
            else:
                tmpl = EYE_DARK_PROFILE_3x4 if squashed else EYE_DARK_PROFILE_3x6
                stamp_template(arr, tmpl, ex, ey, cmap_dark)
        return Image.fromarray(arr, "RGBA"), anchor

    if view in ("side_right", "right"):
        e1x = x_min + w * 0.56 + shift[0]
        e2x = x_min + w * 0.81 + shift[0]
        ey = y_min + h * 0.52 + shift[1]
    elif view == "left":
        e1x = x_min + w * 0.19 + shift[0]
        e2x = x_min + w * 0.44 + shift[0]
        ey = y_min + h * 0.52 + shift[1]
    elif view == "front_34":
        # 3/4 front looking straight at camera
        e1x = x_min + w * 0.37 + shift[0]
        e2x = x_min + w * 0.67 + shift[0]
        ey = y_min + h * 0.53 + shift[1]
    else:  # down / front
        e1x = x_min + w * 0.34 + shift[0]
        e2x = x_min + w * 0.66 + shift[0]
        ey = y_min + h * 0.53 + shift[1]

    anchor = (int(round((e1x + e2x) * 0.5)), int(round(ey)))

    if expr == "hit":
        cmap = {"X": pal["eye_ring"] if is_lum else col_dark}
        stamp_template(arr, EYE_HIT_R, e1x, ey, cmap)
        stamp_template(arr, EYE_HIT_L, e2x, ey, cmap)
    elif expr == "happy":
        cmap = {"X": pal["eye_ring"] if is_lum else col_dark}
        stamp_template(arr, EYE_HAPPY_5x4, e1x, ey, cmap)
        stamp_template(arr, EYE_HAPPY_5x4, e2x, ey, cmap)
    elif expr == "dying":
        cmap = {"X": pal["eye_ring"] if is_lum else col_dark}
        stamp_template(arr, EYE_DYING_4x3, e1x, ey + 1, cmap)
        stamp_template(arr, EYE_DYING_4x3, e2x, ey + 1, cmap)
    else:
        if is_lum:
            if view == "front_34":
                t1 = EYE_LUM_5x6 if squashed else EYE_CAM_LUM_5x8
                t2 = EYE_LUM_5x6 if squashed else EYE_CAM_LUM_5x8
            elif view in ("side_right", "right"):
                t1 = EYE_LUM_5x6 if squashed else EYE_LUM_5x8
                t2 = EYE_LUM_4x6 if squashed else EYE_LUM_4x8
            elif view == "left":
                t1 = EYE_LUM_4x6 if squashed else EYE_LUM_4x8
                t2 = EYE_LUM_5x6 if squashed else EYE_LUM_5x8
            else:
                t1 = EYE_LUM_5x6 if squashed else EYE_LUM_5x8
                t2 = t1
            stamp_template(arr, t1, e1x, ey, cmap_lum)
            stamp_template(arr, t2, e2x, ey, cmap_lum)
        else:
            if view == "front_34":
                t1 = EYE_DARK_4x5 if squashed else EYE_CAM_DARK_4x7
                t2 = EYE_DARK_4x5 if squashed else EYE_CAM_DARK_4x7
            elif view in ("side_right", "right"):
                t1 = EYE_DARK_4x5 if squashed else EYE_DARK_4x7
                t2 = EYE_DARK_3x5 if squashed else EYE_DARK_3x7
            elif view == "left":
                t1 = EYE_DARK_3x5 if squashed else EYE_DARK_3x7
                t2 = EYE_DARK_4x5 if squashed else EYE_DARK_4x7
            else:
                t1 = EYE_DARK_4x5 if squashed else EYE_DARK_4x7
                t2 = t1
            stamp_template(arr, t1, e1x, ey, cmap_dark)
            stamp_template(arr, t2, e2x, ey, cmap_dark)

    return Image.fromarray(arr, "RGBA"), anchor


def render_mouth_layered(mask, pal, style, view="front_34", expr="normal", shift=(0.0, 0.0)):
    """Optional DNA-inheritable mouth layer (subtle 1px ditto/smile mouth)."""
    arr = np.zeros((GRID, GRID, 4), dtype=np.uint8)
    ys, xs = np.where(mask)
    if len(ys) == 0 or view in ("up", "back", "battle_back_right"):
        # battle_back_right is a rear-3/4 view so mouth is tucked away on the far front
        mx = int(round(xs.max() - 3)) if len(xs) else 42
        my = int(round(ys.min() + (ys.max() - ys.min()) * 0.68)) if len(ys) else 44
        return Image.fromarray(arr, "RGBA"), (mx, my)

    x_min, x_max = xs.min(), xs.max()
    y_min, y_max = ys.min(), ys.max()
    w = x_max - x_min + 1
    h = y_max - y_min + 1
    if view in ("side_right", "right"):
        mx_c = int(round(x_min + w * 0.69 + shift[0]))
        half_len = 2
    elif view == "left":
        mx_c = int(round(x_min + w * 0.31 + shift[0]))
        half_len = 2
    elif view == "front_34":
        mx_c = int(round(x_min + w * 0.52 + shift[0]))
        half_len = 3
    else:
        mx_c = int(round(x_min + w * 0.50 + shift[0]))
        half_len = 3
    my = int(round(y_min + h * 0.71 + shift[1]))
    col = pal.get("mouth", pal.get("eye_ring", pal.get("eye_dark")))
    for x in range(mx_c - half_len, mx_c + half_len + 1):
        if 0 <= my < GRID and 0 <= x < GRID:
            arr[my, x] = col
    return Image.fromarray(arr, "RGBA"), (mx_c, my)


def render_aura_fx(fx_type, phase, mask, style):
    """
    Render crisp pixel-art FX layer (aura_layer):
      - slash_1 / slash_2: Japanese ink-water crescent slash in upper-right for attack_lunge
      - cast_1 / cast_2 / cast_3: expanding elemental ring & spirit motes for skill_cast
      - dying_motes: faint drifting cherry-blossom / ash petals for low_hp_dying
      - victory_1 / victory_2: joyful golden-cyan star sparkles for victory_hop
    """
    arr = np.zeros((GRID, GRID, 4), dtype=np.uint8)
    ys, xs = np.where(mask)
    cx = float(xs.mean()) if len(xs) else 32.0
    cy = float(ys.mean()) if len(ys) else 40.0

    def put(x, y, col):
        xi, yi = int(round(x)), int(round(y))
        if 0 <= xi < GRID and 0 <= yi < GRID:
            arr[yi, xi] = col

    def star(x, y, r, c_core, c_arm):
        put(x, y, c_core)
        for d in range(1, r + 1):
            put(x + d, y, c_arm)
            put(x - d, y, c_arm)
            put(x, y + d, c_arm)
            put(x, y - d, c_arm)

    if fx_type == "slash":
        # Bold tapering Japanese water-ink crescent strike sweeping upper-right
        c_hi = (248, 254, 255, 255)
        c_mid = (98, 220, 255, 245) if style == 1 else (142, 242, 255, 245)
        c_ink = (18, 66, 156, 235) if style == 1 else (40, 168, 210, 230)
        # Offset inner/outer circles to form a sharp crescent blade
        o_cx, o_cy = (40.0, 28.0) if phase == 0 else (42.0, 26.0)
        i_cx, i_cy = (36.5, 31.5) if phase == 0 else (38.0, 30.0)
        r_out = 18.5 if phase == 0 else 20.5
        r_in = 14.5 if phase == 0 else 16.0
        a0, a1 = -1.65, 0.35
        for y in range(GRID):
            for x in range(GRID):
                dx_o, dy_o = x - o_cx, y - o_cy
                ang = math.atan2(dy_o, dx_o)
                d_out = math.hypot(dx_o, dy_o)
                d_in = math.hypot(x - i_cx, y - i_cy)
                if a0 <= ang <= a1 and d_out <= r_out and d_in >= r_in:
                    if d_out >= r_out - 1.8:
                        arr[y, x] = c_hi
                    elif d_in <= r_in + 1.6:
                        arr[y, x] = c_ink
                    else:
                        arr[y, x] = c_mid
        # Crisp splash droplets & impact star at blade tip
        drops = [(57, 13), (60, 19), (51, 9)] if phase == 0 else [(59, 10), (61, 17), (57, 25), (48, 7)]
        for dx, dy in drops:
            put(dx, dy, c_hi)
            put(dx - 1, dy + 1, c_mid)
        if phase == 1:
            star(55, 14, 2, c_hi, c_mid)

    elif fx_type == "cast":
        # Expanding elemental ring & rising spirit motes
        c_hi = (245, 254, 255, 250)
        c_ring = (110, 235, 255, 220)
        c_deep = (41, 182, 255, 180)
        rx = 18.0 + phase * 4.5
        ry = 6.0 + phase * 1.6
        ring_y = 51.0 - phase * 1.5
        for deg in range(0, 360, 4):
            rad = math.radians(deg)
            x = cx + math.cos(rad) * rx
            y = ring_y + math.sin(rad) * ry
            put(x, y, c_hi if deg % 24 == 0 else c_ring)
            if phase >= 1:
                put(x, y + 1, c_deep)
        # Rising elemental stars
        motes = [
            (cx - 16, cy - 10 - phase * 4),
            (cx + 15, cy - 12 - phase * 5),
            (cx - 4, cy - 20 - phase * 4),
            (cx + 8, cy - 18 - phase * 3),
        ]
        for idx, (mx, my) in enumerate(motes):
            star(mx, my, 2 if (idx + phase) % 2 == 0 else 1, c_hi, c_ring)

    elif fx_type == "dying":
        # Delicate falling pale sakura / ash petals evoking short-lived decay
        c_petal = (255, 212, 224, 200)
        c_fade = (210, 185, 205, 140)
        petals = [
            (cx - 12 + phase * 1.5, 20 + phase * 4),
            (cx + 13 - phase * 1.0, 26 + phase * 3),
        ]
        for px, py in petals:
            put(px, py, c_petal)
            put(px + 1, py, c_fade)

    elif fx_type == "victory":
        # Joyful golden & cyan celebration sparkles
        c_gold = (255, 236, 130, 255)
        c_white = (255, 255, 245, 255)
        c_cyan = (140, 242, 255, 240)
        pts = [
            (cx - 16, 14 + (phase % 2) * 3, c_gold),
            (cx + 16, 12 + ((phase + 1) % 2) * 3, c_cyan),
            (cx, 7 + (phase % 2) * 2, c_gold),
            (cx - 10, 22 - (phase % 2) * 2, c_cyan),
            (cx + 11, 20 - ((phase + 1) % 2) * 2, c_gold),
        ]
        for idx, (px, py, col) in enumerate(pts):
            star(px, py, 2 if (idx + phase) % 2 == 0 else 1, c_white, col)

    return Image.fromarray(arr, "RGBA")


def compute_anchors(mask, core_xy, eye_xy, mouth_xy):
    """Compute exact DNA paper-doll anchors for this frame so accessories breathe with the body."""
    ys, xs = np.where(mask)
    if len(ys) == 0:
        return {
            "body_center": [32, 40],
            "inner_core": [32, 42],
            "eyes": [32, 38],
            "mouth": [32, 45],
            "accessory_head_anchor": [32, 26],
            "accessory_back_anchor": [16, 38],
            "aura_layer": [32, 40],
        }
    y_min, y_max = int(ys.min()), int(ys.max())
    x_min, x_max = int(xs.min()), int(xs.max())
    # Top apex X = mean X of top 2 rows of mask
    top_xs = xs[ys <= y_min + 1]
    apex_x = int(round(float(top_xs.mean()))) if len(top_xs) else int(round(float(xs.mean())))
    apex_y = y_min
    # Back anchor (left-rear upper mid contour for wings/tail/mantle)
    mid_y = int(round(y_min + (y_max - y_min) * 0.48))
    mid_xs = xs[ys == mid_y]
    back_x = int(mid_xs.min()) if len(mid_xs) else x_min
    return {
        "body_center": [int(round(float(xs.mean()))), int(round(float(ys.mean())))],
        "inner_core": [int(core_xy[0]), int(core_xy[1])],
        "eyes": [int(eye_xy[0]), int(eye_xy[1])],
        "mouth": [int(mouth_xy[0]), int(mouth_xy[1])],
        "accessory_head_anchor": [apex_x, apex_y],
        "accessory_back_anchor": [back_x, mid_y],
        "aura_layer": [int(round(float(xs.mean()))), int(round(float(ys.mean())))],
    }


def render_frame(style, view, pose, element="water", include_mouth=False):
    """Render all separated DNA layers + composed 64x64 frame + anchor metadata."""
    pal = PALETTES_S1[element] if style == 1 else PALETTES_S2[element]
    s_rx = 1.0 if style == 1 else 1.07
    s_ry = 1.0 if style == 1 else 1.06

    cx = pose.get("cx", 31.5)
    y_bot = pose.get("y_bot", 52.5 if style == 1 else 53.0)
    rx = pose.get("rx", 19.2) * s_rx
    ry = pose.get("ry", 25.5) * s_ry
    bottom_arc = pose.get("bottom_arc", 2.0)
    lean = pose.get("lean", 1.6 if view in ("battle_back_right", "side_right", "right") else (-1.6 if view == "left" else 0.0))
    tail_stretch = pose.get("tail_stretch", 0.0)
    round_bottom = pose.get("round_bottom", 0.0)
    spec_shift = pose.get("spec_shift", (0.0, 0.0))
    flash_white = pose.get("flash_white", 0.0)
    desaturate = pose.get("desaturate", 0.0)

    mask, nx_map, ny_map = build_body_mask(
        cx=cx, y_bot=y_bot, rx=rx, ry=ry,
        bottom_arc=bottom_arc, lean=lean,
        tail_stretch=tail_stretch, round_bottom=round_bottom,
    )

    body_im = render_body_styled(
        style, mask, nx_map, ny_map, pal, view=view,
        spec_shift=spec_shift, flash_white=flash_white, desaturate=desaturate,
    )

    # Core offset depends on view
    if view == "battle_back_right":
        c_off = (-3, 1)
    elif view in ("side_right", "right"):
        c_off = (-5, 2)
    elif view == "left":
        c_off = (5, 2)
    else:
        c_off = (0, 2)

    core_im, core_xy = render_core_layered(
        mask, pal,
        cx_offset=c_off[0] + pose.get("core_dx", 0),
        cy_offset=c_off[1] + pose.get("core_dy", 0),
        boost=pose.get("core_boost", 0.0),
        dim=pose.get("core_dim", 0.0),
    )

    eye_im, eye_xy = render_eyes_layered(
        mask, pal, style, view=view,
        expr=pose.get("expr", "normal"),
        shift=pose.get("eye_shift", (0.0, 0.0)),
        scale_y=pose.get("eye_sy", 1.0),
    )

    mouth_im, mouth_xy = render_mouth_layered(
        mask, pal, style, view=view,
        expr=pose.get("expr", "normal"),
        shift=pose.get("eye_shift", (0.0, 0.0)),
    )

    fx_type = pose.get("fx_type", None)
    fx_phase = pose.get("fx_phase", 0)
    aura_im = render_aura_fx(fx_type, fx_phase, mask, style) if fx_type else Image.new("RGBA", (GRID, GRID), (0, 0, 0, 0))

    layers_for_comp = [body_im, core_im, eye_im]
    if include_mouth:
        layers_for_comp.append(mouth_im)
    layers_for_comp.append(aura_im)
    composed = compose(*layers_for_comp)

    anchors = compute_anchors(mask, core_xy, eye_xy, mouth_xy)
    return {
        "composed": composed,
        "layers": {
            "body_jelly": body_im,
            "inner_core": core_im,
            "eyes": eye_im,
            "mouth": mouth_im,
            "aura_layer": aura_im,
        },
        "anchors": anchors,
    }


# =====================================================================
# ACTION DEFINITIONS (Battle Back-Right primary + Dungeon 4-dir)
# =====================================================================

BATTLE_ACTIONS = {
    "idle_breathe": {
        "label_zh": "待機呼吸",
        "fps": 8,
        "frames": [
            {"cx": 31.0, "y_bot": 52.5, "rx": 19.2, "ry": 25.5, "lean": 1.8, "eye_shift": (0.0, 0.0), "eye_sy": 1.00},
            {"cx": 31.0, "y_bot": 52.5, "rx": 18.6, "ry": 26.7, "lean": 2.0, "eye_shift": (0.2, -0.6), "eye_sy": 1.02, "core_boost": 0.12},
            {"cx": 31.0, "y_bot": 52.5, "rx": 18.1, "ry": 27.6, "lean": 2.1, "eye_shift": (0.3, -1.0), "eye_sy": 1.04, "core_boost": 0.22},
            {"cx": 31.0, "y_bot": 52.5, "rx": 18.8, "ry": 26.3, "lean": 1.9, "eye_shift": (0.1, -0.4), "eye_sy": 1.00, "core_boost": 0.10},
            {"cx": 31.0, "y_bot": 52.7, "rx": 20.1, "ry": 24.0, "lean": 1.6, "eye_shift": (-0.2, 0.6), "eye_sy": 0.92},
            {"cx": 31.0, "y_bot": 52.8, "rx": 20.5, "ry": 23.4, "lean": 1.5, "eye_shift": (-0.3, 0.9), "eye_sy": 0.88},
        ],
    },
    "walk_bounce": {
        "label_zh": "移動跳躍",
        "fps": 10,
        "frames": [
            {"cx": 31.0, "y_bot": 52.5, "rx": 19.2, "ry": 25.5, "lean": 1.8, "eye_shift": (0.0, 0.0), "eye_sy": 1.00},
            {"cx": 30.5, "y_bot": 53.3, "rx": 22.0, "ry": 20.8, "lean": 2.4, "tail_stretch": 2.5, "eye_shift": (0.5, 1.4), "eye_sy": 0.80},
            {"cx": 32.0, "y_bot": 45.0, "rx": 15.8, "ry": 29.5, "lean": 2.8, "round_bottom": 0.55, "eye_shift": (0.8, -1.5), "eye_sy": 1.08},
            {"cx": 33.0, "y_bot": 38.5, "rx": 16.0, "ry": 30.0, "lean": 2.0, "round_bottom": 1.00, "eye_shift": (0.6, -1.8), "eye_sy": 1.05},
            {"cx": 32.0, "y_bot": 46.5, "rx": 16.4, "ry": 28.5, "lean": 1.4, "round_bottom": 0.45, "eye_shift": (0.3, -0.8), "eye_sy": 1.00},
            {"cx": 31.0, "y_bot": 53.6, "rx": 23.0, "ry": 19.4, "lean": 1.0, "eye_shift": (0.0, 1.8), "eye_sy": 0.78},
        ],
    },
    "attack_lunge": {
        "label_zh": "衝刺攻擊",
        "fps": 11,
        "frames": [
            {"cx": 31.0, "y_bot": 52.5, "rx": 19.2, "ry": 25.5, "lean": 1.8, "eye_shift": (0.0, 0.0), "eye_sy": 1.00},
            {"cx": 27.5, "y_bot": 53.6, "rx": 22.8, "ry": 19.5, "lean": -0.8, "tail_stretch": 3.0, "eye_shift": (-0.6, 1.4), "eye_sy": 0.80, "core_boost": 0.30},
            {"cx": 36.5, "y_bot": 47.0, "rx": 18.2, "ry": 27.2, "lean": 4.2, "tail_stretch": 4.5, "round_bottom": 0.45, "eye_shift": (1.2, -1.0), "eye_sy": 1.04, "core_boost": 0.55, "fx_type": "slash", "fx_phase": 0},
            {"cx": 38.0, "y_bot": 45.5, "rx": 17.5, "ry": 27.8, "lean": 4.6, "tail_stretch": 3.5, "round_bottom": 0.60, "eye_shift": (1.4, -1.2), "eye_sy": 1.05, "core_boost": 0.65, "fx_type": "slash", "fx_phase": 1},
            {"cx": 33.0, "y_bot": 53.2, "rx": 21.8, "ry": 21.4, "lean": 2.2, "eye_shift": (0.5, 1.0), "eye_sy": 0.84},
            {"cx": 31.0, "y_bot": 52.5, "rx": 19.4, "ry": 25.2, "lean": 1.8, "eye_shift": (0.0, 0.0), "eye_sy": 1.00},
        ],
    },
    "skill_cast": {
        "label_zh": "元素詠唱",
        "fps": 9,
        "frames": [
            {"cx": 31.0, "y_bot": 52.5, "rx": 19.2, "ry": 25.5, "lean": 1.8, "core_boost": 0.15},
            {"cx": 31.0, "y_bot": 53.3, "rx": 21.4, "ry": 22.0, "lean": 1.6, "eye_shift": (0.0, 0.9), "eye_sy": 0.84, "core_boost": 0.55},
            {"cx": 31.0, "y_bot": 50.5, "rx": 20.6, "ry": 28.2, "lean": 1.8, "eye_shift": (0.2, -1.0), "eye_sy": 1.05, "core_boost": 0.90, "fx_type": "cast", "fx_phase": 0},
            {"cx": 31.0, "y_bot": 49.0, "rx": 21.4, "ry": 29.0, "lean": 2.0, "eye_shift": (0.3, -1.4), "eye_sy": 1.08, "core_boost": 1.00, "fx_type": "cast", "fx_phase": 1},
            {"cx": 31.0, "y_bot": 51.2, "rx": 20.0, "ry": 26.8, "lean": 1.8, "eye_shift": (0.1, -0.5), "eye_sy": 1.00, "core_boost": 0.65, "fx_type": "cast", "fx_phase": 2},
            {"cx": 31.0, "y_bot": 52.6, "rx": 19.5, "ry": 25.0, "lean": 1.8, "core_boost": 0.25},
        ],
    },
    "hit_recoil": {
        "label_zh": "受擊後仰",
        "fps": 10,
        "frames": [
            {"cx": 26.5, "y_bot": 53.8, "rx": 23.2, "ry": 18.6, "lean": -2.8, "expr": "hit", "eye_shift": (-1.2, 1.4), "eye_sy": 0.78, "flash_white": 0.72},
            {"cx": 27.5, "y_bot": 53.0, "rx": 21.6, "ry": 21.0, "lean": -2.2, "expr": "hit", "eye_shift": (-0.9, 0.8), "eye_sy": 0.84, "flash_white": 0.35},
            {"cx": 29.5, "y_bot": 52.2, "rx": 18.2, "ry": 26.8, "lean": 0.4, "expr": "normal", "eye_shift": (-0.3, -0.4), "eye_sy": 0.98},
            {"cx": 31.0, "y_bot": 52.5, "rx": 19.4, "ry": 25.2, "lean": 1.8, "expr": "normal", "eye_shift": (0.0, 0.0), "eye_sy": 1.00},
        ],
    },
    "low_hp_dying": {
        "label_zh": "瀕死凋零",
        "fps": 6,
        "frames": [
            {"cx": 30.2, "y_bot": 53.8, "rx": 17.6, "ry": 19.6, "lean": 0.6, "expr": "dying", "eye_shift": (-0.3, 1.2), "eye_sy": 0.75, "desaturate": 0.45, "core_dim": 0.75, "fx_type": "dying", "fx_phase": 0},
            {"cx": 31.6, "y_bot": 54.0, "rx": 18.0, "ry": 18.8, "lean": 0.4, "expr": "dying", "eye_shift": (0.3, 1.5), "eye_sy": 0.72, "desaturate": 0.50, "core_dim": 0.82, "fx_type": "dying", "fx_phase": 1},
            {"cx": 30.4, "y_bot": 53.9, "rx": 17.4, "ry": 19.3, "lean": 0.5, "expr": "dying", "eye_shift": (-0.2, 1.3), "eye_sy": 0.74, "desaturate": 0.48, "core_dim": 0.80, "fx_type": "dying", "fx_phase": 2},
            {"cx": 31.4, "y_bot": 54.1, "rx": 18.2, "ry": 18.5, "lean": 0.3, "expr": "dying", "eye_shift": (0.2, 1.6), "eye_sy": 0.70, "desaturate": 0.52, "core_dim": 0.85, "fx_type": "dying", "fx_phase": 3},
        ],
    },
    "victory_hop": {
        "label_zh": "勝利連跳",
        "fps": 10,
        "frames": [
            {"cx": 31.0, "y_bot": 53.5, "rx": 21.8, "ry": 20.6, "lean": 1.6, "expr": "happy", "eye_shift": (0.0, 1.2), "eye_sy": 0.82, "fx_type": "victory", "fx_phase": 0},
            {"cx": 31.5, "y_bot": 41.0, "rx": 16.2, "ry": 29.8, "lean": 1.8, "round_bottom": 0.90, "expr": "happy", "eye_shift": (0.2, -1.6), "eye_sy": 1.06, "core_boost": 0.40, "fx_type": "victory", "fx_phase": 1},
            {"cx": 31.0, "y_bot": 53.6, "rx": 22.6, "ry": 19.8, "lean": 1.5, "expr": "happy", "eye_shift": (0.0, 1.4), "eye_sy": 0.80, "fx_type": "victory", "fx_phase": 0},
            {"cx": 31.5, "y_bot": 38.5, "rx": 15.8, "ry": 30.2, "lean": 2.0, "round_bottom": 1.00, "expr": "happy", "eye_shift": (0.3, -1.8), "eye_sy": 1.08, "core_boost": 0.55, "fx_type": "victory", "fx_phase": 1},
            {"cx": 31.0, "y_bot": 53.2, "rx": 21.2, "ry": 21.6, "lean": 1.6, "expr": "happy", "eye_shift": (0.0, 1.0), "eye_sy": 0.85, "fx_type": "victory", "fx_phase": 0},
            {"cx": 31.0, "y_bot": 52.5, "rx": 19.2, "ry": 25.5, "lean": 1.8, "expr": "happy", "eye_shift": (0.0, 0.0), "eye_sy": 1.00, "fx_type": "victory", "fx_phase": 1},
        ],
    },
}

DUNGEON_4DIR_FRAMES = [
    {"cx": 32.0, "y_bot": 52.5, "rx": 19.2, "ry": 25.5, "eye_sy": 1.00},
    {"cx": 32.0, "y_bot": 53.4, "rx": 22.2, "ry": 20.6, "eye_shift": (0.0, 1.3), "eye_sy": 0.80},
    {"cx": 32.0, "y_bot": 43.0, "rx": 16.0, "ry": 29.2, "round_bottom": 0.85, "eye_shift": (0.0, -1.4), "eye_sy": 1.06},
    {"cx": 32.0, "y_bot": 53.6, "rx": 22.6, "ry": 19.8, "eye_shift": (0.0, 1.5), "eye_sy": 0.78},
]

CORE_VIEWS = [
    ("battle_back_right", "戰鬥斜背右上", {"cx": 31.0, "y_bot": 52.5, "rx": 19.2, "ry": 25.5, "lean": 1.8}),
    ("side_right", "純側右視角", {"cx": 31.0, "y_bot": 52.5, "rx": 19.2, "ry": 25.5, "lean": 1.6}),
    ("front_34", "3/4 正面看鏡頭", {"cx": 32.0, "y_bot": 52.5, "rx": 19.2, "ry": 25.5, "lean": 0.4}),
]


def save_strip(frames, path):
    strip = Image.new("RGBA", (GRID * len(frames), GRID), (0, 0, 0, 0))
    for i, im in enumerate(frames):
        strip.alpha_composite(im, (i * GRID, 0))
    strip.save(path)


def save_preview_gif(frames, path, fps=9, scale=4, bg_rgba=(242, 236, 224, 255)):
    gif_frames = []
    sz = GRID * scale
    for im in frames:
        bg = Image.new("RGBA", (GRID, GRID), bg_rgba)
        comp = Image.alpha_composite(bg, im)
        up = comp.resize((sz, sz), Image.Resampling.NEAREST).convert("P", palette=Image.Palette.ADAPTIVE, colors=96)
        gif_frames.append(up)
    dur_ms = int(round(1000 / fps))
    gif_frames[0].save(
        path, save_all=True, append_images=gif_frames[1:],
        duration=dur_ms, loop=0, optimize=False,
    )


def build_all_assets():
    os.makedirs(OUT_ROOT, exist_ok=True)
    rig_data = {
        "schema_version": "1.0",
        "game": "帶著我的DNA前進吧",
        "character": "初代純淨史萊姆 v8",
        "grid_size": [GRID, GRID],
        "recommended_scale": "4x Nearest-Neighbor (256x256)",
        "layer_order": [
            "accessory_back_anchor",
            "body_jelly",
            "inner_core",
            "eyes",
            "mouth",
            "accessory_head_anchor",
            "aura_layer",
        ],
        "accessory_sync_rule": "所有遺傳配件（神獸角、耳、翼、尾、紋章）在每一動作幀必須套用對應錨點的 (x, y) 與 (dx, dy) 動態偏移，確保配件與史萊姆本體同步呼吸與彈跳。",
        "styles": {},
    }

    cache = {1: {"views": {}, "dungeon": {}, "actions": {}}, 2: {"views": {}, "dungeon": {}, "actions": {}}}

    for style in (1, 2):
        s_key = f"style{style}"
        s_dir = os.path.join(OUT_ROOT, s_key)
        bg_rgba = (242, 236, 224, 255) if style == 1 else (24, 30, 52, 255)

        rig_data["styles"][s_key] = {
            "name_zh": "風格1：深色多色階粗輪廓" if style == 1 else "風格2：無邊線高質感透亮色塊",
            "views": {},
            "dungeon_4dir": {},
            "battle_actions": {},
        }

        # 1. Core Views + Separated DNA Layers
        for v_key, v_label, v_pose in CORE_VIEWS:
            v_dir = os.path.join(s_dir, "views", v_key)
            os.makedirs(v_dir, exist_ok=True)
            res = render_frame(style, v_key, v_pose, include_mouth=False)
            res["composed"].save(os.path.join(v_dir, "composed_64.png"))
            res["composed"].resize((256, 256), Image.Resampling.NEAREST).save(os.path.join(v_dir, "composed_256.png"))
            for l_name, l_im in res["layers"].items():
                l_im.save(os.path.join(v_dir, f"layer_{l_name}.png"))
            cache[style]["views"][v_key] = res
            rig_data["styles"][s_key]["views"][v_key] = {
                "label_zh": v_label,
                "composed": f"{s_key}/views/{v_key}/composed_64.png",
                "layers": {k: f"{s_key}/views/{v_key}/layer_{k}.png" for k in res["layers"]},
                "anchors": res["anchors"],
            }

        # 2. Dungeon 4-dir (down, up, left, right, 4 frames each)
        d_dir = os.path.join(s_dir, "dungeon_4dir")
        os.makedirs(d_dir, exist_ok=True)
        grid_4x4 = Image.new("RGBA", (GRID * 4, GRID * 4), (0, 0, 0, 0))
        dirs = [("down", "朝下"), ("up", "朝上"), ("left", "朝左"), ("right", "朝右")]
        for r_idx, (d_key, d_label) in enumerate(dirs):
            d_frames = []
            d_meta = []
            base_anchor = None
            for f_idx, f_pose in enumerate(DUNGEON_4DIR_FRAMES):
                pose_copy = dict(f_pose)
                if d_key == "right":
                    pose_copy["lean"] = 1.6
                    pose_copy["cx"] = 31.0
                elif d_key == "left":
                    pose_copy["lean"] = -1.6
                    pose_copy["cx"] = 33.0
                else:
                    pose_copy["lean"] = 0.0
                res = render_frame(style, d_key, pose_copy)
                d_frames.append(res["composed"])
                grid_4x4.alpha_composite(res["composed"], (f_idx * GRID, r_idx * GRID))
                if base_anchor is None:
                    base_anchor = res["anchors"]
                deltas = {
                    k: [res["anchors"][k][0] - base_anchor[k][0], res["anchors"][k][1] - base_anchor[k][1]]
                    for k in res["anchors"]
                }
                d_meta.append({"frame": f_idx, "anchors": res["anchors"], "deltas_from_f0": deltas})
            strip_path = os.path.join(d_dir, f"walk_{d_key}_sheet_64.png")
            gif_path = os.path.join(d_dir, f"walk_{d_key}_4x.gif")
            save_strip(d_frames, strip_path)
            save_preview_gif(d_frames, gif_path, fps=8, scale=4, bg_rgba=bg_rgba)
            cache[style]["dungeon"][d_key] = d_frames
            rig_data["styles"][s_key]["dungeon_4dir"][d_key] = {
                "label_zh": d_label,
                "frame_count": 4,
                "sheet": f"{s_key}/dungeon_4dir/walk_{d_key}_sheet_64.png",
                "preview_gif": f"{s_key}/dungeon_4dir/walk_{d_key}_4x.gif",
                "frames": d_meta,
            }
        grid_4x4.save(os.path.join(d_dir, "dungeon_4dir_sheet_64.png"))

        # 3. Complete 7 Battle Actions (battle_back_right)
        a_dir = os.path.join(s_dir, "actions")
        os.makedirs(a_dir, exist_ok=True)
        for act_key, act_cfg in BATTLE_ACTIONS.items():
            act_sub = os.path.join(a_dir, act_key)
            layers_sub = os.path.join(act_sub, "layers")
            os.makedirs(layers_sub, exist_ok=True)
            comp_frames = []
            layer_strips = {k: [] for k in ["body_jelly", "inner_core", "eyes", "mouth", "aura_layer"]}
            frames_meta = []
            base_anchor = None

            for f_idx, f_pose in enumerate(act_cfg["frames"]):
                res = render_frame(style, "battle_back_right", f_pose)
                comp_frames.append(res["composed"])
                for l_name, l_im in res["layers"].items():
                    layer_strips[l_name].append(l_im)
                if base_anchor is None:
                    base_anchor = res["anchors"]
                deltas = {
                    k: [res["anchors"][k][0] - base_anchor[k][0], res["anchors"][k][1] - base_anchor[k][1]]
                    for k in res["anchors"]
                }
                frames_meta.append({
                    "frame": f_idx,
                    "anchors": res["anchors"],
                    "deltas_from_f0": deltas,
                })

            sheet_path = os.path.join(act_sub, f"{act_key}_sheet_64.png")
            gif_path = os.path.join(act_sub, f"{act_key}_4x.gif")
            save_strip(comp_frames, sheet_path)
            save_preview_gif(comp_frames, gif_path, fps=act_cfg["fps"], scale=4, bg_rgba=bg_rgba)
            layer_paths = {}
            for l_name, l_frames in layer_strips.items():
                lp = os.path.join(layers_sub, f"{act_key}_{l_name}_sheet_64.png")
                save_strip(l_frames, lp)
                layer_paths[l_name] = f"{s_key}/actions/{act_key}/layers/{act_key}_{l_name}_sheet_64.png"

            cache[style]["actions"][act_key] = comp_frames
            rig_data["styles"][s_key]["battle_actions"][act_key] = {
                "label_zh": act_cfg["label_zh"],
                "view": "battle_back_right",
                "fps": act_cfg["fps"],
                "frame_count": len(comp_frames),
                "sheet": f"{s_key}/actions/{act_key}/{act_key}_sheet_64.png",
                "preview_gif": f"{s_key}/actions/{act_key}/{act_key}_4x.gif",
                "layer_sheets": layer_paths,
                "frames": frames_meta,
            }

    # Save DNA rig JSON
    json_path = os.path.join(OUT_ROOT, "slime_v8_dna_rig.json")
    with open(json_path, "w", encoding="utf-8") as f:
        json.dump(rig_data, f, ensure_ascii=False, indent=2)
    print(f"Saved {json_path}")

    return cache, rig_data


# =====================================================================
# MASTER SHEET (High-Res 4x Nearest-Neighbor) & LIVE SHOWCASE GIF
# =====================================================================

def draw_card(draw, box, fill, outline, width=2, radius=14):
    draw.rounded_rectangle(box, radius=radius, fill=fill, outline=outline, width=width)


def text_center(draw, cx, y, txt, font, fill):
    bb = draw.textbbox((0, 0), txt, font=font)
    tw = bb[2] - bb[0]
    draw.text((cx - tw // 2, y), txt, font=font, fill=fill)


def paste_nn(canvas, im, cx, cy, scale=4):
    sz = GRID * scale
    up = im.resize((sz, sz), Image.Resampling.NEAREST)
    canvas.alpha_composite(up, (int(cx - sz // 2), int(cy - sz // 2)))


def build_master_sheet(cache, rig_data):
    """
    Create crisp high-res Traditional Chinese master sheet comparing Style 1 & Style 2
    across all core views, dungeon 4-dir, all 7 battle actions (key frames), and DNA anchors.
    """
    W, H = 2240, 2680
    canvas = Image.new("RGBA", (W, H), (245, 240, 230, 255))
    draw = ImageDraw.Draw(canvas)

    # Top Header Banner (Oreshika 2 warm washi + deep ink gold)
    draw.rectangle([0, 0, W, 128], fill=(28, 32, 48, 255))
    draw.rectangle([0, 124, W, 128], fill=(214, 174, 96, 255))
    text_center(draw, W // 2, 22, "《帶著我的DNA前進吧》初代史萊姆 v8 全角度＋全戰鬥動作總表", f_bold(42), (248, 242, 226, 255))
    text_center(draw, W // 2, 82, "64×64 原生像素網格 × 4x Nearest-Neighbor 放大 ｜ 風格1（深色粗輪廓）× 風格2（無邊線透亮色塊）＋ DNA 紙娃娃分層錨點", f_reg(22), (214, 198, 165, 255))

    # --- SECTION 1: CORE VIEWS + DUNGEON 4-DIR (y: 155..735) ---
    draw_card(draw, [36, 150, 1480, 745], (252, 249, 242, 255), (195, 182, 156, 255), width=2)
    draw.rounded_rectangle([54, 166, 610, 206], radius=8, fill=(28, 59, 111, 255))
    draw.text((70, 172), "一、核心視角 × 迷宮四向探索（風格 1 vs 風格 2）", font=f_bold(22), fill=(255, 252, 245, 255))

    col_items = [
        ("battle_back_right", "戰鬥斜背右上", "view"),
        ("side_right", "純側右視角", "view"),
        ("front_34", "3/4正面看鏡頭", "view"),
        ("down", "迷宮・朝下", "dung"),
        ("up", "迷宮・朝上", "dung"),
        ("left", "迷宮・朝左", "dung"),
        ("right", "迷宮・朝右", "dung"),
    ]
    col_x0 = 152
    col_step = 188
    for i, (k, lbl, kind) in enumerate(col_items):
        cx = col_x0 + i * col_step
        # Style 1 box (warm washi)
        draw_card(draw, [cx - 84, 226, cx + 84, 444], (242, 236, 224, 255), (206, 196, 176, 255), width=1, radius=10)
        im1 = cache[1]["views"][k]["composed"] if kind == "view" else cache[1]["dungeon"][k][2 if i % 2 == 1 else 0]
        paste_nn(canvas, im1, cx, 326, scale=3)
        text_center(draw, cx, 412, lbl, f_bold(17), (40, 44, 58, 255))

        # Style 2 box (deep indigo night so luminous glow shines)
        draw_card(draw, [cx - 84, 464, cx + 84, 682], (24, 30, 52, 255), (72, 92, 138, 255), width=1, radius=10)
        im2 = cache[2]["views"][k]["composed"] if kind == "view" else cache[2]["dungeon"][k][2 if i % 2 == 1 else 0]
        paste_nn(canvas, im2, cx, 564, scale=3)
        text_center(draw, cx, 650, lbl, f_bold(17), (222, 240, 255, 255))

    draw.text((62, 698), "上排：風格 1（深色多色階 2px 粗輪廓） ｜ 下排：風格 2（零黑線透亮果凍色塊） ｜ 迷宮四向皆具 4 幀 Q 彈跳躍步行序列", font=f_reg(18), fill=(86, 78, 64, 255))

    # --- SECTION 1B: DNA PAPER-DOLL ANCHOR DIAGRAM (x: 1506..2204, y: 150..745) ---
    draw_card(draw, [1506, 150, 2204, 745], (252, 249, 242, 255), (195, 182, 156, 255), width=2)
    draw.rounded_rectangle([1524, 166, 2060, 206], radius=8, fill=(138, 48, 62, 255))
    draw.text((1540, 172), "二、DNA 紙娃娃分層與動態同步錨點", font=f_bold(22), fill=(255, 252, 245, 255))

    # Big 5x annotated battle_back_right diagram
    diag_cx, diag_cy = 1725, 420
    draw_card(draw, [1535, 226, 1915, 606], (242, 236, 224, 255), (206, 196, 176, 255), width=1, radius=10)
    bbr_res = cache[1]["views"]["battle_back_right"]
    paste_nn(canvas, bbr_res["composed"], diag_cx, diag_cy, scale=5)

    # Plot anchor crosshairs on the 5x diagram
    anc = bbr_res["anchors"]
    anc_styles = [
        ("accessory_head_anchor", "頭飾／角錨點", (220, 48, 68, 255)),
        ("accessory_back_anchor", "背飾／翼尾錨點", (162, 62, 204, 255)),
        ("inner_core", "體內 DNA 核心", (28, 150, 210, 255)),
        ("eyes", "眼神圖層", (28, 138, 86, 255)),
        ("mouth", "口部錨點", (204, 118, 24, 255)),
    ]
    ox = diag_cx - (GRID * 5) // 2
    oy = diag_cy - (GRID * 5) // 2
    for key, zh, col in anc_styles:
        ax, ay = anc[key]
        px = ox + ax * 5 + 2
        py = oy + ay * 5 + 2
        draw.ellipse([px - 7, py - 7, px + 7, py + 7], fill=col, outline=(255, 255, 255, 255), width=2)

        # Legend + 7 separated DNA layers cleanly spaced above bottom caption
    ly = 228
    draw.text((1932, ly), "動態錨點圖例", font=f_bold(18), fill=(40, 44, 58, 255))
    ly += 28
    for key, zh, col in anc_styles:
        draw.ellipse([1934, ly + 4, 1948, ly + 18], fill=col, outline=(255, 255, 255, 255), width=2)
        draw.text((1958, ly), zh, font=f_reg(16), fill=(52, 54, 66, 255))
        ly += 26

    ly += 14
    draw.text((1932, ly), "獨立透明圖層（7層）", font=f_bold(17), fill=(40, 44, 58, 255))
    ly += 26
    layer_notes = [
        "1. body_jelly（果凍本體）",
        "2. inner_core（體內核晶）",
        "3. eyes（動態表情眼神）",
        "4. mouth（可選口部）",
        "5. accessory_head_anchor",
        "6. accessory_back_anchor",
        "7. aura_layer（水墨光效）",
    ]
    for ln in layer_notes:
        draw.text((1932, ly), ln, font=f_reg(15), fill=(72, 68, 60, 255))
        ly += 22

    draw.text((1535, 634), "每動作幀皆於 slime_v8_dna_rig.json 記錄精確 (x, y) 與 (dx, dy)", font=f_bold(16), fill=(116, 44, 54, 255))
    draw.text((1535, 664), "確保遺傳神獸角、耳、翼、尾與本體 100% 同步呼吸與彈跳不突兀。", font=f_reg(16), fill=(86, 78, 64, 255))

    # --- SECTION 2: 7 BATTLE ACTIONS COMPARISON (y: 770..2640) ---
    draw_card(draw, [36, 770, W - 36, H - 36], (252, 249, 242, 255), (195, 182, 156, 255), width=2)
    draw.rounded_rectangle([54, 786, 980, 826], radius=8, fill=(28, 59, 111, 255))
    draw.text((70, 792), "三、完整七大戰鬥動作序列（battle_back_right 視角・4x 真像素關鍵幀全展開）", font=f_bold(22), fill=(255, 252, 245, 255))

    # Column headers for Style 1 (left) & Style 2 (right)
    draw.text((380, 838), "風格 1｜深色多色階粗輪廓（暖和紙底）", font=f_bold(20), fill=(28, 59, 111, 255))
    draw.text((1460, 838), "風格 2｜無邊線高質感透亮色塊（深藍夜幕底）", font=f_bold(20), fill=(36, 96, 148, 255))

    act_keys = list(BATTLE_ACTIONS.keys())
    row_y0 = 876
    row_h = 248

    for r_i, act_key in enumerate(act_keys):
        cfg = BATTLE_ACTIONS[act_key]
        ry = row_y0 + r_i * row_h
        # Row divider
        if r_i > 0:
            draw.line([54, ry - 10, W - 54, ry - 10], fill=(224, 216, 198, 255), width=1)

        # Left label pill
        draw.rounded_rectangle([54, ry + 62, 210, ry + 156], radius=10, fill=(38, 44, 62, 255))
        text_center(draw, 132, ry + 76, cfg["label_zh"], f_bold(22), (248, 242, 226, 255))
        text_center(draw, 132, ry + 108, f"{act_key}", f_reg(14), (192, 206, 232, 255))
        text_center(draw, 132, ry + 130, f"{len(cfg['frames'])} 幀 / {cfg['fps']}fps", f_reg(14), (214, 184, 120, 255))

        # Show up to 6 frames for Style 1 (x: 228..1188) and Style 2 (x: 1216..2176)
        frames_s1 = cache[1]["actions"][act_key]
        frames_s2 = cache[2]["actions"][act_key]
        n = len(frames_s1)
        box_w = 152
        gap = 8

        # Style 1 panel
        draw_card(draw, [226, ry, 1192, ry + 224], (242, 236, 224, 255), (206, 196, 176, 255), width=1, radius=10)
        start_x1 = 226 + (966 - (n * box_w + (n - 1) * gap)) // 2
        for fi, fim in enumerate(frames_s1):
            fcx = start_x1 + fi * (box_w + gap) + box_w // 2
            paste_nn(canvas, fim, fcx, ry + 100, scale=2)
            text_center(draw, fcx, ry + 190, f"F{fi + 1}", f_bold(15), (96, 88, 72, 255))

        # Style 2 panel
        draw_card(draw, [1214, ry, 2180, ry + 224], (24, 30, 52, 255), (72, 92, 138, 255), width=1, radius=10)
        start_x2 = 1214 + (966 - (n * box_w + (n - 1) * gap)) // 2
        for fi, fim in enumerate(frames_s2):
            fcx = start_x2 + fi * (box_w + gap) + box_w // 2
            paste_nn(canvas, fim, fcx, ry + 100, scale=2)
            text_center(draw, fcx, ry + 190, f"F{fi + 1}", f_bold(15), (186, 214, 248, 255))

    out_path = os.path.join(OUT_ROOT, "slime_v8_master_actions_sheet.png")
    canvas.save(out_path)
    print(f"Saved {out_path} ({W}x{H})")


def build_showcase_gif(cache):
    """
    Create a single unified animated showcase GIF playing all 7 battle actions
    for both Style 1 (top row) and Style 2 (bottom row) simultaneously!
    """
    act_keys = list(BATTLE_ACTIONS.keys())
    cell_w = 216
    cell_h = 224
    pad_x = 24
    top_h = 74
    mid_h = 40
    W = pad_x * 2 + cell_w * 7
    H = top_h + cell_h + mid_h + cell_h + 24

    # Pre-render static background layout
    bg = Image.new("RGBA", (W, H), (245, 240, 230, 255))
    draw = ImageDraw.Draw(bg)
    draw.rectangle([0, 0, W, 64], fill=(28, 32, 48, 255))
    draw.rectangle([0, 61, W, 64], fill=(214, 174, 96, 255))
    text_center(draw, W // 2, 16, "《帶著我的DNA前進吧》史萊姆 v8 七大戰鬥動作實機動態展示（風格1 vs 風格2）", f_bold(26), (248, 242, 226, 255))

    y_s1 = top_h
    y_s2 = top_h + cell_h + mid_h
    draw.text((pad_x, y_s1 + cell_h + 8), "上排：風格 1（深色粗輪廓） ｜ 下排：風格 2（無邊線透亮色塊） ｜ 64×64 原生像素 × 3x Nearest-Neighbor", font=f_bold(17), fill=(68, 62, 52, 255))

    for i, ak in enumerate(act_keys):
        x0 = pad_x + i * cell_w + 6
        x1 = pad_x + (i + 1) * cell_w - 6
        draw_card(draw, [x0, y_s1, x1, y_s1 + cell_h], (242, 236, 224, 255), (200, 190, 170, 255), width=2, radius=10)
        text_center(draw, (x0 + x1) // 2, y_s1 + 190, BATTLE_ACTIONS[ak]["label_zh"], f_bold(18), (38, 42, 58, 255))
        draw_card(draw, [x0, y_s2, x1, y_s2 + cell_h], (24, 30, 52, 255), (72, 92, 138, 255), width=2, radius=10)
        text_center(draw, (x0 + x1) // 2, y_s2 + 190, BATTLE_ACTIONS[ak]["label_zh"], f_bold(18), (222, 240, 255, 255))

    # LCM of 6 and 4 is 12 frames -> smooth seamless loop!
    gif_frames = []
    for tick in range(12):
        fr = bg.copy()
        for i, ak in enumerate(act_keys):
            cx = pad_x + i * cell_w + cell_w // 2
            f1 = cache[1]["actions"][ak]
            f2 = cache[2]["actions"][ak]
            idx1 = tick % len(f1)
            idx2 = tick % len(f2)
            paste_nn(fr, f1[idx1], cx, y_s1 + 96, scale=3)
            paste_nn(fr, f2[idx2], cx, y_s2 + 96, scale=3)
        gif_frames.append(fr.convert("P", palette=Image.Palette.ADAPTIVE, colors=128))

    out_gif = os.path.join(OUT_ROOT, "slime_v8_actions_showcase.gif")
    gif_frames[0].save(
        out_gif, save_all=True, append_images=gif_frames[1:],
        duration=110, loop=0, optimize=False,
    )
    print(f"Saved {out_gif} ({W}x{H}, {len(gif_frames)} frames)")


if __name__ == "__main__":
    cache, rig_data = build_all_assets()
    build_master_sheet(cache, rig_data)
    build_showcase_gif(cache)
    print("ALL DONE!")
