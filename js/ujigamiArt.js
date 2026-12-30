// 氏神肖像：像素光環＋多色階重繪（只作用在 .ujigami-portrait 內的圖）
// 光環參考像素遊戲常見畫法：透視橢圓環、左上受光、右下背光，金色 4 階（描邊／暗／中／亮）加閃光點。

const HALO = {
  outline: [0x6e, 0x45, 0x0c],
  shadow: [0xb8, 0x7a, 0x16],
  mid: [0xee, 0xbe, 0x3e],
  light: [0xff, 0xe7, 0x8a],
  shine: [0xff, 0xfb, 0xe0],
};

const cache = new Map();
const pending = new WeakSet();

function loadImg(src) {
  return new Promise((resolve, reject) => {
    const im = new Image();
    im.onload = () => resolve(im);
    im.onerror = reject;
    im.src = src;
  });
}

// 找出整數放大倍率（例如 64 原生放大成 256 的 4 倍），確保光環像素和角色像素一樣大
function detectScale(data, w, h) {
  for (const s of [8, 6, 5, 4, 3, 2]) {
    if (w % s || h % s) continue;
    let ok = true;
    for (let y = 0; y < h && ok; y++) {
      for (let x = 0; x < w; x++) {
        const i = (y * w + x) * 4, j = ((y - (y % s)) * w + (x - (x % s))) * 4;
        if (data[i] !== data[j] || data[i + 1] !== data[j + 1] || data[i + 2] !== data[j + 2] || data[i + 3] !== data[j + 3]) { ok = false; break; }
      }
    }
    if (ok) return s;
  }
  return 1;
}

function rgb2hsl(r, g, b) {
  r /= 255; g /= 255; b /= 255;
  const mx = Math.max(r, g, b), mn = Math.min(r, g, b), l = (mx + mn) / 2;
  if (mx === mn) return [0, 0, l];
  const d = mx - mn;
  const s = l > 0.5 ? d / (2 - mx - mn) : d / (mx + mn);
  let h;
  if (mx === r) h = (g - b) / d + (g < b ? 6 : 0);
  else if (mx === g) h = (b - r) / d + 2;
  else h = (r - g) / d + 4;
  return [h * 60, s, l];
}
function hue2rgb(p, q, t) {
  if (t < 0) t += 1;
  if (t > 1) t -= 1;
  if (t < 1 / 6) return p + (q - p) * 6 * t;
  if (t < 1 / 2) return q;
  if (t < 2 / 3) return p + (q - p) * (2 / 3 - t) * 6;
  return p;
}
function hsl2rgb(h, s, l) {
  h = ((h % 360) + 360) % 360 / 360;
  if (s === 0) { const v = Math.round(l * 255); return [v, v, v]; }
  const q = l < 0.5 ? l * (1 + s) : l + s - l * s;
  const p = 2 * l - q;
  return [hue2rgb(p, q, h + 1 / 3), hue2rgb(p, q, h), hue2rgb(p, q, h - 1 / 3)].map(v => Math.round(v * 255));
}
const hueDelta = (a, b) => { let d = a - b; while (d > 180) d -= 360; while (d < -180) d += 360; return d; };

