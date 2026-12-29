#!/usr/bin/env python3
"""
《帶著我的DNA前進吧》首發戰鬥用「動態呼吸」像素敵人包 (6隻)
嚴格遵守：
1. 原生像素網格 (64x64 / Boss 80x80)，Nearest-Neighbor 放大，零模糊雜訊。
2. 4 階賽璐珞厚像素色階 + 雙色受光分色輪廓線（與 v8 史萊姆完美融合）。
3. 視線鐵則：全數身體與眼神嚴格朝向左側／左下方盯著我方史萊姆，絕不看鏡頭！
"""
import os
import math
import json
from PIL import Image, ImageDraw, ImageFont

OUT_DIR = "/workspace/kuda_work/slime_clan/assets/battle_enemies_v1"
os.makedirs(OUT_DIR, exist_ok=True)

FONT_BOLD = "/usr/share/fonts/opentype/noto/NotoSansCJK-Bold.ttc"
FONT_REG = "/usr/share/fonts/opentype/noto/NotoSansCJK-Regular.ttc"
FONT_SERIF = "/usr/share/fonts/opentype/noto/NotoSerifCJK-Bold.ttc"


# ============================================================
# Native Pixel Buffer Engine (No Anti-Aliasing, True Pixel Art)
# ============================================================
class PixCanvas:
    def __init__(self, w, h):
        self.w = w
        self.h = h
        self.px = [[(0, 0, 0, 0) for _ in range(w)] for _ in range(h)]

    def set(self, x, y, col):
        ix, iy = int(round(x)), int(round(y))
        if 0 <= ix < self.w and 0 <= iy < self.h:
            if len(col) == 3:
                col = (col[0], col[1], col[2], 255)
            if col[3] == 0:
                return
            if col[3] == 255 or self.px[iy][ix][3] == 0:
                self.px[iy][ix] = col
            else:
                a = col[3] / 255.0
                bg = self.px[iy][ix]
                ba = bg[3] / 255.0
                oa = a + ba * (1 - a)
                if oa > 0:
                    r = int((col[0] * a + bg[0] * ba * (1 - a)) / oa)
                    g = int((col[1] * a + bg[1] * ba * (1 - a)) / oa)
                    b = int((col[2] * a + bg[2] * ba * (1 - a)) / oa)
                    self.px[iy][ix] = (r, g, b, int(oa * 255))

    def get(self, x, y):
        ix, iy = int(round(x)), int(round(y))
        if 0 <= ix < self.w and 0 <= iy < self.h:
            return self.px[iy][ix]
        return (0, 0, 0, 0)

    def clear_px(self, x, y):
        ix, iy = int(round(x)), int(round(y))
        if 0 <= ix < self.w and 0 <= iy < self.h:
            self.px[iy][ix] = (0, 0, 0, 0)

    def rect(self, x0, y0, x1, y1, col):
        for y in range(int(round(y0)), int(round(y1)) + 1):
            for x in range(int(round(x0)), int(round(x1)) + 1):
                self.set(x, y, col)

    def ellipse(self, cx, cy, rx, ry, col, ramp=None):
        """Draw pixel-crisp ellipse; if ramp=(hi, base, mid, dark) is given, cel-shade from top-left."""
        x0, x1 = int(math.floor(cx - rx - 1)), int(math.ceil(cx + rx + 1))
        y0, y1 = int(math.floor(cy - ry - 1)), int(math.ceil(cy + ry + 1))
        for y in range(y0, y1 + 1):
            for x in range(x0, x1 + 1):
                nx = (x - cx) / max(rx, 0.5)
                ny = (y - cy) / max(ry, 0.5)
                d2 = nx * nx + ny * ny
                if d2 <= 1.0:
                    if ramp is None:
                        self.set(x, y, col)
                    else:
                        # Top-left light dot product
                        light = -0.62 * nx - 0.78 * ny
                        if light > 0.52 and d2 < 0.78:
                            c = ramp[0]
                        elif light > -0.10:
                            c = ramp[1]
                        elif light > -0.58:
                            c = ramp[2]
                        else:
                            c = ramp[3]
                        self.set(x, y, c)

    def line(self, x0, y0, x1, y1, col, r=0):
        steps = max(1, int(max(abs(x1 - x0), abs(y1 - y0)) * 2))
        for i in range(steps + 1):
            t = i / steps
            x = x0 + (x1 - x0) * t
            y = y0 + (y1 - y0) * t
            if r <= 0:
                self.set(x, y, col)
            else:
                self.ellipse(x, y, r, r, col)

    def quad_curve(self, p0, p1, p2, col, r_start=1.0, r_end=1.0, ramp=None):
        steps = 40
        for i in range(steps + 1):
            t = i / steps
            mt = 1 - t
            x = mt * mt * p0[0] + 2 * mt * t * p1[0] + t * t * p2[0]
            y = mt * mt * p0[1] + 2 * mt * t * p1[1] + t * t * p2[1]
            r = r_start + (r_end - r_start) * t
            if r <= 0.6:
                self.set(x, y, ramp[1] if ramp else col)
            else:
                self.ellipse(x, y, r, r, col, ramp=ramp)

    def poly(self, pts, col, ramp=None):
        if len(pts) < 3:
            return
        xs = [p[0] for p in pts]
        ys = [p[1] for p in pts]
        min_x, max_x = int(math.floor(min(xs))), int(math.ceil(max(xs)))
        min_y, max_y = int(math.floor(min(ys))), int(math.ceil(max(ys)))
        cx = (min_x + max_x) * 0.5
        cy = (min_y + max_y) * 0.5
        rx = max(1.0, (max_x - min_x) * 0.5)
        ry = max(1.0, (max_y - min_y) * 0.5)
        n = len(pts)
        for y in range(min_y, max_y + 1):
            for x in range(min_x, max_x + 1):
                inside = False
                j = n - 1
                for i in range(n):
                    xi, yi = pts[i]
                    xj, yj = pts[j]
                    if ((yi > y) != (yj > y)) and (x < (xj - xi) * (y - yi) / ((yj - yi) or 1e-9) + xi):
                        inside = not inside
                    j = i
                if inside:
                    if ramp is None:
                        self.set(x, y, col)
                    else:
                        nx = (x - cx) / rx
                        ny = (y - cy) / ry
                        light = -0.6 * nx - 0.8 * ny
                        if light > 0.45:
                            c = ramp[0]
                        elif light > -0.1:
                            c = ramp[1]
                        elif light > -0.55:
                            c = ramp[2]
                        else:
                            c = ramp[3]
                        self.set(x, y, c)

    def composite(self, other, ox=0, oy=0):
        for y in range(other.h):
            for x in range(other.w):
                c = other.px[y][x]
                if c[3] > 0:
                    self.set(x + ox, y + oy, c)

    def add_outline(self, lit_col, dark_col, thickness=1):
        """Add hue-shifted 2-tone pixel outline (top-left lit_col, bottom-right dark_col)."""
        src = [row[:] for row in self.px]
        for _ in range(thickness):
            cur = [row[:] for row in self.px]
            for y in range(self.h):
                for x in range(self.w):
                    if cur[y][x][3] > 0:
                        continue
                    # 4-connected neighbors
                    has_n = False
                    top_left_empty = True
                    for dx, dy in [(-1, 0), (1, 0), (0, -1), (0, 1)]:
                        nx, ny = x + dx, y + dy
                        if 0 <= nx < self.w and 0 <= ny < self.h and cur[ny][nx][3] > 200:
                            has_n = True
                    if has_n:
                        # Determine if this outline pixel is on the top-left (lit) or bottom-right (shadow)
                        br_filled = (
                            (x + 1 < self.w and cur[y][x + 1][3] > 200)
                            or (y + 1 < self.h and cur[y + 1][x][3] > 200)
                        )
                        tl_filled = (
                            (x - 1 >= 0 and cur[y][x - 1][3] > 200)
                            or (y - 1 >= 0 and cur[y - 1][x][3] > 200)
                        )
                        if br_filled and not tl_filled:
                            self.px[y][x] = lit_col
                        else:
                            self.px[y][x] = dark_col

    def apply_hit_flash(self, intensity=0.48, tint=(255, 214, 204)):
        for y in range(self.h):
            for x in range(self.w):
                r, g, b, a = self.px[y][x]
                if a > 0:
                    lum = 0.299 * r + 0.587 * g + 0.114 * b
                    fac = intensity * (0.42 if lum < 45 else 0.72)
                    nr = int(r + (tint[0] - r) * fac)
                    ng = int(g + (tint[1] - g) * fac)
                    nb = int(b + (tint[2] - b) * fac)
                    self.px[y][x] = (nr, ng, nb, a)
        cx, cy = int(self.w * 0.28), int(self.h * 0.44)
        for dx, dy in [(0,0),(-2,0),(2,0),(0,-2),(0,2),(-1,-1),(1,1),(-1,1),(1,-1)]:
            self.set(cx + dx, cy + dy, (255, 246, 178, 255))
        for dx, dy in [(-3,0),(3,0),(0,-3),(0,3)]:
            self.set(cx + dx, cy + dy, (217, 56, 41, 255))

    def to_image(self):
        img = Image.new("RGBA", (self.w, self.h), (0, 0, 0, 0))
        flat = []
        for row in self.px:
            flat.extend(row)
        img.putdata(flat)
        return img


