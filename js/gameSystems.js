import { applyAncestorBlessings } from "./ancestorBlessings.js?v=0.7.25";
import { isBeastReleased } from "./beastAvailability.js?v=0.7.25";
// gameSystems.js — v0.5.0 核心系統：8職業與指南書、16術與卷物表、精確併せ倍率(4/6/8x)、6種狀態異常、戰鬥道具、珍品授與、商店與設施連動、神獸解放條件、奧義素質領悟(僅耗健康度)

// 未查證常數（詳見缺口比對報告 §5）
export const TIME_FLUTE_RESTORE_SEGMENTS = 8; // 依原作《俺屍2》時登りの笛：迷宮中使用可將火時計回復至全滿 8 格
export const STAY_EXTRA_MONTH_HEALTH_COST = 6; // 依原作《俺屍2》居残り節奏：續留一個月扣除 6 點疲勞健康度（且當月不享屋敷自然回復）
export const TORCH_STEP_PX = 1280; // 依原作《俺屍2》火時計節奏：每走 1280px（約 19 格地磚）消耗 1 格火把，8 格約 150 格足以完整探索單層迷宮；戰鬥中火時計暫停
// M6：續留後返回屋敷時的健康耗盡死亡判定（原作確切數值未查證，以下門檻與機率為可調常數）
export const RETURN_EXHAUSTION_CERTAIN_HEALTH = 0;
export const RETURN_EXHAUSTION_CERTAIN_CHANCE = 1;
export const RETURN_EXHAUSTION_HIGH_HEALTH = 15; // 原作確切數值未查證
export const RETURN_EXHAUSTION_HIGH_CHANCE = 0.35; // 原作確切數值未查證
export const RETURN_EXHAUSTION_LOW_HEALTH = 30; // 原作確切數值未查證
export const RETURN_EXHAUSTION_LOW_CHANCE = 0.10; // 原作確切數值未查證

export function getReturnExhaustionDeathChance(health = 100) {
  if (health <= RETURN_EXHAUSTION_CERTAIN_HEALTH) return RETURN_EXHAUSTION_CERTAIN_CHANCE;
  if (health <= RETURN_EXHAUSTION_HIGH_HEALTH) return RETURN_EXHAUSTION_HIGH_CHANCE;
  if (health <= RETURN_EXHAUSTION_LOW_HEALTH) return RETURN_EXHAUSTION_LOW_CHANCE;
  return 0;
}
export const SPRINT_HEALTH_COST = 2; // 迷宮按住 Shift 衝刺達一定距離扣除的健康度（可調常數）
export const KISHIN_KILLS_TO_UNLOCK = 3; // 原作規則：迷宮鬼神討伐 3 次即解放為可交神神獸
export const GREEN_SLOT_KILL_THRESHOLD = 12; // 討伐雜魚達此數量即於轉盤開放綠色稀有道具格（原作 30~390 隻，試玩節奏可調常數）

// ══ 8 大基礎職業（開局 3 職，其餘 5 職靠迷宮指南書解鎖） ══
export const STARTER_JOB_IDS = Object.freeze(["swordsman", "lancer", "archer"]);

export const JOBS = Object.freeze({
  swordsman: {
    id: "swordsman",
    name: "劍士",
    seal: "劍",
    preferredRow: "front",
    starter: true,
    guidebookId: null,
    rangeDesc: "前列近戰斬擊（攻守均衡，20% 機率觸發劍氣追擊）",
    atkBonus: 6, defBonus: 4, magBonus: 0, spdBonus: 2,
    critChance: 0.12, evadeChance: 0.08, followUpChance: 0.20,
    rangeType: "melee_front",
  },
  lancer: {
    id: "lancer",
    name: "長槍",
    seal: "槍",
    preferredRow: "front",
    starter: true,
    guidebookId: null,
    rangeDesc: "前列貫穿突刺（一擊貫穿前＋後列，無視目標 35% 防禦）",
    atkBonus: 4, defBonus: 3, magBonus: 1, spdBonus: 4,
    critChance: 0.12, evadeChance: 0.08, armorIgnore: 0.35,
    rangeType: "pierce_line",
  },
  archer: {
    id: "archer",
    name: "弓手",
    seal: "弓",
    preferredRow: "back",
    starter: true,
    guidebookId: null,
    rangeDesc: "遠程狙擊（前後列皆可直狙後列【大將】，高會心 25% 且對後列增傷）",
    atkBonus: 5, defBonus: 0, magBonus: 2, spdBonus: 6,
    critChance: 0.25, evadeChance: 0.10, backRowBonus: 0.12,
    rangeType: "snipe_any",
  },
  cannon: {
    id: "cannon",
    name: "大筒",
    seal: "砲",
    preferredRow: "back",
    starter: false,
    guidebookId: "book_cannon",
    rangeDesc: "重砲轟炸（單發前後列直轟任意單體並機率炎上；散彈前列轟全體、後列轟敵前列）",
    atkBonus: 3, defBonus: 1, magBonus: 7, spdBonus: -1,
    critChance: 0.10, evadeChance: 0.04, burnChanceSingle: 0.25,
    rangeType: "cannon_shot",
  },
  naginata: {
    id: "naginata",
    name: "薙刀",
    seal: "薙",
    preferredRow: "front",
    starter: false,
    guidebookId: "book_naginata",
    rangeDesc: "長柄橫掃（前列橫斬敵前列全體，後列斬敵前列單體）",
    atkBonus: 5, defBonus: 3, magBonus: 2, spdBonus: 5,
    critChance: 0.06, evadeChance: 0.10,
    rangeType: "sweep_row",
  },
  breaker: {
    id: "breaker",
    name: "壞屋",
    seal: "斧",
    preferredRow: "front",
    starter: false,
    guidebookId: "book_breaker",
    rangeDesc: "前列破甲重擊（超高會心 35% 並必定削弱敵方防禦，出手最慢）",
    atkBonus: 10, defBonus: 5, magBonus: -1, spdBonus: -2,
    critChance: 0.35, evadeChance: 0.05, armorBreak: true,
    rangeType: "melee_front",
  },
  monk: {
    id: "monk",
    name: "拳法",
    seal: "拳",
    preferredRow: "front",
    starter: false,
    guidebookId: "book_monk",
    rangeDesc: "迅捷連擊體術（前列可飛踢任意敵人並打出 2～3 連擊，後列可打敵前列；極高閃避 28%）",
    atkBonus: 6, defBonus: 2, magBonus: 1, spdBonus: 8,
    critChance: 0.25, evadeChance: 0.28, comboHits: 2, extraHitChance: 0.35,
    rangeType: "monk_combo",
  },
  dancer: {
    id: "dancer",
    name: "踊屋",
    seal: "扇",
    preferredRow: "back",
    starter: false,
    guidebookId: "book_dancer",
    rangeDesc: "扇舞全場支援（前後列扇舞敵全體並機率鼓舞隊友；高閃避 22%、併せ傷害 +15%）",
    atkBonus: 2, defBonus: 1, magBonus: 8, spdBonus: 6,
    critChance: 0.15, evadeChance: 0.22, inspireChance: 0.45, comboSpellBonus: 0.15,
    rangeType: "dancer_fan",
  },
  onigashira: {
    id: "onigashira",
    name: "鬼頭",
    seal: "鬼",
    preferredRow: "front",
    starter: false,
    specialUnlock: "princess_rescue",
    guidebookId: null,
    cannotBeHead: true,
    cannotFuse: true,
    autoControl: true,
    noEquipment: true,
    rangeDesc: "狂戰鬼神（無需制式武具、不可任當主／交神；自主隨機狂襲並機率自發奧義，高攻高閃避 22%）",
    atkBonus: 14, defBonus: 7, magBonus: 4, spdBonus: 8,
    doubleAttackChance: 0.25, critChance: 0.22, evadeChance: 0.22,
    rangeType: "random_any",
  },
  onmyoshi: {
    id: "onmyoshi",
    name: "陰陽士",
    seal: "陰",
    preferredRow: "back",
    starter: false,
    specialUnlock: "post_final",
    guidebookId: null,
    doubleAttackChance: 0.25,
    critChance: 0.08, evadeChance: 0.25,
    rangeDesc: "式神長鞭（前列橫掃敵前列、後列直擊敵前列；高閃避 25% 且 25% 機率發動二連擊）",
    atkBonus: 7, defBonus: 2, magBonus: 12, spdBonus: 9,
    rangeType: "sweep_row",
  },
});

export const JOB_LIST = Object.values(JOBS);

// ══ 併せ（合體詠唱）精確倍率：2人 4倍、3人 6倍、4人 8倍 ══
export const COMBO_MULTIPLIER = Object.freeze({
  1: 1.0,
  2: 4.0,
  3: 6.0,
  4: 8.0,
});

// 保留舊鍵相容
export const COMBO_SPELLS = Object.freeze({
  fire:  { id: "sp_fire_2",  name: "火・業火陣", element: "火", color: "#d63b2f", glow: "rgba(214,59,47,0.45)", mpCost: 8, basePower: 34, chantLine: "聚炎於核，以烈火焚盡邪穢！" },
  water: { id: "sp_water_1", name: "水・蒼濤陣", element: "水", color: "#2b6cb0", glow: "rgba(43,108,176,0.45)", mpCost: 6, basePower: 32, chantLine: "引滄溟之濤，蕩滌前方妖魔！" },
  wind:  { id: "sp_wind_2",  name: "風・櫻嵐陣", element: "風", color: "#c95b7a", glow: "rgba(201,91,122,0.45)", mpCost: 8, basePower: 33, chantLine: "化萬千櫻刃，隨疾風斬斷退路！" },
  earth: { id: "sp_earth_2", name: "土・不動嶽", element: "土", color: "#b7882c", glow: "rgba(183,136,44,0.45)", mpCost: 9, basePower: 36, chantLine: "喚大地金巖，鎮壓眼前強敵！" },
});

// ══ 狀態異常定義（6 種原作核心狀態異常） ══
export const STATUS_EFFECTS = Object.freeze({
  poison:  { id: "poison",  name: "毒",     badge: "毒", color: "#7b3fa0", turns: 4, desc: "每回合結束損失 8% 最大體力。" },
  venom:   { id: "venom",   name: "猛毒",   badge: "猛", color: "#521d73", turns: 4, desc: "每回合結束損失 16% 最大體力，極為危險！" },
  confuse: { id: "confuse", name: "混亂",   badge: "亂", color: "#d97706", turns: 3, desc: "行動時有機率敵我不分地出手，可能攻擊同伴或自己。" },
  seal:    { id: "seal",    name: "封印",   badge: "封", color: "#4b5563", turns: 3, desc: "術力遭到封鎖，期間無法詠唱術法與併せ。" },
  stun:    { id: "stun",    name: "行動不能", badge: "痺", color: "#2563eb", turns: 2, desc: "陷入麻痺／沉眠，本回合無法採取任何行動。" },
  burn:    { id: "burn",    name: "炎",     badge: "炎", color: "#dc2626", turns: 3, desc: "烈火灼身，每回合損失 10% 體力且防禦下降 20%。" },
});

// ══ 狀態異常免疫與抗性公開 API（可供初啼恩賜／裝備／加護統一對接） ══
const _statusImmunityHooks = [];

/**
 * 註冊外部狀態免疫檢查函式（例如初啼恩賜分支可直接註冊：(member, statusId) => boolean）
 */
export function registerStatusImmunityHook(fn) {
  if (typeof fn === "function" && !_statusImmunityHooks.includes(fn)) {
    _statusImmunityHooks.push(fn);
  }
}

/**
 * 取得族人（或戰鬥單位）目前所有免疫的狀態 ID 集合
 */
export function getMemberStatusImmunities(memberOrUnit, customItems = []) {
  const member = memberOrUnit?.member || memberOrUnit;
  const set = new Set();
  if (!member) return set;

  // 1) 裝備（武器／防具／飾品／解放記念道具）
  const eq = member.equipment || {};
  for (const slot of ["weapon", "armor", "accessory"]) {
    const id = eq[slot];
    if (!id) continue;
    const item = getItemById(id, customItems);
    if (Array.isArray(item?.statusImmunities)) {
      for (const st of item.statusImmunities) set.add(st);
    }
  }

  // 1.5) 特注武具附加能力（封印防止／毒防止／混亂防止）；受咒時不生效
  for (const ab of getMemberHeirloomAbilities(member, customItems)) {
    if (ab.kind === "immune") ab.statuses.forEach(s => set.add(s));
  }

  // 2) 初啼恩賜（blessing 分支對接：支援多種欄位命名與九尾狐守り）
  const bl = member.blessing || member.firstCryBlessing || null;
  if (bl) {
    if (Array.isArray(bl.statusImmunities)) bl.statusImmunities.forEach(s => set.add(s));
    if (Array.isArray(bl.immuneStatuses)) bl.immuneStatuses.forEach(s => set.add(s));
    if (typeof bl.immuneStatus === "string") set.add(bl.immuneStatus);
    if (bl.effect === "seal_immune" || bl.type === "seal_immune" || bl.id === "kyubi_seal_guard" || bl.id === "kyubi" || String(bl.name || "").includes("九尾狐守")) {
      set.add("seal");
    }
    if (bl.effect === "poison_immune") { set.add("poison"); set.add("venom"); }
    if (bl.effect === "confuse_immune") set.add("confuse");
    if (bl.effect === "stun_immune") set.add("stun");
    if (bl.effect === "burn_immune") set.add("burn");
  }
  return set;
}

/**
 * 檢查族人或戰鬥單位是否對指定狀態異常完全免疫
 */
export function isStatusImmune(memberOrUnit, statusId, customItems = []) {
  if (!memberOrUnit || !statusId) return false;
  const member = memberOrUnit?.member || memberOrUnit;
  const imm = getMemberStatusImmunities(member, customItems);
  if (imm.has("all") || imm.has(statusId)) return true;
  if (statusId === "venom" && imm.has("poison")) return true;
  for (const hook of _statusImmunityHooks) {
    try {
      if (hook(member, statusId) === true) return true;
    } catch (_) {}
  }
  return false;
}

/**
 * 依心之素質估算異常狀態抗性（0 ~ 0.30），心越強越不易中異常
 */
export function getStatusResistChance(memberOrUnit, statusId) {
  const member = memberOrUnit?.member || memberOrUnit;
  if (!member || !statusId) return 0;
  const xin = member.stats?.xin || {};
  const avgXin = ((xin.fire || 10) + (xin.water || 10) + (xin.wind || 10) + (xin.earth || 10)) / 4;
  return Math.min(0.28, Math.max(0, (avgXin - 14) * 0.0045));
}

