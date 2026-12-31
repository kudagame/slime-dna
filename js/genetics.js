import { memberOwnAxes } from "./ancestorBlessings.js?v=0.7.27";
import { rollDNAVisual, dnaTraitLabel } from "./beastAvailability.js?v=0.7.27";
// genetics.js — v0.5.0 史萊姆×神獸 12 軸心技體雙鏈 DNA、戰勝點升級(不再自動學術)、卷物翌月習得、0~1月齡親代訓練與奧義繼承、神自身成長
import { SPELLS_CATALOG, getSpellByScrollId } from "./gameSystems.js?v=0.7.27";
import { memberBlessing, BLESSING_TUNING } from "./blessings.js?v=0.7.27";

export const DIMS = ["xin", "ji", "ti"];
export const ELS = ["fire", "water", "wind", "earth"];
export const DIM_LABELS = { xin: "心", ji: "技", ti: "體" };
export const EL_LABELS = { fire: "火", water: "水", wind: "風", earth: "土" };

export function getTribeName(style) { return style === "style1" ? "蠻族" : "靈族"; }

const PERSONALITIES = [
  { id: "bold", label: "熱血突擊", desc: "進言多傾向強攻與直取大將" },
  { id: "calm", label: "沉著冷靜", desc: "進言重視防禦與回復續航" },
  { id: "swift", label: "迅捷先驅", desc: "偏好搶攻先機與合體詠唱" },
  { id: "guardian", label: "守護本心", desc: "常主動掩護血量較低的族人" },
];

const CHILD_NAMES = [
  "櫻丸", "澄流", "炎核", "朔月", "翡翠", "蒼刃", "琥珀", "霜華",
  "朱音", "雷鳴", "白露", "星砂", "紅蓮", "雪舞", "金烏", "青嵐",
  "紫電", "琉璃", "朝陽", "暮雲", "翠風", "玄武丸", "白虎丸", "鳳雛",
];

// 保留名稱相容，指向完整 16 術表
export const LEARNABLE_SPELLS = SPELLS_CATALOG;

export function nextExpForLevel(lv = 1) {
  return Math.round(35 + Math.pow(Math.max(1, lv), 1.38) * 28);
}

export function makeEmptyGrowthBonus() {
  const g = { maxHp: 0, maxMp: 0 };
  for (const d of DIMS) {
    g[d] = {};
    for (const e of ELS) g[d][e] = 0;
  }
  return g;
}

export function ensureMemberGrowthFields(member) {
  if (!member) return member;
  if (typeof member.level !== "number" || member.level < 1) member.level = 1;
  if (typeof member.exp !== "number" || member.exp < 0) member.exp = 0;
  if (typeof member.nextExp !== "number" || member.nextExp < 20) member.nextExp = nextExpForLevel(member.level);
  if (!member.growthBonus) {
    member.growthBonus = makeEmptyGrowthBonus();
  } else {
    if (typeof member.growthBonus.maxHp !== "number") member.growthBonus.maxHp = 0;
    if (typeof member.growthBonus.maxMp !== "number") member.growthBonus.maxMp = 0;
    for (const d of DIMS) {
      if (!member.growthBonus[d]) member.growthBonus[d] = {};
      for (const e of ELS) {
        if (typeof member.growthBonus[d][e] !== "number") member.growthBonus[d][e] = 0;
      }
    }
  }
  if (!Array.isArray(member.learnedSpells)) member.learnedSpells = [];
  return member;
}

export function makeDefaultGenes(base = 12) {
  const g = {};
  for (const d of DIMS) {
    g[d] = {};
    for (const e of ELS) {
      g[d][e] = Math.round(base + (Math.random() * 6 - 3));
    }
  }
  return g;
}

export function computePotential(geneA, geneB) {
  const pot = {};
  for (const d of DIMS) {
    pot[d] = {};
    for (const e of ELS) {
      const a = geneA?.[d]?.[e] ?? 10;
      const b = geneB?.[d]?.[e] ?? 10;
      const hi = Math.max(a, b);
      const lo = Math.min(a, b);
      pot[d][e] = Math.max(6, Math.round(hi * 0.65 + lo * 0.35));
    }
  }
  return pot;
}

