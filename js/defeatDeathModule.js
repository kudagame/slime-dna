import { ancestorBlessingTotals } from "./ancestorBlessings.js?v=0.7.25";
// defeatDeathModule.js — 《帶著我的DNA前進吧》戰敗懲罰、健康度與死亡臨終託付獨立模組
// 純 ESM、零外部依賴，可直接由 battleEngine.js 與 app.js 導入串接

export const HEALTH_CONFIG = Object.freeze({
  MAX_HEALTH: 100,
  KO_HEALTH_PENALTY: 45,          // 戰鬥中 HP 歸 0 立即扣除健康度
  WIPE_EXTRA_HEALTH_PENALTY: 20,  // 全滅撤退時全隊額外扣除健康度
  WEAKENED_THRESHOLD: 50,         // 健康度 < 50 進入虛弱（攻防 -20%）
  WEAKENED_STAT_MULT: 0.8,
  CRITICAL_THRESHOLD: 25,         // 健康度 < 25 戰後觸發重傷折壽
  CRITICAL_LIFESPAN_LOSS_MIN: 2,  // 重傷折壽最少 -2 月
  CRITICAL_LIFESPAN_LOSS_MAX: 3,  // 重傷折壽最多 -3 月
  WIPE_CURRENCY_LOSS_RATE: 0.3,   // 全滅損失 30% 銀兩與奉納點
  REST_BASE_RECOVERY: 35,         // 屋敷休養基礎回復 +35
  REST_PER_LEVEL_BONUS: 5,        // 百草茶屋每級額外 +5（上限 +50）
  REST_MAX_RECOVERY: 50,
});

export const SLIME_DEFEAT_SPRITES = Object.freeze({
  style1: {
    tribeName: "蠻族",
    ko_defeated: {
      sheet64: "assets/slime_v8_rig/style1/actions/ko_defeated/ko_defeated_sheet_64.png",
      sheet256: "assets/slime_v8_rig/style1/actions/ko_defeated/ko_defeated_sheet_256.png",
      gif4x: "assets/slime_v8_rig/style1/actions/ko_defeated/ko_defeated_4x.gif",
      frames: 6,
      fps: 6,
    },
    dying_elder: {
      sheet64: "assets/slime_v8_rig/style1/actions/dying_elder/dying_elder_sheet_64.png",
      sheet256: "assets/slime_v8_rig/style1/actions/dying_elder/dying_elder_sheet_256.png",
      gif4x: "assets/slime_v8_rig/style1/actions/dying_elder/dying_elder_4x.gif",
      frames: 6,
      fps: 5,
    },
    defend: {
      sheet64: "assets/slime_v8_rig/style1/actions/defend/defend_sheet_64.png",
      sheet256: "assets/slime_v8_rig/style1/actions/defend/defend_sheet_256.png",
      gif4x: "assets/slime_v8_rig/style1/actions/defend/defend_4x.gif",
      frames: 4,
      fps: 6,
    },
    retreat: {
      sheet64: "assets/slime_v8_rig/style1/actions/retreat/retreat_sheet_64.png",
      sheet256: "assets/slime_v8_rig/style1/actions/retreat/retreat_sheet_256.png",
      gif4x: "assets/slime_v8_rig/style1/actions/retreat/retreat_4x.gif",
      frames: 4,
      fps: 10,
    },
  },
  style2: {
    tribeName: "靈族",
    ko_defeated: {
      sheet64: "assets/slime_v8_rig/style2/actions/ko_defeated/ko_defeated_sheet_64.png",
      sheet256: "assets/slime_v8_rig/style2/actions/ko_defeated/ko_defeated_sheet_256.png",
      gif4x: "assets/slime_v8_rig/style2/actions/ko_defeated/ko_defeated_4x.gif",
      frames: 6,
      fps: 6,
    },
    dying_elder: {
      sheet64: "assets/slime_v8_rig/style2/actions/dying_elder/dying_elder_sheet_64.png",
      sheet256: "assets/slime_v8_rig/style2/actions/dying_elder/dying_elder_sheet_256.png",
      gif4x: "assets/slime_v8_rig/style2/actions/dying_elder/dying_elder_4x.gif",
      frames: 6,
      fps: 5,
    },
    defend: {
      sheet64: "assets/slime_v8_rig/style2/actions/defend/defend_sheet_64.png",
      sheet256: "assets/slime_v8_rig/style2/actions/defend/defend_sheet_256.png",
      gif4x: "assets/slime_v8_rig/style2/actions/defend/defend_4x.gif",
      frames: 4,
      fps: 6,
    },
    retreat: {
      sheet64: "assets/slime_v8_rig/style2/actions/retreat/retreat_sheet_64.png",
      sheet256: "assets/slime_v8_rig/style2/actions/retreat/retreat_sheet_256.png",
      gif4x: "assets/slime_v8_rig/style2/actions/retreat/retreat_4x.gif",
      frames: 4,
      fps: 10,
    },
  },
});