// ══ 完整 16 種術表（需先取得卷物，翌月素質達標才習得） ══
export const SPELLS_CATALOG = Object.freeze([
  // 火系
  { id: "sp_fire_1",   name: "紅炎",   element: "火", color: "#d63b2f", category: "attack",  targetType: "single",      mpCost: 4,  basePower: 26, reqDim: "ji",  reqEl: "fire",  reqVal: 12, canCombo: true,  statusEffect: { id: "burn", chance: 0.25 }, dungeonEffect: null,      scrollId: "scroll_fire_1",   scrollName: "紅炎之卷",   desc: "凝火焚擊敵單體，有機率附加【炎】狀態（可併せ）。" },
  { id: "sp_fire_2",   name: "業火陣", element: "火", color: "#b82c22", category: "attack",  targetType: "all",         mpCost: 9,  basePower: 32, reqDim: "xin", reqEl: "fire",  reqVal: 22, canCombo: true,  statusEffect: { id: "burn", chance: 0.35 }, dungeonEffect: null,      scrollId: "scroll_fire_2",   scrollName: "業火陣之卷", desc: "喚起朱紅業火席捲敵全體，附帶【炎】灼傷（可併せ）。" },
  { id: "sp_buff_atk", name: "梵火",   element: "火", color: "#e06d2c", category: "buff",    targetType: "ally_single", mpCost: 5,  basePower: 0,  reqDim: "xin", reqEl: "fire",  reqVal: 16, canCombo: false, buffStat: "atk", buffRatio: 0.25, dungeonEffect: null,      scrollId: "scroll_buff_atk", scrollName: "梵火之卷",   desc: "點燃戰意使我方單體攻擊 +25%（輔助術不可併せ，可重ねがけ疊加至 3 層）。" },
  // 水系
  { id: "sp_heal_1",   name: "圓水",   element: "水", color: "#2b6cb0", category: "heal",    targetType: "ally_single", mpCost: 4,  basePower: 38, reqDim: "ji",  reqEl: "water", reqVal: 10, canCombo: true,  statusEffect: null, dungeonEffect: null,      scrollId: "scroll_heal_1",   scrollName: "圓水之卷",   desc: "以清泉靈水回復我方單體體力（可併せ大幅倍增回復量）。" },
  { id: "sp_heal_all", name: "春泉",   element: "水", color: "#1d8aa8", category: "heal",    targetType: "ally_all",    mpCost: 9,  basePower: 32, reqDim: "xin", reqEl: "water", reqVal: 22, canCombo: true,  statusEffect: null, dungeonEffect: null,      scrollId: "scroll_heal_all", scrollName: "春泉之卷",   desc: "湧出春風泉露回復我方全體體力（可併せ）。" },
  { id: "sp_cure",     name: "清露",   element: "水", color: "#3b9ab2", category: "heal",    targetType: "ally_all",    mpCost: 5,  basePower: 0,  reqDim: "ji",  reqEl: "water", reqVal: 16, canCombo: false, curesStatus: true, dungeonEffect: null,      scrollId: "scroll_cure",     scrollName: "清露之卷",   desc: "淨化我方全體所有異常狀態（毒、猛毒、混亂、封印、行動不能、炎）。" },
  { id: "sp_water_1",  name: "蒼濤",   element: "水", color: "#1f5a96", category: "attack",  targetType: "row",         mpCost: 6,  basePower: 28, reqDim: "ji",  reqEl: "water", reqVal: 18, canCombo: true,  statusEffect: null, dungeonEffect: null,      scrollId: "scroll_water_1",  scrollName: "蒼濤之卷",   desc: "召喚滄溟狂濤沖刷敵方整列（可併せ）。" },
  { id: "sp_revive",   name: "返魂露", element: "水", color: "#38a3a5", category: "revive",  targetType: "ally_ko",     mpCost: 12, basePower: 45, reqDim: "xin", reqEl: "water", reqVal: 28, canCombo: false, statusEffect: null, dungeonEffect: null,      scrollId: "scroll_revive",   scrollName: "返魂露之卷", desc: "喚回戰鬥不能的隊友並回復體力（若隊長倒下則已敗走，限救治其他隊員）。" },
  // 風系（含迷宮移動術）
  { id: "sp_wind_1",   name: "疾風刃", element: "風", color: "#2d8a68", category: "attack",  targetType: "row",         mpCost: 6,  basePower: 27, reqDim: "ji",  reqEl: "wind",  reqVal: 15, canCombo: true,  statusEffect: null, dungeonEffect: null,      scrollId: "scroll_wind_1",   scrollName: "疾風刃之卷", desc: "以無形風刃橫掃敵方整列（可併せ）。" },
  { id: "sp_wind_2",   name: "櫻嵐",   element: "風", color: "#c95b7a", category: "attack",  targetType: "all",         mpCost: 9,  basePower: 31, reqDim: "xin", reqEl: "wind",  reqVal: 24, canCombo: true,  statusEffect: null, dungeonEffect: null,      scrollId: "scroll_wind_2",   scrollName: "櫻嵐之卷",   desc: "萬千櫻刃隨暴風席捲敵全體（可併せ）。" },
  { id: "sp_haste",    name: "速風",   element: "風", color: "#159a8c", category: "buff",    targetType: "ally_all",    mpCost: 5,  basePower: 0,  reqDim: "ji",  reqEl: "wind",  reqVal: 14, canCombo: false, buffStat: "spd", buffRatio: 0.25, dungeonEffect: "haste",   scrollId: "scroll_haste",    scrollName: "速風之卷",   desc: "【戰鬥】我方全體敏捷 +25%（可重ねがけ）；【迷宮】大幅加速探索移動 12 秒！" },
  { id: "sp_stealth",  name: "陽炎",   element: "風", color: "#689f77", category: "buff",    targetType: "ally_all",    mpCost: 6,  basePower: 0,  reqDim: "xin", reqEl: "wind",  reqVal: 18, canCombo: false, buffStat: "def", buffRatio: 0.15, dungeonEffect: "stealth", scrollId: "scroll_stealth",  scrollName: "陽炎之卷",   desc: "【戰鬥】提升全隊閃避與防禦（可重ねがけ）；【迷宮】隱匿身形 10 秒防止妖魔追擊！" },
  // 土系
  { id: "sp_earth_1",  name: "磐石擊", element: "土", color: "#b7882c", category: "attack",  targetType: "single",      mpCost: 5,  basePower: 30, reqDim: "ji",  reqEl: "earth", reqVal: 14, canCombo: true,  statusEffect: null, dungeonEffect: null,      scrollId: "scroll_earth_1",  scrollName: "磐石擊之卷", desc: "召出巨巖重砸敵單體（可併せ）。" },
  { id: "sp_buff_def", name: "石猿",   element: "土", color: "#9c7225", category: "buff",    targetType: "ally_all",    mpCost: 5,  basePower: 0,  reqDim: "xin", reqEl: "earth", reqVal: 16, canCombo: false, buffStat: "def", buffRatio: 0.25, dungeonEffect: null,      scrollId: "scroll_buff_def", scrollName: "石猿之卷",   desc: "使我方全體防禦 +25%（輔助術不可併せ，可重ねがけ疊加至 3 層）。" },
  { id: "sp_earth_2",  name: "不動嶽", element: "土", color: "#8c5a18", category: "attack",  targetType: "all",         mpCost: 10, basePower: 35, reqDim: "xin", reqEl: "earth", reqVal: 26, canCombo: true,  statusEffect: null, dungeonEffect: null,      scrollId: "scroll_earth_2",  scrollName: "不動嶽之卷", desc: "古嶽巨巖從天鎮壓敵全體（可併せ）。" },
  // 異常／迷宮特化系
  { id: "sp_sleep",    name: "眠霧",   element: "水", color: "#4e67a8", category: "debuff",  targetType: "all",         mpCost: 6,  basePower: 0,  reqDim: "ji",  reqEl: "water", reqVal: 15, canCombo: false, statusEffect: { id: "stun", chance: 0.55 }, dungeonEffect: "freeze",  scrollId: "scroll_sleep",    scrollName: "眠霧之卷",   desc: "【戰鬥】令敵全體有機率陷入【行動不能】；【迷宮】定住場上所有敵人 8 秒！" },
  { id: "sp_disarm",   name: "破光",   element: "風", color: "#d49b2a", category: "debuff",  targetType: "single",      mpCost: 4,  basePower: 14, reqDim: "ji",  reqEl: "wind",  reqVal: 13, canCombo: false, statusEffect: { id: "seal", chance: 0.55 }, dungeonEffect: "disarm",  scrollId: "scroll_disarm",   scrollName: "破光之卷",   desc: "【戰鬥】光刃封印敵人術法【封印】；【迷宮】解除本層所有寶箱陷阱！" },
  { id: "sp_poison",   name: "瘴毒",   element: "土", color: "#7b3fa0", category: "debuff",  targetType: "single",      mpCost: 5,  basePower: 16, reqDim: "ji",  reqEl: "earth", reqVal: 16, canCombo: false, statusEffect: { id: "poison", chance: 0.7 }, dungeonEffect: null,     scrollId: "scroll_poison",   scrollName: "瘴毒之卷",   desc: "散播劇毒瘴氣，使敵人陷入【毒】狀態持續失血。" },
]);

export function getSpellById(id) {
  return SPELLS_CATALOG.find(s => s.id === id) || null;
}

export function getSpellByScrollId(scrollId) {
  return SPELLS_CATALOG.find(s => s.scrollId === scrollId) || null;
}