export function getAgePhase(member) {
  const lifespan = member?.lifespanMonths ?? 20;
  const age = member?.ageMonths ?? 4;
  const remain = lifespan - age;
  if (age <= 1) return { id: "infant", label: "幼年訓育", mult: 0.55, growthRate: 1.25, danger: false };
  if (age <= 5) return { id: "youth", label: "初生之芽", mult: 0.85, growthRate: 1.18, danger: false };
  if (remain <= 2) return { id: "decline", label: "殘櫻凋零", mult: 0.88, growthRate: 0.55, danger: true };
  return { id: "prime", label: "櫻滿開", mult: 1.0, growthRate: 1.0, danger: false };
}

export function computeMemberStats(member, town = { weapon: 1, armor: 1 }) {
  ensureMemberGrowthFields(member);
  const pot = computePotential(member?.geneA, member?.geneB);
  const phase = getAgePhase(member);
  const m = phase.mult;
  const gb = member?.growthBonus || makeEmptyGrowthBonus();
  const s = {};
  for (const d of DIMS) {
    s[d] = {};
    for (const e of ELS) {
      s[d][e] = Math.max(5, Math.round(pot[d][e] * m) + (gb[d]?.[e] || 0));
    }
  }
  const weaponAtk = ((town?.weapon || 1) - 1) * 3;
  const armorDef = ((town?.armor || 1) - 1) * 2;
  const maxHp = 42 + Math.round(s.ti.earth * 2.2 + s.ti.water * 1.4 + s.ti.fire * 0.6) + (gb.maxHp || 0);
  const maxMp = 16 + Math.round(s.ji.water * 1.5 + s.xin.water * 1.1 + s.xin.wind * 0.5) + (gb.maxMp || 0);
  const atk = Math.round(s.ti.fire * 1.5 + s.ji.fire * 0.8 + s.xin.fire * 0.3) + weaponAtk;
  const def = Math.round(s.ti.earth * 1.3 + s.ti.water * 0.7 + s.xin.earth * 0.4) + armorDef;
  const mag = Math.round((s.ji.fire + s.ji.water + s.ji.wind + s.ji.earth) * 0.42 + (s.xin.fire + s.xin.water) * 0.32);
  const spd = Math.round(s.ti.wind * 1.4 + s.ji.wind * 0.9 + s.xin.wind * 0.3);
  return { raw: s, maxHp, maxMp, atk, def, mag, spd, phase };
}

/**
 * 發放戰勝點（經驗值）並計算即時升級與 12 軸心技體素質成長（依神獸基因天賦條！）
 * v0.5.0 原作規則（O1/O2）：移除升級自動學術！術改由取得卷物後於翌月結算習得。
 */
export function awardVictoryExp(member, expGain, town = { weapon: 1, armor: 1 }) {
  ensureMemberGrowthFields(member);
  const beforeLv = member.level;
  const beforeStats = computeMemberStats(member, town);
  const gain = Math.max(0, Math.round(expGain));
  member.exp += gain;

  const pot = computePotential(member.geneA, member.geneB);
  const phase = getAgePhase(member);
  const rate = phase.growthRate || 1.0;

  const deltaAxes = {};
  for (const d of DIMS) {
    deltaAxes[d] = {};
    for (const e of ELS) deltaAxes[d][e] = 0;
  }
  let hpGain = 0;
  let mpGain = 0;
  let levelsGained = 0;

  while (member.exp >= member.nextExp && member.level < 99) {
    member.exp -= member.nextExp;
    member.level += 1;
    member.nextExp = nextExpForLevel(member.level);
    levelsGained += 1;

    const lvDamp = Math.max(0.45, 1 - (member.level - 1) * 0.025);
    for (const d of DIMS) {
      for (const e of ELS) {
        const geneVal = pot[d][e] || 12;
        let inc = Math.max(1, Math.round((geneVal * 0.14 + Math.random() * 1.6) * rate * lvDamp));
        const bl = memberBlessing(member);
        if (bl && bl.kind === "growth" && bl.dim === d && bl.el === e) {
          inc = Math.max(inc + 1, Math.round(inc * BLESSING_TUNING.growthMult));
        }
        member.growthBonus[d][e] += inc;
        deltaAxes[d][e] += inc;
      }
    }
    const dh = Math.max(4, Math.round(((pot.ti.earth + pot.ti.water) * 0.24 + 3 + Math.random() * 3) * rate));
    const dm = Math.max(2, Math.round(((pot.ji.water + pot.xin.water) * 0.15 + 1.5 + Math.random() * 2) * rate));
    member.growthBonus.maxHp += dh;
    member.growthBonus.maxMp += dm;
    hpGain += dh;
    mpGain += dm;
  }

  const afterStats = computeMemberStats(member, town);
  member.stats = afterStats;

  return {
    memberId: member.id,
    memberName: member.name,
    expGain: gain,
    beforeLv,
    afterLv: member.level,
    levelsGained,
    expNow: member.exp,
    nextExp: member.nextExp,
    deltaHp: afterStats.maxHp - beforeStats.maxHp,
    deltaMp: afterStats.maxMp - beforeStats.maxMp,
    deltaAtk: afterStats.atk - beforeStats.atk,
    deltaDef: afterStats.def - beforeStats.def,
    deltaMag: afterStats.mag - beforeStats.mag,
    deltaSpd: afterStats.spd - beforeStats.spd,
    deltaAxes,
    newSpells: [], // O1/O2：改由卷物翌月習得，戰鬥升級不再自動學術
  };
}

