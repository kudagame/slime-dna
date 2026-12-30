// titleHigan.js — 標題畫面「彼岸」場景：夜空彼岸、倒影之河、彼岸花、先靈史萊姆隔岸望著此岸子孫
// 自含模組：不改動 app.js，只讀取既有存檔以決定先靈樣式。
const BG_SRC = "assets/backgrounds/web/11_battle_final_sakura.webp";
const LILY_SRC = "assets/title/higan_lilies.png";
const SAVE_KEYS = ["slime_dna_oreshika_save_v3", "slime_dna_oreshika_save_v2"];
const LILY_FRAMES = [[0, 0, 42, 40], [44, 0, 34, 40], [80, 0, 33, 40], [115, 2, 33, 38]];
const PETAL_FRAMES = [[150, 28, 20, 12], [172, 28, 11, 12], [185, 28, 18, 12]];
const HORIZON_SRC = 0.405; // 原畫中遠岸（崖腳）所在的高度比例

const reduceMotion = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;

let canvas, ctx, screenEl;
let bgImg = null, lilyImg = null;
let scene = null; // 靜態場景離屏畫布
let W = 0, H = 0, DPR = 1;
let horizon = 0, nearTop = 0;
let mist = [], motes = [], petals = [], lilies = [];
let running = false, lastT = 0, startT = 0;
let ancestorEls = [];

function loadImg(src) {
  return new Promise((res) => { const im = new Image(); im.onload = () => res(im); im.onerror = () => res(null); im.src = src; });
}

function readDeceasedStyles() {
  try {
    for (const k of SAVE_KEYS) {
      const raw = localStorage.getItem(k);
      if (!raw) continue;
      const p = JSON.parse(raw);
      const dec = (p.deceasedLineage && p.deceasedLineage.length) ? p.deceasedLineage : (p.members || []).filter(m => m && m.alive === false);
      if (dec && dec.length) return dec.slice(-5).map(m => (m.style === "style2" ? "style2" : "style1"));
    }
  } catch (_) {}
  return null;
}

function layout() {
  const r = screenEl.getBoundingClientRect();
  W = Math.max(1, Math.round(r.width || window.innerWidth));
  H = Math.max(1, Math.round(r.height || window.innerHeight));
  DPR = Math.min(2, window.devicePixelRatio || 1);
  canvas.width = Math.round(W * DPR); canvas.height = Math.round(H * DPR);
  buildScene();
  placeSprites();
  seedParticles();
}

