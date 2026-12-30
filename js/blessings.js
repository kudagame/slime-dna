// blessings.js — 初啼恩賜（對照原作「一世の祝福」：只給與該神獸交神所生的那一代，不遺傳）
// 數值皆為小幅；機率為本作自訂（原作確切機率未公開）。

export const BLESSINGS = Object.freeze({
  qinglong:  { id: "qinglong",  beast: "青龍",   name: "蒼龍布雨",   kind: "growth", dim: "xin", el: "wind",  short: "升級時 心・風 成長上升" },
  baihu:     { id: "baihu",     beast: "白虎",   name: "白虎裂金",   kind: "crit",     short: "會心率上升" },
  zhuque:    { id: "zhuque",    beast: "朱雀",   name: "朱雀焚羽",   kind: "burn",     short: "普攻有機率附加【炎】" },
  xuanwu:    { id: "xuanwu",    beast: "玄武",   name: "玄武鎮甲",   kind: "autoguard", short: "被攻擊時有機率自動防禦" },
  qilin:     { id: "qilin",     beast: "麒麟",   name: "麒麟踏春",   kind: "growth", dim: "ti", el: "earth", short: "升級時 體・土 成長上升" },
  fenghuang: { id: "fenghuang", beast: "鳳凰",   name: "鳳凰朝陽",   kind: "evade",    short: "迴避率上升" },
  baize:     { id: "baize",     beast: "白澤",   name: "白澤識鬼",   kind: "captain",  short: "對大將傷害上升" },
  taotie:    { id: "taotie",    beast: "饕餮",   name: "饕餮吞靈",   kind: "drain",    short: "普攻吸取少量體力" },
  qiongqi:   { id: "qiongqi",   beast: "窮奇",   name: "窮奇噬正",   kind: "confuse",  short: "普攻有機率附加【混亂】" },
  hundun:    { id: "hundun",    beast: "混沌",   name: "渾沌無相",   kind: "enemyhit", short: "敵人對自己的命中下降" },
  kyubi:     { id: "kyubi",     beast: "九尾",   name: "九尾狐守り", kind: "sealguard", short: "不會被【封印】" },
  orochi:    { id: "orochi",    beast: "八岐",   name: "八岐荒魂",   kind: "boss",     short: "頭目戰傷害上升" },
  kappa:     { id: "kappa",     beast: "河童",   name: "河童水皿",   kind: "growth", dim: "ti", el: "water", short: "升級時 體・水 成長上升" },
});

// 戰鬥數值（小幅）
export const BLESSING_TUNING = Object.freeze({
  growthMult: 1.25,     // 成長類：該軸每次升級成長 +25%
  critAdd: 0.10,        // 會心率 +10%
  evadeAdd: 0.10,       // 迴避率 +10%
  enemyHitMult: 0.85,   // 敵人對自己的命中 ×0.85（＝多 15% 落空）
  autoGuardChance: 0.20,
  burnChance: 0.25,
  confuseChance: 0.20,
  drainRatio: 0.15,     // 吸取造成傷害的 15%
  captainMult: 1.15,
  bossMult: 1.15,
});

// 出現機率：第 1 次交神 15%，之後每次 +6%，最高 60%；
// 生出帶恩賜的孩子後，該神獸接下來 2 次交神的機率乘 0.3。
export const BLESSING_CHANCE = Object.freeze({ base: 0.15, step: 0.06, max: 0.60, lullFusions: 2, lullMult: 0.3 });

export function blessingChance(prevCount = 0, lull = 0) {
  const c = Math.min(BLESSING_CHANCE.max, BLESSING_CHANCE.base + BLESSING_CHANCE.step * Math.max(0, prevCount));
  return lull > 0 ? c * BLESSING_CHANCE.lullMult : c;
}

export function getBlessingDef(id) {
  return (id && BLESSINGS[id]) || null;
}

/** 取得族人身上的恩賜定義；舊存檔沒有欄位＝沒有恩賜 */
export function memberBlessing(member) {
  const b = member?.blessing;
  if (!b) return null;
  return getBlessingDef(typeof b === "string" ? b : b.id);
}

export function ensureBlessingState(state) {
  if (!state) return state;
  if (!state.blessingLull || typeof state.blessingLull !== "object" || Array.isArray(state.blessingLull)) state.blessingLull = {};
  for (const m of state.members || []) {
    if (!m) continue;
    if (m.blessing && !memberBlessing(m)) m.blessing = null;
    if (m.blessing === undefined) m.blessing = null;
  }
  return state;
}

/**
 * 交神當下決定這個孩子有沒有恩賜。
 * prevCount：這次交神之前，與該神獸交神的次數。
 */
export function rollBlessingForFusion(state, beastId, prevCount = 0, rng = Math.random) {
  if (!state.blessingLull || typeof state.blessingLull !== "object") state.blessingLull = {};
  const def = getBlessingDef(beastId);
  const lull = Math.max(0, Number(state.blessingLull[beastId]) || 0);
  if (!def) {
    if (lull > 0) state.blessingLull[beastId] = lull - 1;
    return null;
  }
  const chance = blessingChance(prevCount, lull);
  if (rng() < chance) {
    state.blessingLull[beastId] = BLESSING_CHANCE.lullFusions;
    return def.id;
  }
  if (lull > 0) state.blessingLull[beastId] = lull - 1;
  return null;
}

export function blessingLabel(member) {
  const d = memberBlessing(member);
  return d ? d.name : "";
}

export function blessingStatusHtml(member, esc = (s) => s) {
  const d = memberBlessing(member);
  if (!d) return "";
  return '<div class="ms-blessing-box"><span class="ms-blessing-tag">初啼恩賜</span><b>' + esc(d.name) + '</b><small>' + esc(d.short) + '・只屬此生，不傳後代</small></div>';
}

export function blessingBirthHtml(child, esc = (s) => s) {
  const d = memberBlessing(child);
  if (!d) return "";
  return '<div class="birth-blessing-banner"><span class="ms-blessing-tag">初啼恩賜</span><b>【' + esc(d.name) + '】</b><span>' + esc(child.name) + ' 受' + esc(d.beast) + '眷顧，' + esc(d.short) + '！此恩只屬此生，不會傳給後代。</span></div>';
}
