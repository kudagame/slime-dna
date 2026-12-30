// fighterMoves.js — 經典格鬥角色致敬本體招式系統（拳法=泰瑞・柏格、薙刀=千兩狂死郎，後續職業同架構擴充）
// 規則：全像素格對齊（imageSmoothingEnabled = false）、武器繪於本體後方一層自前端揮出、純像素手繪特效無文字占位。

const ASSETS = {
  started: false,
  fistFront: null,
  fistBack: null,
  naginataSheet: null,
};

// naginata_sheet.png 的關鍵格座標（取自 assets/weapon_fx/naginata_frames.json）
const NAGINATA_FRAMES = [
  { x: 1,   y: 1, w: 67, h: 50, ox: -22, oy: -40 }, // p000
  { x: 70,  y: 1, w: 63, h: 55, ox: -23, oy: -44 }, // p001
  { x: 135, y: 1, w: 75, h: 41, ox: -20, oy: -33 }, // p002
  { x: 212, y: 1, w: 79, h: 36, ox: -20, oy: -33 }, // p003
  { x: 293, y: 1, w: 80, h: 44, ox: -20, oy: -27 }, // p004
  { x: 375, y: 1, w: 76, h: 42, ox: -18, oy: -10 }, // p005
  { x: 453, y: 1, w: 76, h: 45, ox: -20, oy: -10 }, // p006
  { x: 531, y: 1, w: 79, h: 28, ox: -23, oy: -7  }, // p007
  { x: 612, y: 1, w: 80, h: 15, ox: -26, oy: -4  }, // p008
  { x: 694, y: 1, w: 80, h: 13, ox: -33, oy: -7  }, // p009（水平直柄薙刀，適合旋轉）
];

function loadImg(src) {
  const im = new Image();
  im.src = src;
  return im;
}

export function initFighterMoves(version = "") {
  if (ASSETS.started) return;
  ASSETS.started = true;
  const q = version ? ("?v=" + encodeURIComponent(version)) : "";
  ASSETS.fistFront     = loadImg("assets/weapon_fx/gpt_parts/fist_front.png" + q);
  ASSETS.fistBack      = loadImg("assets/weapon_fx/gpt_parts/fist_back.png" + q);
  ASSETS.naginataSheet = loadImg("assets/weapon_fx/naginata_sheet.png" + q);
}

function imgReady(im) {
  return Boolean(im && im.complete && im.naturalWidth > 0);
}

const FIGHTER_MOTIONS = new Set([
  "terry_combo",
  "terry_geyser",
  "kyoshiro_dance",
  "kyoshiro_gamajigoku",
]);

export function isFighterMotion(type) {
  return FIGHTER_MOTIONS.has(type);
}

export function getOugiFighterMove(jobId) {
  if (jobId === "monk") return "terry_geyser";
  if (jobId === "naginata") return "kyoshiro_gamajigoku";
  return null;
}