const LAST_WORDS_BY_PERSONALITY = Object.freeze({
  hot_blooded: {
    battle_kia: "可惡……魂核快撐不住了！這份戰意就交給下一個後代吧，替我斬開前路！",
    lifespan_end: "燃燒到最後一刻，這輩子打得夠痛快了！接下來的戰場，交給下一個後代吧！",
  },
  gentle: {
    battle_kia: "能為大家擋下這一擊……已經足夠了。我的魂力就交給下一個後代吧，請好好活下去。",
    lifespan_end: "看著一族的燈火越來越亮，我也能安心閉眼了……未來就交給下一個後代吧。",
  },
  calm: {
    battle_kia: "判斷失誤了嗎……但血脈不會在此斷絕。把我的記憶與能量，交給下一個後代吧。",
    lifespan_end: "時辰已至，這副果凍之軀也該歸於星塵了。破咒的重任，就交給下一個後代吧。",
  },
  playful: {
    battle_kia: "嗚哇……這次真的栽了呢……嘿嘿，剩下的冒險就交給下一個後代吧，別輸喔！",
    lifespan_end: "呼啊，玩夠了也打夠了～這顆閃亮的魂核，就當作禮物交給下一個後代吧！",
  },
  proud: {
    battle_kia: "哼……竟然會在這種地方倒下。記住這份恥辱，把我的驕傲與魂力交給下一個後代吧！",
    lifespan_end: "吾之血脈絕不會就此止步。抬起頭，將這份王者的戰意交給下一個後代吧！",
  },
  melancholic: {
    battle_kia: "櫻花……落得比想像中還快呢。我的魂力就交給下一個後代吧……別讓這把火熄滅。",
    lifespan_end: "短暫的一生就像一陣櫻嵐……但只要血脈相連就不會消失，交給下一個後代吧。",
  },
});

const DEFAULT_LAST_WORDS = Object.freeze({
  battle_kia: "我的魂力就交給下一個後代吧……別讓這把火熄滅。",
  lifespan_end: "我的使命已經完成……破除詛咒的道路，就交給下一個後代吧。",
});

function clamp(val, min, max) {
  return Math.max(min, Math.min(max, val));
}

export function getMemberTribeName(member) {
  return member?.style === "style1" ? "蠻族" : "靈族";
}

export function getDefeatSpriteInfo(member, actionKey = "ko_defeated") {
  const styleKey = member?.style === "style1" ? "style1" : "style2";
  const bucket = SLIME_DEFEAT_SPRITES[styleKey];
  return bucket[actionKey] || bucket.ko_defeated;
}

/**
 * 查詢族人目前的健康度階級與能力懲罰
 */
export function getHealthStatus(member) {
  const health = clamp(Math.round(member?.health ?? HEALTH_CONFIG.MAX_HEALTH), 0, HEALTH_CONFIG.MAX_HEALTH);
  if (health <= 0) {
    return {
      id: "fallen",
      label: "魂核熄滅",
      health,
      atkDefMult: 0,
      weakened: true,
      critical: true,
      riskOfLifespanLoss: true,
      color: "#8B1E1E",
    };
  }
  if (health < HEALTH_CONFIG.CRITICAL_THRESHOLD) {
    return {
      id: "critical",
      label: "瀕危重傷",
      health,
      atkDefMult: HEALTH_CONFIG.WEAKENED_STAT_MULT,
      weakened: true,
      critical: true,
      riskOfLifespanLoss: true,
      color: "#C62828",
    };
  }
  if (health < HEALTH_CONFIG.WEAKENED_THRESHOLD) {
    return {
      id: "weakened",
      label: "虛弱倦怠",
      health,
      atkDefMult: HEALTH_CONFIG.WEAKENED_STAT_MULT,
      weakened: true,
      critical: false,
      riskOfLifespanLoss: false,
      color: "#D87A16",
    };
  }
  if (health < 75) {
    return {
      id: "fatigued",
      label: "微恙",
      health,
      atkDefMult: 1.0,
      weakened: false,
      critical: false,
      riskOfLifespanLoss: false,
      color: "#8D7B48",
    };
  }
  return {
    id: "vigorous",
    label: "氣勢充沛",
    health,
    atkDefMult: 1.0,
    weakened: false,
    critical: false,
    riskOfLifespanLoss: false,
    color: "#2E7D5B",
  };
}

