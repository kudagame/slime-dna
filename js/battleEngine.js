import { ancestorBlessingTotals } from "./ancestorBlessings.js?v=0.7.27";
function hasActiveAncestorBlessings() { return ancestorBlessingTotals().count > 0; }
// 命中特效：GPT 靜態圖（assets/weapon_fx/gpt_parts/fx_*.png），在敵人身上快速放大再淡出（約 250ms）
const HIT_FX_PARTS = {
  slash_sword: "fx_slash", sweep_naginata: "fx_slash", whip_seal: "fx_slash",
  hammer_slam: "fx_blunt", fist_combo: "fx_blunt",
  oni_claw: "fx_claw",
  thrust_spear: "fx_pierce", arrow_shot: "fx_pierce", arrow_rain: "fx_pierce",
  cannon_blast: "fx_blast",
  fan_dance: "fx_gust", kagura_halo: "fx_gust",
};
const HIT_FX_IMG = {};
for (const n of new Set(Object.values(HIT_FX_PARTS))) {
  const im = new Image();
  im.src = `assets/weapon_fx/gpt_parts/${n}.png?v=gpt-parts-1`;
  HIT_FX_IMG[n] = im;
}
const HIT_FX_TICKS = 15; // 60 tick/秒 ≈ 250ms
// 畫面上的大小（戰場畫布像素，長邊）
const HIT_FX_SIZE = { fx_slash: 150, fx_blunt: 150, fx_claw: 150, fx_gust: 150, fx_pierce: 112, fx_blast: 196 };

function hitFxImage(fxType) {
  const im = HIT_FX_IMG[HIT_FX_PARTS[fxType]];
  return im && im.complete && im.naturalWidth > 0 ? im : null;
}

function drawHitFx(ctx, v, img, elapsed) {
  if (elapsed < 0 || elapsed >= HIT_FX_TICKS) return;
  const u = elapsed / HIT_FX_TICKS;
  // 前 35% 從 0.35 倍快速放大到 1.08 倍，之後稍微回穩並淡出
  let scale;
  if (u < 0.35) {
    const q = u / 0.35;
    scale = 0.35 + 0.73 * (1 - (1 - q) * (1 - q));
  } else {
    scale = 1.08 - 0.08 * ((u - 0.35) / 0.65);
  }
  const alpha = u < 0.45 ? 1 : Math.max(0, 1 - (u - 0.45) / 0.55);
  const part = HIT_FX_PARTS[v.fxType];
  const base = (HIT_FX_SIZE[part] || 150) * (v.big ? 1.18 : 1) * (v.isCrit ? 1.12 : 1);
  const long = Math.max(img.naturalWidth, img.naturalHeight);
  const k = (base / long) * scale;
  const w = Math.round(img.naturalWidth * k);
  const h = Math.round(img.naturalHeight * k);
  // 連擊時稍微錯開位置，看得出是好幾下
  const hi = v.hitIdx || 0;
  let ox = hi ? ((hi % 2) ? 16 : -14) : 0;
  let oy = hi ? ((hi % 3) - 1) * 14 : 0;
  let mirror = false;
  if (v.fxType === "oni_claw" && v.oniStep) {
    if (v.oniStep < 3) {
      // 第 1、2 擊：小爪痕
      const kk = 0.62;
      ox += v.oniStep === 1 ? -6 : 6;
      oy += v.oniStep === 1 ? 8 : -8;
      ctx.save();
      ctx.imageSmoothingEnabled = false;
      ctx.globalAlpha = alpha;
      const sw = Math.round(w * kk), sh = Math.round(h * kk);
      ctx.drawImage(img, Math.round(v.x + ox - sw / 2), Math.round(v.y + oy - sh / 2), sw, sh);
      ctx.restore();
      return;
    }
    // 第 3 擊：較大的交叉爪痕（原圖＋上下翻轉的一份）
    const kk = 1.3;
    const bw = Math.round(w * kk), bh = Math.round(h * kk);
    ctx.save();
    ctx.imageSmoothingEnabled = false;
    ctx.globalAlpha = alpha;
    ctx.drawImage(img, Math.round(v.x - bw / 2), Math.round(v.y - bh / 2), bw, bh);
    ctx.translate(Math.round(v.x), Math.round(v.y));
    ctx.scale(1, -1);
    ctx.drawImage(img, Math.round(-bw / 2), Math.round(-bh / 2), bw, bh);
    ctx.restore();
    return;
  }
  const prevSmooth = ctx.imageSmoothingEnabled;
  const prevAlpha = ctx.globalAlpha;
  ctx.imageSmoothingEnabled = false;
  ctx.globalAlpha = alpha;
  ctx.drawImage(img, Math.round(v.x + ox - w / 2), Math.round(v.y + oy - h / 2), w, h);
  ctx.imageSmoothingEnabled = prevSmooth;
  ctx.globalAlpha = prevAlpha;
}

import { getDNAFrame, dnaFrameCount, drawDNAAligned, memberSlimeSrc } from "./dnaArt.js?v=0.7.27";
import { getMemberDNA } from "./beastAvailability.js?v=0.7.27";
import { memberBlessing, BLESSING_TUNING } from "./blessings.js?v=0.7.27";
import { initWeaponFx, armWeaponFx, getWeaponFxSlimeImage, updateWeaponFx, drawWeaponFxBehind, drawWeaponFxFront, ONI_HIT_TICKS } from "./weaponFx.js?v=0.7.27";
import { initChoiMoves, isChoiMotion, startChoiMove, stepChoiMove, drawChoiWorldBack, drawChoiClawsBehind, drawChoiClawsFront, drawChoiWorldFront } from "./choiMoves.js?v=0.7.27";
import { initFighterMoves, isFighterMotion, getOugiFighterMove, startFighterMove, stepFighterMove, drawFighterWorldBack, drawFighterWeaponBehind, drawFighterWeaponFront, drawFighterWorldFront } from "./fighterMoves.js?v=0.7.27";
import { startSpellCast, startComboJoin, startComboUnleash, spellPoseFor, drawSpellGround, drawSpellFront } from "./spellMoves.js?v=0.7.27";
// battleEngine.js — v0.3.0 深度水墨回合制戰鬥（進言忠誠＋前後列職業射程＋多人合體詠唱＋自創奧義＋大將逃跑倒數＋戰敗倒地精靈）
import {
  JOBS, COMBO_SPELLS, COMBO_MULTIPLIER, SPELLS_CATALOG, getSpellById, STATUS_EFFECTS,
  isStatusImmune, getStatusResistChance, rollShrineDivineProtection,
  markKishinDowned, getMemberHeirloomAbilities, DUNGEON_KISHIN_MAP,
  GREEN_SLOT_KILL_THRESHOLD, getItemById, stackInventory,
  drawRandomLootItem, getMemberTotalStats, createPersonalOugi, getOugiDetailInfo,
  ensureMemberV3Fields, checkOugiCreationForMember, getEquipmentDetailInfo,
} from "./gameSystems.js?v=0.7.27";
import {
  applyBattleKO, getHealthStatus, getEffectiveCombatStats,
} from "./defeatDeathModule.js?v=0.7.27";


// ══ T-209 敵方隊形與強度（致敬原作《俺の屍を越えてゆけ》系列） ══
// 原作：迷宮中徘徊的敵方符號本身就是該隊的「大將」，大將率領雜魚成群出現；
// 敵我皆分前列／後列；打倒大將即勝利，大將逃走則帶走全部戰利品。
// 敵方數量上限 8 體（原作時間經過說明：「敵8体味方4人では1巡経過するのに全体で12手必要」）。
export const ENEMY_GROUP_MAX = 8;

// 各有效階級（迷宮階位＋淺／中／深層加成）的雜魚戰敵方總數範圍 [最少, 最多]
const GROUP_SIZE_BY_TIER = {
  1: [3, 3], 2: [3, 4], 3: [4, 5], 4: [4, 5], 5: [5, 6],
  6: [5, 6], 7: [6, 7], 8: [6, 7], 9: [7, 8], 10: [7, 8],
};
// 頭目戰的護衛數（原作鬼神多帶 2～5 名お供，例如くらら前列 4 體水子、伏丸 5 匹犬）
const BOSS_ESCORTS_BY_TIER = {
  1: [2, 2], 2: [2, 3], 3: [2, 3], 4: [3, 3], 5: [3, 4],
  6: [3, 4], 7: [4, 4], 8: [4, 5], 9: [4, 5], 10: [5, 5],
};

// 後列型敵人：施術、遠程、支援型（原作如使用術的ウロコ娘、雷オコシ、化け提灯等）
export const BACK_ROW_LINEAGES = new Set([
  "jp_lantern", "eg_scarab", "in_naga", "no_draugr",
  "cn_bronze", "gr_gorgon", "ce_spriggan", "me_serpent",
]);

// 強度曲線（對齊原作《俺屍2》「しっかり」標準難度與我方世代成長曲線）：
// Lv1 平均 HP≈109/攻48/防42；Lv5 HP≈216/攻85/防75；Lv10 HP≈377/攻137/防124；Lv14 HP≈602/攻215/防197；Lv20 HP≈976/攻336/防306
const ENEMY_CURVE = {
  1:  { mHp: 78,   mAtk: 34,  mDef: 14,  spd: 42,  cHp: 2.7, cAtk: 1.30, bHp: 7.5, bAtk: 1.58 },
  2:  { mHp: 122,  mAtk: 50,  mDef: 22,  spd: 52,  cHp: 2.8, cAtk: 1.32, bHp: 7.8, bAtk: 1.60 },
  3:  { mHp: 175,  mAtk: 68,  mDef: 32,  spd: 64,  cHp: 2.8, cAtk: 1.35, bHp: 8.0, bAtk: 1.62 },
  4:  { mHp: 235,  mAtk: 88,  mDef: 42,  spd: 76,  cHp: 2.9, cAtk: 1.36, bHp: 8.2, bAtk: 1.64 },
  5:  { mHp: 300,  mAtk: 108, mDef: 54,  spd: 90,  cHp: 2.9, cAtk: 1.38, bHp: 8.4, bAtk: 1.65 },
  6:  { mHp: 375,  mAtk: 130, mDef: 66,  spd: 104, cHp: 3.0, cAtk: 1.40, bHp: 8.5, bAtk: 1.66 },
  7:  { mHp: 455,  mAtk: 152, mDef: 78,  spd: 120, cHp: 3.0, cAtk: 1.42, bHp: 8.6, bAtk: 1.68 },
  8:  { mHp: 495,  mAtk: 172, mDef: 72,  spd: 136, cHp: 3.0, cAtk: 1.42, bHp: 7.4, bAtk: 1.66 },
  9:  { mHp: 580,  mAtk: 196, mDef: 84,  spd: 152, cHp: 3.0, cAtk: 1.44, bHp: 7.6, bAtk: 1.68 },
  10: { mHp: 670,  mAtk: 222, mDef: 96,  spd: 168, cHp: 3.1, cAtk: 1.45, bHp: 7.8, bAtk: 1.70 },
};

// 血量反推（原作錨點：葦切四夜子 HP 5000／クリア後 7000、土々呂震玄・愛宕屋モミジ 後半 5000 超、
// 十六夜伏丸のお供 ☆7 で体力 1000 超）。依迷宮有效階級給鬼神本體 HP 倍率，主線魔神另給倍率。
const KISHIN_HP_BACKCALC_BY_TIER = { 1: 8.55, 2: 5.25, 3: 4.0, 4: 2.3, 5: 1.5, 6: 1.35, 7: 1.2, 8: 1.0, 9: 1.0, 10: 1.0 };
const STORY_BOSS_HP_BACKCALC = { fest_boss_1: 4.57, fest_boss_2: 2.6, fest_boss_3: 1.7, fest_boss_4: 1.35, fest_boss_5: 1.3, boss_princess_rescue: 1.25 };
const KISHIN_ATK_BACKCALC_BY_TIER = { 2: 0.70 };
const STORY_BOSS_ATK_BACKCALC = { fest_boss_1: 0.60 };
function bossAtkBackcalc(isStoryBoss, tier, bossStaging) {
  if (isStoryBoss) return STORY_BOSS_ATK_BACKCALC[bossStaging?.id] ?? 1;
  return KISHIN_ATK_BACKCALC_BY_TIER[Math.max(1, Math.min(10, Math.round(tier || 1)))] ?? 1;
}
function bossHpBackcalc(isStoryBoss, tier, bossStaging) {
  if (isStoryBoss) return STORY_BOSS_HP_BACKCALC[bossStaging?.id] ?? 1;
  return KISHIN_HP_BACKCALC_BY_TIER[Math.max(1, Math.min(10, Math.round(tier || 1)))] ?? 1;
}

export function getEnemyCurve(effTier) {
  const t = Math.max(1, Math.min(10, Math.round(effTier || 1)));
  return ENEMY_CURVE[t];
}

// 敵方傷害公式（雙曲減傷：防禦始終有感但不會把頭目打成 4 點刮痧）
export function calcEnemyDamage(effAtk, effDef, opts = {}) {
  const rng = opts.rng || Math.random;
  const mult = opts.mult ?? 1.0;
  const isMagic = Boolean(opts.isMagic);
  const armorIgnore = opts.armorIgnore ?? 0;
  const defEff = Math.max(0, effDef * (1 - armorIgnore));
  const defWeight = isMagic ? 0.44 : 0.72;
  const defFactor = 100 / (100 + defEff * defWeight);
  const jitter = 0.92 + rng() * 0.16;
  const raw = Math.round(effAtk * mult * defFactor * jitter);
  return Math.max(opts.minDmg ?? (isMagic ? 8 : 6), raw);
}

// 頭目／魔神專屬戰術 AI（原作風格：自我強化、隊長鎖定、高防鐵壁、異常風暴與最終戰三形態變化）
export function chooseBossAiAction(enemy, { allies = [], enemies = [], round = 1, tier = 1, bossStaging = null, rng = Math.random } = {}) {
  const profile = bossStaging?.aiProfile || enemy?.aiProfile || "kishin";
  const hpRatio = enemy.hp / Math.max(1, enemy.maxHp);
  const atkBuff = enemy.buffs?.atk || 0;
  const defBuff = enemy.buffs?.def || 0;
  const cd = enemy.statusSkillCooldown ?? enemy.cooldown ?? 0;

  // 最終魔神・夜冥真身：三形態變化（HP <= 66% 二形態、HP <= 33% 最終形態）
  if (profile === "yamei_final") {
    const curPhase = enemy.bossPhase || 1;
    if (curPhase < 3 && hpRatio <= 0.33) {
      enemy.bossPhase = 3;
      return {
        kind: "buff", name: "最終形態・萬代怨櫻覺醒", stats: ["atk", "def", "spd"], layers: 1,
        targetAllEnemies: false, cooldown: 0, phaseBanner: "【最終形態・萬代怨櫻】夜冥解放怨念，攻防速全面激增！", color: "#9b1c1c",
      };
    }
    if (curPhase < 2 && hpRatio <= 0.66) {
      enemy.bossPhase = 2;
      return {
        kind: "buff", name: "第二形態・咒櫻開花", stats: ["atk", "spd"], layers: 1,
        targetAllEnemies: false, cooldown: 0, phaseBanner: "【第二形態・咒櫻覺醒】夜冥魔力暴走，攻速大幅提升！", color: "#b82c22",
      };
    }
    const phase = enemy.bossPhase || 1;
    if (cd <= 0) {
      const r = rng();
      if (phase >= 3) {
        if (r < 0.42) return { kind: "skill", name: "萬代怨櫻・滅世嵐", aoe: true, isMagic: true, dmgMult: 1.22, statusId: r < 0.21 ? "confuse" : "venom", chance: 0.55, cooldown: 1, color: "#9b1c1c" };
        if (r < 0.72) return { kind: "skill", name: "短命之咒・封魂陣", aoe: true, isMagic: true, dmgMult: 1.05, statusId: "seal", chance: 0.65, cooldown: 1, color: "#4b5563" };
        return { kind: "skill", name: "咒王斷首刃", aoe: false, targetLeader: true, isMagic: false, dmgMult: 1.55, armorIgnore: 0.30, statusId: "burn", chance: 0.50, cooldown: 1, color: "#c53a28" };
      }
      if (phase === 2) {
        if (r < 0.45) return { kind: "skill", name: "枯櫻血風暴", aoe: true, isMagic: true, dmgMult: 1.08, statusId: "burn", chance: 0.50, cooldown: 1, color: "#dc2626" };
        if (r < 0.75) return { kind: "skill", name: "櫻影絕命刺", aoe: false, targetLeader: true, isMagic: false, dmgMult: 1.45, armorIgnore: 0.25, cooldown: 1, color: "#b82c22" };
        return { kind: "buff", name: "咒王陰陽強化", stats: ["atk", "def"], layers: 1, targetAllEnemies: true, cooldown: 2, color: "#7b3fa0" };
      }
      if (atkBuff < 1 && r < 0.35) {
        return { kind: "buff", name: "陰陽魔陣・攻防↑", stats: ["atk", "def"], layers: 1, targetAllEnemies: false, cooldown: 2, color: "#7b3fa0" };
      }
      if (r < 0.72) return { kind: "skill", name: "枯櫻咒波", aoe: true, isMagic: true, dmgMult: 0.98, statusId: "seal", chance: 0.45, cooldown: 1, color: "#6d28d9" };
    }
    return { kind: "normal" };
  }

  // 第壹回魔神・枯櫻使徒
  if (profile === "kurozakura") {
    if (cd <= 0) {
      const r = rng();
      if (round === 1 || (atkBuff < 1 && r < 0.28)) {
        return { kind: "buff", name: "櫻魔鼓舞・攻速↑", stats: ["atk", "spd"], layers: 1, targetAllEnemies: false, cooldown: 2, color: "#c53a28" };
      }
      if (r < 0.65) return { kind: "skill", name: "枯櫻炎嵐", aoe: true, isMagic: true, dmgMult: 0.95, statusId: "burn", chance: 0.45, cooldown: 1, color: "#dc2626" };
      if (r < 0.85) return { kind: "skill", name: "使徒鎖喉斬", aoe: false, targetLeader: true, isMagic: false, dmgMult: 1.32, armorIgnore: 0.15, cooldown: 1, color: "#b82c22" };
    }
    return { kind: "normal" };
  }

  // 第貳回魔神・潮丸（高防鐵壁，鼓勵術法／併せ突破）
  if (profile === "shiomaru") {
    if (cd <= 0) {
      const r = rng();
      if (defBuff < 2 && (round === 1 || r < 0.34)) {
        return { kind: "buff", name: "冥潮鐵壁・防↑", stats: ["def"], layers: 1, targetAllEnemies: true, cooldown: 2, color: "#2563eb" };
      }
      if (r < 0.72) return { kind: "skill", name: "冥潮大狂瀾", aoe: true, isMagic: true, dmgMult: 1.02, statusId: "poison", chance: 0.45, cooldown: 1, color: "#1d4ed8" };
      return { kind: "skill", name: "重潮壓頂", aoe: false, isMagic: false, dmgMult: 1.38, armorIgnore: 0.20, statusId: "stun", chance: 0.35, cooldown: 1, color: "#1e40af" };
    }
    return { kind: "normal" };
  }

  // 第參回魔神・虛與襤（鎖定當主高傷＋全體破滅）
  if (profile === "kyoboro") {
    if (cd <= 0) {
      const r = rng();
      if (r < 0.45) return { kind: "skill", name: "虛影鎖定・當主狙殺", aoe: false, targetLeader: true, isMagic: false, dmgMult: 1.52, armorIgnore: 0.28, cooldown: 1, color: "#9b1c1c" };
      if (r < 0.80) return { kind: "skill", name: "雙影破滅波", aoe: true, isMagic: true, dmgMult: 1.05, statusId: "confuse", chance: 0.40, cooldown: 1, color: "#b45309" };
      if (atkBuff < 2) return { kind: "buff", name: "雙影共鳴・攻↑", stats: ["atk"], layers: 1, targetAllEnemies: true, cooldown: 2, color: "#7c2d12" };
    }
    return { kind: "normal" };
  }

  // 第肆回魔神・黑蠅（頻繁全體強化＋劇毒全體攻勢）
  if (profile === "kurobae") {
    if (cd <= 0) {
      const r = rng();
      if ((round === 1 || atkBuff < 2) && r < 0.42) {
        return { kind: "buff", name: "黑翼魔陣・全敵攻防↑", stats: ["atk", "def"], layers: 1, targetAllEnemies: true, cooldown: 1, color: "#4c1d95" };
      }
      if (r < 0.78) return { kind: "skill", name: "黑翼劇毒天幕", aoe: true, isMagic: true, dmgMult: 1.08, statusId: "venom", chance: 0.55, cooldown: 1, color: "#7b3fa0" };
      return { kind: "skill", name: "黑翼急襲", aoe: false, targetLeader: true, isMagic: false, dmgMult: 1.48, armorIgnore: 0.25, cooldown: 1, color: "#581c87" };
    }
    return { kind: "normal" };
  }

  // 公主救出魔神・力丸（冥鐵重鎧＋猛烈重擊）
  if (profile === "rikimaru") {
    if (cd <= 0) {
      const r = rng();
      if ((round === 1 || defBuff < 2) && r < 0.34) {
        return { kind: "buff", name: "冥鐵剛軀・攻防↑", stats: ["atk", "def"], layers: 1, targetAllEnemies: false, cooldown: 2, color: "#475569" };
      }
      if (r < 0.68) return { kind: "skill", name: "冥鎧裂地拳", aoe: false, isMagic: false, dmgMult: 1.58, armorIgnore: 0.25, statusId: "stun", chance: 0.40, cooldown: 1, color: "#991b1b" };
      return { kind: "skill", name: "冥鐵震地波", aoe: true, isMagic: false, dmgMult: 1.05, statusId: "burn", chance: 0.35, cooldown: 1, color: "#b45309" };
    }
    return { kind: "normal" };
  }

  // 一般迷宮鎮守鬼神 AI（比普通雜魚更有壓迫感：會自我強化、重擊與全體妖術）
  if (cd <= 0) {
    const r = rng();
    if (atkBuff < 1 && r < 0.24) {
      return { kind: "buff", name: "鬼神威壓・攻防↑", stats: ["atk", "def"], layers: 1, targetAllEnemies: false, cooldown: 2, color: "#9a3412" };
    }
    if (r < 0.56) {
      return { kind: "skill", name: "鬼神妖嵐", aoe: true, isMagic: true, dmgMult: 0.92, statusId: tier >= 4 ? "venom" : "burn", chance: 0.45, cooldown: 1, color: "#dc2626" };
    }
    if (r < 0.78) {
      return { kind: "skill", name: "鬼神破軍斬", aoe: false, isMagic: false, dmgMult: 1.32, armorIgnore: 0.18, cooldown: 1, color: "#b82c22" };
    }
  }
  return { kind: "normal" };
}

function randInt(a, b, rng) {
  return a + Math.floor(rng() * (b - a + 1));
}

// 產生一場戰鬥的敵方編成（純資料，方便模擬腳本直接呼叫）
export function buildEnemyGroup({ civPool, allEnemies, effTier, isBoss, bossName = null, bossStaging = null, enemyAmbush = false, festivalScale = 1, isFever = false, rng = Math.random }) {
  const isStoryBoss = Boolean(isBoss && (bossStaging?.isFestivalBoss || bossStaging?.isPrincessBoss));
  const resolvedTier = (isStoryBoss && Number(bossStaging?.baseTier) > 0)
    ? Math.max(1, Math.min(10, Math.round(bossStaging.baseTier)))
    : Math.max(1, Math.min(10, effTier));
  const tierClamp = Math.max(1, Math.min(3, resolvedTier));
  const lineages = [...new Set(civPool.filter(e => e.role !== "boss").map(e => e.lineage))];
  const linA = lineages[0];
  const linB = lineages[1] || linA;
  const pickTier = (lin, t) => civPool.find(e => e.lineage === lin && e.tier === t)
    || civPool.find(e => e.lineage === lin)
    || allEnemies[0];
  const rawBoss = civPool.find(e => e.role === "boss") || allEnemies.find(e => e.role === "boss") || allEnemies[0];
  const t = resolvedTier;
  const curve = ENEMY_CURVE[t];
  // 主線魔神（百鬼祭／公主救出）已自帶專屬 baseTier 與倍率，不重複疊加全迷宮祭典倍率
  const worldScale = isStoryBoss ? 1.0 : (Number(festivalScale) || 1);
  const scale = worldScale * (isFever ? 1.12 : 1);
  const scaleAtk = worldScale * (isFever ? 1.06 : 1);

  // 大將：迷宮符號本身。一般戰用該文明的高階種，頭目戰用鎮守鬼神／魔神
  const captainDef = isBoss
    ? { ...rawBoss, name: bossName || bossStaging?.name || rawBoss?.name || "鎮守鬼神" }
    : pickTier(linA, Math.min(3, tierClamp + 1));

  const range = (isBoss ? BOSS_ESCORTS_BY_TIER : GROUP_SIZE_BY_TIER)[t];
  // 頭目戰的 BOSS_ESCORTS_BY_TIER 直接代表護衛數（不含本體）；雜魚戰的 GROUP_SIZE_BY_TIER 含大將本身
  const escorts = isBoss
    ? Math.max(2, randInt(range[0], range[1], rng))
    : Math.max(1, randInt(range[0], range[1], rng) - 1);

  // 護衛種類：兩條系譜輪流，階級隨深層提升
  const pool = [];
  for (let i = 0; i < escorts; i++) {
    const lin = i % 2 === 0 ? linA : linB;
    const tierPick = resolvedTier >= 5 && i % 3 === 2 ? Math.min(3, tierClamp + 1) : tierClamp;
    pool.push(pickTier(lin, tierPick === 3 && !isBoss && resolvedTier < 3 ? 2 : tierPick));
  }

  // 前列／後列分配：近戰型站前列，施術・遠程型站後列；大將在後列坐鎮（被前列護衛擋住）
  const front = [];
  const back = [];
  pool.forEach((def, i) => {
    const wantsBack = BACK_ROW_LINEAGES.has(def?.lineage);
    (wantsBack ? back : front).push({ def, kind: "escort", idx: i });
  });
  // 前列至少要有人擋住後列（否則後列直接視為前列）；後列至少保留大將
  if (!front.length && back.length) front.push(back.shift());
  // 護衛多時，讓部分近戰退到後列，形成前後兩排都有人的陣型
  while (front.length > 4 && back.length < 3) back.push(front.pop());
  while (back.length > 3 && front.length < 4) front.push(back.pop());
  if (front.length > 1 && !back.length && escorts >= 3 && rng() < 0.5) back.push(front.pop());

  const captainSlot = { def: captainDef, kind: isBoss ? "boss" : "captain" };
  // 大將放在後列中央
  back.splice(Math.floor(back.length / 2), 0, captainSlot);

  const bossHpMult = isBoss ? (Number(bossStaging?.hpMult) || 1) : 1;
  const bossAtkMult = isBoss ? (Number(bossStaging?.atkMult) || 1) : 1;
  const bossDefMult = isBoss ? (Number(bossStaging?.defMult) || 1) : 1;

  const mk = (slot, row, lane) => {
    const isCap = slot.kind !== "escort";
    let hp, atk, def, spd;
    if (slot.kind === "boss") {
      hp = curve.mHp * curve.bHp * bossHpMult * bossHpBackcalc(isStoryBoss, t, bossStaging);
      atk = curve.mAtk * curve.bAtk * bossAtkMult;
      def = curve.mDef * 1.45 * bossDefMult;
      spd = curve.spd + 6;
    } else if (slot.kind === "captain") {
      hp = curve.mHp * curve.cHp;
      atk = curve.mAtk * curve.cAtk;
      def = curve.mDef * 1.25;
      spd = curve.spd + 2;
    } else {
      const backType = BACK_ROW_LINEAGES.has(slot.def?.lineage);
      // 原作鬼神／魔神のお供除體力外能力不可小覷（頭目護衛享額外攻防加成）
      const escortBoost = isBoss ? 1.22 : 1.0;
      const escortHpBoost = isBoss ? 1.35 : 1.0;
      hp = curve.mHp * (backType ? 0.88 : 1) * escortHpBoost;
      atk = curve.mAtk * (backType ? 0.94 : 1) * escortBoost;
      def = curve.mDef * (backType ? 0.85 : 1) * escortBoost;
      spd = curve.spd - 1 + (slot.idx % 3) + (isBoss ? 3 : 0);
    }
    return {
      def: slot.def,
      isCaptain: isCap,
      isBossUnit: slot.kind === "boss",
      aiProfile: slot.kind === "boss" ? (bossStaging?.aiProfile || "kishin") : null,
      row, lane,
      hp: Math.max(1, Math.round(hp * scale)),
      atk: Math.max(1, Math.round(atk * scaleAtk * (isBoss ? bossAtkBackcalc(isStoryBoss, t, bossStaging) : 1))),
      defStat: Math.max(0, Math.round(def * worldScale)),
      spd: spd + (enemyAmbush ? 14 : 0),
      backType: BACK_ROW_LINEAGES.has(slot.def?.lineage),
    };
  };
  const specs = [
    ...front.map((s, i) => mk(s, "front", i)),
    ...back.map((s, i) => mk(s, "back", i)),
  ];
  layoutEnemyPositions(specs);
  return specs;
}

// 1120×440 戰鬥畫布上的敵方站位：前列靠中央（x 較小），後列靠右（x 較大），全部落地。
// 同排 1～2 體單欄縱排；3～4 體改為兩欄交錯，確保 6～8 體時彼此不重疊。
export function layoutEnemyPositions(specs) {
  for (const row of ["front", "back"]) {
    const list = specs.filter(s => s.row === row);
    const n = list.length;
    list.forEach((s, i) => {
      if (n === 1) {
        s.x = row === "front" ? 720 : 990;
        s.y = 364;
      } else if (n === 2) {
        s.x = (row === "front" ? 680 : 945) + i * 115;
        s.y = i === 0 ? 326 : 394;
      } else if (n === 3) {
        const xs = row === "front" ? [650, 745, 840] : [885, 980, 1065];
        s.x = xs[i];
        s.y = i % 2 === 0 ? 326 : 394;
      } else {
        const xs = row === "front" ? [650, 765, 650, 765] : [930, 1050, 930, 1050];
        s.x = xs[i] ?? xs[xs.length - 1];
        s.y = i < 2 ? 318 : 398;
      }
      s.col = i % 2;
      s.lane = i;
    });
  }
  const maxRow = Math.max(specs.filter(s => s.row === "front").length, specs.filter(s => s.row === "back").length);
  const crowd = specs.length;
  const scale = crowd >= 7 ? 0.66 : (crowd >= 5 || maxRow >= 3 ? 0.74 : 0.92);
  specs.forEach(s => { s.drawScale = s.isCaptain ? Math.min(0.86, scale + 0.10) : scale; });
  return specs;
}

