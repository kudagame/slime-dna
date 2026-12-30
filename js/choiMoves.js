// choiMoves.js — 鬼頭 (onigashira) 蔡寶奇／崔稻妻風格本體招式（二段斬 + 龍捲疾風斬→飛翔脚）
// 規則：全像素格對齊（imageSmoothingEnabled = false）、純像素手繪特效無文字占位、適用一般史萊姆與所有 DNA 神獸。

const PARTS = {
  started: false,
  clawUpper: null,
  clawLower: null,
};

function loadPart(src) {
  const im = new Image();
  im.src = src;
  return im;
}

export function initChoiMoves(version = "") {
  if (PARTS.started) return;
  PARTS.started = true;
  const q = version ? ("?v=" + encodeURIComponent(version)) : "";
  const dir = "assets/weapon_fx/gpt_parts/";
  PARTS.clawUpper = loadPart(dir + "claw_upper.png" + q);
  PARTS.clawLower = loadPart(dir + "claw_lower.png" + q);
}

function imgReady(im) {
  return Boolean(im && im.complete && im.naturalWidth > 0);
}

export function isChoiMotion(type) {
  return type === "choi_nidan" || type === "choi_tatsumaki";
}

/**
 * 啟動鬼頭蔡寶奇風格招式。
 * @param {object} ally
 * @param {object} target
 * @param {"choi_nidan"|"choi_tatsumaki"} moveType
 * @param {object} opts { onHit?: (hitIdx: number) => void, onShake?: (ms: number, hitStop?: number) => void }
 */
export function startChoiMove(ally, target, moveType, opts = {}) {
  if (!ally) return;
  if (!PARTS.started) initChoiMoves();
  const totalFrames = moveType === "choi_tatsumaki" ? 84 : 54;
  ally.weaponFx = null;
  ally.attackAnim = {
    type: moveType,
    timer: totalFrames,
    maxTimer: totalFrames,
    tx: target ? target.x : ally.x + 220,
    ty: target ? target.y : ally.y,
    targetRef: target || null,
    choi: {
      frame: 0,
      lastTick: -1,
      firedHits: new Set(),
      particles: [],
      hitEffects: [],
      afterimages: [],
      onHit: typeof opts.onHit === "function" ? opts.onHit : null,
      onShake: typeof opts.onShake === "function" ? opts.onShake : null,
    },
  };
}

// 整數像素格繪製工具
function pRect(ctx, x, y, w, h, color) {
  ctx.fillStyle = color;
  ctx.fillRect(Math.round(x), Math.round(y), Math.max(1, Math.round(w)), Math.max(1, Math.round(h)));
}

// 以像素步進繪製 3D 透視橢圓弧線（絕不使用平滑圓弧）
function pArcEllipse(ctx, cx, cy, rx, ry, a0, a1, steps, thickX, thickY, color) {
  ctx.fillStyle = color;
  for (let i = 0; i <= steps; i++) {
    const a = a0 + (a1 - a0) * (i / steps);
    const x = Math.round(cx + Math.cos(a) * rx - thickX * 0.5);
    const y = Math.round(cy + Math.sin(a) * ry - thickY * 0.5);
    ctx.fillRect(x, y, Math.max(1, Math.round(thickX)), Math.max(1, Math.round(thickY)));
  }
}

function spawnDust(choi, x, y, px, count = 3, dirX = -1) {
  const palette = ["#f0e4cc", "#d4c2a1", "#a99374"];
  for (let i = 0; i < count; i++) {
    choi.particles.push({
      kind: "dust",
      x: x + (Math.random() - 0.5) * px * 4,
      y: y + (Math.random() - 0.5) * px * 1.5,
      vx: dirX * (0.9 + Math.random() * 1.5) * (px * 0.45),
      vy: -(0.6 + Math.random() * 1.2) * (px * 0.45),
      size: (2.5 + Math.floor(Math.random() * 2)) * px,
      life: 11 + Math.floor(Math.random() * 6),
      maxLife: 17,
      color: palette[i % palette.length],
    });
  }
}

function spawnSparks(choi, x, y, px, count = 7, colors = ["#ffffff", "#ffd76a", "#ff5733"]) {
  for (let i = 0; i < count; i++) {
    const a = (Math.PI * 2 * i) / count + (Math.random() - 0.5) * 0.45;
    const spd = (1.7 + Math.random() * 2.5) * (px * 0.72);
    choi.particles.push({
      kind: "spark",
      x, y,
      vx: Math.cos(a) * spd,
      vy: Math.sin(a) * spd - px * 0.35,
      size: (1.2 + (i % 2)) * px,
      life: 9 + Math.floor(Math.random() * 6),
      maxLife: 15,
      color: colors[i % colors.length],
    });
  }
}

function spawnWindPuffs(choi, x, y, px, count = 10) {
  const colors = ["#ffffff", "#82d8f7", "#3682bd"];
  for (let i = 0; i < count; i++) {
    const a = (Math.PI * 2 * i) / count;
    const spd = (1.6 + Math.random() * 1.6) * (px * 0.68);
    choi.particles.push({
      kind: "wind",
      x, y,
      vx: Math.cos(a) * spd,
      vy: Math.sin(a) * spd * 0.6,
      size: 2.2 * px,
      life: 11,
      maxLife: 11,
      color: colors[i % colors.length],
    });
  }
}