/**
 * 計算套用健康度懲罰後的實戰攻防數值（健康度 < 50 時攻防 -20%）
 */
function scaleHealth(v) {
  return ancestorBlessingTotals().count > 0 ? v : Math.round(v);
}

export function getEffectiveCombatStats(member, baseStats = null) {
  const src = baseStats || member?.stats || {};
  const status = getHealthStatus(member);
  const mult = status.atkDefMult > 0 ? status.atkDefMult : HEALTH_CONFIG.WEAKENED_STAT_MULT;
  return {
    ...src,
    atk: Math.max(1, scaleHealth((src.atk ?? 10) * mult)),
    def: Math.max(1, scaleHealth((src.def ?? 8) * mult)),
    healthStatus: status,
  };
}

/**
 * 戰鬥中單體 HP 歸 0 時觸發：
 * - 狀態轉為戰鬥不能（切換 ko_defeated 精靈）
 * - 健康度立即 -45（最低為 0）
 */
export function applyBattleKO(member) {
  const before = clamp(Math.round(member.health ?? HEALTH_CONFIG.MAX_HEALTH), 0, HEALTH_CONFIG.MAX_HEALTH);
  const after = Math.max(0, before - HEALTH_CONFIG.KO_HEALTH_PENALTY);
  member.health = after;
  if (member.stats) {
    member.stats.hp = 0;
  }
  member.battleStatus = "ko";
  member.battleKOCount = (member.battleKOCount || 0) + 1;

  const status = getHealthStatus(member);
  const sprite = getDefeatSpriteInfo(member, "ko_defeated");
  const diedImmediately = after <= 0;

  return {
    memberId: member.id,
    memberName: member.name,
    tribeName: getMemberTribeName(member),
    koTriggered: true,
    battleStatus: "ko",
    spriteAction: "ko_defeated",
    sprite,
    healthBefore: before,
    healthAfter: after,
    healthDelta: after - before,
    healthStatus: status,
    diedImmediately,
    battleLog: diedImmediately
      ? `${member.name} 倒下後魂核徹底熄滅（健康度 ${before} → 0），陷入殞落危機！`
      : `${member.name} 陷入戰鬥不能！健康度大幅下滑（${before} → ${after}）。`,
  };
}

/**
 * 戰後健康度與重傷折壽結算：
 * - 健康度 < 25 且仍在生：觸發「重傷折壽」，殘壽額外 -2～-3 月
 * - 健康度歸 0 或 殘壽歸 0（ageMonths >= lifespanMonths）：判定「戰死／殞落」
 */
