import { getMemberDNA, getDNATrait, getBeastArtId, tierForDepth } from "./beastAvailability.js?v=0.7.26";
import { APP_VERSION } from "./dataLoader.js?v=0.7.26";

let indexPromise = null;
let indexData = null;
const atlases = new Map();
const frameCache = new Map();
const portraitCache = new Map();
const cropCache = new Map();
const portraitTokens = new Map();
const tokenByKey = new Map();
let tokenSeq = 0;
const PLACEHOLDER = "data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///ywAAAAAAQABAAACAUwAOw==";

const ACTION_MAP = {
  idle: "idle_breathe",
  attack: "attack_lunge",
  skill: "cast_skill",
  hit: "hit_recoil",
  victory: "victory_cheer",
  dying: "low_hp_dying",
  ko_defeated: "ko_defeated",
  defend: "defend_guard",
  retreat: "retreat_turn",
  dying_elder: "dying_elder",
  move: "move_hop",
};
ACTION_MAP.attack = "dash_attack";

function json(url) {
  return fetch(url + "?v=" + APP_VERSION).then(r => {
    if (!r.ok) throw new Error("DNA asset " + url + " " + r.status);
    return r.json();
  });
}

function artForTrait(id) {
  const t = getDNATrait(id);
  return t ? getBeastArtId(t.beastId) : null;
}

function dnaKey(d) {
  return [d.primary, d.tier || tierForDepth(d.depth || 0.6), ...Object.values(d.dominant || {}).sort()].join("|");
}

function ensureIndex() {
  return indexPromise || (indexPromise = json("assets/dna_traits/index.json").then(d => (indexData = d)));
}

function loadAtlas(art) {
  if (!atlases.has(art)) {
    const entry = { ready: false, error: false, meta: null, img: null, promise: null };
    entry.promise = Promise.all([
      ensureIndex(),
      json("assets/dna_traits/" + art + ".json"),
    ]).then(([idx, meta]) => new Promise((resolve, reject) => {
      const img = new Image();
      img.onload = () => {
        entry.meta = meta; entry.img = img; entry.ready = true;
        resolve(entry);
      };
      img.onerror = () => reject(new Error("DNA atlas " + meta.atlas));
      img.src = meta.atlas + "?v=" + APP_VERSION;
    })).catch(err => {
      entry.error = true;
      console.warn(err);
      return null;
    });
    atlases.set(art, entry);
  }
  return atlases.get(art);
}

// 整張完成稿型的神獸（例如九尾）：每個濃度、每個視角都是核准的完整精靈，不拆特徵圖層。
const COMPOSED_ACTION = {
  idle_breathe: "idle", move_hop: "hop", dash_attack: "attack", cast_skill: "cast",
  hit_recoil: "hurt", ko_defeated: "ko", low_hp_dying: "hurt", dying_elder: "idle",
  defend_guard: "idle", retreat_turn: "idle", victory_cheer: "hop",
};

function composedFrame(d, entry, action, frame, view) {
  const meta = entry.meta;
  const tier = ["faint", "medium", "strong"].includes(d.tier) ? d.tier : tierForDepth(d.depth || 0.6);
  const act = resolveAction(action);
  const img = entry.img;
  const views = meta.views;
  const v = (view && view !== "front" && views[view]) ? views[view] : views.front;
  const set = v[tier] || v.strong || v.medium || v.faint;
  let name = COMPOSED_ACTION[act] || "idle";
  if (!set[name]) name = "idle";
  const anim = set[name];
  const seq = anim.seq;
  let n;
  const f = Math.floor(frame) || 0;
  if (name === "idle" && anim.blink && anim.blink.length) {
    // 每兩個待機循環眨一次眼
    const period = seq.length * 2 + anim.blink.length;
    const k = ((f % period) + period) % period;
    n = k < seq.length * 2 ? seq[k % seq.length] : anim.blink[k - seq.length * 2];
  } else {
    n = seq[((f % seq.length) + seq.length) % seq.length];
  }
  const [x, y, w, h, dx, dy] = meta.frames[n];
  const [ax, ay] = v.anchor;
  const c = document.createElement("canvas");
  c.width = meta.canvas[0];
  c.height = meta.canvas[1];
  const ctx = c.getContext("2d");
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(img, x, y, w, h, ax + dx, ay + dy, w, h);
  c.dnaAnchorX = ax;
  c.dnaGroundY = ay;
  c.dnaDrawScale = meta.drawScale || 1;
  return c;
}

function neededArts(d) {
  const set = new Set([getBeastArtId(d.primary)]);
  for (const id of Object.values(d.dominant || {})) {
    const a = artForTrait(id);
    if (a) set.add(a);
  }
  set.delete(null);
  return [...set];
}