// ══ 道具庫：裝備(8職)、消耗品(迷宮+戰鬥)、職業指南書、珍品(授與忠誠)、術之卷物 ══
export const ITEMS_CATALOG = Object.freeze([
  // 劍士武器
  { id: "wp_sw_1", name: "赤鐵雙手大劍", slot: "weapon", job: "swordsman", tier: 1, element: "無", specialEffect: "無特殊效果（穩健重斬）", sellPrice: 45, buyPrice: 90, shopReqLv: 1, icon: "assets/items/032_雙手巨劍.png", stats: { atk: 6 }, desc: "厚實赤鐵鍛造的劍士大劍，刃身沉穩，適合初出茅廬的劍士斬破敵方前衛。" },
  { id: "wp_sw_2", name: "斬馬太刀", slot: "weapon", job: "swordsman", tier: 2, element: "風", specialEffect: "疾風一閃・會心率微升", sellPrice: 95, buyPrice: 190, shopReqLv: 2, icon: "assets/items/034_斬馬大刀.png", stats: { atk: 11, spd: 2 }, desc: "鋒利無匹的長刀，收刀與斬擊行雲流水，一閃足以破甲。" },
  { id: "wp_sw_3", name: "精鍛斬馬刀", slot: "weapon", job: "swordsman", tier: 3, element: "火", specialEffect: "對妖鬼特攻 +15%", sellPrice: 170, buyPrice: 340, shopReqLv: 4, icon: "assets/items/038_精鍛斬馬大刀.png", stats: { atk: 16, spd: 3 }, desc: "百煉成鋼的精鍛名刀，刀身隱現朱紅炎光，專斬迷宮妖鬼。" },
  { id: "wp_sw_4", name: "名匠雙手巨劍", slot: "weapon", job: "swordsman", tier: 4, element: "土", specialEffect: "重鎧壓制・防禦同步提升", sellPrice: 280, buyPrice: 560, shopReqLv: 6, icon: "assets/items/040_名匠雙手巨劍.png", stats: { atk: 23, def: 3 }, desc: "城下名匠傾注魂火所鑄，重斬足以裂石，架刀亦可護身。" },
  { id: "wp_sw_5", name: "神符煉魔大劍", slot: "weapon", job: "swordsman", tier: 5, element: "火", specialEffect: "對【大將】特攻 +25%・附帶術力增幅", sellPrice: 450, buyPrice: 920, shopReqLv: 8, icon: "assets/items/126_煉魔符機大劍.png", stats: { atk: 30, mag: 6 }, desc: "刻滿古神符紋的傳說大劍，出鞘時赤炎翻湧，專斬諸界大將。" },
  // 長槍武器
  { id: "wp_ln_1", name: "破陣長刃槍", slot: "weapon", job: "lancer", tier: 1, element: "無", specialEffect: "前後貫穿突刺（可直穿後列）", sellPrice: 48, buyPrice: 96, shopReqLv: 1, icon: "assets/items/033_巨刃.png", stats: { atk: 6, spd: 2 }, desc: "適合貫穿敵方前後兩列的長柄利刃，為長槍手基本裝備。" },
  { id: "wp_ln_2", name: "精鍛貫雲槍", slot: "weapon", job: "lancer", tier: 2, element: "風", specialEffect: "先制身法強化・貫穿傷害穩定", sellPrice: 105, buyPrice: 210, shopReqLv: 2, icon: "assets/items/037_精鍛巨刃.png", stats: { atk: 12, spd: 4 }, desc: "槍尖流轉寒光，突刺如疾風直貫敵陣深處。" },
  { id: "wp_ln_3", name: "灰岩破甲長槍", slot: "weapon", job: "lancer", tier: 3, element: "土", specialEffect: "破甲重擊・對重裝敵人傷害 +20%", sellPrice: 185, buyPrice: 370, shopReqLv: 4, icon: "assets/items/039_精鍛灰岩重劍.png", stats: { atk: 18, def: 4 }, desc: "沉重如山的秘岩長槍，揮刺之間貫穿重甲如紙。" },
  { id: "wp_ln_4", name: "聖紋貫日神槍", slot: "weapon", job: "lancer", tier: 4, element: "水", specialEffect: "神域祝禱・對怨靈妖魔特攻 +20%", sellPrice: 310, buyPrice: 620, shopReqLv: 7, icon: "assets/items/063_朝聖者之杖.png", stats: { atk: 24, mag: 6 }, desc: "纏繞神域祝禱之力的聖紋長槍，一擊貫穿陣線震懾全場。" },
  // 弓手武器
  { id: "wp_ar_1", name: "樺木和弓", slot: "weapon", job: "archer", tier: 1, element: "無", specialEffect: "無視前排直狙後列【大將】", sellPrice: 45, buyPrice: 90, shopReqLv: 1, icon: "assets/items/051_樺木長弓.png", stats: { atk: 6, spd: 3 }, desc: "輕巧靈敏的入門和弓，可安穩站於後排精準狙擊敵方大將。" },
  { id: "wp_ar_2", name: "紫杉強弓", slot: "weapon", job: "archer", tier: 2, element: "風", specialEffect: "疾矢追風・出手速度大幅提升", sellPrice: 100, buyPrice: 200, shopReqLv: 2, icon: "assets/items/052_紫杉長弓.png", stats: { atk: 11, spd: 5 }, desc: "彈性絕佳的紫杉古木弓，弦放之間箭矢疾如流星。" },
  { id: "wp_ar_3", name: "龍骨狙擊長弓", slot: "weapon", job: "archer", tier: 3, element: "風", specialEffect: "對大將必殺率提升・對飛行妖魔 +20%", sellPrice: 190, buyPrice: 380, shopReqLv: 4, icon: "assets/items/056_精鍛龍骨長弓.png", stats: { atk: 18, spd: 6 }, desc: "取遠古龍骨雕琢而成的長弓，專為斬首敵方大將而生。" },
  { id: "wp_ar_4", name: "名匠破雲神弓", slot: "weapon", job: "archer", tier: 4, element: "水", specialEffect: "破雲貫穿・高命中狙擊", sellPrice: 300, buyPrice: 600, shopReqLv: 6, icon: "assets/items/058_名匠長弓.png", stats: { atk: 25, spd: 8 }, desc: "百步穿楊的名匠傑作，弦響之際便已分出勝負。" },
  { id: "wp_ar_5", name: "金石符導神弓", slot: "weapon", job: "archer", tier: 5, element: "火", specialEffect: "符紋導矢・攻擊與術法雙重特化", sellPrice: 460, buyPrice: 920, shopReqLv: 8, icon: "assets/items/129_金石符導弓.png", stats: { atk: 31, mag: 8, spd: 8 }, desc: "金箔與符石導引箭勢的頂級神弓，箭落必穿妖核。" },
  // 大筒武器
  { id: "wp_cn_1", name: "祈禱靈筒", slot: "weapon", job: "cannon", tier: 1, element: "火", specialEffect: "可切換散彈(全體)／單發(重創)", sellPrice: 55, buyPrice: 110, shopReqLv: 2, icon: "assets/items/059_見習祈禱杖.png", stats: { mag: 7, atk: 3 }, desc: "匯聚靈力轟擊敵方的初階大筒，掃蕩雜魚與轟擊大將兩相宜。" },
  { id: "wp_cn_2", name: "日輪轟雷筒", slot: "weapon", job: "cannon", tier: 2, element: "火", specialEffect: "日輪炎爆・對水屬性敵人增傷", sellPrice: 120, buyPrice: 240, shopReqLv: 3, icon: "assets/items/062_日輪短杖.png", stats: { mag: 13, atk: 5 }, desc: "銘刻日輪紋章的靈砲，砲口火光耀目震懾妖魔。" },
  { id: "wp_cn_3", name: "白金聖炎大筒", slot: "weapon", job: "cannon", tier: 3, element: "水", specialEffect: "聖炎彈幕・合體詠唱威力微升", sellPrice: 210, buyPrice: 420, shopReqLv: 5, icon: "assets/items/066_白金聖杖.png", stats: { mag: 20, atk: 8 }, desc: "白金鑄造的巨型靈筒，彈幕覆蓋整個戰場無所遁形。" },
  { id: "wp_cn_4", name: "藍晶煉爐神筒", slot: "weapon", job: "cannon", tier: 5, element: "水", specialEffect: "禁忌靈砲・全場毀滅砲擊", sellPrice: 480, buyPrice: 960, shopReqLv: 8, icon: "assets/items/127_藍晶煉爐杖.png", stats: { mag: 29, atk: 10 }, desc: "內置藍晶核心的禁忌神砲，一發足以震山撼地。" },
  // 薙刀／壞屋／拳法／踊屋武器
  { id: "wp_ng_1", name: "櫻紋長柄薙刀", slot: "weapon", job: "naginata", tier: 1, element: "風", specialEffect: "橫掃敵方前列全體", sellPrice: 52, buyPrice: 104, shopReqLv: 2, icon: "assets/items/034_斬馬大刀.png", stats: { atk: 7, spd: 3 }, desc: "刀身修長優雅的和風薙刀，一揮即能橫掃前列妖魔。" },
  { id: "wp_ng_2", name: "月華流光薙刀", slot: "weapon", job: "naginata", tier: 3, element: "水", specialEffect: "前列橫掃＋術力增幅", sellPrice: 185, buyPrice: 370, shopReqLv: 5, icon: "assets/items/038_精鍛斬馬大刀.png", stats: { atk: 17, spd: 5, mag: 4 }, desc: "如新月般鋒利的精鍛薙刀，進可橫掃敵陣，退可護衛隊友。" },
  { id: "wp_bk_1", name: "碎岩重戰槌", slot: "weapon", job: "breaker", tier: 1, element: "土", specialEffect: "破甲重擊・有機率降低敵防禦", sellPrice: 55, buyPrice: 110, shopReqLv: 2, icon: "assets/items/039_精鍛灰岩重劍.png", stats: { atk: 10, def: 2 }, desc: "沉重無比的破甲戰槌，命中之際連重鎧大將亦會碎甲。" },
  { id: "wp_bk_2", name: "金剛裂山巨斧", slot: "weapon", job: "breaker", tier: 3, element: "土", specialEffect: "超高傷害・破防特化", sellPrice: 205, buyPrice: 410, shopReqLv: 5, icon: "assets/items/040_名匠雙手巨劍.png", stats: { atk: 22, def: 4 }, desc: "傳說名匠鍛造的裂山巨斧，揮擊威力冠絕全職。" },
  { id: "wp_mk_1", name: "赤銅靈核手甲", slot: "weapon", job: "monk", tier: 1, element: "火", specialEffect: "高速連擊・高機率二連打", sellPrice: 50, buyPrice: 100, shopReqLv: 2, icon: "assets/items/097_幸運石.png", stats: { atk: 7, spd: 6 }, desc: "貼合史萊姆核體的赤銅拳套，出拳如電連擊不絕。" },
  { id: "wp_mk_2", name: "修羅破空拳甲", slot: "weapon", job: "monk", tier: 3, element: "風", specialEffect: "疾風連打・大幅提升會心與速度", sellPrice: 190, buyPrice: 380, shopReqLv: 5, icon: "assets/items/086_水晶戒指.png", stats: { atk: 18, spd: 10 }, desc: "灌注疾風魂力的修羅拳甲，瞬間傾瀉暴雨般的拳勁。" },
  { id: "wp_dn_1", name: "朱櫻祈舞鐵扇", slot: "weapon", job: "dancer", tier: 1, element: "風", specialEffect: "全體扇舞攻擊＋術法強化", sellPrice: 52, buyPrice: 104, shopReqLv: 2, icon: "assets/items/062_日輪短杖.png", stats: { mag: 8, atk: 4, spd: 4 }, desc: "以赤鐵為骨、和紙為面的祭典舞扇，翩然揮舞間席捲全場。" },
  { id: "wp_dn_2", name: "神樂金箔大扇", slot: "weapon", job: "dancer", tier: 3, element: "火", specialEffect: "全體神樂扇舞・強化併せ術威力", sellPrice: 200, buyPrice: 400, shopReqLv: 5, icon: "assets/items/066_白金聖杖.png", stats: { mag: 19, atk: 8, spd: 7 }, desc: "神社祭典專用金箔舞扇，揮舞之時如櫻吹雪焚盡妖魔。" },
  // 防具
  { id: "ar_1", name: "旅人和風布衣", slot: "armor", tier: 1, element: "無", specialEffect: "輕便耐穿（全職業通用）", sellPrice: 40, buyPrice: 80, shopReqLv: 1, icon: "assets/items/068_旅人布衣.png", stats: { def: 5, maxHp: 12 }, desc: "輕便耐穿的旅途常服，能為初入迷宮的史萊姆抵擋皮肉之傷。" },
  { id: "ar_2", name: "赤岩鎖子羽織", slot: "armor", tier: 2, element: "土", specialEffect: "減輕物理斬擊傷害", sellPrice: 90, buyPrice: 180, shopReqLv: 2, icon: "assets/items/070_赤岩鎖衣.png", stats: { def: 10, maxHp: 22 }, desc: "赤鐵環扣編織的輕鎧羽織，兼顧防禦與靈活身法。" },
  { id: "ar_3", name: "精鍛鎮魔大鎧", slot: "armor", tier: 3, element: "土", specialEffect: "重鎧護身・大幅提升體力上限", sellPrice: 175, buyPrice: 350, shopReqLv: 4, icon: "assets/items/072_監視者重鎧.png", stats: { def: 16, maxHp: 38 }, desc: "前排主戰族人必備的重裝鎮魔鎧，穩扛迷宮大將重擊。" },
  { id: "ar_4", name: "緋紅靈核戰袍", slot: "armor", tier: 4, element: "火", specialEffect: "火焰加護・同步增幅魔力與防禦", sellPrice: 295, buyPrice: 590, shopReqLv: 6, icon: "assets/items/122_黑煉符殼甲.png", stats: { def: 22, mag: 6, maxHp: 52 }, desc: "以神域緋絲織就的戰袍，流光護體且能增幅術法威力。" },
  // 飾品
  { id: "ac_2", name: "水晶靈核戒", slot: "accessory", tier: 2, element: "水", specialEffect: "增幅合體詠唱與術法傷害", sellPrice: 115, buyPrice: 230, shopReqLv: 3, icon: "assets/items/086_水晶戒指.png", stats: { mag: 9, spd: 4 }, desc: "能與史萊姆靈核共振的晶戒，顯著提升術法與合體詠唱威力。" },
  { id: "ac_3", name: "水晶鎮魂護符", slot: "accessory", tier: 3, element: "水", specialEffect: "鎮魂護核・降低戰敗健康度耗損", sellPrice: 195, buyPrice: 390, shopReqLv: 5, icon: "assets/items/091_水晶護符.png", stats: { def: 10, maxHp: 25 }, desc: "守護一族魂核不滅的淨化護符，深受年邁族人珍視。" },
  { id: "ac_4", name: "監視者之眼", slot: "accessory", tier: 4, element: "風", specialEffect: "洞察破綻・大幅強化攻擊與速度", sellPrice: 310, buyPrice: 620, shopReqLv: 7, icon: "assets/items/092_監視者之眼.png", stats: { atk: 12, spd: 8 }, desc: "能看穿敵方大將弱點的秘寶飾品，斬首戰術核心裝備。" },
  { id: "ac_5", name: "福緣幸運石", slot: "accessory", tier: 2, element: "土", specialEffect: "全能力均衡提升・戰意高昂", sellPrice: 110, buyPrice: 220, shopReqLv: 2, icon: "assets/items/097_幸運石.png", stats: { atk: 4, def: 4, spd: 4 }, desc: "深受族人喜愛的護身石，佩戴時攻守敏均衡強化。" },
  // 迷宮探索秘寶
  { id: "cs_time_flute", name: "時光回溯之笛", slot: "consumable", exploreItem: true, tier: 2, element: "風", specialEffect: "迷宮專用：立即將火時計回復至全滿 8 格", sellPrice: 120, buyPrice: 240, shopReqLv: 3, icon: "assets/items/110_心願星砂.png", effect: { torchRestore: TIME_FLUTE_RESTORE_SEGMENTS }, desc: "流傳於古神殿的時砂骨笛。在迷宮探索中吹響可倒轉火把時間，爭取衝刺深層與討伐大將的寶貴時機！" },
  { id: "cs_fever_torch", name: "熱狂火炬", slot: "consumable", exploreItem: true, tier: 3, element: "火", specialEffect: "迷宮專用：立刻點燃朱紅熱火 2 格（掉寶＆奉納×2）", sellPrice: 150, buyPrice: 300, shopReqLv: 4, icon: "assets/items/109_成長果實.png", effect: { feverBoost: 2 }, desc: "浸過神獸秘油的朱紅火炬。迷宮中使用可立刻燃起 2 格朱紅熱火時段，期間戰利品稀有格激增、奉納點雙倍！" },
  // 戰鬥＆平時消耗品（支援戰鬥中使用）
  { id: "cs_heal_s", name: "神水回復丸", slot: "consumable", battleItem: true, tier: 1, element: "水", specialEffect: "戰鬥／平時：回復單體 65 點體力", sellPrice: 25, buyPrice: 50, shopReqLv: 1, icon: "assets/items/111_月光露.png", effect: { battleHeal: 65, hp: 65 }, desc: "城下藥屋常備的和風藥丸，戰鬥中可立即為傷員回復體力。" },
  { id: "cs_heal_all", name: "百草神露壺", slot: "consumable", battleItem: true, tier: 3, element: "水", specialEffect: "戰鬥／平時：回復全體 70 點體力", sellPrice: 90, buyPrice: 180, shopReqLv: 3, icon: "assets/items/112_彩虹月光露.png", effect: { battleHealAll: 70, partyHp: 70 }, desc: "以百種靈草熬製的甘露，戰場上傾注可立即穩住全隊血線。" },
  { id: "cs_cure_status", name: "萬能解毒清心散", slot: "consumable", battleItem: true, tier: 1, element: "水", specialEffect: "戰鬥專用：解除我方全體所有狀態異常（毒／混亂／封印／炎等）", sellPrice: 30, buyPrice: 60, shopReqLv: 1, icon: "assets/items/091_水晶護符.png", effect: { cureStatus: true }, desc: "一撮即可驅散毒瘴、混亂、封印與灼炎的清心秘藥。" },
  { id: "cs_cure_poison", name: "解毒清露", slot: "consumable", battleItem: true, tier: 1, element: "水", specialEffect: "戰鬥專用：解除我方全體【毒】與【猛毒】", sellPrice: 18, buyPrice: 36, shopReqLv: 1, icon: "assets/items/111_月光露.png", effect: { cureStatuses: ["poison", "venom"] }, desc: "萃取山泉藥草的解毒露，能迅速洗淨妖魔施放的劇毒。" },
  { id: "cs_cure_seal",   name: "解封靈符水", slot: "consumable", battleItem: true, tier: 1, element: "風", specialEffect: "戰鬥專用：解除我方全體【封印】恢復詠唱", sellPrice: 20, buyPrice: 40, shopReqLv: 1, icon: "assets/items/110_心願星砂.png", effect: { cureStatuses: ["seal"] }, desc: "破除術力枷鎖的靈符聖水，讓遭封印的族人重拾詠唱之力。" },
  { id: "cs_cure_mind",   name: "鎮靜安神露", slot: "consumable", battleItem: true, tier: 2, element: "水", specialEffect: "戰鬥專用：解除我方全體【混亂】與【行動不能】", sellPrice: 24, buyPrice: 48, shopReqLv: 2, icon: "assets/items/112_彩虹月光露.png", effect: { cureStatuses: ["confuse", "stun"] }, desc: "散發清冽幽香的安神露，能喚醒陷入錯亂與麻痺的同伴。" },
  { id: "ac_ward_seal",   name: "岩戶解封腕環", slot: "accessory", tier: 2, element: "土", specialEffect: "完全免疫【封印】狀態・魔力 +4", sellPrice: 110, buyPrice: 220, shopReqLv: 2, icon: "assets/items/084_銀戒指.png", stats: { mag: 4, def: 2 }, statusImmunities: ["seal"], desc: "刻有破封神紋的護符腕環，配戴者永不受封印術影響。" },
  { id: "ac_ward_poison", name: "蝮蛇辟毒環", slot: "accessory", tier: 2, element: "水", specialEffect: "完全免疫【毒／猛毒】・體力 +16", sellPrice: 105, buyPrice: 210, shopReqLv: 2, icon: "assets/items/086_水晶戒指.png", stats: { maxHp: 16, def: 2 }, statusImmunities: ["poison", "venom"], desc: "封存抗毒靈氣的水晶腕環，能阻擋迷宮瘴氣與猛毒侵蝕。" },
  { id: "ac_ward_burn",   name: "炎紋護火環", slot: "accessory", tier: 2, element: "火", specialEffect: "完全免疫【炎】灼傷・防禦 +4", sellPrice: 105, buyPrice: 210, shopReqLv: 2, icon: "assets/items/091_水晶護符.png", stats: { def: 4, atk: 2 }, statusImmunities: ["burn"], desc: "能吸收烈焰熱浪的赤晶護環，防止灼燒與破防效果。" },
  { id: "ac_ward_mind",   name: "清心止亂護符", slot: "accessory", tier: 3, element: "風", specialEffect: "完全免疫【混亂／行動不能】・敏捷 +4", sellPrice: 140, buyPrice: 280, shopReqLv: 3, icon: "assets/items/092_監視者之眼.png", stats: { spd: 4, mag: 3 }, statusImmunities: ["confuse", "stun"], desc: "澄澈如鏡的護心靈石，使配戴者免受幻惑與麻痺干擾。" },
  { id: "cs_revive", name: "返魂靈丹", slot: "consumable", battleItem: true, tier: 3, element: "水", specialEffect: "戰鬥專用：復活倒下的隊友並回復 60% 體力", sellPrice: 110, buyPrice: 220, shopReqLv: 3, icon: "assets/items/110_心願星砂.png", effect: { revive: 0.6 }, desc: "秘傳返魂之丹，能在激戰中喚醒倒下的族人（隊長倒下時則已敗走）。" },
  { id: "cs_bomb_fire", name: "赤炎爆裂符", slot: "consumable", battleItem: true, tier: 2, element: "火", specialEffect: "戰鬥專用：對敵全體造成 55 點火焰傷害並機率附加【炎】", sellPrice: 55, buyPrice: 110, shopReqLv: 2, icon: "assets/items/109_成長果實.png", effect: { battleDamageAll: 55, statusId: "burn" }, desc: "封存烈火魂力的戰鬥靈符，擲出後瞬間引爆覆蓋敵全軍！" },
  { id: "cs_1", name: "月光延壽露", slot: "consumable", battleItem: true, tier: 2, element: "水", specialEffect: "立即回復單一族人 40 點健康度與 60 點體力", sellPrice: 80, buyPrice: 160, shopReqLv: 2, icon: "assets/items/111_月光露.png", effect: { health: 40, hp: 60, battleHeal: 80 }, desc: "珍貴的月光秘藥，能立即撫平施展奧義或倒地所造成的健康度折損。" },
  { id: "cs_2", name: "彩虹鎮魂秘露", slot: "consumable", battleItem: true, tier: 4, element: "水", specialEffect: "全體存活族人回復 50 點健康度與 100 點體力", sellPrice: 220, buyPrice: 440, shopReqLv: 5, icon: "assets/items/112_彩虹月光露.png", effect: { partyHealth: 50, partyHp: 100, battleHealAll: 110 }, desc: "七彩神露，一飲便能讓全族人恢復巔峰健康度與體力！" },
  { id: "cs_3", name: "血脈成長靈果", slot: "consumable", tier: 3, element: "土", specialEffect: "族人永久獲得攻擊＋4、魔力＋4", sellPrice: 160, buyPrice: 320, shopReqLv: 4, icon: "assets/items/109_成長果實.png", effect: { permAtk: 4, permMag: 4 }, desc: "蘊含神域靈氣的珍果，服下後可永久激發史萊姆體內的戰鬥潛能。" },
  { id: "cs_4", name: "心願星砂供品", slot: "consumable", tier: 2, element: "無", specialEffect: "立即轉化為 +120 奉納點", sellPrice: 90, buyPrice: 180, shopReqLv: 2, icon: "assets/items/110_心願星砂.png", effect: { soulFire: 120 }, desc: "獻給神龕的星砂供品，能立刻轉化為神殿交神所需的奉納魂火！" },
  // 珍品・名品（授與族人提升忠誠度，防止離家出走）
  { id: "tr_tea",     name: "京燒抹茶碗", slot: "treasure", tier: 1, element: "無", specialEffect: "授與族人：忠誠度 +16", sellPrice: 60,  buyPrice: 120, shopReqLv: 1, icon: "assets/items/097_幸運石.png", effect: { loyalty: 16 }, desc: "釉色溫潤的京燒茶碗，贈與族人可有效安撫士氣、提升忠誠度。" },
  { id: "tr_incense", name: "金蒔繪香盒", slot: "treasure", tier: 2, element: "無", specialEffect: "授與族人：忠誠度 +24", sellPrice: 110, buyPrice: 220, shopReqLv: 2, icon: "assets/items/086_水晶戒指.png", effect: { loyalty: 24 }, desc: "描繪金箔櫻紋的精巧香盒，深受族人喜愛的名品贈禮。" },
  // ══ 神社供物（8 種對應原作神明喜好供物，奉祀神獸最多囤積 4 品） ══
  { id: "of_sake",   name: "神饌醇酒",   slot: "offering", offeringType: "酒",     tier: 1, element: "水", specialEffect: "神社供物：供奉奉祀神獸，戰鬥機率觸發【神之加護】", sellPrice: 30, buyPrice: 60, shopReqLv: 1, icon: "assets/items/111_月光露.png",     desc: "清冽芳醇的神饌清酒，獻於神社神龕可祈求神獸降下戰鬥加護。" },
  { id: "of_mochi",  name: "白玉年糕",   slot: "offering", offeringType: "餅",     tier: 1, element: "土", specialEffect: "神社供物：供奉奉祀神獸，戰鬥機率觸發【神之加護】", sellPrice: 28, buyPrice: 55, shopReqLv: 1, icon: "assets/items/109_成長果實.png",   desc: "細緻軟糯的祭祀白玉年糕，象徵豐饒與祈福。" },
  { id: "of_flower", name: "供神鮮花",   slot: "offering", offeringType: "献花",   tier: 1, element: "風", specialEffect: "神社供物：供奉奉祀神獸，戰鬥機率觸發【神之加護】", sellPrice: 25, buyPrice: 50, shopReqLv: 1, icon: "assets/items/112_彩虹月光露.png", desc: "晨露未乾的櫻蓮供花，花香能令喜好雅緻的神獸欣喜。" },
  { id: "of_rice",   name: "豐收稻穗",   slot: "offering", offeringType: "稲穂",   tier: 1, element: "土", specialEffect: "神社供物：供奉奉祀神獸，戰鬥機率觸發【神之加護】", sellPrice: 28, buyPrice: 55, shopReqLv: 1, icon: "assets/items/110_心願星砂.png",   desc: "金黃飽滿的初穗供米，深得稻荷與大地神獸青睞。" },
  { id: "of_fish",   name: "清流活魚",   slot: "offering", offeringType: "活魚",   tier: 1, element: "水", specialEffect: "神社供物：供奉奉祀神獸，戰鬥機率觸發【神之加護】", sellPrice: 32, buyPrice: 65, shopReqLv: 1, icon: "assets/items/097_幸運石.png",     desc: "剛自清溪捕獲的新鮮活魚，豪爽神獸最愛的山海珍味。" },
  { id: "of_inst",   name: "祭典雅樂器", slot: "offering", offeringType: "楽器",   tier: 2, element: "風", specialEffect: "神社供物：供奉奉祀神獸，戰鬥機率觸發【神之加護】", sellPrice: 38, buyPrice: 75, shopReqLv: 1, icon: "assets/items/091_水晶護符.png",   desc: "音色悠揚的祭祀雅樂器，供奉於神龕可奏響神靈共鳴。" },
  { id: "of_hair",   name: "琉璃髮飾",   slot: "offering", offeringType: "髪飾り", tier: 2, element: "火", specialEffect: "神社供物：供奉奉祀神獸，戰鬥機率觸發【神之加護】", sellPrice: 35, buyPrice: 70, shopReqLv: 1, icon: "assets/items/086_水晶戒指.png",   desc: "點綴琉璃珠玉的精美髮飾，深受高雅神獸鍾愛。" },
  { id: "of_poem",   name: "金箔和歌箋", slot: "offering", offeringType: "和歌",   tier: 2, element: "風", specialEffect: "神社供物：供奉奉祀神獸，戰鬥機率觸發【神之加護】", sellPrice: 32, buyPrice: 65, shopReqLv: 1, icon: "assets/items/084_銀戒指.png",     desc: "題寫祝詞的金箔雅箋，獻給文雅神獸可激起強烈共鳴。" },
  // ══ 神獸解放記念道具（擊破鬼神／解放神獸時獲贈之專屬記念護符） ══
  { id: "lib_kyubi",        name: "九尾狐守玉",     slot: "accessory", isLiberationReward: true, tier: 4, element: "火", specialEffect: "解放記念：完全免疫【封印】・魔力 +7、敏捷 +5",       sellPrice: 220, icon: "assets/items/091_水晶護符.png",   stats: { mag: 7, spd: 5 }, statusImmunities: ["seal"], desc: "解放九尾狐時受贈的稻荷神玉，散發柔和狐火守護術力不被封印。" },
  { id: "lib_orochi",       name: "八岐荒魂戒",     slot: "accessory", isLiberationReward: true, tier: 4, element: "水", specialEffect: "解放記念：攻擊 +9、最大體力 +22",                     sellPrice: 240, icon: "assets/items/086_水晶戒指.png",   stats: { atk: 9, maxHp: 22 }, desc: "解放八岐大蛇時獲得的荒魂之戒，寄宿狂猛蛇神之力。" },
  { id: "lib_kappa",        name: "河童清流玉皿",   slot: "accessory", isLiberationReward: true, tier: 3, element: "水", specialEffect: "解放記念：免疫【炎】・防禦 +6、體力 +24",             sellPrice: 180, icon: "assets/items/097_幸運石.png",     stats: { def: 6, maxHp: 24 }, statusImmunities: ["burn"], desc: "解放河童時贈予的清流寶石，水潤靈氣永不枯竭。" },
  { id: "lib_china_kishin", name: "青玉妖劍佩",     slot: "accessory", isLiberationReward: true, tier: 3, element: "風", specialEffect: "解放記念：攻擊 +8、敏捷 +5",                           sellPrice: 190, icon: "assets/items/084_銀戒指.png",     stats: { atk: 8, spd: 5 }, desc: "解放竹林妖劍鬼神時受贈的青玉劍佩，劍氣凌厲。" },
  { id: "lib_japan_kishin", name: "朱鳥居炎羽墜",   slot: "accessory", isLiberationReward: true, tier: 3, element: "火", specialEffect: "解放記念：免疫【炎】・魔力 +8、攻擊 +5",               sellPrice: 200, icon: "assets/items/091_水晶護符.png",   stats: { mag: 8, atk: 5 }, statusImmunities: ["burn"], desc: "解放朱鳥居炎鬼神時受贈的朱紅羽墜，蘊藏淨火之威。" },
  { id: "lib_greece_kishin",name: "冥犬雙頭腕環",   slot: "accessory", isLiberationReward: true, tier: 4, element: "土", specialEffect: "解放記念：攻擊 +9、防禦 +5",                           sellPrice: 210, icon: "assets/items/086_水晶戒指.png",   stats: { atk: 9, def: 5 }, desc: "解放聖殿冥犬鬼神時獲得的古老青銅腕環。" },
  { id: "lib_norse_kishin", name: "霜嶺蒼狼護符",   slot: "accessory", isLiberationReward: true, tier: 4, element: "風", specialEffect: "解放記念：攻擊 +10、敏捷 +6",                          sellPrice: 230, icon: "assets/items/092_監視者之眼.png", stats: { atk: 10, spd: 6 }, desc: "解放霜嶺巨狼鬼神時獲贈的寒霜狼牙護符。" },
  { id: "lib_egypt_kishin", name: "冥沙法老金環",   slot: "accessory", isLiberationReward: true, tier: 4, element: "土", specialEffect: "解放記念：免疫【毒／猛毒】・魔力 +10、防禦 +6",        sellPrice: 240, icon: "assets/items/084_銀戒指.png",     stats: { mag: 10, def: 6 }, statusImmunities: ["poison", "venom"], desc: "解放冥沙法老鬼神時受贈的黃金聖環，百毒不侵。" },
  { id: "lib_celtic_kishin",name: "迷霧鹿王靈角",   slot: "accessory", isLiberationReward: true, tier: 4, element: "風", specialEffect: "解放記念：免疫【混亂】・敏捷 +9、魔力 +7",             sellPrice: 250, icon: "assets/items/097_幸運石.png",     stats: { spd: 9, mag: 7 }, statusImmunities: ["confuse"], desc: "解放迷霧鹿王鬼神時獲贈的森林靈角，使心神清明。" },
  { id: "lib_india_kishin", name: "金剛修羅戰輪",   slot: "accessory", isLiberationReward: true, tier: 5, element: "火", specialEffect: "解放記念：攻擊 +11、體力 +28",                         sellPrice: 270, icon: "assets/items/086_水晶戒指.png",   stats: { atk: 11, maxHp: 28 }, desc: "解放金剛修羅鬼神時受贈的戰神印環，戰意澎湃。" },
  { id: "lib_meso_kishin",  name: "羽蛇金陽秘環",   slot: "accessory", isLiberationReward: true, tier: 5, element: "風", specialEffect: "解放記念：免疫【行動不能】・魔力 +11、敏捷 +7",        sellPrice: 280, icon: "assets/items/092_監視者之眼.png", stats: { mag: 11, spd: 7 }, statusImmunities: ["stun"], desc: "解放羽蛇祭壇鬼神時獲贈的金陽護環，破除一切束縛。" },
  { id: "lib_generic_relic",name: "神獸解放紀念玉", slot: "accessory", isLiberationReward: true, tier: 3, element: "無", specialEffect: "解放記念：攻擊 +6、防禦 +5、魔力 +6",                  sellPrice: 170, icon: "assets/items/091_水晶護符.png",   stats: { atk: 6, def: 5, mag: 6 }, desc: "神獸重返天界時留下的解放記念靈玉，見證一族的討伐功績。" },
  { id: "tr_jade",    name: "翡翠勾玉佩", slot: "treasure", tier: 3, element: "無", specialEffect: "授與族人：忠誠度 +35", sellPrice: 190, buyPrice: 380, shopReqLv: 4, icon: "assets/items/091_水晶護符.png", effect: { loyalty: 35 }, desc: "晶瑩剔透的古神翡翠勾玉，授與後能大幅挽回低迷忠誠。" },
  // 職業指南書（取得即永久解鎖對應職業）
  { id: "book_cannon",   name: "大筒指南書", slot: "guidebook", unlocksJob: "cannon",   tier: 2, element: "火", specialEffect: "永久解鎖職業【大筒】（重砲全體／單發）", sellPrice: 0, buyPrice: 320, shopReqLv: 3, icon: "assets/items/059_見習祈禱杖.png", desc: "記載靈筒鍛造與彈道操控的秘傳指南書，獲得後新生族人即可就任【大筒】！" },
  { id: "book_naginata", name: "薙刀指南書", slot: "guidebook", unlocksJob: "naginata", tier: 2, element: "風", specialEffect: "永久解鎖職業【薙刀】（前列橫掃）", sellPrice: 0, buyPrice: 300, shopReqLv: 2, icon: "assets/items/034_斬馬大刀.png", desc: "記載長柄薙刀橫掃步法的指南書，獲得後即可培育【薙刀】族人！" },
  { id: "book_breaker",  name: "壞屋指南書", slot: "guidebook", unlocksJob: "breaker",  tier: 3, element: "土", specialEffect: "永久解鎖職業【壞屋】（破甲超高傷）", sellPrice: 0, buyPrice: 380, shopReqLv: 4, icon: "assets/items/039_精鍛灰岩重劍.png", desc: "記載破甲戰斧剛猛之道的指南書，獲得後即可培育【壞屋】族人！" },
  { id: "book_monk",     name: "拳法指南書", slot: "guidebook", unlocksJob: "monk",     tier: 2, element: "火", specialEffect: "永久解鎖職業【拳法】（高速連擊）", sellPrice: 0, buyPrice: 300, shopReqLv: 3, icon: "assets/items/097_幸運石.png", desc: "記載體術連擊奧妙的指南書，獲得後即可培育【拳法】族人！" },
  { id: "book_dancer",   name: "踊屋指南書", slot: "guidebook", unlocksJob: "dancer",   tier: 3, element: "風", specialEffect: "永久解鎖職業【踊屋】（全體舞扇與術）", sellPrice: 0, buyPrice: 380, shopReqLv: 4, icon: "assets/items/062_日輪短杖.png", desc: "記載神樂舞扇與併せ詠唱之道的指南書，獲得後即可培育【踊屋】族人！" },
  // 術之卷物（自動由 SPELLS_CATALOG 對應生成查詢）
  ...SPELLS_CATALOG.map(sp => ({
    id: sp.scrollId,
    name: sp.scrollName,
    slot: "scroll",
    spellId: sp.id,
    tier: sp.reqVal >= 22 ? 3 : (sp.reqVal >= 15 ? 2 : 1),
    element: sp.element,
    specialEffect: `獲得後翌月結算，素質達標（${sp.reqDim === "xin" ? "心" : "技"}${sp.reqEl === "fire" ? "火" : sp.reqEl === "water" ? "水" : sp.reqEl === "wind" ? "風" : "土"} ≥ ${sp.reqVal}）之族人自動習得【${sp.name}】`,
    sellPrice: 0,
    icon: "assets/items/092_監視者之眼.png",
    desc: `記載秘術【${sp.name}】的古傳卷物。${sp.desc}`,
  })),


  // 陰陽士武器（鞭）
  { id: "wp_on_1", name: "靈絲長鞭", slot: "weapon", job: "onmyoshi", tier: 1, element: "風", specialEffect: "陰陽士專用・前列橫掃一列，有機率二連擊", sellPrice: 80, buyPrice: 160, shopReqLv: 2, icon: "assets/items/062_日輪短杖.png", stats: { atk: 10, mag: 8, spd: 3 }, desc: "以靈絲編織的長鞭，揮動間可同時鞭笞敵方整排並引導式神共鳴。" },
  { id: "wp_on_2", name: "陰陽封魔鞭", slot: "weapon", job: "onmyoshi", tier: 3, element: "水", specialEffect: "附帶術力增幅・對鬼神與魔神特攻 +20%", sellPrice: 220, buyPrice: 440, shopReqLv: 5, icon: "assets/items/066_白金聖杖.png", stats: { atk: 18, mag: 14, spd: 5 }, desc: "刻有破魔符印的陰陽師秘鞭，揮舞時化出蒼藍符光撕裂妖氣。" },
  { id: "wp_on_3", name: "星辰式神鞭", slot: "weapon", job: "onmyoshi", tier: 5, element: "火", specialEffect: "二連擊發動率提升・全屬性術威增幅", sellPrice: 480, buyPrice: 960, shopReqLv: 8, icon: "assets/items/127_藍晶煉爐杖.png", stats: { atk: 27, mag: 22, spd: 8 }, desc: "凝聚星辰之力的極品靈鞭，傳說可喚起古代式神同調連擊。" },
  { id: "wp_ln_5",  name: "蒼龍貫天槍",   slot: "weapon", job: "lancer",   tier: 5, element: "風", specialEffect: "貫穿無視防禦・對大將特攻", sellPrice: 440, buyPrice: 890, shopReqLv: 8, icon: "assets/items/063_朝聖者之杖.png", stats: { atk: 30, spd: 6, mag: 6 }, desc: "槍尖如蒼龍破雲，一刺洞穿敵軍前後兩列防線。" },
  { id: "wp_cn_t4", name: "赤焰鎮獄砲",   slot: "weapon", job: "cannon",   tier: 4, element: "火", specialEffect: "單發炎上機率提升・轟炸震屏", sellPrice: 290, buyPrice: 580, shopReqLv: 6, icon: "assets/items/066_白金聖杖.png", stats: { mag: 24, atk: 9 }, desc: "砲身銘刻赤炎鎮獄陣紋，轟發之際烈火席捲全場。" },
  { id: "wp_ng_t2", name: "青嵐長柄薙刀", slot: "weapon", job: "naginata", tier: 2, element: "風", specialEffect: "前列橫掃流暢・身法輕盈", sellPrice: 115, buyPrice: 230, shopReqLv: 3, icon: "assets/items/034_斬馬大刀.png", stats: { atk: 12, spd: 4, mag: 2 }, desc: "青嵐鍛紋長柄薙刀，揮掃之間刀風席捲敵軍前衛。" },
  { id: "wp_ng_t4", name: "神樂白銀薙刀", slot: "weapon", job: "naginata", tier: 4, element: "水", specialEffect: "雙月流光・攻術兼備", sellPrice: 285, buyPrice: 570, shopReqLv: 6, icon: "assets/items/038_精鍛斬馬大刀.png", stats: { atk: 23, spd: 6, mag: 8 }, desc: "神樂巫女祭器改鍛的白銀長刀，月弧過處妖邪辟易。" },
  { id: "wp_bk_t2", name: "赤鐵破城槌",   slot: "weapon", job: "breaker",  tier: 2, element: "土", specialEffect: "破甲碎盾・高會心重擊", sellPrice: 120, buyPrice: 240, shopReqLv: 3, icon: "assets/items/039_精鍛灰岩重劍.png", stats: { atk: 16, def: 3 }, desc: "專為砸碎城門與重鎧而鑄的赤鐵巨槌，每一擊皆令敵甲龜裂。" },
  { id: "wp_bk_t4", name: "泰山震嶽巨槌", slot: "weapon", job: "breaker",  tier: 4, element: "火", specialEffect: "裂地重砸・防禦壓制", sellPrice: 300, buyPrice: 600, shopReqLv: 6, icon: "assets/items/040_名匠雙手巨劍.png", stats: { atk: 28, def: 6 }, desc: "沉重如泰山壓頂的名匠戰槌，揮落即引動碎岩震波。" },
  { id: "wp_mk_t2", name: "疾風鋼鐵拳甲", slot: "weapon", job: "monk",     tier: 2, element: "風", specialEffect: "連擊拳速提升・高迴避", sellPrice: 115, buyPrice: 230, shopReqLv: 3, icon: "assets/items/097_幸運石.png", stats: { atk: 12, spd: 8 }, desc: "輕量化精鋼拳甲，讓拳法家連環突擊快如疾風。" },
  { id: "wp_mk_t4", name: "金剛龍爪拳甲", slot: "weapon", job: "monk",     tier: 4, element: "火", specialEffect: "三連暴打・氣勁爆發", sellPrice: 295, buyPrice: 590, shopReqLv: 6, icon: "assets/items/086_水晶戒指.png", stats: { atk: 24, spd: 12 }, desc: "刻有金剛伏魔紋的龍爪拳甲，貼身連打如雷霆驟降。" },
  { id: "wp_dn_t2", name: "彩雲神樂扇",   slot: "weapon", job: "dancer",   tier: 2, element: "風", specialEffect: "神樂鼓舞・術力與速度兼升", sellPrice: 115, buyPrice: 230, shopReqLv: 3, icon: "assets/items/062_日輪短杖.png", stats: { mag: 13, atk: 6, spd: 5 }, desc: "繪有彩雲金箔的神樂舞扇，揮舞之間能提振全隊士氣。" },
  { id: "wp_dn_t4", name: "天女琉璃金扇", slot: "weapon", job: "dancer",   tier: 4, element: "水", specialEffect: "併せ增幅・祈舞靈光", sellPrice: 295, buyPrice: 590, shopReqLv: 6, icon: "assets/items/066_白金聖杖.png", stats: { mag: 25, atk: 10, spd: 9 }, desc: "琉璃與金箔綴飾的絕世大扇，起舞之際櫻輝灑滿戰場。" },
  { id: "wp_on_t2", name: "紫電驅魔鞭",   slot: "weapon", job: "onmyoshi", tier: 2, element: "風", specialEffect: "靈符雷光・二連擊契合", sellPrice: 140, buyPrice: 280, shopReqLv: 4, icon: "assets/items/062_日輪短杖.png", stats: { atk: 14, mag: 11, spd: 4 }, desc: "纏繞紫電符絲的驅魔長鞭，揮甩之際符光隨鞭影炸裂。" },
  { id: "wp_on_t4", name: "太極玄冥長鞭", slot: "weapon", job: "onmyoshi", tier: 4, element: "水", specialEffect: "陰陽結界・高術力增幅", sellPrice: 320, buyPrice: 640, shopReqLv: 7, icon: "assets/items/066_白金聖杖.png", stats: { atk: 23, mag: 18, spd: 6 }, desc: "以太極靈絲編織的玄冥長鞭，能同時召引式神橫掃敵陣。" },
  // 迷宮限定道具（dungeonOnly: true）
  { id: "item_tide_charm", name: "引波御守", slot: "consumable", job: "any", tier: 2, dungeonOnly: true, element: "水", specialEffect: "【迷宮限定】令淹水區域暫時退潮，開啟水下暗道與隱藏寶箱", sellPrice: 90, buyPrice: 180, shopReqLv: 2, icon: "assets/items/091_水晶護符.png", stats: {}, desc: "僅限迷宮探索中使用。祈請水脈退去，使漲潮封閉的河道與水池段在本次討伐中轉為可通行。" },
  { id: "item_ward_incense", name: "退魔香", slot: "consumable", job: "any", tier: 2, dungeonOnly: true, element: "風", specialEffect: "【迷宮限定】一段時間內隱匿氣息，妖魔不會追擊我方", sellPrice: 75, buyPrice: 150, shopReqLv: 1, icon: "assets/items/111_月光露.png", stats: {}, desc: "僅限迷宮探索中使用。點燃後散發清冷靈霧，讓巡邏妖魔無法察覺隊伍，方便搶奪寶箱或繞背偷襲。" },
  { id: "item_lure_incense", name: "招鬼香", slot: "consumable", job: "any", tier: 3, dungeonOnly: true, element: "火", specialEffect: "【迷宮限定】立刻點燃 2 格紅火熱潮，戰勝點與掉寶翻倍", sellPrice: 130, buyPrice: 260, shopReqLv: 3, icon: "assets/items/110_心願星砂.png", stats: {}, desc: "僅限迷宮探索中使用。濃郁戰意香火吸引強敵並強制轉為紅火時段，大幅提升稀有戰利品出現率。" },
  { id: "item_smoke_bomb", name: "煙霧彈", slot: "consumable", job: "any", tier: 1, dungeonOnly: true, element: "土", specialEffect: "【迷宮戰鬥限定】100% 安全撤退，不受大將阻截", sellPrice: 55, buyPrice: 110, shopReqLv: 1, icon: "assets/items/097_幸運石.png", stats: {}, desc: "僅限迷宮遭遇戰中使用。擲出濃煙掩護全隊立刻朝左撤退，危急時保住當主與血脈性命。" },
]);

