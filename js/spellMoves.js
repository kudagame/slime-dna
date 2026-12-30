// 術（施法）與併せ（合體術）專用動作與像素特效。
// 原作《俺の屍を越えてゆけ2》：施術者留在我方位置詠唱，效果出現在目標身上並顯示術名；
// 併せ由起點者開始，參加者依序加入（2人4倍、3人6倍、4人8倍），起點者回合再一起放出。
// 武器收放規則：施法／併せ全程不顯示武器。

const ELEMENT_PAL = {
  "火": { core: "#fff1b0", main: "#ff8a1f", dark: "#c8281c", deep: "#6e1410", glow: "#ffd24a" },
  "水": { core: "#e8fbff", main: "#4fb3ff", dark: "#1f5fb8", deep: "#123a78", glow: "#9fe0ff" },
  "風": { core: "#ffffff", main: "#c9f5dc", dark: "#5fc79a", deep: "#2d7a5c", glow: "#eafff4" },
  "土": { core: "#f3dfb0", main: "#c89a55", dark: "#8a6232", deep: "#4e3518", glow: "#e8c98a" },
};
const HEAL_PAL = { core: "#f2ffff", main: "#7fe3ff", dark: "#2f9fd6", deep: "#1b5f8a", glow: "#c8f6ff" };
const BUFF_PAL = { core: "#fffbe0", main: "#ffd24a", dark: "#e08a1e", deep: "#8a4e10", glow: "#fff1a8" };
const DEBUFF_PAL = { core: "#f0dcff", main: "#b070e8", dark: "#6e3aa8", deep: "#3a1c60", glow: "#d8b0ff" };
const COMBO_PAL = { core: "#ffffff", main: "#d8f0ff", dark: "#7fb8ff", deep: "#3a6fc0", glow: "#ffffff" };

function palFor(spell) {
  if (!spell) return ELEMENT_PAL["火"];
  if (spell.category === "heal" || spell.category === "revive" || spell.curesStatus) return HEAL_PAL;
  if (spell.category === "buff") return BUFF_PAL;
  if (spell.category === "debuff") return DEBUFF_PAL;
  return ELEMENT_PAL[spell.element] || ELEMENT_PAL["火"];
}

function kindOf(spell) {
  if (!spell) return "attack";
  if (spell.category === "heal" || spell.category === "revive" || spell.curesStatus) return "heal";
  if (spell.category === "buff") return "buff";
  if (spell.category === "debuff") return "debuff";
  return "attack";
}

function snap(v, px) { return Math.round(v / px) * px; }

function rect(ctx, x, y, w, h, color, px) {
  ctx.fillStyle = color;
  ctx.fillRect(snap(x, px), snap(y, px), Math.max(px, snap(w, px)), Math.max(px, snap(h, px)));
}

// 像素圓（逐列填滿，保持整數格）
function disc(ctx, cx, cy, r, color, px) {
  if (r <= 0) return;
  ctx.fillStyle = color;
  const rows = Math.max(1, Math.round(r / px));
  for (let i = -rows; i <= rows; i++) {
    const yy = i * px;
    const half = Math.sqrt(Math.max(0, r * r - yy * yy));
    const hw = Math.round(half / px) * px;
    if (hw <= 0) continue;
    ctx.fillRect(snap(cx - hw, px), snap(cy + yy, px), hw * 2, px);
  }
}

// 像素橢圓環
function ring(ctx, cx, cy, rx, ry, thick, color, px) {
  if (rx <= 0 || ry <= 0) return;
  ctx.fillStyle = color;
  const steps = Math.max(16, Math.round((rx + ry) / px) * 2);
  for (let i = 0; i < steps; i++) {
    const a = (i / steps) * Math.PI * 2;
    for (let t = 0; t < thick; t += px) {
      ctx.fillRect(snap(cx + Math.cos(a) * (rx - t), px), snap(cy + Math.sin(a) * (ry - t * 0.4), px), px, px);
    }
  }
}

function ensure(be) {
  if (!be.spellFx) be.spellFx = { seqs: [], lastTick: -1, released: [] };
  return be.spellFx;
}

function bodySize(be) {
  return be.portrait ? 176 : (be.tallStage ? 150 : 112);
}

/**
 * 單發術：聚氣 → 蓄力 → 朝目標放出 → 回復。
 * targets: 效果出現的對象（敵人或我方）。
 */