export function loadDNA(d) {
  return Promise.all(neededArts(d).map(a => loadAtlas(a).promise));
}

function limitedSet(map, key, value, limit) {
  if (map.size >= limit) map.delete(map.keys().next().value);
  map.set(key, value);
  return value;
}

function resolveAction(action) {
  if (indexData?.actions?.[action]) return action;
  return ACTION_MAP[action] || "idle_breathe";
}

// view 由呼叫端明確指定："battle" 用戰鬥朝右視角，"back" 用背面；沒有背面的神獸沿用正面。
function rawDNAFrame(d, action = "idle", frame = 0, view = "front") {
  if (!d) return null;
  const arts = neededArts(d);
  const entries = arts.map(loadAtlas);
  if (!indexData || entries.some(e => !e.ready)) return null;
  const primaryEntry = loadAtlas(getBeastArtId(d.primary));
  if (primaryEntry.meta?.composed) {
    const key = "C|" + view + "|" + dnaKey(d) + "#" + resolveAction(action) + "#" + Math.floor(frame);
    if (frameCache.has(key)) return frameCache.get(key);
    return limitedSet(frameCache, key, composedFrame(d, primaryEntry, action, frame, view), 240);
  }
  const act = resolveAction(action);
  const info = indexData.actions[act] || indexData.actions.idle_breathe;
  const fi = info.start + (((Math.floor(frame) % info.frames) + info.frames) % info.frames);
  // 分層神獸的側面：view 為 battle（戰鬥、迷宮左右走）時優先用 層名@battle 側面層；沒有側面層的特徵沿用正面層。側面層存在但該幀為 -1 代表側面看不到，就不畫。
  const wantSide = Boolean(view && view !== "front" && view !== "back");
  const tier = ["faint", "medium", "strong"].includes(d.tier) ? d.tier : tierForDepth(d.depth || 0.6);
  const primary = loadAtlas(getBeastArtId(d.primary));
  // 背面：主要神獸有 層名@back 時使用；其他神獸維持正面。
  const wantBack = view === "back" && Boolean(primary.meta.layers[tier + ":body@back"]);
  const key = dnaKey(d) + "#" + fi + (wantSide ? "#side" : wantBack ? "#back" : "");
  if (frameCache.has(key)) return frameCache.get(key);
  const suffix = wantSide ? "@battle" : wantBack ? "@back" : "";

  const dom = d.dominant || {};
  const layers = [];
  const pick = (atlas, name) => {
    const L = atlas.meta.layers;
    if (suffix && L[name + suffix]) return L[name + suffix];
    return L[name];
  };
  let body = pick(primary, tier + ":body");
  if (dom.texture && artForTrait(dom.texture) === getBeastArtId(d.primary)) {
    // 側面本體已把鱗紋畫進去：有側面本體時，側面不再改用正面的紋理層。
    const sideBody = wantSide && primary.meta.layers[tier + ":body@battle"];
    body = sideBody || pick(primary, tier + ":" + dom.texture) || body;
  }
  if (body) layers.push({ layer: body, atlas: primary });
  for (const [slot, id] of Object.entries(dom)) {
    if (slot === "texture") continue;
    const art = artForTrait(id);
    if (!art) continue;
    if (wantBack) {
      const traitSlot = getDNATrait(id)?.slot || slot;
      if (["eyes_face", "eye_style", "mouth_style", "special_gear"].includes(traitSlot)) continue;
    }
    const atlas = loadAtlas(art);
    for (const side of ["back", "front"]) {
      const layer = pick(atlas, tier + ":" + id + ":" + side);
      if (layer) layers.push({ layer, atlas });
    }
  }
  layers.sort((a, b) => a.layer.z - b.layer.z);

  // 側面動作可能超出原本 112×80：擴大畫布並同步移動錨點，身體位置與大小不變。
  let padL = 0, padT = 0, padR = 0, padB = 0;
  if (wantSide || wantBack) {
    for (const { layer, atlas } of layers) {
      const pad = wantBack ? atlas.meta.backPadding : atlas.meta.sidePadding;
      if (pad && primary.meta.layers[tier + ":body" + suffix]) {
        padL = Math.max(padL, pad.left || 0);
        padT = Math.max(padT, pad.top || 0);
        padR = Math.max(padR, pad.right || 0);
        padB = Math.max(padB, pad.bottom || 0);
      }
      const n = layer.f[fi];
      if (n === undefined || n < 0) continue;
      const [, , w, h, dx, dy] = atlas.meta.frames[n];
      padL = Math.max(padL, -dx);
      padT = Math.max(padT, -dy);
      padR = Math.max(padR, dx + w - indexData.width);
      padB = Math.max(padB, dy + h - indexData.height);
    }
  }
  const c = document.createElement("canvas");
  c.width = indexData.width + padL + padR;
  c.height = indexData.height + padT + padB;
  if (padL || padT || padR || padB) {
    c.dnaAnchorX = indexData.anchorX + padL;
    c.dnaGroundY = indexData.groundY + padT;
  }
  const ctx = c.getContext("2d");
  ctx.imageSmoothingEnabled = false;
  for (const { layer, atlas } of layers) {
    const n = layer.f[fi];
    if (n === undefined || n < 0) continue;
    const [x, y, w, h, dx, dy] = atlas.meta.frames[n];
    ctx.drawImage(atlas.img, x, y, w, h, dx + padL, dy + padT, w, h);
  }
  return limitedSet(frameCache, key, c, 160);
}