export function resolvePostBattleHealth(party, options = {}) {
  const rng = typeof options.rng === "function" ? options.rng : Math.random;
  const results = [];
  const fallenMembers = [];

  for (const m of party || []) {
    if (!m || m.alive === false) continue;

    const health = clamp(Math.round(m.health ?? HEALTH_CONFIG.MAX_HEALTH), 0, HEALTH_CONFIG.MAX_HEALTH);
    m.health = health;

    let lifespanLost = 0;
    let criticalInjury = false;

    if (health > 0 && health < HEALTH_CONFIG.CRITICAL_THRESHOLD) {
      criticalInjury = true;
      const span = HEALTH_CONFIG.CRITICAL_LIFESPAN_LOSS_MAX - HEALTH_CONFIG.CRITICAL_LIFESPAN_LOSS_MIN + 1;
      lifespanLost = HEALTH_CONFIG.CRITICAL_LIFESPAN_LOSS_MIN + Math.floor(rng() * span);
      m.lifespanMonths = Math.max(m.ageMonths ?? 0, (m.lifespanMonths ?? 20) - lifespanLost);
    }

    const remainMonths = Math.max(0, (m.lifespanMonths ?? 20) - (m.ageMonths ?? 0));
    const died = health <= 0 || remainMonths <= 0;
    const causeOfDeath = died ? (health <= 0 ? "battle_kia" : "lifespan_end") : null;

    if (died) {
      fallenMembers.push({ member: m, causeOfDeath });
    } else if (m.battleStatus === "ko") {
      // 未戰死者撤回後解除戰鬥不能標記，保留重傷健康度與極低殘血
      m.battleStatus = "active";
      if (m.stats && m.stats.hp <= 0) {
        m.stats.hp = 1;
      }
    }

    results.push({
      memberId: m.id,
      memberName: m.name,
      health,
      healthStatus: getHealthStatus(m),
      criticalInjury,
      lifespanLost,
      remainMonths,
      died,
      causeOfDeath,
      summary: died
        ? `${m.name} 傷勢過重，魂核光芒急速消散……`
        : criticalInjury
          ? `${m.name} 重傷折壽（殘壽 -${lifespanLost} 月，剩餘 ${remainMonths} 月），務必立刻休養！`
          : null,
    });
  }

  return {
    entries: results,
    fallenMembers,
    hasCasualties: fallenMembers.length > 0,
  };
}

/**
 * 屋敷「族人休養」：恢復健康度 +35～+50，並補滿 HP / MP
 */
export function applyManorRest(members, townItemLevel = 1) {
  const lv = Math.max(1, Number(townItemLevel) || 1);
  const recovery = Math.min(
    HEALTH_CONFIG.REST_MAX_RECOVERY,
    HEALTH_CONFIG.REST_BASE_RECOVERY + (lv - 1) * HEALTH_CONFIG.REST_PER_LEVEL_BONUS
  );
  const healed = [];

  for (const m of members || []) {
    if (!m || m.alive === false) continue;
    const before = clamp(Math.round(m.health ?? HEALTH_CONFIG.MAX_HEALTH), 0, HEALTH_CONFIG.MAX_HEALTH);
    const after = clamp(before + recovery, 0, HEALTH_CONFIG.MAX_HEALTH);
    m.health = after;
    m.battleStatus = "active";
    if (m.stats) {
      m.stats.hp = m.stats.maxHp ?? m.stats.hp;
      m.stats.mp = m.stats.maxMp ?? m.stats.mp;
    }
    healed.push({
      memberId: m.id,
      memberName: m.name,
      healthBefore: before,
      healthAfter: after,
      recovered: after - before,
      healthStatus: getHealthStatus(m),
    });
  }

  return {
    recoveryCap: recovery,
    healed,
    log: `全族在屋敷靜心休養，體力與魂力回復，健康度提升 +${recovery}。`,
  };
}

/**
 * 全滅戰敗懲罰結算：
 * - 失去本次迷宮尚未帶回的戰利品
 * - 損失 30% 銀兩與 30% 奉納點
 * - 全隊出陣族人健康度額外 -20
 * - 強制撤回屋敷並推進 1 個月
 * - 結算重傷折壽與戰死名單
 */
