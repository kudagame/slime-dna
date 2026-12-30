// genetics.js — v0.4.0 12軸(心技體×火水風土)基因遺傳、戰勝點升級成長曲線、習得新術與衍生數值
export const DIMS = ["xin", "ji", "ti"];
export const ELS = ["fire", "water", "wind", "earth"];
export const DIM_LABELS = { xin: "心", ji: "技", ti: "體" };
export const EL_LABELS = { fire: "火", water: "水", wind: "風", earth: "土" };
export function getTribeName(style) { return style === "style1" ? "蠻族" : "靈族"; }

const PERSONALITIES = [
  { id: "hot_blooded", label: "熱血" },
  { id: "gentle", label: "守護" },
  { id: "calm", label: "沉靜" },
  { id: "playful", label: "頑皮" },
  { id: "proud", label: "高傲" },
  { id: "melancholic", label: "哀婉" },
];

const CHILD_NAMES = [
  "霜核", "蒼瀾", "赤櫻", "翠嵐", "金砂", "月澄", "琉璃", "墨雪",
  "青嵐", "琥珀", "星露", "焰心", "白羽", "銀波", "朱華", "嵐影",
];

// 素質達標後自動領悟的法術（術）
export const LEARNABLE_SPELLS = Object.freeze([
  { id: "sp_fire_1",  name: "火・紅蓮箭", element: "火", reqDim: "ji",  reqEl: "fire",  reqVal: 18, mpCost: 5, type: "dmg",  desc: "凝聚火焰妖力直射單體敵人，造成熾熱法術傷害。" },
  { id: "sp_water_1", name: "水・清泉癒", element: "水", reqDim: "xin", reqEl: "water", reqVal: 18, mpCost: 5, type: "heal", desc: "喚出靈泉治癒傷勢最重的同伴，回復大量體力。" },
  { id: "sp_wind_1",  name: "風・疾風陣", element: "風", reqDim: "ji",  reqEl: "wind",  reqVal: 18, mpCost: 6, type: "buff", desc: "纏繞疾風之力，使全隊本場速度大幅提升。" },
  { id: "sp_earth_1", name: "土・金剛盾", element: "土", reqDim: "ti",  reqEl: "earth", reqVal: 19, mpCost: 6, type: "buff", desc: "築起金巖結界，大幅強化我方防禦力。" },
  { id: "sp_fire_2",  name: "火・焚天炎", element: "火", reqDim: "xin", reqEl: "fire",  reqVal: 28, mpCost: 9, type: "aoe",  desc: "降下紅蓮火雨，灼燒敵方全體並附帶破防威壓。" },
  { id: "sp_water_2", name: "水・甘露雨", element: "水", reqDim: "ji",  reqEl: "water", reqVal: 28, mpCost: 9, type: "healAll", desc: "甘露普降戰場，一次回復全體我方族人大量體力。" },
  { id: "sp_wind_2",  name: "風・櫻吹雪", element: "風", reqDim: "ti",  reqEl: "wind",  reqVal: 30, mpCost: 9, type: "aoe",  desc: "萬千櫻刃席捲全場，斬擊敵方全體並奪取先機。" },
  { id: "sp_earth_2", name: "土・不動嶽", element: "土", reqDim: "xin", reqEl: "earth", reqVal: 30, mpCost: 10, type: "aoe", desc: "喚出古嶽巨巖鎮壓敵陣，重創敵方全體。" },
]);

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
  if (remain <= 3) return { id: "decline", label: "殘櫻凋零", mult: 0.88, growthRate: 0.55, danger: true };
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
  const weaponAtk = ((town?.weapon || 1) - 1) * 4;
  const armorDef = ((town?.armor || 1) - 1) * 3;
  const maxHp = 40 + Math.round(s.ti.earth * 2.2 + s.ti.water * 1.4 + s.ti.fire * 0.6) + (gb.maxHp || 0);
  const maxMp = 15 + Math.round(s.ji.water * 1.5 + s.xin.water * 1.1 + s.xin.wind * 0.5) + (gb.maxMp || 0);
  const atk = 12 + Math.round(s.ti.fire * 1.6 + s.ji.fire * 1.0 + weaponAtk);
  const def = 8 + Math.round(s.ti.earth * 1.4 + s.ji.earth * 0.8 + armorDef);
  const mag = 10 + Math.round(s.xin.fire * 1.3 + s.xin.water * 1.0 + s.ji.wind * 0.7);
  const spd = 10 + Math.round(s.ti.wind * 1.5 + s.ji.wind * 1.1 + s.xin.wind * 0.5);
  return {
    axes: s,
    maxHp,
    hp: Math.min(member?.stats?.hp ?? maxHp, maxHp),
    maxMp,
    mp: Math.min(member?.stats?.mp ?? maxMp, maxMp),
    atk,
    def,
    mag,
    spd,
  };
}

/**
 * 戰勝點（經驗值）結算與即時升級成長（完全依循 12 軸神獸基因天賦條 × 年齡成長曲線）
 */