// 多色階：把身體的少量色階補成帶色相偏移的連續色階（亮部偏暖、暗部偏冷），加上左上高光與邊緣輪廓光
function enrichShading(px, w, h) {
  const n = w * h;
  const opaque = i => px[i * 4 + 3] >= 128;
  const lum = i => 0.299 * px[i * 4] + 0.587 * px[i * 4 + 1] + 0.114 * px[i * 4 + 2];
  // 身體主色相：取飽和且中亮度像素的平均色相
  let hx = 0, hy = 0;
  for (let i = 0; i < n; i++) {
    if (!opaque(i)) continue;
    const [hh, ss, ll] = rgb2hsl(px[i * 4], px[i * 4 + 1], px[i * 4 + 2]);
    if (ss > 0.25 && ll > 0.25 && ll < 0.85) { hx += Math.cos(hh * Math.PI / 180) * ss; hy += Math.sin(hh * Math.PI / 180) * ss; }
  }
  const bodyHue = Math.atan2(hy, hx) * 180 / Math.PI;
  const isBody = i => {
    if (!opaque(i)) return false;
    const [hh, ss, ll] = rgb2hsl(px[i * 4], px[i * 4 + 1], px[i * 4 + 2]);
    return ss > 0.18 && ll > 0.12 && Math.abs(hueDelta(hh, bodyHue)) < 38;
  };
  const body = new Uint8Array(n);
  let x0 = w, y0 = h, x1 = -1, y1 = -1;
  for (let i = 0; i < n; i++) {
    if (!isBody(i)) continue;
    body[i] = 1;
    const x = i % w, y = (i / w) | 0;
    if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y;
  }
  if (x1 < 0) return;
  const cx = (x0 + x1) / 2, cy = (y0 + y1) / 2;
  const rx = Math.max(1, (x1 - x0 + 1) / 2), ry = Math.max(1, (y1 - y0 + 1) / 2);
  const src = new Uint8ClampedArray(px);
  const L = i => 0.299 * src[i * 4] + 0.587 * src[i * 4 + 1] + 0.114 * src[i * 4 + 2];
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const i = y * w + x;
      if (!body[i]) continue;
      // 鄰域平均亮度：保留原本的明暗結構，同時把色階之間的斷層補起來
      let sum = 0, cnt = 0;
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
        const xx = x + dx, yy = y + dy;
        if (xx < 0 || yy < 0 || xx >= w || yy >= h) continue;
        const j = yy * w + xx;
        if (!body[j]) continue;
        const wgt = dx === 0 && dy === 0 ? 3 : 1;
        sum += L(j) * wgt; cnt += wgt;
      }
      const avg = cnt ? sum / cnt : L(i);
      const t = Math.max(0, Math.min(1, (avg - 40) / 190));
      const [hh, ss, ll] = rgb2hsl(src[i * 4], src[i * 4 + 1], src[i * 4 + 2]);
      // 左上光源
      const lx = (x - cx) / rx, ly = (y - cy) / ry;
      const lit = Math.max(-1, Math.min(1, -(lx * 0.6 + ly * 0.8)));
      let nl = ll + lit * 0.045 + (t - 0.5) * 0.03;
      // 色相偏移：亮部往暖（黃）、暗部往冷（藍紫）
      const nh = hh + (nl - 0.5) * 26;
      const ns = Math.max(0, Math.min(1, ss + (nl > 0.6 ? -0.04 : 0.05)));
      nl = Math.max(0.05, Math.min(0.95, nl));
      let [r, g, b] = hsl2rgb(nh, ns, nl);
      // 邊緣：左上輪廓光、右下暗邊
      const edgeL = (x > 0 && !opaque(i - 1)) || (y > 0 && !opaque(i - w)) || (x > 1 && !opaque(i - 2)) || (y > 1 && !opaque(i - 2 * w));
      const edgeD = (x < w - 1 && !opaque(i + 1)) || (y < h - 1 && !opaque(i + w));
      if (edgeL && lx + ly < 0.2) { [r, g, b] = hsl2rgb(nh + 8, ns * 0.8, Math.min(0.93, nl + 0.16)); }
      else if (edgeD && lx + ly > 0.3) { [r, g, b] = hsl2rgb(nh - 10, Math.min(1, ns + 0.05), Math.max(0.06, nl - 0.1)); }
      // 高光：原本最亮的色塊再提亮一階
      if (L(i) > 215 && lx + ly < -0.3) { [r, g, b] = hsl2rgb(nh + 6, ns * 0.6, Math.min(0.97, nl + 0.08)); }
      px[i * 4] = r; px[i * 4 + 1] = g; px[i * 4 + 2] = b;
    }
  }
}

function put(out, w, h, x, y, c) {
  if (x < 0 || y < 0 || x >= w || y >= h) return;
  const i = (y * w + x) * 4;
  out[i] = c[0]; out[i + 1] = c[1]; out[i + 2] = c[2]; out[i + 3] = 255;
}

// 像素透視橢圓環。phase 0/1 讓閃光點移動
function drawHalo(out, w, h, cx, cy, rx, ry, phase) {
  const pts = new Map();
  const steps = Math.max(64, Math.ceil(rx * 12));
  for (let k = 0; k < steps; k++) {
    const a = (k / steps) * Math.PI * 2;
    const x = Math.round(cx + Math.cos(a) * rx);
    const y = Math.round(cy + Math.sin(a) * ry);
    pts.set(x + "," + y, a);
  }
  const ring = [...pts.entries()].map(([key, a]) => { const [x, y] = key.split(",").map(Number); return { x, y, a }; });
  // 外描邊
  for (const p of ring) {
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const nx = p.x + dx, ny = p.y + dy;
      if (!pts.has(nx + "," + ny)) put(out, w, h, nx, ny, HALO.outline);
    }
  }
  for (const p of ring) {
    const s = Math.sin(p.a), c = Math.cos(p.a); // s>0 前緣（下），c<0 左側
    let col;
    if (s < -0.2) col = c < 0.3 ? HALO.light : HALO.mid;       // 後緣受光
    else if (s > 0.35) col = c < -0.2 ? HALO.mid : HALO.shadow;  // 前緣偏暗
    else col = c < 0 ? HALO.light : HALO.mid;
    put(out, w, h, p.x, p.y, col);
  }
  // 前緣加厚一像素，表現環的厚度
  for (const p of ring) {
    if (Math.sin(p.a) > 0.55) put(out, w, h, p.x, p.y - 1, Math.cos(p.a) < 0 ? HALO.mid : HALO.shadow);
  }
  // 閃光點
  const shineAngles = phase ? [-2.35, -0.35, 1.35] : [-2.05, 0.25, 2.6];
  for (const a of shineAngles) {
    put(out, w, h, Math.round(cx + Math.cos(a) * rx), Math.round(cy + Math.sin(a) * ry), HALO.shine);
  }
}