// 手機直式戰場：窄螢幕改用較窄較高的畫布，隊伍集中、精靈放大，前後列仍清楚分開。
export const PORTRAIT_W = 720;
export const PORTRAIT_H = 900;
export function isPortraitBattle() {
  return typeof window !== "undefined" && window.innerWidth <= 600;
}
export function getBattleStageSpec() {
  if (isPortraitBattle()) return { mode: "phone", w: PORTRAIT_W, h: PORTRAIT_H };
  if (typeof window !== "undefined" && window.innerWidth <= 999 && window.innerHeight >= 600) {
    return { mode: "fold", w: 1040, h: 700 };
  }
  return { mode: "desktop", w: 1200, h: 560 };
}
export function layoutPortraitBattle(allies, enemies, W = PORTRAIT_W, H = PORTRAIT_H) {
  const fold = W !== PORTRAIT_W;
  const X = v => Math.round(v * W / PORTRAIT_W);
  const Y = v => Math.round(v * H / PORTRAIT_H);
  const spread = (n, top, bottom) => Array.from({ length: n }, (_, i) => n === 1 ? (top + bottom) / 2 : top + (bottom - top) * i / (n - 1));

  // 我方在左、後列靠左緣、前列靠中央；交錯高度，讓每位族人都有獨立空間。
  const backA = allies.filter(a => a.row === "back");
  const frontA = allies.filter(a => a.row !== "back");
  const nAllies = allies.length;
  if (nAllies <= 2) {
    const order = [...backA, ...frontA];
    const ys = nAllies === 2 ? [535, 755] : spread(nAllies, 490, 835);
    order.forEach((u, i) => {
      let left = u.row === "back";
      if (nAllies === 2 && (backA.length === 0 || frontA.length === 0)) left = i === 0;
      u.x = X(left ? 140 : 290);
      u.y = Y(ys[i]);
    });
  } else {
    // 每一層左右交替，避免同一列三人疊在同一條縱線上（手機與摺疊機展開皆同）。
    const ys = spread(nAllies, nAllies >= 4 ? 455 : 475, 835);
    const startRight = frontA.length > backA.length && nAllies === 3;
    const leftSlots = [], rightSlots = [];
    ys.forEach((y, i) => {
      const right = (i % 2 === 1) !== startRight;
      (right ? rightSlots : leftSlots).push({ x: right ? 290 : 140, y });
    });
    // 後列優先放左側，前列優先放右側；放不下的成員使用另一側空位。
    const place = (u, slot) => { u.x = X(slot.x); u.y = Y(slot.y); };
    const backSlots = [];
    const remaining = [...leftSlots, ...rightSlots];
    for (let i = 0; i < backA.length; i++) backSlots.push(remaining.shift());
    // 盡量讓後列先出現；前、後列各自依高度排列。
    backSlots.sort((p, q) => p.y - q.y);
    remaining.sort((p, q) => p.y - q.y);
    backA.forEach((u, i) => place(u, backSlots[i]));
    frontA.forEach((u, i) => place(u, remaining[i]));
  }

  // 敵方在右：前列一欄、後列一欄，沿地面縱向排列。
  for (const row of ["front", "back"]) {
    const list = enemies.filter(e => e.row === row);
    // 大將排在後列最上端，大將標牌不會遮住其他敵人
    const capIndex = list.findIndex(e => e.isCaptain);
    if (capIndex > 0) list.unshift(list.splice(capIndex, 1)[0]);
    const n = list.length;
    let rowYs;
    if (n <= 2) rowYs = n === 1 ? [630] : (row === "front" ? [525, 760] : [475, 710]);
    else rowYs = row === "front" ? spread(n, n === 4 ? 440 : 460, 830) : spread(n, n === 4 ? 410 : 430, 800);
    list.forEach((e, i) => {
      const zig = (i % 2 === 0 ? -12 : 12);
      e.x = X((row === "front" ? 450 : 628) + zig);
      e.y = Y(rowYs[i]);
    });
  }
  enemies.forEach(e => {
    const base = e.isCaptain ? 1.0 : 1.08;
    e.drawScale = fold ? (e.isCaptain ? 0.82 : base * 0.96) : base;
  });
}

// 桌面戰場加高，前後兩列各自以上下交錯站位，避免 7～8 體時疊在一起。
export function layoutDesktopBattle(allies, enemies) {
  for (const row of ["front", "back"]) {
    const list = allies.filter(a => (a.row === "back" ? "back" : "front") === row);
    const n = list.length;
    list.forEach((a, i) => {
      const base = row === "back" ? 125 : 365;
      if (n === 1) { a.x = base + 45; a.y = 430; }
      else if (n === 2) { a.x = base + i * 80; a.y = i === 0 ? 340 : 495; }
      else {
        const slots = [[0, 280], [110, 390], [-20, 500], [120, 500]];
        a.x = base + slots[i % 4][0]; a.y = slots[i % 4][1];
      }
    });
  }
  // 同一列超過兩人時，改用四個分散位置
  for (const row of ["front", "back"]) {
    const list = allies.filter(a => (a.row === "back" ? "back" : "front") === row);
    if (list.length >= 3) {
      const other = allies.filter(a => (a.row === "back" ? "back" : "front") !== row);
      if (other.length === 0) {
        const slots = [[130,340],[360,340],[180,495],[440,495]];
        list.forEach((a,i)=>{a.x=slots[i%4][0];a.y=slots[i%4][1];});
      } else {
        // 三人同列：該側用三個獨立深度
        const base = row === "back" ? 120 : 355;
        const slots = [[45,300],[0,410],[105,515]];
        list.forEach((a,i)=>{a.x=base+slots[i%3][0];a.y=slots[i%3][1];});
      }
    }
  }
  for (const row of ["front", "back"]) {
    const list = enemies.filter(e => e.row === row);
    const capIndex = list.findIndex(e => e.isCaptain);
    if (capIndex > 0) list.unshift(list.splice(capIndex,1)[0]);
    const n = list.length;
    const left = row === "front" ? 625 : 930;
    const right = row === "front" ? 775 : 1090;
    const mid = (left + right) / 2;
    let slots;
    if (n === 1) slots = [[mid,430]];
    else if (n === 2) slots = [[left+15,335],[right-15,490]];
    else if (n === 3) slots = [[left+20,335],[right-5,335],[mid,490]];
    else slots = [[left,335],[right,335],[left,490],[right,490]];
    list.forEach((e,i)=>{
      const pos=slots[i%slots.length];
      e.x=pos[0]; e.y=pos[1];
      e.drawScale=e.isCaptain ? (enemies.length>=5 ? .80 : .90) : (enemies.length>=5 ? .96 : 1.05);
    });
  }
}

export class BattleEngine {
  constructor(canvas, gameData, onFinish) {
    this.canvas = canvas;
    this.ctx = canvas.getContext("2d");
    this.gameData = gameData;
    this.onFinish = onFinish;
    this.spriteCache = new Map();
    initWeaponFx("0.7.27");
    initChoiMoves("0.7.27");
    initFighterMoves("0.7.27");
    this.rafId = null;
    this.tick = 0;
    this.shakeMs = 0;
    this.hitStopFrames = 0;
    this.vfx = [];
    this.popups = [];
    this.banner = null;
    this.petals = Array.from({ length: 22 }, () => ({
      x: Math.random() * 1120,
      y: Math.random() * 380,
      vx: -0.55 - Math.random() * 0.75,
      vy: 0.35 + Math.random() * 0.55,
      r: 2.5 + Math.random() * 3,
      rot: Math.random() * Math.PI * 2,
    }));
    this.state = null;
  }

  loadImage(src) {
    if (this.spriteCache.has(src)) return this.spriteCache.get(src);
    const img = new Image();
    img.src = src;
    this.spriteCache.set(src, img);
    return img;
  }

  getSlimeSheet(style, action) {
    const map = {
      idle:        { path: "idle_breathe/idle_breathe_sheet_64.png", frames: 6 },
      attack:      { path: "attack_lunge/attack_lunge_sheet_64.png", frames: 6 },
      skill:       { path: "skill_cast/skill_cast_sheet_64.png", frames: 6 },
      hit:         { path: "hit_recoil/hit_recoil_sheet_64.png", frames: 4 },
      victory:     { path: "victory_hop/victory_hop_sheet_64.png", frames: 6 },
      dying:       { path: "low_hp_dying/low_hp_dying_sheet_64.png", frames: 6 },
      ko_defeated: { path: "ko_defeated/ko_defeated_sheet_64.png", frames: 6 },
      defend:      { path: "defend/defend_sheet_64.png", frames: 6 },
      retreat:     { path: "retreat/retreat_sheet_64.png", frames: 6 },
      dying_elder: { path: "dying_elder/dying_elder_sheet_64.png", frames: 6 },
    };
    const info = map[action] || map.idle;
    const st = style === "style2" ? "style2" : "style1";
    const src = `assets/slime_v8_rig/${st}/actions/${info.path}`;
    return { img: this.loadImage(src), frames: info.frames, size: 64 };
  }

  resolveChantSpell(keyOrId) {
    if (!keyOrId) return null;
    if (COMBO_SPELLS[keyOrId]) return COMBO_SPELLS[keyOrId];
    const byId = Object.values(COMBO_SPELLS).find(s => s.id === keyOrId);
    if (byId) return byId;
    const cat = getSpellById(keyOrId);
    if (cat) return cat;
    return { id: String(keyOrId), name: "合體術", color: "#e0b34c", glow: "rgba(224,179,76,0.45)", mpCost: 6, basePower: 30 };
  }

  getEnemySheet(enemyDef, action) {
    if (enemyDef && enemyDef.mushaTier) {
      const t = enemyDef.mushaTier;
      const actFile = action === "attack" ? "slash" : (action === "hit" ? "hit" : (action === "defeat" || action === "death" ? "defeat" : "idle"));
      const src = `assets/battle_enemies_musha/native_${t}_${actFile}.png`;
      return { img: this.loadImage(src), frames: 1, size: 96, isMusha: true };
    }
    const anims = enemyDef?.animations || {};
    let anim = null;
    if (action === "death" || action === "defeat") {
      anim = anims.death || anims.hit || anims.idle || anims.idle_breathe;
    } else if (action === "attack") {
      anim = anims.attack || anims.idle || anims.idle_breathe;
    } else if (action === "hit") {
      anim = anims.hit || anims.idle || anims.idle_breathe;
    } else {
      anim = anims.idle || anims.idle_breathe;
    }
    const size = anim?.size || enemyDef?.size || (enemyDef?.grid === "64x64" ? 64 : 48);
    if (!anim?.file) return { img: { complete: false, naturalWidth: 0 }, frames: 1, size, isMusha: false };
    const src = this.gameData.enemyBaseDir + anim.file;
    return { img: this.loadImage(src), frames: anim?.frames || 6, size, isMusha: false };
  }

  startBattle({
    party, dungeon, isBoss, isAmbush = false, ambushType = null, zone = null,
    isFever: feverFlag = null, shrineLevel = 1, torchLeft = 5, customItems = [],
    leaderId = null, inventory = [], totalEnemyKills = 0, ownedScrolls = [],
    unlockedJobs = [], lostOugis = [], onConsumeItem = null,
    enemyScale = 1.0, bossStaging = null,
    shrineOfferings = null, enshrinedBeasts = [], onConsumeOffering = null,
  }) {
    const stageSpec = getBattleStageSpec();
    this.portrait = stageSpec.mode === "phone";
    this.tallStage = stageSpec.mode !== "desktop";
    this.canvas.width = stageSpec.w;
    this.canvas.height = stageSpec.h;
    const effAmbush = ambushType || (isAmbush ? "player" : "none");
    const playerAmbush = effAmbush === "player";
    const enemyAmbush = effAmbush === "enemy";
    const zoneTierBonus = zone?.tierBonus || 0;
    const effTier = (dungeon.tier || 1) + zoneTierBonus;

    const allEnemies = this.gameData.enemies || [];
    const civKey = bossStaging?.civ || dungeon.civKey || "japan";
    const civPool = allEnemies.filter(e => e.civ === civKey);
    const tierClamp = Math.max(1, Math.min(3, effTier));
    // 依文明專屬系譜挑選固定階級小怪與鎮守鬼神／魔神（嚴禁隨機紙娃娃混搭）
    // 戰前戰利品轉盤（朱紅熱火時段必雙倍且高階掉寶！）
    const feverChance = 0.25 + (shrineLevel - 1) * 0.06;
    const isFever = feverFlag !== null ? Boolean(feverFlag) : (Math.random() < feverChance);
    const mult = isFever ? 2 : 1;
    const baseGold = (95 + effTier * 52) * mult;
    const baseSoul = Math.round((80 + effTier * 42) * (1 + (shrineLevel - 1) * 0.15) * mult);
    const greenSlotOpen = (totalEnemyKills >= GREEN_SLOT_KILL_THRESHOLD) || isFever || isBoss;
    const bonusItem = drawRandomLootItem(Math.min(5, effTier + (isFever ? 1 : 0)), true, {
      greenSlot: greenSlotOpen,
      allowScroll: true,
      ownedScrolls,
      unlockedJobs,
    });

    // 嚴格落地站位（地板 y=322..398）＋ 微錯落自然隊形
    const frontSlots = [
      { x: 350, y: 326 },
      { x: 420, y: 390 },
      { x: 500, y: 326 },
      { x: 350, y: 398 },
    ];
    const backSlots = [
      { x: 150, y: 326 },
      { x: 220, y: 390 },
      { x: 75, y: 390 },
      { x: 250, y: 322 },
    ];
    let frontIdx = 0;
    let backIdx = 0;
    const allies = party.slice(0, 4).map((m, idx) => {
      ensureMemberV3Fields(m, idx);
      const total = getMemberTotalStats(m, customItems, true);
      const eff = getEffectiveCombatStats(m, total);
      const isBack = m.row === "back";
      const pos = isBack
        ? backSlots[backIdx++ % backSlots.length]
        : frontSlots[frontIdx++ % frontSlots.length];

      const isLeader = leaderId ? (m.id === leaderId) : (Boolean(m.isHead) || idx === 0);
      return {
        uid: m.id,
        member: m,
        name: m.name,
        isHead: Boolean(m.isHead),
        isLeader,
        job: m.job || "swordsman",
        row: m.row || "front",
        hp: Math.min(total.maxHp, m.stats?.hp ?? total.maxHp),
        maxHp: total.maxHp,
        mp: m.stats?.mp ?? total.maxMp,
        maxMp: total.maxMp,
        atk: eff.atk,
        def: eff.def,
        mag: eff.mag,
        spd: eff.spd + (playerAmbush ? 20 : 0) - (enemyAmbush ? 12 : 0),
        guarding: false,
        chanting: null,
        statuses: [],
        buffs: { atk: 0, def: 0, spd: 0 },
        alive: true,
        koHandled: false,
        facingAway: enemyAmbush, // 敵方奇襲時我方起始背對（朝左）
        fleeing: false,
        kills: 0,
        x: pos.x,
        y: pos.y,
        action: "idle",
        actionTimer: 0,
        attackAnim: null,
        selectedOugiIdx: 0,
      };
    });

    // 敵方隊形：依有效階級決定數量（3～8 體），近戰站前列、施術／遠程站後列，大將坐鎮後列
    const fleeMax = isBoss ? 7 : 5;
    const captainExp = Math.round((48 + effTier * 26) * (isBoss ? 1.45 : 1) * (isFever ? 1.5 : 1));
    const minionExp = Math.round((24 + effTier * 14) * (isFever ? 1.5 : 1));
    const enemySpecs = buildEnemyGroup({
      civPool, allEnemies, effTier, isBoss,
      bossName: bossStaging?.name || dungeon.bossName || null,
      bossStaging,
      enemyAmbush, festivalScale: enemyScale, isFever,
    });

    const enemies = enemySpecs.map((sp, i) => ({
      uid: "enemy_" + i + "_" + Date.now(),
      spriteDef: sp.def,
      name: sp.isCaptain ? (sp.def.name + "【大將】") : sp.def.name,
      shortName: sp.def.name,
      isCaptain: sp.isCaptain,
      row: sp.row,
      lane: sp.lane,
      hp: sp.hp,
      maxHp: sp.hp,
      atk: sp.atk,
      def: sp.defStat ?? Math.round((sp.isCaptain ? 12 : 8) + effTier * 3),
      spd: sp.spd,
      expVal: sp.isCaptain ? captainExp : minionExp,
      isBossUnit: Boolean(sp.isBossUnit),
      aiProfile: sp.aiProfile || null,
      bossPhase: 1,
      backType: Boolean(sp.backType),
      statuses: [],
      buffs: { atk: 0, def: 0, spd: 0 },
      alive: true,
      facingAway: playerAmbush, // 我方先制偷襲時敵方起始背對（朝右）
      fleeing: false,
      x: sp.x,
      y: sp.y,
      drawScale: sp.drawScale || 1,
      action: "idle",
      actionTimer: 0,
      deathTimer: 0,
      element: sp.def?.element || "無",
    }));

    const turnQueue = [
      ...allies.map(a => ({ side: "ally", ref: a })),
      ...enemies.map(e => ({ side: "enemy", ref: e })),
    ].sort((a, b) => b.ref.spd - a.ref.spd);

    this.state = {
      dungeon,
      civKey,
      isBoss,
      isAmbush: playerAmbush,
      ambushType: effAmbush,
      zone,
      isFever,
      torchLeft,
      customItems,
      shrineOfferings,
      enshrinedBeasts,
      onConsumeOffering,
      divineOffenseUsedCount: 0,
      round: 1,
      rouletteRevealed: false,
      captainFleeLeft: fleeMax,
      captainFleeMax: fleeMax,
      phase: "roulette",
      allies,
      enemies,
      turnQueue,
      turnIdx: -1,
      selectedTargetUid: enemies[1]?.uid || enemies[0].uid,
      manualOverride: false,
      showComboMenu: false,
      showSpellMenu: false,
      showItemMenu: false,
      showSwapMenu: false,
      bossStaging,
      enemyScale,
      comboInitiatorUid: null,
      inventory,
      totalEnemyKills,
      greenSlotOpen,
      lostOugis,
      onConsumeItem,
      currentSuggestions: [],
      rewards: { gold: baseGold, soulFire: baseSoul, bonusItem, isFever, greenSlotOpen },
      logLine: playerAmbush
        ? "【我方先制偷襲】敵軍背對受驚！我方速度與首擊威力大增！"
        : (enemyAmbush ? "【敵方奇襲】遭妖魔自背後突襲！全隊急忙轉身應戰！" : "戰前戰利品轉盤已鎖定！在【大將】逃跑前將其斬首！"),
      busy: false,
    };

    allies.forEach(a => { a.homeX = a.x; a.homeY = a.y; });
    enemies.forEach(e => { e.homeX = e.x; e.homeY = e.y; e.homeScale = e.drawScale; });
    if (this.tallStage) layoutPortraitBattle(allies, enemies, this.canvas.width, this.canvas.height);
    else layoutDesktopBattle(allies, enemies);
    this.bindStageInteraction();

    if (playerAmbush) {
      this.banner = { text: "我方先制偷襲！敵方背對受創！", color: "#c53a28", timer: 110 };
    } else if (enemyAmbush) {
      this.banner = { text: "敵方奇襲！妖魔搶先發動攻勢！", color: "#7a1c1c", timer: 110 };
    }

    this.renderRouletteUI();
    this.renderHUD();
    this.startLoop();
  }

  renderRouletteUI() {
    const ov = document.getElementById("roulette-overlay");
    const slots = document.getElementById("roulette-slots");
    const feverBanner = document.getElementById("roulette-fever-banner");
    const { rewards, isAmbush, greenSlotOpen, totalEnemyKills } = this.state;
    ov.classList.remove("hidden");
    feverBanner.classList.toggle("hidden", !rewards.isFever);

    const item = rewards.bonusItem;
    const isRareGreen = Boolean(greenSlotOpen && (item.slot === "scroll" || item.slot === "guidebook" || (item.tier || 1) >= 2));
    const renderFinal = () => {
      slots.innerHTML = `
        <div class="roulette-slot ${rewards.isFever ? "fever" : ""}">
          <span class="slot-tag">銀兩</span>
          <strong>+${rewards.gold} 兩</strong>
        </div>
        <div class="roulette-slot ${rewards.isFever ? "fever" : ""}">
          <span class="slot-tag">奉納點</span>
          <strong>+${rewards.soulFire} 點</strong>
        </div>
        <div class="roulette-slot slot-item ${isRareGreen ? "green-slot" : ""} ${rewards.isFever ? "fever" : ""}">
          <img src="${item.icon}" alt="${item.name}" class="pixel-img slot-item-icon" />
          <div>
            <span class="slot-tag">${isRareGreen ? "綠色秘寶格" : (isAmbush ? "奇襲秘寶" : "秘寶戰利")}</span>
            <strong>${item.name}</strong>
            <small class="slot-sub">${greenSlotOpen ? `討伐 ${totalEnemyKills} 隻・綠格開放` : `再討伐 ${Math.max(0, GREEN_SLOT_KILL_THRESHOLD - totalEnemyKills)} 隻開綠格`}</small>
          </div>
        </div>
      `;
    };
    // 簡短轉盤滾動演出
    let ticks = 0;
    const spinTimer = setInterval(() => {
      ticks++;
      const fakeGold = Math.round(rewards.gold * (0.7 + Math.random() * 0.6));
      const fakeSoul = Math.round(rewards.soulFire * (0.7 + Math.random() * 0.6));
      slots.innerHTML = `
        <div class="roulette-slot spinning"><span class="slot-tag">轉盤中…</span><strong>+${fakeGold} 兩</strong></div>
        <div class="roulette-slot spinning"><span class="slot-tag">轉盤中…</span><strong>+${fakeSoul} 點</strong></div>
        <div class="roulette-slot spinning ${isRareGreen ? "green-slot" : ""}"><span class="slot-tag">鎖定秘寶…</span><strong>？？？</strong></div>
      `;
      if (ticks >= 5) {
        clearInterval(spinTimer);
        this.state.rouletteRevealed = true;
        renderFinal();
        this.renderHUD();
      }
    }, 85);

    const startBtn = document.getElementById("btn-roulette-start");
    startBtn.onclick = () => {
      clearInterval(spinTimer);
      renderFinal();
      ov.classList.add("hidden");
      if (this.state.bossStaging) {
        this.showBossDialogue("intro", () => {
          this.state.phase = "active";
          this.advanceTurn();
        });
      } else {
        this.state.phase = "active";
        this.advanceTurn();
      }
    };
  }

  // ── 狀態異常工具（v0.5.0） ──
  hasStatus(unit, id) {
    return Boolean(unit?.statuses?.some(s => s.id === id));
  }

  applyStatus(unit, statusId, opts = {}) {
    const def = STATUS_EFFECTS[statusId];
    if (!unit || !unit.alive || !def) return false;
    // 九尾狐守り：不會被封印
    if (statusId === "seal" && unit.member && this.blessingOf(unit)?.kind === "sealguard") {
      this.spawnPopup(unit.x, unit.y - 62, "九尾狐守り・封印無效", "#c8962e");
      return false;
    }
    // 免疫檢查（裝備／解放記念道具／初啼恩賜）
    if (unit.member && isStatusImmune(unit, statusId, this.state?.customItems)) {
      this.spawnPopup(unit.x, unit.y - 62, `免疫【${def.name}】!`, "#2f8f5b");
      return false;
    }
    if (unit.member && !opts.bypassResist) {
      const resist = getStatusResistChance(unit, statusId);
      if (resist > 0 && Math.random() < resist) {
        this.spawnPopup(unit.x, unit.y - 62, `抵抗【${def.name}】`, "#3c9ec4");
        return false;
      }
    }
    unit.statuses = unit.statuses || [];
    const existing = unit.statuses.find(s => s.id === statusId);
    if (existing) {
      existing.turns = Math.max(existing.turns, def.turns);
    } else {
      unit.statuses.push({ id: statusId, turns: def.turns });
    }
    this.spawnPopup(unit.x, unit.y - 62, `【${def.name}】!`, def.color);
    return true;
  }

  clearSpecificStatuses(unit, statusIds = []) {
    if (!unit || !Array.isArray(unit.statuses)) return 0;
    const before = unit.statuses.length;
    unit.statuses = unit.statuses.filter(s => !statusIds.includes(s.id));
    return before - unit.statuses.length;
  }

  clearStatuses(unit) {
    if (unit) unit.statuses = [];
  }

  tickStatusesAtTurnStart(unit) {
    if (!unit || !unit.alive || !unit.statuses?.length) return { skipTurn: false, died: false };
    let skipTurn = false;
    const next = [];
    for (const st of unit.statuses) {
      const def = STATUS_EFFECTS[st.id];
      if (!def) continue;
      if (st.id === "poison") {
        const dmg = Math.max(3, Math.round(unit.maxHp * 0.08));
        unit.hp = Math.max(0, unit.hp - dmg);
        this.spawnPopup(unit.x, unit.y - 54, `毒 -${dmg}`, def.color);
      } else if (st.id === "venom") {
        const dmg = Math.max(6, Math.round(unit.maxHp * 0.16));
        unit.hp = Math.max(0, unit.hp - dmg);
        this.spawnPopup(unit.x, unit.y - 54, `猛毒 -${dmg}`, def.color);
      } else if (st.id === "burn") {
        const dmg = Math.max(4, Math.round(unit.maxHp * 0.10));
        unit.hp = Math.max(0, unit.hp - dmg);
        this.spawnPopup(unit.x, unit.y - 54, `炎 -${dmg}`, def.color);
      } else if (st.id === "stun") {
        skipTurn = true;
        this.spawnPopup(unit.x, unit.y - 54, "行動不能！", def.color);
      }
      st.turns -= 1;
      if (st.turns > 0) next.push(st);
    }
    unit.statuses = next;
    if (unit.hp <= 0) {
      unit.alive = false;
      return { skipTurn: true, died: true };
    }
    return { skipTurn, died: false };
  }

  getEffStat(unit, stat) {
    const base = unit[stat] || 10;
    const stack = Math.max(-3, Math.min(3, unit.buffs?.[stat] || 0));
    let mult = stack >= 0 ? (1 + stack * 0.25) : Math.max(0.35, 1 + stack * 0.20);
    if (stat === "def" && this.hasStatus(unit, "burn")) mult *= 0.80;
    // 先祖祝福只有零點幾個百分點：我方戰鬥中保留小數，最終傷害再取整
    if (unit.member && hasActiveAncestorBlessings()) return Math.max(1, base * mult);
    return Math.max(1, Math.round(base * mult));
  }

  applyDefBreak(enemy, layers = 1) {
    if (!enemy || !enemy.alive) return;
    enemy.buffs = enemy.buffs || { atk: 0, def: 0, spd: 0 };
    const prev = enemy.buffs.def || 0;
    enemy.buffs.def = Math.max(-3, prev - layers);
    const curAbs = Math.abs(Math.min(0, enemy.buffs.def));
    this.spawnPopup(enemy.x, enemy.y - 84, `破甲！防禦↓×${curAbs}`, "#c87a20");
  }

  tryTriggerOffensiveBlessing(ally) {
    if (!this.state?.shrineOfferings || !this.state?.enshrinedBeasts?.length) return null;
    if (this.state._blessingThisAttack) return null;
    const res = rollShrineDivineProtection(this.state.shrineOfferings, this.state.enshrinedBeasts, "offense");
    if (!res) return null;
    this.state._blessingThisAttack = true;
    this.state.divineOffenseUsedCount = (this.state.divineOffenseUsedCount || 0) + 1;
    this.banner = { text: `✨ 神之加護・【${res.beastName}】降臨！必中＆會心一擊！`, color: "#c8962e", timer: 90 };
    this.spawnPopup(ally.x, ally.y - 84, `神之加護・${res.beastName}！`, "#d4a028");
    if (typeof this.state.onConsumeOffering === "function") this.state.onConsumeOffering(res);
    return res;
  }

  tryTriggerDefensiveBlessing(enemy, skill) {
    if (!this.state?.shrineOfferings || !this.state?.enshrinedBeasts?.length) return false;
    if (!skill?.aoe && !skill?.statusId) return false;
    const res = rollShrineDivineProtection(this.state.shrineOfferings, this.state.enshrinedBeasts, "defense");
    if (!res) return false;
    this.banner = { text: `✨ 神之加護・【${res.beastName}】護體！完全防禦【${skill.name}】！`, color: "#c8962e", timer: 95 };
    for (const a of this.state.allies.filter(x => x.alive)) {
      this.spawnPopup(a.x, a.y - 68, "神威護體・無效！", "#d4a028");
    }
    this.state.logLine = `【神之加護】奉祀神獸【${res.beastName}】顯靈，完全擋下了【${enemy.name}】的【${skill.name}】（消耗供物：${res.itemName}）！`;
    if (typeof this.state.onConsumeOffering === "function") this.state.onConsumeOffering(res);
    return true;
  }

  calcPhysDamage(ally, enemy, rawPower, opts = {}) {
    let divineCrit = false;
    if (!opts.guaranteedCrit && !opts.isOugi && !opts.skipDivineBlessing) {
      const blessed = this.tryTriggerOffensiveBlessing(ally);
      if (blessed) divineCrit = true;
    }
    const job = JOBS[ally.job] || JOBS.swordsman;
    const armorIgnore = opts.armorIgnore ?? job.armorIgnore ?? 0;
    const enemyDef = this.getEffStat(enemy, "def") * Math.max(0, 1 - armorIgnore);
    const defFactor = 100 / (100 + enemyDef * 1.35);
    const heirloomCrit = getMemberHeirloomAbilities(ally.member, this.state?.customItems).filter(a => a.kind === "crit").reduce((s, a) => s + a.value, 0);
    const blessingCrit = this.blessingOf(ally)?.kind === "crit" ? BLESSING_TUNING.critAdd : 0;
    const critChance = (opts.guaranteedCrit || divineCrit) ? 1.0 : Math.min(1, (opts.critChance ?? job.critChance ?? 0.10) + heirloomCrit + blessingCrit);
    const isCrit = Math.random() < critChance;
    const critMult = isCrit ? (opts.critMult || (ally.job === "breaker" ? 1.65 : 1.50)) : 1.0;
    const jitter = 0.92 + Math.random() * 0.16;
    const dmg = Math.max(opts.minDmg || 7, Math.round(rawPower * defFactor * critMult * jitter));
    return { dmg, isCrit };
  }

  getClassMotionType(jobId) {
    const map = {
      swordsman: "lunge_sword",
      lancer: "lunge_thrust",
      archer: "recoil_draw",
      cannon: "recoil_cannon",
      naginata: "lunge_sweep",
      breaker: "lunge_slam",
      monk: "lunge_combo",
      dancer: "dance_twirl",
      onigashira: "lunge_wild",
      onmyoshi: "lunge_whip",
    };
    return map[jobId] || "lunge_sword";
  }