def add_ground_shadow(c, cx, cy, rx, ry):
    sh = PixCanvas(c.w, c.h)
    sh.ellipse(cx, cy, rx, ry, (28, 22, 26, 95))
    sh.composite(c)
    return sh


def draw_ink_slash_arc(c, cx, cy, rx, ry, start_deg, end_deg, core_col=(230, 180, 34, 255), ink_col=(28, 24, 25, 255), petal_col=(244, 201, 212, 255)):
    """Oreshika-2 inspired sumi-ink + gold-leaf slash arc facing left."""
    steps = 36
    for i in range(steps + 1):
        t = i / steps
        ang = math.radians(start_deg + (end_deg - start_deg) * t)
        x = cx + rx * math.cos(ang)
        y = cy + ry * math.sin(ang)
        w = math.sin(t * math.pi)
        c.ellipse(x, y, max(0.8, 2.6 * w), max(0.8, 2.6 * w), ink_col)
    for i in range(steps + 1):
        t = i / steps
        ang = math.radians(start_deg + (end_deg - start_deg) * t)
        x = cx + (rx - 1.0) * math.cos(ang)
        y = cy + (ry - 0.8) * math.sin(ang)
        w = math.sin(t * math.pi)
        if w > 0.25:
            c.ellipse(x, y, max(0.6, 1.5 * w), max(0.6, 1.5 * w), core_col)
    # Petals & ink specks
    for pt_t, dx, dy in [(0.25, -3, -2), (0.55, -4, 1), (0.8, -2, 3)]:
        ang = math.radians(start_deg + (end_deg - start_deg) * pt_t)
        px = cx + rx * math.cos(ang) + dx
        py = cy + ry * math.sin(ang) + dy
        c.set(px, py, petal_col)
        c.set(px + 1, py, petal_col)
        c.set(px - 2, py + 2, ink_col)


