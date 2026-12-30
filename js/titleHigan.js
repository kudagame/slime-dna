import { getDeceasedFamilyMembers } from "./clanLineage.js?v=0.7.22";
// titleHigan.js — 標題畫面「彼岸」：靜態主視覺 + 依存檔繪製的歷代先靈
// 自含模組：只讀取既有存檔，不寫入存檔。
const BG_FALLBACK = "assets/title/higan_far_shore.png?v=0.7.22";
const PRIMARY_KEY = "slime_dna_oreshika_save_v3";
const LEGACY_KEY = "slime_dna_oreshika_save_v2";
const PREDUNGEON_KEY = "slime_dna_oreshika_predungeon_v4";
const BACKUPS_KEY = "slime_dna_oreshika_backups_v4";
const LEGACY_RAW_KEY = "slime_dna_oreshika_legacy_raw_backup";
const IW = 1672, IH = 941;
// 主視覺座標（以 1024×576 為準）
const FOOT_SRC = 355 / 576;   // 遠岸石階頂面
const WATER_SRC = 364 / 576;  // 石階下緣，河面開始
const NEAR_SRC = 510 / 576;
const MOON = { left: 0.724, right: 0.814, top: 15 / 576, bottom: 100 / 576 };

const reduceMotion = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;

let canvas, ctx, screenEl, bgEl;
let W = 0, H = 0, DPR = 1;
let horizon = 0, water = 0, nearTop = 0;
let view = { x: 0, y: 0, w: 1, h: 1 };
let mist = [], motes = [], petals = [];
let running = false, lastT = 0, startT = 0;
let spirits = [];
let layoutToken = 0;
const imageCache = new Map();

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

function loadImg(src) {
  if (!imageCache.has(src)) {
    imageCache.set(src, new Promise((res) => {
      const im = new Image();
      im.onload = () => res(im);
      im.onerror = () => res(null);
      im.src = src;
    }));
  }
  return imageCache.get(src);
}

function safeAsset(src) {
  return typeof src === "string" && /^assets\/[\w./%-]+\.(png|webp|gif)$/i.test(src) && !src.includes("..") ? src : null;
}

function parseHex(v) {
  if (typeof v !== "string") return null;
  let s = v.trim();
  if (/^#[0-9a-f]{3}$/i.test(s)) s = "#" + [...s.slice(1)].map(c => c + c).join("");
  if (!/^#[0-9a-f]{6}$/i.test(s)) return null;
  return [1, 3, 5].map(i => parseInt(s.slice(i, i + 2), 16));
}

function rgbToHsl(r, g, b) {
  r /= 255; g /= 255; b /= 255;
  const max = Math.max(r, g, b), min = Math.min(r, g, b);
  const l = (max + min) / 2;
  if (max === min) return [0, 0, l];
  const d = max - min;
  const s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
  let h;
  if (max === r) h = (g - b) / d + (g < b ? 6 : 0);
  else if (max === g) h = (b - r) / d + 2;
  else h = (r - g) / d + 4;
  return [h / 6, s, l];
}

function hslToRgb(h, s, l) {
  if (s === 0) { const v = Math.round(l * 255); return [v, v, v]; }
  const q = l < 0.5 ? l * (1 + s) : l + s - l * s;
  const p = 2 * l - q;
  const f = (t) => {
    if (t < 0) t += 1;
    if (t > 1) t -= 1;
    if (t < 1 / 6) return p + (q - p) * 6 * t;
    if (t < 1 / 2) return q;
    if (t < 2 / 3) return p + (q - p) * (2 / 3 - t) * 6;
    return p;
  };
  return [f(h + 1 / 3), f(h), f(h - 1 / 3)].map(v => Math.round(clamp(v, 0, 1) * 255));
}

function readJSON(key) {
  try {
    const raw = localStorage.getItem(key);
    return raw ? JSON.parse(raw) : null;
  } catch (_) { return null; }
}

function unwrapSave(p) {
  if (!p || typeof p !== "object") return null;
  if (Array.isArray(p.members)) return p;
  if (p.state && Array.isArray(p.state.members)) return p.state;
  if (p.data && Array.isArray(p.data.members)) return p.data;
  return null;
}

function timeOf(...values) {
  for (const v of values) {
    if (v == null || v === "") continue;
    const t = typeof v === "number" ? v : Date.parse(v);
    if (Number.isFinite(t)) return t;
  }
  return 0;
}

function newest(list) {
  let best = null;
  for (const c of list) {
    if (!best || c.time > best.time) best = c;
  }
  return best;
}

// 只讀取，不改寫存檔。優先最近遊玩的存檔；主要存檔都不存在時才讀備份。
function readCurrentSave() {
  const keys = [PRIMARY_KEY, LEGACY_KEY];
  try {
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i);
      if (k && !keys.includes(k) && /^slime_dna_oreshika_(save|slot)(_|$)/.test(k)) keys.push(k);
    }
  } catch (_) {}

  const current = [];
  for (const key of keys) {
    const raw = readJSON(key);
    const state = unwrapSave(raw);
    if (!state) continue;
    current.push({
      key, state,
      time: timeOf(state.lastPlayedAt, state.sessionContext?.savedAt, state.savedAt, state.updatedAt, raw?.savedAt)
    });
  }
  const best = newest(current);
  if (best) {
    // 與「續寫前世存檔」一致：迷宮或戰鬥途中離開時，遊戲會回到進迷宮前的存檔
    const phase = best.state.sessionContext?.phase;
    if (best.key === PRIMARY_KEY && (phase === "dungeon" || phase === "battle")) {
      const pre = unwrapSave(readJSON(PREDUNGEON_KEY));
      if (pre) return { key: PREDUNGEON_KEY, state: pre };
    }
    return best;
  }

  const pre = unwrapSave(readJSON(PREDUNGEON_KEY));
  if (pre) return { key: PREDUNGEON_KEY, state: pre };

  const backups = readJSON(BACKUPS_KEY);
  if (Array.isArray(backups)) {
    const list = backups.map(b => {
      const state = unwrapSave(b?.data);
      return state ? { key: BACKUPS_KEY, state, time: timeOf(b.savedAt, state.sessionContext?.savedAt) } : null;
    }).filter(Boolean);
    const b = newest(list);
    if (b) return b;
  }

  const legacy = readJSON(LEGACY_RAW_KEY);
  if (legacy?.raw) {
    try {
      const state = unwrapSave(JSON.parse(legacy.raw));
      if (state) return { key: LEGACY_RAW_KEY, state };
    } catch (_) {}
  }
  return null;
}