  getClassVfxType(jobId) {
    const map = {
      swordsman: "slash_sword",
      lancer: "thrust_spear",
      archer: "arrow_shot",
      cannon: "cannon_blast",
      naginata: "sweep_naginata",
      breaker: "hammer_slam",
      monk: "fist_combo",
      dancer: "fan_dance",
      onigashira: "oni_claw",
      onmyoshi: "whip_seal",
    };
    return map[jobId] || "slash_sword";
  }

  startAllyMotion(ally, target, customType = null, duration = 26) {
    if (!ally) return;
    ally.attackAnim = {
      type: customType || this.getClassMotionType(ally.job),
      timer: duration,
      maxTimer: duration,
      tx: target ? target.x : ally.x + 220,
      ty: target ? target.y : ally.y,
    };
    armWeaponFx(ally, ally.attackAnim.type);
  }

  getActiveActor() {
    if (!this.state || this.state.phase !== "active") return null;
    const item = this.state.turnQueue[this.state.turnIdx];
    return item && item.ref.alive ? item : null;
  }

  // ── 職業射程檢核 ──
  getValidTargetInfo(ally) {
    const enemies = this.state.enemies;
    const frontAlive = enemies.some(e => e.alive && e.row === "front");
    const job = JOBS[ally.job] || JOBS.swordsman;
    const map = new Map();

    for (const e of enemies) {
      if (!e.alive) {
        map.set(e.uid, { canHit: false, reason: "已擊倒" });
        continue;
      }
      if (job.rangeType === "cannon_shot" || job.rangeType === "aoe_all") {
        if (ally.cannonMode === "single") {
          map.set(e.uid, { canHit: true, reason: "大筒單發集中砲擊（任意目標）" });
        } else if (ally.row === "front") {
          map.set(e.uid, { canHit: true, reason: "大筒前列散彈（敵全體轟炸）" });
        } else {
          const ok = e.row === "front" || !frontAlive;
          map.set(e.uid, { canHit: ok, reason: ok ? "大筒後列散彈（敵前列全體）" : "後列散彈僅覆蓋敵前列（換裝可切單發直狙後列）" });
        }
      } else if (job.rangeType === "dancer_fan") {
        map.set(e.uid, { canHit: true, reason: "神樂扇舞（敵全體＋機率鼓舞隊友）" });
      } else if (job.rangeType === "monk_combo") {
        if (ally.row === "front") {
          map.set(e.uid, { canHit: true, reason: "拳法前列飛踢連擊（任意目標 2～3 連擊）" });
        } else {
          const ok = e.row === "front" || !frontAlive;
          map.set(e.uid, { canHit: ok, reason: ok ? "拳法後列突擊敵前列" : "站後列僅能攻擊敵前列" });
        }
      } else if (job.rangeType === "random_any") {
        map.set(e.uid, { canHit: true, reason: "鬼頭狂襲（隨機前後列）" });
      } else if (job.rangeType === "sweep_row") {
        const ok = e.row === "front" || !frontAlive;
        const wLabel = ally.job === "naginata" ? "薙刀" : "靈鞭";
        map.set(e.uid, { canHit: ok, reason: ok ? (ally.row === "front" ? `${wLabel}橫掃敵前列` : `後列${wLabel}直擊前列`) : "敵前列尚存，無法直接打後列" });
      } else if (job.rangeType === "snipe_any") {
        map.set(e.uid, { canHit: true, reason: "遠程高會心直狙" });
      } else if (job.rangeType === "pierce_line") {
        if (ally.row === "front") {
          map.set(e.uid, { canHit: true, reason: "長槍貫穿前後列（無視 35% 防禦）" });
        } else {
          const ok = e.row === "front" || !frontAlive;
          map.set(e.uid, { canHit: ok, reason: ok ? "後列長槍突刺" : "站後列僅能打前列" });
        }
      } else {
        const jName = job.name || "近戰";
        if (ally.row === "back") {
          map.set(e.uid, { canHit: false, reason: `${jName}站後列無法近戰（請用術法／詠唱或移至前列）` });
        } else if (e.row === "back" && frontAlive) {
          map.set(e.uid, { canHit: false, reason: `敵方前列尚存，${jName}無法直打後列大將` });
        } else {
          map.set(e.uid, { canHit: true, reason: job.armorBreak ? "重槌破甲猛擊" : "近戰斬擊" });
        }
      }
    }
    return map;
  }

  // ── 隊友「進言」生成器（2~3 條具象動漫進言） ──
  generateSuggestions(ally) {
    const suggestions = [];
    const targetInfo = this.getValidTargetInfo(ally);
    const livingEnemies = this.state.enemies.filter(e => e.alive);
    const captain = livingEnemies.find(e => e.isCaptain);
    const validEnemies = livingEnemies.filter(e => targetInfo.get(e.uid)?.canHit);
    const chantingAlly = this.state.allies.find(a => a.alive && a.chanting);
    const injuredAlly = this.state.allies.find(a => a.alive && a.hp < a.maxHp * 0.55);
    const personalOugi = ally.member.ougis?.[0] || null;

    // 1. 若有人正在合體詠唱，強力建議加入合體詠唱！
    if (chantingAlly) {
      const sp = this.resolveChantSpell(chantingAlly.chanting);
      const joinCost = sp?.mpCost || 6;
      if (ally.mp >= joinCost) suggestions.push({
        id: "sug_join_combo",
        label: `加入合體詠唱【${sp.name}】！`,
        quote: `「${chantingAlly.name}！把魂力疊在一起，一口氣轟碎他們！」`,
        action: { type: "combo_join", element: sp.id },
        tag: "併せ強化",
      });
    }

    // 2. 若有隊友重傷，建議治癒或掩護
    if (injuredAlly && ally.mp >= 6) {
      suggestions.push({
        id: "sug_heal",
        label: `先替 ${injuredAlly.name} 回復體力！`,
        quote: `「不能讓${injuredAlly.name}在這裡倒下，我來補血！」`,
        action: { type: "heal_ally", targetUid: injuredAlly.uid },
        tag: "救援",
      });
    }

    // 3. 若擁有自創奧義且健康度充足，建議發動奧義！
    if (personalOugi && ally.mp >= personalOugi.mpCost && (ally.member.health ?? 100) > 25) {
      suggestions.push({
        id: "sug_ougi",
        label: `放我施展【${personalOugi.name}】！`,
        quote: `「看準破綻了！這招必殺奧義絕對能重創敵陣！」`,
        action: { type: "ougi", targetUid: (captain || validEnemies[0] || livingEnemies[0])?.uid },
        tag: "自創奧義",
      });
    }

    // 4. 針對大將或可打目標發動進攻進言
    if (captain && targetInfo.get(captain.uid)?.canHit) {
      suggestions.push({
        id: "sug_snipe_cap",
        label: `讓我直狙【${captain.shortName}】大將！`,
        quote: `「大將快逃了，交給我一擊斬首奪下轉盤秘寶！」`,
        action: { type: "attack", targetUid: captain.uid },
        tag: "斬首大將",
      });
    } else if (validEnemies.length > 0) {
      const t = validEnemies[0];
      const job = JOBS[ally.job] || JOBS.swordsman;
      suggestions.push({
        id: "sug_atk",
        label: job.rangeType === "pierce_line"
          ? `讓我用長槍貫穿【${t.shortName}】一列！`
          : (job.rangeType === "cannon_shot" ? "讓我用大筒轟炸敵陣！"
          : (job.rangeType === "dancer_fan" ? "讓我起舞扇擊全場並鼓舞士氣！"
          : (job.armorBreak ? `讓我用重槌砸碎【${t.shortName}】的護甲！`
          : (job.rangeType === "monk_combo" ? `交給我以連擊暴打【${t.shortName}】！`
          : (ally.job === "naginata" ? "讓我揮動薙刀橫掃敵前列！"
          : (ally.job === "onmyoshi" ? "讓我以靈鞭橫掃敵陣！" : `先擊破【${t.shortName}】開路！`)))))),
        quote: "「這傢伙由我來突破，當主下令吧！」",
        action: { type: "attack", targetUid: t.uid },
        tag: job.name,
      });
    }

    // 5. 若還不足 2 條，補上起手合體詠唱或術法
    if (suggestions.length < 3) {
      const elKey = ally.member.style === "style1" ? "fire" : "wind";
      const sp = COMBO_SPELLS[elKey];
      const catSp = getSpellById(sp.id) || sp;
      if (ally.mp >= (catSp.mpCost || sp.mpCost || 8)) suggestions.push({
        id: "sug_start_combo",
        label: `起手合體詠唱【${sp.name}】！`,
        quote: `「我先開始蓄力詠唱，待會大家跟我連攜合放！」`,
        action: { type: "combo_start", element: elKey },
        tag: "合體詠唱",
      });
    }
    if (suggestions.length < 2) {
      suggestions.push({
        id: "sug_guard",
        label: "先擺好防禦架勢穩住陣腳！",
        quote: "「敵人攻勢很猛，我先防禦減傷！」",
        action: { type: "guard" },
        tag: "防禦",
      });
    }
    return suggestions.slice(0, 3);
  }

  advanceTurn() {
    if (!this.state || this.state.phase !== "active") return;

    // 勝利條件：大將倒下或敵全滅
    const captain = this.state.enemies.find(e => e.isCaptain);
    const anyEnemyAlive = this.state.enemies.some(e => e.alive);
    if (!anyEnemyAlive || (captain && !captain.alive)) {
      this.finishBattle("victory");
      return;
    }
    // B1 原作規則：隊長（當主）倒下即敗走！
    const leader = this.state.allies.find(a => a.isLeader);
    if ((leader && !leader.alive) || !this.state.allies.some(a => a.alive)) {
      this.banner = { text: "隊長倒下！討伐隊強制敗走！", color: "#8a1c1c", timer: 90 };
      this.finishBattle("defeat");
      return;
    }

    const len = this.state.turnQueue.length;
    let wrapped = false;
    for (let step = 0; step < len; step++) {
      this.state.turnIdx = (this.state.turnIdx + 1) % len;
      if (this.state.turnIdx === 0) wrapped = true;
      const item = this.state.turnQueue[this.state.turnIdx];
      if (item.ref.alive) {
        if (wrapped && this.state.round > 0) this.state.round++;
        // 原作規則：大將逃走依體力判定，不依回合倒數（見 checkCaptainFlee）
        this.checkCaptainFlee();
        if (this.state.phase !== "active") return;

        if (item.side === "ally") {
          const ally = item.ref;
          ally.guarding = false;
          this.state.busy = false;
          this.state.manualOverride = false;
          this.state.showComboMenu = false;
          this.state.showSpellMenu = false;
          this.state.showItemMenu = false;
          this.state.showSwapMenu = false;

          // 狀態異常回合結算（毒／猛毒／炎／行動不能）
          const stRes = this.tickStatusesAtTurnStart(ally);
          if (stRes.died) {
            if (!ally.koHandled) {
              ally.koHandled = true;
              applyBattleKO(ally.member);
              if (this.state.isBoss && DUNGEON_KISHIN_MAP[this.state.dungeon?.id] && !this.state.dungeon?.isHyakki && !this.state.dungeon?.isPrincessRescue && ally.member) markKishinDowned(ally.member, { dungeonId: this.state.dungeon?.id, kishinName: DUNGEON_KISHIN_MAP[this.state.dungeon?.id]?.kishinName || this.state.dungeon?.bossName || "鬼神" }, this.state.customItems);
            }
            this.state.logLine = `【${ally.name}】不敵異常狀態倒下！`;
            this.renderHUD();
            setTimeout(() => this.advanceTurn(), 520);
            return;
          }
          if (stRes.skipTurn) {
            this.state.busy = true;
            this.state.logLine = `【${ally.name}】陷入【行動不能】，無法行動！`;
            this.renderHUD();
            setTimeout(() => this.finishStep(), 550);
            return;
          }

          // B3 原作規則：只有起點者下一次行動輪到時才發動併せ！
          if (ally.chanting) {
            if (this.state.comboInitiatorUid === ally.uid || !this.state.allies.some(a => a.alive && a.uid === this.state.comboInitiatorUid)) {
              this.unleashComboSpell(ally.chanting);
              return;
            } else {
              this.state.busy = true;
              this.state.logLine = `【${ally.name}】維持併せ詠唱，等待起點者回合發動！`;
              this.renderHUD();
              setTimeout(() => this.finishStep(), 460);
              return;
            }
          }

          // 混亂：原作規則為敵我不分地出手（同士討ち），我方與敵方共用同一套判定
          if (this.hasStatus(ally, "confuse")) {
            if (this.resolveConfusionAction(ally, "ally")) {
              this.state.busy = true;
              return;
            }
          }

          // 確保預選目標合法
          const validInfo = this.getValidTargetInfo(ally);
          if (!validInfo.get(this.state.selectedTargetUid)?.canHit) {
            const firstOk = this.state.enemies.find(e => e.alive && validInfo.get(e.uid)?.canHit);
            if (firstOk) this.state.selectedTargetUid = firstOk.uid;
          }

          if (JOBS[ally.job]?.autoControl) {
            this.state.busy = true;
            this.state.currentSuggestions = [];
            const livingE = this.state.enemies.filter(e => e.alive);
            const rndTarget = livingE[Math.floor(Math.random() * livingE.length)];
            if (rndTarget) {
              ally.facingAway = false;
              const oniOugis = ally.member.ougis || [];
              if (oniOugis.length > 0 && (ally.member.health ?? 100) > 40 && Math.random() < 0.25) {
                const pick = oniOugis[Math.floor(Math.random() * oniOugis.length)];
                this.state.selectedTargetUid = rndTarget.uid;
                this.executeOugi(ally, pick, rndTarget);
                return;
              }
              const isDouble = Math.random() < (JOBS.onigashira.doubleAttackChance || 0.25);
              const effAtk = this.getEffStat(ally, "atk");
              const rollCount = isDouble ? 2 : 1;
              let totalDmg = 0;
              let anyCrit = false;
              for (let h = 0; h < rollCount; h++) {
                const r = this.calcPhysDamage(ally, rndTarget, effAtk * (isDouble ? 0.92 : 1.32) + 8);
                totalDmg += r.dmg;
                if (r.isCrit) anyCrit = true;
              }
              const useTatsumaki = isDouble || anyCrit;
              if (useTatsumaki) {
                // 龍捲疾風斬 → 飛翔脚（5 段氣旋爪擊 + 1 段俯衝終結，共 ~1.4s）
                ally.action = "skill";
                ally.actionTimer = 86;
                const spinPerHit = Math.max(2, Math.round((totalDmg * 0.55) / 5));
                const diveDmg = Math.max(4, totalDmg - spinPerHit * 5);
                startChoiMove(ally, rndTarget, "choi_tatsumaki", {
                  onShake: (ms, hs) => {
                    this.shakeMs = Math.max(this.shakeMs, ms);
                    if (hs) this.hitStopFrames = Math.max(this.hitStopFrames, hs);
                  },
                  onHit: (hitIdx) => {
                    if (!rndTarget.alive) return;
                    const isFinisher = hitIdx >= 5;
                    const d = isFinisher ? diveDmg : spinPerHit;
                    this.applyNormalAttackDamage(
                      ally, rndTarget, d, isFinisher ? "ougi" : "oni_claw",
                      isFinisher ? "#ffd76a" : "#ff6b35",
                      { skipSlash: true, isCrit: isFinisher || anyCrit, popupOffsetY: (hitIdx % 3) * 18 }
                    );
                  },
                });
                this.spawnPopup(ally.x, ally.y - 68, "龍捲疾風斬・飛翔脚！", "#ff6b35");
                this.state.logLine = `【鬼頭絕技】${ally.name} 躍空施展「龍捲疾風斬」接「飛翔脚」猛襲【${rndTarget.name}】，共造成 ${totalDmg} 點傷害！`;
                this.renderHUD();
                setTimeout(() => this.finishStep(), 1480);
              } else {
                // 普通攻擊：二段斬（蜷縮翻滾突進 → 彈起 → 直刺＋交叉斬 → 後跳歸位，共 ~0.9s）
                ally.action = "attack";
                ally.actionTimer = 56;
                const d1 = Math.max(1, Math.round(totalDmg * 0.44));
                const d2 = Math.max(1, totalDmg - d1);
                startChoiMove(ally, rndTarget, "choi_nidan", {
                  onShake: (ms, hs) => {
                    this.shakeMs = Math.max(this.shakeMs, ms);
                    if (hs) this.hitStopFrames = Math.max(this.hitStopFrames, hs);
                  },
                  onHit: (hitIdx) => {
                    if (!rndTarget.alive) return;
                    const d = hitIdx === 0 ? d1 : d2;
                    this.applyNormalAttackDamage(
                      ally, rndTarget, d, "oni_claw",
                      hitIdx === 1 ? "#ff6b35" : "#a81c1c",
                      { skipSlash: true, isCrit: false, popupOffsetY: hitIdx * 18 }
                    );
                  },
                });
                this.spawnPopup(ally.x, ally.y - 68, "鬼頭・二段斬！", "#c53a28");
                this.state.logLine = `【鬼頭自主狂襲】${ally.name} 翻滾突進施展「二段斬」撕裂【${rndTarget.name}】，造成 ${totalDmg} 點傷害！`;
                this.renderHUD();
                setTimeout(() => this.finishStep(), 960);
              }
              return;
            }
          }

          if (ally.isLeader) {
            this.state.currentSuggestions = [];
            this.state.logLine = `輪到隊長【${ally.name}】（${JOBS[ally.job]?.name || "劍士"}・${ally.row === "front" ? "前列" : "後列"}），請自由下令！`;
          } else {
            this.state.currentSuggestions = this.generateSuggestions(ally);
            // 忠誠度過低 (<35) 時有機率不滿抗命，直接自行執行第一條進言！
            if ((ally.member.loyalty ?? 80) < 35 && Math.random() < 0.35 && this.state.currentSuggestions.length) {
              const autoSug = this.state.currentSuggestions[0];
              this.state.logLine = `【忠誠不足】${ally.name}不滿地道：「別管我，我自己來！」逕自執行了「${autoSug.label}」！`;
              this.spawnPopup(ally.x, ally.y - 68, "抗命獨行！", "#c53a28");
              this.renderHUD();
              setTimeout(() => this.executeSuggestion(autoSug, true), 650);
              return;
            }
            this.state.logLine = `輪到【${ally.name}】（${JOBS[ally.job]?.name}・忠誠 ${ally.member.loyalty ?? 80}），提出以下進言：`;
          }
          this.renderHUD();
        } else {
          this.state.busy = true;
          this.renderHUD();
          setTimeout(() => this.runEnemyTurn(item.ref), 520);
        }
        return;
      }
    }
  }

  adoptSuggestion(idx) {
    if (!this.state || this.state.busy || this.state.phase !== "active") return;
    const actor = this.getActiveActor();
    if (!actor || actor.side !== "ally") return;
    const sug = this.state.currentSuggestions[idx];
    if (!sug) return;
    // 採納進言：忠誠度 +4
    actor.ref.member.loyalty = Math.min(100, (actor.ref.member.loyalty ?? 80) + 4);
    this.spawnPopup(actor.ref.x, actor.ref.y - 70, "採納進言・忠誠 +4", "#c8962e");
    this.executeSuggestion(sug, false);
  }

  rejectSuggestionsForManual() {
    if (!this.state || this.state.busy || this.state.phase !== "active") return;
    const actor = this.getActiveActor();
    if (!actor || actor.side !== "ally") return;
    actor.ref.member.loyalty = Math.max(0, (actor.ref.member.loyalty ?? 80) - 6);
    this.spawnPopup(actor.ref.x, actor.ref.y - 70, "否決進言・忠誠 -6", "#c53a28");
    this.state.manualOverride = true;
    const valid = this.getValidTargetInfo(actor.ref);
    if (!valid.get(this.state.selectedTargetUid)?.canHit) {
      const first = this.state.enemies.find(e => e.alive && valid.get(e.uid)?.canHit);
      if (first) this.state.selectedTargetUid = first.uid;
    }
    this.state.logLine = `當主否決了【${actor.ref.name}】的進言（忠誠 -6），請手動選擇指令。`;
    this.renderHUD();
  }

  executeSuggestion(sug, autonomous = false) {
    const act = sug.action;
    if (act.targetUid) this.state.selectedTargetUid = act.targetUid;
    if (act.type === "attack") this.playerCommand("attack");
    else if (act.type === "ougi") this.playerCommand("ougi");
    else if (act.type === "guard") this.playerCommand("guard");
    else if (act.type === "combo_start" || act.type === "combo_join") this.startOrJoinCombo(act.element);
    else if (act.type === "heal_ally") this.castHealAlly(act.targetUid);
    else this.playerCommand("attack");
  }

  castHealAlly(targetUid) {
    const actor = this.getActiveActor();
    if (!actor || actor.side !== "ally") return;
    const ally = actor.ref;
    const target = this.state.allies.find(a => a.uid === targetUid && a.alive) || ally;
    if (ally.mp < 6) {
      this.playerCommand("attack");
      return;
    }
    this.state.busy = true;
    ally.mp -= 6;
    ally.action = "skill";
    ally.actionTimer = 26;
    const heal = Math.round(28 + ally.mag * 1.15);
    target.hp = Math.min(target.maxHp, target.hp + heal);
    this.spawnPopup(target.x, target.y - 44, `+${heal} 回復`, "#2f8f5b");
    this.state.logLine = `【${ally.name}】施展靈泉治癒，替【${target.name}】回復 ${heal} 點體力！`;
    setTimeout(() => this.finishStep(), 550);
  }

  // ── B2/B3 多人合體詠唱（併せ）：2人4倍、3人6倍、4人8倍，起點者下次行動時發動！ ──
  startOrJoinCombo(spellIdOrEl) {
    if (!this.state || this.state.busy || this.state.phase !== "active") return;
    const actor = this.getActiveActor();
    if (!actor || actor.side !== "ally") return;
    const ally = actor.ref;
    if (this.hasStatus(ally, "seal")) {
      this.state.logLine = `【${ally.name}】遭到【封印】，無法詠唱併せ！`;
      this.renderHUD();
      return;
    }
    const spell = getSpellById(spellIdOrEl) || getSpellById(COMBO_SPELLS[spellIdOrEl]?.id) || SPELLS_CATALOG[0];
    if (!spell.canCombo) {
      this.state.logLine = `【${spell.name}】為輔助／特殊術，無法併せ（請直接單發重ねがけ疊加）！`;
      this.renderHUD();
      return;
    }
    if (ally.mp < spell.mpCost) {
      this.state.logLine = `技力不足（需 ${spell.mpCost}），無法進入【${spell.name}】併せ！`;
      this.renderHUD();
      return;
    }
    this.state.busy = true;
    this.state.showComboMenu = false;
    this.state.showSpellMenu = false;
    ally.mp -= spell.mpCost;
    const existingChanters = this.state.allies.filter(a => a.alive && a.chanting === spell.id);
    if (existingChanters.length === 0) {
      this.state.comboInitiatorUid = ally.uid;
    }
    ally.chanting = spell.id;
    ally.action = "skill";
    ally.actionTimer = 30;

    const chanters = this.state.allies.filter(a => a.alive && a.chanting === spell.id);
    const isTwinCombo = chanters.length === 2 && Boolean(chanters[0]?.member?.twinGroupId && chanters[0].member.twinGroupId === chanters[1]?.member?.twinGroupId);
    const mult = isTwinCombo ? 5.0 : (COMBO_MULTIPLIER[Math.min(4, chanters.length)] || 1.0);
    this.spawnPopup(ally.x, ally.y - 52, isTwinCombo ? `✨ 雙子併せ (${mult}×)` : `併せ ${chanters.length}人 (${mult}×)`, spell.color);
    this.state.logLine = `【${ally.name}】${existingChanters.length ? "加入" : "起手"}${isTwinCombo ? "✨雙子併せ" : "併せ"}【${spell.name}】（目前 ${chanters.length} 人・倍率 ${mult}×，待起點者下回合發動）！`;
    this.renderHUD();
    // 併せ起手／加入：短促詠唱動作＋光柱（全程不持武器）
    startComboJoin(this, ally, spell, chanters);
    // B3：一律等待起點者下次行動時發動，不立刻引爆！
    setTimeout(() => this.finishStep(), 760);
  }

  unleashComboSpell(spellId) {
    const spell = getSpellById(spellId) || SPELLS_CATALOG[0];
    const chanters = this.state.allies.filter(a => a.alive && a.chanting === spell.id);
    this.state.comboInitiatorUid = null;
    if (!chanters.length) {
      this.finishStep();
      return;
    }
    this.state.busy = true;
    const count = chanters.length;
    const isTwinCombo = count === 2 && Boolean(chanters[0]?.member?.twinGroupId && chanters[0].member.twinGroupId === chanters[1]?.member?.twinGroupId);
    const mult = isTwinCombo ? 5.0 : (COMBO_MULTIPLIER[Math.min(4, count)] || 1.0);
    const avgMag = chanters.reduce((s, a) => s + a.mag, 0) / count;
    const dancerBonus = Math.min(0.30, chanters.reduce((s, a) => s + (JOBS[a.job]?.comboSpellBonus || 0), 0));
    const names = chanters.map(a => a.name).join(" × ");

    for (const a of chanters) {
      a.chanting = null;
      a.action = "skill";
      a.actionTimer = 36;
    }

    // 併せ發動演出：參加者依序詠唱 → 能量相連 → 一起放出；效果在放出瞬間才結算
    const fxTargets = this.spellTargetsFor(spell, chanters[0]);
    const spellBattle = this.state;
    let released = false, finished = false;
    const finishOnce = () => {
      if (finished) return;
      finished = true;
      if (this.state === spellBattle && spellBattle.phase === "active") this.finishStep();
    };
    const applyRelease = () => {
      this.banner = { text: isTwinCombo ? `✨ 雙子併せ爆發・${spell.name}（${mult}×）` : `${count}人併せ爆發・${spell.name}（${mult}×）`, color: spell.color, timer: 95 };

      if (spell.category === "heal") {
        const healVal = Math.round((spell.basePower + avgMag * 0.9) * mult);
        const targets = spell.targetType === "ally_all"
          ? this.state.allies.filter(a => a.alive)
          : [this.state.allies.filter(a => a.alive).sort((a, b) => (a.hp / a.maxHp) - (b.hp / b.maxHp))[0]].filter(Boolean);
        for (const t of targets) {
          t.hp = Math.min(t.maxHp, t.hp + healVal);
          this.spawnPopup(t.x, t.y - 48, `+${healVal} 併せ回復`, "#2f8f5b");
        }
        this.state.logLine = `【併せ回復】${names} 齊放【${spell.name}】（${mult}×），為我方回復 ${healVal} 點體力！`;
      } else {
        const rawDmg = Math.round((spell.basePower + avgMag * 1.15) * mult * (1 + dancerBonus) * (this.state.isAmbush && this.state.round === 1 ? 1.25 : 1));
        const livingEnemies = this.state.enemies.filter(e => e.alive);
        const targets = spell.targetType === "all"
          ? livingEnemies
          : (spell.targetType === "row"
            ? (livingEnemies.filter(e => e.row === "front").length ? livingEnemies.filter(e => e.row === "front") : livingEnemies)
            : [livingEnemies.find(e => e.uid === this.state.selectedTargetUid) || livingEnemies[0]].filter(Boolean));
        for (const e of targets) {
          const dmg = Math.max(12, Math.round(rawDmg * (0.92 + Math.random() * 0.16)));
          this.applyDamageToEnemy(e, dmg, "combo", spell.color);
          if (spell.statusEffect && e.alive && Math.random() < spell.statusEffect.chance) {
            this.applyStatus(e, spell.statusEffect.id);
          }
        }
        this.state.logLine = `【併せ爆發】${names} 齊放【${spell.name}】（${mult}× 倍率）！`;
      }
      this.shakeMs = 340;
      this.hitStopFrames = 3;
      try { this.renderHUD(); } catch (err) { console.warn("[unleashComboSpell] renderHUD skipped:", err); }
      setTimeout(finishOnce, 420);

    };
    const releaseOnce = () => {
      if (released || this.state !== spellBattle || spellBattle.phase !== "active") return;
      released = true;
      applyRelease();
    };
    startComboUnleash(this, chanters, spell, fxTargets, releaseOnce);
    this.renderHUD();
    const releaseAt = 8 + chanters.length * 14 + 10;
    setTimeout(() => {
      if (released || finished || this.state !== spellBattle || spellBattle.phase !== "active") return;
      for (const seq of this.spellFx?.seqs || []) if (seq.onRelease === releaseOnce) seq.released = true;
      releaseOnce();
    }, Math.ceil((releaseAt + 56) * 1000 / 60) + 200);
  }

  // 術／併せ效果會出現在哪些對象身上（只用於演出定位）
  spellTargetsFor(spell, caster) {
    if (spell.category === "heal" || spell.category === "buff" || spell.category === "revive" || spell.curesStatus) {
      if (spell.category === "revive") {
        const ko = this.state.allies.find(x => !x.alive && !x.isLeader);
        return ko ? [ko] : [caster];
      }
      if (spell.targetType === "ally_all" || spell.curesStatus) return this.state.allies.filter(x => x.alive);
      if (spell.category === "heal") {
        const t = this.state.allies.filter(x => x.alive).sort((a, b) => (a.hp / a.maxHp) - (b.hp / b.maxHp))[0];
        return t ? [t] : [caster];
      }
      return [caster];
    }
    const livingE = this.state.enemies.filter(e => e.alive);
    if (spell.targetType === "all") return livingE;
    if (spell.targetType === "row") {
      const fr = livingE.filter(e => e.row === "front");
      return fr.length ? fr : livingE;
    }
    const t = livingE.find(e => e.uid === this.state.selectedTargetUid) || livingE[0];
    return t ? [t] : [];
  }