function spawnHitFx(choi, kind, x, y, scale, rot = 0, flipX = false, life = 11) {
  choi.hitEffects.push({ kind, x, y, scale, rot, flipX, life, maxLife: life });
}

function triggerHitOnce(choi, idx, target, hitFn, shakeMs, hitStop = 0) {
  if (choi.firedHits.has(idx)) return;
  choi.firedHits.add(idx);
  if (target && target.alive) {
    target.action = "hit";
    target.actionTimer = Math.max(target.actionTimer || 0, 14);
  }
  if (choi.onShake && shakeMs > 0) choi.onShake(shakeMs, hitStop);
  if (choi.onHit) choi.onHit(idx);
  if (hitFn) hitFn();
}

export function stepChoiMove(ally, drawSize, canvasW, canvasH, tick) {
  const anim = ally?.attackAnim;
  if (!anim || !isChoiMotion(anim.type) || !anim.choi) return null;
  const choi = anim.choi;
  const px = Math.max(2, Math.round(drawSize / 44));

  if (choi.lastTick !== tick) {
    choi.lastTick = tick;
    choi.frame = anim.maxTimer - anim.timer;
    if (anim.timer > 0) anim.timer--;

    for (let i = choi.particles.length - 1; i >= 0; i--) {
      const p = choi.particles[i];
      p.x += p.vx;
      p.y += p.vy;
      if (p.kind === "spark") p.vy += px * 0.09;
      p.life--;
      if (p.life <= 0) choi.particles.splice(i, 1);
    }
    for (let i = choi.hitEffects.length - 1; i >= 0; i--) {
      choi.hitEffects[i].life--;
      if (choi.hitEffects[i].life <= 0) choi.hitEffects.splice(i, 1);
    }
    for (let i = choi.afterimages.length - 1; i >= 0; i--) {
      choi.afterimages[i].life--;
      if (choi.afterimages[i].life <= 0) choi.afterimages.splice(i, 1);
    }
  }

  const f = choi.frame;
  const tx = anim.tx;
  const ty = anim.ty;
  const target = anim.targetRef;

  let ox = 0, oy = 0, sx = 1, sy = 1, rot = 0;
  let shadowX = ally.x, shadowY = ally.y + 4, shadowScale = 1;
  let dnaView = "battle";
  let useRoundBody = true; // 使用圓潤 idle 輪廓，避免殘留藍色月牙與壓扁失真
  let rollRing = false;
  let tornado = null;
  let diveLines = null;
  let glint = null;
  let shockwave = null;
  const clawsBehind = [];
  const clawsFront = [];

  const clawBaseScale = drawSize / 64;

  if (anim.type === "choi_nidan") {
    // ═══ 普通攻擊：二段斬（蜷縮翻滾突進 → 彈起 → 右爪直刺 → 雙爪交叉斬 → 後跳歸位）═══
    const frontX = tx - Math.round(drawSize * 0.56);
    const frontY = ty;
    const dx = frontX - ally.x;
    const dy = frontY - ally.y;

    if (f < 6) {
      const t = f / 6;
      ox = -px * 2.5 * t;
      oy = px * 2.5 * t;
      sx = 1 + 0.28 * t;
      sy = 1 - 0.34 * t;
      if (f === 2 || f === 5) spawnDust(choi, ally.x - px * 4, ally.y + 4, px, 3, -1);
    } else if (f < 22) {
      const t = (f - 6) / 16;
      const u = 1 - (1 - t) * (1 - t);
      const bounce = Math.abs(Math.sin(t * Math.PI * 3)) * (px * 2.0);
      ox = dx * u;
      oy = dy * u - bounce;
      sx = 0.90;
      sy = 0.90;
      rot = Math.floor(t * 12) * (Math.PI / 4);
      rollRing = true;
      shadowX = ally.x + ox;
      shadowY = ally.y + dy * u + 4;
      shadowScale = 0.90;
      if (f % 2 === 0) spawnDust(choi, shadowX - px * 5, shadowY, px, 2, -1);
      if (f % 3 === 0) {
        choi.afterimages.push({
          x: ally.x + ox, y: ally.y + oy, rot, sx, sy,
          life: 4, maxLife: 4,
        });
      }
    } else if (f < 26) {
      const t = (f - 22) / 4;
      ox = dx;
      oy = dy - Math.sin(t * Math.PI) * (px * 5);
      sx = 0.86 + 0.14 * t;
      sy = 1.22 - 0.22 * t;
      shadowX = frontX;
      shadowY = frontY + 4;
      shadowScale = 0.92;
      if (f === 22) spawnDust(choi, frontX, frontY + 4, px, 4, -1);
    } else if (f < 33) {
      // 第一段：右爪高速直刺
      const t = (f - 26) / 7;
      const snap = Math.sin(t * Math.PI);
      ox = dx + snap * (px * 6);
      oy = dy - snap * (px * 1.5);
      sx = 1 + snap * 0.20;
      sy = 1 - snap * 0.12;
      shadowX = ally.x + ox;
      shadowY = frontY + 4;
      clawsBehind.push({
        img: PARTS.clawUpper,
        x: drawSize * 0.34 + snap * (px * 6),
        y: -px * 1.5,
        rot: 0.22,
        sx: clawBaseScale * 1.12,
        sy: clawBaseScale * 1.12,
        alpha: 1,
        trail: "thrust",
      });
      if (f === 28) {
        triggerHitOnce(choi, 0, target, () => {
          spawnHitFx(choi, "claw", tx - px * 2, ty - drawSize * 0.34, 1.0, -0.25, false, 10);
          spawnSparks(choi, tx - px * 2, ty - drawSize * 0.34, px, 8, ["#ffffff", "#ff6838", "#d92626"]);
        }, 120, 1);
      }
    } else if (f < 41) {
      // 第二段：雙爪交叉 X 字撕裂斬
      const t = (f - 33) / 8;
      const snap = Math.sin(t * Math.PI);
      ox = dx + snap * (px * 8);
      oy = dy - snap * (px * 5);
      sx = 1 + snap * 0.16;
      sy = 1 - snap * 0.08;
      shadowX = ally.x + ox;
      shadowY = frontY + 4;
      shadowScale = 0.90;
      const sweep = (t - 0.5) * 1.3;
      clawsBehind.push({
        img: PARTS.clawUpper,
        x: drawSize * 0.36 + snap * (px * 5),
        y: -px * 5 + sweep * (px * 8),
        rot: 0.55 + sweep * 0.6,
        sx: clawBaseScale * 1.18,
        sy: clawBaseScale * 1.18,
        alpha: 1,
        trail: "cross_down",
      });
      clawsFront.push({
        img: PARTS.clawLower,
        x: drawSize * 0.32 + snap * (px * 6),
        y: px * 4 - sweep * (px * 8),
        rot: -0.55 - sweep * 0.6,
        sx: clawBaseScale * 1.18,
        sy: clawBaseScale * 1.18,
        alpha: 1,
        trail: "cross_up",
      });
      if (f === 35) {
        triggerHitOnce(choi, 1, target, () => {
          spawnHitFx(choi, "claw", tx, ty - drawSize * 0.36, 1.32, 0.35, false, 12);
          spawnHitFx(choi, "claw", tx, ty - drawSize * 0.36, 1.32, -0.35, true, 12);
          spawnHitFx(choi, "slash", tx, ty - drawSize * 0.34, 1.25, -0.4, false, 10);
          spawnSparks(choi, tx, ty - drawSize * 0.36, px, 12, ["#ffffff", "#ffd76a", "#ff5233", "#d92626"]);
        }, 190, 2);
      }
    } else {
      const t = Math.min(1, (f - 41) / 13);
      ox = dx * (1 - t);
      oy = dy * (1 - t) - Math.sin(t * Math.PI) * (px * 15);
      rot = (t > 0.14 && t < 0.84) ? -Math.PI / 8 : 0;
      if (t >= 0.86) {
        const lt = (t - 0.86) / 0.14;
        sx = 1 + 0.18 * (1 - lt);
        sy = 1 - 0.16 * (1 - lt);
      }
      shadowX = ally.x + ox;
      shadowY = ally.y + dy * (1 - t) + 4;
      shadowScale = 1 - Math.sin(t * Math.PI) * 0.35;
      if (f === 52) spawnDust(choi, ally.x, ally.y + 4, px, 3, 1);
    }
  } else if (anim.type === "choi_tatsumaki") {
    // ═══ 奧義／連狂襲：龍捲疾風斬 → 飛翔脚 ═══
    const frontX = tx - Math.round(drawSize * 0.50);
    const frontY = ty;
    const airH = Math.min(Math.round(drawSize * 0.64), Math.max(48, frontY - Math.round(drawSize * 0.85)));
    const apexX = Math.max(Math.round(drawSize * 0.55), frontX - Math.round(drawSize * 0.44));
    const apexY = Math.max(Math.round(drawSize * 0.68), frontY - Math.round(drawSize * 1.16));
    const hitX = tx - Math.round(drawSize * 0.14);
    const hitY = ty - Math.round(drawSize * 0.06);

    if (f < 8) {
      const t = f / 8;
      ox = -px * 2 * t;
      oy = px * 2.5 * t;
      sx = 1 + 0.32 * t;
      sy = 1 - 0.36 * t;
      if (f === 2 || f === 6) spawnDust(choi, ally.x, ally.y + 4, px, 3, -1);
    } else if (f < 20) {
      const t = (f - 8) / 12;
      const u = 1 - (1 - t) * (1 - t);
      ox = (frontX - ally.x) * u;
      oy = (frontY - airH - ally.y) * u - Math.sin(t * Math.PI) * (px * 8);
      sx = 0.86;
      sy = 1.24;
      shadowX = ally.x + ox;
      shadowY = ally.y + (frontY - ally.y) * u + 4;
      shadowScale = 1 - u * 0.38;
      if (f === 9) spawnDust(choi, ally.x, ally.y + 4, px, 4, -1);
      clawsBehind.push({
        img: PARTS.clawUpper, x: drawSize * 0.28, y: -px * 3, rot: -0.35,
        sx: clawBaseScale, sy: clawBaseScale, alpha: 1,
      });
    } else if (f < 52) {
      const sf = f - 20;
      const wobbleX = Math.round(Math.sin(sf * 0.55) * px * 2.2);
      const wobbleY = Math.round(Math.sin(sf * 0.42) * px * 1.6);
      ox = (frontX - ally.x) + wobbleX;
      oy = (frontY - airH - ally.y) + wobbleY;

      const spinStep = Math.floor(sf / 2) % 6;
      const sxCycle = [1.0, 0.56, -0.56, -1.0, -0.56, 0.56];
      sx = sxCycle[spinStep];
      sy = 1.04;
      if (spinStep === 1 || spinStep === 4) dnaView = "front";

      const curX = ally.x + ox;
      const curY = ally.y + oy;
      shadowX = frontX + wobbleX;
      shadowY = frontY + 4;
      shadowScale = 0.62 + Math.sin(sf * 0.7) * 0.08;

      tornado = {
        cx: curX,
        cy: curY - drawSize * 0.42,
        groundY: frontY + 4,
        phase: Math.floor(sf / 2) % 3,
        sf,
      };

      const orbitA = sf * 0.68;
      const radX = drawSize * 0.46;
      const radY = drawSize * 0.14;
      const c1x = Math.cos(orbitA) * radX;
      const c1y = Math.sin(orbitA) * radY - px * 2;
      const c2x = Math.cos(orbitA + Math.PI) * radX;
      const c2y = Math.sin(orbitA + Math.PI) * radY + px * 2;
      const c1Obj = {
        img: PARTS.clawUpper, x: c1x, y: c1y,
        rot: Math.sin(orbitA) * 0.35,
        sx: clawBaseScale * (Math.cos(orbitA) >= 0 ? 1.05 : -1.05),
        sy: clawBaseScale * 1.05,
        alpha: 1,
        trail: "orbit",
      };
      const c2Obj = {
        img: PARTS.clawLower, x: c2x, y: c2y,
        rot: -Math.sin(orbitA) * 0.35,
        sx: clawBaseScale * (Math.cos(orbitA + Math.PI) >= 0 ? 1.05 : -1.05),
        sy: clawBaseScale * 1.05,
        alpha: 1,
        trail: "orbit",
      };
      (Math.sin(orbitA) >= 0 ? clawsFront : clawsBehind).push(c1Obj);
      (Math.sin(orbitA + Math.PI) >= 0 ? clawsFront : clawsBehind).push(c2Obj);

      if (sf % 4 === 0) spawnDust(choi, shadowX, shadowY, px, 2, (sf % 8 === 0) ? -1 : 1);

      const hitFrames = [24, 30, 36, 42, 48];
      const hIdx = hitFrames.indexOf(f);
      if (hIdx >= 0) {
        triggerHitOnce(choi, hIdx, target, () => {
          const jx = ((hIdx % 3) - 1) * (px * 4);
          const jy = ((hIdx % 2) - 0.5) * (px * 6);
          spawnHitFx(choi, "claw", tx + jx, ty - drawSize * 0.34 + jy, 0.96, (hIdx % 2 === 0 ? -0.4 : 0.4), hIdx % 2 === 1, 9);
          spawnSparks(choi, tx + jx, ty - drawSize * 0.34 + jy, px, 6, ["#ffffff", "#82d8f7", "#ff6838"]);
        }, 70, 0);
      }
    } else if (f < 59) {
      const t = (f - 52) / 7;
      const u = 1 - (1 - t) * (1 - t);
      ox = (frontX - ally.x) + (apexX - frontX) * u;
      oy = (frontY - airH - ally.y) + (apexY - (frontY - airH)) * u;
      rot = Math.PI / 4;
      sx = 0.96;
      sy = 1.08;
      shadowX = ally.x + ox;
      shadowY = frontY + 4;
      shadowScale = 0.48;
      if (f === 52) spawnWindPuffs(choi, frontX, frontY - airH - drawSize * 0.35, px, 10);
      clawsBehind.push({
        img: PARTS.clawUpper, x: drawSize * 0.30, y: -px * 3, rot: 0.25,
        sx: clawBaseScale * 1.12, sy: clawBaseScale * 1.12, alpha: 1,
      });
      clawsFront.push({
        img: PARTS.clawLower, x: drawSize * 0.30, y: px * 4, rot: 0.10,
        sx: clawBaseScale * 1.12, sy: clawBaseScale * 1.12, alpha: 1,
      });
      if (f >= 55 && f <= 58) {
        glint = {
          x: ally.x + ox + drawSize * 0.24,
          y: ally.y + oy - drawSize * 0.38,
          size: (f === 56 || f === 57) ? px * 7 : px * 4,
        };
      }
    } else if (f < 65) {
      const t = (f - 59) / 6;
      const u = t * t;
      ox = (apexX - ally.x) + (hitX - apexX) * u;
      oy = (apexY - ally.y) + (hitY - apexY) * u;
      rot = Math.PI / 4;
      sx = 1.24;
      sy = 0.78;
      shadowX = ally.x + ox;
      shadowY = frontY + 4;
      shadowScale = 0.50 + u * 0.46;
      diveLines = {
        x: ally.x + ox,
        y: ally.y + oy - drawSize * 0.42,
        dx: hitX - apexX,
        dy: hitY - apexY,
      };
      clawsBehind.push({
        img: PARTS.clawUpper, x: drawSize * 0.36, y: -px * 2, rot: 0.22,
        sx: clawBaseScale * 1.20, sy: clawBaseScale * 1.20, alpha: 1,
      });
      clawsFront.push({
        img: PARTS.clawLower, x: drawSize * 0.36, y: px * 3, rot: -0.08,
        sx: clawBaseScale * 1.20, sy: clawBaseScale * 1.20, alpha: 1,
      });
      if (f % 2 === 0) {
        choi.afterimages.push({
          x: ally.x + ox, y: ally.y + oy, rot, sx, sy,
          life: 5, maxLife: 5,
        });
      }
    } else if (f < 70) {
      const t = (f - 65) / 5;
      ox = (hitX - ally.x) - t * (px * 7);
      oy = (hitY - ally.y) - t * (px * 8);
      sx = 1.26 - 0.26 * t;
      sy = 0.74 + 0.26 * t;
      rot = 0;
      shadowX = ally.x + ox;
      shadowY = ty + 4;
      shadowScale = 1.05 - t * 0.15;
      shockwave = { x: tx, y: ty + 2, t };
      if (f === 65) {
        triggerHitOnce(choi, 5, target, () => {
          spawnHitFx(choi, "blast", tx, ty - drawSize * 0.30, 1.35, 0, false, 14);
          spawnHitFx(choi, "claw", tx, ty - drawSize * 0.34, 1.45, 0.45, false, 12);
          spawnHitFx(choi, "claw", tx, ty - drawSize * 0.34, 1.45, -0.45, true, 12);
          spawnSparks(choi, tx, ty - drawSize * 0.28, px, 16, ["#ffffff", "#ffd76a", "#ff6838", "#82d8f7"]);
          spawnDust(choi, tx, ty + 4, px, 6, -1);
          spawnDust(choi, tx, ty + 4, px, 6, 1);
        }, 300, 3);
      }
    } else {
      const t = Math.min(1, (f - 70) / 14);
      const startX = hitX - px * 7;
      const startY = hitY - px * 8;
      ox = (startX - ally.x) * (1 - t);
      oy = (startY - ally.y) * (1 - t) - Math.sin(t * Math.PI) * (px * 20);
      rot = t < 0.86 ? -Math.floor(t * 8) * (Math.PI / 4) : 0;
      if (t >= 0.86) {
        const lt = (t - 0.86) / 0.14;
        sx = 1 + 0.22 * (1 - lt);
        sy = 1 - 0.20 * (1 - lt);
      }
      shadowX = ally.x + ox;
      shadowY = ally.y + (startY - ally.y) * (1 - t) + 4;
      shadowScale = 1 - Math.sin(t * Math.PI) * 0.42;
      if (f === 82) spawnDust(choi, ally.x, ally.y + 4, px, 3, 1);
    }
  }

  return {
    ox, oy, sx, sy, rot,
    shadowX, shadowY, shadowScale,
    dnaView,
    useRoundBody,
    rollRing,
    tornado,
    diveLines,
    glint,
    shockwave,
    clawsBehind,
    clawsFront,
    particles: choi.particles,
    hitEffects: choi.hitEffects,
    afterimages: choi.afterimages,
    px,
    finished: anim.timer === 0,
  };
}