export function startSpellCast(be, ally, spell, targets, onRelease) {
  const fx = ensure(be);
  ally.weaponFx = null;
  fx.seqs.push({
    mode: "cast",
    spell,
    casters: [ally],
    targets: (targets || []).filter(Boolean),
    frame: 0,
    releaseAt: 34,
    endAt: 78,
    released: false,
    onRelease,
    parts: [],
  });
}

/** 併せ起手／加入：短促的詠唱動作，之後保留詠唱光柱。 */
export function startComboJoin(be, ally, spell, chanters) {
  const fx = ensure(be);
  ally.weaponFx = null;
  fx.seqs.push({
    mode: "join",
    spell,
    casters: [ally],
    group: (chanters || []).slice(),
    targets: [],
    frame: 0,
    releaseAt: 9999,
    endAt: 30,
    released: true,
    parts: [],
  });
}

/**
 * 併せ發動：參加者依加入順序逐一做詠唱節拍，彼此以能量線相連，最後一起放出大型合體效果。
 */
export function startComboUnleash(be, chanters, spell, targets, onRelease) {
  const fx = ensure(be);
  const list = chanters.slice();
  for (const a of list) a.weaponFx = null;
  const beat = 14;
  const releaseAt = 8 + list.length * beat + 10;
  fx.seqs.push({
    mode: "combo",
    spell,
    casters: list,
    targets: (targets || []).filter(Boolean),
    frame: 0,
    beat,
    releaseAt,
    endAt: releaseAt + 52,
    released: false,
    onRelease,
    parts: [],
  });
  return releaseAt;
}

function poseCast(seq, a, f) {
  // 聚氣：身體下壓蓄力、微微後仰；放出：向前上方伸展；回復：回到原狀
  let ox = 0, oy = 0, sx = 1, sy = 1;
  if (f < 10) {
    const t = f / 10;
    sx = 1 + 0.06 * t; sy = 1 - 0.08 * t;
  } else if (f < 30) {
    const t = (f - 10) / 20;
    const bob = Math.sin(f * 0.55) * 0.02;
    sx = 1.06 + 0.06 * t + bob; sy = 0.92 - 0.08 * t - bob;
    oy = 2 * t;
  } else if (f < 36) {
    const t = (f - 30) / 6;
    sx = 1.12 - 0.26 * t; sy = 0.84 + 0.34 * t;
    oy = 2 - 8 * t;
    ox = 6 * t;
  } else if (f < 52) {
    const t = (f - 36) / 16;
    sx = 0.86 + 0.1 * t; sy = 1.18 - 0.12 * t;
    oy = -6 + 3 * t;
    ox = 6 + 4 * Math.sin(t * Math.PI);
  } else {
    const t = Math.min(1, (f - 52) / 18);
    sx = 0.96 + 0.04 * t; sy = 1.06 - 0.06 * t;
    oy = -3 * (1 - t);
    ox = 6 * (1 - t);
  }
  return { ox, oy, sx, sy };
}

function poseJoin(f) {
  let sx = 1, sy = 1, oy = 0;
  if (f < 8) { const t = f / 8; sy = 1 - 0.12 * t; sx = 1 + 0.1 * t; }
  else if (f < 16) { const t = (f - 8) / 8; sy = 0.88 + 0.26 * t; sx = 1.1 - 0.2 * t; oy = -10 * Math.sin(t * Math.PI * 0.5); }
  else { const t = Math.min(1, (f - 16) / 12); sy = 1.14 - 0.14 * t; sx = 0.9 + 0.1 * t; oy = -10 * (1 - t) * 0.3; }
  return { ox: 0, oy, sx, sy };
}

function poseCombo(seq, idx, f) {
  const start = 8 + idx * seq.beat;
  if (f < seq.releaseAt) {
    if (f < start) {
      // 等待輪到自己：輕微呼吸
      const b = Math.sin(f * 0.25 + idx) * 0.015;
      return { ox: 0, oy: 0, sx: 1 + b, sy: 1 - b };
    }
    const lf = f - start;
    if (lf < seq.beat) return poseJoin(lf * (28 / seq.beat) * 0.6);
    // 詠唱維持：身體微微拉長、上下浮動
    const b = Math.sin(f * 0.3 + idx) * 0.03;
    return { ox: 0, oy: -3, sx: 0.96 + b, sy: 1.06 - b };
  }
  const rf = f - seq.releaseAt;
  if (rf < 6) { const t = rf / 6; return { ox: 8 * t, oy: -8 * t, sx: 0.9, sy: 1.16 }; }
  if (rf < 30) { const t = (rf - 6) / 24; return { ox: 8, oy: -8 + 2 * t, sx: 0.92, sy: 1.12 }; }
  const t = Math.min(1, (rf - 30) / 20);
  return { ox: 8 * (1 - t), oy: -6 * (1 - t), sx: 0.92 + 0.08 * t, sy: 1.12 - 0.12 * t };
}