export function getItemById(id, customItems = []) {
  if (!id) return null;
  if (Array.isArray(customItems)) {
    const found = customItems.find(it => it && it.id === id);
    if (found) return found;
  }
  return ITEMS_CATALOG.find(it => it.id === id) || null;
}

export function getItemSellPrice(item) {
  if (!item) return 0;
  if (item.isHeirloom || item.slot === "scroll" || item.slot === "guidebook") return 0;
  if (typeof item.sellPrice === "number") return item.sellPrice;
  return (item.tier || 1) * 45;
}

// 商店價格依對應設施發展度折扣（每級 -4%，最高 7 折）
export function getShopBuyPrice(item, facilityLevel = 1) {
  if (!item) return 999;
  const base = item.buyPrice || ((item.sellPrice || 50) * 2);
  const discount = Math.min(0.30, Math.max(0, (facilityLevel - 1) * 0.04));
  return Math.max(10, Math.round(base * (1 - discount)));
}

// 神社發展度降低交神奉納點（每級 -3%，最高 -27%）
export function getShrineFusionDiscount(shrineLevel = 1) {
  return Math.min(0.27, Math.max(0, (shrineLevel - 1) * 0.03));
}

// 依商店分頁與城下設施發展度取得可購商品
export function getShopStock(tab = "weapon", town = { weapon: 1, armor: 1, item: 1, shrine: 1 }) {
  const lv = tab === "weapon" ? (town.weapon || 1)
    : (tab === "armor" ? (town.armor || 1)
    : (tab === "offering" ? (town.shrine || 1) : (town.item || 1)));
  return ITEMS_CATALOG.filter(it => {
    if (!it.buyPrice) return false;
    if ((it.shopReqLv || 1) > lv) return false;
    if (tab === "weapon") return it.slot === "weapon" || it.slot === "guidebook";
    if (tab === "armor") return it.slot === "armor" || it.slot === "accessory";
    if (tab === "treasure") return it.slot === "treasure";
    if (tab === "offering") return it.slot === "offering";
    return it.slot === "consumable";
  }).map(it => ({
    item: it,
    price: getShopBuyPrice(it, lv),
    facilityLv: lv,
  }));
}