  // ── 戰鬥中施放已習得的術（O3 完整範圍／輔助重ねがけ／狀態異常／復活） ──
  castSpell(spellId) {
    if (!this.state || this.state.busy || this.state.phase !== "active") return;
    const actor = this.getActiveActor();
    if (!actor || actor.side !== "ally") return;
    const ally = actor.ref;
    if (this.hasStatus(ally, "seal")) {
      this.state.logLine = `【${ally.name}】遭到【封印】，無法施放術法！`;
      this.renderHUD();
      return;
    }
    const spell = getSpellById(spellId);
    if (!spell) return;
    if (ally.mp < spell.mpCost) {
      this.state.logLine = `【${ally.name}】技力不足（需 ${spell.mpCost}）！`;
      this.renderHUD();
      return;
    }
    this.state.busy = true;
    this.state.showSpellMenu = false;
    this.state.showComboMenu = false;
    this.state.showItemMenu = false;
    ally.mp -= spell.mpCost;
    ally.action = "skill";
    ally.actionTimer = 30;

    // 術演出：史萊姆本體聚氣 → 放出；效果在放出瞬間才結算。施法全程不顯示武器。
    const fxTargets = this.spellTargetsFor(spell, ally);
    const spellBattle = this.state;
    let released = false, finished = false;
    const finishOnce = () => {
      if (finished) return;
      finished = true;
      if (this.state === spellBattle && spellBattle.phase === "active") this.finishStep();
    };
    const applyRelease = () => {
      if (spell.curesStatus) {
        for (const a of this.state.allies.filter(x => x.alive)) {
          this.clearStatuses(a);
          this.spawnPopup(a.x, a.y - 44, "異常淨化！", "#3b9ab2");
        }
        this.state.logLine = `【${ally.name}】詠唱【${spell.name}】，淨化全隊所有異常狀態！`;
      } else if (spell.category === "revive") {
        const koAlly = this.state.allies.find(x => !x.alive && !x.isLeader);
        if (koAlly) {
          koAlly.alive = true;
          koAlly.hp = Math.max(10, Math.round(koAlly.maxHp * 0.55));
          this.spawnPopup(koAlly.x, koAlly.y - 50, "返魂復活！", "#38a3a5");
          this.state.logLine = `【${ally.name}】施展【${spell.name}】，喚醒倒下的【${koAlly.name}】！`;
        } else {
          this.state.logLine = `【${ally.name}】施展【${spell.name}】，但場上沒有可復活的隊員！`;
        }
      } else if (spell.category === "heal") {
        const healVal = Math.round(spell.basePower + ally.mag * 0.9);
        const targets = spell.targetType === "ally_all"
          ? this.state.allies.filter(x => x.alive)
          : [this.state.allies.filter(x => x.alive).sort((a, b) => (a.hp / a.maxHp) - (b.hp / b.maxHp))[0]].filter(Boolean);
        for (const t of targets) {
          t.hp = Math.min(t.maxHp, t.hp + healVal);
          this.spawnPopup(t.x, t.y - 44, `+${healVal} 體力`, "#2f8f5b");
        }
        this.state.logLine = `【${ally.name}】詠唱【${spell.name}】，回復 ${healVal} 點體力！`;
      } else if (spell.category === "buff") {
        const targets = spell.targetType === "ally_all" ? this.state.allies.filter(x => x.alive) : [ally];
        for (const t of targets) {
          t.buffs = t.buffs || { atk: 0, def: 0, spd: 0 };
          t.buffs[spell.buffStat] = Math.min(3, (t.buffs[spell.buffStat] || 0) + 1);
          this.spawnPopup(t.x, t.y - 44, `${spell.name} 疊加×${t.buffs[spell.buffStat]}`, spell.color);
        }
        this.state.logLine = `【${ally.name}】詠唱輔助術【${spell.name}】（重ねがけ疊加強化）！`;
      } else {
        const livingE = this.state.enemies.filter(e => e.alive);
        const targets = spell.targetType === "all"
          ? livingE
          : (spell.targetType === "row"
            ? (livingE.filter(e => e.row === "front").length ? livingE.filter(e => e.row === "front") : livingE)
            : [livingE.find(e => e.uid === this.state.selectedTargetUid) || livingE[0]].filter(Boolean));
        for (const e of targets) {
          if (spell.basePower > 0) {
            const dmg = Math.max(8, Math.round((spell.basePower + ally.mag * 1.15) * (0.9 + Math.random() * 0.2)));
            this.applyDamageToEnemy(e, dmg, "skill", spell.color);
          }
          if (spell.statusEffect && e.alive && Math.random() < spell.statusEffect.chance) {
            this.applyStatus(e, spell.statusEffect.id);
          }
        }
        this.state.logLine = `【${ally.name}】詠唱【${spell.name}】，衝擊敵陣！`;
      }
      this.renderHUD();
      setTimeout(finishOnce, 360);

    this.banner = { text: ally.name + "・" + spell.name, color: spell.color || "#f0e4cc", timer: 70 };
    };
    const releaseOnce = () => {
      if (released || this.state !== spellBattle || spellBattle.phase !== "active") return;
      released = true;
      applyRelease();
    };
    startSpellCast(this, ally, spell, fxTargets, releaseOnce);
    this.renderHUD();
    setTimeout(() => {
      if (released || finished || this.state !== spellBattle || spellBattle.phase !== "active") return;
      for (const seq of this.spellFx?.seqs || []) if (seq.onRelease === releaseOnce) seq.released = true;
      releaseOnce();
    }, Math.ceil(82 * 1000 / 60) + 260);
  }

  // ── 戰鬥中使用道具（#13 回復／攻擊／解狀態／復活） ──
  useBattleItem(itemId) {
    if (!this.state || this.state.busy || this.state.phase !== "active") return;
    const actor = this.getActiveActor();
    if (!actor || actor.side !== "ally") return;
    const ally = actor.ref;
    const item = getItemById(itemId, this.state.customItems);
    if (!item || !item.effect) return;

    const inv = this.state.inventory || [];
    const idx = inv.indexOf(itemId);
    if (idx < 0) return;
    inv.splice(idx, 1);
    this.state.onConsumeItem?.(itemId);

    this.state.busy = true;
    this.state.showItemMenu = false;
    ally.action = "skill";
    ally.actionTimer = 28;
    const ef = item.effect;

    if (ef.cureStatus) {
      for (const a of this.state.allies.filter(x => x.alive)) {
        this.clearStatuses(a);
        this.spawnPopup(a.x, a.y - 44, "異常全解！", "#3b9ab2");
      }
      this.state.logLine = `【${ally.name}】使用【${item.name}】，解除全隊異常狀態！`;
    } else if (Array.isArray(ef.cureStatuses) && ef.cureStatuses.length) {
      const label = ef.cureStatuses.map(id => STATUS_EFFECTS[id]?.name || id).join("／");
      for (const a of this.state.allies.filter(x => x.alive)) {
        const cleared = this.clearSpecificStatuses(a, ef.cureStatuses);
        if (cleared > 0) this.spawnPopup(a.x, a.y - 44, `解除${label}！`, "#3b9ab2");
      }
      this.state.logLine = `【${ally.name}】使用【${item.name}】，驅散全隊的【${label}】異常！`;
    } else if (ef.revive) {
      const ko = this.state.allies.find(x => !x.alive && !x.isLeader);
      if (ko) {
        ko.alive = true;
        ko.hp = Math.max(10, Math.round(ko.maxHp * ef.revive));
        this.spawnPopup(ko.x, ko.y - 48, "返魂復活！", "#38a3a5");
        this.state.logLine = `【${ally.name}】使用【${item.name}】，復活了【${ko.name}】！`;
      } else {
        this.state.logLine = `【${ally.name}】使用【${item.name}】（目前無人戰鬥不能）！`;
      }
    } else if (ef.battleHealAll) {
      for (const a of this.state.allies.filter(x => x.alive)) {
        a.hp = Math.min(a.maxHp, a.hp + ef.battleHealAll);
        if (ef.partyHealth) a.member.health = Math.min(100, (a.member.health ?? 100) + ef.partyHealth);
        this.spawnPopup(a.x, a.y - 44, `+${ef.battleHealAll} 體力`, "#2f8f5b");
      }
      this.state.logLine = `【${ally.name}】使用【${item.name}】，回復全隊體力！`;
    } else if (ef.battleHeal) {
      const target = this.state.allies.filter(x => x.alive).sort((a, b) => (a.hp / a.maxHp) - (b.hp / b.maxHp))[0] || ally;
      target.hp = Math.min(target.maxHp, target.hp + ef.battleHeal);
      if (ef.health) target.member.health = Math.min(100, (target.member.health ?? 100) + ef.health);
      this.spawnPopup(target.x, target.y - 44, `+${ef.battleHeal} 體力`, "#2f8f5b");
      this.state.logLine = `【${ally.name}】使用【${item.name}】，替【${target.name}】回復 ${ef.battleHeal} 體力！`;
    } else if (ef.battleDamageAll) {
      for (const e of this.state.enemies.filter(x => x.alive)) {
        this.applyDamageToEnemy(e, ef.battleDamageAll, "skill", "#d63b2f");
        if (ef.statusId && e.alive && Math.random() < 0.45) this.applyStatus(e, ef.statusId);
      }
      this.state.logLine = `【${ally.name}】擲出【${item.name}】，烈焰炸裂敵全體！`;
    }

    this.renderHUD();
    setTimeout(() => this.finishStep(), 600);
  }

  playerCommand(cmd) {
    if (!this.state || this.state.busy || this.state.phase !== "active") return;
    const actor = this.getActiveActor();
    if (!actor || actor.side !== "ally") return;
    const ally = actor.ref;

    if (cmd === "combo_menu") {
      this.state.showSwapMenu = false;
      this.state.showComboMenu = !this.state.showComboMenu;
      this.state.showSpellMenu = false;
      this.state.showItemMenu = false;
      this.renderHUD();
      return;
    }
    if (cmd === "skill") {
      this.state.showSwapMenu = false;
      this.state.showSpellMenu = !this.state.showSpellMenu;
      this.state.showComboMenu = false;
      this.state.showItemMenu = false;
      this.renderHUD();
      return;
    }
    if (cmd === "item_menu") {
      this.state.showSwapMenu = false;
      this.state.showItemMenu = !this.state.showItemMenu;
      this.state.showSpellMenu = false;
      this.state.showComboMenu = false;
      this.renderHUD();
      return;
    }

    if (cmd === "guard") {
      this.state.busy = true;
      ally.guarding = true;
      ally.action = "defend";
      ally.actionTimer = 30;
      this.state.logLine = `【${ally.name}】擺出防禦姿態，受到傷害減半！`;
      this.spawnPopup(ally.x, ally.y - 44, "防禦架勢", "#365f82");
      setTimeout(() => this.finishStep(), 460);
      return;
    }

    if (cmd === "flee") {
      this.state.busy = true;
      ally.action = "retreat";
      ally.fleeing = true;
      this.state.allies.forEach(x => { if (x.alive) x.fleeing = true; });
      ally.actionTimer = 34;
      this.state.logLine = `【${ally.name}】發號撤離！全隊保持陣型退出戰場……`;
      this.spawnPopup(ally.x, ally.y - 44, "緊急撤退", "#6b5540");
      setTimeout(() => this.finishBattle("flee"), 580);
      return;
    }

    const livingEnemies = this.state.enemies.filter(e => e.alive);
    const validInfo = this.getValidTargetInfo(ally);
    let target = livingEnemies.find(e => e.uid === this.state.selectedTargetUid) || livingEnemies[0];
    if (!target) return;

    const job = JOBS[ally.job] || JOBS.swordsman;
    const ambushBonus = (this.state.isAmbush && this.state.round === 1) ? 1.25 : 1.0;

    if (cmd === "attack") {
      this.state._blessingThisAttack = false;
      if (!validInfo.get(target.uid)?.canHit) {
        this.state.logLine = `射程不足：${validInfo.get(target.uid)?.reason || "無法攻擊該目標"}`;
        this.renderHUD();
        return;
      }
      this.state.busy = true;
      ally.facingAway = false;
      ally.action = "attack";
      ally.actionTimer = 28;
      const effAtk = this.getEffStat(ally, "atk");
      const effMag = this.getEffStat(ally, "mag");

      if (job.rangeType === "cannon_shot" || job.rangeType === "aoe_all") {
        const isSingle = ally.cannonMode === "single";
        const frontE = livingEnemies.filter(e => e.row === "front");
        const blastTargets = isSingle ? [target] : ((ally.row === "front" || !frontE.length) ? livingEnemies : frontE);
        const perEnemy = blastTargets.map(e => {
          const raw = isSingle
            ? (effAtk * 1.15 + effMag * 0.98 + 8) * ambushBonus
            : (effAtk * 0.72 + effMag * 0.62 + 4) * ambushBonus;
          return { e, ...this.calcPhysDamage(ally, e, raw, isSingle ? {} : { minDmg: 6 }) };
        });
        const anyCrit = perEnemy.some(x => x.isCrit);
        const moveType = anyCrit ? "maxima_laser" : "maxima_vapor";
        ally.action = anyCrit ? "skill" : "attack";
        ally.actionTimer = anyCrit ? 86 : 56;
        const hitWeights = anyCrit ? [0.20, 0.22, 0.24, 0.34] : [0.42, 0.58];
        let burnTxt = "";
        startFighterMove(ally, target, moveType, {
          onShake: (ms, hs) => {
            this.shakeMs = Math.max(this.shakeMs, ms);
            if (hs) this.hitStopFrames = Math.max(this.hitStopFrames, hs);
          },
          onHit: (hitIdx) => {
            const w = hitWeights[hitIdx];
            if (!w) return;
            const isFin = hitIdx === hitWeights.length - 1;
            for (const item of perEnemy) {
              if (!item.e.alive) continue;
              const d = Math.max(1, Math.round(item.dmg * w));
              this.applyNormalAttackDamage(
                ally, item.e, d, "cannon_blast",
                isFin ? "#ffd76a" : "#e05a28",
                { skipSlash: true, isCrit: isFin && item.isCrit, popupOffsetY: (hitIdx % 3) * 18 }
              );
            }
            if (isFin && isSingle && target.alive && Math.random() < (job.burnChanceSingle || 0.25)) {
              this.applyStatus(target, "burn");
              burnTxt = "並引發【炎】灼傷！";
            }
          },
        });
        this.spawnPopup(ally.x, ally.y - 68, anyCrit ? "MX-II 最終加農砲！" : "M4 型蒸汽砲！", anyCrit ? "#ffd76a" : "#e05a28");
        this.state.logLine = isSingle
          ? `【${ally.name}】施展【${anyCrit ? "MX-II 最終加農砲" : "M4 型蒸汽砲"}】集中砲擊【${target.name}】${burnTxt || "！"}`
          : `【${ally.name}】施展【${anyCrit ? "MX-II 最終加農砲" : "M4 型蒸汽砲"}】散彈轟炸敵陣！`;
        this.renderHUD();
        setTimeout(() => this.finishStep(), anyCrit ? 1480 : 960);
        return;
      } else if (job.rangeType === "dancer_fan") {
        const perEnemy = livingEnemies.map(e => ({
          e,
          ...this.calcPhysDamage(ally, e, (effAtk * 0.56 + effMag * 0.72 + 4) * ambushBonus, { minDmg: 6 }),
        }));
        const anyCrit = perEnemy.some(x => x.isCrit);
        const moveType = anyCrit ? "mai_houou" : "mai_combo";
        ally.action = anyCrit ? "skill" : "attack";
        ally.actionTimer = anyCrit ? 86 : 56;
        const hitWeights = anyCrit ? [0.16, 0.16, 0.18, 0.20, 0.30] : [0.28, 0.32, 0.40];
        let buffMsg = "";
        if (Math.random() < (job.inspireChance || 0.45)) {
          const pool = this.state.allies.filter(a => a.alive);
          const blessed = pool[Math.floor(Math.random() * pool.length)];
          if (blessed) {
            blessed.buffs = blessed.buffs || { atk: 0, def: 0, spd: 0 };
            const statKey = Math.random() < 0.5 ? "atk" : "spd";
            blessed.buffs[statKey] = Math.min(3, (blessed.buffs[statKey] || 0) + 1);
            const stName = statKey === "atk" ? "攻擊" : "敏速";
            this.spawnPopup(blessed.x, blessed.y - 54, `神樂鼓舞・${stName}↑`, "#e0a838");
            this.spawnClassVfx("kagura_halo", blessed.x, blessed.y - 20, blessed.x, blessed.y - 20, {});
            buffMsg = `，並鼓舞【${blessed.name}】提升${stName}！`;
          }
        }
        startFighterMove(ally, target, moveType, {
          onShake: (ms, hs) => {
            this.shakeMs = Math.max(this.shakeMs, ms);
            if (hs) this.hitStopFrames = Math.max(this.hitStopFrames, hs);
          },
          onHit: (hitIdx) => {
            const w = hitWeights[hitIdx];
            if (!w) return;
            const isFin = hitIdx === hitWeights.length - 1;
            for (const item of perEnemy) {
              if (!item.e.alive) continue;
              const d = Math.max(1, Math.round(item.dmg * w));
              this.applyNormalAttackDamage(
                ally, item.e, d, "fan_dance",
                isFin ? "#ffd76a" : "#ff5c77",
                { skipSlash: true, isCrit: isFin && item.isCrit, popupOffsetY: (hitIdx % 3) * 18 }
              );
            }
          },
        });
        this.spawnPopup(ally.x, ally.y - 68, anyCrit ? "飛鼠之舞・鳳凰之舞！" : "花蝶扇・龍炎舞！", anyCrit ? "#ffd76a" : "#ff5c77");
        this.state.logLine = anyCrit
          ? `【${ally.name}】施展【飛鼠之舞 → 超必殺忍蜂・鳳凰之舞】烈焰席捲敵方全體${buffMsg || "！"}`
          : `【${ally.name}】施展【花蝶扇 → 龍炎舞】櫻炎橫掃敵方全體${buffMsg || "！"}`;
        this.renderHUD();
        setTimeout(() => this.finishStep(), anyCrit ? 1480 : 960);
        return;
      } else if (job.rangeType === "monk_combo") {
        const hits = ally.row === "front"
          ? ((job.comboHits || 2) + (Math.random() < (job.extraHitChance || 0.35) ? 1 : 0))
          : 1;
        const rolls = [];
        let totalDmg = 0;
        let critCount = 0;
        for (let h = 0; h < hits; h++) {
          const mult = hits > 1 ? 0.68 : 1.05;
          const r = this.calcPhysDamage(ally, target, (effAtk * mult + 5) * ambushBonus);
          rolls.push(r);
          totalDmg += r.dmg;
          if (r.isCrit) critCount++;
        }
        const useGeyser = hits >= 3 || critCount > 0;
        const moveType = useGeyser ? "terry_geyser" : "terry_combo";
        ally.action = useGeyser ? "skill" : "attack";
        ally.actionTimer = useGeyser ? 86 : 56;
        const perHit = useGeyser
          ? [Math.round(totalDmg * 0.16), Math.round(totalDmg * 0.20), Math.round(totalDmg * 0.16), Math.round(totalDmg * 0.18), Math.max(2, totalDmg - Math.round(totalDmg * 0.70))]
          : (hits > 1 ? rolls.map(r => r.dmg) : [Math.max(1, Math.round(totalDmg * 0.45)), Math.max(1, totalDmg - Math.round(totalDmg * 0.45))]);
        startFighterMove(ally, target, moveType, {
          onShake: (ms, hs) => {
            this.shakeMs = Math.max(this.shakeMs, ms);
            if (hs) this.hitStopFrames = Math.max(this.hitStopFrames, hs);
          },
          onHit: (hitIdx) => {
            if (!target.alive || hitIdx >= perHit.length) return;
            const isFin = hitIdx === perHit.length - 1;
            this.applyNormalAttackDamage(
              ally, target, Math.max(1, perHit[hitIdx]), "fist_combo",
              isFin ? "#ffd76a" : "#ff6b1a",
              { skipSlash: true, isCrit: isFin && (useGeyser || critCount > 0), popupOffsetY: (hitIdx % 3) * 18 }
            );
          },
        });
        this.spawnPopup(ally.x, ally.y - 68, useGeyser ? "能量噴泉！" : "燃燒指節・碎裂踢！", useGeyser ? "#ffd76a" : "#ff6b1a");
        this.state.logLine = useGeyser
          ? `【${ally.name}】爆發【野狼衝擊 → 能量噴泉】轟飛【${target.name}】，累計 ${totalDmg} 點傷害${critCount ? "（會心！）" : ""}！`
          : `【${ally.name}】使出【燃燒指節 → 碎裂踢】連打【${target.name}】，造成 ${totalDmg} 點傷害！`;
        this.renderHUD();
        setTimeout(() => this.finishStep(), useGeyser ? 1480 : 960);
        return;
      } else if (job.rangeType === "sweep_row") {
        const isNaginata = ally.job === "naginata";
        const frontE = livingEnemies.filter(e => e.row === "front");
        const sweepTargets = (ally.row === "front" && frontE.length > 0) ? frontE : [target];
        if (isNaginata) {
          const perEnemy = sweepTargets.map(e => {
            const rawP = (effAtk * 0.94 + effMag * 0.34 + 6) * ambushBonus;
            return { e, ...this.calcPhysDamage(ally, e, rawP) };
          });
          const anyCrit = perEnemy.some(x => x.isCrit);
          const moveType = anyCrit ? "kyoshiro_gamajigoku" : "kyoshiro_dance";
          ally.action = anyCrit ? "skill" : "attack";
          ally.actionTimer = anyCrit ? 86 : 56;
          const hitWeights = anyCrit ? [0.15, 0.15, 0.18, 0.22, 0.30] : [0.26, 0.28, 0.46];
          startFighterMove(ally, target, moveType, {
            onShake: (ms, hs) => {
              this.shakeMs = Math.max(this.shakeMs, ms);
              if (hs) this.hitStopFrames = Math.max(this.hitStopFrames, hs);
            },
            onHit: (hitIdx) => {
              const w = hitWeights[hitIdx];
              if (!w) return;
              const isFin = hitIdx === hitWeights.length - 1;
              for (const item of perEnemy) {
                if (!item.e.alive) continue;
                const d = Math.max(1, Math.round(item.dmg * w));
                this.applyNormalAttackDamage(
                  ally, item.e, d, "sweep_naginata",
                  isFin ? "#ffd76a" : "#ff4d3b",
                  { skipSlash: true, isCrit: isFin && item.isCrit, popupOffsetY: (hitIdx % 3) * 18 }
                );
              }
            },
          });
          this.spawnPopup(ally.x, ally.y - 68, anyCrit ? "火炎曲舞・大蝦蟆地獄！" : "迴天曲舞！", anyCrit ? "#ffd76a" : "#ff4d3b");
          this.state.logLine = anyCrit
            ? `【${ally.name}】施展【火炎曲舞 → 大蝦蟆地獄】，歌舞伎業火席捲敵陣！`
            : (sweepTargets.length > 1
              ? `【${ally.name}】躍空施展【迴天曲舞】接薙刀大橫掃，席捲敵方前列！`
              : `【${ally.name}】旋舞薙刀施展【迴天曲舞】斬向【${target.name}】！`);
          this.renderHUD();
          setTimeout(() => this.finishStep(), anyCrit ? 1480 : 960);
          return;
        }
        const doubleHit = (job.doubleAttackChance && Math.random() < job.doubleAttackChance) ? 2 : 1;
        const perEnemy = sweepTargets.map(e => {
          const rawP = (effAtk * 0.84 + effMag * 0.56 + 6) * ambushBonus * (doubleHit > 1 ? 1.65 : 1.0);
          return { e, ...this.calcPhysDamage(ally, e, rawP) };
        });
        const anyCrit = perEnemy.some(x => x.isCrit);
        const useSonic = doubleHit > 1 || anyCrit;
        const moveType = useSonic ? "whip_sonic" : "whip_boomerang";
        ally.action = useSonic ? "skill" : "attack";
        ally.actionTimer = useSonic ? 86 : 56;
        const hitWeights = useSonic ? [0.12, 0.14, 0.14, 0.16, 0.20, 0.24] : [0.44, 0.56];
        startFighterMove(ally, target, moveType, {
          onShake: (ms, hs) => {
            this.shakeMs = Math.max(this.shakeMs, ms);
            if (hs) this.hitStopFrames = Math.max(this.hitStopFrames, hs);
          },
          onHit: (hitIdx) => {
            const w = hitWeights[hitIdx];
            if (!w) return;
            const isFin = hitIdx === hitWeights.length - 1;
            for (const item of perEnemy) {
              if (!item.e.alive) continue;
              const d = Math.max(1, Math.round(item.dmg * w));
              this.applyNormalAttackDamage(
                ally, item.e, d, "whip_seal",
                isFin ? "#ffd76a" : "#9b64e8",
                { skipSlash: true, isCrit: isFin && item.isCrit, popupOffsetY: (hitIdx % 3) * 18 }
              );
            }
          },
        });
        this.spawnPopup(ally.x, ally.y - 68, useSonic ? "音速屠戮・陰陽符印陣！" : "迴力鏢抽擊・刺客連抽！", useSonic ? "#ffd76a" : "#b87cff");
        this.state.logLine = useSonic
          ? `【${ally.name}】靈鞭式神共鳴施展【音速屠戮・陰陽符印陣】，紫電符光連環橫掃敵列！`
          : `【${ally.name}】揮舞陰陽長鞭施展【迴力鏢抽擊 → 刺客連抽】橫掃敵陣！`;
        this.renderHUD();
        setTimeout(() => this.finishStep(), useSonic ? 1480 : 960);
        return;
      } else if (job.rangeType === "pierce_line") {
        const isFront = ally.row === "front";
        const backE = isFront
          ? (livingEnemies.find(e => e.row === "back" && e.uid !== target.uid) || livingEnemies.find(e => e.isCaptain && e.uid !== target.uid))
          : null;
        const hitList = backE ? [target, backE] : [target];
        const perEnemy = hitList.map(e => ({
          e,
          ...this.calcPhysDamage(
            ally, e,
            (isFront ? (effAtk * 1.12 + 8) : (effAtk * 1.05 + 7)) * ambushBonus,
            { armorIgnore: isFront ? (job.armorIgnore || 0.35) : 0.25 }
          ),
        }));
        const anyCrit = perEnemy.some(x => x.isCrit);
        const moveType = anyCrit ? "mai_natsume_gekka" : "mai_natsume_suzaku";
        ally.action = anyCrit ? "skill" : "attack";
        ally.actionTimer = anyCrit ? 86 : 56;
        const hitWeights = anyCrit ? [0.18, 0.22, 0.26, 0.34] : [0.28, 0.30, 0.42];
        startFighterMove(ally, target, moveType, {
          onShake: (ms, hs) => {
            this.shakeMs = Math.max(this.shakeMs, ms);
            if (hs) this.hitStopFrames = Math.max(this.hitStopFrames, hs);
          },
          onHit: (hitIdx) => {
            const w = hitWeights[hitIdx];
            if (!w) return;
            const isFin = hitIdx === hitWeights.length - 1;
            for (const item of perEnemy) {
              if (!item.e.alive) continue;
              const d = Math.max(1, Math.round(item.dmg * w));
              this.applyNormalAttackDamage(
                ally, item.e, d, "thrust_spear",
                isFin ? "#ffd76a" : "#ff4d5a",
                { skipSlash: true, isCrit: isFin && item.isCrit, popupOffsetY: (hitIdx % 3) * 18 }
              );
            }
          },
        });
        this.spawnPopup(ally.x, ally.y - 68, anyCrit ? "月華紅蓮・穿龍投槍！" : "朱雀連突刺！", anyCrit ? "#ffd76a" : "#ff4d5a");
        this.state.logLine = anyCrit
          ? `【${ally.name}】施展【月華紅蓮・穿龍投槍】貫穿【${hitList.map(x => x.shortName).join("＋")}】！`
          : `【${ally.name}】施展【朱雀連突刺】破防貫穿【${hitList.map(x => x.shortName).join("＋")}】！`;
        this.renderHUD();
        setTimeout(() => this.finishStep(), anyCrit ? 1480 : 960);
        return;
      } else if (job.rangeType === "snipe_any") {
        const backBonus = target.row === "back" ? (1 + (job.backRowBonus || 0.12)) : 1.0;
        const { dmg, isCrit } = this.calcPhysDamage(ally, target, (effAtk * 1.18 + 9) * backBonus * ambushBonus);
        const moveType = isCrit ? "mina_taiyou" : "mina_yumi";
        ally.action = isCrit ? "skill" : "attack";
        ally.actionTimer = isCrit ? 86 : 56;
        const hitWeights = isCrit ? [0.14, 0.16, 0.18, 0.22, 0.30] : [0.42, 0.58];
        startFighterMove(ally, target, moveType, {
          onShake: (ms, hs) => {
            this.shakeMs = Math.max(this.shakeMs, ms);
            if (hs) this.hitStopFrames = Math.max(this.hitStopFrames, hs);
          },
          onHit: (hitIdx) => {
            const w = hitWeights[hitIdx];
            if (!w || !target.alive) return;
            const isFin = hitIdx === hitWeights.length - 1;
            const d = Math.max(1, Math.round(dmg * w));
            this.applyNormalAttackDamage(
              ally, target, d, "arrow_shot",
              isFin ? "#ffd76a" : "#45c97a",
              { skipSlash: true, isCrit: isFin && isCrit, popupOffsetY: (hitIdx % 3) * 18 }
            );
          },
        });
        this.spawnPopup(ally.x, ally.y - 68, isCrit ? "無慈悲な太陽！" : "地弓心・天弓心！", isCrit ? "#ffd76a" : "#45c97a");
        this.state.logLine = isCrit
          ? `【${ally.name}】躍空施展【無慈悲な太陽】直狙【${target.name}】，貫穿造成 ${dmg} 點會心重創！`
          : `【${ally.name}】施展【地弓心 → 天弓心】遠程狙擊【${target.name}】，造成 ${dmg} 點傷害！`;
        this.renderHUD();
        setTimeout(() => this.finishStep(), isCrit ? 1480 : 960);
        return;
      } else if (job.armorBreak) {
        const { dmg, isCrit } = this.calcPhysDamage(ally, target, (effAtk * 1.34 + 10) * ambushBonus);
        const moveType = isCrit ? "chang_bousou" : "chang_kaiten";
        ally.action = isCrit ? "skill" : "attack";
        ally.actionTimer = isCrit ? 86 : 56;
        const hitWeights = isCrit ? [0.16, 0.16, 0.18, 0.22, 0.28] : [0.26, 0.28, 0.46];
        startFighterMove(ally, target, moveType, {
          onShake: (ms, hs) => {
            this.shakeMs = Math.max(this.shakeMs, ms);
            if (hs) this.hitStopFrames = Math.max(this.hitStopFrames, hs);
          },
          onHit: (hitIdx) => {
            const w = hitWeights[hitIdx];
            if (!w || !target.alive) return;
            const isFin = hitIdx === hitWeights.length - 1;
            const d = Math.max(1, Math.round(dmg * w));
            this.applyNormalAttackDamage(
              ally, target, d, "hammer_slam",
              isFin ? "#ffd76a" : "#e88a24",
              { skipSlash: true, isCrit: isFin && isCrit, popupOffsetY: (hitIdx % 3) * 18 }
            );
            if (isFin && target.alive) this.applyDefBreak(target, 1);
          },
        });
        this.spawnPopup(ally.x, ally.y - 68, isCrit ? "鐵球大暴走！" : "鐵球大迴轉・粉碎擊！", isCrit ? "#ffd76a" : "#e88a24");
        this.state.logLine = isCrit
          ? `【${ally.name}】施展【鐵球大暴走】裂地猛砸【${target.name}】，造成 ${dmg} 點碎甲暴擊並削弱防禦！`
          : `【${ally.name}】施展【鐵球大迴轉 → 鐵球粉碎擊】重擊【${target.name}】，造成 ${dmg} 點重傷並削弱防禦！`;
        this.renderHUD();
        setTimeout(() => this.finishStep(), isCrit ? 1480 : 960);
        return;
      } else {
        const { dmg, isCrit } = this.calcPhysDamage(ally, target, (effAtk * 1.25 + 9) * ambushBonus);
        const doFollow = Math.random() < (job.followUpChance || 0.20);
        const useTenha = isCrit || doFollow;
        const moveType = useTenha ? "haohmaru_tenha" : "haohmaru_combo";
        ally.action = useTenha ? "skill" : "attack";
        ally.actionTimer = useTenha ? 86 : 56;
        let followTarget = null;
        let followRoll = null;
        if (doFollow) {
          const livingNow = this.state.enemies.filter(e => e.alive);
          followTarget = livingNow.find(e => e.uid !== target.uid && e.row === "front") || (target.alive ? target : livingNow[0]);
          if (followTarget) followRoll = this.calcPhysDamage(ally, followTarget, (effAtk * 0.72 + 5) * ambushBonus);
        }
        const hitWeights = useTenha ? [0.16, 0.18, 0.18, 0.20, 0.28] : [0.42, 0.58];
        startFighterMove(ally, target, moveType, {
          onShake: (ms, hs) => {
            this.shakeMs = Math.max(this.shakeMs, ms);
            if (hs) this.hitStopFrames = Math.max(this.hitStopFrames, hs);
          },
          onHit: (hitIdx) => {
            const w = hitWeights[hitIdx];
            if (!w) return;
            const isFin = hitIdx === hitWeights.length - 1;
            if (target.alive) {
              const d = Math.max(1, Math.round(dmg * w));
              this.applyNormalAttackDamage(
                ally, target, d, "slash_sword",
                isFin ? "#ffd76a" : "#e85d38",
                { skipSlash: true, isCrit: isFin && isCrit, popupOffsetY: (hitIdx % 3) * 18 }
              );
            }
            if (isFin && followTarget && followTarget.alive && followRoll) {
              this.applyNormalAttackDamage(
                ally, followTarget, followRoll.dmg, "slash_sword", "#ffd76a",
                { skipSlash: true, isCrit: followRoll.isCrit, popupOffsetY: 36 }
              );
              this.spawnPopup(ally.x, ally.y - 86, "劍氣追擊！", "#ffd76a");
            }
          },
        });
        this.spawnPopup(ally.x, ally.y - 68, useTenha ? "天霸封神斬！" : "旋風裂斬・弧月斬！", useTenha ? "#ffd76a" : "#ff8c24");
        const followTxt = (followTarget && followRoll)
          ? `，並觸發【劍氣追擊】對【${followTarget.shortName}】再斬 ${followRoll.dmg} 點！`
          : "！";
        this.state.logLine = useTenha
          ? `【${ally.name}】爆發【天霸封神斬】連環劈向【${target.name}】，造成 ${dmg} 點傷害${followTxt}`
          : `【${ally.name}】使出【旋風裂斬 → 弧月斬】斬向【${target.name}】，造成 ${dmg} 點傷害！`;
        this.renderHUD();
        setTimeout(() => this.finishStep(), useTenha ? 1480 : 960);
        return;
      }
      setTimeout(() => this.finishStep(), 620);
      return;
    }

    if (cmd === "skill") {
      if (ally.mp < 6) {
        this.state.logLine = `【${ally.name}】技力不足（需 6）！`;
        this.renderHUD();
        return;
      }
      this.state.busy = true;
      ally.mp -= 6;
      ally.action = "skill";
      ally.actionTimer = 30;
      const dmg = Math.max(15, Math.round((ally.mag * 1.4 + 14) * ambushBonus));
      this.applyDamageToEnemy(target, dmg, "skill");
      this.state.logLine = `【${ally.name}】施展屬性秘術轟擊【${target.name}】，造成 ${dmg} 點傷害！`;
      setTimeout(() => this.finishStep(), 620);
      return;
    }

    if (cmd === "ougi") {
      const list = ally.member.ougis || [];
      const idx = Math.min(Math.max(0, ally.selectedOugiIdx || 0), Math.max(0, list.length - 1));
      const rawOugi = list[idx] || createPersonalOugi(ally.member);
      if (!ally.member.ougis?.length) ally.member.ougis = [rawOugi];
      this.executeOugi(ally, rawOugi, target);
      return;
    }
  }