export function renderUjigamiPortrait(img, phase = 0) {
  const w0 = img.naturalWidth, h0 = img.naturalHeight;
  if (!w0 || !h0) return null;
  const c0 = document.createElement("canvas");
  c0.width = w0; c0.height = h0;
  const g0 = c0.getContext("2d", { willReadFrequently: true });
  g0.drawImage(img, 0, 0);
  const d0 = g0.getImageData(0, 0, w0, h0).data;
  const s = detectScale(d0, w0, h0);
  const w = Math.floor(w0 / s), h = Math.floor(h0 / s);
  const px = new Uint8ClampedArray(w * h * 4);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const si = ((y * s) * w0 + x * s) * 4, di = (y * w + x) * 4;
    for (let k = 0; k < 4; k++) px[di + k] = d0[si + k];
  }
  // 去掉半透明陰影以外的雜點不處理；先找角色範圍
  let x0 = w, y0 = h, x1 = -1, y1 = -1;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    if (px[(y * w + x) * 4 + 3] < 128) continue;
    if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y;
  }
  if (x1 < 0) return null;
  enrichShading(px, w, h);

  const bw = x1 - x0 + 1;
  const rx = Math.max(5, Math.round(bw * 0.27));
  const ry = Math.max(2, Math.round(rx * 0.3));
  const padTop = Math.max(0, (ry * 2 + 4) - y0);
  const H = h + padTop;
  const out = new Uint8ClampedArray(w * H * 4);
  out.set(px, padTop * w * 4);
  const top = y0 + padTop;
  const cx = Math.round((x0 + x1) / 2);
  const cy = Math.max(ry + 1, top - ry - 3);
  drawHalo(out, w, H, cx, cy, rx, ry, phase);

  const small = document.createElement("canvas");
  small.width = w; small.height = H;
  small.getContext("2d").putImageData(new ImageData(out, w, H), 0, 0);
  const big = document.createElement("canvas");
  big.width = w * s; big.height = H * s;
  const gb = big.getContext("2d");
  gb.imageSmoothingEnabled = false;
  gb.drawImage(small, 0, 0, big.width, big.height);
  return { url: big.toDataURL("image/png"), scale: s, native: [w, h], halo: { rx, ry } };
}

async function processImg(img) {
  if (pending.has(img)) return;
  const src = img.getAttribute("src") || "";
  if (!src || img.dataset.ujigamiDone === src) return;
  if (src.startsWith("data:image/gif")) return; // DNA 圖尚未載入
  pending.add(img);
  try {
    let entry = cache.get(src);
    if (!entry) {
      const im = await loadImg(src);
      const a = renderUjigamiPortrait(im, 0);
      const b = renderUjigamiPortrait(im, 1);
      if (!a) return;
      entry = [a.url, b ? b.url : a.url];
      cache.set(src, entry);
    }
    img.dataset.ujigamiDone = entry[0];
    img.src = entry[0];
    img.dataset.ujigamiDone = entry[0];
    img.classList.add("ujigami-rendered");
    img.style.imageRendering = "pixelated";
    if (!img._ujigamiShimmer) {
      let phase = 0;
      img._ujigamiShimmer = setInterval(() => {
        if (!img.isConnected) { clearInterval(img._ujigamiShimmer); img._ujigamiShimmer = null; return; }
        phase ^= 1;
        img.src = entry[phase];
        img.dataset.ujigamiDone = entry[phase];
      }, 700);
    }
  } catch (e) {
    // 讀不到圖時保留原樣
  } finally {
    pending.delete(img);
  }
}

function scan(node) {
  if (!node || node.nodeType !== 1) return;
  const imgs = [];
  if (node.matches?.(".ujigami-portrait img")) imgs.push(node);
  node.querySelectorAll?.(".ujigami-portrait img").forEach(i => imgs.push(i));
  imgs.forEach(img => { processImg(img); snapIntegerScale(img); });
}

// 顯示尺寸取原生像素的整數倍（放不下時取整數分之一），避免大圖出現大小不一的像素
function snapIntegerScale(img) {
  if (!img.naturalWidth) { img.addEventListener("load", () => snapIntegerScale(img), { once: true }); return; }
  const wrap = img.parentElement;
  if (!wrap) return;
  img.style.width = ""; img.style.height = "";
  const box = Math.min(wrap.clientWidth, wrap.clientHeight);
  if (!box) return;
  const nat = img.naturalWidth;
  const dpr = window.devicePixelRatio || 1;
  let target;
  if (nat <= box) target = Math.floor(box / nat) * nat;
  else {
    return; // 卡片比原生圖小：維持原本大小，交給 pixelated 縮放
  }
  // 對齊裝置像素，避免半像素造成模糊
  target = Math.floor(target * dpr) / dpr;
  if (target > 0) {
    img.style.setProperty("width", target + "px", "important");
    img.style.setProperty("height", (target * img.naturalHeight / nat) + "px", "important");
  }
}

export function startUjigamiArtObserver() {
  scan(document.body);
  const mo = new MutationObserver(muts => {
    for (const m of muts) {
      if (m.type === "attributes") scan(m.target);
      else m.addedNodes.forEach(scan);
    }
  });
  mo.observe(document.body, { childList: true, subtree: true, attributes: true, attributeFilter: ["src"] });
}