const silhouetteCache = new Map();

// 依玩家看到的整體輪廓（本體＋特徵）縮到普通史萊姆的大小。
// 蛇頭、尾巴、翅膀等大特徵最多放大 12%；同一視角的所有動作共用固定比例，避免動畫跳動。
function silhouetteScale(d, view, fallback) {
  const key = dnaKey(d) + "|" + view;
  if (silhouetteCache.has(key)) return silhouetteCache.get(key);
  const first = rawDNAFrame(d, "idle", 0, view) || fallback;
  const primary = loadAtlas(getBeastArtId(d.primary));
  let count = indexData?.actions?.idle_breathe?.frames || 6;
  if (primary.meta?.composed) {
    const views = primary.meta.views;
    const v = (view && view !== "front" && views[view]) ? views[view] : views.front;
    const tier = ["faint", "medium", "strong"].includes(d.tier) ? d.tier : tierForDepth(d.depth || 0.6);
    const set = v[tier] || v.strong || v.medium || v.faint;
    count = set?.idle?.seq?.length || 1;
  }
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (let f = 0; f < count; f++) {
    const c = f === 0 ? first : rawDNAFrame(d, "idle", f, view);
    if (!c) continue;
    const px = c.getContext("2d").getImageData(0, 0, c.width, c.height).data;
    for (let y = 0; y < c.height; y++) {
      for (let x = 0; x < c.width; x++) {
        // 忽略烘焙在腳下的半透明陰影
        if (px[(y * c.width + x) * 4 + 3] < 128) continue;
        if (x < x0) x0 = x;
        if (x > x1) x1 = x;
        if (y < y0) y0 = y;
        if (y > y1) y1 = y;
      }
    }
  }
  let factor = 1;
  if (x1 >= x0 && y1 >= y0) {
    const ground = first.dnaGroundY ?? indexData?.groundY ?? 67;
    const k = (42 / 48) * (first.dnaDrawScale || 1);
    const w = (x1 - x0 + 1) * k;
    const h = (Math.max(ground, y0 + 1) - y0) * k;
    const extent = Math.max(w / 42, h / 28.5);
    const allowance = extent > 1.25 ? 1.12 : 1.0;
    factor = Math.min(1, allowance / extent);
  }
  return limitedSet(silhouetteCache, key, factor, 300);
}

// view 由呼叫端明確指定："battle" 用戰鬥朝右視角，"back" 用背面；沒有背面的神獸沿用正面。
export function getDNAFrame(d, action = "idle", frame = 0, view = "front") {
  const c = rawDNAFrame(d, action, frame, view);
  if (c && c.dnaSilhouetteScale == null) c.dnaSilhouetteScale = silhouetteScale(d, view, c);
  return c;
}

export function dnaFrameCount(action, d = null) {
  if (!indexData) return 1;
  // 呼叫端傳入族人 DNA 時，回傳該神獸自己的循環長度。
  if (d) {
    const art = getBeastArtId(d.primary);
    const e = art && atlases.get(art);
    if (e?.ready && e.meta?.composed) {
      const tier = ["faint", "medium", "strong"].includes(d.tier) ? d.tier : tierForDepth(d.depth || 0.6);
      const set = (e.meta.views.battle || e.meta.views.front)[tier];
      const name = COMPOSED_ACTION[resolveAction(action)] || "idle";
      const anim = set?.[name] || set?.idle;
      if (anim) return anim.seq.length;
    }
  }
  return indexData.actions[resolveAction(action)]?.frames || 1;
}