/**
 * O1/O2：月初結算——檢查已獲得的術之卷物，素質達標的存活族人習得對應術！
 */
export function checkMonthlyScrollLearning(members = [], ownedScrolls = [], town = { weapon: 1, armor: 1 }) {
  const reports = [];
  if (!Array.isArray(ownedScrolls) || !ownedScrolls.length) return reports;
  for (const m of members) {
    if (!m || m.alive === false) continue;
    ensureMemberGrowthFields(m);
    m.stats = computeMemberStats(m, town);
    for (const scrollId of ownedScrolls) {
      const sp = getSpellByScrollId(scrollId);
      if (!sp) continue;
      if (m.learnedSpells.includes(sp.id)) continue;
      const val = m.stats?.raw?.[sp.reqDim]?.[sp.reqEl] ?? 0;
      if (val >= sp.reqVal) {
        m.learnedSpells.push(sp.id);
        reports.push({ memberId: m.id, memberName: m.name, spellId: sp.id, spellName: sp.name, element: sp.element });
      }
    }
  }
  return reports;
}

/**
 * F1/F2/F3：新生兒（0～1 月齡）月初訓練結算
 * - 有留守指導者時，成果依指導者能力與經驗分 失敗(40%) / 普通(70%) / 成功(100%)，遠高於自習
 * - 未滿 13 月齡的年輕指導者成功率較低且忠誠 -4
 * - 親子同職業時，親代指導可將自身奧義繼承給子代（F3）
 */