function buildScene() {
  scene = document.createElement("canvas");
  scene.width = Math.round(W * DPR); scene.height = Math.round(H * DPR);
  const c = scene.getContext("2d");
  c.scale(DPR, DPR);
  if (!bgImg) { c.fillStyle = "#1a1024"; c.fillRect(0, 0, W, H); horizon = H * 0.4; nearTop = H * 0.8; return; }
  const iw = bgImg.naturalWidth, ih = bgImg.naturalHeight;
  const s = Math.max(W / iw, H / ih);
  const nw = iw * s, nh = ih * s;
  const ox = (nw - W) * 0.5, oy = (nh - H) * 0.30;
  // 來源座標 → 畫面座標
  const mapY = (f) => f * nh - oy;
  horizon = Math.round(mapY(HORIZON_SRC));
  horizon = Math.max(Math.round(H * 0.30), Math.min(Math.round(H * 0.50), horizon));
  nearTop = Math.round(H * (H > W * 1.05 ? 0.80 : 0.78));

  // 1. 天空與遠岸
  c.imageSmoothingEnabled = true;
  c.drawImage(bgImg, -ox, -oy, nw, nh);
  // 夜色調
  c.fillStyle = "rgba(28, 14, 48, 0.16)"; c.fillRect(0, 0, W, horizon);

  const skySnap = document.createElement("canvas");
  skySnap.width = scene.width; skySnap.height = Math.max(1, Math.round(horizon * DPR));
  skySnap.getContext("2d").drawImage(scene, 0, 0);

  // 2. 河面：把遠岸以上的景色上下翻轉，壓成倒影
  const reflH = H - horizon;
  const skyH = horizon; // 畫面中 0..horizon
  c.save();
  c.beginPath(); c.rect(0, horizon, W, reflH); c.clip();
  c.translate(0, horizon);
  c.scale(1, -1);
  // 倒影稍微壓縮，營造水面透視
  const stretch = Math.max(1.0, reflH / skyH) * 1.0;
  c.drawImage(skySnap, 0, 0, skySnap.width, skySnap.height, 0, -skyH * stretch, W, skyH * stretch);
  c.restore();

  // 倒影調暗、偏藍紫
  c.save();
  c.beginPath(); c.rect(0, horizon, W, reflH); c.clip();
  c.fillStyle = "rgba(14, 16, 44, 0.50)"; c.fillRect(0, horizon, W, reflH);
  const rg = c.createLinearGradient(0, horizon, 0, H);
  rg.addColorStop(0, "rgba(8, 8, 26, 0.10)");
  rg.addColorStop(1, "rgba(6, 6, 20, 0.62)");
  c.fillStyle = rg; c.fillRect(0, horizon, W, reflH);
  // 水平波紋：細細的亮暗線
  for (let y = horizon + 3; y < H; y += 5) {
    const t = (y - horizon) / reflH;
    c.fillStyle = "rgba(210, 190, 230, " + (0.035 + 0.03 * (1 - t)).toFixed(3) + ")";
    const seg = 40 + ((y * 37) % 90);
    for (let x = ((y * 53) % 120) - 60; x < W; x += seg + 50) c.fillRect(x, y, seg, 1);
  }
  c.restore();

  // 3. 此岸：原畫前景石地，壓暗，上緣柔化
  const bankH = H - nearTop + 26;
  const bank = document.createElement("canvas");
  bank.width = W; bank.height = bankH;
  const bc = bank.getContext("2d");
  bc.drawImage(bgImg, -ox, -oy - (H - bankH), nw, nh);
  bc.fillStyle = "rgba(20, 12, 32, 0.60)"; bc.fillRect(0, 0, W, bankH);
  const bg2 = bc.createLinearGradient(0, 0, 0, bankH);
  bg2.addColorStop(0, "rgba(10, 6, 20, 0.10)"); bg2.addColorStop(1, "rgba(6, 4, 14, 0.55)");
  bc.fillStyle = bg2; bc.fillRect(0, 0, W, bankH);
  bc.globalCompositeOperation = "destination-in";
  const mg = bc.createLinearGradient(0, 0, 0, 30);
  mg.addColorStop(0, "rgba(0,0,0,0)"); mg.addColorStop(1, "rgba(0,0,0,1)");
  bc.fillStyle = mg; bc.fillRect(0, 0, W, bankH);
  c.drawImage(bank, 0, H - bankH);

  // 4. 遠岸水際線微光
  const eg = c.createLinearGradient(0, horizon - 6, 0, horizon + 10);
  eg.addColorStop(0, "rgba(255, 190, 200, 0)");
  eg.addColorStop(0.4, "rgba(255, 190, 200, 0.16)");
  eg.addColorStop(1, "rgba(255, 190, 200, 0)");
  c.fillStyle = eg; c.fillRect(0, horizon - 6, W, 16);
}