  executeOugi(ally, rawOugi, target) {
    const ougi = getOugiDetailInfo(rawOugi);
    const livingEnemies = this.state.enemies.filter(e => e.alive);
    const ambushBonus = (this.state.isAmbush && this.state.round === 1) ? 1.25 : 1.0;
    if (ally.mp < ougi.mpCost) {
      this.state.logLine = `【${ally.name}】技力不足（發動奧義需技力 ${ougi.mpCost}）！`;
      this.renderHUD();
      return;
    }
    this.state.busy = true;
    ally.facingAway = false;
    ally.mp -= ougi.mpCost;
    ally.member.health = (ally.member.health ?? 100) <= 0 ? 0 : Math.max(1, (ally.member.health ?? 100) - ougi.healthCost);
    this.spawnPopup(ally.x, ally.y - 72, `奧義！健康-${ougi.healthCost}`, "#c53a28");

    this.playOugiCutIn(ally, ougi.name, () => {
      ally.action = "skill";
      const isOniChoiOugi = ally.job === "onigashira";
      const fighterOugiMove = getOugiFighterMove(ally.job);
      const isSpecialBodyOugi = isOniChoiOugi || Boolean(fighterOugiMove);
      ally.actionTimer = isSpecialBodyOugi ? 86 : 38;
      if (isOniChoiOugi) {
        const ougiTarget = target || livingEnemies[0];
        startChoiMove(ally, ougiTarget, "choi_tatsumaki", {
          onShake: (ms, hs) => {
            this.shakeMs = Math.max(this.shakeMs, ms);
            if (hs) this.hitStopFrames = Math.max(this.hitStopFrames, hs);
          },
        });
      } else if (fighterOugiMove) {
        const ougiTarget = target || livingEnemies[0];
        startFighterMove(ally, ougiTarget, fighterOugiMove, {
          onShake: (ms, hs) => {
            this.shakeMs = Math.max(this.shakeMs, ms);
            if (hs) this.hitStopFrames = Math.max(this.hitStopFrames, hs);
          },
        });
      } else {
        this.startAllyMotion(ally, target, this.getClassMotionType(ally.job), 34);
      }
      const effAtk = this.getEffStat(ally, "atk");
      const effMag = this.getEffStat(ally, "mag");
      const fxType = this.getClassVfxType(ally.job);
      const hits = Math.max(1, ougi.hits || 1);

      const applyExtraOnHit = (e, dealtDmg) => {
        if (ougi.armorBreakLayers && e.alive) this.applyDefBreak(e, ougi.armorBreakLayers);
        if (ougi.burnChance && e.alive && Math.random() < ougi.burnChance) this.applyStatus(e, "burn");
        if (ougi.confuseChance && e.alive && Math.random() < ougi.confuseChance) this.applyStatus(e, "confuse");
        if (ougi.sealOrConfuseChance && e.alive && Math.random() < ougi.sealOrConfuseChance) {
          this.applyStatus(e, Math.random() < 0.5 ? "seal" : "confuse");
        }
        if (ougi.lifesteal && dealtDmg > 0 && ally.alive) {
          const heal = Math.max(8, Math.round(dealtDmg * ougi.lifesteal));
          ally.hp = Math.min(ally.maxHp, ally.hp + heal);
          this.spawnPopup(ally.x, ally.y - 52, `吸血 +${heal}`, "#2f8f5b");
        }
      };

      const applyPartyOugiBuffs = () => {
        const liveAllies = this.state.allies.filter(x => x.alive);
        if (ougi.partyDefBuff) {
          for (const a of liveAllies) {
            a.buffs = a.buffs || { atk: 0, def: 0, spd: 0 };
            a.buffs.def = Math.min(3, (a.buffs.def || 0) + 1);
            this.spawnPopup(a.x, a.y - 50, "龍槍護陣・防↑", "#d9a944");
          }
        }
        if (ougi.partySpdBuff) {
          for (const a of liveAllies) {
            a.buffs = a.buffs || { atk: 0, def: 0, spd: 0 };
            a.buffs.spd = Math.min(3, (a.buffs.spd || 0) + 1);
            this.spawnPopup(a.x, a.y - 50, "花神疾舞・速↑", "#e07aa0");
          }
        }
        if (ougi.partyAtkDefBuff) {
          for (const a of liveAllies) {
            a.buffs = a.buffs || { atk: 0, def: 0, spd: 0 };
            a.buffs.atk = Math.min(3, (a.buffs.atk || 0) + 1);
            a.buffs.def = Math.min(3, (a.buffs.def || 0) + 1);
            this.spawnClassVfx("kagura_halo", a.x, a.y - 20, a.x, a.y - 20, { big: true });
          }
        }
      };

      if (ougi.targetType === "heal_all") {
        const healVal = Math.round(68 + effMag * 1.45);
        for (const a of this.state.allies.filter(x => x.alive)) {
          a.hp = Math.min(a.maxHp, a.hp + healVal);
          this.clearStatuses(a);
          this.spawnPopup(a.x, a.y - 46, `+${healVal} 天女祈福・攻防↑`, "#2f8f5b");
        }
        applyPartyOugiBuffs();
        this.state.logLine = `【秘傳奧義】${ally.name} 施展【${ougi.name}】，全隊大幅回復、淨化異常並獲得攻防祝舞強化！`;
      } else if (ougi.targetType === "aoe_all") {
        const useFx = ally.job === "archer" ? "arrow_rain" : fxType;
        for (let h = 0; h < hits; h++) {
          livingEnemies.forEach((e, idx) => {
            if (!e.alive) return;
            const rawP = ((effAtk * 0.92 + effMag * 1.15 + 18) * (ougi.powerMult / 2.2) / hits) * ambushBonus;
            const { dmg, isCrit } = this.calcPhysDamage(ally, e, rawP, { armorIgnore: ougi.armorIgnore, guaranteedCrit: ougi.guaranteedCrit, minDmg: 14 });
            this.spawnClassVfx(useFx, ally.x, ally.y - 28, e.x, e.y - 24, { delay: h * 8 + idx * 3, big: true, isCrit });
            this.applyDamageToEnemy(e, dmg, "ougi", "#e0b34c", { skipSlash: true, isCrit, popupOffsetY: h * 20 });
            if (h === hits - 1) applyExtraOnHit(e, dmg);
          });
        }
        applyPartyOugiBuffs();
        this.state.logLine = `【秘傳奧義】${ally.name} 爆發【${ougi.name}】，轟碎敵方全體！`;
      } else if (ougi.targetType === "sweep_row") {
        const frontE = this.state.enemies.filter(e => e.alive && e.row === "front");
        const rowE = frontE.length ? frontE : this.state.enemies.filter(e => e.alive);
        for (let h = 0; h < hits; h++) {
          rowE.forEach((e, idx) => {
            if (!e.alive) return;
            const rawP = ((effAtk * 1.05 + effMag * 0.72 + 16) * (ougi.powerMult / 2.2) / hits) * ambushBonus;
            const { dmg, isCrit } = this.calcPhysDamage(ally, e, rawP, { armorIgnore: ougi.armorIgnore, guaranteedCrit: ougi.guaranteedCrit, minDmg: 14 });
            this.spawnClassVfx(fxType, ally.x, ally.y - 26, e.x, e.y - 24, { delay: h * 8 + idx * 3, big: true, wide: idx === 0, isCrit });
            this.applyDamageToEnemy(e, dmg, "ougi", "#e0b34c", { skipSlash: true, isCrit, popupOffsetY: h * 20 });
            if (h === hits - 1) applyExtraOnHit(e, dmg);
          });
        }
        applyPartyOugiBuffs();
        this.state.logLine = `【秘傳奧義】${ally.name} 爆發【${ougi.name}】，${hits > 1 ? hits + " 連" : ""}橫掃敵方前列！`;
      } else if (ougi.targetType === "pierce_line") {
        const backE = livingEnemies.find(e => e.row === "back" && e.uid !== target.uid) || livingEnemies.find(e => e.isCaptain && e.uid !== target.uid);
        const list = backE ? [target, backE] : [target];
        const farT = list[list.length - 1];
        this.spawnClassVfx("thrust_spear", ally.x + 16, ally.y - 24, farT.x + 32, farT.y - 24, { big: true, isCrit: true });
        for (const e of list) {
          const rawP = (effAtk * 1.48 + effMag * 0.92 + 18) * (ougi.powerMult / 2.6) * ambushBonus;
          const { dmg, isCrit } = this.calcPhysDamage(ally, e, rawP, { armorIgnore: ougi.armorIgnore || 0.5, guaranteedCrit: ougi.guaranteedCrit, minDmg: 22 });
          this.applyDamageToEnemy(e, dmg, "ougi", "#e0b34c", { skipSlash: true, isCrit });
          applyExtraOnHit(e, dmg);
        }
        applyPartyOugiBuffs();
        this.state.logLine = `【秘傳奧義】${ally.name} 爆發【${ougi.name}】，破防貫穿敵方前後防線！`;
      } else {
        let totalDmg = 0;
        for (let h = 0; h < hits; h++) {
          if (!target.alive) break;
          const rawP = ((effAtk * 1.55 + effMag * 1.05 + 22) * (ougi.powerMult / 2.8) / hits) * ambushBonus;
          const { dmg, isCrit } = this.calcPhysDamage(ally, target, rawP, { armorIgnore: ougi.armorIgnore, guaranteedCrit: ougi.guaranteedCrit, minDmg: 16 });
          totalDmg += dmg;
          this.spawnClassVfx(fxType, ally.x, ally.y - 26, target.x, target.y - 24, { delay: h * 6, big: true, isCrit, hitIdx: h });
          this.applyDamageToEnemy(target, dmg, "ougi", "#e0b34c", { skipSlash: true, isCrit, popupOffsetY: h * 20 });
        }
        applyExtraOnHit(target, totalDmg);
        applyPartyOugiBuffs();
        this.state.logLine = `【秘傳奧義】${ally.name} 爆發【${ougi.name}】，${hits > 1 ? hits + " 連擊" : ""}重創【${target.name}】共造成 ${totalDmg} 點傷害！`;
      }
      setTimeout(() => this.finishStep(), isSpecialBodyOugi ? 1480 : 760);
    });
  }

    playOugiCutIn(ally, ougiName, onImpact) {
    const ov = document.getElementById("ougi-cutin-overlay");
    if (!ov) { onImpact(); return; }
    const tribe = ally.member.style === "style1" ? "蠻族" : "靈族";
    const spriteEl = document.getElementById("ougi-cutin-sprite");
    const nameEl = document.getElementById("ougi-cutin-name");
    const subEl = document.getElementById("ougi-cutin-sub");
    if (spriteEl) spriteEl.src = memberSlimeSrc(ally.member, `assets/slime_v8_rig/${ally.member.style}/views/front_34/composed_256.png`);
    if (nameEl) nameEl.textContent = ougiName;
    if (subEl) subEl.textContent = `${tribe}・${ally.name} 燃燒魂火發動專屬奧義！`;
    ov.classList.remove("hidden", "fade-out");
    ov.classList.add("active");
    setTimeout(() => {
      ov.classList.add("fade-out");
      setTimeout(() => {
        ov.classList.add("hidden");
        ov.classList.remove("active", "fade-out");
        onImpact();
      }, 240);
    }, 820);
  }

  // 原作：敵大將「雜魚仍在且體力 ≤ 1/4」或「只剩大將且體力 ≤ 1/2」時，1/2 機率攜帶全部戰利品逃走。
  // 頭目（鬼神）不會逃走。
  checkCaptainFlee() {
    const st = this.state;
    if (!st || st.phase !== "active" || st.isBoss) return false;
    const cap = st.enemies.find(e => e.isCaptain && e.alive);
    if (!cap || cap.fleeing) return false;
    const others = st.enemies.some(e => e.alive && !e.isCaptain);
    const ratio = cap.hp / Math.max(1, cap.maxHp);
    const threshold = others ? 0.25 : 0.5;
    const key = others ? "withEscorts" : "alone";
    cap.fleeRolled = cap.fleeRolled || {};
    if (ratio > threshold) {
      // 體力回到門檻之上（例如被治療）則重新計算
      cap.fleeRolled[key] = false;
      return false;
    }
    if (cap.fleeRolled[key]) return false;
    cap.fleeRolled[key] = true;
    if (Math.random() >= 0.5) return false;
    cap.fleeing = true;
    cap.facingAway = true;
    st.enemies.forEach(e => { if (e.alive && !e.isCaptain) { e.fleeing = true; e.facingAway = true; } });
    st.logLine = "【大將】見情勢不利，轉身朝右逃走，並帶走了全部轉盤戰利品……";
    this.banner = { text: "大將逃跑了！錯失轉盤秘寶！", color: "#8a2b24", timer: 90 };
    this.renderHUD();
    setTimeout(() => this.finishBattle("boss_fled"), 1050);
    return true;
  }

  // ── 初啼恩賜（只屬於交神所生的那一代） ──
  blessingOf(ally) {
    return memberBlessing(ally?.member);
  }

  blessingDamageMult(ally, enemy) {
    const b = this.blessingOf(ally);
    if (!b || !enemy) return 1;
    if (b.kind === "captain" && enemy.isCaptain) return BLESSING_TUNING.captainMult;
    if (b.kind === "boss" && this.state?.isBoss) return BLESSING_TUNING.bossMult;
    return 1;
  }

  /** 普攻命中後：朱雀附加炎、窮奇附加混亂、饕餮吸取體力 */
  applyNormalAttackDamage(ally, enemy, dmg, vfxType, customColor = null, opts = {}) {
    const before = enemy?.hp ?? 0;
    const res = this.applyDamageToEnemy(enemy, dmg, vfxType, customColor, opts);
    const b = this.blessingOf(ally);
    if (!b || !enemy || !ally?.alive) return res;
    const dealt = Math.max(0, before - enemy.hp);
    if (dealt <= 0) return res;
    if (b.kind === "burn" && enemy.alive && Math.random() < BLESSING_TUNING.burnChance) {
      this.applyStatus(enemy, "burn");
      this.state.logLine = `【${b.name}】${ally.name} 的一擊燃起烈焰，【${enemy.shortName || enemy.name}】陷入【炎】！`;
    } else if (b.kind === "confuse" && enemy.alive && Math.random() < BLESSING_TUNING.confuseChance) {
      this.applyStatus(enemy, "confuse");
      this.state.logLine = `【${b.name}】${ally.name} 的一擊攪亂心神，【${enemy.shortName || enemy.name}】陷入【混亂】！`;
    } else if (b.kind === "drain" && ally.hp < ally.maxHp) {
      const heal = Math.min(ally.maxHp - ally.hp, Math.max(1, Math.round(dealt * BLESSING_TUNING.drainRatio)));
      ally.hp += heal;
      this.spawnPopup(ally.x, ally.y - 70, `${b.name} +${heal}`, "#3fae6a");
    }
    return res;
  }

  applyDamageToEnemy(enemy, dmg, vfxType, customColor = null, opts = {}) {
    const wasAlive = enemy.alive;
    // 特注武具附加能力：對敵大將小特效、攻擊時附加毒／混亂（受咒時不生效）
    const atkActor = this.getActiveActor();
    if (atkActor?.side === "ally" && atkActor.ref?.member && enemy.alive) {
      const habs = getMemberHeirloomAbilities(atkActor.ref.member, this.state?.customItems);
      if (enemy.isCaptain && habs.some(x => x.kind === "captain")) {
        const bonus = habs.filter(x => x.kind === "captain").reduce((s, x) => s + x.value, 0);
        dmg = Math.round(dmg * (1 + bonus));
      }
      this._heirloomOnHit = habs.filter(x => x.kind === "onHit");
    } else {
      this._heirloomOnHit = null;
    }
    enemy.facingAway = false;
    {
      const act = this.getActiveActor();
      if (act && act.side === "ally" && act.ref) {
        const mult = this.blessingDamageMult(act.ref, enemy);
        if (mult !== 1) dmg = Math.max(1, Math.round(dmg * mult));
      }
    }
    enemy.hp = Math.max(0, enemy.hp - dmg);
    enemy.action = "hit";
    enemy.actionTimer = 24;
    if (enemy.hp <= 0) {
      enemy.alive = false;
      if (wasAlive) {
        const act = this.getActiveActor();
        if (act && act.side === "ally" && act.ref) {
          act.ref.kills = (act.ref.kills || 0) + 1;
        }
      }
    }
    this.hitStopFrames = vfxType === "ougi" || vfxType === "combo" || opts.isCrit ? 3 : 2;
    this.shakeMs = Math.max(this.shakeMs, vfxType === "ougi" || vfxType === "combo" ? 280 : (opts.isCrit ? 200 : 140));
    if (!opts.skipSlash) {
      this.spawnInkSlash(enemy.x, enemy.y - 24, vfxType, customColor);
    }
    if (enemy.alive && this._heirloomOnHit?.length) {
      for (const ab of this._heirloomOnHit) {
        if (Math.random() < ab.chance) this.applyStatus(enemy, ab.statusId);
      }
    }
    this._heirloomOnHit = null;
    if (enemy.alive && enemy.isCaptain) this.checkCaptainFlee();
    if (!enemy.alive && !enemy.isCaptain) this.checkCaptainFlee(); // 雜魚全滅後，落單大將改用 1/2 門檻
    const label = opts.isCrit ? `會心 -${dmg}!` : `-${dmg}`;
    const py = enemy.y - 68 - (opts.popupOffsetY || 0);
    this.spawnPopup(enemy.x, py, label, customColor || (vfxType === "ougi" || opts.isCrit ? "#d4a028" : "#b82c22"));
    this.renderHUD();
  }

  /** 敵人身上的異常回合結算：逐回合消退（混亂改走 resolveConfusionAction 共用規則，不在此跳過回合） */
  tickEnemyStatuses(enemy) {
    if (!enemy?.statuses?.length) return { died: false };
    const next = [];
    for (const st of enemy.statuses) {
      st.turns -= 1;
      if (st.turns > 0) next.push(st);
    }
    enemy.statuses = next;
    if (enemy.hp <= 0 && enemy.alive) {
      enemy.alive = false;
      enemy.action = "hit";
      return { died: true };
    }
    return { died: false };
  }

  getEnemySpecialSkill(enemy) {
    const tier = Math.max(1, this.state?.dungeon?.tier || 1);
    const el = enemy.element || "無";
    const lin = String(enemy.spriteDef?.lineage || enemy.spriteDef?.id || "");
    const pool = [];

    // 依系譜／屬性配置原作風格異常術與全體妖術
    if (/lantern|fox|onmyo|spirit|scarab/.test(lin) || el === "風") {
      pool.push({ name: "封術鬼咒", statusId: "seal", chance: 0.65, aoe: false, dmgMult: 0.68, color: "#4b5563" });
      pool.push({ name: "常夜幻霧", statusId: "confuse", chance: 0.55, aoe: false, dmgMult: 0.60, color: "#d97706" });
    }
    if (/naga|serpent|spider|slime|frog|spriggan/.test(lin) || el === "水") {
      pool.push({
        name: tier >= 4 || enemy.isBossUnit ? "美津劇毒霧" : "蛇麻毒霧",
        statusId: tier >= 4 || enemy.isBossUnit ? "venom" : "poison",
        chance: 0.68, aoe: enemy.isBossUnit || enemy.backType, dmgMult: 0.58, color: "#7b3fa0",
      });
    }
    if (/gorgon|draugr|bronze|mummy|golem/.test(lin) || el === "土") {
      pool.push({ name: "縛魂麻痺咒", statusId: "stun", chance: 0.50, aoe: false, dmgMult: 0.65, color: "#2563eb" });
      pool.push({ name: "封魔咒印", statusId: "seal", chance: 0.62, aoe: false, dmgMult: 0.65, color: "#4b5563" });
    }
    if (el === "火" || enemy.isBossUnit) {
      pool.push({ name: "業火妖嵐", statusId: "burn", chance: 0.55, aoe: true, dmgMult: 0.68, color: "#dc2626" });
    }
    if (!pool.length) {
      pool.push(
        { name: "毒瘴妖擊", statusId: "poison", chance: 0.55, aoe: false, dmgMult: 0.72, color: "#7b3fa0" },
        { name: "封術妖言", statusId: "seal", chance: 0.55, aoe: false, dmgMult: 0.68, color: "#4b5563" }
      );
    }
    return pool[Math.floor(Math.random() * pool.length)];
  }

  // ── 混亂（原作規則，敵我共用）──
  // 原作：混亂者會「同士討ち」（俺屍2 攻略Wiki ボス攻略・伏丸：「混乱させ同士討ち狙いという手もある」），
  // 也可能打到自己（電撃PlayStation 初代一人旅：「混乱なんて、自分で自分に数百ダメージ」），且受傷不會解除混亂。
  // 每回合是否失控的機率原作沒有公開數據；本作沿用既有的 50%，失控時從場上所有存活單位（含自己）隨機挑一個攻擊。
  resolveConfusionAction(unit, side) {
    const lostControl = Math.random() < 0.5;
    if (!lostControl) return false; // 這次沒有失控：照原本的行動繼續
    const pool = [...this.state.allies, ...this.state.enemies].filter(u => u.alive);
    const target = pool[Math.floor(Math.random() * pool.length)] || unit;
    const atk = side === "ally" ? this.getEffStat(unit, "atk") : unit.atk;
    const dmg = Math.max(5, Math.round(atk * 0.85));
    unit.action = "attack";
    unit.actionTimer = 24;
    const tName = target.shortName || target.name;
    if (target.side === "enemy" || this.state.enemies.includes(target)) {
      this.applyDamageToEnemy(target, dmg, "slash", "#d97706");
    } else {
      target.hp = Math.max(0, target.hp - dmg);
      target.action = "hit";
      target.actionTimer = 22;
      this.spawnPopup(target.x, target.y - 52, `-${dmg}`, "#d97706");
      if (target.hp <= 0) {
        target.alive = false;
        target.chanting = null;
        target.action = "ko_defeated";
        target.actionTimer = 99999;
        if (!target.koHandled) {
          target.koHandled = true;
          applyBattleKO(target.member);
            if (this.state.isBoss && DUNGEON_KISHIN_MAP[this.state.dungeon?.id] && !this.state.dungeon?.isHyakki && !this.state.dungeon?.isPrincessRescue && target.member) markKishinDowned(target.member, { dungeonId: this.state.dungeon?.id, kishinName: DUNGEON_KISHIN_MAP[this.state.dungeon?.id]?.kishinName || this.state.dungeon?.bossName || "鬼神" }, this.state.customItems);
          this.spawnPopup(target.x, target.y - 78, "倒地！健康 -45", "#a31818");
        }
      }
    }
    const who = unit.shortName || unit.name;
    this.state.logLine = target === unit
      ? `【混亂】${who} 神智錯亂，竟朝自己出手，受到 ${dmg} 點傷害！`
      : `【混亂】${who} 神智錯亂，敵我不分地攻向【${tName}】，造成 ${dmg} 點傷害！`;
    this.renderHUD();
    setTimeout(() => this.finishStep(), 580);
    return true;
  }