export function applyMonthlyTraining(child, trainer = null, town = { weapon: 1, armor: 1 }) {
  ensureMemberGrowthFields(child);
  child.trainedMonths = (child.trainedMonths || 0) + 1;
  let outcomeLabel = "自習";
  let outcomeMult = 0.25;
  let loyaltyPenalty = 0;
  const inheritedOugis = [];

  if (trainer && trainer.alive !== false) {
    const isParent = Boolean(child.parents?.slimeParentId && child.parents.slimeParentId === trainer.id);
    const isYoungTrainer = !isParent && (trainer.ageMonths ?? 8) < 13;
    const roll = Math.random();
    if (isYoungTrainer) {
      loyaltyPenalty = 4;
      trainer.loyalty = Math.max(0, (trainer.loyalty ?? 80) - loyaltyPenalty);
      if (roll < 0.35) { outcomeLabel = "失敗(40%)"; outcomeMult = 0.40; }
      else if (roll < 0.78) { outcomeLabel = "普通(70%)"; outcomeMult = 0.70; }
      else { outcomeLabel = "成功(100%)"; outcomeMult = 1.00; }
    } else {
      if (roll < 0.12) { outcomeLabel = "失敗(40%)"; outcomeMult = 0.40; }
      else if (roll < 0.45) { outcomeLabel = "普通(70%)"; outcomeMult = 0.70; }
      else { outcomeLabel = "成功(100%)"; outcomeMult = 1.00; }
    }
  }

  let totalGain = 0;
  const refRaw = trainer?.stats?.raw || null;
  for (const d of DIMS) {
    for (const e of ELS) {
      let inc;
      if (refRaw) {
        const tVal = refRaw[d]?.[e] ?? 16;
        inc = Math.max(1, Math.round((tVal * 0.18 + 1.5) * outcomeMult));
      } else {
        // 自習成長幅度小
        inc = Math.random() < 0.55 ? 1 : 0;
      }
      child.growthBonus[d][e] += inc;
      totalGain += inc;
    }
  }
  const hpInc = refRaw ? Math.max(4, Math.round(14 * outcomeMult)) : 2;
  const mpInc = refRaw ? Math.max(2, Math.round(6 * outcomeMult)) : 1;
  child.growthBonus.maxHp += hpInc;
  child.growthBonus.maxMp += mpInc;

  // F3：親子同職業且由親代指導時，繼承親代奧義！
  if (trainer && child.parents?.slimeParentId === trainer.id && trainer.job === child.job && Array.isArray(trainer.ougis) && trainer.ougis.length > 0) {
    child.ougis = child.ougis || [];
    const childKeys = new Set(child.ougis.map(o => o.templateKey || o.name));
    for (const po of trainer.ougis) {
      const key = po.templateKey || po.name;
      if (!childKeys.has(key)) {
        child.ougis.push({
          ...po,
          id: `${po.id}_gen${(po.generation || 1) + 1}_${child.id}`,
          inheritedFrom: trainer.name,
          generation: (po.generation || 1) + 1,
        });
        childKeys.add(key);
        inheritedOugis.push(po.name);
      }
    }
  }

  child.stats = computeMemberStats(child, town);
  return {
    childId: child.id,
    childName: child.name,
    trainerName: trainer ? trainer.name : "自主修習",
    outcomeLabel,
    totalGain,
    hpInc,
    mpInc,
    inheritedOugis,
    loyaltyPenalty,
  };
}

export function createInitialMember(name, style, isHead, index, town) {
  const geneA = makeDefaultGenes(15 + (isHead ? 2 : 0));
  const geneB = makeDefaultGenes(13 + index);
  const p = PERSONALITIES[index % PERSONALITIES.length];
  // 初始 3 名族人：滿 2 年（24 個月）壽命；當主 8 月齡(已元服可交神)、二號 6 月齡、三號 4 月齡，保留充裕黃金培育期
  const initialAge = isHead ? 8 : (index === 1 ? 6 : 4);
  const member = {
    id: "slime_gen1_" + (index + 1) + "_" + Date.now(),
    name,
    generation: 1,
    isHead,
    alive: true,
    level: 1,
    exp: 0,
    nextExp: nextExpForLevel(1),
    growthBonus: makeEmptyGrowthBonus(),
    learnedSpells: isHead ? ["sp_heal_1", "sp_fire_1"] : ["sp_heal_1"],
    ageMonths: initialAge,
    lifespanMonths: 24,
    health: 100,
    maxHealth: 100,
    row: isHead ? "front" : (index === 1 ? "back" : "front"),
    style,
    personality: p.id,
    personalityLabel: p.label,
    parents: { slimeParentId: null, slimeParentName: "遠古白核", beastId: null, beastName: "初代純血", beastThumb: "" },
    colors: {
      body: isHead ? "#6EC6FF" : (index === 1 ? "#78D6B8" : "#A6B8FF"),
      core: "#FFE082",
      eyes: "#1E3A5F",
    },
    traits: ["初代純核"],
    geneA,
    geneB,
    stats: null,
    lastWords: null,
  };
  member.stats = computeMemberStats(member, town);
  return member;
}

export function blendHex(c1, c2, ratio = 0.5) {
  const parse = (hex) => {
    const h = (hex || "#6EC6FF").replace("#", "");
    const n = parseInt(h.length === 3 ? h.split("").map(x => x + x).join("") : h, 16);
    return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
  };
  const [r1, g1, b1] = parse(c1);
  const [r2, g2, b2] = parse(c2);
  const r = Math.round(r1 * (1 - ratio) + r2 * ratio);
  const g = Math.round(g1 * (1 - ratio) + g2 * ratio);
  const b = Math.round(b1 * (1 - ratio) + b2 * ratio);
  return "#" + [r, g, b].map(v => v.toString(16).padStart(2, "0")).join("");
}