export function getItemJobLabel(item) {
  if (!item) return "—";
  if (item.slot === "scroll") return "秘術卷物（翌月素質達標自動習得）";
  if (item.slot === "guidebook") return "職業指南書（取得即解鎖職業）";
  if (item.slot === "treasure") return "珍品名品（授與族人提升忠誠）";
  if (item.slot === "consumable") {
    if (item.exploreItem) return "迷宮探索專用（快捷鍵 1 / 2）";
    if (item.battleItem) return "戰鬥／平時通用消耗品";
    return "行囊消耗品（全族通用）";
  }
  if (item.job && JOBS[item.job]) return `${JOBS[item.job].name}專屬（${JOBS[item.job].preferredRow === "front" ? "前列向" : "後列向"}）`;
  return "全職業通用";
}

export function drawRandomLootItem(tier = 1, allowConsumable = true, opts = {}) {
  const maxTier = Math.min(5, Math.max(1, tier + 1));
  // 若為綠色稀有格或高階掉落，有機會抽出未獲得的卷物或職業指南書
  if (opts.greenSlot || opts.allowScroll) {
    const ownedScrolls = new Set(opts.ownedScrolls || []);
    const unlockedJobs = new Set(opts.unlockedJobs || STARTER_JOB_IDS);
    const missingBooks = ITEMS_CATALOG.filter(it => it.slot === "guidebook" && !unlockedJobs.has(it.unlocksJob));
    const missingScrolls = ITEMS_CATALOG.filter(it => it.slot === "scroll" && !ownedScrolls.has(it.id));
    if (missingBooks.length && Math.random() < (opts.greenSlot ? 0.28 : 0.12)) {
      return missingBooks[Math.floor(Math.random() * missingBooks.length)];
    }
    if (missingScrolls.length && Math.random() < (opts.greenSlot ? 0.50 : 0.28)) {
      return missingScrolls[Math.floor(Math.random() * missingScrolls.length)];
    }
  }
  const pool = ITEMS_CATALOG.filter(it =>
    it.slot !== "scroll" && it.slot !== "guidebook" &&
    it.tier <= maxTier &&
    (allowConsumable || (it.slot !== "consumable" && it.slot !== "treasure"))
  );
  return pool[Math.floor(Math.random() * pool.length)] || ITEMS_CATALOG[0];
}

export function stackInventory(inventoryIds = [], customItems = []) {
  const map = new Map();
  for (const id of inventoryIds) {
    const item = getItemById(id, customItems);
    if (!item) continue;
    if (map.has(id)) {
      map.get(id).count += 1;
    } else {
      map.set(id, { id, item, count: 1 });
    }
  }
  return Array.from(map.values()).sort((a, b) => {
    if (Boolean(b.item.isHeirloom) !== Boolean(a.item.isHeirloom)) return b.item.isHeirloom ? 1 : -1;
    if ((b.item.tier || 1) !== (a.item.tier || 1)) return (b.item.tier || 1) - (a.item.tier || 1);
    return a.item.name.localeCompare(b.item.name, "zh-Hant");
  });
}

// ══ 特注傳家寶武器 ══
const HEIRLOOM_ICONS = {
  swordsman: "assets/items/126_煉魔符機大劍.png",
  lancer:    "assets/items/063_朝聖者之杖.png",
  archer:    "assets/items/129_金石符導弓.png",
  cannon:    "assets/items/127_藍晶煉爐杖.png",
  naginata:  "assets/items/038_精鍛斬馬大刀.png",
  breaker:   "assets/items/040_名匠雙手巨劍.png",
  monk:      "assets/items/086_水晶戒指.png",
  dancer:    "assets/items/066_白金聖杖.png",
};

export function createHeirloomWeapon({ clanName = "白核", customName = "", job = "swordsman", element = "火" } = {}) {
  const jobObj = JOBS[job] || JOBS.swordsman;
  const kindMap = { swordsman: "太刀", lancer: "神槍", archer: "和弓", cannon: "靈筒", naginata: "薙刀", breaker: "破山斧", monk: "修羅甲", dancer: "神樂扇" };
  const weaponKind = kindMap[job] || "名器";
  const name = (customName || "").trim() || `${clanName}家傳・${element}魂${weaponKind}`;
  const id = `heirloom_${job}_${Date.now()}_${Math.floor(Math.random() * 999)}`;
  const stats = (job === "cannon" || job === "dancer")
    ? { mag: 16, atk: 8, spd: 3 }
    : (job === "archer" || job === "monk" ? { atk: 16, spd: 7, mag: 2 } : { atk: 17, def: 4, spd: 3 });

  return {
    id, name, slot: "weapon", job, tier: 4, element,
    isHeirloom: true, heirloomLevel: 1, killCount: 0, nextKills: 4, generations: 1,
    sellPrice: 0, icon: HEIRLOOM_ICONS[job] || HEIRLOOM_ICONS.swordsman, stats,
    addedAbilities: [], abilityPlan: null, kishinDefeatedWhileOwned: false, curse: null, lineage: [],
    specialEffect: `【特注傳家武具】隨討伐妖魔成長；持有人離世時自動傳給同職業族人，並可能附加能力`,
    desc: `由${clanName}一族傾注銀兩與奉納魂火特注打造的${jobObj.name}傳家武具。隨每一代持有人斬落迷宮妖魔而成長！`,
  };
}

export function advanceHeirloomKills(member, kills = 0, customItems = []) {
  if (!member || kills <= 0) return null;
  const wpId = member.equipment?.weapon;
  if (!wpId) return null;
  const item = getItemById(wpId, customItems);
  if (!item || !item.isHeirloom) return null;

  item.killCount = (item.killCount || 0) + kills;
  let levelsGained = 0, atkGain = 0, subGain = 0;
  while (item.killCount >= (item.nextKills || 4) && (item.heirloomLevel || 1) < 20) {
    item.killCount -= (item.nextKills || 4);
    item.heirloomLevel = (item.heirloomLevel || 1) + 1;
    item.nextKills = Math.round(4 + item.heirloomLevel * 2.5);
    levelsGained += 1;
    const da = 3 + Math.floor(item.heirloomLevel / 3);
    const ds = 1 + (item.heirloomLevel % 2);
    item.stats.atk = (item.stats.atk || 0) + da;
    if (item.job === "cannon" || item.job === "dancer") item.stats.mag = (item.stats.mag || 0) + da;
    else item.stats.spd = (item.stats.spd || 0) + ds;
    atkGain += da; subGain += ds;
  }
  if (levelsGained > 0) {
    item.tier = Math.min(5, 3 + Math.floor(item.heirloomLevel / 2));
    return { weaponName: item.name, memberName: member.name, newLevel: item.heirloomLevel, levelsGained, atkGain, subGain, generations: item.generations || 1 };
  }
  return null;
}

// ══ 特注武具・形見分け（原作規則）══
// 來源：俺屍2 攻略Wiki「特注武具」http://wikinavi.net/oreshika2/index.php?特注武具
//  ・持有人死後由系統自動交給同職業的族人，玩家不能指定。
//  ・優先順序：①持有人的實子 ②年幼者。實子有好幾人時，最小的繼承武器。
//  ・附加能力在「自動形見分け」時才會附上，且須滿足討伐鬼神等條件；沒有繼承人而先收回行囊、之後再授予的，不會附加。
//  ・附加能力的組合在打造時就決定；有些武具最多只會附加三個。
// 來源：俺屍2 攻略Wiki「よくある質問」http://wikinavi.net/oreshika2/index.php?よくある質問
//  ・被鬼神打倒會使特注武具被詛咒，繼承時會顯示「○○の呪い」；打倒那個鬼神（或那位神）就解除，放在行囊裡也一樣會解除。
export const HEIRLOOM_MAX_ADDED_ABILITIES = 3;
export const HEIRLOOM_ADDED_ABILITIES = Object.freeze([
  { id: "crit_s",    name: "會心率小幅上升",   kind: "crit",   value: 0.08 },
  { id: "evade_s",   name: "迴避率小幅上升",   kind: "evade",  value: 0.08 },
  { id: "hit_poison", name: "攻擊時附加【毒】", kind: "onHit", statusId: "poison", chance: 0.25 },
  { id: "hit_confuse", name: "攻擊時附加【混亂】", kind: "onHit", statusId: "confuse", chance: 0.20 },
  { id: "guard_seal", name: "封印防止",       kind: "immune", statuses: ["seal"] },
  { id: "guard_poison", name: "毒防止",       kind: "immune", statuses: ["poison", "venom"] },
  { id: "guard_confuse", name: "混亂防止",    kind: "immune", statuses: ["confuse"] },
  { id: "captain_s", name: "對敵大將小特效",   kind: "captain", value: 0.20 },
]);

function heirloomAbilityById(id) {
  return HEIRLOOM_ADDED_ABILITIES.find(a => a.id === id) || null;
}

export function ensureHeirloomFields(item) {
  if (!item || !item.isHeirloom) return item;
  if (!Array.isArray(item.addedAbilities)) item.addedAbilities = [];
  if (!Array.isArray(item.abilityPlan)) {
    // 打造時決定附加能力的組合與順序（舊存檔在讀檔時補上）
    const pool = HEIRLOOM_ADDED_ABILITIES.map(a => a.id);
    for (let i = pool.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [pool[i], pool[j]] = [pool[j], pool[i]];
    }
    item.abilityPlan = pool.slice(0, HEIRLOOM_MAX_ADDED_ABILITIES);
  }
  if (typeof item.kishinDefeatedWhileOwned !== "boolean") item.kishinDefeatedWhileOwned = false;
  if (item.curse === undefined) item.curse = null;
  if (!Array.isArray(item.lineage)) item.lineage = [];
  return item;
}

export function getHeirloomActiveAbilities(item) {
  if (!item?.isHeirloom || item.curse) return [];
  return (item.addedAbilities || []).map(heirloomAbilityById).filter(Boolean);
}

export function getMemberHeirloomAbilities(member, customItems = []) {
  const wpId = member?.equipment?.weapon;
  const item = wpId ? getItemById(wpId, customItems) : null;
  return item?.isHeirloom ? getHeirloomActiveAbilities(item) : [];
}

export function describeHeirloom(item) {
  if (!item?.isHeirloom) return "";
  const parts = [];
  const names = (item.addedAbilities || []).map(id => heirloomAbilityById(id)?.name).filter(Boolean);
  parts.push(names.length ? `附加能力：${names.join("、")}` : "尚未附加能力（持有人離世、自動傳給同職業族人時附加）");
  if (item.curse) parts.push(`【${item.curse.kishinName}之咒】附加能力沉睡中，討伐${item.curse.kishinName}即可解咒`);
  return parts.join("｜");
}

function refreshHeirloomLabel(item) {
  const gen = item.generations || 1;
  const curseTxt = item.curse ? `・受【${item.curse.kishinName}之咒】` : "";
  item.specialEffect = `【特注傳家武具・第 ${gen} 代${curseTxt}】${describeHeirloom(item)}`;
}

/** 持有人帶著特注武具打倒迷宮鬼神時記錄，作為下次形見分け附加能力的條件 */
export function recordHeirloomKishinDefeat(party, customItems = []) {
  const out = [];
  for (const m of party || []) {
    const item = m?.equipment?.weapon ? getItemById(m.equipment.weapon, customItems) : null;
    if (item?.isHeirloom) {
      ensureHeirloomFields(item);
      item.kishinDefeatedWhileOwned = true;
      out.push(item.name);
    }
  }
  return out;
}

/** 持有人在鬼神戰中倒下：記下詛咒來源，等死亡結算時生效 */
export function markKishinDowned(member, kishin, customItems = []) {
  if (!member || !kishin) return;
  const item = member.equipment?.weapon ? getItemById(member.equipment.weapon, customItems) : null;
  if (item?.isHeirloom) member.downedByKishin = { dungeonId: kishin.dungeonId, kishinName: kishin.kishinName };
}

/** 打倒鬼神後解除由該鬼神施加的詛咒（在行囊中也會解除） */
export function liftHeirloomCurses(state, dungeonId) {
  const lifted = [];
  for (const item of state?.heirlooms || []) {
    if (item?.isHeirloom && item.curse && item.curse.dungeonId === dungeonId) {
      const name = item.curse.kishinName;
      item.curse = null;
      refreshHeirloomLabel(item);
      lifted.push({ weaponName: item.name, kishinName: name });
    }
  }
  return lifted;
}

function pickKatamiHeir(member, state) {
  const living = (state.members || []).filter(m => m && m.alive !== false && m.id !== member.id && m.job === member.job);
  if (!living.length) return null;
  const idx = (m) => state.members.indexOf(m);
  const byYoungest = (a, b) => ((a.ageMonths ?? 0) - (b.ageMonths ?? 0)) || (idx(b) - idx(a));
  const children = living.filter(m => m.parents?.slimeParentId === member.id || m.parentId === member.id).sort(byYoungest);
  if (children.length) return children[0];
  return [...living].sort(byYoungest)[0];
}

