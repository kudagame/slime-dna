// weaponFx.js — 職業武器打擊特效（本體圖層後面一層、從史萊姆前端揮出）
// 目前僅啟用劍士（swordsman）；其他職業暫保留既有藍色月牙。

const STATE = {
  started: false,
  ready: false,
  data: null,
  sheet: null,
  styles: {},
};

function loadImg(src) {
  const im = new Image();
  im.src = src;
  return im;
}

export function initWeaponFx(version = '') {
  if (STATE.started) return;
  STATE.started = true;
  const q = version ? ('?v=' + encodeURIComponent(version)) : '';

  STATE.sheet = loadImg('assets/weapon_fx/swordsman_sword_sheet.png' + q);
  fetch('assets/weapon_fx/swordsman_sword_frames.json' + q)
    .then(r => (r.ok ? r.json() : null))
    .then(json => {
      if (json) {
        STATE.data = json;
        STATE.ready = true;
      }
    })
    .catch(() => {});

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
  if (ally.job === 'swordsman' && motionType === 'lunge_sword') {
    ally.weaponFx = { pending: true, t: 0, lastTick: null, waitTicks: 0 };
  } else if (ally.weaponFx && motionType !== 'recoil') {
    ally.weaponFx = null;
  }
}

export function getWeaponFxSlimeImage(ally, actKey, sheet) {
  if (ally && ally.job === 'swordsman' && actKey === 'attack') {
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

  const data = STATE.data;
  if (!data) return;

  if (fx.pending) {
    fx.waitTicks = (fx.waitTicks || 0) + 1;
    const triggerStandard = !isDna && actKey === 'attack' && frame === 2;
    const triggerDna = isDna && actKey === 'attack' && (frame === 2 || fx.waitTicks >= 4);
    if (triggerStandard || triggerDna) {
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
  const data = STATE.data;
  const sheet = STATE.sheet;
  if (!fx || fx.pending || !ally.alive || !data || !sheet || !sheet.complete || !sheet.naturalWidth) return;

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