/**
 * 交神誕生子代：
 * - v0.5.0 原作規則（F1）：出生為 0 月齡（0~1 月齡留家訓育，滿 2 月齡才可出陣）
 * - v0.5.0 原作規則（G3）：同柱神獸交神次數越多，神格成長（基因值最高 +80%）
 */
export function createOffspring(parentSlime, beast, fusionTierIndex, town, existingCount, beastFusionCount = 0) {
  const tier = beast.fusion?.tiers?.[fusionTierIndex] || { gene_inheritance_bonus: 0 };
  const bonus = 1 + (tier.gene_inheritance_bonus || 0);
  const godGrowthMult = 1 + Math.min(0.80, Math.max(0, beastFusionCount) * 0.08);
  const beastScale = (1.65 + (beast.index || 1) * 0.025) * godGrowthMult;

  const geneA = {};
  const geneB = {};
  for (const d of DIMS) {
    geneA[d] = {};
    geneB[d] = {};
    for (const e of ELS) {
      const fromParent = Math.random() < 0.55
        ? Math.max(parentSlime.geneA[d][e], parentSlime.geneB[d][e])
        : Math.min(parentSlime.geneA[d][e], parentSlime.geneB[d][e]);
      geneA[d][e] = Math.round(fromParent * (0.96 + Math.random() * 0.12));
      const beastVal = beast.genes?.[d]?.[e] ?? 8;
      geneB[d][e] = Math.max(8, Math.round(beastVal * beastScale * bonus));
    }
  }

  const p = PERSONALITIES[Math.floor(Math.random() * PERSONALITIES.length)];
  const childName = CHILD_NAMES[existingCount % CHILD_NAMES.length] + (existingCount >= CHILD_NAMES.length ? (existingCount + 1) : "");
  const beastBody = beast.inherited_colors?.body || "#9CD4FF";
  const beastCore = beast.inherited_colors?.core || "#FFD873";
  const beastEyes = beast.inherited_colors?.eyes || "#2B4C7E";

  const childStyle = Math.random() < 0.7 ? parentSlime.style : (parentSlime.style === "style1" ? "style2" : "style1");
  // 新交神只選已開放神獸；舊存檔中已付款的待出生孩子保留原有血脈。
  const dnaVisual = rollDNAVisual(parentSlime, beast.id, beastFusionCount);
  const dnaTraits = dnaVisual
    ? Object.entries(dnaVisual.dominant)
        .filter(([slot]) => slot !== "eye_style" && slot !== "mouth_style")
        .map(([, id]) => dnaTraitLabel(id))
    : [beast.name + "・遺傳色彩"];
  const lifespan = 20 + Math.min(4, Math.floor(((geneB.ti.water + geneB.ti.earth) / 14)));

  const child = {
    id: "slime_gen" + (parentSlime.generation + 1) + "_" + Date.now() + "_" + Math.floor(Math.random() * 999),
    name: childName,
    generation: parentSlime.generation + 1,
    isHead: false,
    alive: true,
    level: 1,
    exp: 0,
    nextExp: nextExpForLevel(1),
    growthBonus: makeEmptyGrowthBonus(),
    learnedSpells: [],
    ougis: [],
    trainedMonths: 0,
    job: parentSlime.job || "swordsman",
    ageMonths: 0, // F1：新生兒出生為 0 月齡，0~1 月齡留家訓育
    lifespanMonths: Math.max(20, Math.min(24, lifespan)),
    health: 100,
    maxHealth: 100,
    loyalty: 85,
    row: "front",
    style: childStyle,
    personality: p.id,
    personalityLabel: p.label,
    parents: {
      slimeParentId: parentSlime.id,
      slimeParentName: parentSlime.name,
      beastId: beast.id,
      beastName: beast.name,
      beastThumb: beast.art?.codex_thumbnail || beast.art?.portrait || "",
    },
    colors: {
      body: blendHex(parentSlime.colors.body, beastBody, 0.55),
      core: beastCore,
      eyes: beastEyes,
    },
    traits: [...dnaTraits, childStyle === "style2" ? "靈族核紋" : "蠻族核紋"],
    ...(dnaVisual ? { dnaVisual } : {}),
    geneA,
    geneB,
    stats: null,
    lastWords: null,
  };
  child.stats = computeMemberStats(child, town);
  return child;
}