function portraitCanvas(d, frame = 0) {
  const first = getDNAFrame(d, "idle", 0);
  const src = getDNAFrame(d, "idle", frame);
  if (!first || !src) return null;
  const key = dnaKey(d);
  let crop = cropCache.get(key);
  if (!crop) {
    const pixels = first.getContext("2d").getImageData(0, 0, first.width, first.height).data;
    let minX = first.width, minY = first.height, maxX = -1, maxY = -1;
    for (let f = 0; f < dnaFrameCount("idle", d); f++) {
      const im = getDNAFrame(d, "idle", f);
      const px = f === 0 ? pixels : im.getContext("2d").getImageData(0, 0, im.width, im.height).data;
      for (let y = 0; y < im.height; y++) for (let x = 0; x < im.width; x++) {
        if (px[(y * im.width + x) * 4 + 3] > 20) {
          if (x < minX) minX = x;
          if (x > maxX) maxX = x;
          if (y < minY) minY = y;
          if (y > maxY) maxY = y;
        }
      }
    }
    if (maxX < 0) { minX = 0; minY = 0; maxX = first.width - 1; maxY = first.height - 1; }
    const size = Math.max(64, maxX - minX + 1, maxY - minY + 1) + 8;
    crop = { x: Math.round((minX + maxX + 1) / 2 - size / 2), y: maxY + 4 - size, size };
    limitedSet(cropCache, key, crop, 120);
  }
  const c = document.createElement("canvas");
  c.width = crop.size; c.height = crop.size;
  const ctx = c.getContext("2d");
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(src, -crop.x, -crop.y);
  return c;
}

export async function loadDNAPortraitCanvas(member) {
  const d = getMemberDNA(member);
  if (!d) return null;
  await loadDNA(d);
  return portraitCanvas(d, 0);
}

function portraitURL(d, frame) {
  const key = dnaKey(d) + "#" + frame;
  if (portraitCache.has(key)) return portraitCache.get(key);
  const c = portraitCanvas(d, frame);
  if (!c) return null;
  return limitedSet(portraitCache, key, c.toDataURL("image/png"), 240);
}

export function dnaImageSrc(d, fallback) {
  if (!d) return fallback;
  const key = dnaKey(d);
  let token = tokenByKey.get(key);
  if (!token) {
    token = "d" + (++tokenSeq);
    tokenByKey.set(key, token);
    portraitTokens.set(token, d);
  }
  return PLACEHOLDER + "#dna=" + token;
}

export function memberSlimeSrc(member, fallback) {
  const d = getMemberDNA(member);
  return d ? dnaImageSrc(d, fallback) : fallback;
}

function updateImage(img, frame, initial = false) {
  const token = img.dataset.dnaArt;
  const d = token && portraitTokens.get(token);
  if (!d) return;
  const url = portraitURL(d, frame);
  if (url && img.getAttribute("src") !== url) img.setAttribute("src", url);
  if (!url && initial) {
    loadDNA(d).then(() => {
      if (img.dataset.dnaArt === token) updateImage(img, 0);
    });
  }
}

function scanImage(img) {
  const src = img.getAttribute("src") || "";
  const at = src.indexOf("#dna=");
  if (at < 0) return;
  img.dataset.dnaArt = src.slice(at + 5);
  img.style.imageRendering = "pixelated";
  updateImage(img, 0, true);
}

function scanNode(node) {
  if (node.nodeType !== 1) return;
  if (node.tagName === "IMG") scanImage(node);
  if (node.querySelectorAll) node.querySelectorAll("img").forEach(scanImage);
}

let observerStarted = false;
export function startDNAImageObserver() {
  if (observerStarted) return;
  observerStarted = true;
  const ob = new MutationObserver(records => {
    for (const r of records) {
      if (r.type === "attributes") scanNode(r.target);
      else r.addedNodes.forEach(scanNode);
    }
  });
  ob.observe(document.documentElement, { childList: true, subtree: true, attributes: true, attributeFilter: ["src"] });
  scanNode(document.documentElement);
  let tick = 0;
  setInterval(() => {
    if (document.hidden) return;
    tick = (tick + 1) % 6;
    document.querySelectorAll("img[data-dna-art]").forEach(img => {
      if (img.offsetParent !== null) updateImage(img, tick);
    });
  }, 200);
}

// 以原有 64px 史萊姆的整體大小與腳底為基準繪製 DNA 精靈。
export function drawDNAAligned(ctx, canvas, originalSize, mirrorAroundBody = true) {
  const bodyRatio = 42 / 48;
  const scale = originalSize / 64 * bodyRatio * (canvas.dnaDrawScale || 1) * (canvas.dnaSilhouetteScale || 1);
  const originalBottom = -originalSize / 2 + originalSize * (56 / 64);
  const anchorX = canvas.dnaAnchorX ?? indexData?.anchorX ?? 55.5;
  const groundY = canvas.dnaGroundY ?? indexData?.groundY ?? 67;
  ctx.drawImage(canvas,
    -anchorX * scale,
    originalBottom - groundY * scale,
    canvas.width * scale,
    canvas.height * scale);
}