function advance(be) {
  const fx = be.spellFx;
  if (!fx) return;
  if (fx.lastTick === be.tick) return;
  fx.lastTick = be.tick;
  for (const seq of fx.seqs) {
    seq.frame++;
    if (!seq.released && seq.frame >= seq.releaseAt) {
      seq.released = true;
      if (seq.mode === "combo" || seq.mode === "cast") {
        be.shakeMs = Math.max(be.shakeMs || 0, seq.mode === "combo" ? 260 + seq.casters.length * 60 : 160);
        be.hitStopFrames = Math.max(be.hitStopFrames || 0, seq.mode === "combo" ? 4 : 3);
      }
      if (typeof seq.onRelease === "function") {
        try { seq.onRelease(); } catch (e) { console.warn("[spellFx] release failed", e); }
      }
    }
  }
  for (const a of be.state?.allies || []) {
    if (a.spellSeq && a.spellSeq.frame >= a.spellSeq.endAt) a.spellSeq = null;
  }
  fx.seqs = fx.seqs.filter(s => s.frame < s.endAt + 2);
}

function activeSeqFor(be, a) {
  const fx = be.spellFx;
  if (!fx) return null;
  let best = null;
  for (const s of fx.seqs) {
    if (s.frame >= s.endAt) continue;
    if (s.casters.includes(a)) best = s;
  }
  return best;
}

/** 在繪製我方史萊姆前呼叫：推進時間軸並回傳此史萊姆的身體姿勢（沒有則 null）。 */
export function spellPoseFor(be, a) {
  if (!be.spellFx) return null;
  advance(be);
  const seq = activeSeqFor(be, a);
  if (!seq) return null;
  const f = seq.frame;
  if (seq.mode === "cast") return poseCast(seq, a, f);
  if (seq.mode === "join") return poseJoin(f);
  return poseCombo(seq, seq.casters.indexOf(a), f);
}

function drawChargeOrb(ctx, x, y, r, pal, px, f) {
  disc(ctx, x, y, r + px, pal.deep, px);
  disc(ctx, x, y, r, pal.dark, px);
  disc(ctx, x, y, r * 0.66, pal.main, px);
  disc(ctx, x - r * 0.2, y - r * 0.25, Math.max(px, r * 0.3), pal.core, px);
  // 周圍吸入的小光點
  for (let i = 0; i < 5; i++) {
    const a = f * 0.18 + (i * Math.PI * 2) / 5;
    const rr = r + px * 4 + ((f + i * 3) % 8) * px * 0.6;
    rect(ctx, x + Math.cos(a) * rr, y + Math.sin(a) * rr * 0.7, px, px, i % 2 ? pal.glow : pal.core, px);
  }
}

function drawPillar(ctx, x, baseY, h, w, pal, px, alpha, f) {
  ctx.save();
  ctx.globalAlpha = alpha;
  const top = baseY - h;
  // 外層
  for (let y = top; y < baseY; y += px) {
    const wob = Math.sin((y + f * 3) * 0.08) * px;
    const fade = (y - top) / Math.max(1, h);
    const ww = w * (0.75 + 0.25 * fade);
    rect(ctx, x - ww / 2 + wob, y, ww, px, pal.dark, px);
    rect(ctx, x - ww / 2 + ww * 0.22 + wob, y, ww * 0.56, px, pal.main, px);
    rect(ctx, x - px + wob, y, px * 2, px, pal.core, px);
  }
  ctx.restore();
}