// ══ 交神雙子誕生系統（原作精確公式：(戰勝點 + 親代月齡) % 64 < 基礎閾值 × 一族人數補正） ══
const TWIN_AFFINITY_RATES = Object.freeze({
  "麒麟": 8,
  "鳳凰": 12,
  "九尾": 12,
  "白澤": 12,
  "河童": 8,
  "八岐": 8,
  "阿波羅": 16,
  "阿爾忒彌斯": 16,
  "弗雷": 12,
  "芙蕾雅": 12,
});

export function getBeastTwinBaseRate(beast) {
  if (!beast) return 2;
  if (typeof beast.twinBaseRate === "number") return beast.twinBaseRate;
  const name = String(beast.name || "");
  for (const [k, rate] of Object.entries(TWIN_AFFINITY_RATES)) {
    if (name.includes(k)) return rate;
  }
  return 2; // 原作一般神明為 2/64
}

export function getClanSizeTwinMultiplier(livingCount = 4) {
  if (livingCount <= 1) return 3.0;
  if (livingCount === 2) return 2.0;
  if (livingCount === 3) return 1.5;
  return 1.0;
}

export function evaluateTwinBirth(parent, beast, state) {
  const livingCount = (state?.members || []).filter(m => m && m.alive !== false).length;
  const baseRate = getBeastTwinBaseRate(beast);
  const clanMult = getClanSizeTwinMultiplier(livingCount);
  const threshold = Math.min(64, baseRate * clanMult);
  const vp = Math.max(0, Math.floor(state?.totalVictoryPoints || 0));
  const age = Math.max(0, Math.floor(parent?.ageMonths || 8));
  const remainder = (vp + age) % 64;
  const isTwin = remainder < threshold;
  return {
    isTwin,
    remainder,
    threshold,
    baseRate,
    clanMult,
    probabilityPct: Math.min(100, Math.round((threshold / 64) * 1000) / 10),
  };
}


// ══ 氏神昇天與先祖交神系統 ══
// 原作（二代）條件：
//  ① 死亡族人的基因資訊（父母 24 條基因合計）夠高
//  ② 12 項心技體能力值中：至少 1 項歷代第 1，或至少 2 項歷代前 2，或至少 4 項歷代前 3
//  ③ 基因資訊必須高於先前登錄的氏神
//  ④ 氏神最多 20 柱，登錄後不可刪除
// 原作門檻數值未公開；本作基因尺度下，第 2 代基因合計約 400、第 7～8 代約 650～750，
// 因此門檻定為 650，讓第 2 代當上氏神成為極少數的例外。
export const UJIGAMI_MIN_APTITUDE = 8000; // 舊規則門檻（僅保留給舊存檔顯示）
export const UJIGAMI_MIN_GENE_SCORE = 650;
export const UJIGAMI_MAX_COUNT = 20;

export function computeMemberAptitude(member) {
  if (!member) return 0;
  const pot = computePotential(member.geneA, member.geneB);
  const gb = member.growthBonus || {};
  let sum12 = 0;
  for (const d of DIMS) {
    for (const e of ELS) {
      const val = member.stats?.[d]?.[e] ?? ((pot[d]?.[e] || 10) + (gb[d]?.[e] || 0));
      sum12 += val;
    }
  }
  const lv = member.level || 1;
  const wins = member.battlesWon || 0;
  return Math.round(sum12 * 20 + lv * 90 + wins * 40);
}

/** 基因資訊：父系＋母系 24 條基因合計（不受後天鍛鍊影響） */
export function computeMemberGeneScore(member) {
  if (!member) return 0;
  let sum = 0;
  for (const d of DIMS) {
    for (const e of ELS) {
      sum += (member.geneA?.[d]?.[e] ?? 10) + (member.geneB?.[d]?.[e] ?? 10);
    }
  }
  return Math.round(sum);
}

function memberAxes(member) {
  const raw = member?.stats?.raw || computeMemberStats(member).raw;
  const out = [];
  for (const d of DIMS) for (const e of ELS) out.push(raw?.[d]?.[e] ?? 0);
  return out;
}

