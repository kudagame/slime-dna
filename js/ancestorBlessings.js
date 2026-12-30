// ancestorBlessings.js — 氏神消散後遺留的祝福魔素：全族永久、線性累加，無上限、不遞減
const DIMS = ["xin", "ji", "ti"];
const ELS = ["fire", "water", "wind", "earth"];
const D = { xin: "心", ji: "技", ti: "體" };
const E = { fire: "火", water: "水", wind: "風", earth: "土" };

// 單一祝福的最高項與次高項，單位為百分比
export const ANCESTOR_BLESSING_TUNING = Object.freeze({ primaryPct: 0.20, secondaryPct: 0.10, halfValue: 60 });

// 專案內同一模組可能以不同版本參數載入，因此共用在 globalThis
const CTX = Symbol.for("slime-dna.ancestorBlessingContext");

export function bindAncestorBlessingState(state) {
  globalThis[CTX] = state || null;
}

const num = v => Number.isFinite(Number(v)) ? Number(v) : 0;

export function memberOwnAxes(m) {
  if (!m) return null;
  const out = {};
  if (m.geneA && m.geneB) {
    for (const d of DIMS) {
      out[d] = {};
      for (const e of ELS) {
        const a = m.geneA?.[d]?.[e] ?? 10;
        const b = m.geneB?.[d]?.[e] ?? 10;
        const pot = Math.max(6, Math.round(Math.max(a, b) * 0.65 + Math.min(a, b) * 0.35));
        out[d][e] = Math.max(5, pot + num(m.growthBonus?.[d]?.[e]));
      }
    }
    return out;
  }
  if (m.stats?.raw) {
    for (const d of DIMS) {
      out[d] = {};
      for (const e of ELS) out[d][e] = num(m.stats.raw?.[d]?.[e]);
    }
    return out;
  }
  return null;
}

function ancestorAxes(u, state) {
  if (u?.sourceAxes) return u.sourceAxes;
  const src = [...(state?.members || []), ...(state?.deceasedLineage || [])].find(m => m && m.id === u?.sourceMemberId);
  const own = memberOwnAxes(src);
  if (own) return own;
  // 舊存檔：氏神只存了交神用基因（約為生前素質的 65%）
  const out = {};
  for (const d of DIMS) {
    out[d] = {};
    for (const e of ELS) out[d][e] = Math.round(num(u?.genes?.[d]?.[e] ?? 10) / 0.65);
  }
  return out;
}

export function createAncestorBlessing(u, state) {
  const axes = ancestorAxes(u, state);
  const list = [];
  for (const d of DIMS) for (const e of ELS) list.push({ dim: d, el: e, value: Math.max(0, num(axes?.[d]?.[e])), order: list.length });
  list.sort((a, b) => b.value - a.value || a.order - b.order);
  const { primaryPct, secondaryPct, halfValue } = ANCESTOR_BLESSING_TUNING;
  return {
    axes: list.slice(0, 2).map((a, i) => {
      const scale = i === 0 ? primaryPct : secondaryPct;
      const pct = Math.round(scale * a.value / (a.value + halfValue) * 1000) / 1000;
      return { dim: a.dim, el: a.el, value: a.value, pct };
    }),
  };
}

function validBlessing(b) {
  return b && Array.isArray(b.axes) && b.axes.every(a => a && DIMS.includes(a.dim) && ELS.includes(a.el) && Number.isFinite(a.pct) && a.pct >= 0);
}

export function ancestorBlessingOf(u, state) {
  return validBlessing(u?.ancestorBlessing) ? u.ancestorBlessing : createAncestorBlessing(u, state);
}

export function ensureAncestorBlessings(state) {
  if (!state) return state;
  const honored = Array.isArray(state.ujigamiHonored) ? state.ujigamiHonored.filter(Boolean) : [];
  if (state !== undefined && Array.isArray(state.ujigamiHonored)) state.ujigamiHonored = honored;
  for (const u of honored) {
    if (!validBlessing(u.ancestorBlessing)) u.ancestorBlessing = createAncestorBlessing(u, state);
  }
  return state;
}

export function ancestorBlessingTotals(state = globalThis[CTX]) {
  const honored = Array.isArray(state?.ujigamiHonored) ? state.ujigamiHonored.filter(Boolean) : [];
  const axes = {};
  for (const d of DIMS) {
    axes[d] = {};
    for (const e of ELS) axes[d][e] = 0;
  }
  for (const u of honored) {
    for (const a of ancestorBlessingOf(u, state).axes) axes[a.dim][a.el] += a.pct;
  }
  return { count: honored.length, axes };
}

const fmt = p => (Math.round(p * 1000) / 1000).toString();
const label = (d, e, p) => D[d] + "・" + E[e] + " +" + fmt(p) + "%";

export function formatAncestorBlessing(b) {
  return (b?.axes || []).map(a => label(a.dim, a.el, a.pct)).join("｜");
}

export function formatAncestorBlessingTotals(state = globalThis[CTX]) {
  const t = ancestorBlessingTotals(state);
  const parts = [];
  for (const d of DIMS) for (const e of ELS) if (t.axes[d][e] > 0) parts.push(label(d, e, t.axes[d][e]));
  return parts.join("｜");
}

export function ancestorBlessingTotalHtml(state = globalThis[CTX]) {
  if (!Array.isArray(state?.ujigamiHonored) || !state.ujigamiHonored.length) return "";
  return '<div class="ancestor-blessing-total" style="margin:6px 8px;padding:6px 9px;border:1px dashed #c8a85e;border-radius:6px;background:rgba(255,247,220,0.9);font-size:12px;line-height:1.55;color:#6f4b1d">' +
    '<b>全族祝福魔素（' + state.ujigamiHonored.length + ' 位先祖）</b> ' + formatAncestorBlessingTotals(state) + '</div>';
}

/** 將全族祝福套用到戰鬥能力；precise=true 時保留小數，讓細微加成在戰鬥中仍然有效 */
export function applyAncestorBlessings(member, total, precise = false) {
  const state = globalThis[CTX];
  if (!member || !state || !Array.isArray(state.ujigamiHonored) || !state.ujigamiHonored.length) return total;
  const raw = member.stats?.raw || memberOwnAxes(member);
  if (!raw) return total;
  const { axes } = ancestorBlessingTotals(state);
  const x = (d, e) => num(raw?.[d]?.[e]) * axes[d][e] / 100;
  const delta = {
    maxHp: x("ti", "earth") * 2.2 + x("ti", "water") * 1.4 + x("ti", "fire") * 0.6,
    maxMp: x("ji", "water") * 1.5 + x("xin", "water") * 1.1 + x("xin", "wind") * 0.5,
    atk: x("ti", "fire") * 1.5 + x("ji", "fire") * 0.8 + x("xin", "fire") * 0.3,
    def: x("ti", "earth") * 1.3 + x("ti", "water") * 0.7 + x("xin", "earth") * 0.4,
    mag: (x("ji", "fire") + x("ji", "water") + x("ji", "wind") + x("ji", "earth")) * 0.42 + (x("xin", "fire") + x("xin", "water")) * 0.32,
    spd: x("ti", "wind") * 1.4 + x("ji", "wind") * 0.9 + x("xin", "wind") * 0.3,
  };
  const out = { ...total };
  for (const k of Object.keys(delta)) {
    if (!Number.isFinite(out[k])) continue;
    if (precise && k !== "maxHp" && k !== "maxMp") out[k] = Math.round((out[k] + delta[k]) * 1000) / 1000;
    else out[k] = out[k] + Math.round(delta[k]);
  }
  return out;
}
