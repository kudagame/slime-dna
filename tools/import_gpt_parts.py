#!/usr/bin/env python3
"""Import GPT-drawn weapon parts / hit FX into assets/weapon_fx/gpt_parts/.

Usage:
  python3 tools/import_gpt_parts.py <folder-or-files...> [--out DIR] [--dry-run]
                                   [--preview PNG] [--compare PNG] [--pixel N]

Input files may be any size, with a transparent, white, or flat magenta (#FF00FF)
background. Names are matched to the 10 part names by the file stem
(fist_front.png, fist_front_gpt.png, "3 claw_upper.png" ...). A file whose stem
contains "claw_pair" is one image holding both claw pieces: it is split into
claw_upper and claw_lower. If the stem has no part name, a leading number 1..10
in the GPT batch order is used:
  1 fist_front  2 fist_back  3 claw_upper  4 claw_lower  5 fx_slash
  6 fx_blunt    7 fx_claw    8 fx_pierce   9 fx_blast   10 fx_gust

Pipeline per part:
  1. background: transparent pixels, plus white / magenta regions connected to
     the image edge (flood from edges), become transparent. The dark outline stays.
  2. orientation: fists that point up (taller than wide) are rotated 90 degrees
     clockwise so the knuckles point right. In a claw pair the right piece
     (claws up-right) becomes claw_upper; the left piece (claws up-left) is
     rotated 180 degrees so its claws point down-right and becomes claw_lower.
  3. trim to the opaque bounds.
  4. if the source is enlarged pixel art (detected block size), reduce it to its
     native pixel grid first; otherwise area-average straight to the target.
  5. area-average downscale to the target size, snap colours to a small palette
     taken from the source, harden alpha, and rebuild a 1 px dark outline.
  6. write <name>.png.
"""
import argparse
import re
import sys
from pathlib import Path

import numpy as np
from PIL import Image
from scipy import ndimage

ROOT = Path(__file__).resolve().parent.parent
DEFAULT_OUT = ROOT / "assets" / "weapon_fx" / "gpt_parts"

ORDER = ["fist_front", "fist_back", "claw_upper", "claw_lower", "fx_slash",
         "fx_blunt", "fx_claw", "fx_pierce", "fx_blast", "fx_gust"]

# Target size rule: ("h", n) = height n; ("long", n) = longer side n.
TARGETS = {
    "fist_front": ("h", 18),
    "fist_back": ("h", 18),
    "claw_upper": ("long", 38),
    "claw_lower": ("long", 38),
    "fx_slash": ("long", 48),
    "fx_blunt": ("long", 48),
    "fx_claw": ("long", 48),
    "fx_pierce": ("long", 34),
    "fx_blast": ("long", 62),
    "fx_gust": ("long", 48),
}

PALETTE_SIZE = {
    "fist_front": 12, "fist_back": 12, "claw_upper": 16, "claw_lower": 16,
}


def match_name(path: Path):
    stem = path.stem.lower()
    norm = re.sub(r"[^a-z0-9]+", "_", stem)
    if "claw_pair" in norm:
        return "claw_pair"
    for name in sorted(ORDER, key=len, reverse=True):
        if name in norm:
            return name
    m = re.match(r"^\s*(\d{1,2})\b", stem)
    if m:
        i = int(m.group(1))
        if 1 <= i <= len(ORDER):
            return ORDER[i - 1]
    return None


def remove_background(im: Image.Image) -> np.ndarray:
    a = np.asarray(im.convert("RGBA")).astype(int)
    rgb, al = a[..., :3], a[..., 3]
    white = (rgb.min(2) >= 225) & ((rgb.max(2) - rgb.min(2)) <= 28)
    magenta = (np.abs(rgb - [255, 0, 255]).sum(2) < 120)
    cand = (al < 128) | white | magenta
    lab, _ = ndimage.label(cand)
    edge = set(np.unique(np.concatenate([lab[0], lab[-1], lab[:, 0], lab[:, -1]])).tolist()) - {0}
    bg = np.isin(lab, list(edge)) | (al < 128)
    out = a.copy()
    out[bg] = 0
    return out


def trim(a: np.ndarray) -> np.ndarray:
    ys, xs = np.where(a[..., 3] > 128)
    if len(xs) == 0:
        raise ValueError("image is empty after background removal")
    return a[ys.min():ys.max() + 1, xs.min():xs.max() + 1]


def rot(a: np.ndarray, k: int) -> np.ndarray:
    """k quarter turns counter-clockwise (numpy)."""
    return np.rot90(a, k)