export function passDownHeirloomOnDeath(member, state, options = {}) {
  if (!member || !state) return null;
  const wpId = member.equipment?.weapon;
  if (!wpId) return null;
  const item = getItemById(wpId, state.heirlooms || []);
  if (!item || !item.isHeirloom) return null;
  ensureHeirloomFields(item);
  member.equipment.weapon = null;
  state.inventory = state.inventory || [];
  item.generations = (item.generations || 1) + 1;

  // 詛咒：持有人被鬼神打倒
  const cause = options.causeOfDeath || member.causeOfDeath;
  const slainByKishin = member.downedByKishin && (cause === "battle_kia" || cause === "health_exhausted");
  if (slainByKishin) item.curse = { ...member.downedByKishin };
  delete member.downedByKishin;

  const heir = pickKatamiHeir(member, state);
  let added = null;
  if (heir) {
    // 自動形見分け：直接交給繼承人並裝備
    const prev = heir.equipment?.weapon || null;
    heir.equipment = heir.equipment || {};
    heir.equipment.weapon = wpId;
    if (prev && prev !== wpId && !state.inventory.includes(prev)) state.inventory.push(prev);
    state.inventory = state.inventory.filter(id => id !== wpId);
    if (item.kishinDefeatedWhileOwned && item.addedAbilities.length < (item.abilityPlan || []).length) {
      const nextId = item.abilityPlan[item.addedAbilities.length];
      if (nextId && !item.addedAbilities.includes(nextId)) {
        item.addedAbilities.push(nextId);
        added = heirloomAbilityById(nextId);
      }
    }
    item.lineage.push({ fromName: member.name, toName: heir.name, generation: item.generations });
  } else if (!state.inventory.includes(wpId)) {
    state.inventory.push(wpId);
  }
  item.kishinDefeatedWhileOwned = false;
  refreshHeirloomLabel(item);
  return {
    weaponName: item.name,
    generations: item.generations,
    fromName: member.name,
    heirName: heir?.name || null,
    addedAbility: added ? added.name : null,
    curseName: item.curse ? item.curse.kishinName : null,
    conditionMet: Boolean(added),
  };
}

export function getMemberEquipmentBonuses(member, customItems = []) {
  const bonus = { atk: 0, def: 0, mag: 0, spd: 0, maxHp: 0 };
  const eq = member?.equipment || {};
  for (const slot of ["weapon", "armor", "accessory"]) {
    const item = eq[slot] ? getItemById(eq[slot], customItems) : null;
    if (item?.stats) {
      bonus.atk += item.stats.atk || 0;
      bonus.def += item.stats.def || 0;
      bonus.mag += item.stats.mag || 0;
      bonus.spd += item.stats.spd || 0;
      bonus.maxHp += item.stats.maxHp || 0;
    }
  }
  return bonus;
}

export function getMemberTotalStats(member, customItems = [], preciseBlessing = false) {
  const base = member?.stats || { maxHp: 60, maxMp: 24, atk: 20, def: 15, mag: 15, spd: 15 };
  const job = JOBS[member?.job] || JOBS.swordsman;
  const eq = getMemberEquipmentBonuses(member, customItems);
  const perm = member?.permBonus || { atk: 0, mag: 0 };
  return applyAncestorBlessings(member, {
    maxHp: base.maxHp + eq.maxHp,
    maxMp: base.maxMp,
    atk: base.atk + job.atkBonus + eq.atk + (perm.atk || 0),
    def: base.def + job.defBonus + eq.def,
    mag: base.mag + job.magBonus + eq.mag + (perm.mag || 0),
    spd: base.spd + job.spdBonus + eq.spd,
  }, preciseBlessing);
}

// ══ 奧義系統（O5 素質達標創作、O6 僅消耗健康度不耗技力、O7 親代訓練繼承與斷代復活） ══
export const OUGI_TEMPLATES = Object.freeze({
  swordsman: [
    { key: "sw_1", suffix: "疾風斬",   targetType: "sweep_row",   powerMult: 2.35, healthCost: 8,  reqDim: "ti", reqEl: "fire",  reqVal: 18, desc: "燃燒魂火橫斬敵方前列全體，一閃斬斷敵軍前衛防線！" },
    { key: "sw_2", suffix: "真空源刃", targetType: "aoe_all",     powerMult: 2.25, healthCost: 11, reqDim: "ji", reqEl: "wind",  reqVal: 24, desc: "化出真空劍氣橫掃敵方全軍，威力絕倫。" },
    { key: "sw_3", suffix: "兩斷殺",   targetType: "single",      powerMult: 3.35, healthCost: 15, reqDim: "ti", reqEl: "earth", reqVal: 28, guaranteedCrit: true, desc: "凝全身劍意於一刀，將眼前的敵將一刀兩斷（必出會心）！" },
  ],
  lancer: [
    { key: "ln_1", suffix: "貫雲突",   targetType: "pierce_line", powerMult: 2.6,  healthCost: 7,  reqDim: "ti", reqEl: "wind",  reqVal: 18, armorIgnore: 0.5, guaranteedCrit: true, desc: "人槍合一必中會心，無視半數防禦直穿敵方前衛與大將！" },
    { key: "ln_2", suffix: "無雙龍槍", targetType: "pierce_line", powerMult: 3.15, healthCost: 12, reqDim: "ti", reqEl: "fire",  reqVal: 25, armorIgnore: 0.5, partyDefBuff: true, desc: "捲起烈風槍嵐貫穿前後整列，同時展開護陣提升我方防禦！" },
  ],
  archer: [
    { key: "ar_1", suffix: "貫日矢",   targetType: "single",      powerMult: 2.9,  healthCost: 8,  reqDim: "ji", reqEl: "wind",  reqVal: 18, hits: 3, desc: "無視前排阻擋，連射三道貫日神矢直取敵方【大將】要害！" },
    { key: "ar_2", suffix: "連星雨",   targetType: "aoe_all",     powerMult: 2.25, healthCost: 11, reqDim: "ji", reqEl: "fire",  reqVal: 24, desc: "張弓向天傾瀉連星箭雨，覆蓋轟擊敵方全體！" },
  ],
  cannon: [
    { key: "cn_1", suffix: "震天轟",   targetType: "aoe_all",     powerMult: 2.25, healthCost: 9,  reqDim: "ti",  reqEl: "fire", reqVal: 19, burnChance: 0.45, desc: "以生命魂火引爆重砲轟碎敵方全體，有機率附加【炎】灼傷！" },
    { key: "cn_2", suffix: "星核砲",   targetType: "single",      powerMult: 3.35, healthCost: 13, reqDim: "xin", reqEl: "fire", reqVal: 25, burnChance: 0.75, desc: "將全數靈火壓縮為單發星核砲蒸發敵將，高機率引發【炎】灼傷！" },
  ],
  naginata: [
    { key: "ng_1", suffix: "櫻吹雙月", targetType: "sweep_row",   powerMult: 2.45, healthCost: 7,  reqDim: "ji",  reqEl: "wind",  reqVal: 18, hits: 2, desc: "雙月薙刀對敵方前列發動二連橫掃斬擊，徹底瓦解前衛陣型！" },
    { key: "ng_2", suffix: "鏡花水月", targetType: "aoe_all",     powerMult: 2.35, healthCost: 11, reqDim: "xin", reqEl: "water", reqVal: 24, desc: "旋刃刀光如幻影湧遍全場，重創敵方全體妖魔。" },
  ],
  breaker: [
    { key: "bk_1", suffix: "裂山擊",   targetType: "single",      powerMult: 3.25, healthCost: 9,  reqDim: "ti", reqEl: "earth", reqVal: 20, armorBreakLayers: 2, confuseChance: 0.45, desc: "傾盡氣力重砸敵單體，直接擊碎 2 層防禦並有機率震出【混亂】！" },
    { key: "bk_2", suffix: "大地震",   targetType: "aoe_all",     powerMult: 2.45, healthCost: 13, reqDim: "ti", reqEl: "fire",  reqVal: 26, armorBreakLayers: 1, desc: "重槌砸裂大地引發震波，震碎敵方全體並全體破甲！" },
  ],
  monk: [
    { key: "mk_1", suffix: "飛燕連拳", targetType: "single",      powerMult: 3.0,  healthCost: 8,  reqDim: "ti", reqEl: "wind",  reqVal: 18, hits: 4, desc: "疾風殘影貼身爆發四連環重拳，直擊目標要害！" },
    { key: "mk_2", suffix: "修羅百烈", targetType: "aoe_all",     powerMult: 2.4,  healthCost: 11, reqDim: "ti", reqEl: "fire",  reqVal: 24, hits: 2, desc: "化為狂嵐掌波席捲戰場，對敵方全體發動雙段連環震擊！" },
  ],
  dancer: [
    { key: "dn_1", suffix: "花神亂舞", targetType: "aoe_all",     powerMult: 2.25, healthCost: 8,  reqDim: "xin", reqEl: "wind",  reqVal: 19, partySpdBuff: true, desc: "揮舞神樂雙扇捲起花雨重創敵全體，並鼓舞我方全體提升敏速！" },
    { key: "dn_2", suffix: "天女祈福", targetType: "heal_all",    powerMult: 2.1,  healthCost: 10, reqDim: "xin", reqEl: "water", reqVal: 23, partyAtkDefBuff: true, desc: "以生命獻舞喚降天女甘露，全體大幅回復、淨化異常並賦予全隊攻防祝舞強化！" },
  ],
  onigashira: [
    { key: "oni_rampage", suffix: "修羅亂舞", targetType: "aoe_all", powerMult: 2.4,  healthCost: 12, reqDim: "ti", reqEl: "fire",  reqVal: 22, burnChance: 0.55, desc: "爆發鬼頭狂暴本能席捲敵方全體，並高機率附加【炎】灼傷！" },
    { key: "oni_crush",   suffix: "破天一擊", targetType: "single",  powerMult: 3.2,  healthCost: 16, reqDim: "ti", reqEl: "earth", reqVal: 28, lifesteal: 0.45, desc: "集中全身鬼氣轟碎單體強敵，並將 45% 傷害轉化為自身體力吸收！" },
  ],
  onmyoshi: [
    { key: "onmyo_shiki", suffix: "式神連陣", targetType: "sweep_row", powerMult: 2.25, healthCost: 10, reqDim: "xin", reqEl: "wind",  reqVal: 22, hits: 2, confuseChance: 0.35, desc: "揮鞭喚出式神對敵方前列發動二連橫掃，並有機率賦予【混亂】！" },
    { key: "onmyo_star",  suffix: "星宿滅魔", targetType: "aoe_all",   powerMult: 2.75, healthCost: 16, reqDim: "xin", reqEl: "water", reqVal: 28, sealOrConfuseChance: 0.55, desc: "展開星宿結界淨化敵全體，高機率附加【封印／混亂】封鎖敵軍！" },
  ],
});

function findOugiTemplate(job, templateKey) {
  const list = OUGI_TEMPLATES[job] || [];
  return list.find(t => t.key === templateKey) || null;
}

export function createOugiFromTemplate(member, tpl, creatorOverride = null) {
  const job = member?.job || "swordsman";
  const rangeLabel = tpl.targetType === "aoe_all" ? "敵全體"
    : (tpl.targetType === "pierce_line" ? "敵前後貫穿一列"
    : (tpl.targetType === "sweep_row" ? "敵前列全體"
    : (tpl.targetType === "heal_all" ? "我方全體回復" : "敵單體")));
  const cName = creatorOverride?.creatorName || member?.name || "先祖";
  const suffix = tpl.suffix || tpl.name || "秘傳";
  return {
    id: `ougi_${tpl.key}_${creatorOverride?.creatorId || member?.id || Date.now()}`,
    templateKey: tpl.key,
    name: `${cName}・${suffix}`,
    creatorId: creatorOverride?.creatorId || member?.id || null,
    creatorName: cName,
    revived: Boolean(creatorOverride),
    inheritedFrom: null,
    generation: creatorOverride ? (creatorOverride.generation || 1) + 1 : 1,
    inheritable: true,
    job,
    targetType: tpl.targetType,
    rangeLabel,
    powerMult: tpl.powerMult,
    hits: tpl.hits || 1,
    armorIgnore: tpl.armorIgnore || 0,
    armorBreakLayers: tpl.armorBreakLayers || 0,
    guaranteedCrit: Boolean(tpl.guaranteedCrit),
    burnChance: tpl.burnChance || 0,
    confuseChance: tpl.confuseChance || 0,
    sealOrConfuseChance: tpl.sealOrConfuseChance || 0,
    lifesteal: tpl.lifesteal || 0,
    partyDefBuff: Boolean(tpl.partyDefBuff),
    partySpdBuff: Boolean(tpl.partySpdBuff),
    partyAtkDefBuff: Boolean(tpl.partyAtkDefBuff),
    hpCost: 0, // O6 原作規則：奧義只消耗健康度，不耗技力
    mpCost: 0,
    healthCost: tpl.healthCost,
    comboDesc: "同職業且習得此奧義的後代可代代傳承；僅消耗健康度，不消耗技力！",
    desc: tpl.desc,
  };
}

// 戰鬥勝利後檢查是否依素質達標創作或復活奧義（O5 / O7）
export function checkOugiCreationForMember(member, lostOugis = []) {
  if (!member || member.alive === false) return [];
  const job = member.job || "swordsman";
  const templates = OUGI_TEMPLATES[job] || OUGI_TEMPLATES.swordsman;
  member.ougis = member.ougis || [];
  const ownedKeys = new Set(member.ougis.map(o => o.templateKey));
  const created = [];
  for (const tpl of templates) {
    if (ownedKeys.has(tpl.key)) continue;
    const val = member.stats?.raw?.[tpl.reqDim]?.[tpl.reqEl] ?? 0;
    if (val >= tpl.reqVal) {
      // 檢查是否有同職業同模板的斷代奧義可復活（O7）
      const lostIdx = lostOugis.findIndex(lo => lo.job === job && lo.templateKey === tpl.key);
      let newOugi;
      if (lostIdx >= 0) {
        const lost = lostOugis.splice(lostIdx, 1)[0];
        newOugi = createOugiFromTemplate(member, tpl, lost);
      } else {
        newOugi = createOugiFromTemplate(member, tpl, null);
      }
      member.ougis.push(newOugi);
      ownedKeys.add(tpl.key);
      created.push({ memberName: member.name, ougiName: newOugi.name, revived: newOugi.revived, creatorName: newOugi.creatorName });
    }
  }
  return created;
}

export function createPersonalOugi(member) {
  const job = member?.job || "swordsman";
  const tpl = (OUGI_TEMPLATES[job] || OUGI_TEMPLATES.swordsman)[0];
  return createOugiFromTemplate(member, tpl, null);
}

export function getOugiDetailInfo(ougi) {
  if (!ougi) return null;
  const jobObj = JOBS[ougi.job] || JOBS.swordsman;
  const tpl = findOugiTemplate(ougi.job, ougi.templateKey);
  const targetType = tpl?.targetType || ougi.targetType;
  const rangeLabel = (
    targetType === "aoe_all" ? "敵全體"
    : (targetType === "pierce_line" ? "敵前後貫穿一列"
    : (targetType === "sweep_row" ? "敵前列全體"
    : (targetType === "heal_all" ? "我方全體回復" : "敵單體")))
  );
  const cleanName = String(ougi.name || "").includes("undefined")
    ? `${ougi.creatorName || "先祖"}・${tpl?.suffix || "秘傳"}`
    : ougi.name;
  return {
    ...(tpl ? {
      hits: tpl.hits || 1,
      armorIgnore: tpl.armorIgnore || 0,
      armorBreakLayers: tpl.armorBreakLayers || 0,
      guaranteedCrit: Boolean(tpl.guaranteedCrit),
      burnChance: tpl.burnChance || 0,
      confuseChance: tpl.confuseChance || 0,
      sealOrConfuseChance: tpl.sealOrConfuseChance || 0,
      lifesteal: tpl.lifesteal || 0,
      partyDefBuff: Boolean(tpl.partyDefBuff),
      partySpdBuff: Boolean(tpl.partySpdBuff),
      partyAtkDefBuff: Boolean(tpl.partyAtkDefBuff),
    } : {}),
    ...ougi,
    name: cleanName,
    targetType,
    jobName: jobObj.name,
    rangeLabel,
    powerMult: tpl?.powerMult ?? ougi.powerMult ?? 2.4,
    hpCost: 0,
    mpCost: 0, // O6：奧義僅消耗健康度，不耗技力
    healthCost: tpl?.healthCost ?? ougi.healthCost ?? 8,
    inheritable: ougi.inheritable !== false,
    creatorName: ougi.creatorName || "先祖",
    generation: ougi.generation || 1,
    comboDesc: ougi.comboDesc || "由同職業親代於 0～1 月齡訓育期間傳承給子代；僅消耗健康度，不耗技力。",
    desc: tpl?.desc || ougi.desc || "燃燒健康度施展一族秘傳絕招。",
  };
}

// ══ 神獸解放條件系統（P0 #10 / D5 迷宮鬼神3次解放 + S5 討伐數與條件解放） ══
export const DUNGEON_KISHIN_MAP = Object.freeze({
  d_china:  { beastIndices: [13, 14], kishinName: "竹林妖劍鬼神" },
  d_japan:    { beastIndices: [15, 16], kishinName: "朱鳥居炎鬼神" },
  d_greece:  { beastIndices: [21, 22], kishinName: "聖殿冥犬鬼神" },
  d_norse:  { beastIndices: [31, 32], kishinName: "霜嶺巨狼鬼神" },
  d_egypt:   { beastIndices: [41, 42], kishinName: "冥沙法老鬼神" },
  d_celtic:  { beastIndices: [51, 52], kishinName: "迷霧鹿王鬼神" },
  d_india: { beastIndices: [55, 56], kishinName: "金剛修羅鬼神" },
  d_mesoamerica: { beastIndices: [60, 61], kishinName: "羽蛇祭壇鬼神" },
});

