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
  lancerSheet: null,
  breakerSheet: null,
  archerSheet: null,
  cannonSheet: null,
  onmyoshiSheet: null,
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
// lancer_sheet.png（長槍：p004 完整水平長槍、p003 槍尖閃光）
const LANCER_SPEAR = { x: 257, y: 1, w: 62, h: 14 };
const LANCER_FLASH = { x: 193, y: 1, w: 62, h: 15 };
// breaker_sheet.png（重槌：p001 舉槌、p004 橫揮、p010 平砸）
const BREAKER_UP    = { x: 41,  y: 1, w: 37, h: 43 };
const BREAKER_SWING = { x: 159, y: 1, w: 43, h: 38 };
const BREAKER_FLAT  = { x: 547, y: 1, w: 41, h: 36 };
// archer_sheet.png（長弓：p002 滿弓、p003 搭箭拉滿）
const ARCHER_BOW  = { x: 85,  y: 1, w: 40, h: 40 };
const ARCHER_DRAW = { x: 127, y: 1, w: 55, h: 40 };
// cannon_sheet.png（大筒：p002 重砲本體、p004 開火砲口焰）
const CANNON_BODY = { x: 181, y: 1, w: 87,  h: 49 };
const CANNON_FIRE = { x: 385, y: 1, w: 120, h: 49 };
// onmyoshi_sheet.png（靈鞭：p002 蓄勢彎鞭、p005 抽裂直鞭、p009 波浪鞭）
const WHIP_COIL  = { x: 107, y: 1, w: 41, h: 33 };
const WHIP_CRACK = { x: 273, y: 1, w: 83, h: 17 };
const WHIP_WAVE  = { x: 576, y: 1, w: 62, h: 14 };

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
  ASSETS.lancerSheet   = loadImg("assets/weapon_fx/lancer_sheet.png" + q);
  ASSETS.breakerSheet  = loadImg("assets/weapon_fx/breaker_sheet.png" + q);
  ASSETS.archerSheet   = loadImg("assets/weapon_fx/archer_sheet.png" + q);
  ASSETS.cannonSheet   = loadImg("assets/weapon_fx/cannon_sheet.png" + q);
  ASSETS.onmyoshiSheet = loadImg("assets/weapon_fx/onmyoshi_sheet.png" + q);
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
  "mai_natsume_suzaku",
  "mai_natsume_gekka",
  "chang_kaiten",
  "chang_bousou",
  "mina_yumi",
  "mina_taiyou",
  "maxima_vapor",
  "maxima_laser",
  "whip_boomerang",
  "whip_sonic",
]);

export function isFighterMotion(type) {
  return FIGHTER_MOTIONS.has(type);
}

export function getOugiFighterMove(jobId) {
  if (jobId === "monk") return "terry_geyser";
  if (jobId === "naginata") return "kyoshiro_gamajigoku";
  if (jobId === "swordsman") return "haohmaru_tenha";
  if (jobId === "dancer") return "mai_houou";
  if (jobId === "lancer") return "mai_natsume_gekka";
  if (jobId === "breaker") return "chang_bousou";
  if (jobId === "archer") return "mina_taiyou";
  if (jobId === "cannon") return "maxima_laser";
  if (jobId === "onmyoshi") return "whip_sonic";
  return null;
}