// ── 真正 3D 弧形階梯像素龍捲風漏斗（back 在史萊姆背後上弧、front 在史萊姆前方下弧）──
function drawPixelTornadoHalf(ctx, tornado, drawSize, px, layer) {
  const { cx, cy, groundY, phase, sf } = tornado;
  const topY = cy - drawSize * 0.22;
  const botY = groundY - px;
  const tiers = 5;

  ctx.save();
  ctx.imageSmoothingEnabled = false;
  for (let i = 0; i < tiers; i++) {
    const u = i / (tiers - 1); // 0 = 頂端寬口, 1 = 地面細渦
    const ryCenter = topY + (botY - topY) * u;
    const rx = Math.round(drawSize * (0.60 - u * 0.36));
    const ry = Math.max(px * 2, Math.round(rx * 0.24));
    const sway = Math.round(Math.sin(sf * 0.55 + i * 1.15) * px * 2.4);
    const xC = cx + sway;
    const mainCol = (i + phase) % 2 === 0 ? "#82d8f7" : "#4da6d6";

    if (layer === "back") {
      // 背後上彎弧線（較深藍，構成立體漏斗背壁）
      pArcEllipse(ctx, xC, ryCenter, rx, ry, Math.PI * 1.05, Math.PI * 1.95, 14, px * 2.2, px * 1.8, "#16324d");
      pArcEllipse(ctx, xC, ryCenter, rx - px, ry - px * 0.3, Math.PI * 1.10, Math.PI * 1.90, 12, px * 1.8, px * 1.2, "#2b6b9c");
    } else {
      // 前方下彎高速氣流弧線（帶亮白風刃高光）
      pArcEllipse(ctx, xC, ryCenter, rx, ry, Math.PI * 0.04, Math.PI * 0.96, 16, px * 2.4, px * 2.0, "#16324d");
      pArcEllipse(ctx, xC, ryCenter, rx - px * 0.5, ry - px * 0.2, Math.PI * 0.08, Math.PI * 0.92, 14, px * 2.0, px * 1.4, mainCol);
      // 動態滑動的純白風刃段
      const segStart = Math.PI * (0.12 + ((phase + i) % 3) * 0.22);
      const segEnd = Math.min(Math.PI * 0.90, segStart + Math.PI * 0.34);
      pArcEllipse(ctx, xC, ryCenter, rx - px * 0.5, ry - px * 0.2, segStart, segEnd, 7, px * 2.0, px * 1.1, "#ffffff");

      // 螺旋上升斜風帶（連接相鄰兩層，讓龍捲感瞬間立體！）
      if (i < tiers - 1) {
        const nextU = (i + 1) / (tiers - 1);
        const nextY = topY + (botY - topY) * nextU;
        const nextRx = Math.round(drawSize * (0.60 - nextU * 0.36));
        const spiralPhase = ((sf * 0.35 + i * 0.7) % 1);
        const x1 = xC - nextRx * 0.6 + nextRx * 1.2 * spiralPhase;
        const x2 = xC - rx * 0.5 + rx * 1.0 * Math.min(1, spiralPhase + 0.35);
        for (let s = 0; s <= 4; s++) {
          const st = s / 4;
          pRect(ctx, x1 + (x2 - x1) * st, nextY + (ryCenter - nextY) * st, px * 1.8, px * 1.2, s % 2 === 0 ? "#eefaff" : "#82d8f7");
        }
      }
      // 偶爾閃現鬼頭紅金火花
      if ((sf + i) % 3 === 0) {
        const a = Math.PI * (0.18 + (((sf * 5 + i * 11) % 7) / 9));
        pRect(ctx, xC + Math.cos(a) * rx, ryCenter + Math.sin(a) * ry, px * 1.6, px * 1.6, i % 2 === 0 ? "#ff6838" : "#ffd76a");
      }
    }
  }
  ctx.restore();
}

