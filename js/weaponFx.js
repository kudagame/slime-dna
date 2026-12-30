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
  if (fx.t >= data.totalTicks) {
    ally.weaponFx = null;
  }
}

export function drawWeaponFxBehind(ctx, ally, actKey, frame, drawSize, isDna = false) {
  const fx = ally?.weaponFx;
  if (!fx || fx.pending || !ally.alive) return;
  const weapon = STATE.weapons[fx.job];
  if (!ready(weapon)) return;
  const { data, sheet } = weapon;

  const entry = data.timeline.find(v => fx.t >= v.from && fx.t <= v.to);
  if (!entry) return;
  const sp = data.sprites[entry.sprite];
  if (!sp) return;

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