function readDeceased() {
  const saved = readCurrentSave();
  if (!saved) return { saveKey: "", deceased: [] };
  const archive = Array.isArray(saved.state.deceasedLineage) ? saved.state.deceasedLineage : [];
  // 家譜中的離家出走族人並未過世，不列為先靈。
  const deceased = getDeceasedFamilyMembers(saved.state)
    .filter(m => !m.ranAway)
    .map((m, index) => {
      const d = m.id != null ? archive.find(x => x && x.id === m.id) : null;
      // 家譜中的族人資料為準，舊資料缺欄位時才用死亡紀錄補足
      const merged = d ? { ...d, ...m } : { ...m };
      merged.colors = { ...(d?.colors || {}), ...(m.colors || {}) };
      merged.style = m.style || d?.style || "style1";
      return { member: merged, key: String(m.id ?? ("index_" + index)) + "#" + index };
    });
  return { saveKey: saved.key, deceased };
}

let openingOrder = null; // 同一次標題畫面內，縮放時不重新抽選
let openingSaveKey = null;

function shuffle(arr) {
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

function selectSpirits(narrow) {
  const { saveKey, deceased } = readDeceased();
  const max = narrow ? 4 : 5;
  if (openingOrder === null || openingSaveKey !== saveKey) {
    openingOrder = shuffle(deceased.map(d => d.key));
    openingSaveKey = saveKey;
  } else {
    const present = new Set(deceased.map(d => d.key));
    openingOrder = openingOrder.filter(k => present.has(k));
    for (const d of shuffle(deceased.slice())) {
      if (!openingOrder.includes(d.key)) openingOrder.push(d.key);
    }
  }
  const byKey = new Map(deceased.map(d => [d.key, d.member]));
  // 依抽選結果取前 max 名；手機與寬螢幕切換時也保持同一組抽選
  return {
    saveKey,
    fallback: deceased.length === 0,
    chosen: deceased.length === 0
      ? [{ style: "style1" }, { style: "style2" }]
      : openingOrder.slice(0, max).map(k => byKey.get(k))
  };
}

function makeCanvas(w, h) {
  const c = document.createElement("canvas");
  c.width = w; c.height = h;
  return c;
}

function layerCanvas(img, color, kind) {
  const c = makeCanvas(64, 64);
  const g = c.getContext("2d");
  g.imageSmoothingEnabled = false;
  g.drawImage(img, 0, 0, 64, 64);
  const target = parseHex(color);
  if (!target) return c;
  const [th, ts, tl] = rgbToHsl(...target);
  const data = g.getImageData(0, 0, 64, 64);
  const px = data.data;
  for (let i = 0; i < px.length; i += 4) {
    if (!px[i + 3]) continue;
    const [, s, l] = rgbToHsl(px[i], px[i + 1], px[i + 2]);
    let out;
    if (kind === "core") {
      out = target;
    } else if (l > 0.94 && s < 0.5) {
      continue; // 保留白色高光與眼白
    } else if (kind === "eyes") {
      const dark = l < 0.2;
      out = hslToRgb(th, ts * 0.8, dark ? Math.min(0.16, tl * 0.45 + 0.04) : clamp(tl * 0.85, 0.18, 0.6));
    } else {
      if (s < 0.08) continue;
      const nl = l < 0.2 ? l : clamp(l + (tl - 0.64) * 0.45, 0.08, 0.94);
      out = hslToRgb(th, clamp(ts * Math.min(1, s / 0.65 + 0.15), 0, 1), nl);
    }
    px[i] = out[0]; px[i + 1] = out[1]; px[i + 2] = out[2];
  }
  g.putImageData(data, 0, 0);
  return c;
}

function buildDNATitleSprite(src) {
  const c = makeCanvas(64, 64);
  const g = c.getContext("2d");
  g.imageSmoothingEnabled = false;
  const data0 = src.getContext("2d").getImageData(0, 0, src.width, src.height).data;
  let x0 = src.width, y0 = src.height, x1 = -1, y1 = -1;
  for (let y = 0; y < src.height; y++) for (let x = 0; x < src.width; x++) {
    if (data0[(y * src.width + x) * 4 + 3] > 16) {
      x0 = Math.min(x0, x); x1 = Math.max(x1, x);
      y0 = Math.min(y0, y); y1 = Math.max(y1, y);
    }
  }
  if (x1 < 0) return null;
  const w = x1 - x0 + 1, h = y1 - y0 + 1;
  const scale = Math.min(42 / 48, 62 / w, 54 / h);
  const dw = Math.round(w * scale), dh = Math.round(h * scale);
  g.drawImage(src, x0, y0, w, h, Math.round(32 - dw / 2), 56 - dh, dw, dh);
  const data = g.getImageData(0, 0, 64, 64);
  const px = data.data;
  let minX = 64, minY = 64, maxX = -1, maxY = -1;
  for (let y = 0; y < 64; y++) for (let x = 0; x < 64; x++) {
    const i = (y * 64 + x) * 4;
    if (px[i + 3] < 16) continue;
    minX = Math.min(minX, x); maxX = Math.max(maxX, x);
    minY = Math.min(minY, y); maxY = Math.max(maxY, y);
    px[i] = Math.round(px[i] * 0.86 + 220 * 0.14);
    px[i + 1] = Math.round(px[i + 1] * 0.86 + 238 * 0.14);
    px[i + 2] = Math.round(px[i + 2] * 0.86 + 255 * 0.14);
  }
  g.putImageData(data, 0, 0);
  if (maxX < 0) return null;
  return { canvas: c, minX, minY, maxX, maxY, style: "style1" };
}

function traitLayers(m) {
  const out = [];
  const lists = [m.dnaLayers, m.traitSprites, m.visualTraits];
  for (const list of lists) {
    if (!Array.isArray(list)) continue;
    for (const item of list) {
      const src = typeof item === "string" ? safeAsset(item) :
        item && safeAsset(item.front || item.views?.front?.asset || item.src || item.asset);
      if (src) out.push({ src, back: Boolean(item && typeof item === "object" && (item.back || item.z < 0)) });
    }
  }
  return out;
}

async function buildSprite(m, fallback = false) {
  if (!fallback) {
    try {
      const loader = await import("./dataLoader.js?v=0.7.22");
      await loader.loadBeastAvailability();
      const art = await import("./dnaArt.js?v=0.7.22");
      if (art) {
        // 固定原生身體比例，保留兩側的尾巴與翅膀。
        const dna = (await import("./beastAvailability.js?v=0.7.22")).getMemberDNA(m);
        if (dna) await art.loadDNA(dna);
        const src = dna ? art.getDNAFrame(dna, "idle", 0) : null;
        if (src) return buildDNATitleSprite(src);
      }
    } catch (err) {
      console.warn(err);
    }
  }
  const st = m.style === "style2" ? "style2" : "style1";
  const base = "assets/slime_v8_rig/" + st + "/views/front_34/";
  const c = makeCanvas(64, 64);
  const g = c.getContext("2d");
  g.imageSmoothingEnabled = false;

  const extras = fallback ? [] : traitLayers(m);
  for (const t of extras.filter(t => t.back)) {
    const im = await loadImg(t.src);
    if (im) g.drawImage(im, 0, 0, 64, 64);
  }

  const custom = fallback ? null : safeAsset(m.frontSprite || m.spriteFront);
  const customImg = custom ? await loadImg(custom) : null;
  const colors = (!fallback && m.colors && typeof m.colors === "object") ? m.colors : {};
  if (customImg) {
    g.drawImage(customImg, 0, 0, 64, 64);
  } else if (parseHex(colors.body) || parseHex(colors.eyes) || parseHex(colors.core)) {
    const names = ["layer_body_jelly", "layer_inner_core", "layer_eyes", "layer_mouth"];
    const imgs = await Promise.all(names.map(n => loadImg(base + n + ".png")));
    if (imgs.every(Boolean)) {
      g.drawImage(layerCanvas(imgs[0], colors.body, "body"), 0, 0);
      g.drawImage(layerCanvas(imgs[1], colors.core, "core"), 0, 0);
      g.drawImage(layerCanvas(imgs[2], colors.eyes, "eyes"), 0, 0);
      g.drawImage(imgs[3], 0, 0, 64, 64);
    } else {
      const im = await loadImg(base + "composed_64.png");
      if (im) g.drawImage(im, 0, 0, 64, 64);
    }
  } else {
    const im = await loadImg(base + "composed_64.png");
    if (im) g.drawImage(im, 0, 0, 64, 64);
  }

  for (const t of extras.filter(t => !t.back)) {
    const im = await loadImg(t.src);
    if (im) g.drawImage(im, 0, 0, 64, 64);
  }

  // 統一加上淡淡的靈光色，保留像素色階
  const data = g.getImageData(0, 0, 64, 64);
  const px = data.data;
  let minX = 64, minY = 64, maxX = -1, maxY = -1;
  for (let y = 0; y < 64; y++) for (let x = 0; x < 64; x++) {
    const i = (y * 64 + x) * 4;
    if (px[i + 3] < 16) continue;
    minX = Math.min(minX, x); maxX = Math.max(maxX, x);
    minY = Math.min(minY, y); maxY = Math.max(maxY, y);
    if (fallback) {
      const l = (px[i] * 0.3 + px[i + 1] * 0.5 + px[i + 2] * 0.2) / 255;
      px[i] = Math.round(150 + 85 * l);
      px[i + 1] = Math.round(180 + 65 * l);
      px[i + 2] = Math.round(210 + 45 * l);
    } else {
      px[i] = Math.round(px[i] * 0.86 + 220 * 0.14);
      px[i + 1] = Math.round(px[i + 1] * 0.86 + 238 * 0.14);
      px[i + 2] = Math.round(px[i + 2] * 0.86 + 255 * 0.14);
    }
  }
  g.putImageData(data, 0, 0);
  if (maxX < 0) return null;
  return { canvas: c, minX, minY, maxX, maxY, style: st };
}

function computeView() {
  const s = Math.max(W / IW, H / IH);
  const w = IW * s, h = IH * s;
  let focus = 0.5;
  // 直向螢幕以遠岸中央石階為焦點；較寬的螢幕盡量讓紅月完整呈現
  if (W >= 600 && w > W + 1) {
    const centered = (W - w) / 2;
    const moonL = centered + MOON.left * w;
    const moonR = centered + MOON.right * w;
    if (moonR > W - 60) {
      const desired = W - 60 - MOON.right * w;
      focus = (W / 2 - desired) / w;
    }
  }
  const x = clamp(W / 2 - focus * w, W - w, 0);
  const y = clamp(H * FOOT_SRC - FOOT_SRC * h, H - h, 0);
  view = { x, y, w, h };
  horizon = y + FOOT_SRC * h;
  water = y + WATER_SRC * h;
  nearTop = Math.min(H, y + NEAR_SRC * h);
  if (bgEl) {
    const px = w - W > 0.5 ? (-x / (w - W)) * 100 : 50;
    const py = h - H > 0.5 ? (-y / (h - H)) * 100 : 50;
    bgEl.style.objectPosition = px.toFixed(4) + "% " + py.toFixed(4) + "%";
  }
}

function placeTitle() {
  const head = screenEl.querySelector(".title-head");
  if (!head) return;
  const moonL = view.x + MOON.left * view.w;
  const moonR = view.x + MOON.right * view.w;
  const moonT = view.y + MOON.top * view.h;
  const moonB = view.y + MOON.bottom * view.h;

  // 以實際文字範圍判斷，不用含留白的外框
  const textRect = () => {
    let left = Infinity, right = -Infinity, top = Infinity, bottom = -Infinity;
    for (const el of head.querySelectorAll(".title-kamon-wrap, .title-kicker, .game-title, .brush-divider, .title-tagline")) {
      let r;
      if (el.matches(".title-kicker, .game-title, .title-tagline")) {
        const range = document.createRange();
        range.selectNodeContents(el);
        r = range.getBoundingClientRect();
      } else r = el.getBoundingClientRect();
      if (!r.width || !r.height) continue;
      left = Math.min(left, r.left); right = Math.max(right, r.right);
      top = Math.min(top, r.top); bottom = Math.max(bottom, r.bottom);
    }
    const sr = screenEl.getBoundingClientRect();
    return { left: left - sr.left, right: right - sr.left, top: top - sr.top, bottom: bottom - sr.top };
  };

  let r = textRect();
  const overlaps = r.right > moonL - 12 && r.left < moonR + 12 && r.bottom > moonT - 8 && r.top < moonB + 8 && moonR > 0 && moonL < W;
  if (overlaps && W >= 600) {
    const width = r.right - r.left;
    const rightLimit = moonL - 24;
    const center = Math.max(16 + width / 2, Math.min(W / 2, rightLimit - width / 2));
    const shift = center - W / 2;
    head.style.transform = "translateX(" + Math.round(shift) + "px)";
  } else {
    head.style.transform = "";
  }
}

async function placeSprites(token) {
  const wrap = document.getElementById("higan-ancestors");
  if (!wrap) return;
  const narrow = W < 600;
  // 無逝者時：兩隻很淡的初代剪影；有逝去族人時只顯示從存檔隨機抽出的族人
  const { saveKey, fallback, chosen } = selectSpirits(narrow);
  const built = await Promise.all(chosen.map(async (m, rank) => ({ m, rank, sprite: await buildSprite(m, fallback) })));
  if (token !== layoutToken) return;

  const list = built.filter(b => b.sprite);
  const n = list.length;
  const order = list.map((_, i) => i);
  const offsets = order.map((_, i) => i - (n - 1) / 2);

  // 遠景比例：明顯小於前版，並配合主視覺縮放
  let size = view.h * (narrow ? 0.086 : 0.108);
  size = Math.min(size, 116);
  const spacingMax = narrow ? 88 : Math.min(132, W * 0.115);
  let spacing = Math.min(spacingMax, (W - 28) / Math.max(1, n));
  size = Math.min(size, spacing * 1.18);
  spacing = Math.max(spacing, size * 0.85);

  wrap.replaceChildren();
  wrap.dataset.saveKey = saveKey;
  spirits = [];
  order.forEach((rank, i) => {
    const item = list[rank];
    const sp = item.sprite;
    const cx = Math.round(W / 2 + offsets[i] * spacing);
    const unit = size / 64;
    const top = Math.round(horizon - (sp.maxY + 1) * unit);
    const left = Math.round(cx - size / 2);

    const el = document.createElement("div");
    el.className = "higan-spirit" + (fallback ? " is-default" : "");
    el.style.left = left + "px";
    el.style.top = top + "px";
    el.style.width = size + "px";
    el.style.height = size + "px";
    el.style.zIndex = String(10 - rank);
    el.style.setProperty("--d", (-rank * 0.83).toFixed(2) + "s");
    if (!fallback && item.m.id != null) el.dataset.memberId = String(item.m.id);
    el.dataset.style = sp.style;
    el.dataset.rank = String(rank);

    sp.canvas.className = "pixel-img higan-spirit-img";
    sp.canvas.style.width = "100%";
    sp.canvas.style.height = "100%";
    el.appendChild(sp.canvas);
    if (!fallback) {
      const m = item.m;
      const name = String(m.name || "族人");
      const traits = Array.isArray(m.traits) ? m.traits.filter(Boolean).slice(0, 2).join("・") : "";
      el.dataset.name = name;
      el.dataset.color = m.colors?.body || "";
      el.title = ["先靈「" + name + "」", m.generation ? "第" + m.generation + "代" : "", traits].filter(Boolean).join("｜");
      const label = document.createElement("span");
      label.className = "higan-spirit-name";
      label.textContent = name;
      label.style.bottom = (size - sp.minY * unit + 5) + "px";
      label.style.maxWidth = Math.max(48, spacing - 6) + "px";
      el.appendChild(label);
    }
    wrap.appendChild(el);
    spirits.push({ ...item, cx, top, left, size, fallback, phase: rank * 0.83 });
  });
}

function seedParticles() {
  mist = Array.from({ length: 3 }, (_, i) => ({
    x: (i + 0.5) / 3 * W,
    y: water + (i - 1) * H * 0.025,
    w: W * (0.38 + i * 0.08),
    h: Math.max(12, H * 0.022),
    v: (i % 2 ? -1 : 1) * (3 + i),
    a: 0.055
  }));
  const mc = W < 600 ? 8 : 12;
  motes = Array.from({ length: mc }, () => ({
    x: Math.random() * W,
    y: horizon - H * 0.18 + Math.random() * (H - horizon + H * 0.12),
    vy: -(3 + Math.random() * 5),
    vx: (Math.random() - 0.5) * 3,
    ph: Math.random() * Math.PI * 2
  }));
  const pc = W < 600 ? 5 : 8;
  petals = Array.from({ length: pc }, (_, i) => ({
    x: Math.random() * W,
    y: Math.random() * H,
    vy: 7 + Math.random() * 8,
    vx: -4 - Math.random() * 6,
    ph: Math.random() * 6.28,
    pink: i % 3 !== 0
  }));
}

function layout() {
  const r = screenEl.getBoundingClientRect();
  W = Math.max(1, Math.round(r.width || window.innerWidth));
  H = Math.max(1, Math.round(r.height || window.innerHeight));
  DPR = Math.min(2, window.devicePixelRatio || 1);
  canvas.width = Math.round(W * DPR);
  canvas.height = Math.round(H * DPR);
  computeView();
  placeTitle();
  seedParticles();
  const token = ++layoutToken;
  placeSprites(token).then(() => {
    if (token === layoutToken && reduceMotion) draw(performance.now(), 0);
  }).catch(err => console.error("標題先靈繪製失敗", err));
  draw(performance.now(), 0);
}

function drawReflections(time) {
  ctx.save();
  ctx.beginPath();
  ctx.rect(0, water, W, Math.max(0, nearTop - water));
  ctx.clip();
  ctx.imageSmoothingEnabled = false;
  for (const s of spirits) {
    const sp = s.sprite;
    const unit = s.size / 64;
    const top = sp.minY, bottom = sp.maxY;
    const rows = bottom - top + 1;
    const breathe = reduceMotion ? 0.5 : 0.5 + 0.5 * Math.sin(time * 1.05 + s.phase);
    const baseA = (s.fallback ? 0.16 : 0.42) * (0.85 + 0.15 * breathe);
    // 從水際開始，把靈體上下鏡射，略為壓短
    const rowH = unit * 0.88;
    for (let j = 0; j < rows; j++) {
      const srcY = bottom - j;
      const y = water + 1 + j * rowH;
      const t = j / rows;
      const bands = Math.sin(j * 0.72 - time * 1.7 + s.phase);
      if (j > 6 && j % 9 === 0) continue; // 偶爾斷開的水紋
      const dx = Math.sin(j * 0.38 + time * 1.35 + s.phase) * (0.6 + t * 2.4);
      ctx.globalAlpha = baseA * Math.pow(1 - t, 1.15);
      ctx.drawImage(sp.canvas, 0, srcY, 64, 1, s.left + dx, y, s.size, rowH + 0.8);
    }
  }
  ctx.restore();
  ctx.globalAlpha = 1;
}

function draw(t, dt) {
  const time = reduceMotion ? 0 : (startT ? (t - startT) / 1000 : 0);
  ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
  ctx.clearRect(0, 0, W, H);

  drawReflections(time);

  for (const m of mist) {
    m.x += m.v * dt;
    if (m.x - m.w / 2 > W) m.x = -m.w / 2;
    if (m.x + m.w / 2 < 0) m.x = W + m.w / 2;
    ctx.save();
    ctx.translate(m.x, m.y);
    ctx.scale(1, m.h / (m.w / 2));
    const g = ctx.createRadialGradient(0, 0, 1, 0, 0, m.w / 2);
    g.addColorStop(0, "rgba(230, 215, 240," + m.a + ")");
    g.addColorStop(1, "rgba(230, 215, 240,0)");
    ctx.fillStyle = g;
    ctx.fillRect(-m.w / 2, -m.w / 2, m.w, m.w);
    ctx.restore();
  }

  for (const p of motes) {
    p.y += p.vy * dt;
    p.x += (p.vx + Math.sin(time * 0.8 + p.ph) * 3) * dt;
    if (p.y < H * 0.22) { p.y = H * 0.92; p.x = Math.random() * W; }
    const a = 0.18 + 0.38 * (0.5 + 0.5 * Math.sin(time * 1.1 + p.ph));
    ctx.fillStyle = "rgba(190, 240, 230," + a.toFixed(3) + ")";
    ctx.fillRect(Math.round(p.x), Math.round(p.y), 2, 2);
  }

  for (const p of petals) {
    p.y += p.vy * dt;
    p.x += (p.vx + Math.sin(time + p.ph) * 7) * dt;
    if (p.y > H + 8) { p.y = -8; p.x = Math.random() * W; }
    if (p.x < -8) p.x = W + 8;
    const x = Math.round(p.x), y = Math.round(p.y);
    const flip = Math.sin(time * 1.4 + p.ph) > 0;
    ctx.globalAlpha = 0.62;
    ctx.fillStyle = p.pink ? "#f2a7c3" : "#e34b55";
    ctx.fillRect(x, y, flip ? 4 : 2, 2);
    ctx.fillRect(x + (flip ? 1 : 0), y + 2, 2, 2);
  }
  ctx.globalAlpha = 1;
}

function frame(t) {
  if (!running) return;
  const dt = Math.min(0.05, Math.max(0, (t - lastT) / 1000));
  lastT = t;
  draw(t, dt);
  if (reduceMotion) { running = false; return; }
  requestAnimationFrame(frame);
}

function start() {
  if (running) return;
  lastT = performance.now();
  if (!startT) startT = lastT;
  if (reduceMotion) { draw(lastT, 0); return; }
  running = true;
  requestAnimationFrame(frame);
}
function stop() { running = false; }

function init() {
  screenEl = document.getElementById("screen-title");
  canvas = document.getElementById("higan-canvas");
  bgEl = document.getElementById("higan-bg");
  if (!screenEl || !canvas) return;
  ctx = canvas.getContext("2d");
  if (bgEl) {
    const fallback = () => { if (!bgEl.dataset.fallback) { bgEl.dataset.fallback = "1"; bgEl.src = BG_FALLBACK; } };
    bgEl.addEventListener("error", fallback);
    if (bgEl.complete && bgEl.naturalWidth === 0 && bgEl.getAttribute("src")) fallback();
  }

  let wasActive = false;
  const sync = () => {
    const active = screenEl.classList.contains("active");
    document.body.classList.toggle("on-title", active);
    if (active) {
      if (!wasActive) { openingOrder = null; layout(); start(); }
    } else stop();
    wasActive = active;
  };
  new MutationObserver(sync).observe(screenEl, { attributes: true, attributeFilter: ["class"] });
  let rt = 0;
  window.addEventListener("resize", () => {
    clearTimeout(rt);
    rt = setTimeout(() => { if (screenEl.classList.contains("active")) layout(); }, 120);
  });
  window.addEventListener("storage", (e) => {
    if ((!e.key || e.key.startsWith("slime_dna_oreshika_")) && screenEl.classList.contains("active")) layout();
  });
  window.addEventListener("pageshow", (e) => {
    if (e.persisted && screenEl.classList.contains("active")) { openingOrder = null; layout(); }
  });
  if (document.fonts?.ready) document.fonts.ready.then(() => { if (screenEl.classList.contains("active")) placeTitle(); });
  sync();
}

if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init); else init();