// ── 純像素手繪打擊特效（零文字占位，銳利 16-bit 像素風格）──
function drawPixelHitEffect(ctx, h, px) {
  const progress = 1 - h.life / h.maxLife;
  const alpha = progress > 0.68 ? Math.max(0, (1 - progress) / 0.32) : 1;
  const pop = h.scale * (progress < 0.22 ? (0.82 + progress * 1.35) : (1.12 - (progress - 0.22) * 0.16));

  ctx.save();
  ctx.imageSmoothingEnabled = false;
  ctx.globalAlpha = alpha;
  ctx.translate(Math.round(h.x), Math.round(h.y));
  if (h.rot) ctx.rotate(h.rot);
  ctx.scale(h.flipX ? -pop : pop, pop);

  if (h.kind === "claw") {
    // 3 道平行鋸齒像素撕裂爪痕（深紅外框 + 鮮紅邊緣 + 純白亮核）
    const len = Math.round(px * 18);
    const drawGrow = Math.min(1, progress * 3.8);
    const curLen = Math.max(px * 4, Math.round(len * drawGrow));
    for (let k = -1; k <= 1; k++) {
      const offY = k * px * 4.2;
      const offX = k * px * 1.8;
      const steps = 11;
      for (let s = 0; s <= steps; s++) {
        const u = s / steps;
        const x = -len * 0.5 + curLen * u + offX;
        const curve = Math.sin(u * Math.PI) * (-px * 2.5);
        const y = offY + curve;
        const thick = (u < 0.15 || u > 0.85) ? px * 1.2 : px * 2.4;
        pRect(ctx, x - px, y - thick * 0.7, px * 2.6, thick * 1.5, "#3b0a0a");
        pRect(ctx, x - px * 0.6, y - thick * 0.5, px * 2.0, thick * 1.1, "#e62e2e");
        if (u > 0.12 && u < 0.88) {
          pRect(ctx, x - px * 0.3, y - px * 0.45, px * 1.6, px * 0.9, "#ffffff");
        }
      }
    }
  } else if (h.kind === "slash") {
    // 銳利弧形金色／純白像素斬光
    const r = px * 14;
    pArcEllipse(ctx, 0, 0, r, r * 0.55, -Math.PI * 0.75, Math.PI * 0.25, 14, px * 3.2, px * 2.6, "#8c2d19");
    pArcEllipse(ctx, 0, 0, r, r * 0.55, -Math.PI * 0.72, Math.PI * 0.22, 14, px * 2.4, px * 1.8, "#ffd76a");
    pArcEllipse(ctx, 0, 0, r, r * 0.55, -Math.PI * 0.62, Math.PI * 0.12, 10, px * 1.6, px * 1.1, "#ffffff");
  } else if (h.kind === "blast") {
    // 飛翔脚終結大爆炸：像素火球雲塊 + 8 向星爆光核 + 黑煙塊
    const r = px * (10 + progress * 8);
    // 外圈黑灰煙塊
    const smokeAngles = [0.2, 1.1, 2.0, 2.9, 3.8, 4.7, 5.5];
    for (const a of smokeAngles) {
      const sx = Math.cos(a) * r * 1.05;
      const sy = Math.sin(a) * r * 0.82;
      const sz = px * (3.8 - progress * 1.6);
      pRect(ctx, sx - sz * 0.5, sy - sz * 0.5, sz, sz, "#2e201c");
    }
    // 橘紅像素火球瓣
    const fireAngles = [0, 0.78, 1.57, 2.35, 3.14, 3.92, 4.71, 5.50];
    for (let i = 0; i < fireAngles.length; i++) {
      const a = fireAngles[i];
      const dist = r * (i % 2 === 0 ? 0.68 : 0.52);
      const sz = px * (5.2 - progress * 1.5);
      pRect(ctx, Math.cos(a) * dist - sz * 0.5, Math.sin(a) * dist * 0.8 - sz * 0.5, sz, sz, i % 2 === 0 ? "#e63917" : "#ff8524");
    }
    // 亮黃星爆核心 + 漸尖八向純白像素衝擊閃光（隨進度自然收斂）
    const core = px * Math.max(2, 7.2 - progress * 4.2);
    pRect(ctx, -core * 0.5, -core * 0.5, core, core, "#ffd76a");
    if (progress < 0.72) {
      const ray = px * (11.5 - progress * 5.5);
      pRect(ctx, -ray, -px * 0.9, ray * 2, px * 1.8, "#ffffff");
      pRect(ctx, -ray * 0.65, -px * 1.6, ray * 1.3, px * 3.2, "#fff5cc");
      pRect(ctx, -px * 0.9, -ray * 0.85, px * 1.8, ray * 1.7, "#ffffff");
      pRect(ctx, -px * 1.6, -ray * 0.55, px * 3.2, ray * 1.1, "#fff5cc");
      const diag = ray * 0.52;
      pRect(ctx, -diag, -diag, px * 2.2, px * 2.2, "#ffd76a");
      pRect(ctx, diag - px * 2.2, -diag, px * 2.2, px * 2.2, "#ffd76a");
      pRect(ctx, -diag, diag - px * 2.2, px * 2.2, px * 2.2, "#ffd76a");
      pRect(ctx, diag - px * 2.2, diag - px * 2.2, px * 2.2, px * 2.2, "#ffd76a");
    }
  }

  ctx.restore();
}