  runEnemyTurn(enemy) {
    enemy.facingAway = false;
    const wasConfused = this.hasStatus(enemy, "confuse");
    const est = this.tickEnemyStatuses(enemy);
    if (est.died) {
      this.renderHUD();
      setTimeout(() => this.finishStep(), 420);
      return;
    }
    const livingAllies = this.state.allies.filter(a => a.alive);
    if (!livingAllies.length) {
      this.finishBattle("defeat");
      return;
    }

    // 混亂：與我方相同的原作規則（敵我不分地出手）
    if (wasConfused && this.resolveConfusionAction(enemy, "enemy")) {
      return;
    }

    if ((enemy.statusSkillCooldown || 0) > 0) enemy.statusSkillCooldown -= 1;

    const tier = Math.max(1, this.state?.dungeon?.tier || 1);
    const enemyEffAtk = this.getEffStat(enemy, "atk");

    // 頭目／魔神專屬戰術 AI（自我強化、三形態覺醒、鎖定當主、高防鐵壁與全體妖術）
    if (enemy.isBossUnit && !this.hasStatus(enemy, "seal")) {
      const livingEnemies = this.state.enemies.filter(e => e.alive);
      const bossAct = chooseBossAiAction(enemy, {
        allies: livingAllies,
        enemies: livingEnemies,
        round: this.state.round || 1,
        tier,
        bossStaging: this.state.bossStaging,
      });
      if (bossAct.kind === "buff") {
        enemy.statusSkillCooldown = bossAct.cooldown ?? 1;
        enemy.action = "attack";
        enemy.actionTimer = 26;
        const bTargets = bossAct.targetAllEnemies ? livingEnemies : [enemy];
        for (const bt of bTargets) {
          bt.buffs = bt.buffs || { atk: 0, def: 0, spd: 0 };
          for (const st of (bossAct.stats || ["atk"])) {
            bt.buffs[st] = Math.min(3, (bt.buffs[st] || 0) + (bossAct.layers || 1));
          }
          this.spawnPopup(bt.x, bt.y - 54, bossAct.name, bossAct.color || "#7b3fa0");
        }
        if (bossAct.phaseBanner) {
          this.banner = { text: bossAct.phaseBanner, color: bossAct.color || "#9b1c1c", timer: 110 };
          this.shakeMs = 220;
        }
        this.state.logLine = bossAct.phaseBanner || `【${enemy.name}】施展【${bossAct.name}】，戰力大幅強化！`;
        this.renderHUD();
        setTimeout(() => this.finishStep(), 680);
        return;
      }
      if (bossAct.kind === "skill") {
        enemy.statusSkillCooldown = bossAct.cooldown ?? 1;
        enemy.action = "attack";
        enemy.actionTimer = 28;
        if (typeof this.tryTriggerDefensiveBlessing === "function" && this.tryTriggerDefensiveBlessing(enemy, bossAct)) {
          this.renderHUD();
          setTimeout(() => this.finishStep(), 720);
          return;
        }
        const targets = bossAct.aoe
          ? livingAllies
          : (() => {
              if (bossAct.targetLeader) {
                const leader = livingAllies.find(a => a.isLeader);
                if (leader) return [leader];
              }
              const frontAllies = livingAllies.filter(a => a.row === "front");
              const pool = frontAllies.length ? frontAllies : livingAllies;
              return [pool[Math.floor(Math.random() * pool.length)]];
            })();
        const affectedNames = [];
        let totalDmg = 0;
        for (const target of targets) {
          const effDef = this.getEffStat(target, "def");
          const raw = calcEnemyDamage(enemyEffAtk, effDef, {
            mult: bossAct.dmgMult ?? 1.0,
            isMagic: Boolean(bossAct.isMagic),
            armorIgnore: bossAct.armorIgnore ?? 0,
          });
          const dmg = target.guarding ? Math.max(3, Math.round(raw * 0.45)) : raw;
          target.hp = Math.max(0, target.hp - dmg);
          totalDmg += dmg;
          target.action = target.guarding ? "defend" : "hit";
          target.actionTimer = 22;
          this.spawnPopup(target.x, target.y - 46, `-${dmg}`, bossAct.color || "#dc2626");
          if (target.hp <= 0) {
            target.alive = false;
            target.chanting = null;
            target.action = "ko_defeated";
            target.actionTimer = 99999;
            if (!target.koHandled) {
              target.koHandled = true;
              applyBattleKO(target.member);
              if (this.state.isBoss && DUNGEON_KISHIN_MAP[this.state.dungeon?.id] && !this.state.dungeon?.isHyakki && !this.state.dungeon?.isPrincessRescue && target.member) markKishinDowned(target.member, { dungeonId: this.state.dungeon?.id, kishinName: DUNGEON_KISHIN_MAP[this.state.dungeon?.id]?.kishinName || this.state.dungeon?.bossName || "鬼神" }, this.state.customItems);
              this.spawnPopup(target.x, target.y - 78, "倒地！健康 -45", "#a31818");
            }
          } else if (bossAct.statusId && Math.random() < (bossAct.chance || 0.45)) {
            if (this.applyStatus(target, bossAct.statusId)) affectedNames.push(target.name);
          }
        }
        this.shakeMs = bossAct.aoe ? 190 : 140;
        const stName = STATUS_EFFECTS[bossAct.statusId]?.name || "異常";
        const infTxt = affectedNames.length ? `，${affectedNames.join("、")} 陷入【${stName}】！` : "！";
        this.state.logLine = `【${enemy.name}】施展【${bossAct.name}】${bossAct.aoe ? "席捲我方全體" : `重擊【${targets[0]?.name}】`}（共 ${totalDmg} 傷害）${infTxt}`;
        this.renderHUD();
        setTimeout(() => this.finishStep(), 660);
        return;
      }
    }

    // 一般敵人／護衛施展狀態異常攻擊／全體妖術（未遭封印、冷卻完畢）
    const specialProb = this.hasStatus(enemy, "seal") || (enemy.statusSkillCooldown || 0) > 0
      ? 0
      : (enemy.isBossUnit ? 0.30 : (enemy.backType ? 0.38 : (enemy.isCaptain ? 0.30 : (tier >= 2 ? 0.14 : 0.08))));

    if (specialProb > 0 && Math.random() < specialProb) {
      const skill = this.getEnemySpecialSkill(enemy);
      enemy.statusSkillCooldown = enemy.isBossUnit ? 1 : 2;
      enemy.action = "attack";
      enemy.actionTimer = 28;

      // 預留系統 2 神之加護防禦掛鉤：完全防禦敵全體術或狀態異常攻擊
      if (typeof this.tryTriggerDefensiveBlessing === "function" && this.tryTriggerDefensiveBlessing(enemy, skill)) {
        this.renderHUD();
        setTimeout(() => this.finishStep(), 720);
        return;
      }

      const targets = skill.aoe
        ? livingAllies
        : (() => {
            const frontAllies = livingAllies.filter(a => a.row === "front");
            const pool = frontAllies.length ? frontAllies : livingAllies;
            return [pool[Math.floor(Math.random() * pool.length)]];
          })();

      const affectedNames = [];
      let totalDmg = 0;
      for (const target of targets) {
        const effDef = this.getEffStat(target, "def");
        const raw = calcEnemyDamage(enemyEffAtk, effDef, { mult: Math.max(0.75, skill.dmgMult || 0.75), isMagic: true });
        const dmg = target.guarding ? Math.max(3, Math.round(raw * 0.45)) : raw;
        target.hp = Math.max(0, target.hp - dmg);
        totalDmg += dmg;
        target.action = target.guarding ? "defend" : "hit";
        target.actionTimer = 22;
        this.spawnPopup(target.x, target.y - 46, `-${dmg}`, skill.color);
        if (target.hp <= 0) {
          target.alive = false;
          target.chanting = null;
          target.action = "ko_defeated";
          target.actionTimer = 99999;
          if (!target.koHandled) {
            target.koHandled = true;
            applyBattleKO(target.member);
            if (this.state.isBoss && DUNGEON_KISHIN_MAP[this.state.dungeon?.id] && !this.state.dungeon?.isHyakki && !this.state.dungeon?.isPrincessRescue && target.member) markKishinDowned(target.member, { dungeonId: this.state.dungeon?.id, kishinName: DUNGEON_KISHIN_MAP[this.state.dungeon?.id]?.kishinName || this.state.dungeon?.bossName || "鬼神" }, this.state.customItems);
            this.spawnPopup(target.x, target.y - 78, "倒地！健康 -45", "#a31818");
          }
        } else if (skill.statusId && Math.random() < skill.chance) {
          if (this.applyStatus(target, skill.statusId)) {
            affectedNames.push(target.name);
          }
        }
      }
      this.shakeMs = skill.aoe ? 170 : 120;
      const stName = STATUS_EFFECTS[skill.statusId]?.name || "異常";
      const infTxt = affectedNames.length ? `，${affectedNames.join("、")} 陷入【${stName}】！` : "！";
      this.state.logLine = `【${enemy.name}】施展【${skill.name}】${skill.aoe ? "席捲我方全體" : `襲向【${targets[0]?.name}】`}（共 ${totalDmg} 傷害）${infTxt}`;
      this.renderHUD();
      setTimeout(() => this.finishStep(), 660);
      return;
    }

    // 敵人優先打前列（若前列全倒才打後列）
    const frontAllies = livingAllies.filter(a => a.row === "front");
    const targetPool = frontAllies.length ? frontAllies : livingAllies;
    const target = targetPool[Math.floor(Math.random() * targetPool.length)];
    enemy.action = "attack";
    enemy.actionTimer = 26;

    const tb = this.blessingOf(target);
    const heirloomEvade = getMemberHeirloomAbilities(target.member, this.state?.customItems).filter(a => a.kind === "evade").reduce((s, a) => s + a.value, 0);
    let evadeChance = (!this.hasStatus(target, "stun") && !target.guarding) ? Math.min(0.75, (JOBS[target.job]?.evadeChance || 0) + heirloomEvade) : 0;
    let evadeLabel = "身法閃避！";
    if (!this.hasStatus(target, "stun") && !target.guarding && tb?.kind === "evade") {
      evadeChance = Math.min(0.9, evadeChance + BLESSING_TUNING.evadeAdd);
    }
    // 渾沌無相：敵人對自己的命中下降（以額外落空表現）
    let enemyMiss = 0;
    if (!this.hasStatus(target, "stun") && !target.guarding && tb?.kind === "enemyhit") {
      enemyMiss = 1 - BLESSING_TUNING.enemyHitMult;
    }
    const evadeRoll = Math.random();
    if (evadeChance > 0 && evadeRoll < evadeChance) {
      if (tb?.kind === "evade") evadeLabel = "鳳凰朝陽・輕盈閃避！";
      target.action = "defend";
      target.actionTimer = 18;
      this.spawnPopup(target.x, target.y - 58, evadeLabel, "#3c9ec4");
      this.state.logLine = `【閃避】${target.name} 以迅捷身法躲開了【${enemy.name}】的襲擊！`;
      this.renderHUD();
      setTimeout(() => this.finishStep(), 580);
      return;
    }
    if (enemyMiss > 0 && Math.random() < enemyMiss) {
      target.actionTimer = 12;
      this.spawnPopup(target.x, target.y - 58, "渾沌無相・攻擊落空！", "#7a6aa8");
      this.state.logLine = `【渾沌無相】${enemy.name} 的襲擊被【${target.name}】的無相之姿迷惑，撲了個空！`;
      this.renderHUD();
      setTimeout(() => this.finishStep(), 580);
      return;
    }
    const effDef = this.getEffStat(target, "def");
    const raw = calcEnemyDamage(enemyEffAtk, effDef, { mult: 1.0, isMagic: false });
    // 玄武鎮甲：未防禦時有機率自動防禦（與手動防禦同樣減傷）
    const autoGuard = !target.guarding && tb?.kind === "autoguard" && Math.random() < BLESSING_TUNING.autoGuardChance;
    const dmg = (target.guarding || autoGuard) ? Math.max(3, Math.round(raw * 0.45)) : raw;
    if (autoGuard) this.spawnPopup(target.x, target.y - 80, "玄武鎮甲・自動防禦！", "#365f82");
    target.hp = Math.max(0, target.hp - dmg);
    target.action = (target.guarding || autoGuard) ? "defend" : "hit";
    target.actionTimer = 22;

    if (target.hp <= 0) {
      target.alive = false;
      target.chanting = null;
      target.action = "ko_defeated";
      target.actionTimer = 99999;
      if (!target.koHandled) {
        target.koHandled = true;
        applyBattleKO(target.member);
            if (this.state.isBoss && DUNGEON_KISHIN_MAP[this.state.dungeon?.id] && !this.state.dungeon?.isHyakki && !this.state.dungeon?.isPrincessRescue && target.member) markKishinDowned(target.member, { dungeonId: this.state.dungeon?.id, kishinName: DUNGEON_KISHIN_MAP[this.state.dungeon?.id]?.kishinName || this.state.dungeon?.bossName || "鬼神" }, this.state.customItems);
        this.spawnPopup(target.x, target.y - 78, "倒地！健康 -45", "#a31818");
      }
      this.state.logLine = `【${enemy.name}】擊倒了【${target.name}】！${target.name} 陷入戰鬥不能（健康度大幅下降）！`;
    } else {
      this.state.logLine = `【${enemy.name}】襲向【${target.name}】，造成 ${dmg} 點傷害！`;
    }

    this.shakeMs = 130;
    this.spawnInkSlash(target.x, target.y - 18, "enemy");
    this.spawnPopup(target.x, target.y - 52, `-${dmg}`, "#b82c22");
    this.renderHUD();
    setTimeout(() => this.finishStep(), 620);
  }

  finishStep() {
    if (!this.state || this.state.phase !== "active") return;
    this.advanceTurn();
  }

  finishBattle(result) {
    if (!this.state || this.state.phase === "ended") return;
    this.state.phase = "ended";
    this.state.busy = true;

    const newlyLearnedOugis = [];
    let finalRewards = null;
    const isBossFlag = Boolean(this.state.isBoss);
    const hasBossDefeatDialogue = Boolean(isBossFlag && result === "victory" && this.state.bossStaging?.defeat);

    try {
      for (const a of this.state.allies) {
        a.chanting = null;
        if (a.member?.stats) {
          a.member.stats.hp = Math.max(0, a.hp);
          a.member.stats.mp = Math.max(0, a.mp);
        }
        if (result === "victory" && a.alive) {
          a.action = "victory";
          a.actionTimer = 999;
          a.member.battlesWon = (a.member.battlesWon || 0) + 1;
        }
      }

      // O5 / O7：勝利時依素質達標創作奧義，或以初代創作者之名復活斷代奧義！
      if (result === "victory") {
        for (const a of this.state.allies) {
          try {
            const created = checkOugiCreationForMember(a.member, this.state.lostOugis || []);
            for (const c of created) newlyLearnedOugis.push(c);
          } catch (ougiErr) {
            console.warn("[finishBattle] ougi check skipped:", ougiErr);
          }
        }
      }

      const msgMap = {
        victory: newlyLearnedOugis.length
          ? `斬首【大將】勝利！${newlyLearnedOugis[0].memberName} 領悟自創奧義【${newlyLearnedOugis[0].ougiName}】！`
          : "斬首【大將】！全數收下戰利品轉盤報酬！",
        flee: "成功撤離戰場，保全一族血脈。",
        boss_fled: "【大將】已逃之夭夭，錯失了本次轉盤大獎……",
        defeat: "出陣小隊全數倒下……緊急撤回屋敷！",
      };
      this.state.logLine = msgMap[result] || "戰鬥結束。";
      try { this.renderHUD(); } catch (hudErr) { console.warn("[finishBattle] renderHUD skipped:", hudErr); }

      const defeatedEnemies = (this.state.enemies || []).filter(e => !e.alive);
      const expTotal = defeatedEnemies.reduce((sum, e) => sum + (e.expVal || 30), 0);
      const killsByMember = {};
      for (const a of this.state.allies) {
        if (a.kills > 0) killsByMember[a.uid] = a.kills;
      }
      finalRewards = result === "victory"
        ? {
            ...(this.state.rewards || {}),
            expTotal,
            killedCount: defeatedEnemies.length,
            totalEnemies: (this.state.enemies || []).length,
            killsByMember,
          }
        : null;
    } catch (err) {
      console.error("[finishBattle] recovered from error:", err);
    }

    const payload = {
      result,
      rewards: finalRewards,
      isBoss: isBossFlag,
      newlyLearnedOugis,
    };
    const deliverFinish = () => {
      try { this.stopLoop(); } catch {}
      try {
        if (this.onFinish) this.onFinish(payload);
      } catch (cbErr) {
        console.error("[finishBattle] onFinish callback error:", cbErr);
      }
    };
    setTimeout(() => {
      if (hasBossDefeatDialogue) {
        try {
          this.showBossDialogue("defeat", deliverFinish);
        } catch {
          deliverFinish();
        }
      } else {
        deliverFinish();
      }
    }, 980);
  }

  // ── 精簡銳利水墨斬擊 ──
  spawnInkSlash(x, y, style, customColor = null) {
    const isBig = style === "ougi" || style === "combo";
    const radius = isBig ? 54 : (style === "skill" ? 42 : 34);
    const drops = [];
    const dropCount = isBig ? 14 : 8;
    for (let i = 0; i < dropCount; i++) {
      const ang = -0.85 + Math.random() * 1.7 + (style === "enemy" ? Math.PI : 0);
      const spd = 2.0 + Math.random() * 3.8;
      drops.push({
        x, y,
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd - 0.8,
        r: 1.5 + Math.random() * 2.5,
        color: i % 3 === 0 ? (customColor || (isBig ? "#d4a438" : "#c43528")) : "#181312",
      });
    }
    this.vfx.push({
      x, y, style, radius, customColor,
      life: isBig ? 22 : 16,
      maxLife: isBig ? 22 : 16,
      angle: style === "enemy" ? 2.55 : -0.58,
      drops,
    });
  }

  spawnClassVfx(fxType, fromX, fromY, toX, toY, opts = {}) {
    const big = Boolean(opts.big);
    const delay = opts.delay || 0;
    const isCrit = Boolean(opts.isCrit);
    let maxLife = fxType === "arrow_shot" || fxType === "arrow_rain" ? 20
      : (fxType === "cannon_blast" ? (big ? 30 : 24)
      : (fxType === "hammer_slam" || fxType === "fan_dance" || fxType === "whip_seal" ? 26 : 20));
    // 命中特效約 15 tick（250ms）；箭矢、砲彈要先飛到敵人才開始，所以多留飛行時間
    if (fxType === "arrow_shot" || fxType === "arrow_rain") maxLife = Math.max(maxLife, 26);
    if (fxType === "cannon_blast") maxLife = Math.max(maxLife, 27);
    const drops = [];
    const dropCount = big ? 14 : 9;
    const palette = {
      slash_sword: ["#d03a2c", "#e0b34c", "#181312"],
      thrust_spear: ["#f4d57b", "#fff6dc", "#181312"],
      arrow_shot: ["#55b87a", "#f0c850", "#181312"],
      arrow_rain: ["#55b87a", "#f0c850", "#181312"],
      cannon_blast: ["#e05224", "#f5b840", "#221a18"],
      sweep_naginata: ["#6ec0d8", "#f0a0b5", "#181312"],
      hammer_slam: ["#c8842a", "#8a6842", "#181312"],
      fist_combo: ["#f2c048", "#fff3d0", "#181312"],
      fan_dance: ["#eb7da8", "#f4ce64", "#fff4f8"],
      kagura_halo: ["#f4ce64", "#eb7da8", "#fff7dc"],
      oni_claw: ["#b81d1d", "#ff6838", "#140e0e"],
      whip_seal: ["#8e64e0", "#f0c852", "#181312"],
    }[fxType] || ["#d03a2c", "#e0b34c", "#181312"];
    for (let i = 0; i < dropCount; i++) {
      const ang = (Math.PI * 2 * i) / dropCount + Math.random() * 0.45;
      const spd = (big ? 2.6 : 1.8) + Math.random() * 2.8;
      drops.push({
        x: toX, y: toY,
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd - 0.9,
        r: 1.6 + Math.random() * (big ? 3.0 : 2.2),
        color: palette[i % palette.length],
      });
    }
    if (fxType === "oni_claw" && !opts.oniStep) {
      // 鬼頭三連擊：爪痕跟著爪子的三個命中時刻出現；第 1、2 擊小，第 3 擊是較大的交叉爪痕
      const dup = this.vfx.some(v => v.kind === "class" && v.fxType === "oni_claw" && v.oniStep
        && Math.abs(v.x - toX) < 4 && Math.abs(v.y - toY) < 4 && (v.delay || 0) > 0);
      if (dup) return;
      // 武器特效在攻擊動作第 2 格左右才開始，補上這段等待
      const lead = 5;
      ONI_HIT_TICKS.forEach((tick, i) => {
        this.spawnClassVfx("oni_claw", fromX, fromY, toX, toY, { ...opts, delay: delay + lead + tick, oniStep: i + 1 });
      });
      return;
    }
    this.vfx.push({
      kind: "class",
      fxType,
      oniStep: opts.oniStep || 0,
      fromX, fromY,
      x: toX, y: toY,
      big, isCrit,
      wide: Boolean(opts.wide),
      hitIdx: opts.hitIdx || 0,
      delay,
      life: maxLife,
      maxLife,
      drops,
    });
  }

  spawnPopup(x, y, text, color) {
    this.popups.push({ x, y, text, color, life: 52, vy: -0.9 });
  }

  renderHUD() {
    if (!this.state) return;

    // 1. 頂部行動序
    const strip = document.getElementById("battle-turn-strip");
    strip.innerHTML = this.state.turnQueue
      .filter(it => it.ref.alive)
      .map(it => {
        const isCur = this.state.turnQueue[this.state.turnIdx] === it;
        const badge = it.side === "ally" ? (JOBS[it.ref.job]?.seal || "族") : (it.ref.isCaptain ? "將" : "妖");
        const nm = (it.ref.name || "單位").replace("【大將】", "");
        return `<span class="turn-chip ${it.side} ${isCur ? "active" : ""}" title="${nm}"><b>${badge}</b>${this.portrait ? "" : nm}</span>`;
      })
      .join("");

    // 2. 火把＋大將逃跑倒數＋轉盤
    const torchPill = document.getElementById("battle-torch-pill");
    if (torchPill) {
      torchPill.innerHTML = this.state.isBoss
        ? `火把 <b>${this.state.torchLeft}</b> ｜ 頭目戰`
        : `火把 <b>${this.state.torchLeft}</b>${this.portrait ? "" : " ｜ 大將重傷時可能攜寶逃走"}`;
    }
    const rPill = document.getElementById("battle-roulette-pill");
    const rw = this.state.rewards;
    if (!this.state.rouletteRevealed) {
      rPill.innerHTML = `${rw.isFever ? "<b class='fever-txt'>[熱火2×]</b> " : ""}戰利品轉盤中… ？？？`;
    } else {
      rPill.innerHTML = `${rw.isFever ? "<b class='fever-txt'>[熱火2×]</b> " : ""}銀 +${rw.gold} ｜ 奉 +${rw.soulFire} ｜ ${rw.bonusItem.name}`;
    }

    // 3. 左下小隊卡（含職業、前後列、HP/MP、健康度、忠誠度、詠唱狀態）
    const partyEl = document.getElementById("battle-party-cards");
    const activeActor = this.getActiveActor();
    partyEl.innerHTML = this.state.allies.map(a => {
      const hpPct = Math.round((a.hp / a.maxHp) * 100);
      const health = a.member.health ?? 100;
      const hStat = getHealthStatus(a.member);
      const job = JOBS[a.job] || JOBS.swordsman;
      const isAct = activeActor && activeActor.ref === a;
      const chantSp = a.chanting ? this.resolveChantSpell(a.chanting) : null;
      const chantBadge = chantSp ? `<span class="chant-pill">詠唱：${chantSp.name}</span>` : "";
      const koBadge = !a.alive ? `<span class="ko-pill">戰鬥不能</span>` : "";
      return `
        <div class="b-party-card ${isAct ? "active" : ""} ${!a.alive ? "ko" : ""}">
          <div class="bp-top">
            <strong>${a.isLeader ? "★隊長 " : ""}${a.name}</strong>
            <span class="bp-meta">${job.name}・${a.row === "front" ? "前" : "後"}</span>
          </div>
          <div class="bp-bar"><span style="width:${hpPct}%"></span></div>
          <div class="bp-nums">
            <span>體 ${a.hp}/${a.maxHp}</span>
            <span>技 ${a.mp}/${a.maxMp}</span>
            <span class="bp-health ${health < 45 ? "danger" : ""}">健 ${health} (${hStat.label})</span>
            ${(a.statuses || []).map(st => {
              const d = STATUS_EFFECTS[st.id];
              return d ? `<span class="status-badge" style="background:${d.color}" title="${d.name}：${d.desc}">${d.badge}${st.turns}</span>` : "";
            }).join("")}
            <span>忠 ${a.member.loyalty ?? 80}</span>
          </div>
          ${chantBadge}${koBadge}
        </div>
      `;
    }).join("");

    // 4. 戰況日誌
    document.getElementById("battle-log-line").textContent = this.state.logLine;

    // 5. 進言區 vs 手動指令區
    const shingenBox = document.getElementById("battle-shingen-box");
    const manualBox = document.getElementById("battle-manual-box");
    const comboBox = document.getElementById("battle-combo-bar");
    const targetRow = document.getElementById("battle-target-row");

    const isAllyTurn = Boolean(activeActor && activeActor.side === "ally" && !this.state.busy && this.state.phase === "active");
    const ally = isAllyTurn ? activeActor.ref : null;
    const showShingen = Boolean(ally && !ally.isLeader && !this.state.manualOverride && this.state.currentSuggestions.length > 0);

    if (shingenBox && manualBox) {
      shingenBox.classList.toggle("hidden", !showShingen);
      manualBox.classList.toggle("hidden", showShingen);

      if (showShingen) {
        shingenBox.innerHTML = `
          <div class="shingen-head">
            <span class="hanko-mini">進言</span>
            <span><strong>${ally.name}</strong> 提案（採納 <b>+4</b>／否決 <b>-6</b>）</span>
            <button type="button" id="btn-reject-shingen" class="btn-wood-sm" tabindex="-1">改由當主下令（-6忠誠）</button>
          </div>
          <div class="shingen-grid">
            ${this.state.currentSuggestions.map((s, i) => `
              <button class="shingen-plaque" data-sidx="${i}">
                <span class="shingen-tag">${s.tag}</span>
                <strong>${s.label}</strong>
                <small>${s.quote}</small>
              </button>
            `).join("")}
          </div>
        `;
        shingenBox.querySelectorAll(".shingen-plaque").forEach(btn => {
          btn.onclick = () => this.adoptSuggestion(Number(btn.dataset.sidx));
        });
        const rejBtn = shingenBox.querySelector("#btn-reject-shingen");
        if (rejBtn) {
          rejBtn.onclick = () => {
            const battle = this.state, actor = this.getActiveActor();
            if (!battle || battle.busy || battle.phase !== "active" || !actor || actor.side !== "ally") return;
            this.onRejectConfirmation?.(actor.ref, () => {
              if (this.state === battle && this.getActiveActor() === actor && !battle.manualOverride) this.rejectSuggestionsForManual();
            });
          };
          const blockNativeReject = (ev) => {
            if (ev.key === "Enter" || ev.key === " ") { ev.preventDefault(); ev.stopPropagation(); }
          };
          rejBtn.onkeydown = blockNativeReject;
          rejBtn.onkeyup = blockNativeReject;
        }
      }
    }

    // 目標按鈕（清楚標示前後列與職業射程限制）
    const validInfo = ally ? this.getValidTargetInfo(ally) : null;
    targetRow.innerHTML = this.state.enemies.filter(e => e.alive).map(e => {
      const info = validInfo ? validInfo.get(e.uid) : { canHit: true, reason: "" };
      const sel = e.uid === this.state.selectedTargetUid ? "selected" : "";
      const rowTag = e.row === "front" ? "前" : "後";
      return `
        <button class="target-chip ${sel} ${e.isCaptain ? "captain" : ""} ${info && !info.canHit ? "out-of-range" : ""}"
          data-uid="${e.uid}" title="${info?.reason || ""}">
          [${rowTag}] ${e.name} (${e.hp}/${e.maxHp})${info && !info.canHit ? " ✕射程外" : ""}
        </button>
      `;
    }).join("");
    targetRow.querySelectorAll(".target-chip").forEach(btn => {
      btn.onclick = () => {
        this.state.selectedTargetUid = btn.dataset.uid;
        this.renderHUD();
      };
    });

    const compact = document.getElementById("battle-target-compact");
    if (compact) {
      const sel = this.state.enemies.find(e => e.uid === this.state.selectedTargetUid && e.alive);
      const info = sel && validInfo ? validInfo.get(sel.uid) : null;
      compact.innerHTML = sel
        ? `<span class="btc-label">目標</span><span>[${sel.row === "front" ? "前" : "後"}] ${sel.shortName || sel.name}${sel.isCaptain ? (this.state.isBoss ? "・頭目" : "・大將") : ""} ${Math.max(0, Math.round(sel.hp))}/${sel.maxHp}${info && !info.canHit ? " ✕射程外" : ""}</span><span class="btc-controls"><button type="button" id="btn-target-prev" aria-label="上一個目標" title="上一個目標 [Q]">‹</button><button type="button" id="btn-target-next" aria-label="下一個目標" title="下一個目標 [E]">換目標 ›</button></span>`
        : `<span class="btc-label">目標</span><span>—</span>`;
    }

    if (compact) {
      for (const [id, dir] of [["btn-target-prev", -1], ["btn-target-next", 1]]) {
        const btn = document.getElementById(id);
        if (btn) {
          btn.disabled = !isAllyTurn;
          btn.onclick = () => this.cycleTarget(dir);
        }
      }
    }

    // 合體詠唱子選單（只列出已習得且可併せ的術；倍率 2人4× / 3人6× / 4人8×）
    if (comboBox) {
      comboBox.classList.toggle("hidden", !this.state.showComboMenu || !isAllyTurn);
      if (this.state.showComboMenu && isAllyTurn) {
        const learned = (ally.member.learnedSpells || []).map(id => getSpellById(id)).filter(s => s && s.canCombo);
        const activeChant = this.state.allies.find(a => a.alive && a.chanting)?.chanting || null;
        if (!learned.length) {
          comboBox.innerHTML = `<div class="combo-empty">尚未習得可併せ的攻擊／回復術（請取得卷物後翌月習得）</div>`;
        } else {
          comboBox.innerHTML = learned.map(sp => {
            const cnt = this.state.allies.filter(a => a.alive && a.chanting === sp.id).length;
            const nextMult = COMBO_MULTIPLIER[Math.min(4, cnt + 1)] || 1;
            return `
              <button class="combo-chip ${activeChant === sp.id ? "highlight" : ""}" data-spid="${sp.id}">
                <strong>[${sp.element}] ${sp.name}</strong>
                <small>${cnt > 0 ? `已有${cnt}人・加入變 ${nextMult}×！` : `技力 ${sp.mpCost}・起手合體詠唱(2人4×/3人6×/4人8×)`}</small>
              </button>
            `;
          }).join("");
          comboBox.querySelectorAll(".combo-chip").forEach(b => {
            b.onclick = () => this.startOrJoinCombo(b.dataset.spid);
          });
        }
      }
    }

    // 術法子選單（列出該族人已習得的全部術，標明範圍／MP／疊加或併せ）
    const spellBox = document.getElementById("battle-spell-bar");
    if (spellBox) {
      spellBox.classList.toggle("hidden", !this.state.showSpellMenu || !isAllyTurn);
      if (this.state.showSpellMenu && isAllyTurn) {
        const learned = (ally.member.learnedSpells || []).map(id => getSpellById(id)).filter(Boolean);
        if (!learned.length) {
          spellBox.innerHTML = `<div class="combo-empty">尚未習得任何術（請於迷宮取得卷物，翌月素質達標即自動習得）</div>`;
        } else {
          spellBox.innerHTML = learned.map(sp => `
            <button class="combo-chip" data-spid="${sp.id}" title="${sp.desc}">
              <strong>[${sp.element}] ${sp.name}（技力 ${sp.mpCost}）</strong>
              <small>${sp.category === "buff" ? "輔助・重ねがけ疊加" : (sp.canCombo ? "可併せ・單發施放" : sp.category)}</small>
            </button>
          `).join("");
          spellBox.querySelectorAll(".combo-chip").forEach(b => {
            b.onclick = () => this.castSpell(b.dataset.spid);
          });
        }
      }
    }

    // 戰鬥道具子選單（#13 回復／攻擊／解異常／復活）
    const itemBox = document.getElementById("battle-item-bar");
    if (itemBox) {
      itemBox.classList.toggle("hidden", !this.state.showItemMenu || !isAllyTurn);
      if (this.state.showItemMenu && isAllyTurn) {
        const stacked = stackInventory(this.state.inventory || [], this.state.customItems).filter(s => s.item.battleItem || s.id === "item_smoke_bomb");
        if (!stacked.length) {
          itemBox.innerHTML = `<div class="combo-empty">行囊中無戰鬥可用道具（可於城下町藥屋購買）</div>`;
        } else {
          itemBox.innerHTML = stacked.map(s => `
            <button class="combo-chip" data-iid="${s.id}" title="${s.item.specialEffect}">
              <strong>${s.item.name} ×${s.count}</strong>
              <small>${s.item.specialEffect}</small>
            </button>
          `).join("");
          itemBox.querySelectorAll(".combo-chip").forEach(b => {
            b.onclick = () => this.useBattleItem(b.dataset.iid);
          });
        }
      }
    }

    // 奧義按鈕與完整規格（O6：只耗健康度，不耗技力）
    const ougiBtn = document.getElementById("cmd-ougi");
    const ougiInfoBar = document.getElementById("battle-ougi-info");
    if (ougiBtn && ally) {
      const ougiList = ally.member.ougis || [];
      const oIdx = Math.min(Math.max(0, ally.selectedOugiIdx || 0), Math.max(0, ougiList.length - 1));
      const raw = ougiList[oIdx] || null;
      if (raw) {
        const info = getOugiDetailInfo(raw);
        ougiBtn.textContent = `奧義・${info.name.split("・")[1] || "秘傳"}`;
        ougiBtn.title = `[${info.jobName}] ${info.name}｜範圍：${info.rangeLabel}｜僅消耗健康度 ${info.healthCost}（不耗技力）｜創始：${info.creatorName}（第${info.generation}代）`;
        if (ougiInfoBar) {
          const switcher = ougiList.length > 1
            ? " " + ougiList.map((o, idx) => {
                const oi = getOugiDetailInfo(o);
                const shortN = oi.name.split("・")[1] || oi.name;
                return `<button class="ougi-switch-pill ${idx === oIdx ? "active" : ""}" data-oidx="${idx}" style="margin-left:4px;padding:1px 7px;border-radius:10px;border:1px solid #c89b3c;background:${idx === oIdx ? "#c89b3c" : "rgba(30,22,16,0.7)"};color:${idx === oIdx ? "#1b1410" : "#f7e7c2"};font-size:11px;cursor:pointer;">${shortN}</button>`;
              }).join("")
            : "";
          ougiInfoBar.innerHTML = `<span class="ougi-pill-tag">奧義規格</span> <strong>${info.name}</strong>（${info.jobName}｜${info.rangeLabel}）｜消耗：<b class="cost-health">健康度 -${info.healthCost}</b>${switcher}`;
          ougiInfoBar.classList.remove("hidden");
          ougiInfoBar.querySelectorAll(".ougi-switch-pill").forEach(btn => {
            btn.onclick = () => {
              ally.selectedOugiIdx = Number(btn.dataset.oidx) || 0;
              this.renderHUD();
            };
          });
        }
      } else {
        ougiBtn.textContent = "奧義（未領悟）";
        ougiBtn.title = "尚未領悟奧義：戰鬥成長使對應素質達標即創作，或由同職業親代於 0～1 月齡訓育傳承。";
        if (ougiInfoBar) ougiInfoBar.classList.add("hidden");
      }
    } else if (ougiInfoBar) {
      ougiInfoBar.classList.add("hidden");
    }
    const swapBox = document.getElementById("battle-swap-bar");
    if (swapBox) {
      swapBox.classList.toggle("hidden", !this.state.showSwapMenu || !isAllyTurn);
      if (this.state.showSwapMenu && isAllyTurn && ally) {
        const jobDef = JOBS[ally.job] || JOBS.swordsman;
        if (jobDef.noEquipment) {
          swapBox.innerHTML = `<div class="combo-empty">【鬼頭】不裝備制式武器，以鬼神肉身自主狂襲敵陣。</div>`;
        } else {
          const curId = ally.member.equipment?.weapon || null;
          const compat = stackInventory(this.state.inventory || [], this.state.customItems)
            .filter(s => s.item.slot === "weapon" && (s.item.job === ally.job || s.item.job === "any"));
          let html = "";
          if (ally.job === "cannon") {
            const modeLabel = ally.cannonMode === "single" ? "單發（任意單體＋炎上）" : (ally.row === "front" ? "散彈（前列轟敵全體）" : "散彈（後列轟敵前列）");
            html += `<button class="combo-chip" id="btn-toggle-cannon-mode"><strong>大筒彈種切換</strong><small>目前：${modeLabel}</small></button>`;
          }
          if (!compat.length) {
            html += `<div class="combo-empty">行囊內尚無其他【${jobDef.name}】武器可切換。</div>`;
          } else {
            html += compat.map(s => {
              const eq = s.id === curId;
              const info = getEquipmentDetailInfo(s.item);
              return `<button class="combo-chip ${eq ? "active" : ""}" data-wpid="${s.id}" title="${(info?.notes || []).join("｜")}">
                <strong>${s.item.name}${eq ? " [裝備中]" : ""}</strong>
                <small>${s.item.element || "無"}屬 ｜ 攻+${s.item.stats?.atk || 0} 術+${s.item.stats?.mag || 0}</small>
              </button>`;
            }).join("");
          }
          swapBox.innerHTML = html;
          const cmBtn = swapBox.querySelector("#btn-toggle-cannon-mode");
          if (cmBtn) cmBtn.onclick = () => this.toggleCannonMode();
          swapBox.querySelectorAll("[data-wpid]").forEach(b => {
            b.onclick = () => this.swapWeaponInBattle(b.dataset.wpid);
          });
        }
      }
    }
    for (const [box, title] of [[comboBox, "合體詠唱"], [spellBox, "術法"], [itemBox, "道具"], [swapBox, "換裝"]]) {
      if (!box || box.classList.contains("hidden")) continue;
      const head = document.createElement("div");
      head.className = "battle-sub-head";
      const label = document.createElement("strong");
      label.textContent = title;
      const close = document.createElement("button");
      close.type = "button";
      close.className = "battle-sub-close";
      close.textContent = "✕ 返回";
      close.onclick = () => this.closeSubmenus();
      head.append(label, close);
      box.prepend(head);
    }

    const swapBtn = document.getElementById("cmd-swap");
    if (swapBtn) swapBtn.disabled = !isAllyTurn;

    ["cmd-attack", "cmd-combo", "cmd-ougi", "cmd-skill", "cmd-item", "cmd-guard", "cmd-flee"].forEach(id => {
      const btn = document.getElementById(id);
      if (btn) btn.disabled = !isAllyTurn;
    });
    this.onHUDRendered?.();
  }