/** 歷代族人（存活＋已故），以 id 去重 */
function clanHistoryMembers(state, member) {
  const map = new Map();
  for (const m of [...(state?.members || []), ...(state?.deceasedLineage || [])]) {
    if (m && m.id != null && (m.stats?.raw || (m.geneA && m.geneB))) map.set(m.id, m);
  }
  if (member && member.id != null) map.set(member.id, member);
  return [...map.values()];
}

/** 12 項能力值在歷代中的名次（同值並列） */
export function computeUjigamiRanks(member, state) {
  const mine = memberAxes(member);
  const others = clanHistoryMembers(state, member).filter(m => m.id !== member?.id).map(memberAxes);
  return mine.map((v, i) => 1 + others.filter(o => o[i] > v).length);
}

function previousUjigamiGeneScore(list, state) {
  let best = 0;
  for (const u of list) {
    let g = typeof u?.geneScore === "number" ? u.geneScore : null;
    if (g == null) {
      const src = (state?.members || []).find(m => m && m.id === u?.sourceMemberId);
      g = src ? computeMemberGeneScore(src) : 0;
    }
    best = Math.max(best, g);
  }
  return best;
}

export function checkUjigamiEligibility(member, state) {
  const list = Array.isArray(state?.ujigamiList) ? state.ujigamiList : [];
  const aptitude = computeMemberAptitude(member);
  const geneScore = computeMemberGeneScore(member);
  const count = list.length;
  const prevGeneScore = previousUjigamiGeneScore(list, state);
  const prevAptitude = count > 0 ? Math.max(...list.map(u => u.aptitude || 0)) : 0;
  const ranks = computeUjigamiRanks(member, state);
  const top1 = ranks.filter(r => r <= 1).length;
  const top2 = ranks.filter(r => r <= 2).length;
  const top3 = ranks.filter(r => r <= 3).length;
  const rankOk = top1 >= 1 || top2 >= 2 || top3 >= 4;
  const base = { aptitude, geneScore, prevGeneScore, prevAptitude, count, ranks, top1, top2, top3 };

  if (geneScore < UJIGAMI_MIN_GENE_SCORE) {
    return { ...base, eligible: false, reason: `基因資訊不足（${geneScore} < ${UJIGAMI_MIN_GENE_SCORE}）` };
  }
  if (!rankOk) {
    return { ...base, eligible: false, reason: `未在歷代能力值留下紀錄（第1名 ${top1} 項・前2名 ${top2} 項・前3名 ${top3} 項）` };
  }
  if (count > 0 && count < UJIGAMI_MAX_COUNT && geneScore <= prevGeneScore) {
    return { ...base, eligible: false, reason: `基因資訊需高於先前的氏神（${geneScore} ≤ ${prevGeneScore}）` };
  }
  if (count >= UJIGAMI_MAX_COUNT) {
    // 二十柱已滿：後來者若勝過其中較弱的氏神，可請其讓座（由玩家決定）
    const weakest = weakestUjigami(list, state);
    const replaceable = list.filter(u => ujigamiGeneScore(u, state) < geneScore).map(u => u.id);
    if (!replaceable.length) {
      return { ...base, eligible: false, full: true, reason: `氏神已滿 ${UJIGAMI_MAX_COUNT} 柱，且未勝過任何一位在座氏神` };
    }
    return { ...base, eligible: true, full: true, needsReplacement: true, replaceableIds: replaceable, weakestId: weakest?.id || null, reason: "氏神二十柱已滿，先祖願意傳下神座！" };
  }
  return { ...base, eligible: true, reason: "符合氏神昇天資格！" };
}

/** 氏神的基因資訊：優先用昇天時存下的值，舊存檔回查原族人 */
export function ujigamiGeneScore(u, state) {
  if (typeof u?.geneScore === "number") return u.geneScore;
  const src = (state?.members || []).find(m => m && m.id === u?.sourceMemberId);
  return src ? computeMemberGeneScore(src) : 0;
}

export function weakestUjigami(list, state) {
  let best = null;
  for (const u of list || []) {
    if (!best || ujigamiGeneScore(u, state) < ujigamiGeneScore(best, state)) best = u;
  }
  return best;
}

