// fighterMoves.js — 經典格鬥角色致敬本體招式系統（拳法=泰瑞・柏格、薙刀=千兩狂死郎）
// 規則：
// 1. 全像素格對齊（imageSmoothingEnabled = false，所有特效座標對齊整數 px 網格，絕無平滑向量弧線或漸層）。
// 2. 史萊姆本體全程維持原始色盤，親自衝刺、翻滾、躍空、旋轉、重砸。
// 3. 武器固定繪於本體後方一層、自本體前端向外揮出（絕不脫離本體、絕不垂直插頭）。
// 4. 參考來源（已記錄）：
//    - Terry Bogard (Fatal Fury / KOF): SNK Wiki (Burn Knuckle, Crack Shoot, Buster Wolf, Power Geyser) & Fighters Generation
//    - Kyoshiro Senryo (Samurai Shodown): SNK Wiki (Kaiten Kyokubu, Kaen Kyokubu, Gamajigoku) & Fighters Generation

const ASSETS = {
  started: false,
  fistFront: null,
  fistBack: null,
  naginataSheet: null,
  swordSheet: null,
  dancerSheet: null,
};

// naginata_sheet.png 格座標（取自 assets/weapon_fx/naginata_frames.json）
// p009 (694,1,80,13) 為完整水平長柄薙刀（左側為柄尾、右側為彎曲刀刃）
const NAGINATA_HORIZONTAL = { x: 694, y: 1, w: 80, h: 13 };
// swordsman_sword_sheet.png 格座標（取自 assets/weapon_fx/swordsman_sword_frames.json）
const SWORD_HORIZONTAL = { x: 397, y: 1, w: 44, h: 19 };
const SWORD_CLEAVE     = { x: 170, y: 1, w: 44, h: 36 };
// dancer_sheet.png 格座標（取自 assets/weapon_fx/dancer_frames.json）
const FAN_OPEN = { x: 101, y: 1, w: 23, h: 34 };
const FAN_WIDE = { x: 1,   y: 1, w: 33, h: 29 };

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
  ASSETS.swordSheet    = loadImg("assets/weapon_fx/swordsman_sword_sheet.png" + q);
  ASSETS.dancerSheet   = loadImg("assets/weapon_fx/dancer_sheet.png" + q);
}

// GPT 拳套原圖偏暗紫褐，縮到遊戲尺寸後會變成暗點。
// 保留原圖色相與明暗層次，只把中間調提亮（外框深色保留），讓拳套在 1× 也清楚可辨。
const FIST_BRIGHT = new WeakMap();
function brightFist(img) {
  if (!imgReady(img)) return null;
  if (FIST_BRIGHT.has(img)) return FIST_BRIGHT.get(img);
  const c = document.createElement("canvas");
  c.width = img.naturalWidth;
  c.height = img.naturalHeight;
  const g = c.getContext("2d");
  g.imageSmoothingEnabled = false;
  g.drawImage(img, 0, 0);
  const d = g.getImageData(0, 0, c.width, c.height);
  const p = d.data;
  for (let i = 0; i < p.length; i += 4) {
    if (p[i + 3] < 8) continue;
    const r = p[i], gg = p[i + 1], b = p[i + 2];
    const lum = 0.30 * r + 0.59 * gg + 0.11 * b;
    if (lum < 30) continue; // 保留外框
    const lift = 1.45;
    p[i]     = Math.min(255, Math.round(r * lift + 26));
    p[i + 1] = Math.min(255, Math.round(gg * lift + 16));
    p[i + 2] = Math.min(255, Math.round(b * lift + 24));
  }
  g.putImageData(d, 0, 0);
  FIST_BRIGHT.set(img, c);
  return c;
}

function imgReady(im) {
  return Boolean(im && im.complete && im.naturalWidth > 0);
}

const FIGHTER_MOTIONS = new Set([
  "terry_combo",
  "terry_geyser",
  "kyoshiro_dance",
  "kyoshiro_gamajigoku",
  "haohmaru_combo",
  "haohmaru_tenha",
  "mai_combo",
  "mai_houou",
]);

export function isFighterMotion(type) {
  return FIGHTER_MOTIONS.has(type);
}

export function getOugiFighterMove(jobId) {
  if (jobId === "monk") return "terry_geyser";
  if (jobId === "naginata") return "kyoshiro_gamajigoku";
  if (jobId === "swordsman") return "haohmaru_tenha";
  if (jobId === "dancer") return "mai_houou";
  return null;
}