function placeSprites() {
  const narrow = W < 600;
  const ancWrap = document.getElementById("higan-ancestors");
  const lilyWrap = document.getElementById("higan-lily-layer");
  if (!ancWrap) return;

  // 先靈：存檔中有逝去族人時，依其樣式排列；否則用初代兩式
  const saved = readDeceasedStyles();
  let styles = saved || ["style1", "style2", "style1", "style2"];
  if (narrow && styles.length > 4) styles = styles.slice(-4);
  const n = styles.length;
  ancWrap.innerHTML = "";
  ancestorEls = [];
  const ancScale = narrow ? 2 : (H < 900 ? 2 : 3);
  const spriteW = 64 * ancScale;
  // 最外側先靈整隻留在畫面內（手機 390 寬時 0.74 會把左邊那隻裁掉）
  const edge = (spriteW / 2 + 10) / W;
  const maxSpan = Math.max(0.2, (0.5 - edge) * 2);
  const span = Math.min(narrow ? 0.74 : 0.50, maxSpan);
  styles.forEach((st, i) => {
    const fx = 0.5 + (n === 1 ? 0 : (i / (n - 1) - 0.5) * span);
    const el = document.createElement("div");
    el.className = "higan-spirit";
    el.style.left = (fx * 100).toFixed(2) + "%";
    // 圖檔底部有透明留邊（64 格中約 8px），往下補回，讓腳落在遠岸水際
    el.style.top = (horizon + Math.round(8 * ancScale) + 2) + "px";
    el.style.setProperty("--d", (i * 0.7).toFixed(2) + "s");
    const img = document.createElement("img");
    img.src = "assets/slime_v8_rig/" + st + "/views/front_34/composed_64.png";
    img.alt = "";
    img.className = "pixel-img higan-spirit-img";
    img.style.width = (64 * ancScale) + "px"; img.style.height = (64 * ancScale) + "px";
    const refl = document.createElement("img");
    refl.src = img.src; refl.alt = "";
    refl.className = "pixel-img higan-spirit-refl";
    refl.style.width = img.style.width; refl.style.height = img.style.height;
    el.appendChild(img); el.appendChild(refl);
    ancWrap.appendChild(el);
    ancestorEls.push(el);
  });

  // 彼岸花：近處兩側前景，遠岸零星
  lilies = [];
  const lilyScale = narrow ? 2 : 3;
  const addLily = (fx, fy, frame, sc, alpha) => lilies.push({ fx, fy, frame, sc, alpha });
  if (narrow) {
    addLily(0.08, 0.965, 0, 2, 1); addLily(0.20, 0.995, 2, 2, 1);
    addLily(0.92, 0.97, 3, 2, 1); addLily(0.80, 1.0, 1, 2, 1);
    addLily(0.12, horizon / H + 0.004, 1, 1, 0.85); addLily(0.88, horizon / H + 0.004, 2, 1, 0.85);
  } else {
    addLily(0.07, 0.95, 0, lilyScale, 1); addLily(0.16, 1.0, 2, lilyScale, 1); addLily(0.25, 0.93, 1, lilyScale - 1, 0.95);
    addLily(0.93, 0.96, 3, lilyScale, 1); addLily(0.84, 1.0, 0, lilyScale, 1); addLily(0.75, 0.925, 2, lilyScale - 1, 0.95);
    addLily(0.10, horizon / H + 0.004, 1, 1, 0.85); addLily(0.20, horizon / H + 0.002, 3, 1, 0.8);
    addLily(0.82, horizon / H + 0.003, 2, 1, 0.85); addLily(0.91, horizon / H + 0.002, 0, 1, 0.8);
  }
  if (lilyWrap) lilyWrap.innerHTML = "";
}

function seedParticles() {
  const area = W * H;
  mist = Array.from({ length: 5 }, (_, i) => ({
    x: Math.random() * W, y: horizon - 30 + Math.random() * (nearTop - horizon + 40),
    w: W * (0.45 + Math.random() * 0.4), h: 26 + Math.random() * 40,
    v: (i % 2 ? 1 : -1) * (4 + Math.random() * 6), a: 0.08 + Math.random() * 0.08
  }));
  const mc = Math.round(Math.min(46, area / 22000));
  motes = Array.from({ length: mc }, () => ({
    x: Math.random() * W, y: horizon - 60 + Math.random() * (H - horizon + 60),
    r: Math.random() < 0.25 ? 2 : 1, vy: -(4 + Math.random() * 9), vx: (Math.random() - 0.5) * 6,
    ph: Math.random() * Math.PI * 2, sp: 0.6 + Math.random() * 1.2
  }));
  const pc = Math.round(Math.min(26, area / 36000));
  petals = Array.from({ length: pc }, () => ({
    x: Math.random() * W, y: Math.random() * H, vy: 10 + Math.random() * 14, vx: -6 - Math.random() * 10,
    f: Math.floor(Math.random() * PETAL_FRAMES.length), ph: Math.random() * 6.28, sc: Math.random() < 0.5 ? 1 : 2
  }));
}

function drawLilies(c) {
  if (!lilyImg) return;
  c.imageSmoothingEnabled = false;
  for (const L of lilies) {
    const [sx, sy, sw, sh] = LILY_FRAMES[L.frame];
    const dw = sw * L.sc, dh = sh * L.sc;
    const x = Math.round(L.fx * W - dw / 2), y = Math.round(L.fy * H - dh);
    c.globalAlpha = L.alpha;
    c.drawImage(lilyImg, sx, sy, sw, sh, x, y, dw, dh);
  }
  c.globalAlpha = 1;
}