export function getBeastUnlockRule(beast) {
  const idx = beast?.index || 1;
  // 開局開放前 12 柱基礎神獸
  if (idx <= 12) {
    return { type: "starter", label: "初期開放神獸" };
  }
  // 檢查是否為 8 座迷宮的鎮守鬼神（討伐 3 次解放）
  for (const [dId, info] of Object.entries(DUNGEON_KISHIN_MAP)) {
    if (info.beastIndices.includes(idx)) {
      return {
        type: "kishin",
        dungeonId: dId,
        reqKills: KISHIN_KILLS_TO_UNLOCK,
        label: `討伐迷宮鬼神【${info.kishinName}】達 ${KISHIN_KILLS_TO_UNLOCK} 次解放`,
      };
    }
  }
  // 其餘神獸依討伐總數＋條件（神社等級／已解鎖職業數／累積卷物數）解放
  const killReq = Math.min(60, 8 + Math.floor((idx - 12) * 0.9));
  const shrineReq = idx >= 45 ? 4 : (idx >= 30 ? 3 : 2);
  return {
    type: "kills_and_shrine",
    reqKills: killReq,
    reqShrine: shrineReq,
    label: `累計討伐妖魔 ${killReq} 隻以上，且神社發展度達 Lv.${shrineReq} 解放`,
  };
}

export function isBeastUnlocked(beast, state) {
  if (!beast || !isBeastReleased(beast)) return false;
  if (state?.testUnlockAllBeasts) return true;
  if (state?.unlockedBeastIds?.includes(beast.id)) return true;
  const rule = getBeastUnlockRule(beast);
  if (rule.type === "starter") return true;
  if (rule.type === "kishin") {
    const kills = state?.kishinKills?.[rule.dungeonId] || 0;
    return kills >= rule.reqKills;
  }
  if (rule.type === "kills_and_shrine") {
    const totalKills = state?.totalEnemyKills || 0;
    const shrineLv = state?.town?.shrine || 1;
    return totalKills >= rule.reqKills && shrineLv >= rule.reqShrine;
  }
  return false;
}

export function ensureMemberV3Fields(member, idx = 0) {
  if (!member) return member;
  if (!member.job || !JOBS[member.job]) {
    member.job = idx === 0 ? "swordsman" : (idx === 1 ? "archer" : "lancer");
  }
  if (!member.row) {
    member.row = JOBS[member.job]?.preferredRow || "front";
  }
  if (typeof member.loyalty !== "number") {
    member.loyalty = 82;
  }
  if (!member.equipment) {
    member.equipment = {
      weapon: member.job === "swordsman" ? "wp_sw_1" : (member.job === "archer" ? "wp_ar_1" : (member.job === "lancer" ? "wp_ln_1" : null)),
      armor: "ar_1",
      accessory: null,
    };
  }
  if (!Array.isArray(member.ougis)) member.ougis = [];
  if (typeof member.battlesWon !== "number") member.battlesWon = 0;
  if (!member.permBonus) member.permBonus = { atk: 0, mag: 0 };
  if (typeof member.trainedMonths !== "number") member.trainedMonths = 0;
  if (typeof member.cannonMode !== "string") member.cannonMode = "aoe";
  return member;
}

// ══ 神龕神獸神諭對話庫（無「俺屍」字樣、熱血動漫 JRPG 語氣、支援神格成長階段台詞） ══
const ARCHETYPE_DIALOGUES = Object.freeze({
  war: {
    label: "豪邁戰魂型",
    greet: (b, cnt = 0) => cnt > 0
      ? `「哈哈！又來了嗎，老戰友！吾乃${b.name || b.name_zh || '神獸'}，歷經 ${cnt} 度交鋒共鳴，吾之神力比上次更灼熱了！」`
      : `「哈哈！來得好！吾乃${b.name || b.name_zh || '神獸'}，最欣賞眼裡燃著戰意的史萊姆！讓吾看看你們一族的器量吧！」`,
    insufficient: (b, cost) => `「喂喂，魂火才這麼點可不夠格接下吾的血脈啊！先去迷宮斬落妖魔，湊滿 ${cost} 奉納點再來！」`,
    accept: (b) => `「痛快！這股魂火夠烈！今夜便將吾之剛猛神核，毫無保留地注入你們的下一代！」`,
    farewell: (b) => `「去吧！讓繼承吾血脈的小傢伙，在戰場上把那些狂妄妖魔統統轟飛！」`,
  },
  mother: {
    label: "慈愛護佑型",
    greet: (b, cnt = 0) => cnt > 0
      ? `「歡迎回到吾之神座。吾乃${b.name || b.name_zh || '神獸'}，第 ${cnt + 1} 次見證你們一族的成長，吾亦因汝等之信賴而神格日增。」`
      : `「辛苦了，遠道而來的孩子們。吾乃${b.name || b.name_zh || '神獸'}。即便身負短命之枷，你們依然為後代點亮希望，這份決心令人動容。」`,
    insufficient: (b, cost) => `「別急，孩子。此刻奉納魂火尚不足 ${cost}，待你們更強大、準備萬全之日，神龕永遠為你們敞開。」`,
    accept: (b) => `「吾願將生命與守護之力化為祝福，願新生的靈核平安茁壯、照亮一族前路。」`,
    farewell: (b) => `「願星月護佑你們的血脈。累了的時候，記得回到屋敷好好休養。」`,
  },
  trickster: {
    label: "妖魅狡黠型",
    greet: (b, cnt = 0) => cnt > 0
      ? `「哎呀，看來你們迷上吾的血脈了呢～已經第 ${cnt + 1} 回啦，這次給你們更上等的靈性基因吧！」`
      : `「嘻嘻，真是稀客呀～竟然有史萊姆敢找上吾${b.name || b.name_zh || '神獸'}。怎麼，想要一點打破常規的靈巧血脈嗎？」`,
    insufficient: (b, cost) => `「哎呀呀，奉納點還差一點點呢（需要 ${cost}）。天下可沒有白吃的靈果，多打幾場紅火戰再來找我玩吧～」`,
    accept: (b) => `「成交♪ 今夜就讓我們的靈核好好共鳴一番，生出一個讓敵人頭痛到哭的機靈小鬼吧！」`,
    farewell: (b) => `「記得別讓小傢伙過得太無聊喔～有好戲看的時候再來喚吾！」`,
  },
  sky: {
    label: "高潔天威型",
    greet: (b, cnt = 0) => cnt > 0
      ? `「汝族之翼愈發高遠。吾乃${b.name || b.name_zh || '神獸'}，再續前緣，吾將賜予更澄澈的蒼穹神性。」`
      : `「仰望蒼穹的旅人啊，吾乃${b.name || b.name_zh || '神獸'}。唯有心懷高志者，方配承接天界星辰之核。」`,
    insufficient: (b, cost) => `「汝之魂火尚未達天界門檻（需 ${cost} 奉納點）。再多歷練幾場死戰，向蒼穹證明汝族之志。」`,
    accept: (b) => `「星辰已歸位。承接吾之羽翼與天雷，讓一族之名響徹諸界！」`,
    farewell: (b) => `「莫忘仰望星空。當新星誕生之刻，命運之輪將再度轉動。」`,
  },
  sea: {
    label: "深淵滄溟型",
    greet: (b, cnt = 0) => cnt > 0
      ? `「潮汐再度引領汝族前來。經由前 ${cnt} 度共鳴，深海之核已與汝族血脈水乳交融。」`
      : `「潮聲引領你們來到此處。吾乃${b.name || b.name_zh || '神獸'}，掌管無盡深海與奔流之核。」`,
    insufficient: (b, cost) => `「潮汐未滿……奉納魂火尚缺，集齊 ${cost} 之後再來聆聽海濤之召吧。」`,
    accept: (b) => `「如百川匯海，吾將深淵之水核授予汝族，願後代如怒濤般勢不可擋。」`,
    farewell: (b) => `「順勢而流，遇障則破。去吧，新生的海潮已經湧起。」`,
  },
  underworld: {
    label: "幽冥孤傲型",
    greet: (b, cnt = 0) => cnt > 0
      ? `「……哼，又是你們。歷經 ${cnt} 次冥火交融，你們這群短命史萊姆倒挺合吾胃口。」`
      : `「……竟敢直視冥界之瞳。吾乃${b.name || b.name_zh || '神獸'}。短命的史萊姆啊，你們不畏懼輪迴嗎？」`,
    insufficient: (b, cost) => `「魂火太過微弱（需 ${cost}）。連冥火都點不燃，休想從吾這裡帶走半點力量。」`,
    accept: (b) => `「哼……有趣的覺悟。既然願將靈魂託付給下一代，吾便賜予你們斬斷死劫的冥核。」`,
    farewell: (b) => `「別輕易死在半路上。讓吾見證你們究竟能跨越多少代人的命運。」`,
  },
  forge: {
    label: "豪氣匠魂型",
    greet: (b, cnt = 0) => cnt > 0
      ? `「叮噹！老主顧上門啦！第 ${cnt + 1} 回淬鍊，這次保證鍛出比上一代更硬朗的神核！」`
      : `「叮噹！好一塊未經雕琢的靈核胚子！吾乃${b.name || b.name_zh || '神獸'}，想鍛造出打不垮的鋼鐵後代就找對人了！」`,
    insufficient: (b, cost) => `「爐火還不夠旺啊！至少要 ${cost} 奉納點才能開爐，再去迷宮多打些素材回來！」`,
    accept: (b) => `「好！拉起風箱！今夜就把吾這身千錘百鍊的匠魂血脈，實打實地敲進下一代核裡！」`,
    farewell: (b) => `「千錘百鍊方成名器！好好磨練這個新子代，讓他成為一族最可靠的盾與矛！」`,
  },
  ancient: {
    label: "莊嚴太古型",
    greet: (b, cnt = 0) => cnt > 0
      ? `「嗡……歷經 ${cnt} 輪星軌交會，吾之太古印記愈發清晰。汝族血脈正逐步逼近真理。」`
      : `「嗡……跨越萬年風沙而來的微光啊。吾乃${b.name || b.name_zh || '神獸'}，見證過無數王朝興衰，如今聽見了汝族的呼喚。」`,
    insufficient: (b, cost) => `「古印尚未甦醒……待奉納魂火匯聚至 ${cost} 之時，再來喚醒吾之真名。」`,
    accept: (b) => `「古老的血脈與嶄新的器皿交會……今夜，讓失落的太古神性在汝族核中重燃！」`,
    farewell: (b) => `「星軌已轉動。帶著這份太古記憶，去寫下屬於你們史萊姆一族的神話吧。」`,
  },
});

export function getBeastArchetype(beast) {
  if (beast?.archetype && ARCHETYPE_DIALOGUES[beast.archetype]) return beast.archetype;
  const name = ((beast?.name || beast?.name_zh) || "") + " " + (beast?.title || "") + " " + (beast?.lore || "");
  const el = (beast?.primary_attribute?.name || beast?.element) || "";
  if (/冥|死|阿努比斯|地獄|冥犬|幽|夜|死神|鴉|烏鴉|黑/.test(name)) return "underworld";
  if (/狐|狸|河童|天狗|洛基|妖|魅|精靈|貓/.test(name)) return "trickster";
  if (/海|鯤|龍王|波塞冬|水|濤|鯨|蛇|蛟|魚/.test(name)) return "sea";
  if (/鍛|鐵|鎚|雷神|巨|熊|金|匠|鋼/.test(name)) return "forge";
  if (/鳳|鶴|鹿|白澤|母|花|月|女神|天照|雅典娜|芙蕾雅|光/.test(name)) return "mother";
  if (/虎|戰|獅|狼|饕餮|窮奇|武|炎|火|朱雀|赤/.test(name) || el === "火") return "war";
  if (/天|鷹|鷲|風|雷|雲|星|日|奧丁|宙斯/.test(name) || el === "風" || el === "雷") return "sky";
  return "ancient";
}

export function getBeastShrineDialogue(beast, cost = 120, fusionCount = 0, customPack = null) {
  const key = getBeastArchetype(beast);
  const pack = ARCHETYPE_DIALOGUES[key] || ARCHETYPE_DIALOGUES.ancient;
  const stageIdx = Math.min(3, Math.max(0, Number(fusionCount) || 0));
  const stageLabels = ["初見・一階神諭", "再會・二階神諭", "親密・三階神諭", "深絆・四階神諭"];
  const stageKeys = ["stage_1_first", "stage_2_repeat", "stage_3_intimate", "stage_4_bonded"];
  const customLine = customPack?.[stageKeys[stageIdx]] || "";
  const nextLine = customPack?.[stageKeys[Math.min(3, stageIdx + 1)]] || "";
  return {
    archetypeKey: key,
    archetypeLabel: pack.label,
    stageIndex: stageIdx,
    stageLabel: stageLabels[stageIdx],
    hasCustomScript: Boolean(customLine),
    greet: customLine ? `「${customLine}」` : pack.greet(beast, fusionCount),
    insufficient: pack.insufficient(beast, cost),
    accept: customLine ? `「${customLine}」` : pack.accept(beast),
    farewell: nextLine && nextLine !== customLine ? `「${nextLine}」` : pack.farewell(beast),
  };
}


// ══════════════════════════════════════════════════════════════
// v0.7.0 新增：百鬼祭強化倍率、鬼神／魔神演出劇本、季節水位、月初小露簡報、未來三個月預報、裝備詳解
// ══════════════════════════════════════════════════════════════

// 未查證可調常數：原作每次百鬼祭後全迷宮鬼會變強，但確切公式未公開，暫以每次 +25% 可調常數實作
export const FESTIVAL_ENEMY_SCALE_STEP = 0.16;

export function getFestivalMonth(state) {
  const hm = Number(state?.hyakkiMonth);
  if ([3, 6, 9, 12].includes(hm)) return hm;
  const fm = Number(state?.festivalMonth);
  if ([3, 6, 9, 12].includes(fm)) return fm;
  return 6;
}

export function getFestivalEnemyScale(state) {
  const clears = Math.max(0, Number(state?.festivalClearCount || 0));
  const rescueBonus = state?.princessRescued ? 0.12 : 0;
  return Number((1 + clears * FESTIVAL_ENEMY_SCALE_STEP + rescueBonus).toFixed(2));
}

export function getSeasonAndTide(month = 1) {
  const m = ((month - 1) % 12) + 1;
  if (m >= 6 && m <= 8) {
    return {
      season: "夏",
      tide: "low",
      tideLabel: "退潮（低水位）",
      tideColor: "#2d8a68",
      effectDesc: "夏季退潮！金塔蓮池與水系迷宮的淹水暗道全面顯露，可通行至隱藏寶箱區。",
    };
  }
  if (m >= 11 || m <= 3) {
    return {
      season: "冬",
      tide: "high",
      tideLabel: "漲潮（高水位）",
      tideColor: "#2b6cb0",
      effectDesc: "冬季漲潮！部分水脈通道遭河水淹沒，須持【引波御守】或待夏季退潮方能通行。",
    };
  }
  return {
    season: (m >= 4 && m <= 5) ? "春" : "秋",
    tide: "mid",
    tideLabel: "平水（中水位）",
    tideColor: "#8c6d3b",
    effectDesc: "水位平穩，主要橋梁與常規通道皆可順利通行。",
  };
}

export const KISHIN_BOSS_STAGING = Object.freeze({
  d_japan: {
    name: "朱鳥居炎鬼神",
    title: "櫻嵐神域・鎮守鬼神",
    civ: "japan",
    intro: "「止步吧，背負短命血脈的史萊姆一族！欲過朱紅鳥居，先接下吾之業火斬！」",
    defeat: "「……好耀眼的戰意。若你們能連勝吾三次，神龕之門自會為你們敞開。」",
  },
  d_egypt: {
    name: "冥沙法老鬼神",
    title: "尼羅冥殿・鎮守鬼神",
    civ: "egypt",
    intro: "「沙海無盡，壽命有限。區區兩載生命，也敢直視冥沙王座？」",
    defeat: "「秤上之羽竟未傾覆……你們的血脈，確實承載著不屈的魂力。」",
  },
  d_india: {
    name: "金剛修羅鬼神",
    title: "金塔蓮池・鎮守鬼神",
    civ: "india",
    intro: "「戰火不息，輪迴不止！能踏過蓮池迷陣來到此處，就讓吾試試你們的覺悟！」",
    defeat: "「痛快！這份世代相傳的武勇，足以撼動金剛之身！」",
  },
  d_norse: {
    name: "霜嶺巨狼鬼神",
    title: "霜原遺跡・鎮守鬼神",
    civ: "norse",
    intro: "「寒風將吞噬弱者的足跡。想奪取霜原秘寶，就用利刃證明你們的熱血！」",
    defeat: "「嗚嗷……連永凍之牙都咬不斷的羈絆，記住今日的勝利吧。」",
  },
  d_china: {
    name: "竹林妖劍鬼神",
    title: "崑崙雲海・鎮守鬼神",
    civ: "china",
    intro: "「劍意如霜，青銅為骨。既入雲海深處，便以你們的傳承奧義領教一二！」",
    defeat: "「好一招世代累積的劍氣！吾願靜候下一次交鋒。」",
  },
  d_greece: {
    name: "聖殿冥犬鬼神",
    title: "奧林匹斯神殿・鎮守鬼神",
    civ: "greece",
    intro: "「冥門雙首已醒，凡闖入神殿禁區者，皆須通過冥犬之試煉！」",
    defeat: "「哼……能跨越神殿試煉的後代，確有資格向諸神借力。」",
  },
  d_celtic: {
    name: "迷霧鹿王鬼神",
    title: "巨石陣橡林・鎮守鬼神",
    civ: "celtic",
    intro: "「古樹見證萬代興衰。短命之族啊，你們的步伐能走出這片迷霧嗎？」",
    defeat: "「橡林之風記住了你們的名字……帶著這份祝福前行吧。」",
  },
  d_mesoamerica: {
    name: "羽蛇祭壇鬼神",
    title: "羽蛇石殿・鎮守鬼神",
    civ: "mesoamerica",
    intro: "「太陽祭壇高懸於頂，唯有獻上最強戰意的血脈，方能見證羽蛇之威！」",
    defeat: "「耀眼如日輪的魂火……祭壇已認可你們的力量。」",
  },
});