  // 依螢幕寬度切換橫式／手機直式戰場，並從原始站位重新排位
  applyStageLayout() {
    const spec = getBattleStageSpec();
    const phone = spec.mode === "phone";
    this.canvas.classList.toggle("battle-tall", spec.mode !== "desktop");
    if (this.state && this.canvas.width === spec.w && this.canvas.height === spec.h && this.portrait === phone) return;
    this.portrait = phone;
    this.tallStage = spec.mode !== "desktop";
    this.canvas.width = spec.w;
    this.canvas.height = spec.h;
    if (!this.state) return;
    const st = this.state;
    st.allies.forEach(a => { if (a.homeX != null) { a.x = a.homeX; a.y = a.homeY; } });
    st.enemies.forEach(e => { if (e.homeX != null) { e.x = e.homeX; e.y = e.homeY; e.drawScale = e.homeScale; } });
    if (this.tallStage) layoutPortraitBattle(st.allies, st.enemies, spec.w, spec.h);
    else layoutDesktopBattle(st.allies, st.enemies);
    if (typeof this.renderHUD === "function") this.renderHUD();
  }

  bindStageInteraction() {
    if (this._stageBound) { this.applyStageLayout(); return; }
    this._stageBound = true;
    window.addEventListener("resize", () => this.applyStageLayout());
    // 直接點敵人精靈選目標：點選後顯示目標名稱與體力
    this.canvas.addEventListener("pointerdown", (ev) => {
      const st = this.state;
      if (!st || st.phase !== "active") return;
      const rect = this.canvas.getBoundingClientRect();
      const cx = (ev.clientX - rect.left) * (this.canvas.width / rect.width);
      const cy = (ev.clientY - rect.top) * (this.canvas.height / rect.height);
      let best = null, bestD = Infinity;
      for (const e of st.enemies) {
        if (!e.alive) continue;
        const size = Math.round((e.isCaptain ? 148 : 114) * (e.drawScale || 1));
        const halfW = Math.max(size * 0.42, this.portrait ? 60 : 40);
        const top = e.y + 22 - size * 0.95;
        const bottom = e.y + 44;
        if (cx < e.x - halfW || cx > e.x + halfW || cy < top || cy > bottom) continue;
        const d = Math.abs(cx - e.x) + Math.abs(cy - (e.y - size * 0.3));
        if (d < bestD) { bestD = d; best = e; }
      }
      if (!best) return;
      ev.preventDefault();
      st.selectedTargetUid = best.uid;
      this.renderHUD();
    });
  }

  // 鍵盤：方向鍵／Tab 循環目標
  cycleTarget(dir) {
    const st = this.state;
    if (!st || st.phase !== "active") return false;
    const living = st.enemies.filter(e => e.alive);
    if (!living.length) return false;
    const order = [...living.filter(e => e.row === "front"), ...living.filter(e => e.row === "back")];
    const cur = order.findIndex(e => e.uid === st.selectedTargetUid);
    const next = (cur + dir + order.length) % order.length;
    st.selectedTargetUid = order[next].uid;
    this.renderHUD();
    return true;
  }

  startLoop() {
    this.stopLoop();
    const step = () => {
      this.tick++;
      if (this.hitStopFrames > 0) {
        this.hitStopFrames--;
      } else {
        this.renderCanvas();
      }
      this.rafId = requestAnimationFrame(step);
    };
    this.rafId = requestAnimationFrame(step);
  }

  stopLoop() {
    if (this.rafId) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
  }

  // ── 五大文明水墨＆琳派金箔戰場背景 ──
  drawCulturalBackdrop(ctx, W, H, civKey) {
    const bgMap = {
      china:  "assets/backgrounds/web/03_battle_china.webp",
      japan:  "assets/backgrounds/web/04_battle_japan.webp",
      greece: "assets/backgrounds/web/05_battle_greece.webp",
      norse:  "assets/backgrounds/web/06_battle_norse.webp",
      egypt:       "assets/backgrounds/web/07_battle_egypt.webp",
      celtic:      "assets/backgrounds/web/08_battle_celtic.webp",
      india:       "assets/backgrounds/web/09_battle_india.webp",
      mesoamerica: "assets/backgrounds/web/10_battle_mesoamerica.webp",
    };
    const bgSrc = bgMap[civKey] || bgMap.japan;
    const bgImg = this.loadImage(bgSrc);
    if (bgImg && bgImg.complete && bgImg.naturalWidth > 0) {
      const iw = bgImg.naturalWidth, ih = bgImg.naturalHeight;
      const scale = Math.max(W / iw, H / ih);
      const dw = iw * scale, dh = ih * scale;
      const dx = (W - dw) * 0.5;
      const dy = this.tallStage ? -H * (this.portrait ? 0.18 : 0.12) : -H * 0.30;
      ctx.save();
      ctx.imageSmoothingEnabled = true;
      ctx.drawImage(bgImg, dx, dy, dw, dh);
      // 直式畫面向上裁掉部分天空，下方延續地面，讓雙方都站在地板上
      if (dy + dh < H) {
        const end = dy + dh;
        ctx.save();
        ctx.beginPath();
        ctx.rect(0, end, W, H - end);
        ctx.clip();
        ctx.translate(0, end * 2);
        ctx.scale(1, -1);
        ctx.drawImage(bgImg, dx, dy, dw, dh);
        ctx.restore();
      }
      // 輕柔水墨地面光霧，確保雙方像素精靈與血條清晰突出
      const veil = ctx.createLinearGradient(0, H * 0.42, 0, H);
      veil.addColorStop(0, "rgba(24, 18, 14, 0.04)");
      veil.addColorStop(0.62, "rgba(24, 18, 14, 0.16)");
      veil.addColorStop(1, "rgba(20, 14, 10, 0.30)");
      ctx.fillStyle = veil;
      ctx.fillRect(0, H * 0.42, W, H * 0.58);
      ctx.restore();
      return;
    }
    const themes = {
      china:  { skyTop: "#1f2e33", skyMid: "#436062", skyBot: "#d9cdb2", groundTop: "#dfd1b4", groundBot: "#c7b28e", sun: "#f2d896", sunGlow: "rgba(242,216,150,0.22)", mountain: "#2e4648" },
      japan:  { skyTop: "#231d29", skyMid: "#4b3847", skyBot: "#e3cdb0", groundTop: "#e6d5b8", groundBot: "#ccb58e", sun: "#f5df9c", sunGlow: "rgba(245,223,156,0.26)", mountain: "#352836" },
      greece: { skyTop: "#244363", skyMid: "#4d7da3", skyBot: "#e8dfc7", groundTop: "#e8dec6", groundBot: "#cfc0a1", sun: "#fff0b8", sunGlow: "rgba(255,240,184,0.28)", mountain: "#395c7a" },
      norse:  { skyTop: "#152236", skyMid: "#2c4966", skyBot: "#cfd9de", groundTop: "#d7dfe3", groundBot: "#b3c0c9", sun: "#bfefff", sunGlow: "rgba(155,232,255,0.22)", mountain: "#22384f" },
      egypt:  { skyTop: "#1a2342", skyMid: "#443c5e", skyBot: "#e0c28e", groundTop: "#e2c796", groundBot: "#c4a068", sun: "#ffd86b", sunGlow: "rgba(255,216,107,0.3)",  mountain: "#3b324a" },
    };
    const th = themes[civKey] || themes.japan;

    const sky = ctx.createLinearGradient(0, 0, 0, H * 0.44);
    sky.addColorStop(0, th.skyTop);
    sky.addColorStop(0.65, th.skyMid);
    sky.addColorStop(1, th.skyBot);
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, W, H * 0.45);

