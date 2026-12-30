// weaponFx.js — 十職業武器打擊特效（本體圖層後面一層、從史萊姆前端揮出）
const WEAPONS = {
  swordsman: 'swordsman_sword',
  lancer: 'lancer',
  archer: 'archer',
  cannon: 'cannon',
  naginata: 'naginata',
  breaker: 'breaker',
  monk: 'monk',
  dancer: 'dancer',
  onigashira: 'onigashira',
  onmyoshi: 'onmyoshi',
};
const ATTACK_MOTIONS = new Set([
  'lunge_sword', 'lunge_thrust', 'recoil_draw', 'recoil_cannon', 'lunge_sweep',
  'lunge_slam', 'lunge_combo', 'dance_twirl', 'lunge_wild', 'lunge_whip',
]);


// GPT 靜態零件（assets/weapon_fx/gpt_parts/）：拳法、鬼頭用程式做動作，其餘職業仍用各自的 sheet。
const GPT_PART_NAMES = ['fist_front', 'fist_back', 'claw_upper', 'claw_lower'];
const GPT = { parts: {}, dark: {} };

function loadGptParts() {
  for (const n of GPT_PART_NAMES) {
    if (GPT.parts[n]) continue;
    GPT.parts[n] = loadImg('assets/weapon_fx/gpt_parts/' + n + '.png?v=gpt-parts-1');
  }
}

function partReady(n) {
  const im = GPT.parts[n];
  return Boolean(im && im.complete && im.naturalWidth > 0);
}

// 遠側那一拳：同一張圖壓暗，表示在另一隻後面
function darkPart(n) {
  if (GPT.dark[n]) return GPT.dark[n];
  const im = GPT.parts[n];
  const c = document.createElement('canvas');
  c.width = im.naturalWidth;
  c.height = im.naturalHeight;
  const cx = c.getContext('2d');
  cx.imageSmoothingEnabled = false;
  cx.drawImage(im, 0, 0);
  cx.globalCompositeOperation = 'source-atop';
  cx.fillStyle = 'rgba(18, 12, 28, 0.38)';
  cx.fillRect(0, 0, c.width, c.height);
  GPT.dark[n] = c;
  return c;
}

function easeOut(u) { return 1 - (1 - u) * (1 - u); }
function easeIn(u) { return u * u; }

// 一次出拳的伸出量：0 收到 1 完全伸出再收回 0；回傳 null 表示這拳還沒開始或已結束
function punchCurve(u) {
  if (u < 0 || u > 1) return null;
  if (u < 0.32) return easeOut(u / 0.32);
  if (u < 0.55) return 1;
  return 1 - easeIn((u - 0.55) / 0.45);
}

// 拳法：左右兩拳交錯，約 4 拳；第 3 拳用拳背。座標以 64px 史萊姆格為單位，錨點＝史萊姆前端。
const MONK_PUNCHES = [
  { start: 0, dur: 13, far: false, back: false },
  { start: 8, dur: 13, far: true, back: false },
  { start: 16, dur: 13, far: false, back: true },
  { start: 24, dur: 13, far: true, back: false },
];

function drawMonkFistsLayer(ctx, t, ax, ay, k, farOnly) {
  if (!partReady('fist_front') || !partReady('fist_back')) return false;
  const drawFist = (p, ext, alpha) => {
    const name = p.back ? 'fist_back' : 'fist_front';
    const img = p.far ? darkPart(name) : GPT.parts[name];
    const w = img.width || img.naturalWidth;
    const h = img.height || img.naturalHeight;
    // 近側右拳（本體上層）在下、遠側左拳（本體後層，垂直鏡像為左手）往上往後錯開
    const restX = p.far ? -9 : -5;
    const reach = p.far ? 19 : 23;
    const x = ax + (restX + reach * ext) * k;
    const y = ay + (p.far ? -7 : 4) * k + (p.far ? -1 : 1) * ext * k;
    const dw = Math.round(w * k);
    const dh = Math.round(h * k);
    ctx.save();
    ctx.globalAlpha = alpha;
    if (p.far) {
      // 遠側為左手：垂直翻轉使拇指方向符合左手
      ctx.translate(Math.round(x), Math.round(y));
      ctx.scale(1, -1);
      ctx.drawImage(img, 0, Math.round(-dh / 2), dw, dh);
    } else {
      ctx.drawImage(img, Math.round(x), Math.round(y - dh / 2), dw, dh);
    }
    ctx.restore();
  };
  for (const p of MONK_PUNCHES) {
    if (p.far !== farOnly) continue;
    const c = punchCurve((t - p.start) / p.dur);
    if (c === null) continue;
    const u = (t - p.start) / p.dur;
    const alpha = u > 0.85 ? Math.max(0, (1 - u) / 0.15) : 1;
    drawFist(p, c, alpha);
  }
  ctx.globalAlpha = 1;
  return true;
}