export function startFighterMove(ally, target, moveType, opts = {}) {
  if (!ally || !isFighterMotion(moveType)) return;
  if (!ASSETS.started) initFighterMoves();
  const isSuper = moveType === "terry_geyser" || moveType === "kyoshiro_gamajigoku"
    || moveType === "haohmaru_tenha" || moveType === "mai_houou"
    || moveType === "mai_natsume_gekka" || moveType === "chang_bousou"
    || moveType === "mina_taiyou" || moveType === "maxima_laser"
    || moveType === "whip_sonic";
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
  let suzakuBeam = null;
  let gekkaSpear = null;
  let changSpinRing = null;
  let minaArrows = [];
  let minaSunBeam = null;
  let maximaShell = null;
  let maximaBeam = null;
  let whipLash = null;
  let whipFlurry = null;
  let onmyoSeal = null;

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
  // 長槍原圖 62x14：修長貫穿槍身
  const lancerScale = (drawSize / 48) * 1.15;
  // 壞屋重槌原圖 41x38：厚重打擊感
  const breakerScale = (drawSize / 48) * 0.96;
  // 弓手長弓原圖 40x40
  const archerScale = (drawSize / 48) * 0.96;
  // 大筒重砲原圖 87x49：超大口徑可延伸出史萊姆本體前方
  const cannonScale = (drawSize / 48) * 0.88;
  // 陰陽士靈鞭原圖 83x17
  const whipScale = (drawSize / 48) * 1.12;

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
      // 侍魂構架短蹲蓄勢（刀柄穩固置於史萊姆前右側，刀刃朝前上方絕不越過頭頂）
      const t = f / 6;
      ox = -px * 3 * t;
      oy = px * 2 * t;
      sx = 1 + 0.18 * t;
      sy = 1 - 0.18 * t;
      weaponsBehind.push({
        kind: "sword", sprite: "horiz",
        x: drawSize * 0.30, y: px * 5, rot: -0.22 - 0.08 * t, scale: swordScale, worldLock: true,
      });
      if (shouldAdvance && f === 3) {
        spawnDust(fm, ally.x - px * 5, ally.y + 4, px, 3, -1);
        spawnSparks(fm, ally.x + drawSize * 0.42, ally.y - drawSize * 0.34, px, 4, ["#ffffff", "#ffd76a", "#ff8c24"]);
      }
      shadowX = ally.x + ox; shadowY = ally.y + 4; shadowScale = 1 + 0.12 * t;
    } else if (f <= 22) {
      // 旋風裂斬（Senpuu Retsuzan）：踏步前揮斬出貼地像素龍捲風，命中時捲高爆發
      const t = (f - 6) / 16;
      const lunge = Math.min(1, t / 0.45);
      const ease = 1 - Math.pow(1 - lunge, 2);
      ox = -px * 3 + (meleeDx * 0.55) * ease;
      oy = dy * ease * 0.55;
      sx = 1.18 - 0.14 * lunge;
      sy = 0.86 + 0.12 * lunge;
      const swRot = lunge < 0.55
        ? (-0.30 + (lunge / 0.55) * 0.72)
        : 0.42 - ((t - 0.25) / 0.75) * 0.32;
      weaponsBehind.push({
        kind: "sword", sprite: (f >= 9 && f <= 13) ? "cleave" : "horiz",
        x: drawSize * 0.32, y: px * 5, rot: swRot, scale: swordScale * (f <= 14 ? 1.08 : 1.0), worldLock: true,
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
      // 弧月斬（Kogetsuzan）：貼近敵前躍空迴旋上挑，刀身自前右側由前下挑向前上
      const t = (f - 22) / 19;
      if (t < 0.20) {
        const ct = t / 0.20;
        ox = meleeDx * 0.55 + (meleeDx * 0.45) * ct;
        oy = dy * (0.55 + 0.45 * ct) + px * 2 * ct;
        sx = 1 + 0.16 * ct;
        sy = 1 - 0.16 * ct;
        weaponsBehind.push({
          kind: "sword", sprite: "horiz",
          x: drawSize * 0.30, y: px * 6, rot: 0.42, scale: swordScale, worldLock: true,
        });
      } else {
        const lt = (t - 0.20) / 0.80;
        const jump = Math.sin(lt * Math.PI) * (px * 24);
        ox = meleeDx + px * 4 * lt;
        oy = dy - jump;
        rot = lt < 0.85 ? (-0.32 * Math.sin(lt * Math.PI)) : 0;
        sx = 0.94 + Math.sin(lt * Math.PI) * 0.10;
        sy = 1.08 - Math.sin(lt * Math.PI) * 0.08;
        const swRot = 0.42 - Math.min(1, lt * 1.35) * 0.78; // +0.42 -> -0.36（始終朝前／前上）
        weaponsBehind.push({
          kind: "sword", sprite: (lt >= 0.15 && lt <= 0.65) ? "cleave" : "horiz",
          x: drawSize * 0.32, y: px * 4, rot: swRot, scale: swordScale * 1.12, worldLock: true,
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
        x: drawSize * 0.30, y: px * 4, rot: -0.20, scale: swordScale, worldLock: true,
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
      // 劍氣聚能短蹲（刀柄於前右側，刀身平舉前上，絕不指向頭頂）
      const t = f / 8;
      ox = -px * 4 * t;
      oy = px * 2 * t;
      sx = 1 + 0.20 * t;
      sy = 1 - 0.20 * t;
      weaponsBehind.push({
        kind: "sword", sprite: "horiz",
        x: drawSize * 0.30, y: px * 5, rot: -0.22 - 0.08 * t, scale: swordScale * 1.05, worldLock: true,
      });
      if (shouldAdvance && (f === 2 || f === 5 || f === 7)) {
        spawnSparks(fm, ally.x + ox + drawSize * 0.44, ally.y - drawSize * 0.34, px, 5, ["#ffffff", "#ffd76a", "#ff8c24"]);
      }
      shadowX = ally.x + ox; shadowY = ally.y + 4; shadowScale = 1 + 0.14 * t;
    } else if (f <= 38) {
      // 三段高速前進連環弧月斬（worldLock 全程鎖定前右側揮出）
      const seg = f <= 18 ? 0 : (f <= 28 ? 1 : 2);
      const segStart = seg === 0 ? 8 : (seg === 1 ? 18 : 28);
      const lt = (f - segStart) / 10;
      const baseProg = (seg + lt) / 3;
      const moveEase = 1 - Math.pow(1 - Math.min(1, baseProg * 1.25), 2);
      ox = -px * 4 + (meleeDx + px * 6) * moveEase + (seg === 1 ? -px * 5 : 0);
      oy = dy * moveEase - Math.sin(lt * Math.PI) * (px * (seg === 2 ? 14 : 9));
      rot = (seg % 2 === 0 ? -0.22 : 0.22) * Math.sin(lt * Math.PI);
      sx = 1.04 + Math.sin(lt * Math.PI) * 0.12;
      sy = 0.96 - Math.sin(lt * Math.PI) * 0.08;
      const swRot = seg % 2 === 0
        ? (0.40 - lt * 0.74)   // 上挑：+0.40 -> -0.34
        : (-0.30 + lt * 0.76); // 下劈：-0.30 -> +0.46
      weaponsBehind.push({
        kind: "sword", sprite: (lt >= 0.25 && lt <= 0.75) ? "cleave" : "horiz",
        x: drawSize * 0.32, y: px * 4, rot: swRot, scale: swordScale * 1.12, worldLock: true,
      });
      kogetsuCrescent = {
        cx: tx - px * (seg === 1 ? 2 : 6),
        cy: ty - drawSize * (0.42 + seg * 0.06),
        rx: drawSize * (0.50 + seg * 0.06),
        ry: drawSize * (0.56 + seg * 0.06),
        t: lt,
        big: seg === 2,
      };
      if (shouldAdvance && (f === 12 || f === 22 || f === 32)) {
        pushAfterimage(fm, ally.x + ox, ally.y + oy, sx, sy, rot);
      }
      if (shouldAdvance && (f === 14 || f === 24 || f === 34)) {
        const hitIdx = f === 14 ? 0 : (f === 24 ? 1 : 2);
        triggerHit(fm, hitIdx, 145, 3);
        spawnHit(fm, "kabuki_slash", tx, ty - drawSize * 0.44, { angle: seg % 2 === 0 ? -0.55 : 0.55, scale: 1.3 + seg * 0.1, life: 11 });
        spawnSparks(fm, tx, ty - drawSize * 0.44, px, 10, ["#ffffff", "#ffd76a", "#ff8c24", "#c81d25"]);
      }
      shadowX = ally.x + ox; shadowY = ally.y + dy * moveEase + 4; shadowScale = 0.92;
    } else if (f <= 50) {
      // 高躍蓄勢：前右側斜舉太刀朝前上方聚氣（絕不指回頭頂後方）
      const t = (f - 38) / 12;
      const ease = 1 - Math.pow(1 - t, 2);
      ox = meleeDx + px * 6 - px * 10 * ease;
      oy = dy - px * 38 * ease;
      rot = -0.18 * ease;
      sx = 0.96;
      sy = 1.06;
      weaponsBehind.push({
        kind: "sword", sprite: "horiz",
        x: drawSize * 0.32, y: px * 4, rot: -0.26 - 0.10 * t, scale: swordScale * 1.18, worldLock: true,
      });
      if (shouldAdvance && (f === 42 || f === 46 || f === 49)) {
        spawnSparks(fm, ally.x + ox + drawSize * 0.46, ally.y + oy - drawSize * 0.40, px, 7, ["#ffffff", "#ffd76a", "#ff8c24"]);
      }
      shadowX = ally.x + ox; shadowY = ally.y + dy + 4; shadowScale = Math.max(0.4, 0.9 - 0.45 * ease);
    } else if (f <= 67) {
      // 俯衝斜劈極大十字劍氣（天霸封神斬終結！）
      const t = (f - 50) / 17;
      const dive = Math.min(1, t / 0.28);
      ox = (meleeDx - px * 4) + px * 14 * dive;
      oy = dy - px * 38 * (1 - dive);
      rot = dive < 0.95 ? 0.32 * (1 - dive) : 0;
      sx = dive < 0.95 ? 1.08 : 1 + 0.20 * Math.max(0, 1 - (t - 0.28) * 3);
      sy = dive < 0.95 ? 0.94 : 1 - 0.16 * Math.max(0, 1 - (t - 0.28) * 3);
      const swRot = -0.34 + dive * 0.84; // -0.34 -> +0.50
      weaponsBehind.push({
        kind: "sword", sprite: dive < 0.95 ? "cleave" : "horiz",
        x: drawSize * 0.32, y: px * 5, rot: swRot, scale: swordScale * 1.24, worldLock: true,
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
        x: drawSize * 0.30, y: px * 4, rot: -0.20, scale: swordScale, worldLock: true,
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


  // =========================================================================
  // 9. 長槍 普攻：麻衣・棗【朱雀連突刺】(mai_natsume_suzaku, 54 幀 ~0.9s)
  // =========================================================================
  else if (anim.type === "mai_natsume_suzaku") {
    if (f <= 6) {
      // 低姿蓄勢：槍尖水平前指，捲起赤金疾風
      const t = f / 6;
      ox = -px * 4 * t;
      oy = px * 2 * t;
      sx = 1 + 0.22 * t;
      sy = 1 - 0.22 * t;
      weaponsBehind.push({
        kind: "lancer", sprite: "spear",
        x: drawSize * 0.26, y: px * 4, rot: 0, scale: lancerScale, worldLock: true,
      });
      if (shouldAdvance && f === 3) {
        spawnDust(fm, ally.x - px * 6, ally.y + 4, px, 4, -1);
        spawnSparks(fm, ally.x + drawSize * 0.50, ally.y - drawSize * 0.34, px, 4, ["#ffffff", "#ffd76a", "#ff4d5a"]);
      }
      shadowX = ally.x + ox; shadowY = ally.y + 4; shadowScale = 1 + 0.16 * t;
    } else if (f <= 37) {
      // 疾風三連貫穿直刺（每一刺都有明顯進退活塞感＋貫穿前後列朱雀光槍氣流）
      const t = (f - 6) / 31;
      const rush = Math.min(1, t / 0.20);
      const ease = 1 - Math.pow(1 - rush, 2.5);
      const seg = f <= 16 ? 0 : (f <= 25 ? 1 : 2);
      const segStart = seg === 0 ? 7 : (seg === 1 ? 17 : 26);
      const segDur = seg === 2 ? 11 : 9;
      const lt = Math.min(1, (f - segStart) / segDur);
      const thrust = lt < 0.45 ? Math.sin((lt / 0.45) * Math.PI * 0.5) : Math.max(0, 1 - (lt - 0.45) / 0.55);
      ox = -px * 4 + (meleeDx - px * 8) * ease + thrust * px * (seg === 2 ? 14 : 9);
      oy = dy * ease + (seg === 1 ? -px * 4 * thrust : 0);
      sx = 1.16 + thrust * 0.18;
      sy = 0.86 - thrust * 0.12;
      weaponsBehind.push({
        kind: "lancer", sprite: thrust > 0.65 ? "flash" : "spear",
        x: drawSize * 0.28 + thrust * px * 5, y: px * 3, rot: seg === 1 ? -0.08 * thrust : 0, scale: lancerScale * (seg === 2 ? 1.12 : 1.0), worldLock: true,
      });
      if (thrust > 0.25) {
        suzakuBeam = {
          x0: ally.x + ox + drawSize * 0.46,
          y: ally.y + oy - drawSize * 0.38,
          len: Math.max(drawSize * 1.4, (tx - (ally.x + ox)) + drawSize * (seg === 2 ? 1.35 : 0.85)),
          power: thrust * (seg === 2 ? 1.35 : 0.95),
          phase: f,
          big: seg === 2,
        };
      }
      if (shouldAdvance && (f === 11 || f === 20 || f === 29)) {
        pushAfterimage(fm, ally.x + ox, ally.y + oy, sx, sy, 0);
      }
      if (shouldAdvance && (f === 13 || f === 21 || f === 30)) {
        const hitIdx = f === 13 ? 0 : (f === 21 ? 1 : 2);
        const isFin = hitIdx === 2;
        triggerHit(fm, hitIdx, isFin ? 200 : 120, isFin ? 4 : 2);
        spawnHit(fm, isFin ? "blast" : "fire_arc", tx + (isFin ? px * 6 : 0), ty - drawSize * 0.40, { angle: 0, scale: isFin ? 1.45 : 1.05, life: isFin ? 13 : 10 });
        spawnSparks(fm, tx, ty - drawSize * 0.40, px, isFin ? 15 : 8, ["#ffffff", "#ffd76a", "#ff4d5a", "#e62e3d"]);
        if (isFin) {
          shockwave = { x: tx, y: ty + 3, t: 0.30 };
          spawnDust(fm, tx + px * 8, ty + 4, px, 6, 1);
        }
      }
      shadowX = ally.x + ox; shadowY = ally.y + dy * ease + 4; shadowScale = 1.04;
    } else {
      // 敏捷後跳收槍歸位
      const t = Math.min(1, (f - 37) / 16);
      ox = (meleeDx - px * 8) * (1 - t);
      oy = dy * (1 - t) - Math.sin(t * Math.PI) * (px * 14);
      rot = t < 0.85 ? -0.14 * Math.sin(t * Math.PI) : 0;
      weaponsBehind.push({
        kind: "lancer", sprite: "spear",
        x: drawSize * 0.26, y: px * 4, rot: -0.06, scale: lancerScale, worldLock: true,
      });
      if (t >= 0.85) {
        const lt = (t - 0.85) / 0.15;
        sx = 1 + 0.14 * (1 - lt);
        sy = 1 - 0.12 * (1 - lt);
      }
      shadowX = ally.x + ox; shadowY = ally.y + dy * (1 - t) + 4;
      shadowScale = 1 - Math.sin(t * Math.PI) * 0.36;
      if (shouldAdvance && f === 52) spawnDust(fm, ally.x, ally.y + 4, px, 3, 1);
    }
  }

  // =========================================================================
  // 10. 長槍 奧義：麻衣・棗【月華紅蓮・穿龍投槍】(mai_natsume_gekka, 84 幀 ~1.4s)
  // =========================================================================
  else if (anim.type === "mai_natsume_gekka") {
    if (f <= 8) {
      // 深蹲聚氣＋赤金花瓣
      const t = f / 8;
      ox = -px * 5 * t;
      oy = px * 2.5 * t;
      sx = 1 + 0.24 * t;
      sy = 1 - 0.24 * t;
      weaponsBehind.push({
        kind: "lancer", sprite: "flash",
        x: drawSize * 0.28, y: px * 4, rot: -0.14, scale: lancerScale * 1.06, worldLock: true,
      });
      if (shouldAdvance && (f === 3 || f === 6)) {
        spawnPetals(fm, ally.x + ox, ally.y - drawSize * 0.35, px, 4);
        spawnSparks(fm, ally.x + ox + drawSize * 0.50, ally.y - drawSize * 0.38, px, 5, ["#ffffff", "#ffd76a", "#ff4d5a"]);
      }
      shadowX = ally.x + ox; shadowY = ally.y + 4; shadowScale = 1 + 0.18 * t;
    } else if (f <= 25) {
      // 高躍翻騰蓄力，懸空鎖定敵陣斜下瞄準！
      const t = (f - 8) / 17;
      const ease = 1 - Math.pow(1 - t, 2);
      ox = -px * 5 + meleeDx * 0.26 * ease;
      oy = -px * 40 * ease;
      rot = t < 0.55 ? Math.floor((t / 0.55) * 8) * (Math.PI / 4) : 0.12;
      sx = 0.96;
      sy = 1.06;
      weaponsBehind.push({
        kind: "lancer", sprite: "flash",
        x: drawSize * 0.28, y: px * 4, rot: t < 0.55 ? 0 : 0.36, scale: lancerScale * 1.15, worldLock: true,
      });
      if (shouldAdvance && (f === 16 || f === 21 || f === 24)) {
        spawnSparks(fm, ally.x + ox + drawSize * 0.55, ally.y + oy - drawSize * 0.26, px, 7, ["#ffffff", "#ffd76a", "#ff4d5a"]);
      }
      shadowX = ally.x + ox; shadowY = ally.y + 4; shadowScale = Math.max(0.35, 1 - 0.6 * ease);
    } else if (f <= 64) {
      // 穿龍投槍：全力擲出巨型旋轉紅蓮光槍斜下貫穿前後防線＋爆發！
      const t = (f - 25) / 39;
      const throwRecoil = Math.min(1, t / 0.18);
      ox = meleeDx * 0.26 - px * 10 * throwRecoil;
      oy = -px * 40 + px * 18 * Math.min(1, t * 1.3);
      rot = 0.25 * (1 - throwRecoil);
      sx = 1.10 - 0.10 * throwRecoil;
      sy = 0.92 + 0.08 * throwRecoil;
      // 投出前 3 幀握槍，投出後化為飛行巨型光槍
      if (f <= 28) {
        weaponsBehind.push({
          kind: "lancer", sprite: "flash",
          x: drawSize * 0.34, y: px * 5, rot: 0.38, scale: lancerScale * 1.18, worldLock: true,
        });
      }
      const flyT = Math.min(1, (f - 27) / 14);
      const startX = ally.x + ox + drawSize * 0.45;
      const startY = ally.y + oy - drawSize * 0.30;
      const endX = tx + drawSize * 0.40;
      const endY = ty - drawSize * 0.24;
      gekkaSpear = {
        x: startX + (endX - startX) * flyT,
        y: startY + (endY - startY) * flyT,
        angle: Math.atan2(endY - startY, endX - startX),
        erupt: f >= 34 ? Math.min(1, (f - 34) / 26) : 0,
        tx, ty,
        frame: f,
      };
      if (f >= 48 && f <= 62) {
        shockwave = { x: tx, y: ty + 3, t: ((f - 48) / 14) % 1 };
      }
      if (shouldAdvance && f === 28) {
        pushAfterimage(fm, ally.x + ox, ally.y + oy, sx, sy, rot);
      }
      if (shouldAdvance && (f === 33 || f === 41 || f === 50 || f === 58)) {
        const hitIdx = f === 33 ? 0 : (f === 41 ? 1 : (f === 50 ? 2 : 3));
        const isFin = hitIdx === 3;
        triggerHit(fm, hitIdx, isFin ? 260 : 155, isFin ? 5 : 3);
        spawnHit(fm, isFin ? "blast" : "fire_arc", tx + (hitIdx * px * 5 - px * 6), ty - drawSize * 0.42, { angle: 0.35, scale: isFin ? 1.65 : 1.25, life: isFin ? 15 : 11 });
        spawnSparks(fm, tx, ty - drawSize * 0.44, px, isFin ? 22 : 11, ["#ffffff", "#ffd76a", "#ff4d5a", "#b81428"]);
        if (isFin) {
          spawnDust(fm, tx, ty + 4, px, 7, 1);
          spawnPetals(fm, tx, ty - drawSize * 0.50, px, 8);
        }
      }
      shadowX = ally.x + ox; shadowY = ally.y + 4; shadowScale = Math.max(0.45, 0.55 + 0.3 * t);
    } else {
      // 華麗落地歸位並收槍
      const t = Math.min(1, (f - 64) / 19);
      ox = (meleeDx * 0.26 - px * 10) * (1 - t);
      oy = -px * 22 * (1 - t);
      rot = 0;
      weaponsBehind.push({
        kind: "lancer", sprite: "spear",
        x: drawSize * 0.26, y: px * 4, rot: -0.06, scale: lancerScale, worldLock: true,
      });
      if (t >= 0.85) {
        const lt = (t - 0.85) / 0.15;
        sx = 1 + 0.18 * (1 - lt);
        sy = 1 - 0.16 * (1 - lt);
      }
      shadowX = ally.x + ox; shadowY = ally.y + 4; shadowScale = 0.65 + 0.35 * t;
      if (shouldAdvance && f === 81) spawnDust(fm, ally.x, ally.y + 4, px, 4, 1);
    }
  }

  // =========================================================================
  // 11. 壞屋 普攻：陳國漢【鐵球大迴轉 → 鐵球粉碎擊】(chang_kaiten, 54 幀 ~0.9s)
  // =========================================================================
  else if (anim.type === "chang_kaiten") {
    if (f <= 6) {
      // 沉重四股踏蹲蓄力
      const t = f / 6;
      ox = -px * 3 * t;
      oy = px * 3 * t;
      sx = 1 + 0.26 * t;
      sy = 1 - 0.26 * t;
      weaponsBehind.push({
        kind: "breaker", sprite: "forward",
        x: 0, y: px * 4, rot: 0.05 - 0.43 * t, scale: breakerScale, worldLock: true,
      });
      if (shouldAdvance && f === 4) spawnDust(fm, ally.x, ally.y + 4, px, 5, -1);
      shadowX = ally.x + ox; shadowY = ally.y + 4; shadowScale = 1 + 0.22 * t;
    } else if (f <= 26) {
      // 鐵球大迴轉：本體高速自轉前衝，重槌在前方捲起厚重旋風連擊！
      const t = (f - 6) / 20;
      const ease = 1 - Math.pow(1 - t, 1.8);
      ox = -px * 3 + (meleeDx - px * 2) * ease;
      oy = dy * ease - Math.abs(Math.sin(t * Math.PI * 3)) * px * 5;
      const spinPhase = f % 4;
      sx = spinPhase === 1 || spinPhase === 3 ? 0.86 : 1.18;
      sy = spinPhase === 1 || spinPhase === 3 ? 1.12 : 0.88;
      const hammerRot = Math.sin(f * 1.15) * 0.36; // 始終朝前方擺動，絕不越過頭頂
      weaponsBehind.push({
        kind: "breaker", sprite: "forward",
        x: 0, y: px * 4, rot: hammerRot, scale: breakerScale * 1.08, worldLock: true,
      });
      changSpinRing = {
        cx: ally.x + ox + drawSize * 0.42,
        cy: ally.y + oy - drawSize * 0.34,
        rx: drawSize * 0.56,
        ry: drawSize * 0.24,
        phase: f,
      };
      if (shouldAdvance && (f === 11 || f === 19)) {
        pushAfterimage(fm, ally.x + ox, ally.y + oy, sx, sy, 0);
      }
      if (shouldAdvance && (f === 14 || f === 22)) {
        const hitIdx = f === 14 ? 0 : 1;
        triggerHit(fm, hitIdx, 145, 3);
        spawnHit(fm, "fire_punch", tx - px * 4, ty - drawSize * 0.38, { scale: 1.15, life: 10 });
        spawnSparks(fm, tx, ty - drawSize * 0.38, px, 10, ["#ffffff", "#ffd76a", "#e88a24", "#7a5230"]);
      }
      shadowX = ally.x + ox; shadowY = ally.y + dy * ease + 4; shadowScale = 1.06;
    } else if (f <= 41) {
      // 鐵球粉碎擊：躍空前舉重槌 → 猛力垂直砸地碎甲！
      const t = (f - 26) / 15;
      const slamT = Math.min(1, t / 0.52);
      const jump = slamT < 1 ? Math.sin(slamT * Math.PI) * (px * 28) : 0;
      ox = (meleeDx - px * 2) + px * 6 * slamT;
      oy = dy - jump;
      const isSlam = f >= 34;
      sx = isSlam ? 1 + 0.28 * Math.max(0, 1 - (f - 34) / 7) : 0.94;
      sy = isSlam ? 1 - 0.24 * Math.max(0, 1 - (f - 34) / 7) : 1.08;
      weaponsBehind.push({
        kind: "breaker", sprite: isSlam ? "flat" : "forward",
        x: drawSize * 0.32, y: isSlam ? px * 7 : px * 4, rot: isSlam ? 0.35 : -0.48, scale: breakerScale * 1.18, worldLock: true,
      });
      if (isSlam) {
        groundCrack = { x: tx - px * 4, y: ty + 3, progress: Math.min(1, (f - 34) / 5) };
        shockwave = { x: tx, y: ty + 3, t: Math.min(1, (f - 34) / 7) };
      }
      if (shouldAdvance && f === 34) {
        triggerHit(fm, 2, 230, 5);
        spawnHit(fm, "blast", tx, ty - drawSize * 0.28, { scale: 1.55, life: 13 });
        spawnSparks(fm, tx, ty - drawSize * 0.26, px, 18, ["#ffffff", "#ffd76a", "#e88a24", "#9e5c24"]);
        spawnDust(fm, tx, ty + 4, px, 8, 1);
      }
      shadowX = ally.x + ox; shadowY = ally.y + dy + 4;
      shadowScale = isSlam ? 1.24 : Math.max(0.45, 1 - jump / (px * 44));
    } else {
      // 沉重後跳歸位
      const t = Math.min(1, (f - 41) / 12);
      ox = (meleeDx + px * 4) * (1 - t);
      oy = dy * (1 - t) - Math.sin(t * Math.PI) * (px * 11);
      weaponsBehind.push({
        kind: "breaker", sprite: "forward",
        x: 0, y: px * 4, rot: -0.12, scale: breakerScale, worldLock: true,
      });
      if (t >= 0.85) {
        const lt = (t - 0.85) / 0.15;
        sx = 1 + 0.20 * (1 - lt);
        sy = 1 - 0.18 * (1 - lt);
      }
      shadowX = ally.x + ox; shadowY = ally.y + dy * (1 - t) + 4; shadowScale = 1.05;
      if (shouldAdvance && f === 52) spawnDust(fm, ally.x, ally.y + 4, px, 5, 1);
    }
  }

  // =========================================================================
  // 12. 壞屋 奧義：陳國漢【鐵球大暴走】(chang_bousou, 84 幀 ~1.4s)
  // =========================================================================
  else if (anim.type === "chang_bousou") {
    if (f <= 8) {
      // 暴怒重踏蓄力
      const t = f / 8;
      ox = -px * 4 * t;
      oy = px * 3 * t;
      sx = 1 + 0.30 * t;
      sy = 1 - 0.28 * t;
      weaponsBehind.push({
        kind: "breaker", sprite: "forward",
        x: 0, y: px * 4, rot: -0.12 - 0.36 * t, scale: breakerScale * 1.12, worldLock: true,
      });
      if (shouldAdvance && (f === 3 || f === 6)) {
        spawnDust(fm, ally.x, ally.y + 4, px, 5, -1);
        spawnSparks(fm, ally.x + drawSize * 0.35, ally.y - drawSize * 0.36, px, 5, ["#ffffff", "#ffd76a", "#ff7a1a"]);
      }
      shadowX = ally.x + ox; shadowY = ally.y + 4; shadowScale = 1 + 0.24 * t;
    } else if (f <= 42) {
      // 暴怒重踏猛衝三連砸！
      const seg = f <= 19 ? 0 : (f <= 30 ? 1 : 2);
      const segStart = seg === 0 ? 8 : (seg === 1 ? 19 : 30);
      const lt = (f - segStart) / 11;
      const baseProg = (seg + Math.min(1, lt * 1.15)) / 3;
      ox = -px * 4 + (meleeDx + px * 2) * baseProg;
      oy = dy * baseProg - Math.sin(Math.min(1, lt / 0.65) * Math.PI) * (px * 14);
      const slammed = lt >= 0.65;
      sx = slammed ? 1.26 : 0.94;
      sy = slammed ? 0.78 : 1.08;
      weaponsBehind.push({
        kind: "breaker", sprite: slammed ? "flat" : "forward",
        x: drawSize * 0.32, y: slammed ? px * 6 : px * 4, rot: slammed ? 0.38 : -0.20 - 0.28 * Math.sin(Math.min(1, lt / 0.65) * Math.PI), scale: breakerScale * 1.15, worldLock: true,
      });
      if (slammed) {
        shockwave = { x: ally.x + ox + drawSize * 0.36, y: ally.y + dy * baseProg + 3, t: (lt - 0.65) / 0.35 };
      }
      if (shouldAdvance && (f === 16 || f === 27 || f === 38)) {
        const hitIdx = f === 16 ? 0 : (f === 27 ? 1 : 2);
        pushAfterimage(fm, ally.x + ox, ally.y + oy, sx, sy, 0);
        triggerHit(fm, hitIdx, 175, 3);
        spawnHit(fm, "fire_punch", tx, ty - drawSize * 0.32, { scale: 1.3 + seg * 0.1, life: 11 });
        spawnSparks(fm, tx, ty - drawSize * 0.30, px, 12, ["#ffffff", "#ffd76a", "#ff7a1a", "#9e5c24"]);
        spawnDust(fm, tx, ty + 4, px, 6, 1);
      }
      shadowX = ally.x + ox; shadowY = ally.y + dy * baseProg + 4; shadowScale = slammed ? 1.20 : 0.85;
    } else if (f <= 67) {
      // 高躍垂直重槌裂地終結大爆發！
      const t = (f - 42) / 25;
      const diveT = Math.min(1, t / 0.48);
      const jump = diveT < 1 ? Math.sin(diveT * Math.PI) * (px * 44) : 0;
      ox = meleeDx + px * 2 + px * 4 * diveT;
      oy = dy - jump;
      const landed = f >= 54;
      rot = !landed ? Math.floor(diveT * 8) * (Math.PI / 4) : 0;
      sx = landed ? 1 + 0.32 * Math.max(0, 1 - (f - 54) / 13) : 0.96;
      sy = landed ? 1 - 0.28 * Math.max(0, 1 - (f - 54) / 13) : 1.06;
      weaponsBehind.push({
        kind: "breaker", sprite: landed ? "flat" : "forward",
        x: drawSize * 0.34, y: landed ? px * 7 : px * 4, rot: landed ? 0.40 : -0.48 + 0.30 * diveT, scale: breakerScale * 1.28, worldLock: true,
      });
      if (landed) {
        groundCrack = { x: tx - px * 6, y: ty + 3, progress: Math.min(1, (f - 54) / 6) };
        shockwave = { x: tx, y: ty + 3, t: ((f - 54) / 10) % 1 };
        powerGeyser = { x: tx, y: ty + 4, t: Math.min(1, (f - 54) / 14), frame: f };
      }
      if (shouldAdvance && f === 54) {
        triggerHit(fm, 3, 240, 5);
        spawnHit(fm, "blast", tx, ty - drawSize * 0.34, { scale: 1.65, life: 14 });
        spawnSparks(fm, tx, ty - drawSize * 0.34, px, 20, ["#ffffff", "#ffd76a", "#ff7a1a", "#9e5c24"]);
        spawnDust(fm, tx, ty + 4, px, 9, 1);
      } else if (shouldAdvance && f === 60) {
        triggerHit(fm, 4, 280, 5);
        spawnHit(fm, "blast", tx, ty - drawSize * 0.48, { scale: 1.80, life: 15 });
        spawnSparks(fm, tx, ty - drawSize * 0.46, px, 24, ["#ffffff", "#ffd76a", "#ff5c1a", "#c81d25"]);
      }
      shadowX = ally.x + ox; shadowY = ally.y + dy + 4;
      shadowScale = landed ? 1.30 : Math.max(0.4, 1 - jump / (px * 52));
    } else {
      // 兩段重跳歸位
      const t = Math.min(1, (f - 67) / 16);
      ox = (meleeDx + px * 6) * (1 - t);
      oy = dy * (1 - t) - Math.abs(Math.sin(t * Math.PI * 2)) * (px * 12);
      weaponsBehind.push({
        kind: "breaker", sprite: "forward",
        x: 0, y: px * 4, rot: -0.12, scale: breakerScale, worldLock: true,
      });
      shadowX = ally.x + ox; shadowY = ally.y + dy * (1 - t) + 4; shadowScale = 1.05;
      if (shouldAdvance && f === 82) spawnDust(fm, ally.x, ally.y + 4, px, 5, 1);
    }
  }

  // =========================================================================
  // 13. 弓手 普攻：真鏡名美娜【地弓心 → 天弓心】(mina_yumi, 54 幀 ~0.9s)
  // =========================================================================
  else if (anim.type === "mina_yumi") {
    if (f <= 7) {
      // 後跳拉弓蓄勢
      const t = f / 7;
      ox = -px * 12 * t;
      oy = -Math.sin(t * Math.PI) * px * 8;
      sx = 1 + 0.14 * t;
      sy = 1 - 0.12 * t;
      weaponsBehind.push({
        kind: "archer", sprite: "draw",
        x: drawSize * 0.30, y: px * 2, rot: 0, scale: archerScale, worldLock: true,
      });
      if (shouldAdvance && f === 4) {
        spawnSparks(fm, ally.x + ox + drawSize * 0.55, ally.y - drawSize * 0.38, px, 5, ["#ffffff", "#9ef7b0", "#45c97a", "#ffd76a"]);
      }
      shadowX = ally.x + ox; shadowY = ally.y + 4; shadowScale = 0.95;
    } else if (f <= 24) {
      // 地弓心：平射翠金破空箭直貫目標！
      const t = (f - 7) / 17;
      const fireRec = f >= 10 && f <= 16 ? Math.sin(((f - 10) / 6) * Math.PI) : 0;
      ox = -px * 12 - fireRec * px * 5;
      oy = 0;
      sx = 1 - fireRec * 0.14;
      sy = 1 + fireRec * 0.12;
      weaponsBehind.push({
        kind: "archer", sprite: f < 10 ? "draw" : "bow",
        x: drawSize * 0.32, y: px * 2, rot: 0, scale: archerScale * 1.04, worldLock: true,
      });
      if (f >= 10 && f <= 20) {
        const at = Math.min(1, (f - 10) / 8);
        const sx0 = ally.x + ox + drawSize * 0.55;
        const sy0 = ally.y - drawSize * 0.38;
        minaArrows.push({
          x: sx0 + (tx - sx0) * at,
          y: sy0 + ((ty - drawSize * 0.38) - sy0) * at,
          angle: Math.atan2((ty - drawSize * 0.38) - sy0, tx - sx0),
          color: "#45e688",
          big: false,
        });
      }
      if (shouldAdvance && f === 18) {
        triggerHit(fm, 0, 140, 3);
        spawnHit(fm, "buster_hit", tx, ty - drawSize * 0.38, { scale: 1.15, life: 11 });
        spawnSparks(fm, tx, ty - drawSize * 0.38, px, 11, ["#ffffff", "#9ef7b0", "#45e688", "#ffd76a"]);
      }
      shadowX = ally.x + ox; shadowY = ally.y + 4; shadowScale = 1.0;
    } else if (f <= 43) {
      // 天弓心：輕盈躍空斜下狙擊高會心金箭！
      const t = (f - 24) / 19;
      const jump = Math.sin(t * Math.PI) * (px * 26);
      const fireRec = f >= 29 && f <= 35 ? Math.sin(((f - 29) / 6) * Math.PI) : 0;
      ox = -px * 12 + px * 8 * t - fireRec * px * 5;
      oy = -jump;
      rot = -0.10 * Math.sin(t * Math.PI);
      weaponsBehind.push({
        kind: "archer", sprite: f < 29 ? "draw" : "bow",
        x: drawSize * 0.32, y: px * 2, rot: 0.22, scale: archerScale * 1.08, worldLock: true,
      });
      if (f >= 29 && f <= 38) {
        const at = Math.min(1, (f - 29) / 7);
        const sx0 = ally.x + ox + drawSize * 0.52;
        const sy0 = ally.y + oy - drawSize * 0.32;
        minaArrows.push({
          x: sx0 + (tx - sx0) * at,
          y: sy0 + ((ty - drawSize * 0.36) - sy0) * at,
          angle: Math.atan2((ty - drawSize * 0.36) - sy0, tx - sx0),
          color: "#ffd76a",
          big: true,
        });
      }
      if (shouldAdvance && f === 29) {
        pushAfterimage(fm, ally.x + ox, ally.y + oy, sx, sy, rot);
      }
      if (shouldAdvance && f === 36) {
        triggerHit(fm, 1, 200, 4);
        spawnHit(fm, "blast", tx, ty - drawSize * 0.38, { scale: 1.4, life: 13 });
        spawnSparks(fm, tx, ty - drawSize * 0.38, px, 16, ["#ffffff", "#ffd76a", "#9ef7b0", "#ff8c24"]);
        shockwave = { x: tx, y: ty + 3, t: 0.35 };
      }
      shadowX = ally.x + ox; shadowY = ally.y + 4;
      shadowScale = Math.max(0.45, 1 - jump / (px * 44));
    } else {
      // 輕盈歸位
      const t = Math.min(1, (f - 43) / 10);
      ox = -px * 4 * (1 - t);
      oy = -Math.sin(t * Math.PI) * px * 6;
      weaponsBehind.push({
        kind: "archer", sprite: "bow",
        x: drawSize * 0.30, y: px * 2, rot: 0, scale: archerScale, worldLock: true,
      });
      shadowX = ally.x + ox; shadowY = ally.y + 4; shadowScale = 1.0;
    }
  }

  // =========================================================================
  // 14. 弓手 奧義：真鏡名美娜【無慈悲な太陽】(mina_taiyou, 84 幀 ~1.4s)
  // =========================================================================
  else if (anim.type === "mina_taiyou") {
    if (f <= 8) {
      // 後蹲聚光
      const t = f / 8;
      ox = -px * 10 * t;
      oy = px * 2 * t;
      sx = 1 + 0.18 * t;
      sy = 1 - 0.18 * t;
      weaponsBehind.push({
        kind: "archer", sprite: "draw",
        x: drawSize * 0.30, y: px * 2, rot: -0.06, scale: archerScale * 1.05, worldLock: true,
      });
      if (shouldAdvance && (f === 3 || f === 6)) {
        spawnSparks(fm, ally.x + ox + drawSize * 0.55, ally.y - drawSize * 0.40, px, 6, ["#ffffff", "#ffd76a", "#9ef7b0"]);
      }
      shadowX = ally.x + ox; shadowY = ally.y + 4; shadowScale = 1.06;
    } else if (f <= 38) {
      // 後翻躍空三連流星箭！
      const t = (f - 8) / 30;
      const jump = Math.sin(Math.min(1, t * 1.05) * Math.PI) * (px * 38);
      ox = -px * 10 - Math.sin(t * Math.PI) * px * 10;
      oy = -jump;
      rot = t < 0.25 ? -Math.floor((t / 0.25) * 4) * (Math.PI / 4) : 0;
      weaponsBehind.push({
        kind: "archer", sprite: (f % 8) < 4 ? "draw" : "bow",
        x: drawSize * 0.32, y: px * 2, rot: 0.26, scale: archerScale * 1.10, worldLock: true,
      });
      const shots = [12, 20, 28];
      for (let i = 0; i < shots.length; i++) {
        const s0 = shots[i];
        if (f >= s0 && f <= s0 + 8) {
          const at = (f - s0) / 7;
          const sx0 = ally.x + ox + drawSize * 0.50;
          const sy0 = ally.y + oy - drawSize * 0.30;
          const tgtY = ty - drawSize * (0.28 + i * 0.10);
          minaArrows.push({
            x: sx0 + (tx - sx0) * at,
            y: sy0 + (tgtY - sy0) * at,
            angle: Math.atan2(tgtY - sy0, tx - sx0),
            color: i === 2 ? "#ffd76a" : "#45e688",
            big: true,
          });
        }
      }
      if (shouldAdvance && (f === 18 || f === 26 || f === 34)) {
        const hitIdx = f === 18 ? 0 : (f === 26 ? 1 : 2);
        pushAfterimage(fm, ally.x + ox, ally.y + oy, sx, sy, rot);
        triggerHit(fm, hitIdx, 140, 2);
        spawnHit(fm, "buster_hit", tx, ty - drawSize * 0.38, { scale: 1.2, life: 10 });
        spawnSparks(fm, tx, ty - drawSize * 0.38, px, 10, ["#ffffff", "#ffd76a", "#45e688"]);
      }
      shadowX = ally.x + ox; shadowY = ally.y + 4;
      shadowScale = Math.max(0.38, 1 - jump / (px * 48));
    } else if (f <= 67) {
      // 無慈悲な太陽：落地拉滿巨型太陽聚光箭貫穿全螢幕！
      const t = (f - 38) / 29;
      const fired = f >= 49;
      const rec = fired ? Math.max(0, 1 - (f - 49) / 14) : 0;
      ox = -px * 10 - rec * px * 10;
      oy = 0;
      sx = fired ? 1 - rec * 0.16 : 1 + 0.18 * Math.min(1, t * 3);
      sy = fired ? 1 + rec * 0.14 : 1 - 0.16 * Math.min(1, t * 3);
      weaponsBehind.push({
        kind: "archer", sprite: fired ? "bow" : "draw",
        x: drawSize * 0.32, y: px * 2, rot: 0, scale: archerScale * 1.15, worldLock: true,
      });
      const muzX = ally.x + ox + drawSize * 0.58;
      const muzY = ally.y - drawSize * 0.38;
      minaSunBeam = {
        x0: muzX, y0: muzY, tx, ty: ty - drawSize * 0.38,
        charge: fired ? 1 : Math.min(1, (f - 38) / 10),
        fired,
        fade: fired ? Math.max(0, 1 - (f - 49) / 18) : 1,
        frame: f,
      };
      if (shouldAdvance && (f === 42 || f === 46)) {
        spawnSparks(fm, muzX, muzY, px, 7, ["#ffffff", "#ffd76a", "#ff8c24"]);
      }
      if (shouldAdvance && f === 52) {
        triggerHit(fm, 3, 210, 4);
        spawnHit(fm, "blast", tx, ty - drawSize * 0.40, { scale: 1.55, life: 14 });
        spawnSparks(fm, tx, ty - drawSize * 0.40, px, 18, ["#ffffff", "#ffd76a", "#ff8c24", "#45e688"]);
      } else if (shouldAdvance && f === 58) {
        triggerHit(fm, 4, 270, 5);
        spawnHit(fm, "blast", tx, ty - drawSize * 0.42, { scale: 1.85, life: 16 });
        spawnSparks(fm, tx, ty - drawSize * 0.42, px, 24, ["#ffffff", "#ffd76a", "#ff681a", "#c81d25"]);
        shockwave = { x: tx, y: ty + 3, t: 0.4 };
      }
      shadowX = ally.x + ox; shadowY = ally.y + 4; shadowScale = 1.06;
    } else {
      const t = Math.min(1, (f - 67) / 16);
      ox = -px * 10 * (1 - t);
      oy = -Math.sin(t * Math.PI) * px * 8;
      weaponsBehind.push({
        kind: "archer", sprite: "bow",
        x: drawSize * 0.30, y: px * 2, rot: 0, scale: archerScale, worldLock: true,
      });
      shadowX = ally.x + ox; shadowY = ally.y + 4; shadowScale = 1.0;
    }
  }

  // =========================================================================
  // 15. 大筒 普攻：馬克西馬【M4 型蒸汽砲】(maxima_vapor, 54 幀 ~0.9s)
  // =========================================================================
  else if (anim.type === "maxima_vapor") {
    if (f <= 8) {
      // 沉肩頂砲蓄壓＋噴出蒸汽白煙
      const t = f / 8;
      ox = -px * 3 * t;
      oy = px * 2.5 * t;
      sx = 1 + 0.24 * t;
      sy = 1 - 0.22 * t;
      weaponsBehind.push({
        kind: "cannon", sprite: "body",
        x: drawSize * 0.24, y: px * 2, rot: 0, scale: cannonScale, worldLock: true,
      });
      if (shouldAdvance && (f === 4 || f === 7)) {
        spawnDust(fm, ally.x + ox - px * 6, ally.y - drawSize * 0.30, px, 4, -1);
      }
      shadowX = ally.x + ox; shadowY = ally.y + 4; shadowScale = 1 + 0.18 * t;
    } else if (f <= 25) {
      // 第一發 M4 蒸汽衝擊砲＋強烈後座力滑步！
      const rec = f >= 10 ? Math.max(0, 1 - (f - 10) / 14) : 0;
      ox = -px * 3 - px * 16 * Math.sin(Math.min(1, (f - 8) / 10) * Math.PI * 0.5) + px * 6 * (1 - rec);
      oy = 0;
      sx = 1 - rec * 0.18;
      sy = 1 + rec * 0.16;
      weaponsBehind.push({
        kind: "cannon", sprite: (f >= 10 && f <= 13) ? "fire" : "body",
        x: drawSize * 0.24 - rec * px * 3, y: px * 2, rot: -rec * 0.08, scale: cannonScale * 1.04, worldLock: true,
      });
      if (f >= 10 && f <= 20) {
        const st = Math.min(1, (f - 10) / 8);
        const sx0 = ally.x + ox + drawSize * 1.48;
        const sy0 = ally.y - drawSize * 0.36;
        maximaShell = {
          x: sx0 + (tx - sx0) * st,
          y: sy0 + ((ty - drawSize * 0.36) - sy0) * st,
          big: false,
          frame: f,
        };
      }
      if (shouldAdvance && f === 10) {
        spawnDust(fm, ally.x + ox - px * 8, ally.y + 4, px, 6, -1);
        smokeClouds.push({ x: ally.x + ox + drawSize * 1.48, y: ally.y - drawSize * 0.36, r: 3 });
      }
      if (shouldAdvance && f === 18) {
        triggerHit(fm, 0, 175, 3);
        spawnHit(fm, "blast", tx, ty - drawSize * 0.36, { scale: 1.35, life: 12 });
        spawnSparks(fm, tx, ty - drawSize * 0.36, px, 14, ["#ffffff", "#ffd76a", "#ff681a", "#c81d25"]);
        spawnDust(fm, tx, ty + 4, px, 5, 1);
      }
      shadowX = ally.x + ox; shadowY = ally.y + 4; shadowScale = 1.08;
    } else if (f <= 43) {
      // 前踏補砲・重裝爆裂彈！
      const stepIn = Math.min(1, (f - 25) / 5);
      const rec = f >= 30 ? Math.max(0, 1 - (f - 30) / 13) : 0;
      ox = -px * 13 + px * 20 * stepIn - (f >= 30 ? px * 18 * Math.sin(Math.min(1, (f - 30) / 6) * Math.PI * 0.5) : 0);
      oy = 0;
      sx = f >= 30 ? (1 - rec * 0.22) : (1 + 0.14 * stepIn);
      sy = f >= 30 ? (1 + rec * 0.20) : (1 - 0.12 * stepIn);
      weaponsBehind.push({
        kind: "cannon", sprite: (f >= 30 && f <= 34) ? "fire" : "body",
        x: drawSize * 0.24 - rec * px * 4, y: px * 2, rot: -rec * 0.10, scale: cannonScale * 1.08, worldLock: true,
      });
      if (f >= 30 && f <= 39) {
        const st = Math.min(1, (f - 30) / 7);
        const sx0 = ally.x + ox + drawSize * 1.48;
        const sy0 = ally.y - drawSize * 0.36;
        maximaShell = {
          x: sx0 + (tx - sx0) * st,
          y: sy0 + ((ty - drawSize * 0.36) - sy0) * st,
          big: true,
          frame: f,
        };
      }
      if (f >= 37 && f <= 43) {
        smokeClouds.push({ x: tx - px * 6, y: ty - drawSize * 0.42, r: 4 });
        smokeClouds.push({ x: tx + px * 8, y: ty - drawSize * 0.30, r: 3 });
      }
      if (shouldAdvance && f === 30) {
        pushAfterimage(fm, ally.x + ox, ally.y + oy, sx, sy, 0);
        spawnDust(fm, ally.x + ox - px * 8, ally.y + 4, px, 7, -1);
      }
      if (shouldAdvance && f === 37) {
        triggerHit(fm, 1, 225, 4);
        spawnHit(fm, "blast", tx, ty - drawSize * 0.38, { scale: 1.65, life: 14 });
        spawnSparks(fm, tx, ty - drawSize * 0.38, px, 20, ["#ffffff", "#ffd76a", "#ff681a", "#c81d25"]);
        shockwave = { x: tx, y: ty + 3, t: 0.35 };
      }
      shadowX = ally.x + ox; shadowY = ally.y + 4; shadowScale = 1.10;
    } else {
      const t = Math.min(1, (f - 43) / 10);
      ox = -px * 11 * (1 - t);
      oy = -Math.sin(t * Math.PI) * px * 7;
      weaponsBehind.push({
        kind: "cannon", sprite: "body",
        x: drawSize * 0.24, y: px * 2, rot: 0, scale: cannonScale, worldLock: true,
      });
      shadowX = ally.x + ox; shadowY = ally.y + 4; shadowScale = 1.05;
    }
  }

  // =========================================================================
  // 16. 大筒 奧義：馬克西馬【MX-II 最終加農砲】(maxima_laser, 84 幀 ~1.4s)
  // =========================================================================
  else if (anim.type === "maxima_laser") {
    if (f <= 9) {
      // 重壓蓄氣
      const t = f / 9;
      ox = -px * 4 * t;
      oy = px * 2.5 * t;
      sx = 1 + 0.24 * t;
      sy = 1 - 0.24 * t;
      weaponsBehind.push({
        kind: "cannon", sprite: "body",
        x: drawSize * 0.24, y: px * 2, rot: 0, scale: cannonScale * 1.05, worldLock: true,
      });
      if (shouldAdvance && (f === 4 || f === 7)) spawnDust(fm, ally.x - px * 6, ally.y + 4, px, 5, -1);
      shadowX = ally.x + ox; shadowY = ally.y + 4; shadowScale = 1.16;
    } else if (f <= 35) {
      // 躍空重壓定位＋超粗砲口電漿聚能！
      const dropT = Math.min(1, (f - 9) / 11);
      const jump = dropT < 1 ? Math.sin(dropT * Math.PI) * (px * 26) : 0;
      const landed = f >= 20;
      ox = -px * 4 - (landed ? px * 6 : 0);
      oy = -jump;
      sx = landed ? 1.24 : 0.94;
      sy = landed ? 0.78 : 1.08;
      weaponsBehind.push({
        kind: "cannon", sprite: "body",
        x: drawSize * 0.24, y: px * 2, rot: 0, scale: cannonScale * 1.10, worldLock: true,
      });
      if (landed) {
        const ch = Math.min(1, (f - 20) / 14);
        maximaBeam = {
          x0: ally.x + ox + drawSize * 1.52,
          y: ally.y - drawSize * 0.36,
          len: Math.max(drawSize * 2.4, (tx - (ally.x + ox)) + drawSize * 1.2),
          charge: ch,
          firing: false,
          fade: 1,
          frame: f,
        };
        if (f <= 24) shockwave = { x: ally.x + ox, y: ally.y + 3, t: (f - 20) / 4 };
        if (shouldAdvance && (f === 22 || f === 27 || f === 32)) {
          spawnSparks(fm, ally.x + ox + drawSize * 1.52, ally.y - drawSize * 0.36, px, 8, ["#ffffff", "#7ce8ff", "#ffd76a", "#ff681a"]);
        }
      }
      shadowX = ally.x + ox; shadowY = ally.y + 4;
      shadowScale = landed ? 1.22 : Math.max(0.45, 1 - jump / (px * 40));
    } else if (f <= 67) {
      // MX-II 最終加農砲：口徑全開轟出超粗像素雷射炎柱橫掃敵陣！
      const vibe = (f % 2 === 0 ? -1 : 1) * px * 2;
      const fade = f > 60 ? Math.max(0, 1 - (f - 60) / 7) : 1;
      ox = -px * 18 + vibe;
      oy = 0;
      sx = 0.88 + (f % 2) * 0.06;
      sy = 1.12 - (f % 2) * 0.06;
      weaponsBehind.push({
        kind: "cannon", sprite: fade > 0.3 ? "fire" : "body",
        x: drawSize * 0.22, y: px * 2, rot: 0, scale: cannonScale * 1.14, worldLock: true,
      });
      maximaBeam = {
        x0: ally.x + ox + drawSize * 1.52,
        y: ally.y - drawSize * 0.36,
        len: Math.max(drawSize * 2.5, (tx - (ally.x + ox)) + drawSize * 1.4),
        charge: 1,
        firing: true,
        fade,
        frame: f,
      };
      if (f >= 40 && f <= 64) {
        shockwave = { x: tx, y: ty + 3, t: ((f - 40) / 8) % 1 };
      }
      if (shouldAdvance && (f === 40 || f === 47 || f === 54 || f === 61)) {
        const hitIdx = f === 40 ? 0 : (f === 47 ? 1 : (f === 54 ? 2 : 3));
        const isFin = hitIdx === 3;
        triggerHit(fm, hitIdx, isFin ? 280 : 165, isFin ? 5 : 3);
        spawnHit(fm, "blast", tx + (hitIdx % 2 === 0 ? -px * 4 : px * 6), ty - drawSize * 0.38, { scale: isFin ? 1.85 : 1.35, life: isFin ? 15 : 11 });
        spawnSparks(fm, tx, ty - drawSize * 0.38, px, isFin ? 24 : 12, ["#ffffff", "#7ce8ff", "#ffd76a", "#ff681a", "#c81d25"]);
        spawnDust(fm, ally.x + ox - px * 10, ally.y + 4, px, 4, -1);
      }
      shadowX = ally.x + ox; shadowY = ally.y + 4; shadowScale = 1.15;
    } else {
      // 散熱滑步歸位
      const t = Math.min(1, (f - 67) / 16);
      ox = -px * 18 * (1 - t);
      oy = -Math.sin(t * Math.PI) * px * 6;
      weaponsBehind.push({
        kind: "cannon", sprite: "body",
        x: drawSize * 0.24, y: px * 2, rot: 0, scale: cannonScale, worldLock: true,
      });
      if (shouldAdvance && f === 70) spawnDust(fm, ally.x + ox, ally.y - drawSize * 0.30, px, 5, -1);
      shadowX = ally.x + ox; shadowY = ally.y + 4; shadowScale = 1.05;
    }
  }

  // =========================================================================
  // 17. 陰陽士 普攻：薇普【迴力鏢抽擊 → 刺客連抽】(whip_boomerang, 54 幀 ~0.9s)
  // =========================================================================
  else if (anim.type === "whip_boomerang") {
    if (f <= 6) {
      // 靈巧蓄勢＋紫金符光
      const t = f / 6;
      ox = -px * 3 * t;
      oy = px * 1.5 * t;
      sx = 1 + 0.16 * t;
      sy = 1 - 0.16 * t;
      weaponsBehind.push({
        kind: "onmyoshi", sprite: "coil",
        x: drawSize * 0.28, y: px * 3, rot: -0.14, scale: whipScale, worldLock: true,
      });
      if (shouldAdvance && f === 3) {
        spawnSparks(fm, ally.x + drawSize * 0.42, ally.y - drawSize * 0.36, px, 5, ["#ffffff", "#d89eff", "#8b5cf6", "#ffd76a"]);
      }
      shadowX = ally.x + ox; shadowY = ally.y + 4; shadowScale = 1.04;
    } else if (f <= 24) {
      // 迴力鏢抽擊：前滑步甩出波浪長鞭直抽敵陣！
      const t = (f - 6) / 18;
      const ease = 1 - Math.pow(1 - Math.min(1, t / 0.45), 2);
      ox = -px * 3 + meleeDx * 0.50 * ease;
      oy = dy * 0.50 * ease;
      sx = 1.16 - 0.12 * t;
      sy = 0.88 + 0.10 * t;
      const crack = f >= 12 && f <= 18;
      weaponsBehind.push({
        kind: "onmyoshi", sprite: crack ? "crack" : "wave",
        x: drawSize * 0.30, y: px * 3, rot: crack ? 0 : 0.08, scale: whipScale * (crack ? 1.12 : 1.0), worldLock: true,
      });
      if (f >= 11 && f <= 20) {
        whipLash = {
          x0: ally.x + ox + drawSize * 0.45,
          y0: ally.y + oy - drawSize * 0.38,
          tx, ty: ty - drawSize * 0.38,
          t: (f - 11) / 9,
          angle: 0,
          frame: f,
        };
      }
      if (shouldAdvance && f === 12) pushAfterimage(fm, ally.x + ox, ally.y + oy, sx, sy, 0);
      if (shouldAdvance && f === 16) {
        triggerHit(fm, 0, 145, 3);
        spawnHit(fm, "buster_hit", tx, ty - drawSize * 0.38, { scale: 1.25, life: 11 });
        spawnSparks(fm, tx, ty - drawSize * 0.38, px, 12, ["#ffffff", "#e5b8ff", "#9b5de5", "#ffd76a"]);
      }
      shadowX = ally.x + ox; shadowY = ally.y + dy * 0.50 * ease + 4; shadowScale = 1.02;
    } else if (f <= 42) {
      // 刺客連抽：疾步貼近小跳斜上往下狠抽紫電裂鞭！
      const t = (f - 24) / 18;
      const step = Math.min(1, t / 0.45);
      ox = meleeDx * (0.50 + 0.28 * step);
      oy = dy * (0.50 + 0.28 * step) - Math.sin(t * Math.PI) * px * 14;
      const crack = f >= 31 && f <= 37;
      weaponsBehind.push({
        kind: "onmyoshi", sprite: crack ? "crack" : "wave",
        x: drawSize * 0.30, y: px * 3, rot: crack ? 0.16 : -0.10, scale: whipScale * 1.16, worldLock: true,
      });
      if (f >= 30 && f <= 39) {
        whipLash = {
          x0: ally.x + ox + drawSize * 0.45,
          y0: ally.y + oy - drawSize * 0.40,
          tx, ty: ty - drawSize * 0.36,
          t: (f - 30) / 9,
          angle: 0.22,
          frame: f,
        };
      }
      if (shouldAdvance && f === 31) pushAfterimage(fm, ally.x + ox, ally.y + oy, sx, sy, 0);
      if (shouldAdvance && f === 34) {
        triggerHit(fm, 1, 200, 4);
        spawnHit(fm, "kabuki_slash", tx, ty - drawSize * 0.40, { angle: 0.45, scale: 1.4, life: 13 });
        spawnSparks(fm, tx, ty - drawSize * 0.40, px, 16, ["#ffffff", "#e5b8ff", "#9b5de5", "#ffd76a"]);
        shockwave = { x: tx, y: ty + 3, t: 0.35 };
      }
      shadowX = ally.x + ox; shadowY = ally.y + dy * (0.50 + 0.28 * step) + 4;
      shadowScale = Math.max(0.55, 1 - Math.sin(t * Math.PI) * 0.35);
    } else {
      // 輕步後滑收鞭歸位
      const t = Math.min(1, (f - 42) / 11);
      ox = meleeDx * 0.78 * (1 - t);
      oy = dy * 0.78 * (1 - t) - Math.sin(t * Math.PI) * px * 10;
      weaponsBehind.push({
        kind: "onmyoshi", sprite: "coil",
        x: drawSize * 0.28, y: px * 3, rot: -0.10, scale: whipScale, worldLock: true,
      });
      shadowX = ally.x + ox; shadowY = ally.y + dy * 0.78 * (1 - t) + 4; shadowScale = 0.95;
    }
  }

  // =========================================================================
  // 18. 陰陽士 奧義：薇普【音速屠戮・陰陽符印陣】(whip_sonic, 84 幀 ~1.4s)
  // =========================================================================
  else if (anim.type === "whip_sonic") {
    if (f <= 8) {
      // 符札浮空聚氣
      const t = f / 8;
      ox = -px * 4 * t;
      oy = px * 2 * t;
      sx = 1 + 0.18 * t;
      sy = 1 - 0.18 * t;
      weaponsBehind.push({
        kind: "onmyoshi", sprite: "coil",
        x: drawSize * 0.28, y: px * 3, rot: -0.16, scale: whipScale * 1.06, worldLock: true,
      });
      if (shouldAdvance && (f === 3 || f === 6)) {
        spawnSparks(fm, ally.x + drawSize * 0.38, ally.y - drawSize * 0.42, px, 6, ["#ffffff", "#e5b8ff", "#9b5de5", "#ffd76a"]);
      }
      shadowX = ally.x + ox; shadowY = ally.y + 4; shadowScale = 1.08;
    } else if (f <= 48) {
      // 音速屠戮：躍步疾轉高速六連殘影靈鞭狂舞！
      const t = (f - 8) / 40;
      const rush = Math.min(1, t / 0.18);
      ox = -px * 4 + meleeDx * 0.56 * rush + Math.sin(f * 0.9) * px * 5;
      oy = dy * 0.56 * rush - Math.abs(Math.sin(f * 0.65)) * px * 12;
      sx = 1.06 + (f % 2) * 0.08;
      sy = 0.94 - (f % 2) * 0.06;
      const wRot = ((f % 4) - 1.5) * 0.16; // 在前側高速上下連抽，絕不越頭
      weaponsBehind.push({
        kind: "onmyoshi", sprite: (f % 3 === 0) ? "crack" : "wave",
        x: drawSize * 0.30, y: px * 3, rot: wRot, scale: whipScale * 1.15, worldLock: true,
      });
      whipFlurry = {
        x0: ally.x + ox + drawSize * 0.44,
        y0: ally.y + oy - drawSize * 0.38,
        tx, ty: ty - drawSize * 0.38,
        frame: f,
      };
      if (shouldAdvance && (f === 13 || f === 22 || f === 31 || f === 40)) {
        pushAfterimage(fm, ally.x + ox, ally.y + oy, sx, sy, 0);
      }
      if (shouldAdvance && (f === 16 || f === 25 || f === 34 || f === 43)) {
        const hitIdx = f === 16 ? 0 : (f === 25 ? 1 : (f === 34 ? 2 : 3));
        triggerHit(fm, hitIdx, 130, 2);
        spawnHit(fm, "buster_hit", tx + ((hitIdx % 2 === 0 ? -1 : 1) * px * 5), ty - drawSize * (0.34 + (hitIdx % 2) * 0.12), { scale: 1.25, life: 10 });
        spawnSparks(fm, tx, ty - drawSize * 0.38, px, 10, ["#ffffff", "#e5b8ff", "#9b5de5", "#ffd76a"]);
      }
      shadowX = ally.x + ox; shadowY = ally.y + dy * 0.56 * rush + 4; shadowScale = 0.90;
    } else if (f <= 69) {
      // 終結：躍退一記極裂抽擊引爆巨大陰陽符印陣＋紫金靈柱！
      const t = (f - 48) / 21;
      const hop = Math.sin(Math.min(1, t * 1.4) * Math.PI) * px * 18;
      ox = meleeDx * 0.56 - px * 12 * Math.min(1, t * 1.5);
      oy = dy * 0.56 - hop;
      weaponsBehind.push({
        kind: "onmyoshi", sprite: f <= 57 ? "crack" : "wave",
        x: drawSize * 0.30, y: px * 3, rot: 0.08, scale: whipScale * 1.20, worldLock: true,
      });
      onmyoSeal = {
        x: tx, y: ty - drawSize * 0.36,
        t,
        frame: f,
      };
      if (f >= 55 && f <= 66) {
        shockwave = { x: tx, y: ty + 3, t: ((f - 55) / 11) % 1 };
      }
      if (shouldAdvance && f === 55) {
        triggerHit(fm, 4, 210, 4);
        spawnHit(fm, "blast", tx, ty - drawSize * 0.42, { scale: 1.5, life: 13 });
        spawnSparks(fm, tx, ty - drawSize * 0.42, px, 16, ["#ffffff", "#e5b8ff", "#9b5de5", "#ffd76a"]);
      } else if (shouldAdvance && f === 61) {
        triggerHit(fm, 5, 270, 5);
        spawnHit(fm, "blast", tx, ty - drawSize * 0.44, { scale: 1.8, life: 15 });
        spawnSparks(fm, tx, ty - drawSize * 0.44, px, 24, ["#ffffff", "#e5b8ff", "#7c3aed", "#ffd76a"]);
        spawnDust(fm, tx, ty + 4, px, 7, 1);
      }
      shadowX = ally.x + ox; shadowY = ally.y + dy * 0.56 + 4; shadowScale = Math.max(0.55, 1 - hop / (px * 32));
    } else {
      // 優雅後翻歸位
      const t = Math.min(1, (f - 69) / 14);
      ox = (meleeDx * 0.56 - px * 12) * (1 - t);
      oy = dy * 0.56 * (1 - t) - Math.sin(t * Math.PI) * px * 16;
      rot = t < 0.85 ? -Math.floor(t * 8) * (Math.PI / 4) : 0;
      weaponsBehind.push({
        kind: "onmyoshi", sprite: "coil",
        x: drawSize * 0.28, y: px * 3, rot: -0.10, scale: whipScale, worldLock: true,
      });
      shadowX = ally.x + ox; shadowY = ally.y + dy * 0.56 * (1 - t) + 4;
      shadowScale = Math.max(0.45, 1 - Math.sin(t * Math.PI) * 0.42);
      if (shouldAdvance && f === 82) spawnDust(fm, ally.x, ally.y + 4, px, 4, 1);
    }
  }

  // 重槌非重砸幀：依本體伸縮與翻轉，讓柄尾始終接在世界座標的前右側
  if (anim.type === "chang_kaiten" || anim.type === "chang_bousou") {
    for (const w of weaponsBehind) {
      if (w.kind !== "breaker" || w.sprite !== "forward") continue;
      const c = Math.cos(rot), sn = Math.sin(rot);
      // 待機史萊姆在 64px 畫布中的本體約為 x 11–53、y 26–56，中心低於畫布中心
      const localCy = drawSize * (41.5 / 64 - 0.5) * sy;
      const cx = -sn * localCy, cy = c * localCy;
      const rx = drawSize * (21 / 64) * sx, ry = drawSize * (15 / 64) * sy;
      const mxx = c*c*rx*rx + sn*sn*ry*ry;
      const myy = sn*sn*rx*rx + c*c*ry*ry;
      const mxy = c*sn*(rx*rx - ry*ry);
      // 手柄從身體中線稍上方的前右側伸出，翻轉時跟著本體中心移動
      const gripY = -drawSize * 0.035;
      w.y = cy + gripY;
      const q = Math.min(1, (gripY * gripY) / myy);
      const edge = cx + mxy * gripY / myy + Math.sqrt(Math.max(0, (mxx - mxy*mxy/myy) * (1-q)));
      w.x = edge - drawSize * 0.10;
    }
  }

  // 武器收放規則：待機／起手／收招歸位時不持武器。
  // 起手停頓後才「拔出」（伴隨小閃光），進入歸位段時「收起」（伴隨小閃光）。
  {
    const DRAW_AT = 4;
    const SHEATH_AT = {
      terry_combo: 42, terry_geyser: 69,
      kyoshiro_dance: 41, kyoshiro_gamajigoku: 70,
      haohmaru_combo: 41, haohmaru_tenha: 68,
      mai_combo: 41, mai_houou: 69,
      mai_natsume_suzaku: 37, mai_natsume_gekka: 64,
      chang_kaiten: 41, chang_bousou: 67,
      mina_yumi: 43, mina_taiyou: 67,
      maxima_vapor: 43, maxima_laser: 67,
      whip_boomerang: 42, whip_sonic: 69,
    }[anim.type] ?? 999;
    const held = f >= DRAW_AT && f < SHEATH_AT;
    if (shouldAdvance && (f === DRAW_AT || f === SHEATH_AT)) {
      const gx = ally.x + ox + drawSize * 0.30;
      const gy = ally.y + oy - drawSize * 0.40;
      spawnSparks(fm, gx, gy, px, f === DRAW_AT ? 6 : 4, ["#ffffff", "#fff4c2", "#bfe8ff", "#ffd76a"]);
    }
    if (!held) {
      weaponsBehind.length = 0;
      weaponsFront.length = 0;
    } else if (f < DRAW_AT + 2) {
      // 拔出瞬間由小變大，形成快速彈出感
      const k = f === DRAW_AT ? 0.55 : 0.82;
      for (const w of weaponsBehind.concat(weaponsFront)) {
        if (typeof w.scale === "number") w.scale *= k;
        if (typeof w.sx === "number") w.sx *= k;
        if (typeof w.sy === "number") w.sy *= k;
      }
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
    suzakuBeam,
    gekkaSpear,
    changSpinRing,
    minaArrows,
    minaSunBeam,
    maximaShell,
    maximaBeam,
    whipLash,
    whipFlurry,
    onmyoSeal,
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
        -Math.round(sp.w * 0.04), -Math.round(sp.h * 0.50),
        sp.w, sp.h
      );
    } else if (w.kind === "lancer" && imgReady(ASSETS.lancerSheet)) {
      const sp = w.sprite === "flash" ? LANCER_FLASH : LANCER_SPEAR;
      ctx.translate(Math.round(lx), Math.round(ly));
      if (lr) ctx.rotate(lr);
      ctx.scale(w.scale * unscaleX, w.scale * unscaleY);
      ctx.drawImage(
        ASSETS.lancerSheet,
        sp.x, sp.y, sp.w, sp.h,
        -Math.round(sp.w * 0.04), -Math.round(sp.h * 0.50),
        sp.w, sp.h
      );
    } else if (w.kind === "breaker" && w.sprite === "forward" && imgReady(ASSETS.breakerSheet)) {
      // p010：柄端水平朝右；以柄尾為旋轉中心，保留重砸幀原樣
      const sp = BREAKER_FLAT;
      const br = state?.bodyRot || 0;
      const bsx = state?.bodySx || 1, bsy = state?.bodySy || 1;
      const co = Math.cos(br), si = Math.sin(br);
      ctx.transform(co / bsx, -si / bsy, si / bsx, co / bsy, lx, ly);
      ctx.rotate(w.rot || 0);
      ctx.scale(w.scale, w.scale);
      ctx.drawImage(ASSETS.breakerSheet, sp.x, sp.y, sp.w, sp.h, 0, -19, sp.w, sp.h);
    } else if (w.kind === "breaker" && imgReady(ASSETS.breakerSheet)) {
      const sp = w.sprite === "flat" ? BREAKER_FLAT : (w.sprite === "swing" ? BREAKER_SWING : BREAKER_UP);
      ctx.translate(Math.round(lx), Math.round(ly));
      if (lr) ctx.rotate(lr);
      ctx.scale(w.scale * unscaleX, w.scale * unscaleY);
      ctx.drawImage(
        ASSETS.breakerSheet,
        sp.x, sp.y, sp.w, sp.h,
        -Math.round(sp.w * 0.08), -Math.round(sp.h * 0.52),
        sp.w, sp.h
      );
    } else if (w.kind === "archer" && imgReady(ASSETS.archerSheet)) {
      const sp = w.sprite === "draw" ? ARCHER_DRAW : ARCHER_BOW;
      ctx.translate(Math.round(lx), Math.round(ly));
      if (lr) ctx.rotate(lr);
      ctx.scale(w.scale * unscaleX, w.scale * unscaleY);
      ctx.drawImage(
        ASSETS.archerSheet,
        sp.x, sp.y, sp.w, sp.h,
        -Math.round(sp.w * 0.08), -Math.round(sp.h * 0.50),
        sp.w, sp.h
      );
    } else if (w.kind === "cannon" && imgReady(ASSETS.cannonSheet)) {
      const sp = w.sprite === "fire" ? CANNON_FIRE : CANNON_BODY;
      ctx.translate(Math.round(lx), Math.round(ly));
      if (lr) ctx.rotate(lr);
      ctx.scale(w.scale * unscaleX, w.scale * unscaleY);
      ctx.drawImage(
        ASSETS.cannonSheet,
        sp.x, sp.y, sp.w, sp.h,
        -Math.round(sp.w * 0.14), -Math.round(sp.h * 0.52),
        sp.w, sp.h
      );
    } else if (w.kind === "onmyoshi" && imgReady(ASSETS.onmyoshiSheet)) {
      const sp = w.sprite === "crack" ? WHIP_CRACK : (w.sprite === "wave" ? WHIP_WAVE : WHIP_COIL);
      ctx.translate(Math.round(lx), Math.round(ly));
      if (lr) ctx.rotate(lr);
      ctx.scale(w.scale * unscaleX, w.scale * unscaleY);
      ctx.drawImage(
        ASSETS.onmyoshiSheet,
        sp.x, sp.y, sp.w, sp.h,
        -Math.round(sp.w * 0.04), -Math.round(sp.h * 0.50),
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


  // 8i. 麻衣・棗 朱雀連突刺：貫穿前後列的赤金像素疾風光槍
  if (state.suzakuBeam) {
    const sb = state.suzakuBeam;
    const h = Math.max(px * 4, Math.round(px * (sb.big ? 11 : 7) * sb.power));
    pGrid(ctx, sb.x0, sb.y - h * 0.5 - px, sb.len, h + px * 2, "#6e101c", px);
    pGrid(ctx, sb.x0, sb.y - h * 0.5, sb.len, h, "#e62e3d", px);
    const mh = Math.max(px * 2, Math.round(h * 0.55));
    pGrid(ctx, sb.x0, sb.y - mh * 0.5, sb.len * 0.94, mh, "#ffd76a", px);
    pGrid(ctx, sb.x0, sb.y - px, sb.len * 0.88, px * 2, "#ffffff", px);
    const rings = sb.big ? 4 : 3;
    for (let i = 0; i < rings; i++) {
      const rx = sb.x0 + sb.len * (0.20 + i * 0.22) + ((sb.phase * 3) % (px * 6));
      const rh = Math.round(h * (1.7 - i * 0.15));
      pGrid(ctx, rx - px, sb.y - rh * 0.5, px * 3, rh, "#ffd76a", px);
      pGrid(ctx, rx, sb.y - rh * 0.35, px, Math.round(rh * 0.7), "#ffffff", px);
    }
  }

  // 8j. 麻衣・棗 月華紅蓮・穿龍投槍：旋轉光槍＋爆發紅蓮光柱
  if (state.gekkaSpear) {
    const gs = state.gekkaSpear;
    const ca = Math.cos(gs.angle), sa = Math.sin(gs.angle);
    if (gs.erupt < 0.85) {
      const segs = 14;
      const len = drawSize * 1.45;
      for (let i = 0; i < segs; i++) {
        const u = i / (segs - 1);
        const x = gs.x - ca * (len * u);
        const y = gs.y - sa * (len * u);
        const sz = Math.max(px * 2, Math.round(px * (8 - u * 5)));
        pGrid(ctx, x - sz * 0.5 - px, y - sz * 0.5 - px, sz + px * 2, sz + px * 2, "#6e101c", px);
        pGrid(ctx, x - sz * 0.5, y - sz * 0.5, sz, sz, u < 0.4 ? "#ffd76a" : "#ff4d5a", px);
        if (u < 0.5) pGrid(ctx, x - px, y - px, px * 2, px * 2, "#ffffff", px);
      }
    }
    if (gs.erupt > 0) {
      const grow = gs.erupt < 0.3 ? (gs.erupt / 0.3) : (gs.erupt < 0.78 ? 1 : Math.max(0, 1 - (gs.erupt - 0.78) / 0.22));
      const pillars = [-px * 12, 0, px * 14];
      for (let i = 0; i < pillars.length; i++) {
        const px0 = gs.tx + pillars[i];
        const ph = Math.round(drawSize * (i === 1 ? 1.55 : 1.15) * grow);
        const pw = px * (i === 1 ? 8 : 5);
        if (ph > px * 3) {
          pGrid(ctx, px0 - pw * 0.5 - px, gs.ty - ph, pw + px * 2, ph, "#6e101c", px);
          pGrid(ctx, px0 - pw * 0.5, gs.ty - ph, pw, ph, "#e62e3d", px);
          pGrid(ctx, px0 - pw * 0.28, gs.ty - ph, Math.max(px * 2, pw * 0.56), ph, "#ffd76a", px);
          pGrid(ctx, px0 - px, gs.ty - ph, px * 2, ph, "#ffffff", px);
        }
      }
    }
  }

  // 8k. 陳國漢 鐵球大迴轉：厚重像素旋風環
  if (state.changSpinRing) {
    const cr = state.changSpinRing;
    const aOff = (cr.phase * 0.55) % (Math.PI * 2);
    pPixelArc(ctx, cr.cx, cr.cy, cr.rx, cr.ry, aOff, aOff + Math.PI * 1.6, 22, px * 4, px * 3, "#5a3a1e", px);
    pPixelArc(ctx, cr.cx, cr.cy, cr.rx, cr.ry, aOff + 0.08, aOff + Math.PI * 1.45, 20, px * 3, px * 2, "#e88a24", px);
    pPixelArc(ctx, cr.cx, cr.cy, cr.rx - px, cr.ry, aOff + 0.18, aOff + Math.PI * 1.2, 16, px * 2, px * 1, "#ffd76a", px);
  }

  // 8l. 真鏡名美娜 翠金／流星破空箭
  if (state.minaArrows && state.minaArrows.length > 0) {
    for (const ar of state.minaArrows) {
      const ca = Math.cos(ar.angle), sa = Math.sin(ar.angle);
      const len = drawSize * (ar.big ? 0.95 : 0.72);
      const segs = 10;
      for (let i = 0; i < segs; i++) {
        const u = i / (segs - 1);
        const x = ar.x - ca * (len * u);
        const y = ar.y - sa * (len * u);
        const sz = Math.max(px * 2, Math.round(px * ((ar.big ? 5 : 4) - u * 2.5)));
        pGrid(ctx, x - sz * 0.5, y - sz * 0.5, sz, sz, u < 0.3 ? "#ffffff" : ar.color, px);
      }
      pGrid(ctx, ar.x - px * 2, ar.y - px * 2, px * 4, px * 4, "#ffffff", px);
    }
  }

  // 8m. 真鏡名美娜 無慈悲な太陽：聚光太陽球＋貫穿全螢幕黃金光箭柱
  if (state.minaSunBeam) {
    const ms = state.minaSunBeam;
    const r = Math.round(px * (3 + 7 * ms.charge) * ms.fade);
    if (r >= px * 2) {
      pGrid(ctx, ms.x0 - r - px, ms.y0 - r - px, (r + px) * 2, (r + px) * 2, "#c85214", px);
      pGrid(ctx, ms.x0 - r, ms.y0 - r, r * 2, r * 2, "#ffd76a", px);
      pGrid(ctx, ms.x0 - Math.round(r * 0.5), ms.y0 - Math.round(r * 0.5), r, r, "#ffffff", px);
    }
    if (ms.fired && ms.fade > 0.08) {
      const dist = Math.hypot(ms.tx - ms.x0, ms.ty - ms.y0);
      const len = Math.max(drawSize * 2.8, dist + drawSize * 1.4);
      const ang = Math.atan2(ms.ty - ms.y0, ms.tx - ms.x0);
      const h = Math.max(px * 3, Math.round(px * 13 * ms.fade));
      const mh = Math.max(px * 2, Math.round(h * 0.6));
      ctx.save();
      ctx.imageSmoothingEnabled = false;
      ctx.translate(snap(ms.x0, px), snap(ms.y0, px));
      ctx.rotate(ang);
      pGrid(ctx, 0, -h * 0.5 - px, len, h + px * 2, "#c85214", px);
      pGrid(ctx, 0, -h * 0.5, len, h, "#ff9e24", px);
      pGrid(ctx, 0, -mh * 0.5, len, mh, "#ffd76a", px);
      pGrid(ctx, 0, -px * 1.5, len, px * 3, "#ffffff", px);
      ctx.restore();
    }
  }

  // 8n. 馬克西馬 M4 蒸汽砲彈＋尾焰
  if (state.maximaShell) {
    const sh = state.maximaShell;
    const sz = px * (sh.big ? 8 : 6);
    for (let i = 1; i <= 5; i++) {
      const txp = sh.x - i * px * 5;
      const typ = sh.y + (((sh.frame + i) % 2 === 0 ? -1 : 1) * px);
      const ts = Math.max(px * 2, sz - i * px);
      pGrid(ctx, txp - ts * 0.5, typ - ts * 0.5, ts, ts, i <= 2 ? "#ffd76a" : "#ff5c1a", px);
    }
    pGrid(ctx, sh.x - sz * 0.5 - px, sh.y - sz * 0.5 - px, sz + px * 2, sz + px * 2, "#5c0d14", px);
    pGrid(ctx, sh.x - sz * 0.5, sh.y - sz * 0.5, sz, sz, "#ff681a", px);
    pGrid(ctx, sh.x - sz * 0.25, sh.y - sz * 0.25, sz * 0.5, sz * 0.5, "#ffffff", px);
  }

  // 8o. 馬克西馬 MX-II 最終加農砲：砲口電漿聚能＋超粗像素雷射炎柱
  if (state.maximaBeam) {
    const mb = state.maximaBeam;
    if (!mb.firing) {
      const r = Math.round(px * (3 + 8 * mb.charge));
      pGrid(ctx, mb.x0 - r - px, mb.y - r - px, (r + px) * 2, (r + px) * 2, "#1c4a8c", px);
      pGrid(ctx, mb.x0 - r, mb.y - r, r * 2, r * 2, "#5ce1ff", px);
      pGrid(ctx, mb.x0 - Math.round(r * 0.5), mb.y - Math.round(r * 0.5), r, r, "#ffffff", px);
    } else if (mb.fade > 0.08) {
      const h = Math.max(px * 4, Math.round(px * 20 * mb.fade));
      pGrid(ctx, mb.x0, mb.y - h * 0.5 - px * 2, mb.len, h + px * 4, "#6e101c", px);
      pGrid(ctx, mb.x0, mb.y - h * 0.5, mb.len, h, "#ff5c1a", px);
      const mh = Math.max(px * 3, Math.round(h * 0.65));
      pGrid(ctx, mb.x0, mb.y - mh * 0.5, mb.len, mh, "#ffd76a", px);
      const ch = Math.max(px * 2, Math.round(h * 0.34));
      pGrid(ctx, mb.x0, mb.y - ch * 0.5, mb.len, ch, "#ffffff", px);
      for (let i = 0; i < 5; i++) {
        const rx = mb.x0 + ((mb.frame * 10 + i * 48) % Math.max(48, Math.round(mb.len)));
        pGrid(ctx, rx, mb.y - h * 0.68, px * 3, h * 1.36, "#7ce8ff", px);
        pGrid(ctx, rx + px, mb.y - h * 0.52, px, h * 1.04, "#ffffff", px);
      }
    }
  }

  // 8p. 薇普 紫電靈鞭波浪抽擊
  if (state.whipLash) {
    const wl = state.whipLash;
    const segs = 16;
    for (let i = 0; i <= segs; i++) {
      const u = i / segs;
      const x = wl.x0 + (wl.tx - wl.x0) * u;
      const wave = Math.sin(u * Math.PI * 3 - wl.frame * 0.9) * px * 5 * (1 - u * 0.4);
      const y = wl.y0 + (wl.ty - wl.y0) * u + wave;
      const sz = u > 0.8 ? px * 4 : px * 3;
      pGrid(ctx, x - sz * 0.5 - px, y - sz * 0.5 - px, sz + px * 2, sz + px * 2, "#3b0f6e", px);
      pGrid(ctx, x - sz * 0.5, y - sz * 0.5, sz, sz, u > 0.7 ? "#ffd76a" : "#b87cff", px);
      if (u > 0.5) pGrid(ctx, x - px, y - px, px * 2, px * 2, "#ffffff", px);
    }
  }

  // 8q. 薇普 音速屠戮：高速多道紫電殘影鞭痕
  if (state.whipFlurry) {
    const wf = state.whipFlurry;
    for (let k = 0; k < 3; k++) {
      const yOff = ((wf.frame + k * 2) % 3 - 1) * px * 8;
      const segs = 14;
      for (let i = 0; i <= segs; i++) {
        const u = i / segs;
        const x = wf.x0 + (wf.tx - wf.x0) * u;
        const wave = Math.sin(u * Math.PI * 2.5 + wf.frame + k * 2) * px * 4;
        const y = wf.y0 + (wf.ty + yOff - wf.y0) * u + wave;
        pGrid(ctx, x - px * 1.5, y - px * 1.5, px * 3, px * 3, k === 0 ? "#ffffff" : "#c084fc", px);
      }
    }
  }

  // 8r. 薇普 陰陽符印陣終結爆裂
  if (state.onmyoSeal) {
    const os = state.onmyoSeal;
    const grow = os.t < 0.25 ? (os.t / 0.25) : (os.t < 0.78 ? 1 : Math.max(0, 1 - (os.t - 0.78) / 0.22));
    if (grow > 0.1) {
      const r = Math.round(drawSize * 0.62 * grow);
      pPixelArc(ctx, os.x, os.y, r, r * 0.85, 0, Math.PI * 2, 24, px * 3, px * 3, "#4c1d95", px);
      pPixelArc(ctx, os.x, os.y, r - px * 2, (r - px * 2) * 0.85, 0, Math.PI * 2, 20, px * 2, px * 2, "#c084fc", px);
      const ph = Math.round(drawSize * 1.35 * grow);
      pGrid(ctx, os.x - px * 6, os.y + drawSize * 0.35 - ph, px * 12, ph, "#5b21b6", px);
      pGrid(ctx, os.x - px * 4, os.y + drawSize * 0.35 - ph, px * 8, ph, "#c084fc", px);
      pGrid(ctx, os.x - px * 2, os.y + drawSize * 0.35 - ph, px * 4, ph, "#ffd76a", px);
      pGrid(ctx, os.x - px, os.y + drawSize * 0.35 - ph, px * 2, ph, "#ffffff", px);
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