def split_claw_pair(a: np.ndarray):
    lab, k = ndimage.label(a[..., 3] > 128)
    comps = []
    for i in range(1, k + 1):
        ys, xs = np.where(lab == i)
        if len(xs) < 0.002 * a.shape[0] * a.shape[1]:
            continue
        sub = a[ys.min():ys.max() + 1, xs.min():xs.max() + 1].copy()
        sub[lab[ys.min():ys.max() + 1, xs.min():xs.max() + 1] != i] = 0
        comps.append((xs.min(), sub))
    comps.sort(key=lambda t: t[0])
    if len(comps) != 2:
        raise ValueError(f"claw pair: expected 2 pieces, found {len(comps)}")
    left, right = comps[0][1], comps[1][1]
    return {"claw_upper": right, "claw_lower": rot(left, 2)}


def detect_pixel_size(a: np.ndarray):
    """Return source pixels per art pixel if the image is enlarged pixel art, else None."""
    m = a[..., 3] > 128
    if m.sum() < 2000:
        return None
    lum = a[..., :3].astype(float).mean(2)
    inner = ndimage.binary_erosion(m, iterations=3)
    gx = np.zeros(m.shape); gx[:, 1:] = np.abs(np.diff(lum, axis=1)); gx *= inner
    gy = np.zeros(m.shape); gy[1:, :] = np.abs(np.diff(lum, axis=0)); gy *= inner
    best = []
    for p in np.arange(3.0, 20.0, 0.05):
        score = 0.0
        for g, axis in ((gx, 1), (gy, 0)):
            prof = g.sum(1 - axis)
            if prof.sum() <= 0:
                continue
            idx = np.arange(len(prof))
            top = 0.0
            for off in np.arange(0, p, p / 12):
                d = np.abs(((idx - off + p / 2) % p) - p / 2)
                w = np.exp(-(d ** 2) / (2 * (p * 0.08) ** 2))
                top = max(top, (prof * w).sum() / prof.sum() / w.mean())
            score += top
        best.append((score, p))
    best.sort(reverse=True)
    score, p = best[0]
    # enlarged pixel art shows clear periodic edges; smooth art does not
    if p >= 3.5 and score > 2.3:
        return float(p)
    return None


def area_resize(a: np.ndarray, tw: int, th: int):
    arr = a.astype(float)
    al = arr[..., 3:4] / 255.0
    pm = np.concatenate([arr[..., :3] * al, arr[..., 3:4]], 2)
    im = Image.fromarray(np.clip(pm + 0.5, 0, 255).astype(np.uint8), "RGBA")
    flt = Image.BOX if (tw <= a.shape[1] and th <= a.shape[0]) else Image.NEAREST
    s = np.asarray(im.resize((max(1, tw), max(1, th)), flt)).astype(float)
    fr = s[..., 3:4] / 255.0
    rgb = np.clip(np.where(fr > 0.004, s[..., :3] / np.maximum(fr, 1e-4), 0), 0, 255)
    return rgb, fr[..., 0]


def kmeans(px, k, iters=40):
    rng = np.random.default_rng(3)
    k = min(k, len(np.unique(px, axis=0)))
    c = px[rng.choice(len(px), k, replace=False)].astype(float)
    for _ in range(iters):
        lab = ((px[:, None, :] - c[None]) ** 2).sum(2).argmin(1)
        for i in range(k):
            if (lab == i).any():
                c[i] = px[lab == i].mean(0)
    return c


def snap_palette(rgb, mask, k):
    px = rgb[mask]
    if len(px) == 0:
        return rgb
    pal = kmeans(px.astype(float), k)
    idx = ((rgb[..., None, :] - pal[None, None]) ** 2).sum(3).argmin(2)
    return pal[idx]


def outline_colour(a):
    m = a[..., 3] > 128
    edge = m & ~ndimage.binary_erosion(m)
    px = a[..., :3][edge]
    if len(px) == 0:
        return np.array([20, 12, 22])
    lum = px.mean(1)
    dark = px[lum <= np.percentile(lum, 35)]
    return np.median(dark, axis=0)


def rebuild_outline(rgb, mask, colour):
    """Make sure the outer 1 px ring of the sprite is the dark outline colour."""
    m = mask.copy()
    inner = ndimage.binary_erosion(m, border_value=0)
    ring = m & ~inner
    lum = rgb.mean(2)
    # only darken ring pixels that are not already dark (outline gaps from resampling)
    fix = ring & (lum > colour.mean() + 28)
    rgb = rgb.copy()
    rgb[fix] = colour
    return rgb


def target_size(name, w, h):
    mode, n = TARGETS[name]
    s = n / h if mode == "h" else n / max(w, h)
    return max(1, round(w * s)), max(1, round(h * s))