// 鬼頭：以 KOF 崔錘山的普通攻擊為範本，快速、竄動的三連擊（總長約 45 tick ≈ 750ms）
//  (1) 小幅前衝＋下爪快速直刺前方
//  (2) 上爪稍微錯開時間、往下斜斬
//  (3) 雙爪舉高，再一起往下交叉撕裂成 X（終結，最重）
// 節奏：起手快、命中瞬間停一下、收招快。
const ONI_TOTAL = 45;
// 命中時刻（tick），battleEngine 的爪痕特效也用這三個時間
export const ONI_HIT_TICKS = [5, 16, 33];

function lerp(a, b, u) { return a + (b - a) * u; }
function clamp01(u) { return Math.max(0, Math.min(1, u)); }
// 快速出手：前段衝出
function snap(u) { u = clamp01(u); return 1 - Math.pow(1 - u, 3); }

function drawClawPiece(ctx, img, x, y, rot, k, alpha, scale = 1) {
  if (alpha <= 0) return;
  const w = img.naturalWidth, h = img.naturalHeight;
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.translate(Math.round(x), Math.round(y));
  ctx.rotate(rot);
  // 以甲片後端中央為支點，爪子朝右伸出
  ctx.drawImage(img, 0, Math.round(-(h * k * scale) / 2), Math.round(w * k * scale), Math.round(h * k * scale));
  ctx.restore();
}

function drawOniClaws(ctx, t, ax, ay, k) {
  if (!partReady('claw_upper') || !partReady('claw_lower')) return false;
  const up = GPT.parts.claw_upper, lo = GPT.parts.claw_lower;
  const X = v => ax + v * k, Y = v => ay + v * k;

  // ---- 第 1 擊：0–12，下爪直刺 ----
  if (t < 13) {
    let ext, alpha = 1;
    if (t < 2) ext = -0.15 * (t / 2);            // 微微後收
    else if (t < 5) ext = lerp(-0.15, 1, snap((t - 2) / 3)); // 快速刺出
    else if (t < 7) ext = 1;                      // 命中停頓
    else ext = lerp(1, 0.1, clamp01((t - 7) / 4)); // 快速收回
    if (t >= 11) alpha = Math.max(0, 1 - (t - 11) / 2);
    const dash = t < 5 ? snap(t / 5) : (t < 8 ? 1 : 1 - clamp01((t - 8) / 4));
    const x = X(-12 + 6 * dash + 22 * ext);
    const y = Y(7);
    drawClawPiece(ctx, lo, x, y, 0.12, k, alpha);
  }

  // ---- 第 2 擊：11–23，上爪往下斜斬 ----
  if (t >= 11 && t < 24) {
    const lt = t - 11;
    let sw, alpha = 1;
    if (lt < 2) sw = 0;
    else if (lt < 5) sw = snap((lt - 2) / 3);
    else if (lt < 7) sw = 1;
    else sw = 1 - clamp01((lt - 7) / 4) * 0.8;
    if (lt < 1) alpha = 0.6;
    if (lt >= 10) alpha = Math.max(0, 1 - (lt - 10) / 2);
    const x = X(-10 + 20 * sw);
    const y = Y(-12 + 18 * sw);
    const rot = lerp(-0.55, 0.45, sw);
    drawClawPiece(ctx, up, x, y, rot, k, alpha);
  }

  // ---- 第 3 擊：23–45，雙爪舉高再一起往下交叉成 X ----
  if (t >= 23) {
    const lt = t - 23;
    let alpha = 1;
    if (lt < 2) alpha = lt / 2 + 0.3;
    if (lt >= 18) alpha = Math.max(0, 1 - (lt - 18) / 4);
    let rise, rake;
    if (lt < 6) { rise = snap(lt / 6); rake = 0; }       // 舉高
    else if (lt < 8) { rise = 1; rake = 0; }              // 頂點稍停
    else if (lt < 10) { rise = 1; rake = snap((lt - 8) / 2); } // 快速下劈
    else if (lt < 13) { rise = 1; rake = 1; }             // 命中停頓
    else { rise = 1 - clamp01((lt - 13) / 6); rake = 1; } // 收回
    // 舉高：雙爪在前方上方，爪尖朝上
    const ux0 = -8 + 6 * rise, uy0 = -4 - 18 * rise, ur0 = -0.2 - 0.7 * rise;
    const lx0 = -8 + 6 * rise, ly0 = 2 - 14 * rise, lr0 = 0.2 + 0.5 * rise;
    // 劈下終點：上爪從左上往右下、下爪從左下往右上，爪刃交叉成 X
    const ux = X(lerp(ux0, 6, rake));
    const uy = Y(lerp(uy0, -18, rake));
    const urot = lerp(ur0, 1.7, rake);
    const lx = X(lerp(lx0, 26, rake));
    const ly = Y(lerp(ly0, 26, rake));
    const lrot = lerp(lr0, -1.3, rake);
    const sc = 1 + 0.12 * rake;
    drawClawPiece(ctx, lo, lx, ly, lrot, k, alpha, sc);
    drawClawPiece(ctx, up, ux, uy, urot, k, alpha, sc);
  }
  ctx.globalAlpha = 1;
  return true;
}