# ============================================================
# ENEMY 1: e01_wither_oni (枯櫻小鬼) — 64x64
# ============================================================
def render_e01_wither_oni(anim, frame):
    c = PixCanvas(64, 64)
    # Color ramps (4-step cel shading)
    SKIN = ((232, 128, 118, 255), (198, 84, 78, 255), (150, 52, 54, 255), (102, 32, 40, 255))
    HAIR = ((82, 70, 92, 255), (52, 42, 60, 255), (34, 28, 42, 255), (22, 18, 28, 255))
    CLOTH = ((78, 92, 128, 255), (52, 62, 92, 255), (34, 40, 64, 255), (24, 26, 44, 255))
    WOOD = ((154, 118, 86, 255), (118, 86, 60, 255), (84, 58, 40, 255), (56, 38, 26, 255))
    HORN = ((246, 238, 218, 255), (218, 204, 174, 255), (168, 152, 122, 255), (120, 104, 82, 255))
    SAKURA = ((252, 224, 234, 255), (244, 196, 212, 255), (212, 148, 172, 255), (166, 102, 128, 255))
    GOLD = (230, 180, 34, 255)
    LIT_OUT = (72, 34, 42, 255)
    DRK_OUT = (28, 20, 24, 255)

    # Animation parameters
    by = 0      # body breathe Y
    bx = 0      # body X shift
    club_ang = 0.0
    arm_dy = 0
    slash = False
    flash = 0.0
    squint = False

    if anim == "idle_breathe":
        phase = (frame / 6.0) * 2 * math.pi
        by = int(round(math.sin(phase) * 1.4))
        club_ang = math.sin(phase - 0.5) * 0.14
        arm_dy = by
    elif anim == "attack":
        # 0: crouch, 1: windup back, 2: peak windup, 3: slam forward-left, 4: follow-through, 5: recover
        bx = [1, 3, 4, -5, -3, -1][frame]
        by = [1, -1, -2, 1, 1, 0][frame]
        club_ang = [0.25, 0.95, 1.25, -1.05, -0.85, -0.2][frame]
        arm_dy = [1, -3, -4, 2, 1, 0][frame]
        slash = (frame in (3, 4))
    elif anim == "hit":
        bx = [4, 5, 2, 0][frame]
        by = [-1, 0, 1, 0][frame]
        club_ang = [0.5, 0.65, 0.3, 0.05][frame]
        flash = [0.72, 0.35, 0.1, 0.0][frame]
        squint = (frame in (0, 1))

    ox, oy = 34 + bx, 38 + by

    # Back leg & front leg (planted on ground y=54)
    c.ellipse(ox + 5, 51, 3.8, 4.2, None, ramp=SKIN)
    c.ellipse(ox - 5, 52, 4.0, 4.2, None, ramp=SKIN)
    # Foot claws facing left
    c.set(ox - 9, 54, HORN[1])
    c.set(ox - 8, 55, HORN[0])

    # Torso (chunky cute oni belly)
    c.ellipse(ox, oy + 4, 9.2, 8.8, None, ramp=SKIN)
    # Indigo loincloth + rope belt
    c.poly([(ox - 9, oy + 7), (ox + 9, oy + 7), (ox + 10, oy + 13), (ox - 10, oy + 13)], None, ramp=CLOTH)
    c.rect(ox - 9, oy + 6, ox + 9, oy + 8, (218, 204, 174, 255))
    c.rect(ox - 4, oy + 6, ox - 1, oy + 8, GOLD)

    # Withered sakura branch draped over right/back shoulder
    c.quad_curve((ox + 5, oy - 2), (ox + 13, oy - 8), (ox + 18, oy - 13 + by), None, 1.4, 0.7, ramp=WOOD)
    c.quad_curve((ox + 11, oy - 6), (ox + 15, oy - 3), (ox + 19, oy - 5 + by), None, 1.0, 0.6, ramp=WOOD)
    # Sakura blossoms on the branch
    for sx, sy in [(ox + 16, oy - 12 + by), (ox + 12, oy - 9 + by), (ox + 18, oy - 5 + by)]:
        c.ellipse(sx, sy, 2.3, 2.0, None, ramp=SAKURA)
        c.set(sx, sy, (217, 56, 41, 255))

    # Head (slightly large chibi-RPG proportion, 3/4 facing LEFT)
    hx, hy = ox - 2, oy - 9
    c.ellipse(hx, hy, 8.8, 7.8, None, ramp=SKIN)
    # Wild dark hair tuft on top/right
    c.ellipse(hx + 3, hy - 5, 7.2, 4.4, None, ramp=HAIR)
    c.poly([(hx - 5, hy - 7), (hx + 2, hy - 11), (hx + 9, hy - 6), (hx + 6, hy - 2)], None, ramp=HAIR)
    # Single curved ivory oni horn on forehead pointing forward-left
    c.poly([(hx - 5, hy - 6), (hx - 9, hy - 13), (hx - 2, hy - 8)], None, ramp=HORN)
    c.set(hx - 7, hy - 10, HORN[0])

    # Face (STRICTLY LOOKING LEFT at player slimes!)
    # Left-side eye (near edge) & right-side eye (slightly inward, looking LEFT)
    if squint:
        # > < recoil eyes
        c.line(hx - 7, hy - 1, hx - 5, hy + 1, DRK_OUT)
        c.line(hx - 5, hy + 1, hx - 7, hy + 2, DRK_OUT)
        c.line(hx - 1, hy - 1, hx - 3, hy + 1, DRK_OUT)
        c.line(hx - 3, hy + 1, hx - 1, hy + 2, DRK_OUT)
    else:
        # Sclera + amber iris + pupil anchored to the LEFT side of each eye
        # Far-left eye
        c.rect(hx - 8, hy - 2, hx - 6, hy + 1, (248, 244, 232, 255))
        c.rect(hx - 8, hy - 1, hx - 7, hy + 1, (230, 168, 34, 255))
        c.set(hx - 8, hy, DRK_OUT)
        c.set(hx - 7, hy - 1, (255, 255, 255, 255))
        # Inner-left eye
        c.rect(hx - 3, hy - 2, hx, hy + 1, (248, 244, 232, 255))
        c.rect(hx - 3, hy - 1, hx - 2, hy + 1, (230, 168, 34, 255))
        c.set(hx - 3, hy, DRK_OUT)
        c.set(hx - 2, hy - 1, (255, 255, 255, 255))
        # Fierce slanted brows pointing down-left
        c.line(hx - 8, hy - 3, hx - 5, hy - 2, DRK_OUT)
        c.line(hx - 3, hy - 2, hx + 1, hy - 3, DRK_OUT)

    # Small fangs mouth facing left
    c.rect(hx - 6, hy + 3, hx - 2, hy + 4, (72, 22, 28, 255))
    c.set(hx - 6, hy + 3, HORN[0])
    c.set(hx - 2, hy + 3, HORN[0])

    # Front arm + gnarled wooden club (朽木棒) swinging in sync
    hand_x, hand_y = ox - 8, oy + 3 + arm_dy
    c.ellipse(hand_x, hand_y, 3.0, 2.8, None, ramp=SKIN)
    # Club vector from hand
    ang = -2.2 + club_ang  # default resting angled up-left
    tip_x = hand_x + math.cos(ang) * 16
    tip_y = hand_y + math.sin(ang) * 16
    mid_x = hand_x + math.cos(ang) * 9
    mid_y = hand_y + math.sin(ang) * 9
    c.quad_curve((hand_x, hand_y), (mid_x, mid_y), (tip_x, tip_y), None, 1.5, 3.4, ramp=WOOD)
    # Iron studs on club
    c.set(tip_x - 1, tip_y, GOLD)
    c.set(mid_x + 1, mid_y - 1, (190, 186, 178, 255))
    # Tiny sakura petal stuck on club tip
    c.set(tip_x + 2, tip_y - 2, SAKURA[0])
    c.set(tip_x + 3, tip_y - 1, SAKURA[1])

    c.add_outline(LIT_OUT, DRK_OUT, 1)

    if slash:
        draw_ink_slash_arc(c, 22, 34, 16, 18, 130, 255, core_col=(244, 196, 212, 255))
    if flash > 0:
        c.apply_hit_flash(flash)

    return add_ground_shadow(c, 33 + bx // 2, 55, 13, 3.2).to_image()


# ============================================================
# ENEMY 2: e02_ink_fox (墨尾妖狐) — 64x64
# ============================================================
def render_e02_ink_fox(anim, frame):
    c = PixCanvas(64, 64)
    FUR = ((248, 244, 234, 255), (232, 224, 208, 255), (192, 182, 168, 255), (142, 132, 124, 255))
    INK = ((84, 78, 92, 255), (52, 46, 58, 255), (34, 30, 38, 255), (22, 18, 24, 255))
    RED = ((226, 86, 74, 255), (179, 38, 36, 255), (132, 24, 28, 255), (86, 16, 22, 255))
    GOLD = (230, 180, 34, 255)
    LIT_OUT = (62, 54, 68, 255)
    DRK_OUT = (26, 22, 28, 255)

    bx, by = 0, 0
    tail_wave = 0.0
    lunge = 0
    slash = False
    flash = 0.0
    squint = False

    if anim == "idle_breathe":
        phase = (frame / 6.0) * 2 * math.pi
        by = int(round(math.sin(phase) * 1.3))
        tail_wave = math.sin(phase - 0.8) * 4.5
    elif anim == "attack":
        bx = [2, 4, -6, -8, -4, -1][frame]
        by = [2, 3, -2, -1, 1, 0][frame]
        tail_wave = [-3, -6, 6, 8, 3, 0][frame]
        lunge = [0, 0, 1, 1, 0, 0][frame]
        slash = (frame in (2, 3))
    elif anim == "hit":
        bx = [4, 5, 2, 0][frame]
        by = [-2, 0, 1, 0][frame]
        tail_wave = [6, 8, 3, 0][frame]
        flash = [0.72, 0.35, 0.1, 0.0][frame]
        squint = (frame in (0, 1))

    ox, oy = 33 + bx, 40 + by

    # Large sumi-ink brush tail (sweeping high behind right side)
    t_p0 = (ox + 8, oy + 2)
    t_p1 = (ox + 18, oy - 6 + tail_wave * 0.5)
    t_p2 = (ox + 13 + tail_wave * 0.4, oy - 18 + tail_wave * 0.3)
    c.quad_curve(t_p0, t_p1, t_p2, None, 3.8, 5.2, ramp=FUR)
    # Sumi-ink brush tip on tail
    c.quad_curve((ox + 15, oy - 10 + tail_wave * 0.4), (ox + 14 + tail_wave * 0.3, oy - 17 + tail_wave * 0.3),
                 (ox + 9 + tail_wave * 0.5, oy - 22 + tail_wave * 0.2), None, 4.6, 1.2, ramp=INK)
    # Floating ink droplet near tail tip
    c.set(ox + 7 + tail_wave * 0.6, oy - 23 + tail_wave * 0.2, INK[1])

    # Four sleek legs (black-ink socks)
    leg_dx = -3 if lunge else 0
    c.quad_curve((ox + 6, oy + 4), (ox + 9, oy + 9), (ox + 8 - leg_dx, 53), None, 2.2, 1.4, ramp=INK)
    c.quad_curve((ox + 2, oy + 5), (ox + 3, oy + 10), (ox + 2 - leg_dx, 54), None, 2.2, 1.4, ramp=INK)
    c.quad_curve((ox - 5, oy + 4), (ox - 7 + leg_dx, oy + 9), (ox - 9 + leg_dx, 54), None, 2.2, 1.4, ramp=INK)
    c.quad_curve((ox - 9, oy + 3), (ox - 12 + leg_dx, oy + 8), (ox - 13 + leg_dx, 53), None, 2.1, 1.4, ramp=INK)

    # Fox body (sleek horizontal oval)
    c.ellipse(ox, oy + 1, 10.5, 6.2, None, ramp=FUR)
    # Sumi-ink back stripe
    c.ellipse(ox + 2, oy - 2, 7.5, 2.8, None, ramp=INK)

    # Vermilion shrine collar + gold bell
    c.line(ox - 9, oy - 3, ox - 5, oy + 4, RED[1], r=1.4)
    c.ellipse(ox - 8, oy + 3, 1.8, 1.8, GOLD)

    # Fox head (pointing strictly LEFT!)
    hx, hy = ox - 11, oy - 7
    # Ears (pointed, vermilion inner, ink tips)
    c.poly([(hx + 2, hy - 4), (hx + 6, hy - 13), (hx + 8, hy - 3)], None, ramp=FUR)
    c.poly([(hx + 4, hy - 6), (hx + 6, hy - 11), (hx + 7, hy - 5)], None, ramp=RED)
    c.set(hx + 6, hy - 13, INK[1])
    c.poly([(hx - 3, hy - 4), (hx - 1, hy - 12), (hx + 2, hy - 4)], None, ramp=FUR)
    c.set(hx - 1, hy - 12, INK[1])

    # Head & pointed snout to the LEFT
    c.ellipse(hx, hy, 6.8, 5.5, None, ramp=FUR)
    c.poly([(hx - 4, hy - 2), (hx - 12, hy + 1), (hx - 4, hy + 4)], None, ramp=FUR)
    c.set(hx - 12, hy + 1, INK[2])  # black nose tip
    # Red kitsune cheek marking
    c.line(hx - 3, hy + 2, hx + 1, hy + 3, RED[1])

    # Eye (strictly left-profile, cold amber eye staring LEFT!)
    if squint:
        c.line(hx - 5, hy - 1, hx - 2, hy + 1, DRK_OUT)
        c.line(hx - 5, hy + 1, hx - 2, hy - 1, DRK_OUT)
    else:
        c.rect(hx - 6, hy - 2, hx - 2, hy, RED[1])  # red eyeliner
        c.rect(hx - 6, hy - 1, hx - 3, hy + 1, (245, 212, 66, 255))
        c.set(hx - 6, hy, DRK_OUT)  # pupil at far LEFT
        c.set(hx - 5, hy - 1, (255, 255, 255, 255))

    c.add_outline(LIT_OUT, DRK_OUT, 1)

    if slash:
        draw_ink_slash_arc(c, 16, 36, 14, 15, 110, 250, core_col=(179, 38, 36, 255))
    if flash > 0:
        c.apply_hit_flash(flash)

    return add_ground_shadow(c, 32 + bx // 2, 55, 14, 3.0).to_image()


# ============================================================
# ENEMY 3: e03_lantern_spirit (殘燈靈) — 64x64
# ============================================================
def render_e03_lantern_spirit(anim, frame):
    c = PixCanvas(64, 64)
    PAPER = ((246, 238, 222, 255), (228, 214, 188, 255), (192, 174, 146, 255), (146, 128, 104, 255))
    WOOD = ((104, 74, 82, 255), (74, 53, 59, 255), (50, 36, 42, 255), (32, 22, 28, 255))
    FLAME = ((255, 246, 168, 255), (242, 192, 52, 255), (222, 92, 46, 255), (168, 38, 36, 255))
    TASSEL = ((218, 76, 68, 255), (179, 38, 36, 255), (132, 24, 28, 255), (86, 16, 22, 255))
    LIT_OUT = (86, 66, 62, 255)
    DRK_OUT = (30, 22, 26, 255)

    bx, by = 0, 0
    rx_mod = 0.0
    tassel_dx = 0.0
    flame_h = 0.0
    fireball = False
    flash = 0.0
    squint = False

    if anim == "idle_breathe":
        phase = (frame / 6.0) * 2 * math.pi
        by = int(round(math.sin(phase) * 2.5))
        rx_mod = math.sin(phase) * 0.9
        tassel_dx = math.sin(phase - 1.1) * 3.0
        flame_h = math.sin(phase * 2) * 1.6
    elif anim == "attack":
        bx = [2, 4, -5, -7, -3, -1][frame]
        by = [1, 2, -2, -2, 0, 0][frame]
        rx_mod = [1.2, 2.0, -1.5, -1.0, 0.5, 0][frame]
        tassel_dx = [2, 4, 6, 5, 2, 0][frame]
        flame_h = [1, 3, 5, 4, 2, 0][frame]
        fireball = (frame in (2, 3, 4))
    elif anim == "hit":
        bx = [5, 6, 2, 0][frame]
        by = [-2, 1, 1, 0][frame]
        tassel_dx = [-5, -3, 2, 0][frame]
        flash = [0.75, 0.35, 0.1, 0.0][frame]
        squint = (frame in (0, 1))

    ox, oy = 34 + bx, 30 + by

    # Swaying red tassel underneath
    c.quad_curve((ox, oy + 13), (ox + tassel_dx * 0.6, oy + 18), (ox + tassel_dx, oy + 23), None, 2.2, 1.0, ramp=TASSEL)
    c.set(ox + tassel_dx - 1, oy + 23, (230, 180, 34, 255))

    # Inner spirit fire glow peeking above top cap
    c.quad_curve((ox, oy - 13), (ox - 2, oy - 19 - flame_h * 0.6), (ox + 1, oy - 23 - flame_h), None, 3.6, 0.9, ramp=FLAME)

    # Lantern body (ribbed oval)
    rx = 11.5 + rx_mod
    ry = 12.2 - rx_mod * 0.5
    c.ellipse(ox, oy, rx, ry, None, ramp=PAPER)
    # Warm inner glow gradient on left-center
    c.ellipse(ox - 2, oy, rx * 0.62, ry * 0.68, (248, 218, 128, 110))
    # Horizontal bamboo ribs
    for dy in (-7, -3, 2, 6):
        span = int(rx * math.sqrt(max(0.0, 1.0 - (dy / ry) ** 2)))
        c.line(ox - span + 1, oy + dy, ox + span - 1, oy + dy, (162, 144, 118, 255))

    # Dark plum-wood top & bottom caps + handle
    c.ellipse(ox, oy - 12, 7.5, 2.4, None, ramp=WOOD)
    c.ellipse(ox, oy + 12, 7.0, 2.2, None, ramp=WOOD)
    c.set(ox - 2, oy - 12, (230, 180, 34, 255))
    c.set(ox + 2, oy - 12, (230, 180, 34, 255))

    # Torn jagged mouth on left side (spitting flame)
    c.poly([(ox - 10, oy + 3), (ox - 4, oy + 2), (ox - 2, oy + 5), (ox - 6, oy + 7), (ox - 10, oy + 6)], (48, 22, 26, 255))
    c.set(ox - 7, oy + 4, FLAME[1])
    c.set(ox - 5, oy + 5, FLAME[2])
    # Paper teeth
    c.set(ox - 8, oy + 3, PAPER[0])
    c.set(ox - 5, oy + 3, PAPER[0])

    # Single large yokai eye placed on LEFT hemisphere, pupil strictly looking LEFT!
    ex, ey = ox - 5, oy - 3
    if squint:
        c.line(ex - 3, ey - 2, ex + 2, ey + 2, DRK_OUT)
        c.line(ex - 3, ey + 2, ex + 2, ey - 2, DRK_OUT)
    else:
        c.ellipse(ex, ey, 4.2, 3.6, (252, 248, 236, 255))
        c.ellipse(ex - 1.5, ey, 2.2, 2.2, (217, 56, 41, 255))  # red iris shifted LEFT
        c.rect(ex - 3, ey - 1, ex - 2, ey + 1, DRK_OUT)        # pupil at far LEFT
        c.set(ex - 1, ey - 2, (255, 255, 255, 255))
        # Heavy upper lid slanted down-left
        c.line(ex - 4, ey - 3, ex + 3, ey - 4, DRK_OUT)

    c.add_outline(LIT_OUT, DRK_OUT, 1)

    if fireball:
        fx = ox - 16 - (frame - 2) * 5
        fy = oy + 4
        c.ellipse(fx, fy, 4.2, 3.2, None, ramp=FLAME)
        c.ellipse(fx + 4, fy, 2.5, 1.8, FLAME[2])
        c.set(fx - 2, fy - 1, (255, 255, 230, 255))

    if flash > 0:
        c.apply_hit_flash(flash)

    return add_ground_shadow(c, 34 + bx // 2, 57, 10 - by * 0.4, 2.5).to_image()


# ============================================================
# ENEMY 4: e04_moss_kappa (苔甲河童) — 64x64
# ============================================================
def render_e04_moss_kappa(anim, frame):
    c = PixCanvas(64, 64)
    SKIN = ((156, 198, 128, 255), (112, 158, 92, 255), (76, 116, 66, 255), (48, 78, 46, 255))
    SHELL = ((132, 136, 118, 255), (96, 102, 86, 255), (68, 72, 62, 255), (44, 48, 42, 255))
    MOSS = ((126, 182, 88, 255), (86, 138, 62, 255), (56, 98, 44, 255), (36, 66, 32, 255))
    BEAK = ((246, 212, 106, 255), (218, 174, 68, 255), (168, 126, 44, 255), (118, 84, 30, 255))
    WATER = ((210, 246, 255, 255), (112, 206, 238, 255), (52, 146, 192, 255), (30, 92, 138, 255))
    LIT_OUT = (52, 76, 48, 255)
    DRK_OUT = (24, 34, 26, 255)

    bx, by = 0, 0
    water_dx = 0
    spit = False
    splash = False
    flash = 0.0
    squint = False

    if anim == "idle_breathe":
        phase = (frame / 6.0) * 2 * math.pi
        by = int(round(math.sin(phase) * 1.4))
        water_dx = int(round(math.cos(phase) * 1.2))
    elif anim == "attack":
        bx = [2, 3, -3, -4, -2, 0][frame]
        by = [1, 2, -1, 0, 1, 0][frame]
        water_dx = [1, 2, -2, -1, 0, 0][frame]
        spit = (frame in (2, 3, 4))
    elif anim == "hit":
        bx = [4, 5, 2, 0][frame]
        by = [-1, 0, 1, 0][frame]
        splash = (frame in (0, 1))
        flash = [0.72, 0.35, 0.1, 0.0][frame]
        squint = (frame in (0, 1))

    ox, oy = 34 + bx, 39 + by

    # Ancient mossy stone turtle shell on back (right side)
    c.ellipse(ox + 6, oy + 2, 8.8, 10.2, None, ramp=SHELL)
    # Stone shell hex cracks & moss patches
    c.line(ox + 5, oy - 5, ox + 11, oy + 1, SHELL[3])
    c.line(ox + 4, oy + 3, ox + 11, oy + 6, SHELL[3])
    c.ellipse(ox + 8, oy - 4, 4.2, 3.0, None, ramp=MOSS)
    c.ellipse(ox + 10, oy + 4, 3.2, 2.4, None, ramp=MOSS)

    # Legs (webbed feet pointing left)
    c.ellipse(ox + 3, 52, 3.8, 3.8, None, ramp=SKIN)
    c.ellipse(ox - 5, 52, 4.0, 3.8, None, ramp=SKIN)
    c.rect(ox - 10, 54, ox - 5, 55, SKIN[2])

    # Belly & torso
    c.ellipse(ox - 1, oy + 4, 8.2, 8.5, None, ramp=SKIN)
    c.ellipse(ox - 4, oy + 5, 4.5, 5.8, (206, 224, 168, 255))

    # Head (3/4 facing LEFT)
    hx, hy = ox - 4, oy - 9
    c.ellipse(hx, hy, 8.2, 7.0, None, ramp=SKIN)
    # Hair fringe around the water dish
    for dx in range(-8, 9, 2):
        c.line(hx + dx, hy - 5, hx + dx, hy - 2, (42, 68, 42, 255))
    # Water dish (水皿) on top of head with sloshing water
    c.ellipse(hx, hy - 6, 6.2, 2.2, None, ramp=WATER)
    c.set(hx - 2 + water_dx, hy - 6, (255, 255, 255, 255))
    c.set(hx + 1 + water_dx, hy - 7, WATER[0])
    if splash:
        c.set(hx - 4, hy - 10, WATER[0])
        c.set(hx + 3, hy - 11, WATER[1])
        c.set(hx + 6, hy - 9, WATER[0])

    # Yellow beak pointing strictly LEFT
    c.poly([(hx - 6, hy), (hx - 13, hy + 2), (hx - 6, hy + 5)], None, ramp=BEAK)

    # Eyes (strictly looking LEFT!)
    if squint:
        c.line(hx - 7, hy - 2, hx - 4, hy, DRK_OUT)
        c.line(hx - 7, hy, hx - 4, hy - 2, DRK_OUT)
    else:
        c.ellipse(hx - 5, hy - 2, 2.6, 2.4, (248, 246, 236, 255))
        c.rect(hx - 7, hy - 3, hx - 6, hy - 1, DRK_OUT)  # pupil far LEFT
        c.set(hx - 5, hy - 3, (255, 255, 255, 255))

    # Front webbed arm reaching left
    c.quad_curve((ox - 5, oy + 1), (ox - 10, oy + 3), (ox - 13, oy + 5 + by), None, 2.3, 1.8, ramp=SKIN)

    c.add_outline(LIT_OUT, DRK_OUT, 1)

    if spit:
        wx = hx - 14 - (frame - 2) * 6
        wy = hy + 3
        c.ellipse(wx, wy, 4.0, 3.2, None, ramp=WATER)
        c.set(wx - 1, wy - 1, (255, 255, 255, 255))
        c.set(wx + 5, wy + 1, WATER[1])

    if flash > 0:
        c.apply_hit_flash(flash)

    return add_ground_shadow(c, 33 + bx // 2, 55, 13, 3.2).to_image()


# ============================================================
# ENEMY 5: e05_paper_crow (紙羽烏天狗雛) — 64x64
# ============================================================
def render_e05_paper_crow(anim, frame):
    c = PixCanvas(64, 64)
    FEATH = ((86, 98, 134, 255), (52, 60, 88, 255), (34, 38, 58, 255), (22, 24, 38, 255))
    PAPER = ((248, 244, 234, 255), (226, 218, 202, 255), (186, 176, 162, 255), (140, 130, 120, 255))
    RED = ((228, 78, 68, 255), (179, 38, 36, 255), (132, 24, 28, 255), (86, 16, 22, 255))
    GOLD = ((252, 224, 108, 255), (230, 180, 34, 255), (176, 130, 24, 255), (122, 86, 18, 255))
    LIT_OUT = (60, 68, 96, 255)
    DRK_OUT = (22, 22, 32, 255)

    bx, by = 0, 0
    wing_dy = 0
    blades = False
    flash = 0.0
    squint = False

    if anim == "idle_breathe":
        phase = (frame / 6.0) * 2 * math.pi
        by = int(round(math.sin(phase) * 2.5))
        wing_dy = int(round(math.sin(phase + 0.7) * 5.0))
    elif anim == "attack":
        bx = [2, 4, -5, -7, -3, 0][frame]
        by = [-2, -4, 1, 2, 0, 0][frame]
        wing_dy = [-6, -9, 6, 7, 2, 0][frame]
        blades = (frame in (2, 3, 4))
    elif anim == "hit":
        bx = [4, 6, 2, 0][frame]
        by = [-3, -1, 1, 0][frame]
        wing_dy = [-7, 5, 2, 0][frame]
        flash = [0.75, 0.35, 0.1, 0.0][frame]
        squint = (frame in (0, 1))

    ox, oy = 35 + bx, 32 + by

    # Back origami wing (geometric angular facets!)
    c.poly([(ox + 2, oy - 2), (ox + 17, oy - 14 + wing_dy), (ox + 22, oy - 4 + wing_dy),
            (ox + 14, oy + 4 + wing_dy // 2), (ox + 4, oy + 4)], None, ramp=FEATH)
    # Origami fold crease lines
    c.line(ox + 4, oy, ox + 17, oy - 12 + wing_dy, GOLD[1])

    # Tail feathers (sharp folded fan)
    c.poly([(ox + 6, oy + 6), (ox + 18, oy + 10), (ox + 15, oy + 15), (ox + 4, oy + 11)], None, ramp=FEATH)

    # Body (white yamabushi kimono + dark feathered chest)
    c.ellipse(ox, oy + 3, 7.5, 8.2, None, ramp=PAPER)
    # Red sash pom-poms
    c.line(ox - 5, oy - 1, ox + 5, oy + 8, RED[1], r=1.2)
    c.ellipse(ox - 2, oy + 3, 1.8, 1.8, RED[0])
    c.ellipse(ox + 2, oy + 6, 1.8, 1.8, RED[0])

    # Golden talons tucked beneath
    c.line(ox - 3, oy + 11, ox - 6, oy + 15, GOLD[1])
    c.line(ox + 2, oy + 11, ox, oy + 15, GOLD[1])

    # Crow head facing strictly LEFT
    hx, hy = ox - 4, oy - 7
    c.ellipse(hx, hy, 6.8, 6.2, None, ramp=FEATH)
    # Sharp origami golden beak pointing LEFT
    c.poly([(hx - 5, hy - 2), (hx - 14, hy + 1), (hx - 5, hy + 4)], None, ramp=GOLD)
    # Tiny red tokin pillbox hat on forehead
    c.rect(hx - 4, hy - 9, hx + 1, hy - 6, RED[1])
    c.line(hx - 4, hy - 6, hx + 1, hy - 6, GOLD[0])

    # Eye (sharp golden tengu eye staring strictly LEFT)
    if squint:
        c.line(hx - 5, hy - 2, hx - 2, hy, DRK_OUT)
        c.line(hx - 5, hy, hx - 2, hy - 2, DRK_OUT)
    else:
        c.rect(hx - 6, hy - 3, hx - 2, hy, (250, 214, 64, 255))
        c.rect(hx - 6, hy - 2, hx - 5, hy, DRK_OUT)  # pupil far LEFT
        c.set(hx - 4, hy - 3, (255, 255, 255, 255))

    # Front origami wing (overlapping body, sharp faceted edge)
    c.poly([(ox + 1, oy + 1), (ox + 14, oy - 7 + wing_dy), (ox + 19, oy + 3 + wing_dy),
            (ox + 9, oy + 9 + wing_dy // 2)], None, ramp=FEATH)
    c.line(ox + 3, oy + 2, ox + 17, oy + 2 + wing_dy, (130, 144, 184, 255))

    c.add_outline(LIT_OUT, DRK_OUT, 1)

    if blades:
        for idx, (dy, dx) in enumerate([(-5, 0), (1, -4), (6, 2)]):
            fx = ox - 16 - (frame - 2) * 5 + dx
            fy = oy + dy
            c.poly([(fx - 5, fy), (fx + 3, fy - 2), (fx + 1, fy + 2)], FEATH[0])
            c.set(fx - 4, fy, GOLD[0])

    if flash > 0:
        c.apply_hit_flash(flash)

    return add_ground_shadow(c, 34 + bx // 2, 56, 11 - by * 0.4, 2.6).to_image()


# ============================================================
# ENEMY 6: e06_cursed_samurai_boss (枯甲武者・首章小Boss) — 80x80
# ============================================================
def render_e06_cursed_samurai_boss(anim, frame):
    c = PixCanvas(80, 80)
    ARMOR = ((92, 84, 102, 255), (56, 50, 64, 255), (36, 32, 42, 255), (24, 20, 28, 255))
    GOLD = ((252, 224, 112, 255), (230, 180, 34, 255), (174, 128, 24, 255), (118, 84, 18, 255))
    CAPE = ((196, 58, 52, 255), (152, 34, 34, 255), (106, 22, 26, 255), (68, 14, 18, 255))
    CURSE = ((204, 142, 236, 220), (152, 84, 192, 200), (104, 48, 142, 180), (66, 26, 98, 160))
    BLADE = ((244, 248, 255, 255), (196, 206, 222, 255), (138, 148, 168, 255), (86, 94, 112, 255))
    LIT_OUT = (84, 68, 88, 255)
    DRK_OUT = (22, 18, 24, 255)

    bx, by = 0, 0
    cape_wave = 0.0
    aura_phase = 0.0
    sword_mode = "idle"
    slash = False
    flash = 0.0

    if anim == "idle_breathe":
        phase = (frame / 6.0) * 2 * math.pi
        by = int(round(math.sin(phase) * 1.6))
        cape_wave = math.sin(phase - 0.7) * 3.5
        aura_phase = phase
    elif anim == "attack":
        bx = [2, 5, 6, -8, -5, -2][frame]
        by = [1, -1, -2, 1, 1, 0][frame]
        cape_wave = [-2, -5, -6, 7, 5, 1][frame]
        sword_mode = ["ready", "raise", "peak", "strike", "follow", "recover"][frame]
        slash = (frame in (3, 4))
        aura_phase = frame * 1.1
    elif anim == "hit":
        bx = [5, 7, 3, 0][frame]
        by = [-1, 0, 1, 0][frame]
        cape_wave = [-5, -4, -1, 0][frame]
        flash = [0.7, 0.35, 0.1, 0.0][frame]
        aura_phase = frame * 1.5

    ox, oy = 44 + bx, 45 + by

    # Rising dark-purple curse aura wisps behind armor
    for i in range(4):
        ang = aura_phase + i * 1.57
        wx = ox + 10 - i * 6 + math.sin(ang) * 3
        wy = oy - 16 - (i % 2) * 5 - ((frame * 2 + i * 3) % 8)
        c.ellipse(wx, wy, 3.0, 4.2, CURSE[1])
        c.set(wx, wy - 2, CURSE[0])

    # Tattered vermilion cape flowing right
    c.poly([(ox + 6, oy - 10), (ox + 22 + cape_wave * 0.5, oy - 2),
            (ox + 25 + cape_wave, oy + 16), (ox + 16 + cape_wave * 0.7, oy + 19),
            (ox + 8, oy + 12)], None, ramp=CAPE)

    # Heavy armored greaves & legs (planted firmly at y=69)
    c.poly([(ox + 2, oy + 10), (ox + 12, oy + 10), (ox + 14, 68), (ox + 5, 68)], None, ramp=ARMOR)
    c.poly([(ox - 12, oy + 10), (ox - 2, oy + 10), (ox - 5, 69), (ox - 14, 69)], None, ramp=ARMOR)
    c.line(ox - 13, 62, ox - 4, 62, GOLD[1])
    c.line(ox + 4, 62, ox + 13, 62, GOLD[1])

    # Kusazuri (lamellar waist skirt) with Rimpa-gold lacing
    c.poly([(ox - 14, oy + 5), (ox + 13, oy + 5), (ox + 16, oy + 16), (ox - 16, oy + 16)], None, ramp=ARMOR)
    for dy in (8, 12, 15):
        c.line(ox - 14, oy + dy, ox + 14, oy + dy, GOLD[1])

    # Armored torso (Do) — broader imposing silhouette
    c.poly([(ox - 14, oy - 11), (ox + 12, oy - 11), (ox + 13, oy + 6), (ox - 13, oy + 6)], None, ramp=ARMOR)
    # Gold chest crest & diagonal vermilion cords
    c.line(ox - 10, oy - 5, ox + 10, oy - 5, GOLD[1])
    c.line(ox - 10, oy, ox + 10, oy, GOLD[1])
    c.ellipse(ox - 2, oy - 7, 3.0, 2.6, None, ramp=GOLD)

    # Large layered shoulder pauldrons (Sode)
    c.poly([(ox + 8, oy - 12), (ox + 18, oy - 9), (ox + 19, oy + 1), (ox + 9, oy + 2)], None, ramp=ARMOR)
    c.line(ox + 9, oy - 6, ox + 18, oy - 5, GOLD[1])
    c.line(ox + 9, oy - 2, ox + 18, oy - 1, GOLD[1])

    # Kabuto Helmet (facing strictly LEFT!)
    hx, hy = ox - 3, oy - 19
    # Neck guard (Shikoro)
    c.poly([(hx - 7, hy + 2), (hx + 11, hy + 1), (hx + 13, hy + 9), (hx - 6, hy + 8)], None, ramp=ARMOR)
    c.line(hx - 6, hy + 6, hx + 12, hy + 6, GOLD[1])
    # Helmet dome
    c.ellipse(hx, hy, 9.5, 8.2, None, ramp=ARMOR)
    # Menpo face mask & shadowed visor slit looking strictly LEFT
    c.rect(hx - 9, hy - 2, hx - 2, hy + 4, (20, 14, 22, 255))
    # Glowing crimson eye inside visor anchored at FAR LEFT staring at player slimes!
    c.rect(hx - 8, hy - 1, hx - 6, hy, (255, 68, 58, 255))
    c.set(hx - 8, hy - 1, (255, 232, 180, 255))
    # Gold crescent maedate (left horn intact, right horn battle-broken!)
    c.quad_curve((hx - 6, hy - 5), (hx - 13, hy - 12), (hx - 9, hy - 20), None, 2.2, 0.9, ramp=GOLD)
    c.quad_curve((hx - 2, hy - 6), (hx + 4, hy - 11), (hx + 6, hy - 14), None, 2.0, 1.3, ramp=GOLD)  # broken horn

    # Katana & front armored arm
    if sword_mode in ("idle", "ready", "recover"):
        # Held diagonally ready pointing down-left
        c.ellipse(ox - 12, oy - 3, 4.2, 4.0, None, ramp=ARMOR)
        c.line(ox - 14, oy + 2, ox - 32, oy - 12, BLADE[1], r=1.2)
        c.line(ox - 15, oy + 1, ox - 32, oy - 13, BLADE[0], r=0.6)
        c.ellipse(ox - 13, oy + 2, 2.2, 2.2, GOLD[1])  # tsuba
        c.line(ox - 12, oy + 3, ox - 7, oy + 7, CAPE[1], r=1.1)  # hilt
    elif sword_mode in ("raise", "peak"):
        # Raised high above head for iaido/overhead cleave
        c.ellipse(ox - 9, oy - 12, 4.2, 4.0, None, ramp=ARMOR)
        c.line(ox - 8, oy - 15, ox + 14, oy - 32, BLADE[1], r=1.3)
        c.line(ox - 8, oy - 16, ox + 14, oy - 33, BLADE[0], r=0.6)
        c.ellipse(ox - 8, oy - 15, 2.3, 2.3, GOLD[1])
    elif sword_mode in ("strike", "follow"):
        # Swept forward-left low cleave!
        c.ellipse(ox - 16, oy + 2, 4.2, 4.0, None, ramp=ARMOR)
        c.line(ox - 18, oy + 4, ox - 38, oy + 14, BLADE[1], r=1.4)
        c.line(ox - 18, oy + 3, ox - 38, oy + 13, BLADE[0], r=0.6)
        c.ellipse(ox - 17, oy + 4, 2.3, 2.3, GOLD[1])

    c.add_outline(LIT_OUT, DRK_OUT, 1)

    if slash:
        draw_ink_slash_arc(c, 26, 42, 22, 24, 115, 260, core_col=(230, 180, 34, 255), petal_col=(204, 142, 236, 255))
    if flash > 0:
        c.apply_hit_flash(flash)

    return add_ground_shadow(c, 43 + bx // 2, 70, 20, 4.2).to_image()


# ============================================================
# Build All 6 Enemies + Sheets + 4x Preview GIFs + Master Sheet
# ============================================================
ENEMIES = [
    ("e01_wither_oni", "枯櫻小鬼", "64×64｜前期迷宮", 64, render_e01_wither_oni),
    ("e02_ink_fox", "墨尾妖狐", "64×64｜水墨敏捷型", 64, render_e02_ink_fox),
    ("e03_lantern_spirit", "殘燈靈", "64×64｜飄浮靈火型", 64, render_e03_lantern_spirit),
    ("e04_moss_kappa", "苔甲河童", "64×64｜重甲水彈型", 64, render_e04_moss_kappa),
    ("e05_paper_crow", "紙羽烏天狗雛", "64×64｜空中摺紙型", 64, render_e05_paper_crow),
    ("e06_cursed_samurai_boss", "枯甲武者", "80×80｜首章小Boss", 80, render_e06_cursed_samurai_boss),
]


def save_strip(frames, path):
    w, h = frames[0].size
    strip = Image.new("RGBA", (w * len(frames), h), (0, 0, 0, 0))
    for i, fr in enumerate(frames):
        strip.paste(fr, (i * w, 0))
    strip.save(path)


def save_preview_gif(idle_f, atk_f, hit_f, path, scale=4):
    # Sequence: idle x2 -> attack -> idle x1 -> hit
    seq = idle_f + idle_f + atk_f + idle_f[:4] + hit_f
    durations = (
        [130] * 6 + [130] * 6
        + [110, 120, 110, 95, 110, 120]
        + [130] * 4
        + [90, 110, 110, 130]
    )
    w, h = idle_f[0].size
    sw, sh = w * scale, h * scale
    bg_col = (242, 236, 224, 255)  # Washi cream so preview GIF looks crisp everywhere
    gif_frames = []
    for fr in seq:
        bg = Image.new("RGBA", (sw, sh), bg_col)
        up = fr.resize((sw, sh), Image.Resampling.NEAREST)
        bg.alpha_composite(up)
        gif_frames.append(bg.convert("P", palette=Image.Palette.ADAPTIVE, colors=255))
    gif_frames[0].save(
        path,
        save_all=True,
        append_images=gif_frames[1:],
        duration=durations,
        loop=0,
        optimize=False,
    )


def build_all():
    manifest = []
    all_frames = {}

    for eid, name_zh, tag, sz, fn in ENEMIES:
        edir = os.path.join(OUT_DIR, eid)
        os.makedirs(edir, exist_ok=True)
        idle_f = [fn("idle_breathe", i) for i in range(6)]
        atk_f = [fn("attack", i) for i in range(6)]
        hit_f = [fn("hit", i) for i in range(4)]

        save_strip(idle_f, os.path.join(edir, f"{eid}_idle_breathe_6f.png"))
        save_strip(atk_f, os.path.join(edir, f"{eid}_attack_6f.png"))
        save_strip(hit_f, os.path.join(edir, f"{eid}_hit_4f.png"))
        save_preview_gif(idle_f, atk_f, hit_f, os.path.join(edir, f"{eid}_preview_4x.gif"), scale=4)

        all_frames[eid] = (idle_f, atk_f, hit_f)
        manifest.append({
            "id": eid,
            "name_zh": name_zh,
            "grid": f"{sz}x{sz}",
            "facing": "left_toward_party",
            "eye_direction": "strictly_left_never_camera",
            "animations": {
                "idle_breathe": {"frames": 6, "file": f"{eid}/{eid}_idle_breathe_6f.png"},
                "attack": {"frames": 6, "file": f"{eid}/{eid}_attack_6f.png"},
                "hit": {"frames": 4, "file": f"{eid}/{eid}_hit_4f.png"},
            },
            "preview_gif_4x": f"{eid}/{eid}_preview_4x.gif",
        })

    with open(os.path.join(OUT_DIR, "enemies_v1_manifest.json"), "w", encoding="utf-8") as f:
        json.dump(manifest, f, ensure_ascii=False, indent=2)

    # ============================================================
    # Build Master Verification Sheet: battle_enemies_v1_sheet.png
    # ============================================================
    W, H = 1780, 2120
    sheet = Image.new("RGBA", (W, H), (242, 236, 224, 255))  # Washi Cream #F2ECE0
    dr = ImageDraw.Draw(sheet)

    # Subtle washi border & Rimpa gold frame
    dr.rectangle([18, 18, W - 19, H - 19], outline=(74, 53, 59, 255), width=4)
    dr.rectangle([26, 26, W - 27, H - 27], outline=(230, 180, 34, 255), width=2)

    # Header bar (Sumi Ink Black #1C1819 + Rimpa Gold)
    dr.rectangle([36, 36, W - 37, 132], fill=(28, 24, 25, 255))
    dr.rectangle([36, 128, W - 37, 132], fill=(230, 180, 34, 255))

    f_title = ImageFont.truetype(FONT_SERIF, 38)
    f_sub = ImageFont.truetype(FONT_REG, 20)
    f_name = ImageFont.truetype(FONT_BOLD, 26)
    f_lbl = ImageFont.truetype(FONT_BOLD, 18)
    f_small = ImageFont.truetype(FONT_REG, 16)

    dr.text((64, 48), "《帶著我的DNA前進吧》首發動態像素戰鬥敵人總覽（v1・6隻）", font=f_title, fill=(242, 236, 224, 255))
    dr.text((64, 98), "原生像素網格（64×64 / Boss 80×80）4x Nearest-Neighbor 放大｜嚴格朝左盯著我方史萊姆｜動態呼吸 × 攻擊 × 受擊", font=f_sub, fill=(230, 180, 34, 255))

    col_headers = ["待機呼吸（起）", "待機呼吸（峰）", "攻擊前搖", "攻擊揮擊／發射", "受擊反饋"]
    col_x = [340, 620, 900, 1180, 1460]

    # Column header band
    dr.rectangle([36, 146, W - 37, 188], fill=(221, 210, 188, 255))
    dr.text((64, 155), "敵人編號／規格", font=f_lbl, fill=(28, 24, 25, 255))
    for cx, ch in zip(col_x, col_headers):
        dr.text((cx + 52, 155), ch, font=f_lbl, fill=(74, 53, 59, 255))

    row_y = 204
    row_h = 310
    for idx, (eid, name_zh, tag, sz, _) in enumerate(ENEMIES):
        y0 = row_y + idx * row_h
        bg = (248, 244, 236, 255) if idx % 2 == 0 else (238, 231, 216, 255)
        dr.rectangle([36, y0, W - 37, y0 + row_h - 10], fill=bg, outline=(196, 184, 162, 255), width=2)

        # Left label card
        dr.rectangle([48, y0 + 16, 316, y0 + row_h - 26], fill=(28, 24, 25, 255), outline=(230, 180, 34, 255), width=2)
        dr.text((64, y0 + 36), f"#{idx+1:02d} {name_zh}", font=f_name, fill=(242, 236, 224, 255))
        dr.text((64, y0 + 78), eid, font=f_small, fill=(230, 180, 34, 255))
        dr.text((64, y0 + 108), tag, font=f_small, fill=(214, 204, 186, 255))
        dr.text((64, y0 + 146), "視線：嚴格朝左", font=f_lbl, fill=(244, 201, 212, 255))
        dr.text((64, y0 + 176), "幀數：呼6 / 攻6 / 擊4", font=f_small, fill=(196, 186, 172, 255))

        idle_f, atk_f, hit_f = all_frames[eid]
        # Keyframes: idle[0], idle[2], atk[1], atk[3], hit[0]
        kfs = [idle_f[0], idle_f[2], atk_f[1], atk_f[3], hit_f[0]]
        scale = 4 if sz == 64 else 3
        for cx, kf in zip(col_x, kfs):
            # Subtle box per frame
            box_w, box_h = 260, 260
            dr.rectangle([cx, y0 + 20, cx + box_w, y0 + 20 + box_h], fill=(232, 224, 208, 255), outline=(182, 168, 144, 255), width=1)
            up = kf.resize((sz * scale, sz * scale), Image.Resampling.NEAREST)
            px = cx + (box_w - up.width) // 2
            py = y0 + 20 + (box_h - up.height) // 2
            sheet.alpha_composite(up, (px, py))

    out_sheet = os.path.join(OUT_DIR, "battle_enemies_v1_sheet.png")
    sheet.save(out_sheet)
    print("DONE! Saved master sheet:", out_sheet)


if __name__ == "__main__":
    build_all()