function drawClawList(ctx, list, px) {
  for (const c of list) {
    if (!imgReady(c.img)) continue;
    ctx.save();
    ctx.imageSmoothingEnabled = false;
    ctx.globalAlpha = c.alpha ?? 1;
    ctx.translate(Math.round(c.x), Math.round(c.y));
    ctx.rotate(c.rot || 0);
    if (c.trail === "thrust") {
      pRect(ctx, -px * 12, -px * 2, px * 14, px * 1.5, "#ffffff");
      pRect(ctx, -px * 10, px * 0.5, px * 12, px, "#ff6838");
    } else if (c.trail === "cross_down" || c.trail === "cross_up") {
      const col = c.trail === "cross_down" ? "#ffd76a" : "#ff5233";
      pRect(ctx, -px * 9, -px * 2, px * 11, px * 1.5, "#ffffff");
      pRect(ctx, -px * 11, px * 0.5, px * 10, px, col);
    } else if (c.trail === "orbit") {
      pRect(ctx, -px * 7, -px, px * 8, px, "#eefaff");
    }
    ctx.scale(c.sx, c.sy);
    const w = c.img.naturalWidth;
    const h = c.img.naturalHeight;
    ctx.drawImage(c.img, -Math.round(w / 2), -Math.round(h / 2), w, h);
    ctx.restore();
  }
}