export const FESTIVAL_BOSSES = Object.freeze([
  {
    step: 1,
    id: "fest_boss_1",
    name: "夜冥分身・枯櫻使徒",
    title: "第壹回百鬼祭・祭具守護魔神",
    relicName: "【一之祭具・朱櫻鈴】",
    civ: "japan",
    baseTier: 2,
    hpMult: 1.15,
    atkMult: 1.12,
    defMult: 1.05,
    aiProfile: "kurozakura",
    intro: "「哈哈哈哈！歡迎來到百鬼祭壇！想要奪回第一件祭具，就先把你們的血脈留在這裡吧！」",
    defeat: "「哼……這不過是開端。每次祭典過後，諸界妖魔都會變得更加狂暴，做好覺悟吧！」",
    rewardNote: "奪回【一之祭具・朱櫻鈴】！遠征航路全面開放，諸界迷宮妖魔開始強化！",
  },
  {
    step: 2,
    id: "fest_boss_2",
    name: "冥潮魔神・潮丸",
    title: "第貳回百鬼祭・祭具守護魔神",
    relicName: "【二之祭具・蒼波鏡】",
    civ: "india",
    baseTier: 3,
    hpMult: 1.38,
    atkMult: 1.88,
    defMult: 1.55,
    aiProfile: "shiomaru",
    intro: "「狂瀾聽令！區區史萊姆後代，也妄想擊破吾之冥潮鐵壁？用術法併せ攻過來看看！」",
    defeat: "「竟能貫穿冥潮護甲……你們每一代都在變強嗎！」",
    rewardNote: "奪回【二之祭具・蒼波鏡】！諸界妖魔戰力再度提升！",
  },
  {
    step: 3,
    id: "fest_boss_3",
    name: "雙影魔神・虛與襤",
    title: "第參回百鬼祭・祭具守護魔神",
    relicName: "【三之祭具・金剛杵】",
    civ: "china",
    baseTier: 4,
    hpMult: 1.52,
    atkMult: 2.08,
    defMult: 1.18,
    aiProfile: "kyoboro",
    intro: "「虛影鎖定，破滅降臨！若不做好防禦與回復，下一擊便會奪走你們的當主！」",
    defeat: "「雙影俱碎……不可思議的一族羈絆……」",
    rewardNote: "奪回【三之祭具・金剛杵】！諸界妖魔戰力再度提升！",
  },
  {
    step: 4,
    id: "fest_boss_4",
    name: "黑翼魔神・黑蠅",
    title: "第肆回百鬼祭・祭具守護魔神",
    relicName: "【四之祭具・星砂印】",
    civ: "egypt",
    baseTier: 5,
    hpMult: 1.52,
    atkMult: 1.92,
    defMult: 1.20,
    aiProfile: "kurobae",
    intro: "「夜冥大人賜予吾不滅強化之力！見證黑翼覆蓋天穹的絕望吧！」",
    defeat: "「怎麼可能……明明已奪回四件祭具……花露公主已被帶往【闇之神籬】了！」",
    rewardNote: "奪回【四之祭具・星砂印】！觸發主線事件：【花露公主遭擄・闇之神籬現世】！",
  },
  {
    step: 5,
    id: "fest_boss_5",
    name: "枯櫻咒王・夜冥・真身",
    title: "最終決戰・短命之咒的根源",
    relicName: "【五之祭具・原初櫻冠】",
    civ: "japan",
    baseTier: 7,
    hpMult: 1.50,
    atkMult: 1.74,
    defMult: 1.15,
    aiProfile: "yamei_final",
    intro: "「兩載花期已夠漫長。若你們真能跨越百代血脈走到此處，便讓我親自見識這份DNA的極限吧！」",
    defeat: "「……原來如此。即使肉身消逝，意志仍會留在下一個後代體內……是我輸了。」",
    rewardNote: "擊敗終章宿敵【夜冥】！短命之咒徹底瓦解，隱藏職業【陰陽士】正式解禁！",
  },
]);

export const PRINCESS_RESCUE_BOSS = Object.freeze({
  id: "boss_princess_rescue",
  name: "冥鎧魔神・力丸",
  title: "闇之神籬・公主囚禁魔神",
  civ: "japan",
  baseTier: 6,
  hpMult: 1.42,
  atkMult: 1.92,
  defMult: 1.30,
  aiProfile: "rikimaru",
  intro: "「想要救走花露公主？先用你們歷代累積的拳刃，砸碎吾這身冥鐵重鎧吧！」",
  defeat: "「咕啊……好猛烈的氣勢！公主……就交給你們帶回屋敷了……！」",
  rewardNote: "成功救出【花露公主】！隱藏狂戰職業【鬼頭】正式解禁，終章祭壇開啟！",
});

export function getEquipmentDetailInfo(item) {
  if (!item) return null;
  const jobObj = item.job && item.job !== "any" ? JOBS[item.job] : null;
  const notes = [];
  if (item.slot === "weapon") {
    if (jobObj) notes.push(`裝備職業：${jobObj.name}（${jobObj.rangeDesc}）`);
    if (item.element && item.element !== "無") notes.push(`武器屬性：${item.element}屬性（對相剋妖魔傷害提升）`);
    if (item.job === "cannon") notes.push("大筒特性：戰鬥中可隨時切換【散彈】全體轟炸或【單發】集中重創。");
    if (item.job === "onmyoshi") notes.push("陰陽士特性：前列攻擊橫掃整列，且有機率觸發二連擊。");
    if (item.isHeirloom) { ensureHeirloomFields(item); notes.push("特注傳家武具：隨討伐數累積魂力升級；持有人離世時自動傳給同職業族人（優先實子，其次年幼者）。"); notes.push(describeHeirloom(item)); }
    notes.push("戰鬥中可隨時點擊【換裝】免費切換行囊內的同職業武器。");
  } else if (item.slot === "armor") {
    notes.push(item.tier >= 3 ? "重甲特性：高防禦減傷，劍士／破甲裝備時可觸發自動防禦減輕傷害。" : "輕中防具：兼顧機動與防護，不影響閃避率。");
  } else if (item.dungeonOnly) {
    notes.push("迷宮限定道具：僅能於迷宮探索或迷宮戰鬥中使用。");
  }
  return {
    ...item,
    jobName: jobObj ? jobObj.name : "全職業通用",
    notes,
  };
}

export function buildThreeMonthForecast(state) {
  const year = state?.calendar?.year ?? state?.year ?? 1;
  const month = state?.calendar?.month ?? state?.month ?? 1;
  const festM = getFestivalMonth(state);
  const living = (state?.members || []).filter(m => m && m.alive !== false);
  const items = [];
  for (let offset = 1; offset <= 3; offset++) {
    const absM = (year - 1) * 12 + (month - 1) + offset;
    const fy = Math.floor(absM / 12) + 1;
    const fm = (absM % 12) + 1;
    const tide = getSeasonAndTide(fm);
    const events = [];
    if (fm === festM) {
      events.push({ tag: "百鬼祭", color: "#c53a28", text: "年度百鬼祭開幕（全程紅火・祭具奪還）" });
    }
    if (fm === 6) events.push({ tag: "退潮", color: "#2d8a68", text: "進入夏季退潮，水下暗道開放" });
    if (fm === 11) events.push({ tag: "漲潮", color: "#2b6cb0", text: "進入冬季漲潮，部分水路封閉" });
    for (const m of living) {
      const futureAge = (m.ageMonths || 0) + offset;
      if (futureAge === 2) events.push({ tag: "初陣", color: "#2d8a68", text: `${m.name} 滿 2 月齡初陣（可出陣）` });
      if (futureAge === 8) events.push({ tag: "元服", color: "#b7882c", text: `${m.name} 滿 8 月齡元服（可交神）` });
      if (futureAge === (m.lifespanMonths || m.lifespan || 22) - 2) events.push({ tag: "壽命", color: "#8c2d2d", text: `${m.name} 壽命將盡（餘 2 月）` });
    }
    if (events.length === 0) {
      events.push({ tag: "平穩", color: "#6b5a48", text: `${tide.season}季・${tide.tideLabel}` });
    }
    items.push({ year: fy, month: fm, season: tide.season, tideLabel: tide.tideLabel, tideColor: tide.tideColor, isFestival: fm === festM, events });
  }
  return items;
}

export function buildAideMonthBriefing(state) {
  const month = state?.calendar?.month ?? state?.month ?? 1;
  const festM = getFestivalMonth(state);
  const tide = getSeasonAndTide(month);
  const living = (state?.members || []).filter(m => m && m.alive !== false);
  const alerts = [];

  if (month === festM) {
    alerts.push({ level: "urgent", text: `本月正是年度【百鬼祭】！前往迷宮深處挑戰祭具守護魔神，奪回祭具吧！` });
  } else {
    const monthsUntil = (festM - month + 12) % 12;
    if (monthsUntil <= 2) {
      alerts.push({ level: "info", text: `距離年度【百鬼祭】（${festM} 月）僅剩 ${monthsUntil} 個月，請提前整頓武具與卷物。` });
    }
  }

  if (state?.princessKidnapped && !state?.princessRescued) {
    alerts.push({ level: "story", text: "花露公主仍被囚禁於【闇之神籬】！雖無時限懲罰，但準備萬全後請務必前往救出公主（可解禁新職業【鬼頭】）。" });
  }

  alerts.push({ level: "tide", text: `本月氣候為【${tide.season}季・${tide.tideLabel}】：${tide.effectDesc}` });

  const elders = living.filter(m => ((m.lifespanMonths || m.lifespan || 22) - (m.ageMonths || 0)) <= 3);
  if (elders.length > 0) {
    alerts.push({ level: "warn", text: `壽命提醒：${elders.map(e => `${e.name}(餘${Math.max(0,(e.lifespanMonths||e.lifespan||22)-(e.ageMonths||0))}月)`).join("、")} 接近壽限，請把握時間進行交神融魂或傳承奧義。` });
  }

  const injured = living.filter(m => (m.health ?? 100) < 70);
  if (injured.length > 0) {
    alerts.push({ level: "warn", text: `健康警示：${injured.map(e => `${e.name}(健康${e.health})`).join("、")} 體況偏低，建議休養或以丹藥調理。` });
  }

  const trainees = living.filter(m => (m.ageMonths || 0) < 2 && !m.trainerId);
  if (trainees.length > 0) {
    alerts.push({ level: "info", text: `幼苗訓育：${trainees.map(e => e.name).join("、")} 尚未指派親代訓練，可於「訓育・術・奧義」的「新生兒訓育」分頁安排自習或親代指導。` });
  }

  if (living.length <= 2) {
    alerts.push({ level: "warn", text: "一族現存人數偏少，建議儘早前往神龕交神融魂，延續血脈！" });
  }

  return {
    speaker: "引路花精・小露",
    headline: `第 ${state?.calendar?.year ?? state?.year ?? 1} 年 ${month} 月・月初報告`,
    tide,
    alerts,
  };
}


// ══ 神社奉祀・供物與神之加護系統 ══
export const OFFERING_ITEM_IDS = Object.freeze([
  "of_sake", "of_mochi", "of_flower", "of_rice",
  "of_fish", "of_inst", "of_hair", "of_poem",
]);
export const MAX_OFFERINGS_PER_GOD = 4;
export const OFFERING_DURATION_MONTHS = 3;
export const ENSHRINED_FUSION_DISCOUNT = 0.15;

const NAMED_FAVORITE_OFFERINGS = Object.freeze({
  "青龍": "of_sake",
  "白虎": "of_fish",
  "朱雀": "of_flower",
  "玄武": "of_mochi",
  "麒麟": "of_poem",
  "鳳凰": "of_inst",
  "白澤": "of_poem",
  "饕餮": "of_fish",
  "窮奇": "of_sake",
  "渾沌": "of_mochi",
  "九尾": "of_rice",
  "九尾狐": "of_rice",
  "八岐": "of_sake",
  "八岐大蛇": "of_sake",
  "河童": "of_sake",
  "天狗": "of_sake",
  "玉藻前": "of_hair",
  "稻荷": "of_rice",
});

export function getMaxEnshrinedCount(shrineLevel = 1) {
  return Math.min(4, Math.max(1, Math.floor(shrineLevel || 1)));
}

export function getBeastFavoriteOffering(beast) {
  if (!beast) return "of_sake";
  if (beast.favoriteOffering && OFFERING_ITEM_IDS.includes(beast.favoriteOffering)) {
    return beast.favoriteOffering;
  }
  const name = String(beast.name || "");
  for (const [key, ofId] of Object.entries(NAMED_FAVORITE_OFFERINGS)) {
    if (name.includes(key)) return ofId;
  }
  const seed = (beast.index || 0) + name.split("").reduce((acc, ch) => acc + ch.charCodeAt(0), 0);
  return OFFERING_ITEM_IDS[Math.abs(seed) % OFFERING_ITEM_IDS.length];
}

export function decayShrineOfferings(state) {
  if (!state?.shrineOfferings || typeof state.shrineOfferings !== "object") return 0;
  let expired = 0;
  for (const [bid, list] of Object.entries(state.shrineOfferings)) {
    if (!Array.isArray(list)) { delete state.shrineOfferings[bid]; continue; }
    const next = [];
    for (const entry of list) {
      const left = (entry.monthsLeft ?? OFFERING_DURATION_MONTHS) - 1;
      if (left > 0) next.push({ ...entry, monthsLeft: left });
      else expired += 1;
    }
    state.shrineOfferings[bid] = next;
  }
  return expired;
}

export function rollShrineDivineProtection(shrineOfferings, enshrinedBeasts = [], kind = "offense", forceTrigger = false) {
  if (!shrineOfferings || !Array.isArray(enshrinedBeasts) || !enshrinedBeasts.length) return null;
  const candidates = [];
  for (const b of enshrinedBeasts) {
    const list = shrineOfferings[b.id];
    if (Array.isArray(list) && list.length > 0) {
      candidates.push({ beast: b, list });
    }
  }
  if (!candidates.length) return null;
  const chosen = candidates[Math.floor(Math.random() * candidates.length)];
  const favIdx = chosen.list.findIndex(o => o.isFavorite);
  const idx = favIdx >= 0 ? favIdx : 0;
  const entry = chosen.list[idx];
  const baseChance = kind === "defense" ? 0.34 : 0.24;
  const chance = baseChance + (entry.isFavorite ? 0.16 : 0);
  if (!forceTrigger && Math.random() >= chance) return null;
  chosen.list.splice(idx, 1);
  const item = getItemById(entry.itemId);
  return {
    beastId: chosen.beast.id,
    beastName: chosen.beast.name,
    itemId: entry.itemId,
    itemName: item?.name || "供物",
    isFavorite: Boolean(entry.isFavorite),
    kind,
  };
}


// ══ 神獸解放記念道具系統 ══
export function getBeastLiberationItemId(beast) {
  if (!beast || beast.isUjigami) return null;
  const rule = getBeastUnlockRule(beast);
  if (rule.type === "starter") return null; // 初期開放神獸不發放解放記念
  const name = String(beast.name || "");
  if (name.includes("九尾")) return "lib_kyubi";
  if (name.includes("八岐")) return "lib_orochi";
  if (name.includes("河童")) return "lib_kappa";
  if (rule.type === "kishin") {
    const map = {
      d_china: "lib_china_kishin",
      d_japan: "lib_japan_kishin",
      d_greece: "lib_greece_kishin",
      d_norse: "lib_norse_kishin",
      d_egypt: "lib_egypt_kishin",
      d_celtic: "lib_celtic_kishin",
      d_india: "lib_india_kishin",
      d_mesoamerica: "lib_meso_kishin",
    };
    return map[rule.dungeonId] || "lib_generic_relic";
  }
  return "lib_generic_relic";
}

export function claimNewlyLiberatedBeastRewards(beasts = [], state) {
  if (!state || !Array.isArray(beasts)) return [];
  state.claimedLiberationRewards = Array.isArray(state.claimedLiberationRewards) ? state.claimedLiberationRewards : [];
  state.inventory = Array.isArray(state.inventory) ? state.inventory : [];
  const granted = [];
  for (const b of beasts) {
    if (!b || state.claimedLiberationRewards.includes(b.id)) continue;
    const itemId = getBeastLiberationItemId(b);
    if (!itemId) continue;
    if (!isBeastUnlocked(b, state)) continue;
    state.claimedLiberationRewards.push(b.id);
    state.inventory.push(itemId);
    const item = getItemById(itemId);
    granted.push({ beastId: b.id, beastName: b.name, itemId, item });
  }
  return granted;
}