export function awardVictoryExp(member, expGain, town = { weapon: 1, armor: 1 }) {
  ensureMemberGrowthFields(member);
  const oldLevel = member.level;
  const prevStats = computeMemberStats(member, town);
  const pot = computePotential(member.geneA, member.geneB);
  const phase = getAgePhase(member);

  member.exp += Math.max(0, Math.round(expGain));
  let levelsGained = 0;
  const axisDeltaMap = {};
  let totalHpBonus = 0;
  let totalMpBonus = 0;

  while (member.exp >= member.nextExp && member.level < 99) {
    member.exp -= member.nextExp;
    member.level += 1;
    member.nextExp = nextExpForLevel(member.level);
    levelsGained += 1;

    // 依 12 軸素質天賦條跳升（越高的基因素質條，每次升級漲幅越大！）
    for (const d of DIMS) {
      for (const e of ELS) {
        const talent = pot[d][e] || 10;
        const raw = (talent / 7.5) * phase.growthRate * (0.85 + Math.random() * 0.45);
        const gain = Math.max(1, Math.round(raw));
        member.growthBonus[d][e] += gain;
        const key = `${d}_${e}`;
        axisDeltaMap[key] = (axisDeltaMap[key] || 0) + gain;
      }
    }
    const hpRoll = Math.max(4, Math.round(((pot.ti.earth + pot.ti.water) / 5.2) * phase.growthRate * (0.9 + Math.random() * 0.3)));
    const mpRoll = Math.max(2, Math.round(((pot.ji.water + pot.xin.water) / 9.5) * phase.growthRate * (0.9 + Math.random() * 0.3)));
    member.growthBonus.maxHp += hpRoll;
    member.growthBonus.maxMp += mpRoll;
    totalHpBonus += hpRoll;
    totalMpBonus += mpRoll;
  }

  const newStats = computeMemberStats(member, town);
  const hpGain = Math.max(0, newStats.maxHp - prevStats.maxHp);
  const mpGain = Math.max(0, newStats.maxMp - prevStats.maxMp);
  const atkGain = Math.max(0, newStats.atk - prevStats.atk);
  const defGain = Math.max(0, newStats.def - prevStats.def);
  const magGain = Math.max(0, newStats.mag - prevStats.mag);
  const spdGain = Math.max(0, newStats.spd - prevStats.spd);

  // 升級時同步補上新增的上限體力與技力
  const prevHp = member.stats?.hp ?? prevStats.maxHp;
  const prevMp = member.stats?.mp ?? prevStats.maxMp;
  member.stats = {
    ...newStats,
    hp: Math.min(newStats.maxHp, prevHp + hpGain),
    mp: Math.min(newStats.maxMp, prevMp + mpGain),
  };

  // 檢查是否跨過素質門檻習得新術
  const newSpells = [];
  for (const sp of LEARNABLE_SPELLS) {
    if (member.learnedSpells.includes(sp.id)) continue;
    const val = newStats.axes?.[sp.reqDim]?.[sp.reqEl] || 0;
    if (val >= sp.reqVal) {
      member.learnedSpells.push(sp.id);
      newSpells.push(sp);
    }
  }

  // 整理前幾項最顯著的 12 軸跳升列表
  const axisGains = [];
  for (const d of DIMS) {
    for (const e of ELS) {
      const delta = axisDeltaMap[`${d}_${e}`] || 0;
      if (delta > 0) {
        axisGains.push({
          key: `${d}_${e}`,
          label: `${DIM_LABELS[d]}${EL_LABELS[e]}`,
          delta,
        });
      }
    }
  }
  axisGains.sort((a, b) => b.delta - a.delta);

  return {
    memberId: member.id,
    name: member.name,
    oldLevel,
    newLevel: member.level,
    levelsGained,
    leveledUp: levelsGained > 0,
    expGain: Math.round(expGain),
    expNow: member.exp,
    nextExp: member.nextExp,
    hpGain,
    mpGain,
    atkGain,
    defGain,
    magGain,
    spdGain,
    axisGains,
    newSpells,
  };
}

export function createInitialMember(name, style, isHead, index, town) {
  const geneA = makeDefaultGenes(14 + (isHead ? 2 : 0));
  const geneB = makeDefaultGenes(12 + index);
  const p = PERSONALITIES[index % PERSONALITIES.length];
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
    learnedSpells: [],
    ageMonths: isHead ? 4 : 3,
    lifespanMonths: 20 + (index % 2),
    health: 100,
    maxHealth: 100,
    row: isHead ? "front" : (index === 1 ? "front" : "back"),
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

export function createOffspring(parentSlime, beast, fusionTierIndex, town, existingCount) {
  const tier = beast.fusion?.tiers?.[fusionTierIndex] || { gene_inheritance_bonus: 0 };
  const bonus = 1 + (tier.gene_inheritance_bonus || 0);
  const beastScale = 1.65 + (beast.index || 1) * 0.025;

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
  const partName = beast.inheritable_parts?.[0]?.name || (beast.name + "血紋");
  const lifespan = 18 + Math.min(6, Math.floor(((geneB.ti.water + geneB.ti.earth) / 14)));

  const child = {
    id: "slime_gen" + (parentSlime.generation + 1) + "_" + Date.now(),
    name: childName,
    generation: parentSlime.generation + 1,
    isHead: false,
    alive: true,
    level: 1,
    exp: 0,
    nextExp: nextExpForLevel(1),
    growthBonus: makeEmptyGrowthBonus(),
    learnedSpells: [],
    ageMonths: 2,
    lifespanMonths: Math.max(18, Math.min(24, lifespan)),
    health: 100,
    maxHealth: 100,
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
    traits: [beast.name + "・" + partName, childStyle === "style2" ? "靈族核紋" : "蠻族核紋"],
    geneA,
    geneB,
    stats: null,
    lastWords: null,
  };
  child.stats = computeMemberStats(child, town);
  return child;
}