    ctx.fillStyle = "rgba(200, 155, 60, 0.16)";
    ctx.beginPath(); ctx.ellipse(260, 56, 170, 18, 0, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.ellipse(790, 46, 210, 20, 0, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.ellipse(540, 92, 145, 13, 0, 0, Math.PI * 2); ctx.fill();

    const sunX = civKey === "greece" ? 560 : 760;
    const sunY = 76;
    const g = ctx.createRadialGradient(sunX, sunY, 10, sunX, sunY, 96);
    g.addColorStop(0, th.sun);
    g.addColorStop(0.45, th.sunGlow);
    g.addColorStop(1, "rgba(0,0,0,0)");
    ctx.fillStyle = g;
    ctx.fillRect(sunX - 110, 0, 220, 180);
    ctx.fillStyle = th.sun;
    ctx.beginPath(); ctx.arc(sunX, sunY, 26, 0, Math.PI * 2); ctx.fill();

    ctx.fillStyle = th.mountain;
    ctx.globalAlpha = 0.65;
    ctx.beginPath();
    ctx.moveTo(0, H * 0.44);
    ctx.quadraticCurveTo(180, 92, 370, H * 0.44);
    ctx.quadraticCurveTo(560, 74, 780, H * 0.44);
    ctx.quadraticCurveTo(960, 102, W, H * 0.44);
    ctx.closePath();
    ctx.fill();
    ctx.globalAlpha = 1;

    if (civKey === "japan") {
      ctx.fillStyle = "rgba(184, 44, 34, 0.72)";
      ctx.fillRect(468, 104, 10, 66); ctx.fillRect(536, 104, 10, 66);
      ctx.fillRect(452, 98, 110, 9); ctx.fillRect(462, 118, 90, 6);
    } else if (civKey === "china") {
      ctx.fillStyle = "rgba(32, 48, 48, 0.75)";
      ctx.beginPath(); ctx.moveTo(455, 118); ctx.lineTo(510, 94); ctx.lineTo(565, 118); ctx.closePath(); ctx.fill();
      ctx.fillRect(474, 118, 8, 52); ctx.fillRect(538, 118, 8, 52);
    } else if (civKey === "greece") {
      ctx.fillStyle = "rgba(235, 226, 206, 0.55)";
      for (let i = 0; i < 4; i++) ctx.fillRect(445 + i * 32, 106, 11, 64);
      ctx.fillRect(435, 98, 128, 9);
    } else if (civKey === "norse") {
      ctx.fillStyle = "rgba(34, 56, 79, 0.85)";
      ctx.beginPath(); ctx.moveTo(488, 170); ctx.lineTo(498, 94); ctx.lineTo(526, 100); ctx.lineTo(534, 170); ctx.closePath(); ctx.fill();
      ctx.strokeStyle = "rgba(155, 232, 255, 0.75)";
      ctx.lineWidth = 2;
      ctx.beginPath(); ctx.moveTo(511, 112); ctx.lineTo(511, 148); ctx.moveTo(511, 124); ctx.lineTo(522, 117); ctx.stroke();
    } else if (civKey === "egypt") {
      ctx.fillStyle = "rgba(74, 58, 54, 0.72)";
      ctx.beginPath(); ctx.moveTo(390, 170); ctx.lineTo(475, 92); ctx.lineTo(560, 170); ctx.closePath(); ctx.fill();
      ctx.beginPath(); ctx.moveTo(510, 170); ctx.lineTo(585, 112); ctx.lineTo(660, 170); ctx.closePath(); ctx.fill();
    }

    const ground = ctx.createLinearGradient(0, H * 0.43, 0, H);
    ground.addColorStop(0, th.groundTop);
    ground.addColorStop(1, th.groundBot);
    ctx.fillStyle = ground;
    ctx.fillRect(0, H * 0.43, W, H * 0.57);

    // 前後列淡墨陣線標示
    ctx.strokeStyle = "rgba(148, 112, 52, 0.25)";
    ctx.setLineDash([6, 6]);
    ctx.beginPath(); ctx.moveTo(238, 175); ctx.lineTo(238, 368); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(840, 175); ctx.lineTo(840, 368); ctx.stroke();
    ctx.setLineDash([]);
    ctx.fillStyle = "rgba(92, 68, 40, 0.52)";
    ctx.font = "11px serif";
    ctx.textAlign = "center";
    ctx.fillText("後列", 175, 372);
    ctx.fillText("前列", 300, 372);
    ctx.fillText("敵前列", 760, 372);
    ctx.fillText("敵後列", 925, 372);

    ctx.strokeStyle = "rgba(168, 126, 52, 0.28)";
    ctx.lineWidth = 1.5;
    ctx.beginPath(); ctx.ellipse(W * 0.5, H * 0.72, 390, 92, 0, 0, Math.PI * 2); ctx.stroke();
  }

  renderCanvas() {
    const ctx = this.ctx;
    const W = this.canvas.width;
    const H = this.canvas.height;
    ctx.save();
    ctx.imageSmoothingEnabled = false;

    if (this.shakeMs > 0) {
      this.shakeMs = Math.max(0, this.shakeMs - 16);
      ctx.translate((Math.random() - 0.5) * 8, (Math.random() - 0.5) * 6);
    }

    this.drawCulturalBackdrop(ctx, W, H, this.state?.civKey || "japan");

    // 櫻瓣飛舞
    for (const p of this.petals) {
      p.x += p.vx; p.y += p.vy; p.rot += 0.03;
      if (p.x < -10) p.x = W + 10;
      if (p.y > H + 10) p.y = -10;
      ctx.save();
      ctx.translate(p.x, p.y);
      ctx.rotate(p.rot);
      ctx.fillStyle = "rgba(224, 140, 152, 0.72)";
      ctx.beginPath();
      ctx.ellipse(0, 0, p.r * 1.4, p.r * 0.75, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    if (this.state) {
      const activeActor = this.getActiveActor();

      // 繪製我方史萊姆小隊（含 ko_defeated / defend / retreat 實戰動畫與合體詠唱光陣！）
      drawSpellGround(this, ctx);
      const deferredChoiAllies = [];
      for (const a of this.state.allies) {
        if (a.alive && a.attackAnim && (isChoiMotion(a.attackAnim.type) || isFighterMotion(a.attackAnim.type))) {
          deferredChoiAllies.push(a);
          continue;
        }
        try {
        if (a.actionTimer > 0 && a.alive) {
          a.actionTimer--;
          if (a.actionTimer === 0) a.action = a.hp < a.maxHp * 0.3 ? "dying" : "idle";
        }
        const actKey = !a.alive ? "ko_defeated" : a.action;
        const sheet = this.getSlimeSheet(a.member.style, actKey);
        const dna = getMemberDNA(a.member);
        let dnaFrame = null;
        if (dna) {
          const n = Math.max(1, dnaFrameCount(actKey || "idle", dna));
          const fi = !a.alive ? n - 1 : Math.floor(this.tick / 7) % n;
          dnaFrame = getDNAFrame(dna, actKey || "idle", fi, "battle");
        }

        // 合體詠唱光陣
        if (a.alive && a.chanting) {
          const sp = this.resolveChantSpell(a.chanting);
          const pulse = 32 + Math.sin(this.tick * 0.18) * 5;
          ctx.save();
          ctx.strokeStyle = sp?.color || "#e0b34c";
          ctx.lineWidth = 2.5;
          ctx.beginPath();
          ctx.ellipse(a.x, a.y + 18, pulse, pulse * 0.38, 0, 0, Math.PI * 2);
          ctx.stroke();
          ctx.restore();
        }

        // 嚴格接地投影（腳底緊貼地板）
        ctx.fillStyle = "rgba(26, 18, 12, 0.34)";
        ctx.beginPath();
        ctx.ellipse(a.x, a.y + 4, this.tallStage ? 58 : 43, this.tallStage ? 13 : 11, 0, 0, Math.PI * 2);
        ctx.fill();

        // 行動中金箔腳圈
        if (activeActor && activeActor.ref === a) {
          ctx.strokeStyle = "#e0b34c";
          ctx.lineWidth = 2.6;
          ctx.beginPath();
          ctx.ellipse(a.x, a.y + 4, this.tallStage ? 70 : 50, this.tallStage ? 17 : 14, 0, 0, Math.PI * 2);
          ctx.stroke();
        }

        let animOx = 0, animOy = 0, animSx = 1, animSy = 1;
        if (a.attackAnim && a.attackAnim.timer > 0) {
          a.attackAnim.timer--;
          const p = 1 - (a.attackAnim.timer / a.attackAnim.maxTimer);
          const bell = Math.sin(p * Math.PI);
          const mt = a.attackAnim.type;
          if (mt === "lunge_sword") {
            animOx = bell * 56; animOy = -Math.sin(p * Math.PI) * 10; animSx = 1 + bell * 0.14; animSy = 1 - bell * 0.08;
          } else if (mt === "lunge_thrust") {
            animOx = Math.pow(bell, 0.7) * 76; animSx = 1 + bell * 0.22; animSy = 1 - bell * 0.12;
          } else if (mt === "recoil_draw") {
            animOx = p < 0.45 ? -Math.sin((p / 0.45) * Math.PI * 0.5) * 16 : (1 - p) * 18;
            animSx = 1 - bell * 0.08; animSy = 1 + bell * 0.08;
          } else if (mt === "recoil_cannon") {
            animOx = -Math.sin(p * Math.PI) * 30; animOy = -Math.sin(p * Math.PI) * 14;
            animSx = 1 - bell * 0.14; animSy = 1 + bell * 0.14;
          } else if (mt === "lunge_sweep") {
            animOx = bell * 52; animOy = -Math.sin(p * Math.PI) * 26;
          } else if (mt === "lunge_slam") {
            animOx = bell * 62;
            animOy = p < 0.55 ? -Math.sin((p / 0.55) * Math.PI * 0.5) * 54 : -Math.max(0, (1 - p) / 0.45) * 54;
            if (p > 0.58 && p < 0.78) { animSx = 1.24; animSy = 0.78; }
          } else if (mt === "lunge_combo") {
            const rapid = Math.abs(Math.sin(p * Math.PI * 3));
            animOx = bell * 64 + rapid * 18; animOy = -rapid * 16; animSx = 1 + rapid * 0.14;
          } else if (mt === "dance_twirl") {
            animOx = Math.sin(p * Math.PI * 2) * 18; animOy = -Math.abs(Math.sin(p * Math.PI * 2)) * 22;
            animSx = 1 - Math.abs(Math.sin(p * Math.PI * 2)) * 0.16; animSy = 1 + Math.abs(Math.sin(p * Math.PI * 2)) * 0.12;
          } else if (mt === "lunge_wild") {
            animOx = bell * 78; animOy = -Math.sin(p * Math.PI) * 20; animSx = 1 + bell * 0.20; animSy = 1 - bell * 0.10;
          } else if (mt === "lunge_whip") {
            animOx = bell * 36; animOy = -bell * 12; animSx = 1 + bell * 0.12;
          }
          if (a.attackAnim.timer === 0) a.attackAnim = null;
        }
        {
          const sp = spellPoseFor(this, a);
          if (sp && !(a.attackAnim && a.attackAnim.timer > 0)) {
            animOx += sp.ox; animOy += sp.oy; animSx *= sp.sx; animSy *= sp.sy;
          }
        }

        if (dnaFrame) {
          const drawSize = this.portrait ? 176 : (this.tallStage ? 150 : 112);
          // 敵方奇襲與撤退時，全隊一致轉向；神獸仍使用側面視角的鏡像。
          const scaleX = ((a.facingAway || a.fleeing) ? -1 : 1) * animSx;
          const dnaFi = !a.alive ? 0 : Math.floor((this.tick / 7) % 6);
          updateWeaponFx(a, actKey, dnaFi, this.tick, true);
          ctx.save();
          ctx.translate(a.x + animOx, a.y + animOy - drawSize * 0.44);
          ctx.scale(scaleX, animSy);
          drawWeaponFxBehind(ctx, a, actKey, dnaFi, drawSize, true);
          drawDNAAligned(ctx, dnaFrame, drawSize);
          drawWeaponFxFront(ctx, a, actKey, dnaFi, drawSize, true);
          ctx.restore();
        } else if (sheet.img.complete && sheet.img.naturalWidth > 0) {
          const f = !a.alive
            ? Math.min(sheet.frames - 1, Math.floor((this.tick / 10) % sheet.frames))
            : Math.floor((this.tick / 7) % sheet.frames);
          const drawSize = this.portrait ? 176 : (this.tallStage ? 150 : 112);
          const scaleX = ((a.facingAway || a.fleeing) ? -1 : 1) * animSx;
          updateWeaponFx(a, actKey, f, this.tick, false);
          const slimeImg = getWeaponFxSlimeImage(a, actKey, sheet);
          ctx.save();
          ctx.translate(a.x + animOx, a.y + animOy - drawSize * 0.44);
          ctx.scale(scaleX, animSy);
          drawWeaponFxBehind(ctx, a, actKey, f, drawSize, false);
          ctx.drawImage(slimeImg, f * sheet.size, 0, sheet.size, sheet.size, -drawSize / 2, -drawSize / 2, drawSize, drawSize);
          drawWeaponFxFront(ctx, a, actKey, f, drawSize, false);
          ctx.restore();
        } else {
          // 圖片載入中或失敗時的備援史萊姆輪廓，避免戰場空白
          ctx.save();
          ctx.fillStyle = a.member?.style === "style1" ? "#3b9ad9" : "#64c8e8";
          ctx.beginPath();
          ctx.ellipse(a.x, a.y - 16, 22, 17, 0, 0, Math.PI * 2);
          ctx.fill();
          ctx.restore();
        }

        // 名牌與等級
        ctx.fillStyle = "rgba(24, 16, 12, 0.72)";
        const npW = this.portrait ? 104 : 84;
        const npH = this.portrait ? 28 : 20;
        ctx.fillRect(a.x - npW / 2, a.y + 10, npW, npH);
        ctx.fillStyle = !a.alive ? "#ff8a80" : "#fff3d6";
        ctx.font = this.portrait ? "bold 20px serif" : "bold 14px serif";
        ctx.textAlign = "center";
        ctx.fillText(`${a.name}${!a.alive ? "✕" : ""}`, a.x, a.y + 10 + npH * 0.74);
        } catch (allyDrawErr) {
          console.warn("[renderCanvas] ally draw error:", allyDrawErr);
        }
      }

      // 繪製敵方原創無黑線色塊像素魔物（嚴格朝左面向我方；偷襲背對或大將逃跑時翻轉朝右；倒地播放死亡動畫）
      for (const e of this.state.enemies) {
        try {
        if (!e.alive) {
          if (e.deathTimer > 0) {
            e.deathTimer--;
            const dSheet = this.getEnemySheet(e.spriteDef || e.def, "death");
            const drawSize = Math.round((e.isCaptain ? 148 : 114) * (e.drawScale || 1));
            if (dSheet.img.complete && dSheet.img.naturalWidth > 0) {
              const progress = 1 - (e.deathTimer / 42);
              const f = Math.min(dSheet.frames - 1, Math.floor(progress * dSheet.frames));
              ctx.save();
              ctx.globalAlpha = Math.max(0.15, e.deathTimer / 42);
              ctx.drawImage(dSheet.img, f * dSheet.size, 0, dSheet.size, dSheet.size, e.x - drawSize / 2, e.y - drawSize + (dSheet.isMusha ? 22 + drawSize * (6 / 96) : 24), drawSize, drawSize);
              ctx.restore();
            }
          }
          continue;
        }
        if (e.fleeing) {
          e.x += 5.5;
        }
        if (e.actionTimer > 0) {
          e.actionTimer--;
          if (e.actionTimer === 0) e.action = "idle";
        }
        const sheet = this.getEnemySheet(e.spriteDef || e.def, e.action);
        const drawSize = Math.round((e.isCaptain ? 148 : 114) * (e.drawScale || 1));

        ctx.fillStyle = "rgba(42, 30, 20, 0.28)";
        ctx.beginPath();
        ctx.ellipse(e.x, e.y + 22, (e.isCaptain ? 44 : 32) * (e.drawScale || 1), 12 * (e.drawScale || 1), 0, 0, Math.PI * 2);
        ctx.fill();

        if (e.uid === this.state.selectedTargetUid) {
          ctx.strokeStyle = "#b82c22";
          ctx.lineWidth = 2.6;
          ctx.beginPath();
          ctx.ellipse(e.x, e.y + 22, (e.isCaptain ? 52 : 39) * (e.drawScale || 1), 15 * (e.drawScale || 1), 0, 0, Math.PI * 2);
          ctx.stroke();
        }

        if (sheet.img.complete && sheet.img.naturalWidth > 0) {
          const f = Math.floor((this.tick / 7) % sheet.frames);
          const flipRight = Boolean(e.facingAway || e.fleeing);
          ctx.save();
          const bottomGap = sheet.isMusha ? drawSize * (6 / 96) : 2;
          ctx.translate(e.x, e.y - drawSize * 0.5 + 22 + bottomGap);
          if (flipRight) ctx.scale(-1, 1);
          ctx.drawImage(sheet.img, f * sheet.size, 0, sheet.size, sheet.size, -drawSize / 2, -drawSize / 2, drawSize, drawSize);
          ctx.restore();
        } else {
          ctx.save();
          ctx.fillStyle = e.isCaptain ? "#8f2c24" : "#5a4638";
          ctx.beginPath();
          ctx.ellipse(e.x, e.y - 26, e.isCaptain ? 34 : 24, e.isCaptain ? 38 : 28, 0, 0, Math.PI * 2);
          ctx.fill();
          ctx.restore();
        }

        if (e.uid === this.state.selectedTargetUid) {
          // 選取目標：頭頂顯示名稱與體力（手機畫布較窄，字級放大以保持可讀）
          const fs = this.portrait ? 30 : (this.tallStage ? 22 : 17);
          const tag = e.row === "front" ? "前" : "後";
          const txt = "[" + tag + "] " + (e.shortName || e.name) + (e.isCaptain ? (this.state.isBoss ? "・頭目" : "・大將") : "") + "  " + Math.max(0, Math.round(e.hp)) + "/" + e.maxHp;
          ctx.save();
          ctx.font = "bold " + fs + "px serif";
          const tw = ctx.measureText(txt).width + fs;
          const th = fs * 1.5;
          let lx = Math.max(tw / 2 + 4, Math.min(this.canvas.width - tw / 2 - 4, e.x));
          let ly = e.y + 22 - drawSize * 0.92 - th - (e.isCaptain ? (this.portrait ? 44 : 26) : 4);
          {
            // 標籤固定在敵陣上方，不遮住任何敵人
            const tops = this.state.enemies.filter(x => x.alive).map(x => {
              const sz = Math.round((x.isCaptain ? 148 : 114) * (x.drawScale || 1));
              return x.y + 22 - sz * 0.92 - (x.isCaptain ? 46 : 0);
            });
            ly = Math.max(6, Math.min(...tops) - th - 14);
            const rights = this.state.enemies.filter(x => x.alive).map(x => x.x);
            lx = Math.max(tw / 2 + 4, Math.min(this.canvas.width - tw / 2 - 4, (Math.min(...rights) + Math.max(...rights)) / 2));
          }
          if (ly < 4) ly = 4;
          ctx.fillStyle = "rgba(28, 18, 12, 0.88)";
          ctx.fillRect(lx - tw / 2, ly, tw, th);
          ctx.strokeStyle = "#f2cf7e";
          ctx.lineWidth = this.portrait ? 3 : 1.8;
          ctx.strokeRect(lx - tw / 2, ly, tw, th);
          ctx.fillStyle = "#fff4dc";
          ctx.textAlign = "center";
          ctx.textBaseline = "middle";
          ctx.fillText(txt, lx, ly + th / 2 + 1);
          ctx.restore();
          ctx.strokeStyle = "#ffd76a";
          ctx.lineWidth = this.portrait ? 5 : 3;
          ctx.beginPath();
          ctx.ellipse(e.x, e.y + 22, (e.isCaptain ? 56 : 43) * (e.drawScale || 1), 17 * (e.drawScale || 1), 0, 0, Math.PI * 2);
          ctx.stroke();
        }

        if (e.isCaptain) {
          const capW = this.portrait ? 124 : 104;
          const capH = this.portrait ? 34 : 22;
          const bx = Math.min(this.canvas.width - capW - 4, Math.max(4, e.x - capW / 2));
          const by = e.y - drawSize - 2 - (this.portrait ? 8 : 0);
          ctx.fillStyle = "#b82c22";
          ctx.fillRect(bx, by, capW, capH);
          ctx.strokeStyle = "#f2cf7e";
          ctx.lineWidth = 1.4;
          ctx.strokeRect(bx, by, capW, capH);
          ctx.fillStyle = "#fff4dc";
          ctx.font = this.portrait ? "bold 22px serif" : "bold 12px serif";
          ctx.textAlign = "center";
          ctx.fillText(this.state.isBoss ? "【頭目】" : "【大將】", bx + capW / 2, by + capH * 0.7);
        }

        // HP 條
        const barW = Math.round((e.isCaptain ? 104 : 76) * (e.drawScale || 1));
        const bx = e.x - barW / 2;
        const by = e.y + 29;
        ctx.fillStyle = "rgba(35, 24, 18, 0.78)";
        ctx.fillRect(bx, by, barW, 7);
        ctx.fillStyle = e.isCaptain ? "#b82c22" : "#c88630";
        ctx.fillRect(bx + 1, by + 1, Math.max(0, (barW - 2) * (e.hp / e.maxHp)), 5);
        } catch (enemyDrawErr) {
          console.warn("[renderCanvas] enemy draw error:", enemyDrawErr);
        }
      }

      // 鬼頭蔡寶奇風格招式繪製在敵人圖層之上（確保翻滾逼近、龍捲旋轉與飛翔脚俯衝清晰不被敵人遮擋）
      for (const a of deferredChoiAllies) {
        try {
          if (a.actionTimer > 0 && a.alive) {
            a.actionTimer--;
            if (a.actionTimer === 0) a.action = a.hp < a.maxHp * 0.3 ? "dying" : "idle";
          }
          const actKey = !a.alive ? "ko_defeated" : a.action;
          const drawSize = this.portrait ? 176 : (this.tallStage ? 150 : 112);
          const isFighter = isFighterMotion(a.attackAnim?.type);
          const choiState = isFighter
            ? stepFighterMove(a, drawSize, W, H, this.tick)
            : stepChoiMove(a, drawSize, W, H, this.tick);
          if (!choiState) continue;

          const bodyAct = choiState.useRoundBody ? "idle" : actKey;
          const sheet = this.getSlimeSheet(a.member.style, bodyAct);
          const dna = getMemberDNA(a.member);
          let dnaFrame = null;
          if (dna) {
            const n = Math.max(1, dnaFrameCount(bodyAct || "idle", dna));
            const fi = !a.alive ? n - 1 : Math.floor(this.tick / 7) % n;
            dnaFrame = getDNAFrame(dna, bodyAct || "idle", fi, choiState.dnaView || "battle")
              || getDNAFrame(dna, bodyAct || "idle", fi, "battle");
          }
          const f = !a.alive
            ? Math.min(sheet.frames - 1, Math.floor((this.tick / 10) % sheet.frames))
            : Math.floor((this.tick / 7) % sheet.frames);
          const slimeImg = bodyAct === "idle" ? sheet.img : getWeaponFxSlimeImage(a, bodyAct, sheet);

          const drawSlimeBody = (c) => {
            c.imageSmoothingEnabled = false;
            if (dnaFrame) {
              drawDNAAligned(c, dnaFrame, drawSize);
            } else if (sheet.img.complete && sheet.img.naturalWidth > 0) {
              c.drawImage(slimeImg, f * sheet.size, 0, sheet.size, sheet.size, -drawSize / 2, -drawSize / 2, drawSize, drawSize);
            } else {
              c.fillStyle = a.member?.style === "style1" ? "#3b9ad9" : "#64c8e8";
              c.beginPath();
              c.ellipse(0, 0, 22, 17, 0, 0, Math.PI * 2);
              c.fill();
            }
          };

          if (isFighter) drawFighterWorldBack(ctx, choiState, drawSize, drawSlimeBody);
          else drawChoiWorldBack(ctx, choiState, drawSize, drawSlimeBody);

          ctx.save();
          ctx.imageSmoothingEnabled = false;
          ctx.translate(Math.round(a.x + choiState.ox), Math.round(a.y + choiState.oy - drawSize * 0.44));
          if (choiState.rot) ctx.rotate(choiState.rot);
          ctx.scale(choiState.sx, choiState.sy);
          if (isFighter) drawFighterWeaponBehind(ctx, choiState);
          else drawChoiClawsBehind(ctx, choiState);
          drawSlimeBody(ctx);
          if (isFighter) drawFighterWeaponFront(ctx, choiState);
          else drawChoiClawsFront(ctx, choiState, drawSize);
          ctx.restore();

          if (isFighter) drawFighterWorldFront(ctx, choiState, drawSize);
          else drawChoiWorldFront(ctx, choiState, drawSize);

          // 原位名牌
          ctx.fillStyle = "rgba(24, 16, 12, 0.72)";
          const npW = this.portrait ? 104 : 84;
          const npH = this.portrait ? 28 : 20;
          ctx.fillRect(a.x - npW / 2, a.y + 10, npW, npH);
          ctx.fillStyle = "#fff3d6";
          ctx.font = this.portrait ? "bold 20px serif" : "bold 14px serif";
          ctx.textAlign = "center";
          ctx.fillText(a.name, a.x, a.y + 10 + npH * 0.74);

          if (choiState.finished) a.attackAnim = null;
        } catch (choiDrawErr) {
          console.warn("[renderCanvas] choi draw error:", choiDrawErr);
        }
      }
    }

    // 銳利水墨斬擊與十職業專屬和風 VFX
    this.vfx = this.vfx.filter(v => {
      if (v.delay && v.delay > 0) {
        v.delay--;
        return true;
      }
      v.life--;
      const t = 1 - v.life / v.maxLife;
      const alpha = Math.max(0, 1 - t * 1.12);
      ctx.save();
      ctx.globalAlpha = alpha;

      if (v.kind === "class" && hitFxImage(v.fxType)) {
        const s = v.big ? 1.35 : 1.0;
        const elapsed = v.maxLife - v.life - 1;
        let contact = 0;
        if (v.fxType === "arrow_shot" || v.fxType === "arrow_rain") {
          contact = Math.round(v.maxLife * 0.45);
          if (elapsed < contact && v.fxType === "arrow_shot") {
            const p = Math.min(1, t * 1.85);
            const ax = v.fromX + (v.x - v.fromX) * p;
            const ay = v.fromY + (v.y - v.fromY) * p - Math.sin(p * Math.PI) * 28;
            const ang = Math.atan2(v.y - v.fromY, v.x - v.fromX);
            ctx.save(); ctx.translate(ax, ay); ctx.rotate(ang);
            ctx.strokeStyle = "#181312"; ctx.lineWidth = 4; ctx.beginPath(); ctx.moveTo(-22, 0); ctx.lineTo(14, 0); ctx.stroke();
            ctx.strokeStyle = "#f4d262"; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(-20, 0); ctx.lineTo(12, 0); ctx.stroke();
            ctx.fillStyle = "#fff4d0"; ctx.beginPath(); ctx.moveTo(16, 0); ctx.lineTo(6, -5); ctx.lineTo(6, 5); ctx.closePath(); ctx.fill();
            ctx.restore();
          } else if (elapsed < contact) {
            for (let i = -2; i <= 2; i++) {
              const ox = v.x + i * 24;
              const oy = v.y - 110 + t * 135;
              ctx.strokeStyle = "#181312"; ctx.lineWidth = 3.5;
              ctx.beginPath(); ctx.moveTo(ox - 12, oy - 26); ctx.lineTo(ox, oy); ctx.stroke();
              ctx.strokeStyle = "#f2cf68"; ctx.lineWidth = 1.8;
              ctx.beginPath(); ctx.moveTo(ox - 11, oy - 24); ctx.lineTo(ox, oy); ctx.stroke();
            }
          }
        } else if (v.fxType === "cannon_blast") {
          contact = Math.round(v.maxLife * 0.4);
          if (t < 0.35) {
            const mf = 1 - t / 0.35;
            ctx.fillStyle = "rgba(245,180,64,0.8)";
            ctx.beginPath(); ctx.arc(v.fromX + 12, v.fromY, 18 * mf * s, 0, Math.PI * 2); ctx.fill();
          }
          const p = Math.min(1, t * 2.4);
          if (p < 1) {
            const bx = v.fromX + (v.x - v.fromX) * p;
            const by = v.fromY + (v.y - v.fromY) * p - Math.sin(p * Math.PI) * 34;
            ctx.fillStyle = "#181312"; ctx.beginPath(); ctx.arc(bx, by, 7 * s, 0, Math.PI * 2); ctx.fill();
            ctx.fillStyle = "#f06828"; ctx.beginPath(); ctx.arc(bx - 5, by, 5 * s, 0, Math.PI * 2); ctx.fill();
          }
        }
        drawHitFx(ctx, v, hitFxImage(v.fxType), elapsed - contact);
      } else if (v.kind === "class") {
        const s = v.big ? 1.35 : 1.0;
        if (v.fxType === "slash_sword") {
          ctx.translate(v.x, v.y);
          for (const [ang, col] of [[-0.62, "#d03a2c"], [0.42, "#e5b848"]]) {
            ctx.save();
            ctx.rotate(ang);
            const len = (48 + t * 28) * s;
            ctx.strokeStyle = "#181312"; ctx.lineWidth = Math.max(2, 10 * s * (1 - t * 0.7)); ctx.lineCap = "round";
            ctx.beginPath(); ctx.moveTo(-len, 6); ctx.quadraticCurveTo(0, -22 * s, len, -6); ctx.stroke();
            ctx.strokeStyle = col; ctx.lineWidth = Math.max(1.2, 4.2 * s * (1 - t * 0.65));
            ctx.beginPath(); ctx.moveTo(-len * 0.88, 4); ctx.quadraticCurveTo(0, -17 * s, len * 0.9, -4); ctx.stroke();
            ctx.restore();
          }
        } else if (v.fxType === "thrust_spear") {
          const dx = v.x - v.fromX, dy = v.y - v.fromY;
          const ang = Math.atan2(dy, dx);
          const dist = Math.hypot(dx, dy);
          const prog = Math.min(1, t * 2.2);
          ctx.save();
          ctx.translate(v.fromX, v.fromY);
          ctx.rotate(ang);
          ctx.strokeStyle = "#181312"; ctx.lineWidth = Math.max(2, 11 * s * (1 - t * 0.75)); ctx.lineCap = "round";
          ctx.beginPath(); ctx.moveTo(dist * 0.15, 0); ctx.lineTo(dist * prog, 0); ctx.stroke();
          ctx.strokeStyle = "#f2cf68"; ctx.lineWidth = Math.max(1.5, 5 * s * (1 - t * 0.7));
          ctx.beginPath(); ctx.moveTo(dist * 0.25, 0); ctx.lineTo(dist * prog, 0); ctx.stroke();
          ctx.strokeStyle = "#fff7de"; ctx.lineWidth = Math.max(1, 2.2 * s * (1 - t * 0.6));
          ctx.beginPath(); ctx.moveTo(dist * 0.35, 0); ctx.lineTo(dist * prog, 0); ctx.stroke();
          ctx.restore();
          ctx.strokeStyle = "#f2cf68"; ctx.lineWidth = 2.6 * (1 - t * 0.6);
          ctx.beginPath(); ctx.ellipse(v.x - 16, v.y, 12 + t * 26 * s, 26 + t * 18 * s, 0, 0, Math.PI * 2); ctx.stroke();
        } else if (v.fxType === "arrow_shot") {
          const p = Math.min(1, t * 1.85);
          const ax = v.fromX + (v.x - v.fromX) * p;
          const ay = v.fromY + (v.y - v.fromY) * p - Math.sin(p * Math.PI) * 28;
          const ang = Math.atan2(v.y - v.fromY, v.x - v.fromX);
          const p0 = Math.max(0, p - 0.38);
          ctx.strokeStyle = "rgba(85,184,122,0.55)"; ctx.lineWidth = 3 * s;
          ctx.beginPath(); ctx.moveTo(v.fromX + (v.x - v.fromX) * p0, v.fromY + (v.y - v.fromY) * p0 - Math.sin(p0 * Math.PI) * 28); ctx.lineTo(ax, ay); ctx.stroke();
          ctx.save(); ctx.translate(ax, ay); ctx.rotate(ang);
          ctx.strokeStyle = "#181312"; ctx.lineWidth = 4; ctx.beginPath(); ctx.moveTo(-22, 0); ctx.lineTo(14, 0); ctx.stroke();
          ctx.strokeStyle = "#f4d262"; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(-20, 0); ctx.lineTo(12, 0); ctx.stroke();
          ctx.fillStyle = "#fff4d0"; ctx.beginPath(); ctx.moveTo(16, 0); ctx.lineTo(6, -5); ctx.lineTo(6, 5); ctx.closePath(); ctx.fill();
          ctx.restore();
          if (p >= 0.85) {
            const bt = (t - 0.45) / 0.55;
            ctx.strokeStyle = "#f4d262"; ctx.lineWidth = 2.5;
            ctx.beginPath(); ctx.arc(v.x, v.y, 8 + bt * 30 * s, 0, Math.PI * 2); ctx.stroke();
          }
        } else if (v.fxType === "arrow_rain") {
          for (let i = -2; i <= 2; i++) {
            const ox = v.x + i * 24;
            const oy = v.y - 110 + t * 135;
            ctx.strokeStyle = "#181312"; ctx.lineWidth = 3.5;
            ctx.beginPath(); ctx.moveTo(ox - 12, oy - 26); ctx.lineTo(ox, oy); ctx.stroke();
            ctx.strokeStyle = "#f2cf68"; ctx.lineWidth = 1.8;
            ctx.beginPath(); ctx.moveTo(ox - 11, oy - 24); ctx.lineTo(ox, oy); ctx.stroke();
          }
        } else if (v.fxType === "cannon_blast") {
          if (t < 0.35) {
            const mf = 1 - t / 0.35;
            ctx.fillStyle = "rgba(245,180,64,0.8)";
            ctx.beginPath(); ctx.arc(v.fromX + 12, v.fromY, 18 * mf * s, 0, Math.PI * 2); ctx.fill();
          }
          const p = Math.min(1, t * 2.4);
          if (p < 1) {
            const bx = v.fromX + (v.x - v.fromX) * p;
            const by = v.fromY + (v.y - v.fromY) * p - Math.sin(p * Math.PI) * 34;
            ctx.fillStyle = "#181312"; ctx.beginPath(); ctx.arc(bx, by, 7 * s, 0, Math.PI * 2); ctx.fill();
            ctx.fillStyle = "#f06828"; ctx.beginPath(); ctx.arc(bx - 5, by, 5 * s, 0, Math.PI * 2); ctx.fill();
          } else {
            const bt = (t - 0.4) / 0.6;
            const rad = (18 + bt * 56) * s;
            const grad = ctx.createRadialGradient(v.x, v.y, 4, v.x, v.y, rad);
            grad.addColorStop(0, "rgba(255,244,196,0.95)");
            grad.addColorStop(0.45, "rgba(230,86,36,0.85)");
            grad.addColorStop(0.85, "rgba(32,22,18,0.55)");
            grad.addColorStop(1, "rgba(0,0,0,0)");
            ctx.fillStyle = grad;
            ctx.beginPath(); ctx.arc(v.x, v.y, rad, 0, Math.PI * 2); ctx.fill();
            ctx.strokeStyle = "#f2b840"; ctx.lineWidth = 3 * (1 - bt);
            ctx.beginPath(); ctx.arc(v.x, v.y, rad * 1.15, 0, Math.PI * 2); ctx.stroke();
          }
        } else if (v.fxType === "sweep_naginata") {
          ctx.translate(v.x, v.y);
          const rx = (v.wide ? 86 : 56) * s * (0.75 + t * 0.45);
          const ry = 36 * s;
          ctx.strokeStyle = "#181312"; ctx.lineWidth = Math.max(2, 11 * s * (1 - t * 0.72)); ctx.lineCap = "round";
          ctx.beginPath(); ctx.ellipse(0, 0, rx, ry, -0.18, Math.PI * 0.92, Math.PI * 2.08); ctx.stroke();
          ctx.strokeStyle = "#84d4ec"; ctx.lineWidth = Math.max(1.5, 5.2 * s * (1 - t * 0.68));
          ctx.beginPath(); ctx.ellipse(0, 0, rx * 0.96, ry * 0.94, -0.18, Math.PI * 0.95, Math.PI * 2.05); ctx.stroke();
          ctx.strokeStyle = "#f5a4bc"; ctx.lineWidth = Math.max(1, 2.5 * s * (1 - t * 0.6));
          ctx.beginPath(); ctx.ellipse(0, 6, rx * 0.85, ry * 0.8, -0.18, Math.PI * 1.0, Math.PI * 2.0); ctx.stroke();
        } else if (v.fxType === "hammer_slam") {
          const rad = (20 + t * 58) * s;
          ctx.strokeStyle = "#181312"; ctx.lineWidth = 4 * (1 - t * 0.6);
          for (let k = 0; k < 6; k++) {
            const a = (Math.PI * 2 * k) / 6 + 0.25;
            ctx.beginPath();
            ctx.moveTo(v.x, v.y + 10);
            ctx.lineTo(v.x + Math.cos(a) * rad * 0.55, v.y + 10 + Math.sin(a) * rad * 0.28);
            ctx.lineTo(v.x + Math.cos(a + 0.14) * rad, v.y + 10 + Math.sin(a + 0.14) * rad * 0.42);
            ctx.stroke();
          }
          ctx.strokeStyle = "#d8922c"; ctx.lineWidth = Math.max(1.5, 6 * s * (1 - t * 0.7));
          ctx.beginPath(); ctx.ellipse(v.x, v.y + 10, rad, rad * 0.36, 0, 0, Math.PI * 2); ctx.stroke();
          ctx.fillStyle = "rgba(240,180,70,0.45)";
          ctx.beginPath(); ctx.arc(v.x, v.y - 6, 22 * s * (1 - t), 0, Math.PI * 2); ctx.fill();
        } else if (v.fxType === "fist_combo") {
          const ox = ((v.hitIdx % 3) - 1) * 18;
          const oy = ((v.hitIdx % 2) - 0.5) * 18;
          const rad = (12 + t * 36) * s;
          ctx.strokeStyle = "#181312"; ctx.lineWidth = 5 * (1 - t * 0.7);
          ctx.beginPath(); ctx.arc(v.x + ox, v.y + oy, rad, 0, Math.PI * 2); ctx.stroke();
          ctx.strokeStyle = "#f4c446"; ctx.lineWidth = 2.8 * (1 - t * 0.6);
          ctx.beginPath(); ctx.arc(v.x + ox, v.y + oy, rad * 0.78, 0, Math.PI * 2); ctx.stroke();
          for (let k = 0; k < 4; k++) {
            const a = k * Math.PI * 0.5 + 0.4 + v.hitIdx * 0.5;
            ctx.strokeStyle = "#fff5d4"; ctx.lineWidth = 2;
            ctx.beginPath();
            ctx.moveTo(v.x + ox + Math.cos(a) * rad * 0.4, v.y + oy + Math.sin(a) * rad * 0.4);
            ctx.lineTo(v.x + ox + Math.cos(a) * rad * 1.25, v.y + oy + Math.sin(a) * rad * 1.25);
            ctx.stroke();
          }
        } else if (v.fxType === "fan_dance" || v.fxType === "kagura_halo") {
          const rad = (16 + t * 44) * s;
          ctx.strokeStyle = "#eb7da8"; ctx.lineWidth = Math.max(1.5, 5 * s * (1 - t * 0.65));
          ctx.beginPath(); ctx.arc(v.x, v.y, rad, -Math.PI * 0.85, Math.PI * 0.15); ctx.stroke();
          ctx.strokeStyle = "#f4ce64"; ctx.lineWidth = Math.max(1.2, 3.2 * s * (1 - t * 0.6));
          ctx.beginPath(); ctx.arc(v.x, v.y, rad * 0.75, Math.PI * 0.1, Math.PI * 1.15); ctx.stroke();
          for (let k = 0; k < 5; k++) {
            const a = t * 4.5 + (Math.PI * 2 * k) / 5;
            ctx.fillStyle = k % 2 === 0 ? "#f8b4cc" : "#ffe68a";
            ctx.beginPath(); ctx.ellipse(v.x + Math.cos(a) * rad * 0.9, v.y + Math.sin(a) * rad * 0.55, 5, 2.5, a, 0, Math.PI * 2); ctx.fill();
          }
        } else if (v.fxType === "oni_claw") {
          ctx.translate(v.x, v.y);
          for (let k = -1; k <= 1; k++) {
            const len = (42 + t * 24) * s;
            ctx.save();
            ctx.translate(k * 12, k * 8);
            ctx.rotate(-0.68);
            ctx.strokeStyle = "#140c0c"; ctx.lineWidth = Math.max(2, 8 * s * (1 - t * 0.7)); ctx.lineCap = "round";
            ctx.beginPath(); ctx.moveTo(-len, 0); ctx.quadraticCurveTo(0, -10, len, 0); ctx.stroke();
            ctx.strokeStyle = "#c82020"; ctx.lineWidth = Math.max(1.2, 3.5 * s * (1 - t * 0.65));
            ctx.beginPath(); ctx.moveTo(-len * 0.9, 0); ctx.quadraticCurveTo(0, -8, len * 0.9, 0); ctx.stroke();
            ctx.restore();
          }
        } else if (v.fxType === "whip_seal") {
          ctx.strokeStyle = "#181312"; ctx.lineWidth = Math.max(2, 7.5 * s * (1 - t * 0.7)); ctx.lineCap = "round";
          ctx.beginPath();
          ctx.moveTo(v.fromX + 18, v.fromY);
          const mx = (v.fromX + v.x) * 0.5;
          ctx.bezierCurveTo(mx - 40, v.fromY - 46 * s, mx + 40, v.y + 42 * s, v.x, v.y);
          ctx.stroke();
          ctx.strokeStyle = "#9b70f0"; ctx.lineWidth = Math.max(1.5, 3.8 * s * (1 - t * 0.65));
          ctx.stroke();
          for (let k = 0; k < 2; k++) {
            const fx = v.x + (k === 0 ? -20 : 20) + Math.cos(t * 5 + k) * 8;
            const fy = v.y - 16 - t * 20 + k * 14;
            ctx.save(); ctx.translate(fx, fy); ctx.rotate(t * 2.2 * (k === 0 ? 1 : -1));
            ctx.fillStyle = "#f7ead0"; ctx.strokeStyle = "#181312"; ctx.lineWidth = 1.4;
            ctx.fillRect(-6, -10, 12, 20); ctx.strokeRect(-6, -10, 12, 20);
            ctx.fillStyle = "#b82c22"; ctx.fillRect(-2, -6, 4, 12);
            ctx.restore();
          }
        }
      } else {
        ctx.translate(v.x, v.y);
        ctx.rotate(v.angle);
        const len = v.radius * (0.75 + t * 0.55);
        ctx.strokeStyle = "#181312";
        ctx.lineWidth = Math.max(1.5, (v.style === "ougi" || v.style === "combo" ? 13 : 8) * (1 - t * 0.75));
        ctx.lineCap = "round";
        ctx.beginPath(); ctx.moveTo(-len, 4); ctx.quadraticCurveTo(0, -14, len, -4); ctx.stroke();
        ctx.strokeStyle = v.customColor || (v.style === "ougi" ? "#e0b34c" : "#d03a2c");
        ctx.lineWidth = Math.max(1, (v.style === "ougi" || v.style === "combo" ? 5 : 2.8) * (1 - t * 0.7));
        ctx.beginPath(); ctx.moveTo(-len * 0.85, 2); ctx.quadraticCurveTo(0, -11, len * 0.9, -2); ctx.stroke();
      }
      ctx.restore();

      for (const d of v.drops) {
        d.x += d.vx; d.y += d.vy; d.vy += 0.14;
        ctx.fillStyle = d.color;
        ctx.globalAlpha = alpha;
        ctx.beginPath(); ctx.arc(d.x, d.y, d.r, 0, Math.PI * 2); ctx.fill();
      }
      ctx.globalAlpha = 1;
      return v.life > 0;
    });

    drawSpellFront(this, ctx);
    // 傷害／忠誠／狀態浮字
    this.popups = this.popups.filter(p => {
      p.life--;
      p.y += p.vy;
      ctx.save();
      ctx.globalAlpha = Math.min(1, p.life / 16);
      ctx.font = "bold 20px serif";
      ctx.textAlign = "center";
      ctx.strokeStyle = "#f7efe0";
      ctx.lineWidth = 4;
      ctx.strokeText(p.text, p.x, p.y);
      ctx.fillStyle = p.color;
      ctx.fillText(p.text, p.x, p.y);
      ctx.restore();
      return p.life > 0;
    });

    // 橫幅（奇襲先制 / 合體詠唱爆發 / 大將逃跑）
    if (this.banner && this.banner.timer > 0) {
      this.banner.timer--;
      ctx.save();
      ctx.globalAlpha = Math.min(1, this.banner.timer / 18);
      ctx.fillStyle = "rgba(26,18,14,0.88)";
      ctx.fillRect(W / 2 - 250, 18, 500, 44);
      ctx.strokeStyle = "#e0b34c";
      ctx.lineWidth = 2;
      ctx.strokeRect(W / 2 - 250, 18, 500, 44);
      ctx.fillStyle = "#fff3d6";
      ctx.font = "bold 20px serif";
      ctx.textAlign = "center";
      ctx.fillText(this.banner.text, W / 2, 47);
      ctx.restore();
    }

    ctx.restore();
  }

  closeSubmenus() {
    if (!this.state) return;
    this.state.showComboMenu = false;
    this.state.showSpellMenu = false;
    this.state.showItemMenu = false;
    this.state.showSwapMenu = false;
    this.renderHUD();
  }

  toggleSwapMenu() {
    if (!this.state || this.state.busy || this.state.phase !== "active") return;
    this.state.showSwapMenu = !this.state.showSwapMenu;
    this.state.showComboMenu = false;
    this.state.showSpellMenu = false;
    this.state.showItemMenu = false;
    this.renderHUD();
  }

  toggleCannonMode() {
    const actor = this.getActiveActor();
    if (!actor || actor.side !== "ally") return;
    const ally = actor.ref;
    ally.cannonMode = ally.cannonMode === "single" ? "scatter" : "single";
    this.state.logLine = `【${ally.name}】將大筒彈種切換為【${ally.cannonMode === "single" ? "單發集中" : "散彈全體"}】！（不消耗行動回合）`;
    this.renderHUD();
  }

  swapWeaponInBattle(weaponId) {
    const actor = this.getActiveActor();
    if (!actor || actor.side !== "ally" || !weaponId) return;
    const ally = actor.ref;
    const item = getItemById(weaponId, this.state.customItems);
    if (!item || item.slot !== "weapon") return;
    if (!ally.member.equipment) ally.member.equipment = {};
    const prevId = ally.member.equipment.weapon;
    if (prevId === weaponId) {
      this.state.showSwapMenu = false;
      this.renderHUD();
      return;
    }
    const inv = this.state.inventory;
    const idx = inv.indexOf(weaponId);
    if (idx >= 0) inv.splice(idx, 1);
    if (prevId) inv.push(prevId);
    ally.member.equipment.weapon = weaponId;
    const tot = getMemberTotalStats(ally.member, this.state.customItems, true);
    ally.atk = tot.atk;
    ally.def = tot.def;
    ally.mag = tot.mag;
    ally.spd = tot.spd;
    this.state.showSwapMenu = false;
    this.spawnPopup(ally.x, ally.y - 54, `換裝：${item.name}`, "#d4a84b");
    this.state.logLine = `【${ally.name}】於戰鬥中迅速換裝【${item.name}】（攻 ${Math.round(ally.atk)}｜術 ${Math.round(ally.mag)}），不消耗行動回合！`;
    this.renderHUD();
  }

  showBossDialogue(stage, onContinue) {
    const bs = this.state?.bossStaging;
    const overlay = document.getElementById("boss-stage-overlay");
    if (!bs || !overlay) { onContinue?.(); return; }
    const titleEl = document.getElementById("boss-stage-title");
    const nameEl = document.getElementById("boss-stage-name");
    const lineEl = document.getElementById("boss-stage-line");
    const btn = document.getElementById("btn-boss-stage-next");
    if (titleEl) titleEl.textContent = stage === "intro" ? (bs.title || "迷宮鎮守鬼神・現身") : "鬼神討伐成功";
    if (nameEl) nameEl.textContent = bs.name || "鎮守鬼神";
    if (lineEl) lineEl.textContent = stage === "intro" ? (bs.intro || "「接下吾之試煉吧！」") : (bs.defeat || "「好耀眼的血脈戰意……」");
    if (btn) btn.textContent = stage === "intro" ? "拔刃迎戰！" : "收下戰利品";
    overlay.classList.remove("hidden");
    const proceed = () => {
      overlay.classList.add("hidden");
      onContinue?.();
    };
    if (btn) btn.onclick = proceed;
  }

}