export function drawChoiWorldBack(ctx, state, drawSize, drawSlimeGhostFn) {
  if (!state) return;
  const { px } = state;
  ctx.save();
  ctx.imageSmoothingEnabled = false;

  // 1. 動態地面陰影
  ctx.fillStyle = "rgba(26, 18, 12, 0.34)";
  ctx.beginPath();
  ctx.ellipse(
    Math.round(state.shadowX),
    Math.round(state.shadowY),
    Math.max(12, Math.round((drawSize >= 150 ? 54 : 40) * state.shadowScale)),
    Math.max(5, Math.round((drawSize >= 150 ? 13 : 10) * state.shadowScale)),
    0, 0, Math.PI * 2
  );
  ctx.fill();

  // 2. 地面像素衝擊波環（飛翔脚落地）
  if (state.shockwave) {
    const sw = state.shockwave;
    const rx = Math.round(drawSize * (0.30 + sw.t * 0.62));
    const ry = Math.max(px * 3, Math.round(rx * 0.28));
    pArcEllipse(ctx, sw.x, sw.y, rx, ry, 0, Math.PI * 2, 22, px * 2.4, px * 1.8, "#ffd76a");
    pArcEllipse(ctx, sw.x, sw.y, Math.round(rx * 0.78), Math.round(ry * 0.78), 0, Math.PI * 2, 18, px * 1.6, px * 1.2, "#ffffff");
  }

  // 3. 塵土與風粒子
  for (const p of state.particles) {
    if (p.kind !== "dust" && p.kind !== "wind") continue;
    ctx.globalAlpha = Math.max(0.18, p.life / p.maxLife);
    pRect(ctx, p.x - p.size / 2, p.y - p.size / 2, p.size, p.size, p.color);
  }
  ctx.globalAlpha = 1;

  // 4. 高速殘影
  if (drawSlimeGhostFn && state.afterimages.length > 0) {
    for (const g of state.afterimages) {
      ctx.save();
      ctx.globalAlpha = 0.26 * (g.life / g.maxLife);
      ctx.translate(Math.round(g.x), Math.round(g.y - drawSize * 0.44));
      if (g.rot) ctx.rotate(g.rot);
      ctx.scale(g.sx, g.sy);
      drawSlimeGhostFn(ctx);
      ctx.restore();
    }
  }

  // 5. 龍捲氣旋背層
  if (state.tornado) {
    drawPixelTornadoHalf(ctx, state.tornado, drawSize, px, "back");
  }

  // 6. 飛翔脚斜下俯衝速度線
  if (state.diveLines) {
    const dl = state.diveLines;
    const ang = Math.atan2(dl.dy, dl.dx);
    ctx.save();
    ctx.translate(Math.round(dl.x), Math.round(dl.y));
    ctx.rotate(ang);
    pRect(ctx, -drawSize * 0.85, -px * 5, drawSize * 0.85, px * 1.5, "#eefaff");
    pRect(ctx, -drawSize * 0.65, 0, drawSize * 0.70, px * 2, "#ffd76a");
    pRect(ctx, -drawSize * 0.78, px * 5, drawSize * 0.75, px * 1.5, "#82d8f7");
    ctx.restore();
  }

  ctx.restore();
}