export function startFighterMove(ally, target, moveType, opts = {}) {
  if (!ally || !isFighterMotion(moveType)) return;
  if (!ASSETS.started) initFighterMoves();
  const isSuper = moveType === "terry_geyser" || moveType === "kyoshiro_gamajigoku";
  const totalFrames = isSuper ? 84 : 54;
  ally.weaponFx = null;
  ally.attackAnim = {
    type: moveType,
    timer: totalFrames,
    maxTimer: totalFrames,
    tx: target ? target.x : ally.x + 220,
    ty: target ? target.y : ally.y,
    targetRef: target || null,
    fighter: {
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

// ── 整數像素格繪製工具 ──
function pRect(ctx, x, y, w, h, color) {
  ctx.fillStyle = color;
  ctx.fillRect(Math.round(x), Math.round(y), Math.max(1, Math.round(w)), Math.max(1, Math.round(h)));
}

function pArcEllipse(ctx, cx, cy, rx, ry, a0, a1, steps, thickX, thickY, color) {
  ctx.fillStyle = color;
  const arcLen = Math.abs(a1 - a0) * Math.max(rx, ry);
  const nSteps = Math.max(steps, Math.ceil(arcLen / Math.max(2, Math.min(thickX, thickY) * 0.65)));
  for (let i = 0; i <= nSteps; i++) {
    const a = a0 + (a1 - a0) * (i / nSteps);
    const x = Math.round(cx + Math.cos(a) * rx - thickX * 0.5);
    const y = Math.round(cy + Math.sin(a) * ry - thickY * 0.5);
    ctx.fillRect(x, y, Math.max(1, Math.round(thickX)), Math.max(1, Math.round(thickY)));
  }
}

function spawnDust(fm, x, y, px, count = 3, dirX = -1) {
  const palette = ["#f0e4cc", "#d4c2a1", "#a99374"];
  for (let i = 0; i < count; i++) {
    fm.particles.push({
      kind: "dust",
      x: x + (Math.random() - 0.5) * px * 4,
      y: y + (Math.random() - 0.5) * px * 1.5,
      vx: dirX * (0.9 + Math.random() * 1.4) * (px * 0.45),
      vy: -(0.6 + Math.random() * 1.1) * (px * 0.45),
      size: (2.2 + Math.floor(Math.random() * 2)) * px,
      life: 11 + Math.floor(Math.random() * 6),
      maxLife: 17,
      color: palette[i % palette.length],
    });
  }
}

function spawnSparks(fm, x, y, px, count = 8, colors = ["#ffffff", "#ffd76a", "#ff681a", "#c81d25"]) {
  for (let i = 0; i < count; i++) {
    const a = (Math.PI * 2 * i) / count + (Math.random() - 0.5) * 0.45;
    const spd = (1.6 + Math.random() * 2.5) * (px * 0.72);
    fm.particles.push({
      kind: "spark",
      x, y,
      vx: Math.cos(a) * spd,
      vy: Math.sin(a) * spd - px * 0.4,
      size: (1.2 + (i % 2)) * px,
      life: 9 + Math.floor(Math.random() * 7),
      maxLife: 16,
      color: colors[i % colors.length],
    });
  }
}

function spawnPetals(fm, x, y, px, count = 4) {
  const colors = ["#ff5c77", "#ffd76a", "#fff0f4", "#d92638"];
  for (let i = 0; i < count; i++) {
    fm.particles.push({
      kind: "petal",
      x: x + (Math.random() - 0.5) * px * 10,
      y: y + (Math.random() - 0.5) * px * 8,
      vx: (Math.random() - 0.5) * px * 1.1,
      vy: -(0.5 + Math.random() * 0.9) * px * 0.5,
      size: (1.6 + (i % 2) * 0.6) * px,
      life: 14 + Math.floor(Math.random() * 8),
      maxLife: 22,
      color: colors[i % colors.length],
    });
  }
}

function spawnHitFx(fm, kind, x, y, scale, rot = 0, flipX = false, life = 11) {
  fm.hitEffects.push({ kind, x, y, scale, rot, flipX, life, maxLife: life });
}

function triggerHitOnce(fm, idx, target, hitFn, shakeMs, hitStop = 0) {
  if (fm.firedHits.has(idx)) return;
  fm.firedHits.add(idx);
  if (target && target.alive) {
    target.action = "hit";
    target.actionTimer = Math.max(target.actionTimer || 0, 14);
  }
  if (fm.onShake && shakeMs > 0) fm.onShake(shakeMs, hitStop);
  if (fm.onHit) fm.onHit(idx);
  if (hitFn) hitFn();
}

export function stepFighterMove(ally, drawSize, canvasW, canvasH, tick) {
  const anim = ally?.attackAnim;
  if (!anim || !isFighterMotion(anim.type) || !anim.fighter) return null;
  const fm = anim.fighter;
  const px = Math.max(2, Math.round(drawSize / 44));

  if (fm.lastTick !== tick) {
    fm.lastTick = tick;
    fm.frame = anim.maxTimer - anim.timer;
    if (anim.timer > 0) anim.timer--;

    for (let i = fm.particles.length - 1; i >= 0; i--) {
      const p = fm.particles[i];
      p.x += p.vx;
      p.y += p.vy;
      if (p.kind === "spark") p.vy += px * 0.09;
      if (p.kind === "petal") { p.x += Math.sin(tick * 0.35 + i) * px * 0.2; p.vy += px * 0.03; }
      p.life--;
      if (p.life <= 0) fm.particles.splice(i, 1);
    }
    for (let i = fm.hitEffects.length - 1; i >= 0; i--) {
      fm.hitEffects[i].life--;
      if (fm.hitEffects[i].life <= 0) fm.hitEffects.splice(i, 1);
    }
    for (let i = fm.afterimages.length - 1; i >= 0; i--) {
      fm.afterimages[i].life--;
      if (fm.afterimages[i].life <= 0) fm.afterimages.splice(i, 1);
    }
  }

  const f = fm.frame;
  const tx = anim.tx;
  const ty = anim.ty;
  const target = anim.targetRef;

  let ox = 0, oy = 0, sx = 1, sy = 1, rot = 0;
  let shadowX = ally.x, shadowY = ally.y + 4, shadowScale = 1;
  let dnaView = "battle";
  const weaponsBehind = []; // { kind: "fist"|"nag_rot"|"nag_frame", ... }
  const weaponsFront = [];

  // 專屬世界特效物件
  let burnFlame = null;      // Terry Burn Knuckle 衝拳火焰錐
  let crackArc = null;       // Terry Crack Shoot 空中金紅翻騰弧
  let busterCone = null;     // Terry Buster Wolf 貫穿能量錐
  let powerGeyser = null;    // Terry Power Geyser 三柱高聳能量噴泉
  let groundCrack = null;    // 地面能量裂縫波
  let spinWheel = null;      // Kyoshiro 迴天曲舞 旋轉刀輪
  let fireVortex = null;     // Kyoshiro 火炎曲舞 空中三環烈焰
  let gamaJigoku = null;     // Kyoshiro 大蝦蟆地獄 業火柱＋歌舞伎煙雲
  let shockwave = null;

  const baseScale = drawSize / 64;
  const fistScale = baseScale * 1.48;
  const nagScale  = baseScale * 1.08;

  // ════════════════════════════════════════════════════════════════
  // 拳法（monk）— 泰瑞・柏格 Terry Bogard
  // ════════════════════════════════════════════════════════════════
  if (anim.type === "terry_combo") {
    // 普攻：燃燒指節（Burn Knuckle）→ 碎裂踢（Crack Shoot），54 幀 ~0.9s
    const frontX = tx - Math.round(drawSize * 0.56);
    const frontY = ty;
    const dx = frontX - ally.x;
    const dy = frontY - ally.y;

    if (f < 7) {
      // 1. 低身壓扁蓄勢（燃燒指節起手）
      const t = f / 7;
      ox = -px * 3 * t;
      oy = px * 2.5 * t;
      sx = 1 + 0.28 * t;
      sy = 1 - 0.34 * t;
      weaponsBehind.push({
        kind: "fist", img: ASSETS.fistFront,
        x: drawSize * 0.14 - px * 2 * t, y: px * 2, rot: -0.15, sx: fistScale, sy: fistScale,
      });
      if (f === 2 || f === 5) {
        spawnDust(fm, ally.x - px * 4, ally.y + 4, px, 3, -1);
        spawnSparks(fm, ally.x + px * 4, ally.y - drawSize * 0.32, px, 3, ["#ffd76a", "#ff681a"]);
      }
    } else if (f < 23) {
      // 2. 燃燒指節（Burn Knuckle）：水平貼地火焰火箭衝拳！
      const t = (f - 7) / 16;
      const u = Math.min(1, 1 - Math.pow(1 - t * 1.25, 2));
      ox = dx * u + (t > 0.72 ? px * 5 * Math.sin(((t - 0.72) / 0.28) * Math.PI) : 0);
      oy = dy * u - px * 2.5;
      sx = 1.24;
      sy = 0.80;
      shadowX = ally.x + ox;
      shadowY = ally.y + dy * u + 4;
      shadowScale = 0.96;

      weaponsBehind.push({
        kind: "fist", img: ASSETS.fistFront,
        x: drawSize * 0.42, y: -px * 1, rot: 0, sx: fistScale * 1.12, sy: fistScale * 1.12,
      });
      burnFlame = {
        x: ally.x + ox + drawSize * 0.46,
        y: ally.y + oy - drawSize * 0.44,
        len: drawSize * (0.48 + Math.sin(f * 0.9) * 0.10),
        phase: f % 3,
      };
      if (f % 2 === 0) spawnDust(fm, shadowX - px * 6, shadowY, px, 2, -1);
      if (f % 3 === 0) {
        fm.afterimages.push({ x: ally.x + ox, y: ally.y + oy, rot: 0, sx, sy, life: 5, maxLife: 5 });
      }
      if (f === 19) {
        triggerHitOnce(fm, 0, target, () => {
          spawnHitFx(fm, "blunt", tx - px * 2, ty - drawSize * 0.34, 1.15, 0, false, 11);
          spawnSparks(fm, tx - px * 2, ty - drawSize * 0.34, px, 10, ["#ffffff", "#ffd76a", "#ff681a", "#c81d25"]);
        }, 140, 1);
      }
    } else if (f < 40) {
      // 3. 碎裂踢（Crack Shoot）：敵前高躍前空翻弧線＋拳背重劈！
      const t = (f - 23) / 17;
      if (t < 0.62) {
        // 空中翻騰弧線
        const st = t / 0.62;
        ox = dx + Math.sin(st * Math.PI) * (px * 6);
        oy = dy - Math.sin(st * Math.PI) * (px * 22);
        rot = Math.floor(st * 8) * (Math.PI / 4);
        sx = 0.92;
        sy = 0.92;
        shadowX = ally.x + ox;
        shadowY = frontY + 4;
        shadowScale = 1 - Math.sin(st * Math.PI) * 0.42;
        crackArc = {
          cx: ally.x + ox,
          cy: ally.y + oy - drawSize * 0.42,
          r: drawSize * 0.46,
          t: st,
        };
        weaponsBehind.push({
          kind: "fist", img: ASSETS.fistBack,
          x: drawSize * 0.34, y: -px * 3, rot: 0.4, sx: fistScale * 1.10, sy: fistScale * 1.10,
        });
      } else {
        // 下劈重砸收尾！
        const dt = (t - 0.62) / 0.38;
        const slam = Math.sin(dt * Math.PI);
        ox = dx + px * 7 * (1 - dt * 0.3);
        oy = dy + px * 2 * slam;
        rot = 0;
        sx = 1 + slam * 0.24;
        sy = 1 - slam * 0.20;
        shadowX = ally.x + ox;
        shadowY = frontY + 4;
        weaponsBehind.push({
          kind: "fist", img: ASSETS.fistBack,
          x: drawSize * 0.42, y: px * 4, rot: 0.52, sx: fistScale * 1.22, sy: fistScale * 1.22,
        });
        if (f === 34) {
          triggerHitOnce(fm, 1, target, () => {
            spawnHitFx(fm, "blunt", tx, ty - drawSize * 0.30, 1.38, 0.25, false, 12);
            spawnHitFx(fm, "fire_arc", tx, ty - drawSize * 0.34, 1.25, 0.35, false, 11);
            spawnSparks(fm, tx, ty - drawSize * 0.30, px, 13, ["#ffffff", "#ffd76a", "#ff681a", "#c81d25"]);
            spawnDust(fm, tx, ty + 4, px, 4, 1);
          }, 210, 2);
        }
        if (f === 37) {
          // 若拳法骰出第 3 連擊則無縫觸發追擊傷害
          triggerHitOnce(fm, 2, target, () => {
            spawnHitFx(fm, "blunt", tx + px * 3, ty - drawSize * 0.38, 1.1, -0.2, false, 9);
            spawnSparks(fm, tx, ty - drawSize * 0.36, px, 7, ["#ffffff", "#ffd76a", "#ff681a"]);
          }, 120, 0);
        }
      }
    } else {
      // 4. 後跳歸位
      const t = Math.min(1, (f - 40) / 14);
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
      if (f === 52) spawnDust(fm, ally.x, ally.y + 4, px, 3, 1);
    }
  } else if (anim.type === "terry_geyser") {
    // 奧義／會心／3 連擊：野狼衝擊（Buster Wolf）→ 能量噴泉（Power Geyser），84 幀 ~1.4s
    const frontX = tx - Math.round(drawSize * 0.56);
    const frontY = ty;
    const geyserPos = frontX - Math.round(drawSize * 0.22);
    const dx = frontX - ally.x;
    const dy = frontY - ally.y;

    if (f < 8) {
      // 1. 深蹲聚能
      const t = f / 8;
      ox = -px * 3 * t;
      oy = px * 3 * t;
      sx = 1 + 0.32 * t;
      sy = 1 - 0.36 * t;
      weaponsBehind.push({
        kind: "fist", img: ASSETS.fistFront,
        x: drawSize * 0.12, y: px * 2, rot: -0.1, sx: fistScale, sy: fistScale,
      });
      if (f === 2 || f === 5) {
        spawnDust(fm, ally.x, ally.y + 4, px, 3, -1);
        spawnSparks(fm, ally.x, ally.y - drawSize * 0.35, px, 5, ["#ffffff", "#82d8f7", "#ffd76a"]);
      }
    } else if (f < 28) {
      // 2. 野狼衝擊（Buster Wolf）：疾衝貫穿拳＋能量衝擊錐！
      const t = (f - 8) / 20;
      const dashT = Math.min(1, t / 0.5);
      const u = 1 - (1 - dashT) * (1 - dashT);
      const burstPush = t > 0.55 ? Math.sin(((t - 0.55) / 0.45) * Math.PI) * (px * 7) : 0;
      ox = dx * u + burstPush;
      oy = dy * u - px * 2;
      sx = 1.26;
      sy = 0.78;
      shadowX = ally.x + ox;
      shadowY = ally.y + dy * u + 4;

      weaponsBehind.push({
        kind: "fist", img: ASSETS.fistFront,
        x: drawSize * 0.44 + burstPush * 0.4, y: -px, rot: 0, sx: fistScale * 1.18, sy: fistScale * 1.18,
      });
      busterCone = {
        x: ally.x + ox + drawSize * 0.46,
        y: ally.y + oy - drawSize * 0.44,
        power: t > 0.55 ? 1.45 : 0.85,
        phase: f % 3,
      };
      if (f % 2 === 0 && t < 0.55) {
        fm.afterimages.push({ x: ally.x + ox, y: ally.y + oy, rot: 0, sx, sy, life: 5, maxLife: 5 });
        spawnDust(fm, shadowX - px * 5, shadowY, px, 2, -1);
      }
      if (f === 17) {
        triggerHitOnce(fm, 0, target, () => {
          spawnHitFx(fm, "blunt", tx - px * 3, ty - drawSize * 0.34, 1.15, 0, false, 10);
          spawnSparks(fm, tx, ty - drawSize * 0.34, px, 8, ["#ffffff", "#82d8f7", "#ffd76a"]);
        }, 120, 1);
      }
      if (f === 23) {
        triggerHitOnce(fm, 1, target, () => {
          spawnHitFx(fm, "blast", tx, ty - drawSize * 0.34, 1.15, 0, false, 12);
          spawnSparks(fm, tx, ty - drawSize * 0.34, px, 12, ["#ffffff", "#ffd76a", "#ff681a", "#82d8f7"]);
        }, 190, 2);
      }
    } else if (f < 38) {
      // 3. 後跳拉開半步、高舉烈焰拳背準備砸地！
      const t = (f - 28) / 10;
      ox = (frontX - ally.x) + (geyserPos - frontX) * t;
      oy = dy - Math.sin(t * Math.PI) * (px * 14);
      sx = 0.92;
      sy = 1.16;
      shadowX = ally.x + ox;
      shadowY = frontY + 4;
      shadowScale = 1 - Math.sin(t * Math.PI) * 0.35;
      weaponsBehind.push({
        kind: "fist", img: ASSETS.fistBack,
        x: drawSize * 0.16, y: -drawSize * 0.36, rot: -1.15, sx: fistScale * 1.24, sy: fistScale * 1.24,
      });
      if (f === 34) spawnSparks(fm, ally.x + ox + drawSize * 0.15, ally.y + oy - drawSize * 0.72, px, 7, ["#ffffff", "#ffd76a", "#ff681a"]);
    } else if (f < 68) {
      // 4. 能量噴泉（POWER GEYSER）：拳背猛砸大地 → 敵人腳下連環沖天三柱火焰噴泉！
      const gf = f - 38;
      const slamT = Math.min(1, gf / 4);
      ox = geyserPos - ally.x;
      oy = dy + (gf < 6 ? px * 3 * slamT : 0);
      sx = gf < 7 ? (1 + 0.32 * (1 - gf / 7)) : 1.06;
      sy = gf < 7 ? (1 - 0.34 * (1 - gf / 7)) : 0.94;
      shadowX = geyserPos;
      shadowY = frontY + 4;

      weaponsBehind.push({
        kind: "fist", img: ASSETS.fistBack,
        x: drawSize * 0.36, y: drawSize * 0.24, rot: 1.25, sx: fistScale * 1.25, sy: fistScale * 1.25,
      });

      if (gf >= 2 && gf <= 12) {
        groundCrack = { x0: geyserPos + drawSize * 0.22, x1: tx, y: ty + 4, t: Math.min(1, (gf - 2) / 5) };
      }
      if (gf === 3) {
        spawnDust(fm, geyserPos + drawSize * 0.25, frontY + 4, px, 6, -1);
        spawnDust(fm, geyserPos + drawSize * 0.25, frontY + 4, px, 6, 1);
      }
      if (gf >= 4 && gf <= 27) {
        const gt = (gf - 4) / 23;
        powerGeyser = { x: tx, groundY: ty + 6, t: gt, gf, maxH: Math.min(ty - px * 8, Math.round(drawSize * 1.55)) };
        if (gf % 3 === 0) {
          spawnSparks(fm, tx + (Math.random() - 0.5) * drawSize * 0.6, ty - drawSize * 0.5, px, 4, ["#ffffff", "#ffd76a", "#ff681a"]);
        }
      }
      if (f === 44) {
        triggerHitOnce(fm, 2, target, () => {
          spawnHitFx(fm, "blunt", tx - px * 5, ty - drawSize * 0.32, 1.15, -0.2, false, 10);
        }, 160, 0);
      }
      if (f === 50) {
        triggerHitOnce(fm, 3, target, () => {
          spawnHitFx(fm, "blunt", tx + px * 5, ty - drawSize * 0.42, 1.28, 0.2, false, 10);
        }, 220, 1);
      }
      if (f === 56) {
        shockwave = { x: tx, y: ty + 4, t: 0.4 };
        triggerHitOnce(fm, 4, target, () => {
          spawnHitFx(fm, "blast", tx, ty - drawSize * 0.38, 1.48, 0, false, 14);
          spawnSparks(fm, tx, ty - drawSize * 0.35, px, 16, ["#ffffff", "#ffd76a", "#ff681a", "#c81d25"]);
          spawnDust(fm, tx, ty + 4, px, 6, -1);
          spawnDust(fm, tx, ty + 4, px, 6, 1);
        }, 320, 3);
      }
      if (f >= 57 && f <= 62) {
        shockwave = { x: tx, y: ty + 4, t: (f - 56) / 6 };
      }
    } else {
      // 5. 帥氣後空翻歸位
      const t = Math.min(1, (f - 68) / 16);
      ox = (geyserPos - ally.x) * (1 - t);
      oy = dy * (1 - t) - Math.sin(t * Math.PI) * (px * 20);
      rot = t < 0.86 ? -Math.floor(t * 8) * (Math.PI / 4) : 0;
      if (t >= 0.86) {
        const lt = (t - 0.86) / 0.14;
        sx = 1 + 0.22 * (1 - lt);
        sy = 1 - 0.20 * (1 - lt);
      }
      shadowX = ally.x + ox;
      shadowY = ally.y + dy * (1 - t) + 4;
      shadowScale = 1 - Math.sin(t * Math.PI) * 0.42;
      if (f === 82) spawnDust(fm, ally.x, ally.y + 4, px, 3, 1);
    }

  // ════════════════════════════════════════════════════════════════
  // 薙刀（naginata）— 千兩狂死郎 Kyoshiro Senryo
  // ════════════════════════════════════════════════════════════════
  } else if (anim.type === "kyoshiro_dance") {
    // 普攻：迴天曲舞（Kaiten Kyokubu）→ 薙刀大橫掃，54 幀 ~0.9s
    const frontX = tx - Math.round(drawSize * 0.62);
    const frontY = ty;
    const dx = frontX - ally.x;
    const dy = frontY - ally.y;

    if (f < 6) {
      // 1. 歌舞伎「見得」低蹲起勢
      const t = f / 6;
      ox = -px * 2 * t;
      oy = px * 2.5 * t;
      sx = 1 + 0.26 * t;
      sy = 1 - 0.30 * t;
      weaponsBehind.push({
        kind: "nag_rot", x: drawSize * 0.18, y: -px * 4, rot: -0.65, scale: nagScale,
      });
      if (f === 2 || f === 5) spawnPetals(fm, ally.x, ally.y - drawSize * 0.35, px, 3);
    } else if (f < 25) {
      // 2. 迴天曲舞：躍空水平旋刀連斬！
      const sf = f - 6;
      const t = sf / 19;
      const u = 1 - (1 - t) * (1 - t);
      ox = dx * u;
      oy = dy * u - px * 12 - Math.sin(t * Math.PI) * (px * 6);
      const spinStep = Math.floor(sf / 2) % 6;
      const sxCycle = [1.0, 0.58, -0.58, -1.0, -0.58, 0.58];
      sx = sxCycle[spinStep];
      sy = 1.04;
      if (spinStep === 1 || spinStep === 4) dnaView = "front";
      shadowX = ally.x + ox;
      shadowY = ally.y + dy * u + 4;
      shadowScale = 0.72;

      const nagRot = Math.floor(sf * 1.15) * (Math.PI / 4);
      weaponsBehind.push({
        kind: "nag_rot", x: 0, y: -px * 2, rot: nagRot, scale: nagScale * 1.05,
      });
      spinWheel = {
        cx: ally.x + ox,
        cy: ally.y + oy - drawSize * 0.44,
        rx: drawSize * 0.68,
        ry: drawSize * 0.22,
        phase: sf % 3,
      };
      if (sf % 3 === 0) spawnPetals(fm, ally.x + ox, ally.y + oy - drawSize * 0.38, px, 2);
      if (f === 15) {
        triggerHitOnce(fm, 0, target, () => {
          spawnHitFx(fm, "kabuki_slash", tx - px * 3, ty - drawSize * 0.34, 1.05, -0.3, false, 10);
          spawnSparks(fm, tx, ty - drawSize * 0.34, px, 7, ["#ffffff", "#ffd76a", "#ff4757"]);
        }, 100, 0);
      }
      if (f === 22) {
        triggerHitOnce(fm, 1, target, () => {
          spawnHitFx(fm, "kabuki_slash", tx + px * 3, ty - drawSize * 0.36, 1.15, 0.35, true, 10);
          spawnSparks(fm, tx, ty - drawSize * 0.36, px, 8, ["#ffffff", "#ffd76a", "#ff4757"]);
        }, 110, 0);
      }
    } else if (f < 40) {
      // 3. 落地前踏・薙刀大橫掃！
      const sf = f - 25;
      const t = sf / 15;
      const snap = Math.sin(t * Math.PI);
      ox = dx + snap * (px * 9);
      oy = dy - snap * (px * 2);
      sx = 1 + snap * 0.20;
      sy = 1 - snap * 0.12;
      shadowX = ally.x + ox;
      shadowY = frontY + 4;
      const nfIdx = Math.min(9, Math.floor(t * 10));
      weaponsBehind.push({
        kind: "nag_frame", frameIdx: nfIdx, scale: baseScale * 1.18,
      });
      if (f === 31) {
        triggerHitOnce(fm, 2, target, () => {
          spawnHitFx(fm, "kabuki_slash", tx, ty - drawSize * 0.32, 1.42, -0.18, false, 12);
          spawnHitFx(fm, "fire_arc", tx, ty - drawSize * 0.32, 1.35, -0.18, false, 11);
          spawnSparks(fm, tx, ty - drawSize * 0.32, px, 12, ["#ffffff", "#ffd76a", "#ff4757", "#c81d25"]);
          spawnPetals(fm, tx, ty - drawSize * 0.35, px, 6);
        }, 190, 2);
      }
    } else {
      // 4. 歌舞伎輕躍歸位
      const t = Math.min(1, (f - 40) / 14);
      ox = dx * (1 - t);
      oy = dy * (1 - t) - Math.sin(t * Math.PI) * (px * 16);
      rot = (t > 0.14 && t < 0.84) ? -Math.PI / 8 : 0;
      weaponsBehind.push({
        kind: "nag_rot", x: drawSize * 0.18, y: -px * 3, rot: -0.45, scale: nagScale * 0.96,
      });
      if (t >= 0.86) {
        const lt = (t - 0.86) / 0.14;
        sx = 1 + 0.18 * (1 - lt);
        sy = 1 - 0.16 * (1 - lt);
      }
      shadowX = ally.x + ox;
      shadowY = ally.y + dy * (1 - t) + 4;
      shadowScale = 1 - Math.sin(t * Math.PI) * 0.35;
      if (f === 52) {
        spawnDust(fm, ally.x, ally.y + 4, px, 3, 1);
        spawnPetals(fm, ally.x, ally.y - drawSize * 0.3, px, 3);
      }
    }
  } else if (anim.type === "kyoshiro_gamajigoku") {
    // 奧義／會心：火炎曲舞（Kaen Kyokubu）→ 大蝦蟆地獄（Gama Jigoku），84 幀 ~1.4s
    const frontX = tx - Math.round(drawSize * 0.60);
    const frontY = ty;
    const airH = Math.min(Math.round(drawSize * 0.64), Math.max(48, frontY - Math.round(drawSize * 0.85)));
    const dx = frontX - ally.x;
    const dy = frontY - ally.y;

    if (f < 8) {
      // 1. 深蹲聚炎
      const t = f / 8;
      ox = -px * 2.5 * t;
      oy = px * 2.8 * t;
      sx = 1 + 0.30 * t;
      sy = 1 - 0.34 * t;
      weaponsBehind.push({
        kind: "nag_rot", x: drawSize * 0.18, y: -px * 4, rot: -0.7, scale: nagScale,
      });
      if (f === 2 || f === 6) {
        spawnPetals(fm, ally.x, ally.y - drawSize * 0.35, px, 4);
        spawnSparks(fm, ally.x, ally.y - drawSize * 0.25, px, 4, ["#ffd76a", "#ff5722"]);
      }
    } else if (f < 18) {
      // 2. 高躍至敵前空中（歌舞伎大跳躍）
      const t = (f - 8) / 10;
      const u = 1 - (1 - t) * (1 - t);
      ox = dx * u;
      oy = (frontY - airH - ally.y) * u - Math.sin(t * Math.PI) * (px * 8);
      sx = 0.86;
      sy = 1.24;
      shadowX = ally.x + ox;
      shadowY = ally.y + dy * u + 4;
      shadowScale = 1 - u * 0.40;
      weaponsBehind.push({
        kind: "nag_rot", x: drawSize * 0.16, y: -px * 6, rot: -1.1, scale: nagScale * 1.05,
      });
      if (f === 9) spawnDust(fm, ally.x, ally.y + 4, px, 4, -1);
    } else if (f < 46) {
      // 3. 火炎曲舞（Kaen Kyokubu）：空中旋刃烈焰三連舞！
      const sf = f - 18;
      const wobbleX = Math.round(Math.sin(sf * 0.5) * px * 2.5);
      const wobbleY = Math.round(Math.sin(sf * 0.4) * px * 1.8);
      ox = dx + wobbleX;
      oy = (frontY - airH - ally.y) + wobbleY;

      const spinStep = Math.floor(sf / 2) % 6;
      const sxCycle = [1.0, 0.56, -0.56, -1.0, -0.56, 0.56];
      sx = sxCycle[spinStep];
      sy = 1.05;
      if (spinStep === 1 || spinStep === 4) dnaView = "front";
      shadowX = frontX + wobbleX;
      shadowY = frontY + 4;
      shadowScale = 0.62;

      const nagRot = Math.floor(sf * 1.25) * (Math.PI / 4);
      weaponsBehind.push({
        kind: "nag_rot", x: 0, y: -px * 2, rot: nagRot, scale: nagScale * 1.12,
      });
      fireVortex = {
        cx: ally.x + ox,
        cy: ally.y + oy - drawSize * 0.42,
        groundY: frontY + 4,
        phase: Math.floor(sf / 2) % 3,
        sf,
      };
      if (sf % 3 === 0) spawnPetals(fm, ally.x + ox, ally.y + oy - drawSize * 0.4, px, 2);

      const hitFrames = [24, 32, 40];
      const hIdx = hitFrames.indexOf(f);
      if (hIdx >= 0) {
        triggerHitOnce(fm, hIdx, target, () => {
          const jx = (hIdx - 1) * px * 4;
          const jy = ((hIdx % 2) - 0.5) * px * 5;
          spawnHitFx(fm, "fire_arc", tx + jx, ty - drawSize * 0.34 + jy, 1.15, hIdx % 2 === 0 ? -0.35 : 0.35, hIdx % 2 === 1, 10);
          spawnSparks(fm, tx + jx, ty - drawSize * 0.34 + jy, px, 7, ["#ffffff", "#ffd76a", "#ff5722", "#c81d25"]);
        }, 90, 0);
      }
    } else if (f < 56) {
      // 4. 落地頓刀起陣（薙刀尾端重砸地面召喚業火！）
      const sf = f - 46;
      const t = sf / 10;
      const fallT = Math.min(1, t / 0.55);
      ox = dx - px * 4 * fallT;
      oy = (frontY - airH - ally.y) * (1 - fallT * fallT) + (sf >= 6 ? px * 3 * (1 - (sf - 6) / 4) : 0);
      sx = sf >= 6 ? 1.28 : 0.90;
      sy = sf >= 6 ? 0.72 : 1.16;
      shadowX = ally.x + ox;
      shadowY = frontY + 4;
      shadowScale = 0.65 + fallT * 0.40;
      // 薙刀直立頓地
      weaponsBehind.push({
        kind: "nag_rot", x: drawSize * 0.30, y: -px * 8 + fallT * px * 10, rot: -Math.PI / 2, scale: nagScale * 1.1,
      });
      if (f === 53) {
        shockwave = { x: ally.x + ox + drawSize * 0.25, y: frontY + 4, t: 0.25 };
        groundCrack = { x0: ally.x + ox + drawSize * 0.25, x1: tx, y: ty + 4, t: 1.0 };
        spawnDust(fm, ally.x + ox + drawSize * 0.25, frontY + 4, px, 5, -1);
        spawnPetals(fm, ally.x + ox, frontY - drawSize * 0.3, px, 6);
      }
      if (f === 54 || f === 55) {
        groundCrack = { x0: ally.x + ox + drawSize * 0.25, x1: tx, y: ty + 4, t: 1.0 };
      }
    } else if (f < 72) {
      // 5. 大蝦蟆地獄／血煙曲輪（Gama Jigoku）：赤金業火柱＋歌舞伎煙雲大爆發！
      const gf = f - 56;
      const gt = gf / 16;
      ox = dx - px * 4;
      oy = dy;
      sx = 1.08;
      sy = 0.92;
      shadowX = ally.x + ox;
      shadowY = frontY + 4;
      weaponsBehind.push({
        kind: "nag_rot", x: drawSize * 0.30, y: px * 2, rot: -Math.PI / 2 + 0.15, scale: nagScale * 1.1,
      });
      gamaJigoku = {
        x: tx,
        groundY: ty + 6,
        t: gt,
        gf,
        maxH: Math.min(ty - px * 8, Math.round(drawSize * 1.50)),
      };
      if (gf % 3 === 0) spawnPetals(fm, tx, ty - drawSize * 0.45, px, 4);

      if (f === 58) {
        triggerHitOnce(fm, 3, target, () => {
          spawnHitFx(fm, "fire_arc", tx, ty - drawSize * 0.36, 1.35, -0.3, false, 11);
          spawnSparks(fm, tx, ty - drawSize * 0.36, px, 10, ["#ffffff", "#ffd76a", "#ff4757"]);
        }, 200, 1);
      }
      if (f === 64) {
        shockwave = { x: tx, y: ty + 4, t: 0.5 };
        triggerHitOnce(fm, 4, target, () => {
          spawnHitFx(fm, "blast", tx, ty - drawSize * 0.34, 1.50, 0, false, 14);
          spawnSparks(fm, tx, ty - drawSize * 0.34, px, 16, ["#ffffff", "#ffd76a", "#ff4757", "#c81d25"]);
          spawnPetals(fm, tx, ty - drawSize * 0.40, px, 8);
        }, 310, 3);
      }
      if (f >= 65 && f <= 70) shockwave = { x: tx, y: ty + 4, t: (f - 64) / 6 };
    } else {
      // 6. 歌舞伎華麗後空翻歸位
      const t = Math.min(1, (f - 72) / 12);
      ox = (dx - px * 4) * (1 - t);
      oy = dy * (1 - t) - Math.sin(t * Math.PI) * (px * 20);
      rot = t < 0.85 ? -Math.floor(t * 8) * (Math.PI / 4) : 0;
      weaponsBehind.push({
        kind: "nag_rot", x: drawSize * 0.16, y: -px * 3, rot: -0.45, scale: nagScale * 0.96,
      });
      if (t >= 0.85) {
        const lt = (t - 0.85) / 0.15;
        sx = 1 + 0.22 * (1 - lt);
        sy = 1 - 0.20 * (1 - lt);
      }
      shadowX = ally.x + ox;
      shadowY = ally.y + dy * (1 - t) + 4;
      shadowScale = 1 - Math.sin(t * Math.PI) * 0.42;
      if (f === 82) {
        spawnDust(fm, ally.x, ally.y + 4, px, 3, 1);
        spawnPetals(fm, ally.x, ally.y - drawSize * 0.3, px, 4);
      }
    }
  }

  return {
    ox, oy, sx, sy, rot,
    shadowX, shadowY, shadowScale,
    dnaView,
    useRoundBody: true,
    weaponsBehind,
    weaponsFront,
    burnFlame,
    crackArc,
    busterCone,
    powerGeyser,
    groundCrack,
    spinWheel,
    fireVortex,
    gamaJigoku,
    shockwave,
    particles: fm.particles,
    hitEffects: fm.hitEffects,
    afterimages: fm.afterimages,
    px,
    finished: anim.timer === 0,
  };
}

// ── 繪製武器（拳套／薙刀）──
function drawWeaponItems(ctx, list) {
  for (const w of list) {
    ctx.save();
    ctx.imageSmoothingEnabled = false;
    if (w.kind === "fist" && imgReady(w.img)) {
      ctx.translate(Math.round(w.x), Math.round(w.y));
      if (w.rot) ctx.rotate(w.rot);
      ctx.scale(w.sx, w.sy);
      const iw = w.img.naturalWidth, ih = w.img.naturalHeight;
      ctx.drawImage(w.img, -Math.round(iw / 2), -Math.round(ih / 2), iw, ih);
    } else if (w.kind === "nag_rot" && imgReady(ASSETS.naginataSheet)) {
      const sp = NAGINATA_FRAMES[9]; // p009 水平直柄薙刀
      ctx.translate(Math.round(w.x), Math.round(w.y));
      if (w.rot) ctx.rotate(w.rot);
      ctx.scale(w.scale, w.scale);
      ctx.drawImage(ASSETS.naginataSheet, sp.x, sp.y, sp.w, sp.h, -Math.round(sp.w * 0.42), -Math.round(sp.h / 2), sp.w, sp.h);
    } else if (w.kind === "nag_frame" && imgReady(ASSETS.naginataSheet)) {
      const sp = NAGINATA_FRAMES[w.frameIdx] || NAGINATA_FRAMES[9];
      ctx.scale(w.scale, w.scale);
      // 對齊史萊姆前端握點（[51, 39] 相對 64x64 中心 [32, 32] = [+19, +7]）
      ctx.drawImage(ASSETS.naginataSheet, sp.x, sp.y, sp.w, sp.h, 19 + sp.ox, 7 + sp.oy, sp.w, sp.h);
    }
    ctx.restore();
  }
}

// ── 繪製 Terry 能量噴泉（Power Geyser）三柱高聳像素烈焰 ──
function drawPowerGeyser(ctx, pg, drawSize, px) {
  const { x, groundY, t, gf, maxH } = pg;
  const swell = t < 0.20 ? (t / 0.20) : (t > 0.78 ? Math.max(0, (1 - t) / 0.22) : 1.0);
  const cols = [
    { offX: -Math.round(drawSize * 0.34), hScale: 0.74, wScale: 0.58, delay: 0.08 },
    { offX: 0,                            hScale: 1.00, wScale: 0.88, delay: 0.00 },
    { offX:  Math.round(drawSize * 0.34), hScale: 0.78, wScale: 0.58, delay: 0.12 },
  ];

  ctx.save();
  ctx.imageSmoothingEnabled = false;
  for (let cIdx = 0; cIdx < cols.length; cIdx++) {
    const col = cols[cIdx];
    const localSwell = Math.max(0, Math.min(1, (t - col.delay) / 0.18)) * (t > 0.78 ? Math.max(0, (1 - t) / 0.22) : 1);
    if (localSwell <= 0.05) continue;
    const h = Math.round(maxH * col.hScale * localSwell);
    const baseW = Math.round(drawSize * 0.36 * col.wScale);
    const cx = x + col.offX;
    const steps = 12;
    for (let s = 0; s < steps; s++) {
      const u = s / (steps - 1); // 0 = 底部, 1 = 頂端
      const y = groundY - h * u;
      const segH = Math.max(px * 2, Math.round(h / steps) + px);
      const wave = Math.round(Math.sin(gf * 0.75 + s * 0.9 + cIdx) * px * 2);
      const w = Math.max(px * 3, Math.round(baseW * (1.15 - u * 0.65) + Math.sin(gf * 0.9 + s) * px * 2));
      // 深紅外框 -> 橘紅火焰 -> 亮金中核 -> 純白核心閃電
      pRect(ctx, cx + wave - w * 0.5 - px, y - segH, w + px * 2, segH, "#6b0f0f");
      pRect(ctx, cx + wave - w * 0.5,      y - segH, w,          segH, (s + gf) % 2 === 0 ? "#e63917" : "#ff6b1a");
      pRect(ctx, cx + wave - w * 0.32,     y - segH, w * 0.64,   segH, "#ffd76a");
      if (u < 0.85) {
        pRect(ctx, cx + wave - Math.max(px, w * 0.14), y - segH, Math.max(px * 1.5, w * 0.28), segH, "#ffffff");
      }
    }
  }
  // 底部岩裂爆發光座
  const baseRx = Math.round(drawSize * 0.58 * swell);
  pArcEllipse(ctx, x, groundY, baseRx, Math.max(px * 3, Math.round(baseRx * 0.26)), 0, Math.PI * 2, 18, px * 2.5, px * 2, "#ffd76a");
  pArcEllipse(ctx, x, groundY, Math.round(baseRx * 0.72), Math.max(px * 2, Math.round(baseRx * 0.18)), 0, Math.PI * 2, 14, px * 1.8, px * 1.4, "#ffffff");
  ctx.restore();
}

// ── 繪製 Kyoshiro 火炎曲舞 空中三環烈焰 ──
function drawFireVortexHalf(ctx, fv, drawSize, px, layer) {
  const { cx, cy, groundY, phase, sf } = fv;
  const topY = cy - drawSize * 0.22;
  const botY = groundY - px * 2;
  const tiers = 4;
  ctx.save();
  ctx.imageSmoothingEnabled = false;
  for (let i = 0; i < tiers; i++) {
    const u = i / (tiers - 1);
    const ryC = topY + (botY - topY) * u;
    const rx = Math.round(drawSize * (0.64 - u * 0.30));
    const ry = Math.max(px * 2, Math.round(rx * 0.24));
    const sway = Math.round(Math.sin(sf * 0.6 + i * 1.2) * px * 2.2);
    if (layer === "back") {
      pArcEllipse(ctx, cx + sway, ryC, rx, ry, Math.PI * 1.06, Math.PI * 1.94, 14, px * 2.4, px * 1.8, "#5c0d14");
      pArcEllipse(ctx, cx + sway, ryC, rx - px, ry - px * 0.3, Math.PI * 1.10, Math.PI * 1.90, 12, px * 1.8, px * 1.2, "#b81d25");
    } else {
      const col = (i + phase) % 2 === 0 ? "#ff681a" : "#e62e2e";
      pArcEllipse(ctx, cx + sway, ryC, rx, ry, Math.PI * 0.04, Math.PI * 0.96, 16, px * 2.6, px * 2.2, "#5c0d14");
      pArcEllipse(ctx, cx + sway, ryC, rx - px * 0.5, ry - px * 0.2, Math.PI * 0.08, Math.PI * 0.92, 14, px * 2.0, px * 1.5, col);
      const s0 = Math.PI * (0.14 + ((phase + i) % 3) * 0.22);
      pArcEllipse(ctx, cx + sway, ryC, rx - px * 0.5, ry - px * 0.2, s0, Math.min(Math.PI * 0.88, s0 + Math.PI * 0.32), 7, px * 2.0, px * 1.2, "#ffd76a");
    }
  }
  ctx.restore();
}

// ── 繪製 Kyoshiro 大蝦蟆地獄：歌舞伎煙雲＋赤金業火柱 ──
function drawGamaJigoku(ctx, gj, drawSize, px) {
  const { x, groundY, t, gf, maxH } = gj;
  const swell = t < 0.22 ? (t / 0.22) : (t > 0.78 ? Math.max(0, (1 - t) / 0.22) : 1.0);
  const h = Math.round(maxH * swell);

  ctx.save();
  ctx.imageSmoothingEnabled = false;
  // 1. 兩側翻湧的經典歌舞伎白灰煙雲塊
  const smokeSpots = [
    [-0.48, 0.14, 7], [0.48, 0.14, 7],
    [-0.36, 0.42, 6], [0.36, 0.42, 6],
    [-0.24, 0.72, 5], [0.24, 0.72, 5],
  ];
  for (let i = 0; i < smokeSpots.length; i++) {
    const [oxF, oyF, szF] = smokeSpots[i];
    const sx = x + Math.round(drawSize * oxF + Math.sin(gf * 0.5 + i) * px * 2);
    const sy = groundY - Math.round(h * oyF);
    const sz = Math.round(px * szF * (0.85 + 0.2 * swell));
    pRect(ctx, sx - sz * 0.5 - px, sy - sz * 0.5 - px, sz + px * 2, sz + px * 2, "#4a3f38");
    pRect(ctx, sx - sz * 0.5,      sy - sz * 0.5,      sz,          sz,          "#d9cfc0");
    pRect(ctx, sx - sz * 0.32,     sy - sz * 0.38,     sz * 0.64,   sz * 0.5,    "#f7f1e6");
  }
  // 2. 中央赤金業火巨柱
  const steps = 11;
  const baseW = Math.round(drawSize * 0.52);
  for (let s = 0; s < steps; s++) {
    const u = s / (steps - 1);
    const y = groundY - h * u;
    const segH = Math.max(px * 2, Math.round(h / steps) + px);
    const wave = Math.round(Math.sin(gf * 0.8 + s * 0.85) * px * 2.4);
    const w = Math.max(px * 4, Math.round(baseW * (1.1 - u * 0.55)));
    pRect(ctx, x + wave - w * 0.5 - px, y - segH, w + px * 2, segH, "#4f0810");
    pRect(ctx, x + wave - w * 0.5,      y - segH, w,          segH, (s + gf) % 2 === 0 ? "#c81d25" : "#ff4d24");
    pRect(ctx, x + wave - w * 0.30,     y - segH, w * 0.60,   segH, "#ffd76a");
    if (u < 0.8) pRect(ctx, x + wave - px * 1.5, y - segH, px * 3, segH, "#ffffff");
  }
  ctx.restore();
}

// ── 純像素手繪打擊特效 ──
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

  if (h.kind === "blunt") {
    // 拳法八向星爆衝擊波（白黃核心＋橘紅外角＋裂紋碎片）
    const core = px * Math.max(2, 6.5 - progress * 3.0);
    pRect(ctx, -core * 0.5 - px, -core * 0.5 - px, core + px * 2, core + px * 2, "#8c2614");
    pRect(ctx, -core * 0.5, -core * 0.5, core, core, "#ffd76a");
    const ray = px * (11.5 - progress * 3.5);
    pRect(ctx, -ray, -px * 1.2, ray * 2, px * 2.4, "#ffffff");
    pRect(ctx, -px * 1.2, -ray, px * 2.4, ray * 2, "#ffffff");
    const diag = ray * 0.62;
    for (const [dx, dy] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
      pRect(ctx, dx * diag - px * 1.5, dy * diag - px * 1.5, px * 3, px * 3, "#ff681a");
    }
  } else if (h.kind === "kabuki_slash" || h.kind === "fire_arc") {
    // 薙刀／碎裂踢：銳利像素大弧光（紅金白三層）
    const r = px * 15;
    const outer = h.kind === "fire_arc" ? "#c81d25" : "#4f0810";
    const mid   = h.kind === "fire_arc" ? "#ff681a" : "#ffd76a";
    pArcEllipse(ctx, 0, 0, r, r * 0.52, -Math.PI * 0.78, Math.PI * 0.28, 15, px * 3.6, px * 2.8, outer);
    pArcEllipse(ctx, 0, 0, r, r * 0.52, -Math.PI * 0.74, Math.PI * 0.24, 15, px * 2.6, px * 2.0, mid);
    pArcEllipse(ctx, 0, 0, r, r * 0.52, -Math.PI * 0.62, Math.PI * 0.14, 11, px * 1.6, px * 1.2, "#ffffff");
  } else if (h.kind === "blast") {
    const r = px * (10 + progress * 8);
    for (const a of [0.2, 1.1, 2.0, 2.9, 3.8, 4.7, 5.5]) {
      const sz = px * (3.8 - progress * 1.6);
      pRect(ctx, Math.cos(a) * r * 1.05 - sz * 0.5, Math.sin(a) * r * 0.82 - sz * 0.5, sz, sz, "#2e201c");
    }
    const fireAngles = [0, 0.78, 1.57, 2.35, 3.14, 3.92, 4.71, 5.50];
    for (let i = 0; i < fireAngles.length; i++) {
      const a = fireAngles[i];
      const dist = r * (i % 2 === 0 ? 0.68 : 0.52);
      const sz = px * (5.2 - progress * 1.5);
      pRect(ctx, Math.cos(a) * dist - sz * 0.5, Math.sin(a) * dist * 0.8 - sz * 0.5, sz, sz, i % 2 === 0 ? "#e63917" : "#ff8524");
    }
    const core = px * Math.max(2, 7.2 - progress * 4.2);
    pRect(ctx, -core * 0.5, -core * 0.5, core, core, "#ffd76a");
    if (progress < 0.72) {
      const ray = px * (11.5 - progress * 5.5);
      pRect(ctx, -ray, -px * 0.9, ray * 2, px * 1.8, "#ffffff");
      pRect(ctx, -px * 0.9, -ray * 0.85, px * 1.8, ray * 1.7, "#ffffff");
    }
  }
  ctx.restore();
}

export function drawFighterWorldBack(ctx, state, drawSize, drawSlimeGhostFn) {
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

  // 2. 地面能量裂縫（Power Geyser / Gama Jigoku 起陣）
  if (state.groundCrack) {
    const gc = state.groundCrack;
    const xEnd = gc.x0 + (gc.x1 - gc.x0) * gc.t;
    pRect(ctx, gc.x0, gc.y - px * 1.2, Math.max(px * 4, xEnd - gc.x0), px * 2.4, "#5c0d14");
    pRect(ctx, gc.x0, gc.y - px * 0.6, Math.max(px * 3, xEnd - gc.x0), px * 1.2, "#ffd76a");
  }

  // 3. 地面像素衝擊波環
  if (state.shockwave) {
    const sw = state.shockwave;
    const rx = Math.round(drawSize * (0.30 + sw.t * 0.62));
    const ry = Math.max(px * 3, Math.round(rx * 0.28));
    pArcEllipse(ctx, sw.x, sw.y, rx, ry, 0, Math.PI * 2, 22, px * 2.4, px * 1.8, "#ffd76a");
    pArcEllipse(ctx, sw.x, sw.y, Math.round(rx * 0.78), Math.round(ry * 0.78), 0, Math.PI * 2, 18, px * 1.6, px * 1.2, "#ffffff");
  }

  // 4. 塵土粒子
  for (const p of state.particles) {
    if (p.kind !== "dust") continue;
    ctx.globalAlpha = Math.max(0.18, p.life / p.maxLife);
    pRect(ctx, p.x - p.size / 2, p.y - p.size / 2, p.size, p.size, p.color);
  }
  ctx.globalAlpha = 1;

  // 5. 高速殘影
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

  // 6. 火炎曲舞背層
  if (state.fireVortex) drawFireVortexHalf(ctx, state.fireVortex, drawSize, px, "back");

  // 7. 迴天曲舞背半刀輪
  if (state.spinWheel) {
    const sw = state.spinWheel;
    pArcEllipse(ctx, sw.cx, sw.cy, sw.rx, sw.ry, Math.PI * 1.05, Math.PI * 1.95, 14, px * 2.4, px * 1.8, "#8c1520");
  }

  ctx.restore();
}

export function drawFighterWeaponBehind(ctx, state) {
  if (!state || !state.weaponsBehind.length) return;
  drawWeaponItems(ctx, state.weaponsBehind);
}

export function drawFighterWeaponFront(ctx, state) {
  if (!state || !state.weaponsFront.length) return;
  drawWeaponItems(ctx, state.weaponsFront);
}

export function drawFighterWorldFront(ctx, state, drawSize) {
  if (!state) return;
  const { px } = state;
  ctx.save();
  ctx.imageSmoothingEnabled = false;

  // 1. Terry 燃燒指節衝拳火焰錐
  if (state.burnFlame) {
    const bf = state.burnFlame;
    const steps = 8;
    for (let i = 0; i < steps; i++) {
      const u = i / (steps - 1);
      const x = bf.x - bf.len * u;
      const h = Math.max(px * 2, Math.round(px * (11 - u * 7) + ((i + bf.phase) % 2) * px * 2));
      pRect(ctx, x - px * 2, bf.y - h * 0.5 - px, px * 4, h + px * 2, "#7a1111");
      pRect(ctx, x - px * 1.5, bf.y - h * 0.5, px * 3.5, h, u < 0.35 ? "#ffd76a" : "#ff681a");
      if (u < 0.55) pRect(ctx, x - px, bf.y - h * 0.22, px * 2.5, h * 0.44, "#ffffff");
    }
  }

  // 2. Terry 碎裂踢翻騰弧光
  if (state.crackArc) {
    const ca = state.crackArc;
    const aStart = -Math.PI * 0.85 + ca.t * Math.PI * 0.6;
    pArcEllipse(ctx, ca.cx, ca.cy, ca.r, ca.r * 0.85, aStart, aStart + Math.PI * 0.85, 14, px * 3.2, px * 2.6, "#c81d25");
    pArcEllipse(ctx, ca.cx, ca.cy, ca.r, ca.r * 0.85, aStart + 0.1, aStart + Math.PI * 0.78, 12, px * 2.2, px * 1.8, "#ffd76a");
    pArcEllipse(ctx, ca.cx, ca.cy, ca.r, ca.r * 0.85, aStart + 0.25, aStart + Math.PI * 0.65, 9, px * 1.4, px * 1.1, "#ffffff");
  }

  // 3. Terry 野狼衝擊貫穿能量錐
  if (state.busterCone) {
    const bc = state.busterCone;
    const len = Math.round(drawSize * 0.62 * bc.power);
    for (let i = 0; i < 8; i++) {
      const u = i / 7;
      const x = bc.x + len * (u - 0.25);
      const h = Math.max(px * 2, Math.round(px * (12 * bc.power) * (1 - u * 0.72)));
      pRect(ctx, x - px * 2, bc.y - h * 0.5, px * 4, h, u < 0.4 ? "#82d8f7" : "#ffd76a");
      pRect(ctx, x - px, bc.y - h * 0.24, px * 3, h * 0.48, "#ffffff");
    }
  }

  // 4. Terry 能量噴泉三柱火焰
  if (state.powerGeyser) drawPowerGeyser(ctx, state.powerGeyser, drawSize, px);

  // 5. Kyoshiro 迴天曲舞前刀輪
  if (state.spinWheel) {
    const sw = state.spinWheel;
    pArcEllipse(ctx, sw.cx, sw.cy, sw.rx, sw.ry, Math.PI * 0.05, Math.PI * 0.95, 16, px * 2.8, px * 2.0, "#c81d25");
    pArcEllipse(ctx, sw.cx, sw.cy, sw.rx - px, sw.ry - px * 0.3, Math.PI * 0.12, Math.PI * 0.88, 13, px * 2.0, px * 1.4, "#ffd76a");
    const s0 = Math.PI * (0.15 + sw.phase * 0.2);
    pArcEllipse(ctx, sw.cx, sw.cy, sw.rx - px, sw.ry - px * 0.3, s0, s0 + Math.PI * 0.3, 6, px * 1.6, px * 1.0, "#ffffff");
  }

  // 6. Kyoshiro 火炎曲舞前層
  if (state.fireVortex) drawFireVortexHalf(ctx, state.fireVortex, drawSize, px, "front");

  // 7. Kyoshiro 大蝦蟆地獄業火柱＋歌舞伎煙雲
  if (state.gamaJigoku) drawGamaJigoku(ctx, state.gamaJigoku, drawSize, px);

  // 8. 打擊特效
  for (const h of state.hitEffects) drawPixelHitEffect(ctx, h, px);

  // 9. 火花與歌舞伎花瓣
  for (const p of state.particles) {
    if (p.kind !== "spark" && p.kind !== "petal") continue;
    ctx.globalAlpha = Math.max(0.18, p.life / p.maxLife);
    pRect(ctx, p.x - p.size / 2, p.y - p.size / 2, p.size, p.kind === "petal" ? p.size * 0.65 : p.size, p.color);
  }

  ctx.restore();
}