function drawTargetEffect(ctx, seq, t, rf, pal, px, scale, drawSize) {
  const kind = kindOf(seq.spell);
  const el = seq.spell?.element;
  const cx = t.x, cy = t.y;
  const life = 40;
  if (rf < 0 || rf > life) return;
  const grow = Math.min(1, rf / 6);
  const fade = rf > life - 12 ? (life - rf) / 12 : 1;
  ctx.save();
  ctx.globalAlpha = Math.max(0, fade);
  if (kind === "heal") {
    // 藍色光環由腳下升起，光點上升
    const rr = drawSize * 0.42 * scale;
    ring(ctx, cx, cy + 4, rr, rr * 0.36, px * 2, pal.dark, px);
    ring(ctx, cx, cy + 4, rr * 0.8, rr * 0.28, px, pal.core, px);
    const rise = Math.min(1, rf / 26);
    for (let i = 0; i < 7; i++) {
      const yy = cy + 6 - rise * drawSize * 0.9 - i * px * 2 + ((rf * 2 + i * 7) % 10);
      const xx = cx + Math.sin(i * 1.7 + rf * 0.15) * rr * 0.7;
      if (yy < cy - drawSize) continue;
      rect(ctx, xx, yy, px * 2, px * 2, i % 2 ? pal.main : pal.core, px);
    }
    drawPillar(ctx, cx, cy + 4, drawSize * 0.95 * grow, drawSize * 0.5 * scale, pal, px, 0.35 * fade, rf);
  } else if (kind === "buff") {
    const rr = drawSize * 0.4 * scale;
    ring(ctx, cx, cy + 4, rr * grow, rr * 0.34 * grow, px * 2, pal.main, px);
    for (let i = 0; i < 4; i++) {
      const yy = cy - ((rf * 3 + i * 18) % Math.round(drawSize * 0.9));
      const xx = cx + (i - 1.5) * rr * 0.55;
      // 向上箭頭
      rect(ctx, xx, yy, px * 2, px * 4, pal.main, px);
      rect(ctx, xx - px * 2, yy, px * 6, px, pal.core, px);
      rect(ctx, xx - px, yy - px, px * 4, px, pal.glow, px);
    }
  } else if (kind === "debuff") {
    const rr = drawSize * 0.46 * scale * grow;
    for (let i = 0; i < 9; i++) {
      const a = i * 0.9 + rf * 0.08;
      const xx = cx + Math.cos(a) * rr;
      const yy = cy - drawSize * 0.35 + Math.sin(a * 1.3) * rr * 0.45;
      disc(ctx, xx, yy, px * (2 + (i % 3)), i % 2 ? pal.dark : pal.main, px);
    }
    ring(ctx, cx, cy + 4, rr, rr * 0.34, px * 2, pal.deep, px);
  } else if (el === "水") {
    // 浪弧
    const rr = drawSize * 0.55 * scale;
    for (let k = 0; k < 3; k++) {
      const p = Math.min(1, Math.max(0, (rf - k * 4) / 16));
      if (p <= 0) continue;
      const rx = rr * (0.3 + 0.9 * p);
      ring(ctx, cx, cy - drawSize * 0.1, rx, rx * 0.7, px * (3 - k), k === 0 ? pal.core : (k === 1 ? pal.main : pal.dark), px);
    }
    for (let i = 0; i < 10; i++) {
      const a = -Math.PI + (i / 9) * Math.PI;
      const d = rr * Math.min(1.2, rf / 10);
      rect(ctx, cx + Math.cos(a) * d, cy - drawSize * 0.2 + Math.sin(a) * d * 0.8 + rf * px * 0.3, px * 2, px * 2, i % 2 ? pal.main : pal.core, px);
    }
  } else if (el === "風") {
    const rr = drawSize * 0.6 * scale;
    for (let k = 0; k < 3; k++) {
      const p = (rf * 0.12 + k * 0.33) % 1;
      const yy = cy - drawSize * (0.15 + k * 0.25);
      const xx = cx - rr + p * rr * 2;
      for (let s = 0; s < 6; s++) {
        rect(ctx, xx - s * px * 3, yy + (s % 2) * px, px * 3, px, s < 2 ? pal.core : pal.main, px);
      }
    }
    // 風刃斜斬
    if (rf < 14) {
      for (let s = 0; s < 10; s++) {
        rect(ctx, cx - rr * 0.6 + s * px * 3, cy - drawSize * 0.8 + s * px * 3, px * 3, px * 2, s % 2 ? pal.main : pal.core, px);
      }
    }
  } else if (el === "土") {
    const n = 5;
    for (let i = 0; i < n; i++) {
      const xx = cx + (i - (n - 1) / 2) * drawSize * 0.2 * scale;
      const hgt = drawSize * (0.35 + ((i * 7) % 3) * 0.12) * scale * grow;
      const rise = Math.min(1, rf / 8);
      const top = cy + 6 - hgt * rise;
      rect(ctx, xx - px * 4, top, px * 8, cy + 6 - top, pal.dark, px);
      rect(ctx, xx - px * 3, top, px * 4, cy + 6 - top, pal.main, px);
      rect(ctx, xx - px * 3, top, px * 6, px * 2, pal.core, px);
    }
    for (let i = 0; i < 8; i++) {
      const yy = cy - ((rf * 2 + i * 5) % 30) * px * 0.5;
      rect(ctx, cx + (i - 4) * px * 4, yy, px * 2, px * 2, pal.glow, px);
    }
  } else {
    // 火：火柱
    const h = drawSize * 1.25 * scale * grow;
    const w = drawSize * 0.42 * scale;
    const top = cy + 6 - h;
    for (let y = top; y < cy + 6; y += px) {
      const u = (y - top) / Math.max(1, h);
      const flick = Math.sin(y * 0.12 + rf * 0.7) * px * 1.5;
      const ww = w * (0.35 + 0.65 * u);
      rect(ctx, cx - ww / 2 + flick, y, ww, px, pal.deep, px);
      rect(ctx, cx - ww / 2 + ww * 0.15 + flick, y, ww * 0.7, px, pal.dark, px);
      rect(ctx, cx - ww / 2 + ww * 0.3 + flick, y, ww * 0.4, px, pal.main, px);
      if (u > 0.45) rect(ctx, cx - ww * 0.1 + flick, y, ww * 0.2, px, pal.core, px);
    }
    for (let i = 0; i < 8; i++) {
      const yy = top - ((rf * 3 + i * 9) % 40);
      rect(ctx, cx + Math.sin(i * 2.1 + rf * 0.2) * w * 0.6, yy, px * 2, px * 2, i % 2 ? pal.glow : pal.main, px);
    }
  }
  ctx.restore();
}