def process_part(name, a, pixel=None):
    a = trim(a)
    if name in ("fist_front", "fist_back") and a.shape[0] > a.shape[1] * 1.05:
        a = trim(rot(a, -1))  # 90 degrees clockwise
    ocol = outline_colour(a)
    p = pixel if pixel else detect_pixel_size(a)
    if p and p >= 3.5:
        h, w = a.shape[:2]
        rgb, fr = area_resize(a, round(w / p), round(h / p))
        nat = np.concatenate([rgb, ((fr >= 0.5) * 255)[..., None]], 2).astype(int)
        a = trim(nat)
    tw, th = target_size(name, a.shape[1], a.shape[0])
    rgb, fr = area_resize(a, tw, th)
    mask = fr >= 0.45
    k = PALETTE_SIZE.get(name, 16)
    rgb = snap_palette(rgb, mask, k)
    rgb = rebuild_outline(rgb, mask, ocol)
    out = np.concatenate([rgb, (mask * 255)[..., None]], 2)
    out[~mask] = 0
    return Image.fromarray(np.clip(out + 0.5, 0, 255).astype(np.uint8), "RGBA"), p


def collect(inputs):
    files = []
    for p in inputs:
        p = Path(p)
        if p.is_dir():
            files += sorted(q for q in p.iterdir() if q.suffix.lower() in (".png", ".webp", ".jpg", ".jpeg"))
        elif p.is_file():
            files.append(p)
        else:
            print(f"not found: {p}", file=sys.stderr)
    return files


def on_bg(im, colour=(255, 255, 255, 255)):
    bg = Image.new("RGBA", im.size, colour)
    bg.alpha_composite(im.convert("RGBA"))
    return bg


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("inputs", nargs="+", help="folder or image files from GPT")
    ap.add_argument("--out", default=str(DEFAULT_OUT))
    ap.add_argument("--dry-run", action="store_true", help="process but do not write")
    ap.add_argument("--preview", help="write a 4x contact sheet of the results")
    ap.add_argument("--compare", help="write a comparison sheet: source, result 1x, result 4x")
    ap.add_argument("--pixel", type=float, default=None, help="force source pixels per art pixel")
    args = ap.parse_args()

    out_dir = Path(args.out)
    results, sources = {}, {}
    for f in collect(args.inputs):
        name = match_name(f)
        if not name:
            print(f"skip (no matching part name): {f.name}")
            continue
        a = remove_background(Image.open(f))
        if name == "claw_pair":
            pieces = split_claw_pair(a)
        else:
            pieces = {name: a}
        for pname, pa in pieces.items():
            res, p = process_part(pname, pa, args.pixel)
            results[pname] = res
            sources[pname] = (f, trim(pa))
            grid = f"native grid {p:.2f}px" if p else "no grid"
            print(f"{f.name} -> {pname}.png  {pa.shape[1]}x{pa.shape[0]} -> {res.width}x{res.height}  ({grid})")
            if not args.dry_run:
                out_dir.mkdir(parents=True, exist_ok=True)
                res.save(out_dir / f"{pname}.png")

    missing = [n for n in ORDER if n not in results]
    if missing:
        print("not imported (kept existing file): " + ", ".join(missing))

    if args.preview and results:
        S = 4
        ims = [results[n] for n in ORDER if n in results]
        W = sum(im.width * S + 12 for im in ims)
        H = max(im.height for im in ims) * S + 12
        sheet = Image.new("RGBA", (W, H), (70, 74, 82, 255))
        x = 6
        for im in ims:
            sheet.alpha_composite(im.resize((im.width * S, im.height * S), Image.NEAREST), (x, 6))
            x += im.width * S + 12
        sheet.save(args.preview)
        print("preview:", args.preview)

    if args.compare and results:
        rows = []
        for n in ORDER:
            if n not in results:
                continue
            src = on_bg(Image.fromarray(sources[n][1].astype(np.uint8), "RGBA"))
            sh = 150
            src = src.resize((max(1, round(src.width * sh / src.height)), sh), Image.LANCZOS)
            r = results[n]
            rows.append((src, on_bg(r, (150, 150, 150, 255)),
                         on_bg(r.resize((r.width * 4, r.height * 4), Image.NEAREST), (150, 150, 150, 255))))
        W = max(sum(c.width for c in row) + 40 for row in rows)
        H = sum(max(c.height for c in row) + 12 for row in rows) + 12
        sheet = Image.new("RGBA", (W, H), (40, 40, 46, 255))
        y = 12
        for row in rows:
            x = 10
            rh = max(c.height for c in row)
            for c in row:
                sheet.paste(c, (x, y + (rh - c.height) // 2))
                x += c.width + 10
            y += rh + 12
        sheet.save(args.compare)
        print("compare:", args.compare)


if __name__ == "__main__":
    main()