function frame(t) {
  if (!running) return;
  const dt = Math.min(0.05, (t - lastT) / 1000 || 0.016); lastT = t;
  const time = (t - startT) / 1000;
  ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
  ctx.clearRect(0, 0, W, H);
  if (scene) ctx.drawImage(scene, 0, 0, W, H);

  // 遠岸先靈的呼吸光
  const pulse = reduceMotion ? 0.5 : 0.5 + 0.5 * Math.sin(time * 0.9);
  for (const el of ancestorEls) {
    const fx = parseFloat(el.style.left) / 100;
    const cx = fx * W, cy = horizon - 26;
    const g = ctx.createRadialGradient(cx, cy, 2, cx, cy, 70);
    g.addColorStop(0, "rgba(170, 225, 255, " + (0.16 + 0.12 * pulse).toFixed(3) + ")");
    g.addColorStop(1, "rgba(170, 225, 255, 0)");
    ctx.fillStyle = g; ctx.fillRect(cx - 70, cy - 70, 140, 140);
  }

  // 霧
  for (const m of mist) {
    if (!reduceMotion) { m.x += m.v * dt; if (m.x - m.w / 2 > W) m.x = -m.w / 2; if (m.x + m.w / 2 < 0) m.x = W + m.w / 2; }
    const g = ctx.createRadialGradient(m.x, m.y, 2, m.x, m.y, m.w / 2);
    g.addColorStop(0, "rgba(226, 214, 236, " + m.a.toFixed(3) + ")");
    g.addColorStop(1, "rgba(226, 214, 236, 0)");
    ctx.save(); ctx.translate(m.x, m.y); ctx.scale(1, m.h / (m.w / 2)); ctx.translate(-m.x, -m.y);
    ctx.fillStyle = g; ctx.fillRect(m.x - m.w / 2, m.y - m.w / 2, m.w, m.w); ctx.restore();
  }

  // 彼岸花
  drawLilies(ctx);

  // 魂火光點（方形像素）
  for (const p of motes) {
    if (!reduceMotion) {
      p.y += p.vy * dt; p.x += (p.vx + Math.sin(time * p.sp + p.ph) * 6) * dt;
      if (p.y < horizon - 120) { p.y = H + 4; p.x = Math.random() * W; }
    }
    const a = 0.35 + 0.45 * (0.5 + 0.5 * Math.sin(time * p.sp * 2 + p.ph));
    ctx.fillStyle = "rgba(255, 226, 170, " + a.toFixed(3) + ")";
    ctx.fillRect(Math.round(p.x), Math.round(p.y), p.r, p.r);
  }

  // 飄落的彼岸花花瓣（像素圖）
  if (lilyImg) {
    ctx.imageSmoothingEnabled = false;
    for (const p of petals) {
      if (!reduceMotion) {
        p.y += p.vy * dt; p.x += (p.vx + Math.sin(time * 1.3 + p.ph) * 8) * dt;
        if (p.y > H + 10) { p.y = -12; p.x = Math.random() * W; }
        if (p.x < -20) p.x = W + 10;
      }
      const [sx, sy, sw, sh] = PETAL_FRAMES[p.f];
      ctx.globalAlpha = 0.8;
      ctx.drawImage(lilyImg, sx, sy, sw, sh, Math.round(p.x), Math.round(p.y), sw * p.sc * 0.5, sh * p.sc * 0.5);
    }
    ctx.globalAlpha = 1;
  }
  if (reduceMotion) { running = false; return; }
  requestAnimationFrame(frame);
}

function start() {
  if (running) return;
  running = true; lastT = performance.now(); if (!startT) startT = lastT;
  requestAnimationFrame(frame);
}
function stop() { running = false; }

async function init() {
  screenEl = document.getElementById("screen-title");
  canvas = document.getElementById("higan-canvas");
  if (!screenEl || !canvas) return;
  ctx = canvas.getContext("2d");
  [bgImg, lilyImg] = await Promise.all([loadImg(BG_SRC), loadImg(LILY_SRC)]);
  layout();
  const sync = () => {
    const active = screenEl.classList.contains("active");
    document.body.classList.toggle("on-title", active);
    if (active) { layout(); start(); } else stop();
  };
  new MutationObserver(sync).observe(screenEl, { attributes: true, attributeFilter: ["class"] });
  // 回到標題時，先靈可能因新的逝者而改變
  let rt = 0;
  window.addEventListener("resize", () => { clearTimeout(rt); rt = setTimeout(() => { if (screenEl.classList.contains("active")) layout(); }, 120); });
  sync();
}

if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init); else init();