const STATE = { started: false, weapons: {}, styles: {}, version: '' };

function loadImg(src) {
  const im = new Image();
  im.src = src;
  return im;
}

function supported(job) {
  return Object.prototype.hasOwnProperty.call(WEAPONS, job);
}

function loadWeapon(job) {
  if (!supported(job)) return null;
  if (STATE.weapons[job]) return STATE.weapons[job];
  const q = '?v=' + encodeURIComponent((STATE.version || '') + '-ten-classes-1');
  const prefix = 'assets/weapon_fx/' + WEAPONS[job];
  const entry = { data: null, sheet: loadImg(prefix + '_sheet.png' + q) };
  STATE.weapons[job] = entry;
  fetch(prefix + '_frames.json' + q)
    .then(r => (r.ok ? r.json() : null))
    .then(json => { if (json) entry.data = json; })
    .catch(() => { delete STATE.weapons[job]; });
  return entry;
}

function ready(entry) {
  return Boolean(entry && entry.data && entry.sheet.complete && entry.sheet.naturalWidth);
}

export function initWeaponFx(version = '') {
  if (STATE.started) return;
  STATE.started = true;
  STATE.version = version;
  const q = version ? ('?v=' + encodeURIComponent(version)) : '';
  for (const job of Object.keys(WEAPONS)) loadWeapon(job);
  loadGptParts();

  for (const style of ['style1', 'style2']) {
    const dir = 'assets/slime_v8_rig/' + style + '/actions/attack_lunge/layers/';
    const parts = ['body_jelly', 'inner_core', 'eyes', 'mouth'].map(n =>
      loadImg(dir + 'attack_lunge_' + n + '_sheet_64.png' + q)
    );
    const entry = { parts, noAura: null };
    const tryBuild = () => {
      if (entry.noAura) return;
      if (!parts.every(im => im.complete && im.naturalWidth > 0)) return;
      const c = document.createElement('canvas');
      c.width = parts[0].naturalWidth;
      c.height = parts[0].naturalHeight;
      const cx = c.getContext('2d');
      cx.imageSmoothingEnabled = false;
      for (const im of parts) cx.drawImage(im, 0, 0);
      entry.noAura = c;
    };
    for (const im of parts) im.addEventListener('load', tryBuild);
    tryBuild();
    STATE.styles[style] = entry;
  }
}

export function armWeaponFx(ally, motionType) {
  if (!ally) return;
  if (!STATE.started) initWeaponFx();
  if (supported(ally.job) && ATTACK_MOTIONS.has(motionType)) {
    loadWeapon(ally.job);
    ally.weaponFx = { job: ally.job, pending: true, t: 0, lastTick: null, waitTicks: 0 };
  } else if (ally.weaponFx && motionType !== 'recoil') {
    ally.weaponFx = null;
  }
}

export function getWeaponFxSlimeImage(ally, actKey, sheet) {
  if (ally && supported(ally.job) && actKey === 'attack' && ready(STATE.weapons[ally.job])) {
    const style = ally.member?.style === 'style2' ? 'style2' : 'style1';
    const entry = STATE.styles[style];
    if (entry?.noAura) return entry.noAura;
  }
  return sheet.img;
}