export function resolvePartyWipe(state, dungeonRun = {}, options = {}) {
  const party = options.party || (state.members || []).filter(m => m && m.alive !== false).slice(0, 4);

  const lostLoot = Array.isArray(dungeonRun.pendingLoot) ? [...dungeonRun.pendingLoot] : [];
  if (Array.isArray(dungeonRun.pendingLoot)) {
    dungeonRun.pendingLoot.length = 0;
  }

  const moneyBefore = Math.max(0, Math.round(state.money ?? 0));
  const devotionBefore = Math.max(0, Math.round(state.devotion ?? 0));
  const moneyLost = Math.floor(moneyBefore * HEALTH_CONFIG.WIPE_CURRENCY_LOSS_RATE);
  const devotionLost = Math.floor(devotionBefore * HEALTH_CONFIG.WIPE_CURRENCY_LOSS_RATE);

  state.money = Math.max(0, moneyBefore - moneyLost);
  state.devotion = Math.max(0, devotionBefore - devotionLost);

  const partyPenalties = [];
  for (const m of party) {
    if (!m || m.alive === false) continue;
    const before = clamp(Math.round(m.health ?? HEALTH_CONFIG.MAX_HEALTH), 0, HEALTH_CONFIG.MAX_HEALTH);
    const after = Math.max(0, before - HEALTH_CONFIG.WIPE_EXTRA_HEALTH_PENALTY);
    m.health = after;
    partyPenalties.push({
      memberId: m.id,
      memberName: m.name,
      healthBefore: before,
      healthAfter: after,
      extraDelta: after - before,
    });
  }

  const postBattle = resolvePostBattleHealth(party, options);
  const dungeonName = dungeonRun.dungeonName || "迷宮深處";

  const headline = "全軍潰敗・緊急撤回屋敷";
  const narrative =
    `在${dungeonName}遭遇強敵圍攻，出陣小隊全數倒下。協助者拼死將重傷的族人帶回屋敷，` +
    `遺失了所有尚未帶回的戰利品，並折損了 ${moneyLost} 銀兩與 ${devotionLost} 奉納點。`;

  return {
    wiped: true,
    dungeonName,
    headline,
    narrative,
    forceReturnToManor: true,
    advanceMonthCount: 1,
    lostLootCount: lostLoot.length,
    lostLoot,
    moneyBefore,
    moneyLost,
    moneyAfter: state.money,
    devotionBefore,
    devotionLost,
    devotionAfter: state.devotion,
    partyPenalties,
    postBattle,
    fallenMembers: postBattle.fallenMembers,
  };
}

/**
 * 篩選並排序當主繼承人候選名單（依世代表現、正值盛年、總戰力排序）
 */
export function getHeirCandidates(state, dyingMemberId) {
  const living = (state.members || []).filter(m => m && m.alive !== false && m.id !== dyingMemberId);
  return living
    .map(m => {
      const remain = Math.max(0, (m.lifespanMonths ?? 20) - (m.ageMonths ?? 0));
      const power = (m.stats?.atk ?? 0) + (m.stats?.def ?? 0) + (m.stats?.mag ?? 0) + (m.stats?.spd ?? 0);
      return {
        id: m.id,
        name: m.name,
        generation: m.generation ?? 1,
        tribeName: getMemberTribeName(m),
        style: m.style,
        ageMonths: m.ageMonths ?? 0,
        remainMonths: remain,
        health: m.health ?? 100,
        power,
        isDirectChild: m.parents?.slimeParentId === dyingMemberId,
      };
    })
    .sort((a, b) => {
      if (a.isDirectChild !== b.isDirectChild) return a.isDirectChild ? -1 : 1;
      if (b.remainMonths !== a.remainMonths) return b.remainMonths - a.remainMonths;
      return b.power - a.power;
    });
}

/**
 * 建立死亡與臨終遺言託付事件資料（供臨終演出 Modal、家譜與動態遺影封面使用）
 */
const LAST_WORDS_EXHAUSTED = Object.freeze({
  hot_blooded: "可惡……居然在家門口倒下了。別停下，帶著我的戰意繼續衝吧！",
  gentle: "能再看見屋敷的燈火，真是太好了……接下來的路，就交給你們了。請一定要活著回來。",
  calm: "這次是我勉強過頭了……記住這次教訓，務必帶著所有人一起回來。",
  playful: "哈哈……看來這次真的沒力氣再鬧了。下一次冒險，替我多砍幾個傢伙啊！",
  proud: "別露出那副表情……我可是一路殺到了家門口。替我守住這一族的榮耀！",
  melancholic: "原來……已經回到家了啊。我的魂力與尚未斬盡的心願，就交給下一個後代吧。"
});