export function createUjigamiFromMember(member, deityName, state) {
  const aptitude = computeMemberAptitude(member);
  const count = Array.isArray(state?.ujigamiList) ? state.ujigamiList.length : 0;
  const cleanName = String(deityName || "").trim() || `${member.name}之神`;

  // 將先祖的基因組融合並轉為神獸相容基因格式（createOffspring 會乘以 beastScale）
  const genes = {};
  const pot = computePotential(member.geneA, member.geneB);
  const gb = member.growthBonus || {};
  for (const d of DIMS) {
    genes[d] = {};
    for (const e of ELS) {
      const eff = (pot[d]?.[e] || 12) + Math.round((gb[d]?.[e] || 0) * 0.5);
      genes[d][e] = Math.max(8, Math.round(eff * 0.65));
    }
  }

  const baseCost = Math.max(120, Math.min(2400, Math.round(aptitude / 18)));
  const portraitSrc = member.style === "style2"
    ? "assets/slime_v8_rig/style2/actions/victory_hop/victory_hop_4x.gif"
    : "assets/slime_v8_rig/style1/actions/victory_hop/victory_hop_4x.gif";

  return {
    id: `ujigami_${member.id}_${Date.now()}`,
    isUjigami: true,
    index: 100 + Math.max(count, ...(Array.isArray(state?.ujigamiList) ? state.ujigamiList : []).map(u => (Number(u?.index) || 100) - 100), ...(Array.isArray(state?.ujigamiHonored) ? state.ujigamiHonored : []).map(u => (Number(u?.index) || 100) - 100)) + 1,
    name: cleanName,
    civilization: { id: "ujigami", name: "氏神" },
    sourceMemberId: member.id,
    sourceMemberName: member.name,
    sourceGeneration: member.generation || 1,
    sourceJob: member.job || "swordsman",
    // 氏神保留先祖生前的模樣：存下繪製族人肖像所需的資料
    sourceLook: {
      id: member.id,
      style: member.style || "style1",
      colors: member.colors ? { ...member.colors } : null,
      dnaVisual: member.dnaVisual ? JSON.parse(JSON.stringify(member.dnaVisual)) : null,
      parents: member.parents ? { ...member.parents } : null,
      job: member.job || "swordsman",
    },
    // 氏神保留先祖生前的模樣：存下繪製族人肖像所需的資料
    sourceLook: {
      id: member.id,
      style: member.style || "style1",
      colors: member.colors ? { ...member.colors } : null,
      dnaVisual: member.dnaVisual ? JSON.parse(JSON.stringify(member.dnaVisual)) : null,
      parents: member.parents ? { ...member.parents } : null,
      job: member.job || "swordsman",
    },
    // 氏神保留先祖生前的模樣：存下繪製族人肖像所需的資料
    sourceLook: {
      id: member.id,
      style: member.style || "style1",
      colors: member.colors ? { ...member.colors } : null,
      dnaVisual: member.dnaVisual ? JSON.parse(JSON.stringify(member.dnaVisual)) : null,
      parents: member.parents ? { ...member.parents } : null,
      job: member.job || "swordsman",
    },
    aptitude,
    geneScore: computeMemberGeneScore(member),
    sourceAxes: memberOwnAxes(member),
    ascendedDate: state?.calendar ? `${state.calendar.year}年${state.calendar.month}月` : "",
    genes,
    inherited_colors: {
      body: member.colors?.body || "#6EC6FF",
      core: member.colors?.core || "#FFE082",
      eyes: member.colors?.eyes || "#1E3A5F",
      body_primary: member.colors?.body || "#6EC6FF",
      accent_glow: member.colors?.core || "#FFE082",
      outline_tint: member.colors?.eyes || "#1E3A5F",
    },
    portraitSrc,
    art: { portrait: portraitSrc, codex_thumbnail: portraitSrc },
    fusion: {
      first_fusion_cost: baseCost,
      preferred_offering: "一族心願",
      tiers: [
        { cost: baseCost, gene_inheritance_bonus: 0.08 },
        { cost: Math.round(baseCost * 1.15), gene_inheritance_bonus: 0.14 },
        { cost: Math.round(baseCost * 1.3), gene_inheritance_bonus: 0.20 },
      ],
    },
  };
}