export function drawChoiClawsBehind(ctx, state) {
  if (!state || !state.clawsBehind.length) return;
  drawClawList(ctx, state.clawsBehind, state.px);
}

export function drawChoiClawsFront(ctx, state, drawSize) {
  if (!state) return;
  const { px } = state;
  if (state.rollRing) {
    // 貼著圓球外緣的順時針像素旋轉弧（清晰呈現翻滾方向）
    ctx.save();
    ctx.imageSmoothingEnabled = false;
    const r = Math.round(drawSize * 0.36);
    pArcEllipse(ctx, 0, 0, r, r, -Math.PI * 0.85, -Math.PI * 0.25, 7, px * 1.8, px * 1.8, "#ffffff");
    pArcEllipse(ctx, 0, 0, r, r, Math.PI * 0.15, Math.PI * 0.72, 7, px * 1.6, px * 1.6, "#82d8f7");
    ctx.restore();
  }
  if (state.clawsFront.length) {
    drawClawList(ctx, state.clawsFront, px);
  }
}

export function drawChoiWorldFront(ctx, state, drawSize) {
  if (!state) return;
  const { px } = state;
  ctx.save();
  ctx.imageSmoothingEnabled = false;

  // 1. 龍捲氣旋前層
  if (state.tornado) {
    drawPixelTornadoHalf(ctx, state.tornado, drawSize, px, "front");
  }

  // 2. 飛翔脚頂點四芒星閃光
  if (state.glint) {
    const g = state.glint;
    pRect(ctx, g.x - g.size, g.y - px * 0.8, g.size * 2, px * 1.6, "#ffffff");
    pRect(ctx, g.x - px * 0.8, g.y - g.size, px * 1.6, g.size * 2, "#ffffff");
    pRect(ctx, g.x - Math.round(g.size * 0.5), g.y - Math.round(g.size * 0.5), g.size, g.size, "#ffd76a");
  }

  // 3. 純像素手繪打擊特效（爪痕、斬擊、爆炸）
  for (const h of state.hitEffects) {
    drawPixelHitEffect(ctx, h, px);
  }

  // 4. 飛散火花像素粒子
  for (const p of state.particles) {
    if (p.kind !== "spark") continue;
    ctx.globalAlpha = Math.max(0.15, p.life / p.maxLife);
    pRect(ctx, p.x - p.size / 2, p.y - p.size / 2, p.size, p.size, p.color);
  }

  ctx.restore();
}