/** 地面層：詠唱光柱與腳下光環（畫在史萊姆之前）。 */
export function drawSpellGround(be, ctx) {
  const fx = be.spellFx;
  const drawSize = bodySize(be);
  const px = Math.max(2, Math.round(drawSize / 48));
  const allies = be.state?.allies || [];
  // 併せ詠唱中的光柱（原作：起點者身上升起白色光柱，參加者越多越亮）
  const chanting = allies.filter(a => a.alive && a.chanting);
  if (chanting.length) {
    const n = chanting.length;
    for (const a of chanting) {
      const h = drawSize * (0.9 + 0.25 * n) + Math.sin(be.tick * 0.15) * px * 2;
      drawPillar(ctx, a.x, a.y + 6, h, drawSize * (0.55 + 0.08 * n), COMBO_PAL, px, 0.28 + 0.08 * n, be.tick);
    }
  }
  if (!fx) return;
  advance(be);
  for (const seq of fx.seqs) {
    if (seq.mode !== "combo" || seq.frame >= seq.endAt) continue;
    const f = seq.frame;
    seq.casters.forEach((a, i) => {
      if (!a.alive) return;
      const start = 8 + i * seq.beat;
      if (f < start) return;
      const grow = Math.min(1, (f - start) / 8);
      const joined = seq.casters.filter((_, j) => f >= 8 + j * seq.beat).length;
      const fadeOut = f > seq.releaseAt + 30 ? Math.max(0, 1 - (f - seq.releaseAt - 30) / 18) : 1;
      const h = drawSize * (0.8 + 0.22 * joined) * grow;
      drawPillar(ctx, a.x, a.y + 6, h, drawSize * (0.5 + 0.07 * joined), COMBO_PAL, px, (0.3 + 0.07 * joined) * fadeOut, f);
    });
  }
}

