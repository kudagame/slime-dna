// genetics.js — 12軸(心技體×火水風土)基因遺傳、壽命曲線與衍生數值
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
  const remain = member.lifespanMonths - member.ageMonths;
  if (member.ageMonths <= 1) return { id: "infant", label: "幼年訓育", mult: 0.55, danger: false };
  if (member.ageMonths <= 4) return { id: "youth", label: "初生之芽", mult: 0.82, danger: false };
  if (remain <= 3) return { id: "decline", label: "殘櫻凋零", mult: 0.88, danger: true };
  return { id: "prime", label: "櫻滿開", mult: 1.0, danger: false };
}

export function computeMemberStats(member, town = { weapon: 1, armor: 1 }) {
  const pot = computePotential(member.geneA, member.geneB);
  const phase = getAgePhase(member);
  const m = phase.mult;
  const s = {};
  for (const d of DIMS) {
    s[d] = {};
    for (const e of ELS) {
      s[d][e] = Math.max(5, Math.round(pot[d][e] * m));
    }
  }
  const weaponAtk = ((town.weapon || 1) - 1) * 4;
  const armorDef = ((town.armor || 1) - 1) * 3;
  const maxHp = 40 + Math.round(s.ti.earth * 2.2 + s.ti.water * 1.4 + s.ti.fire * 0.6);
  const maxMp = 15 + Math.round(s.ji.water * 1.5 + s.xin.water * 1.1 + s.xin.wind * 0.5);
  const atk = 12 + Math.round(s.ti.fire * 1.6 + s.ji.fire * 1.0 + weaponAtk);
  const def = 8 + Math.round(s.ti.earth * 1.4 + s.ji.earth * 0.8 + armorDef);
  const mag = 10 + Math.round(s.xin.fire * 1.3 + s.xin.water * 1.0 + s.ji.wind * 0.7);
  const spd = 10 + Math.round(s.ti.wind * 1.5 + s.ji.wind * 1.1 + s.xin.wind * 0.5);
  return {
    axes: s,
    maxHp,
    hp: Math.min(member.stats?.hp ?? maxHp, maxHp),
    maxMp,
    mp: Math.min(member.stats?.mp ?? maxMp, maxMp),
    atk,
    def,
    mag,
    spd,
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

  // 顯性/隱性雙軌遺傳：從親代史萊姆取一組，從神獸取一組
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

  // 風格基因：70% 繼承親代，30% 受神獸靈性突變為另一種畫風
  const childStyle = Math.random() < 0.7 ? parentSlime.style : (parentSlime.style === "style1" ? "style2" : "style1");
  const partName = beast.inheritable_parts?.[0]?.name || (beast.name + "血紋");
  const lifespan = 18 + Math.min(6, Math.floor(((geneB.ti.water + geneB.ti.earth) / 14)));

  const child = {
    id: "slime_gen" + (parentSlime.generation + 1) + "_" + Date.now(),
    name: childName,
    generation: parentSlime.generation + 1,
    isHead: false,
    alive: true,
    ageMonths: 2, // 原型為方便玩家即時編隊出陣，設為剛完成幼年訓育的 2 月齡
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