export function startFighterMove(ally, target, moveType, opts = {}) {
  if (!ally || !isFighterMotion(moveType)) return;
  if (!ASSETS.started) initFighterMoves();
  const isSuper = moveType === "terry_geyser" || moveType === "kyoshiro_gamajigoku"
    || moveType === "haohmaru_tenha" || moveType === "mai_houou";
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

// ── 嚴格整數像素格繪製工具（所有 FX 對齊 px 網格，呈現銳利 16-bit 階梯像素感）──
function snap(v, px) {
  return Math.round(v / px) * px;
}

function pGrid(ctx, x, y, w, h, color, px) {
  ctx.fillStyle = color;
  const gx = snap(x, px);
  const gy = snap(y, px);
  const gw = Math.max(px, Math.round(w / px) * px);
  const gh = Math.max(px, Math.round(h / px) * px);
  ctx.fillRect(gx, gy, gw, gh);
}

// 連貫階梯狀像素弧線：每一塊都強制對齊 px 網格，緊密相接無斷裂且保有清晰像素鋸齒
function pPixelArc(ctx, cx, cy, rx, ry, a0, a1, steps, blockW, blockH, color, px) {
  ctx.fillStyle = color;
  const bw = Math.max(px, Math.round(blockW / px) * px);
  const bh = Math.max(px, Math.round(blockH / px) * px);
  let prevX = null, prevY = null;
  for (let i = 0; i <= steps; i++) {
    const a = a0 + (a1 - a0) * (i / steps);
    const gx = snap(cx + Math.cos(a) * rx - bw * 0.5, px);
    const gy = snap(cy + Math.sin(a) * ry - bh * 0.5, px);
    if (gx === prevX && gy === prevY) continue;
    ctx.fillRect(gx, gy, bw, bh);
    prevX = gx;
    prevY = gy;
  }
}

// 像素火舌（底部寬、頂部尖銳跳動的經典像素火焰形狀）
function pFlameTongue(ctx, cx, cy, scalePx, px, flick = 0) {
  const bx = snap(cx, px);
  const by = snap(cy, px);
  const s = Math.max(1, Math.round(scalePx));
  // 深紅外框
  pGrid(ctx, bx - (s + 2) * px, by - (s + 1) * px, (s * 2 + 4) * px, (s * 2 + 2) * px, "#6e0c14", px);
  pGrid(ctx, bx - (s + 1) * px, by - (s + 3 + flick) * px, (s * 2 + 2) * px, (s + 3 + flick) * px, "#6e0c14", px);
  pGrid(ctx, bx - px, by - (s + 5 + flick) * px, px * 2, px * 2, "#6e0c14", px);
  // 橘紅主焰
  pGrid(ctx, bx - (s + 1) * px, by - s * px, (s * 2 + 2) * px, (s * 2) * px, "#ff5c1a", px);
  pGrid(ctx, bx - s * px, by - (s + 2 + flick) * px, (s * 2) * px, (s + 2 + flick) * px, "#ff5c1a", px);
  pGrid(ctx, bx - px, by - (s + 4 + flick) * px, px * 2, px * 2, "#ff5c1a", px);
  // 金黃內焰
  pGrid(ctx, bx - s * px, by - (s - 1) * px, (s * 2) * px, (s + 1) * px, "#ffd76a", px);
  pGrid(ctx, bx - px, by - (s + 2 + flick) * px, px * 2, (s + 2) * px, "#ffd76a", px);
  // 白熱核心
  pGrid(ctx, bx - px, by - px, px * 2, px * 2, "#ffffff", px);
}

// 像素煙雲團（歌舞伎召喚煙霧、落地塵雲）
function pSmokePuff(ctx, cx, cy, rPx, px, fill = "#f5efe0", shade = "#cfc0a3", outline = "#2b1d17") {
  const r = Math.max(2, Math.round(rPx));
  const bx = snap(cx, px);
  const by = snap(cy, px);
  ctx.fillStyle = outline;
  ctx.fillRect(bx - (r + 1) * px, by - (r - 1) * px, (r * 2 + 2) * px, (r * 2 - 2) * px);
  ctx.fillRect(bx - (r - 1) * px, by - (r + 1) * px, (r * 2 - 2) * px, (r * 2 + 2) * px);
  ctx.fillRect(bx - r * px, by - r * px, r * 2 * px, r * 2 * px);
  ctx.fillStyle = fill;
  ctx.fillRect(bx - r * px, by - (r - 1) * px, r * 2 * px, (r * 2 - 2) * px);
  ctx.fillRect(bx - (r - 1) * px, by - r * px, (r * 2 - 2) * px, r * 2 * px);
  ctx.fillStyle = shade;
  ctx.fillRect(bx - (r - 1) * px, by + Math.max(0, r - 2) * px, (r * 2 - 2) * px, 2 * px);
}

// ── 粒子生成 ──
function spawnDust(fm, x, y, px, count = 3, dirX = -1) {
  const palette = ["#f0e4cc", "#d4c2a1", "#a99374"];
  for (let i = 0; i < count; i++) {
    fm.particles.push({
      kind: "dust",
      x: x + (Math.random() - 0.5) * px * 4,
      y: y + (Math.random() - 0.5) * px * 1.5,
      vx: dirX * (0.9 + Math.random() * 1.4) * (px * 0.45),
      vy: -(0.6 + Math.random() * 1.1) * (px * 0.45),
      size: (2 + (i % 2)) * px,
      life: 10 + Math.floor(Math.random() * 6),
      maxLife: 16,
      color: palette[i % palette.length],
    });
  }
}

function spawnSparks(fm, x, y, px, count = 8, colors = ["#ffffff", "#ffd76a", "#ff681a", "#c81d25"]) {
  for (let i = 0; i < count; i++) {
    const a = (Math.PI * 2 * i) / count + (Math.random() - 0.5) * 0.4;
    const spd = (1.5 + Math.random() * 2.4) * (px * 0.7);
    fm.particles.push({
      kind: "spark",
      x, y,
      vx: Math.cos(a) * spd,
      vy: Math.sin(a) * spd - px * 0.35,
      size: (1 + (i % 2)) * px,
      life: 9 + Math.floor(Math.random() * 6),
      maxLife: 15,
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
      vx: (Math.random() - 0.5) * px * 0.9,
      vy: -(0.4 + Math.random() * 0.9) * px * 0.5,
      size: 2 * px,
      life: 18 + Math.floor(Math.random() * 10),
      maxLife: 28,
      color: colors[i % colors.length],
    });
  }
}

function spawnHit(fm, kind, x, y, opts = {}) {
  fm.hitEffects.push({
    kind,
    x, y,
    angle: opts.angle || 0,
    scale: opts.scale || 1,
    life: opts.life || 12,
    maxLife: opts.life || 12,
    color: opts.color || "#ff681a",
  });
}

function pushAfterimage(fm, x, y, sx, sy, rot) {
  fm.afterimages.push({ x, y, sx, sy, rot, life: 7, maxLife: 7 });
  if (fm.afterimages.length > 5) fm.afterimages.shift();
}

function triggerHit(fm, hitIdx, shakeMs, hitStop) {
  if (fm.firedHits.has(hitIdx)) return;
  fm.firedHits.add(hitIdx);
  if (fm.onShake) fm.onShake(shakeMs, hitStop);
  if (fm.onHit) fm.onHit(hitIdx);
}

// ── 可愛厚重像素風・歌舞伎大蝦蟆（26x20 點陣圖，對齊遊戲史萊姆／敵人像素質感）──
const TOAD_PALETTE = {
  K: "#1b120e",
  D: "#2a5220",
  G: "#4b8533",
  L: "#78b848",
  C: "#f4e4a8",
  S: "#d4bc76",
  W: "#ffffff",
  Y: "#ffd76a",
  R: "#d92638",
  M: "#4f0c14",
  O: "#ff7a22",
};

const TOAD_CLOSED = [
  "......KKKK......KKKK......",
  ".....KGGGGK....KGGGGK.....",
  "....KGYYYYGK..KGYYYYGK....",
  "...KGYKKKKYGGGGGYKKKKYGK..",
  "...KGYWKKWYGGGGGYWKKWYGK..",
  "..KGGYYYYGGGGLLGGGGYYYYGGK",
  ".KGGGGRRGGGGGGGGGGGGRRGGGK",
  ".KGGGRRRGGGLGGGGGLGGRRRGGK",
  "KGGGGRRGGGGGGGGGGGGGGRRGGK",
  "KGGDDKKKKKKKKKKKKKKKKDDGGK",
  "KGDGGCCCCCCCCCCCCCCCCGGDGK",
  "KGDGCCCCCCCCCCCCCCCCCCGDGK",
  "KGDGCCCCSSCCCCCCSSCCCCGDGK",
  ".KDGCCCCCCCCCCCCCCCCCCGDK.",
  ".KDGCCCSSCCCCCCCCSSCCCGDK.",
  "..KDKGGCCCCCCCCCCCCGGKDK..",
  ".KGGKDDKSSSSSSSSSSKDDKGGK.",
  "KGLGK..KKKKKKKKKKKK..KGLGK",
  "KKKK..................KKKK",
];

const TOAD_ROAR = [
  "......KKKK......KKKK......",
  ".....KGGGGK....KGGGGK.....",
  "....KGOOOOGK..KGOOOOGK....",
  "...KGOYKKYOGGGGGGOYKKYOGK.",
  "...KGOWKKWOGGGGGOWKKWOGK..",
  "..KGGYYYYGGGGLLGGGGYYYYGGK",
  ".KGGGGRRGGGGGGGGGGGGRRGGGK",
  ".KGGGRRRGGGLGGGGGLGGRRRGGK",
  "KGGGGRRGGGGGGGGGGGGGGRRGGK",
  "KGGDKKKKKKKKKKKKKKKKKKDGGK",
  "KGGDKMMMMMMMMMMMMMMMMKDGGK",
  "KGDGKMMMRRRRRRRRRRMMMKDGGK",
  "KGDGKKKKKKKKKKKKKKKKKKDGGK",
  "KGDGGCCCCCCCCCCCCCCCCGGDGK",
  ".KDGCCCCCCCCCCCCCCCCCCGDK.",
  ".KDGCCCSSCCCCCCCCSSCCCGDK.",
  "..KDKGGCCCCCCCCCCCCGGKDK..",
  ".KGGKDDKSSSSSSSSSSKDDKGGK.",
  "KGLGK..KKKKKKKKKKKK..KGLGK",
  "KKKK..................KKKK",
];

function drawPixelToad(ctx, toad, px) {
  const rows = toad.roar ? TOAD_ROAR : TOAD_CLOSED;
  const h = rows.length;
  const w = rows[0].length;
  const pSize = Math.max(3, Math.round(px * 1.32));
  ctx.save();
  ctx.imageSmoothingEnabled = false;
  ctx.translate(Math.round(toad.x), Math.round(toad.y));
  if (toad.sx !== 1 || toad.sy !== 1) ctx.scale(toad.sx, toad.sy);
  const startX = -Math.round((w * pSize) / 2);
  const startY = -Math.round(h * pSize);
  for (let r = 0; r < h; r++) {
    const line = rows[r];
    for (let c = 0; c < line.length; c++) {
      const ch = line[c];
      if (ch === ".") continue;
      const col = TOAD_PALETTE[ch];
      if (!col) continue;
      ctx.fillStyle = col;
      ctx.fillRect(startX + c * pSize, startY + r * pSize, pSize, pSize);
    }
  }
  ctx.restore();
}

// ── 每幀更新並回傳繪製狀態 ──
export function stepFighterMove(ally, drawSize, W, H, battleTick) {
  const anim = ally.attackAnim;
  if (!anim || !isFighterMotion(anim.type) || !anim.fighter) return null;
  const fm = anim.fighter;
  const px = Math.max(2, Math.round(drawSize / 48));

  const shouldAdvance = fm.lastTick !== battleTick;
  if (shouldAdvance) {
    fm.lastTick = battleTick;
    if (anim.timer > 0) anim.timer--;
    fm.frame = anim.maxTimer - anim.timer;
    for (let i = fm.particles.length - 1; i >= 0; i--) {
      const p = fm.particles[i];
      p.x += p.vx;
      p.y += p.vy;
      if (p.kind === "spark") p.vy += px * 0.12;
      else if (p.kind === "dust") { p.vx *= 0.90; p.vy *= 0.92; }
      else if (p.kind === "petal") { p.vx += Math.sin(fm.frame * 0.4 + i) * 0.15; p.vy += px * 0.03; }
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
  const target = anim.targetRef;
  const tx = target ? target.x : anim.tx;
  const ty = target ? target.y : anim.ty;
  const dx = tx - ally.x;
  const dy = ty - ally.y;
  const meleeDx = dx - drawSize * 0.42;

  let ox = 0, oy = 0, sx = 1, sy = 1, rot = 0;
  let shadowX = ally.x, shadowY = ally.y + 4, shadowScale = 1;
  let dnaView = "battle";
  const weaponsBehind = [];
  const weaponsFront = [];

  let burnFlame = null;
  let crackArc = null;
  let busterBurst = null;
  let powerGeyser = null;
  let groundCrack = null;
  let kabukiSlashArc = null;
  let fireSpinFlames = null;
  let giantToad = null;
  let smokeClouds = [];
  let shockwave = null;
  let haohTornado = null;
  let kogetsuCrescent = null;
  let tenhaCross = null;
  let kachousenFan = null;
  let ryuuenRing = null;
  let shinobibachiFlame = null;
  let hououWings = null;

  // 拳套原圖高 18px；以史萊姆原生比例（48px）計約 20px 高，1× 也看得清楚
  const fistScale = px * 1.12;
  // 近側右手（繪於本體上層 weaponsFront）：護腕略壓在史萊姆前緣呈現立體前景感
  const fistRightX = drawSize * 0.22 + 26 * fistScale * 0.35;
  // 遠側左手（繪於本體後層 weaponsBehind，垂直鏡像為左手）
  const fistLeftX = drawSize * 0.26 + 26 * fistScale * 0.35;
  // 薙刀原圖長 80px：放大到約 1.7 倍史萊姆身長，長柄與前端彎刃清楚可辨
  const nagScale = (drawSize / 66) * 1.42;
  // 劍士太刀原圖 44x19：比舊版新月更大更厚實
  const swordScale = (drawSize / 48) * 1.16;
  // 踊屋神樂扇原圖 23x34：1× 下鮮明可辨
  const fanScale = px * 0.92;

  // =========================================================================
  // 1. 拳法 普攻：泰瑞・柏格【燃燒指節 → 碎裂踢】(terry_combo, 54 幀 ~0.9s)
  // =========================================================================
  if (anim.type === "terry_combo") {
    if (f <= 6) {
      const t = f / 6;
      ox = -px * 3 * t;
      oy = px * 2 * t;
      sx = 1 + 0.24 * t;
      sy = 1 - 0.26 * t;
      weaponsFront.push({
        kind: "fist", img: ASSETS.fistFront,
        x: fistRightX, y: px * 5, rot: 0, sx: fistScale, sy: fistScale, flipY: false,
      });
      if (shouldAdvance && f === 3) {
        spawnDust(fm, ally.x - px * 6, ally.y + 4, px, 3, -1);
        spawnSparks(fm, ally.x + drawSize * 0.30, ally.y - drawSize * 0.36, px, 5, ["#ffffff", "#ffd76a", "#ff681a"]);
      }
      shadowX = ally.x + ox; shadowY = ally.y + 4; shadowScale = 1 + 0.16 * t;
    } else if (f <= 16) {
      const t = (f - 6) / 10;
      const ease = 1 - Math.pow(1 - t, 2.2);
      ox = -px * 3 + (meleeDx + px * 5) * ease;
      oy = dy * ease - Math.sin(t * Math.PI) * px * 2.5;
      sx = 1.32 - 0.08 * t;
      sy = 0.76 + 0.06 * t;
      weaponsFront.push({
        kind: "fist", img: ASSETS.fistFront,
        x: fistRightX, y: px * 5, rot: 0, sx: fistScale * 1.12, sy: fistScale * 1.05, flipY: false,
      });
      burnFlame = {
        x: ally.x + ox + drawSize * 1.55,
        y: ally.y + oy - drawSize * 0.40,
        len: drawSize * (0.48 + 0.38 * ease),
        phase: f,
      };
      if (shouldAdvance && (f === 9 || f === 13)) {
        pushAfterimage(fm, ally.x + ox, ally.y + oy, sx, sy, 0);
        spawnDust(fm, ally.x + ox - px * 8, ally.y + dy * ease + 4, px, 2, -1);
      }
      if (shouldAdvance && f === 16) {
        triggerHit(fm, 0, 140, 3);
        spawnHit(fm, "fire_punch", tx - px * 3, ty - drawSize * 0.40, { scale: 1.15, life: 12 });
        spawnSparks(fm, tx - px * 2, ty - drawSize * 0.40, px, 10, ["#ffffff", "#ffd76a", "#ff681a", "#c81d25"]);
      }
      shadowX = ally.x + ox; shadowY = ally.y + dy * ease + 4; shadowScale = 1.05;
    } else if (f <= 23) {
      const t = (f - 16) / 7;
      ox = meleeDx + px * 2 - px * 8 * t;
      oy = dy + px * 2 * t;
      sx = 1.24 - 0.04 * t;
      sy = 0.78 - 0.06 * t;
      weaponsFront.push({
        kind: "fist", img: ASSETS.fistFront,
        x: fistRightX, y: px * 5, rot: 0, sx: fistScale, sy: fistScale, flipY: false,
      });
      if (f <= 19) {
        burnFlame = {
          x: ally.x + ox + drawSize * 1.45,
          y: ally.y + oy - drawSize * 0.40,
          len: drawSize * (0.65 - (f - 16) * 0.14),
          phase: f,
        };
      }
      shadowX = ally.x + ox; shadowY = ally.y + dy + 4; shadowScale = 1.1;
    } else if (f <= 34) {
      const t = (f - 23) / 11;
      ox = (meleeDx - px * 6) + px * 11 * t;
      oy = dy - Math.sin(t * Math.PI) * (px * 22);
      rot = Math.floor(t * 8) * (Math.PI / 4);
      sx = 0.94 + Math.sin(t * Math.PI) * 0.12;
      sy = 1.08 - Math.sin(t * Math.PI) * 0.10;
      crackArc = {
        cx: ally.x + ox + px * 4,
        cy: ally.y + oy - drawSize * 0.38,
        r: drawSize * 0.45,
        t,
      };
      if (shouldAdvance && (f === 26 || f === 30)) {
        pushAfterimage(fm, ally.x + ox, ally.y + oy, sx, sy, rot);
      }
      if (shouldAdvance && f === 34) {
        triggerHit(fm, 1, 185, 4);
        spawnHit(fm, "fire_arc", tx - px * 2, ty - drawSize * 0.42, { scale: 1.32, life: 13 });
        spawnHit(fm, "blast", tx, ty - drawSize * 0.36, { scale: 0.95, life: 12 });
        spawnSparks(fm, tx, ty - drawSize * 0.38, px, 14, ["#ffffff", "#ffd76a", "#ff681a", "#c81d25"]);
        spawnDust(fm, tx - px * 6, ty + 4, px, 5, -1);
      }
      shadowX = ally.x + ox; shadowY = ally.y + dy + 4; shadowScale = Math.max(0.45, 1 - Math.sin(t * Math.PI) * 0.5);
    } else if (f <= 42) {
      const t = (f - 34) / 8;
      ox = meleeDx + px * 5;
      oy = dy;
      sx = 1 + 0.24 * (1 - t);
      sy = 1 - 0.22 * (1 - t);
      weaponsBehind.push({
        kind: "fist", img: ASSETS.fistBack,
        x: fistLeftX, y: px * 2, rot: 0, sx: fistScale, sy: fistScale, flipY: true,
      });
      if (f <= 37) {
        shockwave = { x: tx, y: ty + 2, t: (f - 34) / 4 };
      }
      shadowX = ally.x + ox; shadowY = ally.y + dy + 4; shadowScale = 1 + 0.16 * (1 - t);
    } else {
      const t = Math.min(1, (f - 42) / 11);
      ox = (meleeDx + px * 5) * (1 - t);
      oy = dy * (1 - t) - Math.sin(t * Math.PI) * (px * 13);
      rot = t < 0.85 ? -0.18 * Math.sin(t * Math.PI) : 0;
      if (t >= 0.85) {
        const lt = (t - 0.85) / 0.15;
        sx = 1 + 0.18 * (1 - lt);
        sy = 1 - 0.16 * (1 - lt);
      }
      shadowX = ally.x + ox; shadowY = ally.y + dy * (1 - t) + 4;
      shadowScale = 1 - Math.sin(t * Math.PI) * 0.35;
      if (shouldAdvance && f === 52) spawnDust(fm, ally.x, ally.y + 4, px, 3, 1);
    }
  }

  // =========================================================================
  // 2. 拳法 奧義：泰瑞・柏格【野狼衝擊 → 能量噴泉】(terry_geyser, 84 幀 ~1.4s)
  // =========================================================================
  else if (anim.type === "terry_geyser") {
    if (f <= 8) {
      const t = f / 8;
      ox = -px * 5 * t;
      oy = px * 2.5 * t;
      sx = 1 + 0.28 * t;
      sy = 1 - 0.28 * t;
      weaponsFront.push({
        kind: "fist", img: ASSETS.fistFront,
        x: fistRightX, y: px * 5, rot: 0, sx: fistScale, sy: fistScale, flipY: false,
      });
      if (shouldAdvance && (f === 2 || f === 5 || f === 7)) {
        spawnSparks(fm, ally.x + ox + drawSize * 0.30, ally.y - drawSize * 0.36, px, 4, ["#ffffff", "#7ce8ff", "#ffd76a"]);
      }
      if (shouldAdvance && f === 4) spawnDust(fm, ally.x - px * 8, ally.y + 4, px, 4, -1);
      shadowX = ally.x + ox; shadowY = ally.y + 4; shadowScale = 1 + 0.18 * t;
    } else if (f <= 17) {
      const t = (f - 8) / 9;
      const ease = 1 - Math.pow(1 - t, 2.5);
      ox = -px * 5 + (meleeDx + px * 7) * ease;
      oy = dy * ease;
      sx = 1.38 - 0.08 * t;
      sy = 0.72 + 0.06 * t;
      weaponsBehind.push({
        kind: "fist", img: ASSETS.fistFront,
        x: fistLeftX, y: px * 1, rot: 0, sx: fistScale * 1.12, sy: fistScale * 1.05, flipY: true,
      });
      busterBurst = {
        mode: "lance",
        x: ally.x + ox + drawSize * 0.98,
        y: ally.y + oy - drawSize * 0.40,
        power: 0.65 + 0.5 * ease,
        phase: f,
      };
      if (shouldAdvance && (f === 10 || f === 13 || f === 16)) {
        pushAfterimage(fm, ally.x + ox, ally.y + oy, sx, sy, 0);
      }
      if (shouldAdvance && f === 16) {
        triggerHit(fm, 0, 140, 3);
        spawnHit(fm, "buster_hit", tx - px * 2, ty - drawSize * 0.40, { scale: 1.1, life: 11 });
        spawnSparks(fm, tx, ty - drawSize * 0.40, px, 10, ["#ffffff", "#7ce8ff", "#38b6ff", "#ffd76a"]);
      }
      shadowX = ally.x + ox; shadowY = ally.y + dy * ease + 4; shadowScale = 1.05;
    } else if (f <= 27) {
      const t = (f - 17) / 10;
      ox = meleeDx + px * 7 - px * 5 * t;
      oy = dy;
      sx = 1.30 - 0.16 * t;
      sy = 0.76 + 0.14 * t;
      weaponsFront.push({
        kind: "fist", img: ASSETS.fistFront,
        x: fistRightX, y: px * 5, rot: 0, sx: fistScale * 1.18, sy: fistScale * 1.12, flipY: false,
      });
      busterBurst = {
        mode: "burst",
        x: ally.x + ox + drawSize * 0.98,
        y: ally.y + oy - drawSize * 0.40,
        power: Math.max(0.25, 1.35 - t * 0.78),
        phase: f,
      };
      if (shouldAdvance && f === 22) {
        triggerHit(fm, 1, 190, 4);
        spawnHit(fm, "buster_hit", tx + px * 2, ty - drawSize * 0.42, { scale: 1.45, life: 13 });
        spawnSparks(fm, tx, ty - drawSize * 0.42, px, 14, ["#ffffff", "#7ce8ff", "#ffd76a", "#ff681a"]);
      }
      shadowX = ally.x + ox; shadowY = ally.y + dy + 4; shadowScale = 1.08;
    } else if (f <= 39) {
      const t = (f - 27) / 12;
      ox = (meleeDx + px * 2) - px * 14 * t;
      oy = dy - Math.sin(t * Math.PI) * (px * 15);
      rot = -0.22 * Math.sin(t * Math.PI);
      sx = 0.90 + 0.14 * t;
      sy = 1.14 - 0.12 * t;
      weaponsFront.push({
        kind: "fist", img: ASSETS.fistBack,
        x: fistRightX, y: -px * 2 + px * 6 * t, rot: 0.38 * t, sx: fistScale * 1.10, sy: fistScale * 1.10, flipY: false,
      });
      if (shouldAdvance && (f === 32 || f === 36)) {
        spawnSparks(fm, ally.x + ox + drawSize * 0.28, ally.y + oy - drawSize * 0.36, px, 5, ["#ffffff", "#ffd76a", "#ff681a"]);
      }
      shadowX = ally.x + ox; shadowY = ally.y + dy + 4;
      shadowScale = Math.max(0.55, 1 - Math.sin(t * Math.PI) * 0.42);
    } else if (f <= 45) {
      const t = (f - 39) / 6;
      ox = meleeDx - px * 12;
      oy = dy + px * 2;
      sx = 1.34 - 0.08 * t;
      sy = 0.68 + 0.08 * t;
      weaponsFront.push({
        kind: "fist", img: ASSETS.fistBack,
        x: fistRightX, y: px * 7, rot: 0.52, sx: fistScale * 1.16, sy: fistScale * 1.16, flipY: false,
      });
      groundCrack = {
        x0: ally.x + ox + drawSize * 0.28,
        x1: tx + px * 6,
        y: ty + 3,
        t: Math.min(1, t * 1.35),
      };
      shockwave = { x: ally.x + ox + drawSize * 0.26, y: ty + 3, t };
      if (shouldAdvance && f === 41) {
        if (fm.onShake) fm.onShake(220, 4);
        spawnDust(fm, ally.x + ox + px * 8, ty + 4, px, 6, 1);
        spawnSparks(fm, ally.x + ox + drawSize * 0.32, ty, px, 10, ["#ffffff", "#ffd76a", "#ff681a"]);
      }
      shadowX = ally.x + ox; shadowY = ally.y + dy + 4; shadowScale = 1.22;
    } else if (f <= 69) {
      const t = (f - 45) / 24;
      const pulse = Math.sin((f - 45) * 0.9);
      ox = meleeDx - px * 12 - px * 2 * Math.max(0, pulse);
      oy = dy + px * 1.5;
      sx = 1.22 + 0.10 * pulse;
      sy = 0.80 - 0.08 * pulse;
      weaponsFront.push({
        kind: "fist", img: ASSETS.fistBack,
        x: fistRightX, y: px * 6, rot: 0.45, sx: fistScale * 1.12, sy: fistScale * 1.12, flipY: false,
      });
      powerGeyser = { x: tx, y: ty + 4, t, frame: f };
      shockwave = { x: tx, y: ty + 3, t: (t * 2.4) % 1 };
      if (shouldAdvance && f === 46) {
        triggerHit(fm, 2, 180, 3);
        spawnHit(fm, "fire_punch", tx - px * 6, ty - drawSize * 0.48, { scale: 1.2, life: 11 });
        spawnSparks(fm, tx, ty - drawSize * 0.55, px, 10, ["#ffffff", "#ffd76a", "#ff681a", "#c81d25"]);
      } else if (shouldAdvance && f === 53) {
        triggerHit(fm, 3, 210, 4);
        spawnHit(fm, "blast", tx + px * 6, ty - drawSize * 0.60, { scale: 1.3, life: 12 });
        spawnSparks(fm, tx, ty - drawSize * 0.70, px, 12, ["#ffffff", "#ffd76a", "#ff681a", "#c81d25"]);
      } else if (shouldAdvance && f === 60) {
        triggerHit(fm, 4, 260, 5);
        spawnHit(fm, "blast", tx, ty - drawSize * 0.52, { scale: 1.55, life: 14 });
        spawnSparks(fm, tx, ty - drawSize * 0.65, px, 18, ["#ffffff", "#ffd76a", "#ff681a", "#c81d25"]);
        spawnDust(fm, tx, ty + 4, px, 6, 1);
      }
      shadowX = ally.x + ox; shadowY = ally.y + dy + 4; shadowScale = 1.16;
    } else {
      const t = Math.min(1, (f - 69) / 14);
      ox = (meleeDx - px * 12) * (1 - t);
      oy = dy * (1 - t) - Math.sin(t * Math.PI) * (px * 20);
      rot = t < 0.85 ? -Math.floor(t * 8) * (Math.PI / 4) : 0;
      if (t >= 0.85) {
        const lt = (t - 0.85) / 0.15;
        sx = 1 + 0.22 * (1 - lt);
        sy = 1 - 0.20 * (1 - lt);
      }
      shadowX = ally.x + ox; shadowY = ally.y + dy * (1 - t) + 4;
      shadowScale = 1 - Math.sin(t * Math.PI) * 0.42;
      if (shouldAdvance && f === 82) spawnDust(fm, ally.x, ally.y + 4, px, 4, 1);
    }
  }

  // =========================================================================
  // 3. 薙刀 普攻：千兩狂死郎【迴天曲舞 → 大橫掃】(kyoshiro_dance, 54 幀 ~0.9s)
  // =========================================================================
  else if (anim.type === "kyoshiro_dance") {
    if (f <= 5) {
      const t = f / 5;
      ox = -px * 2 * t;
      oy = px * 2 * t;
      sx = 1 + 0.22 * t;
      sy = 1 - 0.24 * t;
      weaponsBehind.push({
        kind: "nag", x: drawSize * 0.20, y: px * 2, rot: -0.45, scale: nagScale,
      });
      if (shouldAdvance && f === 3) spawnPetals(fm, ally.x, ally.y - drawSize * 0.4, px, 4);
      shadowX = ally.x + ox; shadowY = ally.y + 4; shadowScale = 1 + 0.14 * t;
    } else if (f <= 24) {
      const t = (f - 5) / 19;
      const moveEase = Math.min(1, t * 2.0);
      const danceBounce = Math.abs(Math.sin(t * Math.PI * 3)) * px * 11;
      ox = (meleeDx - px * 6) * moveEase;
      oy = dy * moveEase - danceBounce;
      // 真正的迴旋：本體左右傾斜＋上下彈跳，薙刀在前方繞圈揮舞；不再長時間壓扁
      const spinPhase = t * Math.PI * 4;
      sx = 1 + Math.cos(spinPhase) * 0.06;
      sy = 1 - Math.cos(spinPhase) * 0.04;
      rot = Math.round(Math.sin(spinPhase) * 3) * 0.13;
      const nagAngle = -0.30 + Math.sin(spinPhase) * 0.78;
      weaponsBehind.push({
        kind: "nag", x: drawSize * 0.12, y: px * 1, rot: nagAngle, scale: nagScale * 1.02,
      });
      kabukiSlashArc = {
        cx: ally.x + ox + drawSize * 0.44,
        cy: ally.y + oy - drawSize * 0.40,
        rx: drawSize * 0.46,
        ry: drawSize * 0.24,
        phase: f,
        big: false,
      };
      if (shouldAdvance && f % 5 === 0) {
        pushAfterimage(fm, ally.x + ox, ally.y + oy, sx, sy, rot);
        spawnPetals(fm, ally.x + ox + px * 8, ally.y + oy - drawSize * 0.42, px, 3);
      }
      if (shouldAdvance && f === 15) {
        triggerHit(fm, 0, 120, 2);
        spawnHit(fm, "kabuki_slash", tx - px * 2, ty - drawSize * 0.42, { angle: -0.25, scale: 1.05, life: 11 });
        spawnSparks(fm, tx, ty - drawSize * 0.42, px, 7, ["#ffffff", "#ffd76a", "#d92638"]);
      } else if (shouldAdvance && f === 22) {
        triggerHit(fm, 1, 130, 2);
        spawnHit(fm, "kabuki_slash", tx + px * 2, ty - drawSize * 0.36, { angle: 0.28, scale: 1.12, life: 11 });
        spawnSparks(fm, tx, ty - drawSize * 0.36, px, 8, ["#ffffff", "#ffd76a", "#d92638"]);
      }
      shadowX = ally.x + ox; shadowY = ally.y + dy * moveEase + 4;
      shadowScale = Math.max(0.58, 1 - (danceBounce / (px * 14)) * 0.35);
    } else if (f <= 29) {
      const t = (f - 24) / 5;
      ox = meleeDx - px * 8;
      oy = dy + px * 2 * t;
      sx = 1 + 0.24 * t;
      sy = 1 - 0.22 * t;
      weaponsBehind.push({
        kind: "nag", x: drawSize * 0.16, y: px * 2, rot: -0.58, scale: nagScale * 1.04,
      });
      shadowX = ally.x + ox; shadowY = ally.y + dy + 4; shadowScale = 1.12;
    } else if (f <= 41) {
      const t = (f - 29) / 12;
      const whip = Math.min(1, t * 2.4);
      ox = (meleeDx - px * 8) + px * 16 * whip;
      oy = dy;
      sx = 1.34 - 0.24 * t;
      sy = 0.76 + 0.18 * t;
      const sweepRot = -0.56 + 0.84 * whip;
      weaponsBehind.push({
        kind: "nag", x: drawSize * 0.24, y: px * 2, rot: sweepRot, scale: nagScale * 1.12,
      });
      if (f <= 36) {
        kabukiSlashArc = {
          cx: tx - px * 4,
          cy: ty - drawSize * 0.38,
          rx: drawSize * 0.62,
          ry: drawSize * 0.28,
          phase: f,
          big: true,
        };
      }
      if (shouldAdvance && f === 32) {
        triggerHit(fm, 2, 185, 4);
        spawnHit(fm, "kabuki_slash", tx, ty - drawSize * 0.40, { angle: 0.05, scale: 1.48, life: 13 });
        spawnSparks(fm, tx, ty - drawSize * 0.40, px, 14, ["#ffffff", "#ffd76a", "#ff5c77", "#d92638"]);
        spawnPetals(fm, tx, ty - drawSize * 0.48, px, 7);
        spawnDust(fm, ally.x + ox - px * 6, ty + 4, px, 4, -1);
      }
      shadowX = ally.x + ox; shadowY = ally.y + dy + 4; shadowScale = 1.1;
    } else {
      const t = Math.min(1, (f - 41) / 12);
      ox = (meleeDx + px * 8) * (1 - t);
      oy = dy * (1 - t) - Math.sin(t * Math.PI) * (px * 14);
      rot = t < 0.85 ? -0.15 * Math.sin(t * Math.PI) : 0;
      weaponsBehind.push({
        kind: "nag", x: drawSize * 0.12, y: px * 2, rot: -0.32, scale: nagScale, worldLock: true,
      });
      if (t >= 0.85) {
        const lt = (t - 0.85) / 0.15;
        sx = 1 + 0.18 * (1 - lt);
        sy = 1 - 0.16 * (1 - lt);
      }
      shadowX = ally.x + ox; shadowY = ally.y + dy * (1 - t) + 4;
      shadowScale = 1 - Math.sin(t * Math.PI) * 0.36;
      if (shouldAdvance && f === 52) {
        spawnDust(fm, ally.x, ally.y + 4, px, 3, 1);
        spawnPetals(fm, ally.x, ally.y - drawSize * 0.3, px, 3);
      }
    }
  }

  // =========================================================================
  // 4. 薙刀 奧義：千兩狂死郎【火炎曲舞 → 大蝦蟆地獄】(kyoshiro_gamajigoku, 84 幀 ~1.4s)
  // =========================================================================
  else if (anim.type === "kyoshiro_gamajigoku") {
    if (f <= 6) {
      const t = f / 6;
      ox = -px * 3 * t;
      oy = px * 2 * t;
      sx = 1 + 0.24 * t;
      sy = 1 - 0.26 * t;
      weaponsBehind.push({
        kind: "nag", x: drawSize * 0.20, y: px * 2, rot: -0.45, scale: nagScale,
      });
      if (shouldAdvance && f === 3) {
        spawnPetals(fm, ally.x, ally.y - drawSize * 0.4, px, 5);
        spawnSparks(fm, ally.x + px * 8, ally.y - drawSize * 0.35, px, 6, ["#ffd76a", "#ff681a", "#d92638"]);
      }
      shadowX = ally.x + ox; shadowY = ally.y + 4; shadowScale = 1 + 0.16 * t;
    } else if (f <= 34) {
      const t = (f - 6) / 28;
      const moveEase = Math.min(1, t * 2.2);
      const airArc = Math.sin(Math.min(1, t * 1.05) * Math.PI) * px * 16;
      ox = (meleeDx - px * 6) * moveEase;
      oy = dy * moveEase - airArc - Math.abs(Math.sin(t * Math.PI * 5)) * px * 4;
      // 火炎曲舞：本體傾斜迴旋＋彈跳，薙刀繞圈；壓扁只留給起手與落地
      const spinPhase = t * Math.PI * 6;
      sx = 1 + Math.cos(spinPhase) * 0.06;
      sy = 1 - Math.cos(spinPhase) * 0.04;
      rot = Math.round(Math.sin(spinPhase) * 3) * 0.14;
      const nagAngle = -0.30 + Math.sin(spinPhase) * 0.80;
      weaponsBehind.push({
        kind: "nag", x: drawSize * 0.12, y: px * 1, rot: nagAngle, scale: nagScale * 1.06,
      });
      fireSpinFlames = {
        cx: ally.x + ox + px * 4,
        cy: ally.y + oy - drawSize * 0.38,
        r: drawSize * 0.46,
        frame: f,
      };
      if (shouldAdvance && f % 6 === 0) {
        pushAfterimage(fm, ally.x + ox, ally.y + oy, sx, sy, rot);
        spawnPetals(fm, ally.x + ox, ally.y + oy - drawSize * 0.4, px, 3);
      }
      if (shouldAdvance && f === 16) {
        triggerHit(fm, 0, 125, 2);
        spawnHit(fm, "fire_arc", tx - px * 3, ty - drawSize * 0.46, { angle: -0.2, scale: 1.15, life: 11 });
        spawnSparks(fm, tx, ty - drawSize * 0.46, px, 9, ["#ffffff", "#ffd76a", "#ff681a", "#d92638"]);
      } else if (shouldAdvance && f === 26) {
        triggerHit(fm, 1, 140, 3);
        spawnHit(fm, "fire_arc", tx + px * 2, ty - drawSize * 0.38, { angle: 0.25, scale: 1.25, life: 12 });
        spawnSparks(fm, tx, ty - drawSize * 0.38, px, 10, ["#ffffff", "#ffd76a", "#ff681a", "#d92638"]);
      }
      shadowX = ally.x + ox; shadowY = ally.y + dy * moveEase + 4;
      shadowScale = Math.max(0.48, 1 - (airArc / (px * 20)) * 0.45);
    } else if (f <= 42) {
      const t = (f - 34) / 8;
      ox = (meleeDx - px * 6) - px * 16 * t;
      oy = dy - Math.sin(t * Math.PI) * px * 7 + (t > 0.7 ? px * 2 : 0);
      sx = t > 0.7 ? 1.32 : 0.96;
      sy = t > 0.7 ? 0.70 : 1.06;
      weaponsBehind.push({
        kind: "nag", x: drawSize * 0.22, y: px * 3, rot: -0.22 + 0.36 * t, scale: nagScale * 1.04,
      });
      if (f >= 39) {
        const st = (f - 39) / 4;
        smokeClouds.push(
          { x: tx - px * 11, y: ty - px * 4, r: 4 + st * 4 },
          { x: tx + px * 11, y: ty - px * 3, r: 4 + st * 4 },
          { x: tx, y: ty - px * 8, r: 5 + st * 5 }
        );
        shockwave = { x: tx, y: ty + 3, t: st };
      }
      if (shouldAdvance && f === 40) {
        if (fm.onShake) fm.onShake(170, 3);
        spawnDust(fm, ally.x + ox, ty + 4, px, 4, -1);
        spawnPetals(fm, tx, ty - px * 10, px, 6);
      }
      shadowX = ally.x + ox; shadowY = ally.y + dy + 4; shadowScale = t > 0.7 ? 1.18 : 0.9;
    } else if (f <= 55) {
      const t = (f - 42) / 13;
      const hop = Math.sin(t * Math.PI * 2) * px * 3;
      ox = meleeDx - px * 22;
      oy = dy - Math.abs(hop);
      sx = 1 + 0.12 * Math.sin(t * Math.PI * 2);
      sy = 1 - 0.10 * Math.sin(t * Math.PI * 2);
      weaponsBehind.push({
        kind: "nag", x: drawSize * 0.22, y: px * 2, rot: -0.35, scale: nagScale * 1.04,
      });
      let toadLift, toadSx = 1, toadSy = 1, roar = false;
      if (t < 0.50) {
        const u = t / 0.50;
        const easeOut = 1 - Math.pow(1 - u, 2.2);
        toadLift = px * 24 * easeOut;
        toadSx = 0.86 + 0.18 * easeOut;
        toadSy = 1.16 - 0.14 * easeOut;
      } else if (t < 0.80) {
        toadLift = px * 24 + Math.sin((t - 0.50) * 24) * px * 1.5;
        toadSx = 1.12;
        toadSy = 1.08;
        roar = true;
      } else {
        const u = (t - 0.80) / 0.20;
        toadLift = px * 24 * (1 - u * u);
        toadSx = 0.92;
        toadSy = 1.22;
        roar = true;
      }
      giantToad = { x: tx, y: ty + px * 2 - toadLift, sx: toadSx, sy: toadSy, roar };
      if (f <= 47) {
        const fade = 1 - (f - 42) / 6;
        smokeClouds.push(
          { x: tx - px * 15, y: ty - px * 4, r: 3 + fade * 4 },
          { x: tx + px * 15, y: ty - px * 4, r: 3 + fade * 4 }
        );
      }
      if (shouldAdvance && f === 45) {
        triggerHit(fm, 2, 160, 3);
        spawnSparks(fm, tx, ty - px * 14, px, 10, ["#ffffff", "#ffd76a", "#ff681a", "#d92638"]);
        spawnPetals(fm, tx, ty - px * 16, px, 6);
      }
      shadowX = ally.x + ox; shadowY = ally.y + dy + 4; shadowScale = 1.05;
    } else if (f <= 70) {
      const t = (f - 55) / 15;
      ox = meleeDx - px * 22;
      oy = dy + (f <= 60 ? px * 1.5 : 0);
      sx = 1.16 - 0.12 * t;
      sy = 0.86 + 0.12 * t;
      weaponsBehind.push({
        kind: "nag", x: drawSize * 0.22, y: px * 2, rot: -0.42, scale: nagScale * 1.04,
      });
      if (f <= 64) {
        const slamT = Math.min(1, (f - 55) / 6);
        giantToad = {
          x: tx,
          y: ty + px * 4,
          sx: 1.32 - 0.14 * slamT,
          sy: 0.72 + 0.16 * slamT,
          roar: true,
        };
      }
      if (f >= 63) {
        const st = (f - 63) / 7;
        const r = Math.max(2, 7 - st * 4);
        smokeClouds.push(
          { x: tx - px * 13, y: ty - px * 10 - st * px * 6, r },
          { x: tx + px * 13, y: ty - px * 8 - st * px * 5, r },
          { x: tx, y: ty - px * 16 - st * px * 8, r: r + 1 }
        );
      }
      shockwave = { x: tx, y: ty + 3, t: Math.min(1, t * 1.6) };
      if (shouldAdvance && f === 56) {
        triggerHit(fm, 3, 240, 5);
        spawnDust(fm, tx - px * 10, ty + 4, px, 6, -1);
        spawnDust(fm, tx + px * 10, ty + 4, px, 6, 1);
        spawnSparks(fm, tx, ty - px * 8, px, 14, ["#ffffff", "#ffd76a", "#ff681a", "#d92638"]);
      } else if (shouldAdvance && f === 63) {
        triggerHit(fm, 4, 260, 5);
        spawnHit(fm, "blast", tx, ty - drawSize * 0.44, { scale: 1.65, life: 14 });
        spawnSparks(fm, tx, ty - drawSize * 0.44, px, 18, ["#ffffff", "#ffd76a", "#ff681a", "#d92638"]);
        spawnPetals(fm, tx, ty - drawSize * 0.50, px, 10);
      }
      shadowX = ally.x + ox; shadowY = ally.y + dy + 4; shadowScale = 1.1;
    } else {
      const t = Math.min(1, (f - 70) / 13);
      ox = (meleeDx - px * 22) * (1 - t);
      oy = dy * (1 - t) - Math.sin(t * Math.PI) * (px * 20);
      rot = t < 0.85 ? -Math.floor(t * 8) * (Math.PI / 4) : 0;
      // 後空翻時薙刀不跟著本體轉到背後，始終朝前方（敵人方向）伸出
      weaponsBehind.push({
        kind: "nag", x: drawSize * 0.08, y: px * 1, rot: -0.28, scale: nagScale, worldLock: true,
      });
      if (t >= 0.85) {
        const lt = (t - 0.85) / 0.15;
        sx = 1 + 0.20 * (1 - lt);
        sy = 1 - 0.18 * (1 - lt);
      }
      shadowX = ally.x + ox; shadowY = ally.y + dy * (1 - t) + 4;
      shadowScale = 1 - Math.sin(t * Math.PI) * 0.40;
      if (shouldAdvance && f === 82) {
        spawnDust(fm, ally.x, ally.y + 4, px, 4, 1);
        spawnPetals(fm, ally.x, ally.y - drawSize * 0.3, px, 5);
      }
    }
  }

  // =========================================================================
  // 5. 劍士 普攻：霸王丸【旋風裂斬 → 弧月斬】(haohmaru_combo, 54 幀 ~0.9s)
  // =========================================================================
  else if (anim.type === "haohmaru_combo") {
    if (f <= 6) {
      // 侍魂構架短蹲蓄勢（僅 6 幀）
      const t = f / 6;
      ox = -px * 3 * t;
      oy = px * 2 * t;
      sx = 1 + 0.18 * t;
      sy = 1 - 0.18 * t;
      weaponsBehind.push({
        kind: "sword", sprite: "horiz",
        x: drawSize * 0.16, y: px * 2, rot: -0.58 - 0.20 * t, scale: swordScale,
      });
      if (shouldAdvance && f === 3) {
        spawnDust(fm, ally.x - px * 5, ally.y + 4, px, 3, -1);
        spawnSparks(fm, ally.x + drawSize * 0.28, ally.y - drawSize * 0.42, px, 4, ["#ffffff", "#ffd76a", "#ff8c24"]);
      }
      shadowX = ally.x + ox; shadowY = ally.y + 4; shadowScale = 1 + 0.12 * t;
    } else if (f <= 22) {
      // 旋風裂斬（Senpuu Retsuzan）：踏步揮刀斬出貼地像素龍捲風，命中時捲高爆發
      const t = (f - 6) / 16;
      const lunge = Math.min(1, t / 0.45);
      const ease = 1 - Math.pow(1 - lunge, 2);
      ox = -px * 3 + (meleeDx * 0.55) * ease;
      oy = dy * ease * 0.55;
      sx = 1.18 - 0.14 * lunge;
      sy = 0.86 + 0.12 * lunge;
      const swRot = lunge < 0.55
        ? (-0.78 + (lunge / 0.55) * 1.28)
        : 0.50 - ((t - 0.25) / 0.75) * 0.35;
      weaponsBehind.push({
        kind: "sword", sprite: (f >= 9 && f <= 13) ? "cleave" : "horiz",
        x: drawSize * 0.18, y: px * 2, rot: swRot, scale: swordScale * (f <= 14 ? 1.08 : 1.0),
      });
      if (f >= 10) {
        const tt = Math.min(1, (f - 10) / 7);
        const torX = (ally.x + ox + drawSize * 0.48) * (1 - tt) + tx * tt;
        const torY = (ally.y + oy) * (1 - tt) + ty * tt;
        const erupt = f >= 16 ? 1 + Math.sin(((f - 16) / 6) * Math.PI) * 0.65 : 0.75 + 0.25 * tt;
        haohTornado = { x: torX, y: torY + 4, power: erupt, phase: f };
      }
      if (shouldAdvance && f === 10) {
        pushAfterimage(fm, ally.x + ox, ally.y + oy, sx, sy, 0);
        spawnDust(fm, ally.x + ox - px * 4, ally.y + oy + 4, px, 4, -1);
      }
      if (shouldAdvance && f === 16) {
        triggerHit(fm, 0, 145, 3);
        spawnHit(fm, "fire_arc", tx, ty - drawSize * 0.42, { angle: -0.35, scale: 1.2, life: 12 });
        spawnSparks(fm, tx, ty - drawSize * 0.45, px, 10, ["#ffffff", "#ffd76a", "#ff8c24", "#e85d24"]);
      }
      shadowX = ally.x + ox; shadowY = ally.y + oy + 4; shadowScale = 1.02;
    } else if (f <= 41) {
      // 弧月斬（Kogetsuzan）：貼近敵前躍空迴旋上挑，拉出巨大金白赤月牙斬光
      const t = (f - 22) / 19;
      if (t < 0.20) {
        const ct = t / 0.20;
        ox = meleeDx * 0.55 + (meleeDx * 0.45) * ct;
        oy = dy * (0.55 + 0.45 * ct) + px * 2 * ct;
        sx = 1 + 0.16 * ct;
        sy = 1 - 0.16 * ct;
        weaponsBehind.push({
          kind: "sword", sprite: "horiz",
          x: drawSize * 0.16, y: px * 4, rot: 0.52, scale: swordScale,
        });
      } else {
        const lt = (t - 0.20) / 0.80;
        const jump = Math.sin(lt * Math.PI) * (px * 24);
        ox = meleeDx + px * 4 * lt;
        oy = dy - jump;
        rot = lt < 0.85 ? (-0.38 * Math.sin(lt * Math.PI)) : 0;
        sx = 0.94 + Math.sin(lt * Math.PI) * 0.10;
        sy = 1.08 - Math.sin(lt * Math.PI) * 0.08;
        const swRot = 0.55 - Math.min(1, lt * 1.45) * 1.85;
        weaponsBehind.push({
          kind: "sword", sprite: (lt >= 0.15 && lt <= 0.65) ? "cleave" : "horiz",
          x: drawSize * 0.16, y: px * 1, rot: swRot, scale: swordScale * 1.12,
        });
        if (lt >= 0.12 && lt <= 0.88) {
          kogetsuCrescent = {
            cx: tx - px * 6,
            cy: ty - drawSize * 0.46,
            rx: drawSize * 0.56,
            ry: drawSize * 0.62,
            t: (lt - 0.12) / 0.76,
            big: false,
          };
        }
        if (shouldAdvance && (f === 28 || f === 32)) {
          pushAfterimage(fm, ally.x + ox, ally.y + oy, sx, sy, rot);
        }
        if (shouldAdvance && f === 32) {
          triggerHit(fm, 1, 195, 4);
          spawnHit(fm, "kabuki_slash", tx, ty - drawSize * 0.48, { angle: -0.65, scale: 1.45, life: 13 });
          spawnSparks(fm, tx, ty - drawSize * 0.48, px, 14, ["#ffffff", "#ffd76a", "#ff8c24", "#c81d25"]);
          spawnDust(fm, tx - px * 6, ty + 4, px, 5, -1);
          shockwave = { x: tx, y: ty + 3, t: 0.35 };
        }
      }
      shadowX = ally.x + ox; shadowY = ally.y + dy + 4;
      shadowScale = Math.max(0.45, 1 - Math.max(0, (dy - oy) / (px * 26)) * 0.52);
    } else {
      // 武士後跳收刀歸位（worldLock 鎖定劍刃朝前）
      const t = Math.min(1, (f - 41) / 12);
      ox = (meleeDx + px * 4) * (1 - t);
      oy = dy * (1 - t) - Math.sin(t * Math.PI) * (px * 13);
      rot = t < 0.85 ? -0.16 * Math.sin(t * Math.PI) : 0;
      weaponsBehind.push({
        kind: "sword", sprite: "horiz",
        x: drawSize * 0.14, y: px * 2, rot: -0.30, scale: swordScale, worldLock: true,
      });
      if (t >= 0.85) {
        const lt = (t - 0.85) / 0.15;
        sx = 1 + 0.16 * (1 - lt);
        sy = 1 - 0.14 * (1 - lt);
      }
      shadowX = ally.x + ox; shadowY = ally.y + dy * (1 - t) + 4;
      shadowScale = 1 - Math.sin(t * Math.PI) * 0.35;
      if (shouldAdvance && f === 52) spawnDust(fm, ally.x, ally.y + 4, px, 3, 1);
    }
  }

  // =========================================================================
  // 6. 劍士 奧義：霸王丸【天霸封神斬】(haohmaru_tenha, 84 幀 ~1.4s)
  // =========================================================================
  else if (anim.type === "haohmaru_tenha") {
    if (f <= 8) {
      // 劍氣聚能短蹲
      const t = f / 8;
      ox = -px * 4 * t;
      oy = px * 2 * t;
      sx = 1 + 0.20 * t;
      sy = 1 - 0.20 * t;
      weaponsBehind.push({
        kind: "sword", sprite: "horiz",
        x: drawSize * 0.16, y: px * 2, rot: -0.68, scale: swordScale * 1.05,
      });
      if (shouldAdvance && (f === 2 || f === 5 || f === 7)) {
        spawnSparks(fm, ally.x + ox + drawSize * 0.24, ally.y - drawSize * 0.44, px, 5, ["#ffffff", "#ffd76a", "#ff8c24"]);
      }
      shadowX = ally.x + ox; shadowY = ally.y + 4; shadowScale = 1 + 0.14 * t;
    } else if (f <= 38) {
      // 三段高速前進連環弧月斬（霸王丸天霸封神斬招牌連閃）
      const seg = f <= 18 ? 0 : (f <= 28 ? 1 : 2);
      const segStart = seg === 0 ? 8 : (seg === 1 ? 18 : 28);
      const lt = (f - segStart) / 10;
      const baseProg = (seg + lt) / 3;
      const moveEase = 1 - Math.pow(1 - Math.min(1, baseProg * 1.25), 2);
      ox = -px * 4 + (meleeDx + px * 6) * moveEase + (seg === 1 ? -px * 5 : 0);
      oy = dy * moveEase - Math.sin(lt * Math.PI) * (px * (seg === 2 ? 14 : 9));
      rot = (seg % 2 === 0 ? -0.24 : 0.24) * Math.sin(lt * Math.PI);
      sx = 1.04 + Math.sin(lt * Math.PI) * 0.12;
      sy = 0.96 - Math.sin(lt * Math.PI) * 0.08;
      const swRot = seg % 2 === 0
        ? (0.58 - lt * 1.75)
        : (-1.10 + lt * 1.70);
      weaponsBehind.push({
        kind: "sword", sprite: (lt >= 0.25 && lt <= 0.75) ? "cleave" : "horiz",
        x: drawSize * 0.18, y: px * 1, rot: swRot, scale: swordScale * 1.12,
      });
      kogetsuCrescent = {
        cx: tx - px * 4,
        cy: ty - drawSize * 0.42,
        rx: drawSize * (0.48 + seg * 0.08),
        ry: drawSize * (0.48 + seg * 0.08),
        t: lt,
        big: seg === 2,
      };
      if (shouldAdvance && (f === 12 || f === 22 || f === 32)) {
        pushAfterimage(fm, ally.x + ox, ally.y + oy, sx, sy, rot);
      }
      if (shouldAdvance && f === 15) {
        triggerHit(fm, 0, 130, 3);
        spawnHit(fm, "kabuki_slash", tx - px * 4, ty - drawSize * 0.40, { angle: -0.5, scale: 1.15, life: 11 });
        spawnSparks(fm, tx, ty - drawSize * 0.40, px, 8, ["#ffffff", "#ffd76a", "#ff8c24"]);
      } else if (shouldAdvance && f === 24) {
        triggerHit(fm, 1, 140, 3);
        spawnHit(fm, "fire_arc", tx + px * 3, ty - drawSize * 0.46, { angle: 0.45, scale: 1.25, life: 11 });
        spawnSparks(fm, tx, ty - drawSize * 0.46, px, 10, ["#ffffff", "#ffd76a", "#d92638"]);
      } else if (shouldAdvance && f === 34) {
        triggerHit(fm, 2, 160, 3);
        spawnHit(fm, "kabuki_slash", tx, ty - drawSize * 0.48, { angle: -0.65, scale: 1.35, life: 12 });
        spawnSparks(fm, tx, ty - drawSize * 0.48, px, 12, ["#ffffff", "#ffd76a", "#ff8c24"]);
      }
      shadowX = ally.x + ox; shadowY = ally.y + dy * moveEase + 4; shadowScale = 0.85;
    } else if (f <= 50) {
      // 高躍蓄力頂點（天霸奧義準備一刀兩斷）
      const t = (f - 38) / 12;
      ox = (meleeDx + px * 6) - px * 10 * t;
      oy = dy - Math.sin(t * Math.PI * 0.5) * (px * 28);
      rot = -0.32 * t;
      sx = 0.94;
      sy = 1.08;
      weaponsBehind.push({
        kind: "sword", sprite: "horiz",
        x: drawSize * 0.20, y: px * 1, rot: -0.72 - 0.12 * t, scale: swordScale * 1.18,
      });
      if (shouldAdvance && (f === 42 || f === 46 || f === 49)) {
        spawnSparks(fm, ally.x + ox + drawSize * 0.20, ally.y + oy - drawSize * 0.55, px, 6, ["#ffffff", "#ffd76a", "#ff681a"]);
      }
      shadowX = ally.x + ox; shadowY = ally.y + dy + 4; shadowScale = 0.48;
    } else if (f <= 68) {
      // 極大十字天霸封神斬劈落！
      const t = (f - 50) / 18;
      const dive = Math.min(1, t / 0.38);
      ox = (meleeDx - px * 4) + px * 14 * dive;
      oy = dy - (px * 28) * (1 - dive) + (dive >= 1 ? px * 1.5 * (1 - t) : 0);
      rot = dive < 1 ? (0.35 * dive) : 0;
      sx = dive >= 1 ? (1.22 - 0.18 * ((t - 0.38) / 0.62)) : 0.96;
      sy = dive >= 1 ? (0.82 + 0.16 * ((t - 0.38) / 0.62)) : 1.06;
      const swRot = -1.35 + dive * 1.95;
      weaponsBehind.push({
        kind: "sword", sprite: dive < 0.95 ? "cleave" : "horiz",
        x: drawSize * 0.18, y: px * 3, rot: swRot, scale: swordScale * 1.24,
      });
      tenhaCross = { x: tx, y: ty - drawSize * 0.44, t, frame: f };
      if (f >= 53 && f <= 64) {
        shockwave = { x: tx, y: ty + 3, t: ((f - 53) / 11) % 1 };
      }
      if (shouldAdvance && f === 52) {
        pushAfterimage(fm, ally.x + ox, ally.y + oy, sx, sy, rot);
        triggerHit(fm, 3, 190, 4);
        spawnHit(fm, "fire_arc", tx, ty - drawSize * 0.50, { angle: 0.78, scale: 1.45, life: 13 });
        spawnSparks(fm, tx, ty - drawSize * 0.48, px, 14, ["#ffffff", "#ffd76a", "#ff8c24", "#c81d25"]);
      } else if (shouldAdvance && f === 58) {
        triggerHit(fm, 4, 260, 5);
        spawnHit(fm, "blast", tx, ty - drawSize * 0.44, { scale: 1.65, life: 14 });
        spawnSparks(fm, tx, ty - drawSize * 0.48, px, 20, ["#ffffff", "#ffd76a", "#ff681a", "#c81d25"]);
        spawnDust(fm, tx, ty + 4, px, 7, 1);
      }
      shadowX = ally.x + ox; shadowY = ally.y + dy + 4;
      shadowScale = 0.5 + 0.65 * dive;
    } else {
      // 後空翻收刀歸位（worldLock 鎖定劍刃朝前）
      const t = Math.min(1, (f - 68) / 15);
      ox = (meleeDx + px * 10) * (1 - t);
      oy = dy * (1 - t) - Math.sin(t * Math.PI) * (px * 18);
      rot = t < 0.85 ? -Math.floor(t * 8) * (Math.PI / 4) : 0;
      weaponsBehind.push({
        kind: "sword", sprite: "horiz",
        x: drawSize * 0.14, y: px * 2, rot: -0.30, scale: swordScale, worldLock: true,
      });
      if (t >= 0.85) {
        const lt = (t - 0.85) / 0.15;
        sx = 1 + 0.18 * (1 - lt);
        sy = 1 - 0.16 * (1 - lt);
      }
      shadowX = ally.x + ox; shadowY = ally.y + dy * (1 - t) + 4;
      shadowScale = Math.max(0.45, 1 - Math.sin(t * Math.PI) * 0.48);
      if (shouldAdvance && f === 82) spawnDust(fm, ally.x, ally.y + 4, px, 4, 1);
    }
  }

  // =========================================================================
  // 7. 踊屋 普攻：不知火舞【花蝶扇 → 龍炎舞】(mai_combo, 54 幀 ~0.9s)
  // =========================================================================
  else if (anim.type === "mai_combo") {
    if (f <= 6) {
      // 不知火忍舞起手短蹲（6 幀）
      const t = f / 6;
      ox = -px * 3 * t;
      oy = px * 1.5 * t;
      sx = 1 + 0.16 * t;
      sy = 1 - 0.16 * t;
      weaponsBehind.push({
        kind: "fan", sprite: "open",
        x: drawSize * 0.24, y: px * 1, rot: -0.35, scale: fanScale,
      });
      if (shouldAdvance && f === 3) {
        spawnPetals(fm, ally.x + px * 4, ally.y - drawSize * 0.35, px, 4);
        spawnSparks(fm, ally.x + drawSize * 0.26, ally.y - drawSize * 0.36, px, 4, ["#ffffff", "#ffd76a", "#ff5c77"]);
      }
      shadowX = ally.x + ox; shadowY = ally.y + 4; shadowScale = 1 + 0.10 * t;
    } else if (f <= 20) {
      // 花蝶扇（Kachousen）：擲出高速旋轉烈焰紙扇，並隨即踏步前衝
      const t = (f - 6) / 14;
      const stepIn = Math.min(1, t / 0.55);
      ox = -px * 3 + (meleeDx * 0.50) * stepIn;
      oy = dy * stepIn * 0.50 - Math.sin(stepIn * Math.PI) * px * 5;
      rot = -0.18 * Math.sin(stepIn * Math.PI);
      sx = 1.06;
      sy = 0.94;
      weaponsBehind.push({
        kind: "fan", sprite: "wide",
        x: drawSize * 0.24, y: px * 1, rot: 0.25 - 0.45 * t, scale: fanScale,
      });
      const ft = Math.min(1, (f - 7) / 9);
      const fanX = (ally.x + drawSize * 0.35) * (1 - ft) + (tx + px * 4) * ft;
      const fanY = (ally.y - drawSize * 0.38) * (1 - ft) + (ty - drawSize * 0.40) * ft;
      if (f >= 7 && f <= 18) {
        kachousenFan = { x: fanX, y: fanY, rot: (f - 7) * 0.85, scale: fanScale * 1.15, phase: f };
      }
      if (shouldAdvance && f === 15) {
        triggerHit(fm, 0, 130, 3);
        spawnHit(fm, "fire_punch", tx, ty - drawSize * 0.40, { scale: 1.15, life: 11 });
        spawnSparks(fm, tx, ty - drawSize * 0.40, px, 10, ["#ffffff", "#ffd76a", "#ff681a", "#ff5c77"]);
        spawnPetals(fm, tx, ty - drawSize * 0.46, px, 5);
      }
      shadowX = ally.x + ox; shadowY = ally.y + dy * stepIn * 0.50 + 4; shadowScale = 0.94;
    } else if (f <= 41) {
      // 龍炎舞（Ryuuenbu）：躍步貼臉高速旋身舞扇，捲起赤金龍炎環連環灼斬！
      const t = (f - 20) / 21;
      const dash = Math.min(1, t / 0.28);
      ox = meleeDx * 0.50 + (meleeDx * 0.50) * dash;
      oy = dy * (0.50 + 0.50 * dash) - Math.abs(Math.sin(t * Math.PI * 3)) * (px * 10);
      const spinPhase = t * Math.PI * 6;
      sx = 1 + Math.cos(spinPhase) * 0.06;
      sy = 1 - Math.cos(spinPhase) * 0.04;
      rot = Math.round(Math.sin(spinPhase) * 3) * 0.14;
      const fanAngle = -0.25 + Math.sin(spinPhase) * 0.95;
      weaponsBehind.push({
        kind: "fan", sprite: (f % 4 < 2) ? "open" : "wide",
        x: drawSize * 0.24, y: px * 1, rot: fanAngle, scale: fanScale * 1.12,
      });
      ryuuenRing = {
        cx: ally.x + ox + px * 8,
        cy: ally.y + oy - drawSize * 0.40,
        rx: drawSize * (0.52 + 0.12 * Math.sin(t * Math.PI)),
        ry: drawSize * 0.26,
        phase: f,
      };
      if (shouldAdvance && (f === 24 || f === 31)) {
        pushAfterimage(fm, ally.x + ox, ally.y + oy, sx, sy, rot);
        spawnPetals(fm, ally.x + ox, ally.y + oy - drawSize * 0.4, px, 3);
      }
      if (shouldAdvance && f === 29) {
        triggerHit(fm, 1, 150, 3);
        spawnHit(fm, "fire_arc", tx - px * 2, ty - drawSize * 0.42, { angle: -0.25, scale: 1.25, life: 12 });
        spawnSparks(fm, tx, ty - drawSize * 0.42, px, 10, ["#ffffff", "#ffd76a", "#ff681a", "#d92638"]);
      } else if (shouldAdvance && f === 36) {
        triggerHit(fm, 2, 190, 4);
        spawnHit(fm, "blast", tx, ty - drawSize * 0.40, { scale: 1.38, life: 13 });
        spawnSparks(fm, tx, ty - drawSize * 0.42, px, 14, ["#ffffff", "#ffd76a", "#ff681a", "#c81d25"]);
        spawnPetals(fm, tx, ty - drawSize * 0.48, px, 6);
        shockwave = { x: tx, y: ty + 3, t: 0.3 };
      }
      shadowX = ally.x + ox; shadowY = ally.y + dy + 4;
      shadowScale = Math.max(0.65, 1 - Math.abs(Math.sin(t * Math.PI * 3)) * 0.28);
    } else {
      // 輕盈舞步後跳歸位（worldLock 鎖定扇朝前）
      const t = Math.min(1, (f - 41) / 12);
      ox = meleeDx * (1 - t);
      oy = dy * (1 - t) - Math.sin(t * Math.PI) * (px * 14);
      rot = t < 0.85 ? -0.18 * Math.sin(t * Math.PI) : 0;
      weaponsBehind.push({
        kind: "fan", sprite: "open",
        x: drawSize * 0.22, y: px * 1, rot: -0.28, scale: fanScale, worldLock: true,
      });
      if (t >= 0.85) {
        const lt = (t - 0.85) / 0.15;
        sx = 1 + 0.14 * (1 - lt);
        sy = 1 - 0.12 * (1 - lt);
      }
      shadowX = ally.x + ox; shadowY = ally.y + dy * (1 - t) + 4;
      shadowScale = 1 - Math.sin(t * Math.PI) * 0.35;
      if (shouldAdvance && f === 52) spawnPetals(fm, ally.x, ally.y - drawSize * 0.3, px, 4);
    }
  }

  // =========================================================================
  // 8. 踊屋 奧義：不知火舞【飛鼠之舞 → 超必殺忍蜂・鳳凰之舞】(mai_houou, 84 幀 ~1.4s)
  // =========================================================================
  else if (anim.type === "mai_houou") {
    if (f <= 7) {
      // 忍法聚炎短蹲
      const t = f / 7;
      ox = -px * 3 * t;
      oy = px * 2 * t;
      sx = 1 + 0.18 * t;
      sy = 1 - 0.18 * t;
      weaponsBehind.push({
        kind: "fan", sprite: "open",
        x: drawSize * 0.24, y: px * 1, rot: -0.40, scale: fanScale * 1.05,
      });
      if (shouldAdvance && (f === 2 || f === 5)) {
        spawnSparks(fm, ally.x + drawSize * 0.22, ally.y - drawSize * 0.38, px, 5, ["#ffffff", "#ffd76a", "#ff5c77"]);
        spawnPetals(fm, ally.x, ally.y - drawSize * 0.38, px, 3);
      }
      shadowX = ally.x + ox; shadowY = ally.y + 4; shadowScale = 1 + 0.12 * t;
    } else if (f <= 19) {
      // 飛鼠之舞起躍：高躍至空中滑翔定位
      const t = (f - 7) / 12;
      ox = -px * 3 - px * 6 * t;
      oy = -Math.sin(t * Math.PI * 0.5) * (px * 28);
      rot = -0.25 * t;
      sx = 0.94;
      sy = 1.06;
      weaponsBehind.push({
        kind: "fan", sprite: "wide",
        x: drawSize * 0.24, y: px * 2, rot: -0.22, scale: fanScale * 1.12,
      });
      if (shouldAdvance && (f === 12 || f === 17)) {
        spawnPetals(fm, ally.x + ox, ally.y + oy - drawSize * 0.3, px, 4);
      }
      shadowX = ally.x + ox; shadowY = ally.y + 4; shadowScale = Math.max(0.45, 1 - t * 0.5);
    } else if (f <= 33) {
      // 飛鼠之舞俯衝（Musasabi no Mai）：45° 烈焰俯衝直擊敵人！
      const t = (f - 19) / 14;
      const dive = Math.min(1, t / 0.68);
      ox = -px * 9 + (meleeDx + px * 11) * dive;
      oy = -px * 28 + (dy + px * 28) * dive;
      rot = dive < 1 ? 0.52 : -0.15;
      sx = 1.18 - 0.10 * dive;
      sy = 0.86 + 0.10 * dive;
      weaponsBehind.push({
        kind: "fan", sprite: "open",
        x: drawSize * 0.24, y: px * 2, rot: 0.35, scale: fanScale * 1.12,
      });
      shinobibachiFlame = {
        x: ally.x + ox + px * 10,
        y: ally.y + oy - drawSize * 0.38,
        len: drawSize * 0.72,
        angle: 0.42,
        phase: f,
      };
      if (shouldAdvance && (f === 22 || f === 25)) {
        pushAfterimage(fm, ally.x + ox, ally.y + oy, sx, sy, rot);
      }
      if (shouldAdvance && f === 27) {
        triggerHit(fm, 0, 155, 3);
        spawnHit(fm, "fire_arc", tx, ty - drawSize * 0.42, { angle: 0.45, scale: 1.25, life: 12 });
        spawnSparks(fm, tx, ty - drawSize * 0.42, px, 10, ["#ffffff", "#ffd76a", "#ff681a", "#c81d25"]);
      } else if (shouldAdvance && f === 32) {
        triggerHit(fm, 1, 155, 3);
        spawnHit(fm, "fire_punch", tx + px * 2, ty - drawSize * 0.38, { scale: 1.22, life: 11 });
        spawnPetals(fm, tx, ty - drawSize * 0.46, px, 5);
      }
      shadowX = ally.x + ox; shadowY = ally.y + dy * dive + 4;
      shadowScale = 0.5 + 0.55 * dive;
    } else if (f <= 56) {
      // 超必殺忍蜂（Chou Hissatsu Shinobibachi）：後彈一瞬後化為水平翻滾火焰飛彈貫穿敵人！
      const t = (f - 33) / 23;
      if (t < 0.28) {
        const bt = t / 0.28;
        ox = (meleeDx + px * 2) - px * 26 * bt;
        oy = dy - Math.sin(bt * Math.PI) * (px * 10);
        rot = -Math.floor(bt * 4) * (Math.PI / 4);
        weaponsBehind.push({
          kind: "fan", sprite: "open",
          x: drawSize * 0.22, y: px * 1, rot: -0.25, scale: fanScale, worldLock: true,
        });
      } else {
        const rt = (t - 0.28) / 0.72;
        ox = (meleeDx - px * 24) + px * 32 * rt;
        oy = dy - px * 4 - Math.sin(rt * Math.PI) * px * 5;
        rot = Math.floor(rt * 12) * (Math.PI / 4);
        sx = 1.06;
        sy = 0.96;
        weaponsBehind.push({
          kind: "fan", sprite: "wide",
          x: drawSize * 0.22, y: px * 1, rot: 0, scale: fanScale * 1.15, worldLock: true,
        });
        shinobibachiFlame = {
          x: ally.x + ox + drawSize * 0.36,
          y: ally.y + oy - drawSize * 0.38,
          len: drawSize * (0.85 + 0.25 * Math.sin(rt * Math.PI)),
          angle: 0,
          phase: f,
        };
        if (shouldAdvance && (f === 43 || f === 49)) {
          pushAfterimage(fm, ally.x + ox, ally.y + oy, sx, sy, rot);
        }
        if (shouldAdvance && f === 46) {
          triggerHit(fm, 2, 175, 3);
          spawnHit(fm, "fire_punch", tx - px * 4, ty - drawSize * 0.42, { scale: 1.30, life: 12 });
          spawnSparks(fm, tx, ty - drawSize * 0.42, px, 12, ["#ffffff", "#ffd76a", "#ff681a", "#c81d25"]);
        } else if (shouldAdvance && f === 52) {
          triggerHit(fm, 3, 200, 4);
          spawnHit(fm, "fire_arc", tx + px * 2, ty - drawSize * 0.44, { angle: -0.20, scale: 1.40, life: 13 });
          spawnSparks(fm, tx, ty - drawSize * 0.44, px, 14, ["#ffffff", "#ffd76a", "#ff681a", "#c81d25"]);
        }
      }
      shadowX = ally.x + ox; shadowY = ally.y + dy + 4; shadowScale = 0.95;
    } else if (f <= 69) {
      // 鳳凰之舞（Houou no Mai）：展扇躍舞，敵陣背後爆發巨型像素鳳凰炎翼與雙焰柱！
      const t = (f - 56) / 13;
      ox = meleeDx - px * 12;
      oy = dy - Math.sin(t * Math.PI) * (px * 12);
      rot = Math.round(Math.sin(t * Math.PI * 2) * 2) * 0.12;
      sx = 1 + Math.sin(t * Math.PI) * 0.08;
      sy = 1 - Math.sin(t * Math.PI) * 0.06;
      weaponsBehind.push({
        kind: "fan", sprite: (f % 4 < 2) ? "open" : "wide",
        x: drawSize * 0.24, y: -px * 1, rot: -0.35 + Math.sin(t * Math.PI * 2) * 0.35, scale: fanScale * 1.18,
      });
      hououWings = { x: tx, y: ty - drawSize * 0.48, t, frame: f };
      if (f >= 58 && f <= 66) {
        shockwave = { x: tx, y: ty + 3, t: (f - 58) / 8 };
      }
      if (shouldAdvance && f === 60) {
        triggerHit(fm, 4, 260, 5);
        spawnHit(fm, "blast", tx, ty - drawSize * 0.46, { scale: 1.65, life: 14 });
        spawnSparks(fm, tx, ty - drawSize * 0.50, px, 18, ["#ffffff", "#ffd76a", "#ff681a", "#c81d25"]);
        spawnPetals(fm, tx, ty - drawSize * 0.55, px, 10);
        spawnDust(fm, tx, ty + 4, px, 6, 1);
      }
      shadowX = ally.x + ox; shadowY = ally.y + dy + 4; shadowScale = 0.85;
    } else {
      // 華麗後空翻歸位（worldLock 鎖定扇朝前）
      const t = Math.min(1, (f - 69) / 14);
      ox = (meleeDx - px * 12) * (1 - t);
      oy = dy * (1 - t) - Math.sin(t * Math.PI) * (px * 18);
      rot = t < 0.85 ? -Math.floor(t * 8) * (Math.PI / 4) : 0;
      weaponsBehind.push({
        kind: "fan", sprite: "open",
        x: drawSize * 0.22, y: px * 1, rot: -0.28, scale: fanScale, worldLock: true,
      });
      if (t >= 0.85) {
        const lt = (t - 0.85) / 0.15;
        sx = 1 + 0.16 * (1 - lt);
        sy = 1 - 0.14 * (1 - lt);
      }
      shadowX = ally.x + ox; shadowY = ally.y + dy * (1 - t) + 4;
      shadowScale = Math.max(0.45, 1 - Math.sin(t * Math.PI) * 0.48);
      if (shouldAdvance && f === 82) spawnPetals(fm, ally.x, ally.y - drawSize * 0.35, px, 5);
    }
  }

  const finished = anim.timer === 0;
  if (finished) {
    ally.action = ally.hp < ally.maxHp * 0.3 ? "dying" : "idle";
    ally.actionTimer = 0;
  }

  return {
    ox, oy, sx, sy, rot,
    shadowX, shadowY, shadowScale,
    dnaView,
    useRoundBody: true,
    bodyRot: rot,
    bodySx: sx,
    bodySy: sy,
    weaponsBehind,
    weaponsFront,
    burnFlame,
    crackArc,
    busterBurst,
    powerGeyser,
    groundCrack,
    kabukiSlashArc,
    fireSpinFlames,
    giantToad,
    smokeClouds,
    shockwave,
    haohTornado,
    kogetsuCrescent,
    tenhaCross,
    kachousenFan,
    ryuuenRing,
    shinobibachiFlame,
    hououWings,
    particles: fm.particles,
    hitEffects: fm.hitEffects,
    afterimages: fm.afterimages,
    px,
    finished,
  };
}

// ── 繪製武器（拳套／長柄薙刀，位於史萊姆本體後方一層）──
function drawWeaponItems(ctx, list, state) {
  for (const w of list) {
    ctx.save();
    ctx.imageSmoothingEnabled = false;
    let lx = w.x, ly = w.y, lr = w.rot || 0;
    let unscaleX = 1, unscaleY = 1;
    if (w.worldLock && state) {
      // 抵銷本體的旋轉與縮放，讓武器在世界座標中固定朝前
      const br = state.bodyRot || 0;
      const bsx = state.bodySx || 1, bsy = state.bodySy || 1;
      const c = Math.cos(br), sn = Math.sin(br);
      lx = (w.x * c + w.y * sn) / bsx;
      ly = (-w.x * sn + w.y * c) / bsy;
      lr = (w.rot || 0) - br;
      unscaleX = 1 / bsx;
      unscaleY = 1 / bsy;
    }
    if (w.kind === "fist" && imgReady(w.img)) {
      const fist = brightFist(w.img) || w.img;
      ctx.translate(Math.round(lx), Math.round(ly));
      if (lr) ctx.rotate(lr);
      ctx.scale(w.sx * unscaleX, (w.flipY ? -w.sy : w.sy) * unscaleY);
      const iw = w.img.naturalWidth, ih = w.img.naturalHeight;
      ctx.drawImage(fist, -Math.round(iw * 0.35), -Math.round(ih * 0.5), iw, ih);
    } else if (w.kind === "nag" && imgReady(ASSETS.naginataSheet)) {
      const sp = NAGINATA_HORIZONTAL;
      ctx.translate(Math.round(lx), Math.round(ly));
      if (lr) ctx.rotate(lr);
      ctx.scale(w.scale * unscaleX, w.scale * unscaleY);
      // 柄尾藏於本體內（僅留 2% 重疊），確保任何翻轉角度都不會從史萊姆左後方穿出
      ctx.drawImage(
        ASSETS.naginataSheet,
        sp.x, sp.y, sp.w, sp.h,
        -Math.round(sp.w * 0.02), -Math.round(sp.h * 0.55),
        sp.w, sp.h
      );
    } else if (w.kind === "sword" && imgReady(ASSETS.swordSheet)) {
      const sp = w.sprite === "cleave" ? SWORD_CLEAVE : SWORD_HORIZONTAL;
      ctx.translate(Math.round(lx), Math.round(ly));
      if (lr) ctx.rotate(lr);
      ctx.scale(w.scale * unscaleX, w.scale * unscaleY);
      ctx.drawImage(
        ASSETS.swordSheet,
        sp.x, sp.y, sp.w, sp.h,
        -Math.round(sp.w * 0.06), -Math.round(sp.h * 0.52),
        sp.w, sp.h
      );
    } else if (w.kind === "fan" && imgReady(ASSETS.dancerSheet)) {
      const sp = w.sprite === "wide" ? FAN_WIDE : FAN_OPEN;
      ctx.translate(Math.round(lx), Math.round(ly));
      if (lr) ctx.rotate(lr);
      ctx.scale(w.scale * unscaleX, w.scale * unscaleY);
      ctx.drawImage(
        ASSETS.dancerSheet,
        sp.x, sp.y, sp.w, sp.h,
        -Math.round(sp.w * 0.12), -Math.round(sp.h * 0.50),
        sp.w, sp.h
      );
    }
    ctx.restore();
  }
}

// ── 像素火炎曲舞：立體前後層跳動像素火舌（無平滑向量環）──
function drawFireSpinHalf(ctx, fs, px, half) {
  const count = 6;
  for (let i = 0; i < count; i++) {
    const a = (i / count) * Math.PI * 2 + fs.frame * 0.32;
    const isFront = Math.sin(a) >= 0;
    if ((half === "front") !== isFront) continue;
    const fx = fs.cx + Math.cos(a) * fs.r;
    const fy = fs.cy + Math.sin(a) * (fs.r * 0.34) + ((i % 3) - 1) * px * 4;
    const flick = (fs.frame + i) % 2 === 0 ? 1 : 0;
    pFlameTongue(ctx, fx, fy, 2, px, flick);
  }
}

// ── 泰瑞 能量噴泉：三柱高聳階梯狀像素火焰能量柱 ──
function drawPowerGeyser(ctx, pg, drawSize, px) {
  const cols = [
    { dx: 0,        delay: 0.00, wPx: 9, hMax: drawSize * 1.38 },
    { dx: -px * 11, delay: 0.14, wPx: 7, hMax: drawSize * 1.12 },
    { dx:  px * 11, delay: 0.26, wPx: 7, hMax: drawSize * 1.18 },
  ];
  for (let idx = 0; idx < cols.length; idx++) {
    const c = cols[idx];
    const lt = (pg.t - c.delay) / (1 - c.delay);
    if (lt <= 0) continue;
    const grow = lt < 0.22 ? (lt / 0.22) : (lt < 0.74 ? 1 : Math.max(0, 1 - (lt - 0.74) / 0.26));
    const h = Math.round(c.hMax * grow);
    if (h < px * 3) continue;
    const baseX = snap(pg.x + c.dx, px);
    const baseY = snap(pg.y, px);
    const segs = Math.max(4, Math.floor(h / (px * 3)));
    for (let s = 0; s < segs; s++) {
      const u = s / segs;
      const sway = Math.round(Math.sin(pg.frame * 0.55 + u * 5.2 + idx * 2) * 1.5) * px;
      const segW = Math.max(2, Math.round(c.wPx * (1.18 - u * 0.55)));
      const sy = baseY - (s + 1) * px * 3;
      const cx = baseX + sway;
      pGrid(ctx, cx - (segW * 0.5 + 1) * px, sy, (segW + 2) * px, px * 3, "#5c0d14", px);
      pGrid(ctx, cx - segW * 0.5 * px, sy, segW * px, px * 3, "#ff5c1a", px);
      const midW = Math.max(2, segW - 2);
      pGrid(ctx, cx - midW * 0.5 * px, sy, midW * px, px * 3, "#ffd76a", px);
      if (segW >= 4) {
        pGrid(ctx, cx - px, sy, px * 2, px * 3, "#ffffff", px);
      }
    }
    pGrid(ctx, baseX - (c.wPx * 0.75) * px, baseY - px * 3, (c.wPx * 1.5) * px, px * 3, "#ff681a", px);
    pGrid(ctx, baseX - (c.wPx * 0.45) * px, baseY - px * 2, (c.wPx * 0.9) * px, px * 2, "#ffffff", px);
  }
}

// ── 像素打擊特效 ──
function drawPixelHitEffect(ctx, h, px) {
  const progress = 1 - h.life / h.maxLife;
  const pop = h.scale * (progress < 0.25 ? (0.85 + progress * 1.2) : (1.15 - (progress - 0.25) * 0.2));
  ctx.save();
  ctx.imageSmoothingEnabled = false;
  ctx.translate(snap(h.x, px), snap(h.y, px));
  if (h.angle) ctx.rotate(h.angle);
  ctx.scale(pop, pop);

  if (h.kind === "fire_punch" || h.kind === "buster_hit") {
    const isCyan = h.kind === "buster_hit";
    const cOuter = isCyan ? "#1a66b8" : "#8c1414";
    const cMid   = isCyan ? "#7ce8ff" : "#ff681a";
    const cInner = "#ffd76a";
    const r = px * (5 + Math.round(progress * 6));
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      const dist = r * (i % 2 === 0 ? 1.0 : 0.72);
      const bx = Math.cos(a) * dist;
      const by = Math.sin(a) * dist;
      pGrid(ctx, bx - px * 2, by - px * 2, px * 4, px * 4, cOuter, px);
      pGrid(ctx, bx - px, by - px, px * 2, px * 2, cMid, px);
    }
    pGrid(ctx, -px * 3, -px * 3, px * 6, px * 6, cInner, px);
    const ray = px * Math.max(3, Math.round(9 - progress * 4));
    pGrid(ctx, -ray, -px, ray * 2, px * 2, "#ffffff", px);
    pGrid(ctx, -px, -ray, px * 2, ray * 2, "#ffffff", px);
  } else if (h.kind === "kabuki_slash" || h.kind === "fire_arc") {
    const r = px * 13;
    const outer = h.kind === "fire_arc" ? "#8c1414" : "#4f0810";
    const mid   = h.kind === "fire_arc" ? "#ff681a" : "#d92638";
    pPixelArc(ctx, 0, 0, r, r * 0.48, -Math.PI * 0.78, Math.PI * 0.25, 18, px * 3, px * 3, outer, px);
    pPixelArc(ctx, 0, 0, r, r * 0.48, -Math.PI * 0.72, Math.PI * 0.20, 16, px * 2, px * 2, mid, px);
    pPixelArc(ctx, 0, 0, r, r * 0.48, -Math.PI * 0.60, Math.PI * 0.12, 13, px * 2, px * 1, "#ffd76a", px);
    pPixelArc(ctx, 0, 0, r, r * 0.48, -Math.PI * 0.45, 0,              9,  px * 1, px * 1, "#ffffff", px);
  } else if (h.kind === "blast") {
    const r = px * (8 + Math.round(progress * 7));
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2 + 0.2;
      const dist = r * (i % 2 === 0 ? 0.95 : 0.68);
      const sz = px * Math.max(2, Math.round(5 - progress * 2));
      pGrid(ctx, Math.cos(a) * dist - sz * 0.5, Math.sin(a) * dist * 0.8 - sz * 0.5, sz, sz, i % 2 === 0 ? "#c81d25" : "#ff7a22", px);
    }
    const core = px * Math.max(2, Math.round(6 - progress * 3));
    pGrid(ctx, -core * 0.5, -core * 0.5, core, core, "#ffd76a", px);
    if (progress < 0.72) {
      const ray = px * Math.max(3, Math.round(10 - progress * 5));
      pGrid(ctx, -ray, -px, ray * 2, px * 2, "#ffffff", px);
      pGrid(ctx, -px, -ray, px * 2, ray * 2, "#ffffff", px);
    }
  }
  ctx.restore();
}

// ── 四階段繪製介面 ──
export function drawFighterWorldBack(ctx, state, drawSize, drawSlimeGhostFn) {
  if (!state) return;
  const { px } = state;
  ctx.save();
  ctx.imageSmoothingEnabled = false;

  // 1. 動態地面陰影（與戰鬥場景一致）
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

  // 2. 地面鋸齒能量裂縫
  if (state.groundCrack) {
    const gc = state.groundCrack;
    const xEnd = gc.x0 + (gc.x1 - gc.x0) * gc.t;
    const steps = Math.max(4, Math.floor((xEnd - gc.x0) / (px * 2)));
    for (let i = 0; i <= steps; i++) {
      const cx = gc.x0 + (xEnd - gc.x0) * (i / steps);
      const zig = (i % 2 === 0 ? -1 : 1) * px;
      pGrid(ctx, cx - px * 2, gc.y + zig - px, px * 4, px * 3, "#5c0d14", px);
      pGrid(ctx, cx - px, gc.y + zig, px * 3, px, "#ffd76a", px);
    }
  }

  // 3. 地面離散像素衝擊波
  if (state.shockwave) {
    const sw = state.shockwave;
    const rx = Math.round(drawSize * (0.28 + sw.t * 0.56));
    const ry = Math.max(px * 3, Math.round(rx * 0.26));
    pPixelArc(ctx, sw.x, sw.y, rx, ry, 0, Math.PI * 2, 20, px * 3, px * 2, "#8c1414", px);
    pPixelArc(ctx, sw.x, sw.y, rx, ry, 0, Math.PI * 2, 20, px * 2, px * 1, "#ffd76a", px);
    pPixelArc(ctx, sw.x, sw.y, Math.round(rx * 0.72), Math.round(ry * 0.72), 0, Math.PI * 2, 16, px * 2, px * 1, "#ffffff", px);
  }

  // 4. 塵土像素粒子
  for (const p of state.particles) {
    if (p.kind !== "dust") continue;
    ctx.globalAlpha = Math.max(0.22, p.life / p.maxLife);
    pGrid(ctx, p.x - p.size * 0.5, p.y - p.size * 0.5, p.size, p.size, p.color, px);
  }
  ctx.globalAlpha = 1;

  // 5. 高速殘影
  if (drawSlimeGhostFn && state.afterimages.length > 0) {
    for (const g of state.afterimages) {
      ctx.save();
      ctx.globalAlpha = 0.24 * (g.life / g.maxLife);
      ctx.translate(Math.round(g.x), Math.round(g.y - drawSize * 0.44));
      if (g.rot) ctx.rotate(g.rot);
      ctx.scale(g.sx, g.sy);
      drawSlimeGhostFn(ctx);
      ctx.restore();
    }
    ctx.globalAlpha = 1;
  }

  // 6. 火炎曲舞後層像素火舌
  if (state.fireSpinFlames) drawFireSpinHalf(ctx, state.fireSpinFlames, px, "back");

  ctx.restore();
}

export function drawFighterWeaponBehind(ctx, state) {
  if (!state || !state.weaponsBehind.length) return;
  drawWeaponItems(ctx, state.weaponsBehind, state);
}

export function drawFighterWeaponFront(ctx, state) {
  if (!state || !state.weaponsFront.length) return;
  drawWeaponItems(ctx, state.weaponsFront, state);
}

export function drawFighterWorldFront(ctx, state, drawSize) {
  if (!state) return;
  const { px } = state;
  ctx.save();
  ctx.imageSmoothingEnabled = false;

  // 1. Terry Burn Knuckle 連貫鋸齒狀像素烈焰錐（緊密銜接無斷層！）
  if (state.burnFlame) {
    const bf = state.burnFlame;
    const cols = Math.max(8, Math.floor(bf.len / (px * 2)));
    for (let i = 0; i < cols; i++) {
      const u = i / (cols - 1);
      const x = bf.x - bf.len * u;
      const flick = ((bf.phase + i) % 2 === 0 ? 1 : -1) * px;
      const h = Math.max(px * 2, Math.round(px * (11 - u * 8)));
      // 深紅外緣
      pGrid(ctx, x - px * 2, bf.y - h * 0.5 - px + flick * 0.5, px * 3, h + px * 2, "#8c1414", px);
      // 橘紅主焰
      pGrid(ctx, x - px * 2, bf.y - h * 0.5 + flick * 0.5, px * 3, h, u < 0.5 ? "#ff681a" : "#d92638", px);
      // 金黃核心
      if (u < 0.72) {
        const mh = Math.max(px * 2, Math.round(h * 0.6));
        pGrid(ctx, x - px, bf.y - mh * 0.5, px * 3, mh, "#ffd76a", px);
      }
      if (u < 0.36) {
        pGrid(ctx, x - px, bf.y - px, px * 2, px * 2, "#ffffff", px);
      }
    }
  }

  // 2. Terry Crack Shoot 連貫階梯像素火焰翻滾弧線
  if (state.crackArc) {
    const ca = state.crackArc;
    const aStart = -Math.PI * 1.15 + ca.t * Math.PI * 1.35;
    pPixelArc(ctx, ca.cx, ca.cy, ca.r, ca.r * 0.86, aStart, aStart + Math.PI * 0.84, 22, px * 4, px * 3, "#8c1414", px);
    pPixelArc(ctx, ca.cx, ca.cy, ca.r, ca.r * 0.86, aStart + 0.06, aStart + Math.PI * 0.78, 20, px * 3, px * 2, "#ff681a", px);
    pPixelArc(ctx, ca.cx, ca.cy, ca.r, ca.r * 0.86, aStart + 0.14, aStart + Math.PI * 0.70, 16, px * 2, px * 2, "#ffd76a", px);
    pPixelArc(ctx, ca.cx, ca.cy, ca.r, ca.r * 0.86, aStart + 0.28, aStart + Math.PI * 0.56, 12, px * 2, px * 1, "#ffffff", px);
  }

  // 3. Terry Buster Wolf 連貫青金白像素衝擊波＆巨型爆發
  if (state.busterBurst) {
    const bb = state.busterBurst;
    const isBurst = bb.mode === "burst";
    const len = Math.round(drawSize * (isBurst ? 0.88 : 0.64) * bb.power);
    const cols = Math.max(10, Math.floor(len / (px * 2)));
    for (let i = 0; i < cols; i++) {
      const u = i / (cols - 1);
      const x = bb.x + len * (isBurst ? u : (u - 0.15));
      const h = isBurst
        ? Math.max(px * 3, Math.round(px * 16 * bb.power * Math.sin((0.12 + u * 0.82) * Math.PI)))
        : Math.max(px * 2, Math.round(px * 11 * bb.power * (1 - u * 0.68)));
      const flick = ((bb.phase + i) % 2 === 0 ? 1 : 0) * px;
      pGrid(ctx, x - px, bb.y - h * 0.5 - px + flick * 0.5, px * 3, h + px * 2, "#1a66b8", px);
      pGrid(ctx, x - px, bb.y - h * 0.5 + flick * 0.5, px * 3, h, (isBurst && u > 0.55) ? "#ffd76a" : "#7ce8ff", px);
      const ch = Math.max(px * 2, Math.round(h * 0.48));
      pGrid(ctx, x - px, bb.y - ch * 0.5, px * 3, ch, "#ffffff", px);
    }
  }

  // 4. Terry Power Geyser 三柱像素能量噴泉
  if (state.powerGeyser) drawPowerGeyser(ctx, state.powerGeyser, drawSize, px);

  // 5. Kyoshiro 歌舞伎薙刀連貫階梯像素斬擊弧
  if (state.kabukiSlashArc) {
    const ka = state.kabukiSlashArc;
    const thick = ka.big ? 4 : 3;
    const a0 = ka.big ? -Math.PI * 0.50 : -Math.PI * 0.35 + ((ka.phase % 4) * 0.14);
    const a1 = ka.big ? Math.PI * 0.40 : a0 + Math.PI * 0.72;
    pPixelArc(ctx, ka.cx, ka.cy, ka.rx, ka.ry, a0, a1, ka.big ? 24 : 18, px * thick, px * 2, "#5c0d14", px);
    pPixelArc(ctx, ka.cx, ka.cy, ka.rx, ka.ry, a0 + 0.05, a1 - 0.05, ka.big ? 22 : 16, px * (thick - 1), px * 2, "#d92638", px);
    pPixelArc(ctx, ka.cx, ka.cy, ka.rx - px, ka.ry, a0 + 0.12, a1 - 0.12, ka.big ? 18 : 13, px * 2, px * 1, "#ffd76a", px);
    if (ka.big) {
      pPixelArc(ctx, ka.cx, ka.cy, ka.rx - px, ka.ry, a0 + 0.22, a1 - 0.22, 12, px * 2, px * 1, "#ffffff", px);
    }
  }

  // 6. Kyoshiro 火炎曲舞前層像素火舌
  if (state.fireSpinFlames) drawFireSpinHalf(ctx, state.fireSpinFlames, px, "front");

  // 7. Kyoshiro 巨型像素歌舞伎大蝦蟆（大蝦蟆地獄主角！）
  if (state.giantToad) drawPixelToad(ctx, state.giantToad, px);

  // 8. 歌舞伎召喚／爆裂像素煙雲團
  if (state.smokeClouds && state.smokeClouds.length > 0) {
    for (const sc of state.smokeClouds) {
      pSmokePuff(ctx, sc.x, sc.y, sc.r, px);
    }
  }


  // 8b. 霸王丸 旋風裂斬：階梯狀像素旋風柱
  if (state.haohTornado) {
    const ht = state.haohTornado;
    const hTotal = Math.round(drawSize * 0.82 * ht.power);
    const bands = Math.max(6, Math.floor(hTotal / (px * 3)));
    for (let i = 0; i < bands; i++) {
      const u = i / Math.max(1, bands - 1);
      const y = ht.y - (i + 1) * px * 3;
      const wPx = Math.max(4, Math.round((4 + u * 11) * Math.min(1.25, ht.power)));
      const sway = Math.round(Math.sin(ht.phase * 0.65 + i * 0.9) * 3) * px;
      const x = ht.x + sway - Math.round((wPx * px) / 2);
      pGrid(ctx, x - px, y, (wPx + 2) * px, px * 3, "#7a240e", px);
      pGrid(ctx, x, y, wPx * px, px * 2, i % 2 === 0 ? "#ff8c24" : "#e85d24", px);
      if (wPx >= 6) {
        const iw = Math.max(2, wPx - 4);
        pGrid(ctx, x + px * 2, y, iw * px, px * 2, "#ffd76a", px);
      }
      if (i % 3 === 1 && wPx >= 7) {
        pGrid(ctx, x + px * 3, y, Math.max(2, wPx - 6) * px, px, "#ffffff", px);
      }
    }
  }

  // 8c. 霸王丸 弧月斬：巨大像素月牙斬弧
  if (state.kogetsuCrescent) {
    const kc = state.kogetsuCrescent;
    const a0 = Math.PI * 0.55 - kc.t * Math.PI * 0.45;
    const a1 = a0 - Math.PI * (kc.big ? 1.15 : 0.95);
    const steps = kc.big ? 28 : 22;
    pPixelArc(ctx, kc.cx, kc.cy, kc.rx, kc.ry, a0, a1, steps, px * 5, px * 3, "#7a1212", px);
    pPixelArc(ctx, kc.cx, kc.cy, kc.rx, kc.ry, a0 - 0.04, a1 + 0.04, steps, px * 4, px * 2, "#ff7a1a", px);
    pPixelArc(ctx, kc.cx, kc.cy, kc.rx - px, kc.ry - px, a0 - 0.10, a1 + 0.10, steps - 4, px * 3, px * 2, "#ffd76a", px);
    pPixelArc(ctx, kc.cx, kc.cy, kc.rx - px * 2, kc.ry - px, a0 - 0.20, a1 + 0.20, steps - 8, px * 2, px * 1, "#ffffff", px);
  }

  // 8d. 霸王丸 天霸封神斬：極大像素十字劍氣＋斬裂光柱
  if (state.tenhaCross) {
    const tc = state.tenhaCross;
    const grow = tc.t < 0.25 ? (tc.t / 0.25) : (tc.t < 0.72 ? 1 : Math.max(0, 1 - (tc.t - 0.72) / 0.28));
    if (grow > 0.08) {
      const span = Math.round(drawSize * 0.85 * grow);
      const thick = Math.max(2, Math.round(5 * grow));
      const steps = Math.max(10, Math.floor((span * 2) / (px * 2)));
      for (const dir of [-1, 1]) {
        for (let i = 0; i <= steps; i++) {
          const u = (i / steps) * 2 - 1;
          const sxp = tc.x + u * span;
          const syp = tc.y + dir * u * span * 0.82;
          const taper = Math.max(1, Math.round(thick * (1 - Math.abs(u) * 0.65)));
          pGrid(ctx, sxp - px * (taper + 1), syp - px * (taper + 1), px * (taper * 2 + 2), px * (taper * 2 + 2), "#7a1212", px);
          pGrid(ctx, sxp - px * taper, syp - px * taper, px * (taper * 2), px * (taper * 2), "#ff681a", px);
          if (taper >= 2) pGrid(ctx, sxp - px * (taper - 1), syp - px * (taper - 1), px * ((taper - 1) * 2), px * ((taper - 1) * 2), "#ffd76a", px);
          if (Math.abs(u) < 0.65) pGrid(ctx, sxp - px, syp - px, px * 2, px * 2, "#ffffff", px);
        }
      }
    }
  }

  // 8e. 不知火舞 花蝶扇：飛行旋轉紙扇＋像素火焰尾跡
  if (state.kachousenFan && imgReady(ASSETS.dancerSheet)) {
    const kf = state.kachousenFan;
    for (let i = 1; i <= 5; i++) {
      const txp = kf.x - i * px * 5;
      const typ = kf.y + ((kf.phase + i) % 2 === 0 ? -px : px);
      const sz = Math.max(px * 2, px * (6 - i));
      pGrid(ctx, txp - sz * 0.5, typ - sz * 0.5, sz, sz, i <= 2 ? "#ffd76a" : "#ff5c24", px);
    }
    ctx.save();
    ctx.imageSmoothingEnabled = false;
    ctx.translate(Math.round(kf.x), Math.round(kf.y));
    ctx.rotate(kf.rot);
    ctx.scale(kf.scale, kf.scale);
    ctx.drawImage(
      ASSETS.dancerSheet,
      FAN_OPEN.x, FAN_OPEN.y, FAN_OPEN.w, FAN_OPEN.h,
      -Math.round(FAN_OPEN.w * 0.5), -Math.round(FAN_OPEN.h * 0.5),
      FAN_OPEN.w, FAN_OPEN.h
    );
    ctx.restore();
  }

  // 8f. 不知火舞 龍炎舞：旋身赤金像素龍炎環
  if (state.ryuuenRing) {
    const rr = state.ryuuenRing;
    const aOff = (rr.phase * 0.42) % (Math.PI * 2);
    pPixelArc(ctx, rr.cx, rr.cy, rr.rx, rr.ry, aOff, aOff + Math.PI * 1.65, 24, px * 4, px * 3, "#8c1414", px);
    pPixelArc(ctx, rr.cx, rr.cy, rr.rx, rr.ry, aOff + 0.08, aOff + Math.PI * 1.55, 22, px * 3, px * 2, "#ff5c24", px);
    pPixelArc(ctx, rr.cx, rr.cy, rr.rx - px, rr.ry, aOff + 0.16, aOff + Math.PI * 1.35, 18, px * 2, px * 1, "#ffd76a", px);
    for (let i = 0; i < 4; i++) {
      const a = aOff + (i / 4) * Math.PI * 2;
      pFlameTongue(ctx, rr.cx + Math.cos(a) * rr.rx, rr.cy + Math.sin(a) * rr.ry, 2, px, (rr.phase + i) % 2);
    }
  }

  // 8g. 不知火舞 飛鼠之舞／超必殺忍蜂：水平／斜下像素烈焰飛彈尾跡
  if (state.shinobibachiFlame) {
    const sf = state.shinobibachiFlame;
    const cols = Math.max(10, Math.floor(sf.len / (px * 2)));
    const ca = Math.cos(sf.angle || 0), sa = Math.sin(sf.angle || 0);
    for (let i = 0; i < cols; i++) {
      const u = i / (cols - 1);
      const dist = sf.len * u;
      const x = sf.x - ca * dist;
      const y = sf.y - sa * dist + (((sf.phase + i) % 2 === 0 ? 1 : -1) * px);
      const h = Math.max(px * 2, Math.round(px * (13 - u * 9)));
      pGrid(ctx, x - px * 2, y - h * 0.5 - px, px * 3, h + px * 2, "#8c1414", px);
      pGrid(ctx, x - px * 2, y - h * 0.5, px * 3, h, u < 0.45 ? "#ff681a" : "#d92638", px);
      if (u < 0.72) {
        const mh = Math.max(px * 2, Math.round(h * 0.55));
        pGrid(ctx, x - px, y - mh * 0.5, px * 3, mh, "#ffd76a", px);
      }
      if (u < 0.35) pGrid(ctx, x - px, y - px, px * 2, px * 2, "#ffffff", px);
    }
  }

  // 8h. 不知火舞 鳳凰之舞：巨型對稱像素鳳凰炎翼
  if (state.hououWings) {
    const hw = state.hououWings;
    const grow = hw.t < 0.25 ? (hw.t / 0.25) : (hw.t < 0.75 ? 1 : Math.max(0, 1 - (hw.t - 0.75) / 0.25));
    if (grow > 0.1) {
      const wingSpan = Math.round(drawSize * 0.86 * grow);
      const feathers = 7;
      for (const side of [-1, 1]) {
        for (let i = 0; i < feathers; i++) {
          const u = i / (feathers - 1);
          const fx = hw.x + side * (px * 4 + wingSpan * (0.25 + u * 0.75));
          const fy = hw.y + px * 6 - Math.round(Math.sin((0.2 + u * 0.75) * Math.PI) * drawSize * 0.56 * grow);
          const fw = px * Math.max(3, Math.round(7 - u * 3));
          const fh = px * Math.max(4, Math.round((12 - u * 5) * grow));
          const flick = ((hw.frame + i) % 2 === 0 ? 0 : -px);
          pGrid(ctx, fx - fw * 0.5 - px, fy - fh * 0.5 + flick - px, fw + px * 2, fh + px * 2, "#8c1414", px);
          pGrid(ctx, fx - fw * 0.5, fy - fh * 0.5 + flick, fw, fh, i < 3 ? "#ff681a" : "#d92638", px);
          pGrid(ctx, fx - fw * 0.3, fy - fh * 0.35 + flick, Math.max(px * 2, fw - px * 2), Math.max(px * 2, fh - px * 4), "#ffd76a", px);
          if (i < 3) pGrid(ctx, fx - px, fy - px + flick, px * 2, px * 3, "#ffffff", px);
        }
      }
      pGrid(ctx, hw.x - px * 4, hw.y - px * 8, px * 8, px * 14, "#ff681a", px);
      pGrid(ctx, hw.x - px * 2, hw.y - px * 6, px * 4, px * 10, "#ffd76a", px);
      pGrid(ctx, hw.x - px, hw.y - px * 4, px * 2, px * 6, "#ffffff", px);
    }
  }

  // 9. 像素打擊特效
  for (const h of state.hitEffects) drawPixelHitEffect(ctx, h, px);

  // 10. 火花與歌舞伎花瓣
  for (const p of state.particles) {
    if (p.kind !== "spark" && p.kind !== "petal") continue;
    ctx.globalAlpha = Math.max(0.22, p.life / p.maxLife);
    pGrid(ctx, p.x - p.size * 0.5, p.y - p.size * 0.5, p.size, p.kind === "petal" ? Math.max(px, p.size * 0.5) : p.size, p.color, px);
  }

  ctx.restore();
}