export function updateWeaponFx(ally, actKey, frame, tick, isDna = false) {
  const fx = ally?.weaponFx;
  if (!fx) return;
  if (!ally.alive) {
    ally.weaponFx = null;
    return;
  }
  if (fx.lastTick === tick) return;
  fx.lastTick = tick;

  const data = STATE.weapons[fx.job]?.data;
  if (!data) {
    if (!ally.attackAnim) ally.weaponFx = null;
    return;
  }

  if (fx.pending) {
    fx.waitTicks = (fx.waitTicks || 0) + 1;
    const triggerStandard = !isDna && actKey === 'attack' && frame === 2;
    const triggerDna = isDna && actKey === 'attack' && (frame === 2 || fx.waitTicks >= 4);
    const fallback = fx.waitTicks >= 14 && (actKey === 'attack' || actKey === 'skill');
    if (triggerStandard || triggerDna || fallback) {
      fx.pending = false;
      fx.t = 0;
    } else if (!ally.attackAnim) {
      ally.weaponFx = null;
    }
    return;
  }

  fx.t += 1;
  if (fx.t >= (fx.job === 'onigashira' ? ONI_TOTAL : data.totalTicks)) {
    ally.weaponFx = null;
  }
}

export function drawWeaponFxBehind(ctx, ally, actKey, frame, drawSize, isDna = false) {
  const fx = ally?.weaponFx;
  if (!fx || fx.pending || !ally.alive) return;
  const weapon = STATE.weapons[fx.job];
  if (!ready(weapon)) return;
  const { data, sheet } = weapon;

  const style = ally.member?.style === 'style2' ? 'style2' : 'style1';
  let anchor;
  if (isDna) {
    anchor = data.anchors.dna_default || [51, 39];
  } else if (actKey === 'attack') {
    const arr = data.anchors.attack_lunge;
    anchor = arr[frame % arr.length];
  } else {
    const arr = data.anchors.idle_breathe[style] || data.anchors.idle_breathe.style1;
    anchor = arr[frame % arr.length];
  }

  if (fx.job === 'monk' || fx.job === 'onigashira') {
    const k0 = drawSize / 64;
    const ax = -drawSize / 2 + anchor[0] * k0;
    const ay = -drawSize / 2 + anchor[1] * k0;
    ctx.save();
    ctx.imageSmoothingEnabled = false;
    const drawn = fx.job === 'monk'
      ? drawMonkFistsLayer(ctx, fx.t, ax, ay, k0, true)
      : drawOniClaws(ctx, fx.t, ax, ay, k0);
    ctx.restore();
    if (drawn) return;
  }

  const entry = data.timeline.find(v => fx.t >= v.from && fx.t <= v.to);
  if (!entry) return;
  const sp = data.sprites[entry.sprite];
  if (!sp) return;


  const k = drawSize / 64;
  ctx.save();
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(
    sheet,
    sp.x, sp.y, sp.w, sp.h,
    -drawSize / 2 + (anchor[0] + sp.offset[0]) * k,
    -drawSize / 2 + (anchor[1] + sp.offset[1]) * k,
    sp.w * k,
    sp.h * k
  );
  ctx.restore();
}

// 繪製必須在本體圖層上方的近側武器（例如拳法家的近側右手拳套）
export function drawWeaponFxFront(ctx, ally, actKey, frame, drawSize, isDna = false) {
  const fx = ally?.weaponFx;
  if (!fx || fx.pending || !ally.alive || fx.job !== 'monk') return;
  const weapon = STATE.weapons[fx.job];
  if (!ready(weapon)) return;
  const { data } = weapon;
  const style = ally.member?.style === 'style2' ? 'style2' : 'style1';
  let anchor;
  if (isDna) {
    anchor = data.anchors.dna_default || [51, 39];
  } else if (actKey === 'attack') {
    const arr = data.anchors.attack_lunge;
    anchor = arr[frame % arr.length];
  } else {
    const arr = data.anchors.idle_breathe[style] || data.anchors.idle_breathe.style1;
    anchor = arr[frame % arr.length];
  }
  const k0 = drawSize / 64;
  const ax = -drawSize / 2 + anchor[0] * k0;
  const ay = -drawSize / 2 + anchor[1] * k0;
  ctx.save();
  ctx.imageSmoothingEnabled = false;
  drawMonkFistsLayer(ctx, fx.t, ax, ay, k0, false);
  ctx.restore();
}