export function buildDeathLegacyEvent(member, state, options = {}) {
  const causeOfDeath = options.causeOfDeath || ((member.health ?? 100) <= 0 ? "battle_kia" : "lifespan_end");
  const personalityKey = member.personality || "melancholic";
  const pool = LAST_WORDS_BY_PERSONALITY[personalityKey] || DEFAULT_LAST_WORDS;
  const lastWordCause = causeOfDeath === "health_exhausted" ? "battle_kia" : causeOfDeath;
  const lastWords = options.customLastWords || (causeOfDeath === "health_exhausted" ? (LAST_WORDS_EXHAUSTED[personalityKey] || LAST_WORDS_EXHAUSTED.melancholic) : (pool[lastWordCause] || DEFAULT_LAST_WORDS[lastWordCause]));

  const dyingSprite = getDefeatSpriteInfo(member, "dying_elder");
  const wasHead = Boolean(member.isHead);
  const heirCandidates = wasHead ? getHeirCandidates(state, member.id) : [];
  const recommendedHeir = heirCandidates[0] || null;
  const remainingLivingCount = (state.members || []).filter(m => m && m.alive !== false && m.id !== member.id).length;

  const year = state.year ?? 1;
  const month = state.month ?? 1;
  const causeLabel = causeOfDeath === "health_exhausted" ? "健康耗盡" : (causeOfDeath === "battle_kia" ? "戰死沙場" : "壽盡凋零");

  const deceasedRecord = {
    id: member.id,
    name: member.name,
    generation: member.generation ?? 1,
    tribeName: getMemberTribeName(member),
    style: member.style || "style2",
    colors: member.colors ? { ...member.colors } : { body: "#6EC6FF", core: "#FFE082", eyes: "#1E3A5F" },
    wasHead,
    causeOfDeath,
    causeLabel,
    diedAt: { year, month },
    ageAtDeathMonths: member.ageMonths ?? 0,
    parents: member.parents ? { ...member.parents } : null,
    traits: Array.isArray(member.traits) ? member.traits.slice() : [],
    lastWords,
    dyingSprite: dyingSprite.gif4x,
    dyingSheet64: dyingSprite.sheet64,
  };

  return {
    memberId: member.id,
    memberName: member.name,
    generation: member.generation ?? 1,
    tribeName: getMemberTribeName(member),
    style: member.style || "style2",
    wasHead,
    causeOfDeath,
    causeLabel,
    title: wasHead
      ? `第${member.generation ?? 1}代當主「${member.name}」${causeLabel}`
      : `一族「${member.name}」${causeLabel}`,
    lastWords,
    legacyPrompt: "我的魂力就交給下一個後代吧……別讓這把火熄滅。",
    dyingSprite,
    requiresHeirSelection: wasHead && heirCandidates.length > 0,
    heirCandidates,
    recommendedHeirId: recommendedHeir?.id || null,
    recommendedHeirName: recommendedHeir?.name || null,
    clanExtinct: remainingLivingCount === 0,
    deceasedRecord,
  };
}

/**
 * 正式套用死亡結果、繼承當主並寫入 state.deceasedLineage（供動態封面與《一族家譜》讀取）
 */
export function applyDeathAndSuccession(state, memberId, chosenHeirId = null, options = {}) {
  const members = state.members || [];
  const member = members.find(m => m && m.id === memberId);
  if (!member) {
    return { ok: false, reason: "member_not_found" };
  }

  const event = buildDeathLegacyEvent(member, state, options);

  member.alive = false;
  member.battleStatus = "dead";
  member.lastWords = event.lastWords;
  member.causeOfDeath = event.causeOfDeath;
  member.diedAt = { ...event.deceasedRecord.diedAt };

  let newHead = null;
  if (member.isHead) {
    member.isHead = false;
    const targetId = chosenHeirId || event.recommendedHeirId;
    if (targetId) {
      newHead = members.find(m => m && m.id === targetId && m.alive !== false) || null;
    }
    if (!newHead) {
      newHead = members.find(m => m && m.alive !== false) || null;
    }
    if (newHead) {
      newHead.isHead = true;
    }
  }

  if (!Array.isArray(state.deceasedLineage)) {
    state.deceasedLineage = [];
  }
  if (!state.deceasedLineage.some(d => d.id === member.id)) {
    state.deceasedLineage.push(event.deceasedRecord);
  }

  if (Array.isArray(state.historyLog)) {
    const stamp = `[${state.year ?? 1}年${state.month ?? 1}月]`;
    state.historyLog.push(`${stamp} ${event.title}，留下遺言：「${event.lastWords}」`);
    if (newHead) {
      state.historyLog.push(`${stamp} 「${newHead.name}」繼承當主之位，接續一族血脈與魂火！`);
    } else if (event.clanExtinct) {
      state.historyLog.push(`${stamp} 一族最後的燈火熄滅了……但血脈的記憶將留存於卷軸之中。`);
    }
  }

  return {
    ok: true,
    event,
    newHeadId: newHead?.id || null,
    newHeadName: newHead?.name || null,
    clanExtinct: event.clanExtinct,
    deceasedLineageCount: state.deceasedLineage.length,
  };
}