/** 前景層：聚氣光球、能量連線、放出效果。畫在所有角色之上。 */
export function drawSpellFront(be, ctx) {
  const fx = be.spellFx;
  if (!fx) return;
  advance(be);
  const drawSize = bodySize(be);
  const px = Math.max(2, Math.round(drawSize / 48));
  ctx.save();
  ctx.imageSmoothingEnabled = false;
  for (const seq of fx.seqs) {
    const f = seq.frame;
    if (f >= seq.endAt) continue;
    const pal = palFor(seq.spell);
    if (seq.mode === "cast") {
      const a = seq.casters[0];
      const pose = poseCast(seq, a, f);
      const hx = a.x + pose.ox + drawSize * 0.40;
      const hy = a.y + pose.oy - drawSize * 0.50;
      if (f >= 6 && f < 34) {
        const r = px * 2 + px * 5 * Math.min(1, (f - 6) / 22) + Math.sin(f * 0.6) * px * 0.4;
        drawChargeOrb(ctx, hx, hy, r, pal, px, f);
      } else if (f >= 34 && f < 42) {
        // 放出：光球向前飛散成光束
        const t = (f - 34) / 8;
        const tg = seq.targets[0];
        const ex = tg ? tg.x : hx + 200;
        const ey = tg ? tg.y - drawSize * 0.3 : hy;
        const kind = kindOf(seq.spell);
        const tx2 = kind === "attack" || kind === "debuff" ? ex : (tg ? tg.x : hx);
        const bx = hx + (tx2 - hx) * t;
        const by = hy + (ey - hy) * t;
        for (let s = 0; s < 5; s++) {
          const u = Math.max(0, t - s * 0.08);
          rect(ctx, hx + (tx2 - hx) * u, hy + (ey - hy) * u, px * 2, px * 2, s === 0 ? pal.core : pal.main, px);
        }
        disc(ctx, bx, by, px * (4 - t * 2), pal.core, px);
      }
      if (f >= 38) {
        const rf = f - 38;
        const scale = 1;
        for (const t of seq.targets) drawTargetEffect(ctx, seq, t, rf, pal, px, scale, drawSize);
      }
    } else if (seq.mode === "join") {
      const a = seq.casters[0];
      if (f >= 4 && f < 26) {
        const r = px * 2 + px * 3 * Math.min(1, (f - 4) / 12);
        drawChargeOrb(ctx, a.x + drawSize * 0.36, a.y - drawSize * 0.52, r, palFor(seq.spell), px, f);
      }
    } else if (seq.mode === "combo") {
      const n = seq.casters.length;
      const scale = 1 + 0.28 * (n - 1);
      // 每位參加者輪到時聚氣
      seq.casters.forEach((a, i) => {
        const start = 8 + i * seq.beat;
        if (f >= start && f < seq.releaseAt + 4 && a.alive) {
          const r = px * 2 + px * 3.5 * Math.min(1, (f - start) / 8);
          drawChargeOrb(ctx, a.x + drawSize * 0.36, a.y - drawSize * 0.52, r, pal, px, f + i * 3);
        }
      });
      // 能量連線：已加入者之間
      if (f < seq.releaseAt + 6) {
        for (let i = 1; i < n; i++) {
          const start = 8 + i * seq.beat + 4;
          if (f < start) continue;
          const a = seq.casters[i - 1], b = seq.casters[i];
          const prog = Math.min(1, (f - start) / 6);
          const ax = a.x, ay = a.y - drawSize * 0.45, bx = b.x, by = b.y - drawSize * 0.45;
          const steps = Math.max(2, Math.round(Math.hypot(bx - ax, by - ay) / (px * 2)));
          for (let s = 0; s <= steps * prog; s++) {
            const u = s / steps;
            const wob = Math.sin(u * 12 + f * 0.5) * px * 1.5;
            rect(ctx, ax + (bx - ax) * u, ay + (by - ay) * u + wob, px * 2, px * 2, s % 3 === 0 ? pal.core : COMBO_PAL.main, px);
          }
        }
      }
      if (f >= seq.releaseAt) {
        const rf = f - seq.releaseAt;
        // 合流：從每位參加者射出光束匯向目標
        if (rf < 10) {
          const t = rf / 10;
          for (const a of seq.casters) {
            const tg = seq.targets[0] || a;
            const sx0 = a.x + drawSize * 0.36, sy0 = a.y - drawSize * 0.52;
            for (let s = 0; s < 6; s++) {
              const u = Math.max(0, t - s * 0.07);
              rect(ctx, sx0 + (tg.x - sx0) * u, sy0 + ((tg.y - drawSize * 0.3) - sy0) * u, px * 3, px * 3, s === 0 ? "#ffffff" : pal.main, px);
            }
          }
        }
        for (const t of seq.targets) {
          drawTargetEffect(ctx, seq, t, rf - 6, pal, px, scale, drawSize);
          // 併せ特有：白色漩渦光環，人數越多越大
          if (rf >= 6 && rf < 44) {
            const p = Math.min(1, (rf - 6) / 14);
            const rr = drawSize * 0.7 * scale * p;
            ring(ctx, t.x, t.y - drawSize * 0.25, rr, rr * 0.8, px * 2, "#ffffff", px);
            ring(ctx, t.x, t.y - drawSize * 0.25, rr * 0.7, rr * 0.56, px, COMBO_PAL.dark, px);
          }
        }
      }
    }
  }
  ctx.restore();
}

export function spellSeqDurationMs(frames) {
  return Math.ceil(frames * (1000 / 60)) + 120;
}
