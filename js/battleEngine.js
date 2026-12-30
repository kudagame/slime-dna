import { getDNAFrame, dnaFrameCount, drawDNAAligned, memberSlimeSrc } from "./dnaArt.js?v=0.7.10";
import { getMemberDNA } from "./beastAvailability.js?v=0.7.10";
// battleEngine.js — v0.3.0 深度水墨回合制戰鬥（進言忠誠＋前後列職業射程＋多人合體詠唱＋自創奧義＋大將逃跑倒數＋戰敗倒地精靈）
import {
  JOBS, COMBO_SPELLS, COMBO_MULTIPLIER, SPELLS_CATALOG, getSpellById, STATUS_EFFECTS,
  GREEN_SLOT_KILL_THRESHOLD, getItemById, stackInventory,
  drawRandomLootItem, getMemberTotalStats, createPersonalOugi, getOugiDetailInfo,
  ensureMemberV3Fields, checkOugiCreationForMember, getEquipmentDetailInfo,
} from "./gameSystems.js?v=0.7.10";
import {
  applyBattleKO, getHealthStatus, getEffectiveCombatStats,
} from "./defeatDeathModule.js?v=0.7.10";

export class BattleEngine {
  constructor(canvas, gameData, onFinish) {
    this.canvas = canvas;
    this.ctx = canvas.getContext("2d");
    this.gameData = gameData;
    this.onFinish = onFinish;
    this.spriteCache = new Map();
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
    const src = this.gameData.enemyBaseDir + (anim?.file || "");
    const size = anim?.size || enemyDef?.size || (enemyDef?.grid === "64x64" ? 64 : 48);
    return { img: this.loadImage(src), frames: anim?.frames || 6, size, isMusha: false };
  }

  startBattle({
    party, dungeon, isBoss, isAmbush = false, ambushType = null, zone = null,
    isFever: feverFlag = null, shrineLevel = 1, torchLeft = 5, customItems = [],
    leaderId = null, inventory = [], totalEnemyKills = 0, ownedScrolls = [],
    unlockedJobs = [], lostOugis = [], onConsumeItem = null,
    enemyScale = 1.0, bossStaging = null,
  }) {
    this.canvas.width = 1120;
    this.canvas.height = 440;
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
    const lineages = [...new Set(civPool.filter(e => e.role !== "boss").map(e => e.lineage))];
    const linA = lineages[0];
    const linB = lineages[1] || linA;
    const pickTier = (lin, t) => civPool.find(e => e.lineage === lin && e.tier === t)
      || civPool.find(e => e.lineage === lin)
      || allEnemies[0];

    const rawBoss = civPool.find(e => e.role === "boss") || allEnemies.find(e => e.role === "boss") || allEnemies[0];
    const civBoss = isBoss
      ? { ...rawBoss, name: bossStaging?.name || dungeon.bossName || rawBoss?.name || "鎮守鬼神" }
      : (pickTier(linA, Math.min(3, tierClamp + 1)) || rawBoss);
    const civMinion = pickTier(linA, tierClamp);
    const secondMinion = pickTier(linB, Math.max(1, tierClamp));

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
      { x: 318, y: 328 },
      { x: 286, y: 388 },
      { x: 348, y: 362 },
      { x: 262, y: 348 },
    ];
    const backSlots = [
      { x: 186, y: 334 },
      { x: 152, y: 390 },
      { x: 214, y: 366 },
      { x: 132, y: 354 },
    ];
    let frontIdx = 0;
    let backIdx = 0;
    const allies = party.slice(0, 4).map((m, idx) => {
      ensureMemberV3Fields(m, idx);
      const total = getMemberTotalStats(m, customItems);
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
      };
    });

    // 敵方嚴格落地站位（y=328..396），每隻敵人附帶獨立戰勝點（只斬大將給大將分，清雜魚給全額！）
    const hpScale = (1 + (effTier - 1) * 0.26) * (isFever ? 1.12 : 1);
    const atkScale = 1 + (effTier - 1) * 0.18;
    const fleeMax = isBoss ? 7 : 5;
    const captainExp = Math.round((48 + effTier * 26) * (isBoss ? 1.45 : 1) * (isFever ? 1.5 : 1));
    const minionExp = Math.round((24 + effTier * 14) * (isFever ? 1.5 : 1));

    const enemySpecs = isBoss
      ? [
          { def: civBoss,   isCaptain: true,  row: "back",  lane: 0, x: 928, y: 364, hp: Math.round(145 * hpScale), atk: Math.round(25 * atkScale), spd: 31 + (enemyAmbush ? 16 : 0), expVal: captainExp },
          { def: civMinion, isCaptain: false, row: "front", lane: 0, x: 742, y: 334, hp: Math.round(62 * hpScale),  atk: Math.round(16 * atkScale), spd: 27 + (enemyAmbush ? 14 : 0), expVal: minionExp },
          { def: secondMinion, isCaptain: false, row: "front", lane: 1, x: 782, y: 394, hp: Math.round(62 * hpScale), atk: Math.round(16 * atkScale), spd: 25 + (enemyAmbush ? 14 : 0), expVal: minionExp },
        ]
      : [
          { def: civBoss,      isCaptain: true,  row: "back",  lane: 0, x: 924, y: 364, hp: Math.round(98 * hpScale), atk: Math.round(20 * atkScale), spd: 28 + (enemyAmbush ? 16 : 0), expVal: captainExp },
          { def: civMinion,    isCaptain: false, row: "front", lane: 0, x: 742, y: 334, hp: Math.round(52 * hpScale), atk: Math.round(14 * atkScale), spd: 25 + (enemyAmbush ? 14 : 0), expVal: minionExp },
          { def: secondMinion, isCaptain: false, row: "front", lane: 1, x: 782, y: 394, hp: Math.round(48 * hpScale), atk: Math.round(13 * atkScale), spd: 23 + (enemyAmbush ? 14 : 0), expVal: minionExp },
        ];

    const enemies = enemySpecs.map((sp, i) => ({
      uid: "enemy_" + i + "_" + Date.now(),
      def: sp.def,
      name: sp.isCaptain ? (sp.def.name + "【大將】") : sp.def.name,
      shortName: sp.def.name,
      isCaptain: sp.isCaptain,
      row: sp.row,
      lane: sp.lane,
      hp: sp.hp,
      maxHp: sp.hp,
      atk: sp.atk,
      spd: sp.spd,
      expVal: sp.expVal,
      statuses: [],
      buffs: { atk: 0, def: 0, spd: 0 },
      alive: true,
      facingAway: playerAmbush, // 我方先制偷襲時敵方起始背對（朝右）
      fleeing: false,
      x: sp.x,
      y: sp.y,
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
      round: 1,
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
        renderFinal();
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

  applyStatus(unit, statusId) {
    const def = STATUS_EFFECTS[statusId];
    if (!unit || !unit.alive || !def) return false;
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
    const stack = Math.min(3, unit.buffs?.[stat] || 0);
    let mult = 1 + stack * 0.25;
    if (stat === "def" && this.hasStatus(unit, "burn")) mult *= 0.80;
    return Math.max(1, Math.round(base * mult));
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
      if (job.rangeType === "aoe_all") {
        map.set(e.uid, { canHit: true, reason: ally.cannonMode === "single" ? "單發集中砲擊" : "散彈全體轟炸" });
      } else if (job.rangeType === "random_any") {
        map.set(e.uid, { canHit: true, reason: "鬼頭狂襲（隨機前後列）" });
      } else if (job.rangeType === "sweep_row") {
        const ok = e.row === "front" || !frontAlive;
        map.set(e.uid, { canHit: ok, reason: ally.row === "front" ? "橫掃敵前列" : "後列長鞭直擊" });
      } else if (job.rangeType === "snipe_any") {
        map.set(e.uid, { canHit: true, reason: "遠程直狙" });
      } else if (job.rangeType === "pierce_line") {
        if (ally.row === "front") {
          map.set(e.uid, { canHit: true, reason: "貫穿前後列" });
        } else {
          const ok = e.row === "front" || !frontAlive;
          map.set(e.uid, { canHit: ok, reason: ok ? "後列長槍突刺" : "站後列僅能打前列" });
        }
      } else {
        // swordsman melee_front
        if (ally.row === "back") {
          map.set(e.uid, { canHit: false, reason: "劍士站後列無法近戰（請用術法／詠唱或移至前列）" });
        } else if (e.row === "back" && frontAlive) {
          map.set(e.uid, { canHit: false, reason: "敵方前列尚存，近戰劍士無法直砍後列大將" });
        } else {
          map.set(e.uid, { canHit: true, reason: "近戰斬擊" });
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

    // 1. 若有人正在合體詠唱，強力建議加入併せ！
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
          : (job.rangeType === "aoe_all" ? "讓我用大筒轟炸敵方全體！" : `先砍倒前排【${t.shortName}】開路！`),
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
        // 新回合結算大將逃跑倒數
        if (wrapped && this.state.round > 0) {
          this.state.round++;
          this.state.captainFleeLeft = Math.max(0, this.state.captainFleeLeft - 1);
          if (this.state.captainFleeLeft === 0) {
            const cap = this.state.enemies.find(e => e.isCaptain && e.alive);
            if (cap) { cap.fleeing = true; cap.facingAway = true; }
            this.state.logLine = "【大將】轉身朝右逃逸，戰利品轉盤秘寶隨之散失……";
            this.banner = { text: "大將逃跑了！錯失轉盤秘寶！", color: "#8a2b24", timer: 90 };
            this.renderHUD();
            setTimeout(() => this.finishBattle("boss_fled"), 1050);
            return;
          }
        }

        if (item.side === "ally") {
          const ally = item.ref;
          ally.guarding = false;
          this.state.busy = false;
          this.state.manualOverride = false;
          this.state.showComboMenu = false;
          this.state.showSpellMenu = false;
          this.state.showItemMenu = false;

          // 狀態異常回合結算（毒／猛毒／炎／行動不能）
          const stRes = this.tickStatusesAtTurnStart(ally);
          if (stRes.died) {
            if (!ally.koHandled) {
              ally.koHandled = true;
              applyBattleKO(ally.member);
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

          // 混亂狀態 50% 隨機攻擊
          if (this.hasStatus(ally, "confuse") && Math.random() < 0.5) {
            this.state.busy = true;
            const livingE = this.state.enemies.filter(e => e.alive);
            const rndTarget = livingE[Math.floor(Math.random() * livingE.length)];
            if (rndTarget) {
              const dmg = Math.max(5, Math.round(this.getEffStat(ally, "atk") * 0.9));
              this.applyDamageToEnemy(rndTarget, dmg, "normal");
              this.state.logLine = `【混亂】${ally.name} 神智錯亂，胡亂攻向【${rndTarget.name}】造成 ${dmg} 點傷害！`;
            }
            this.renderHUD();
            setTimeout(() => this.finishStep(), 560);
            return;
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
              ally.action = "attack";
              ally.actionTimer = 28;
              const dmg = Math.max(10, Math.round(this.getEffStat(ally, "atk") * (1.28 + Math.random() * 0.25)));
              this.applyDamageToEnemy(rndTarget, dmg, "crit");
              this.spawnPopup(ally.x, ally.y - 68, "鬼頭狂襲！", "#c53a28");
              this.state.logLine = `【鬼頭自主狂襲】${ally.name} 怒吼衝鋒，重擊【${rndTarget.name}】造成 ${dmg} 點傷害！`;
              this.renderHUD();
              setTimeout(() => this.finishStep(), 620);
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
    const mult = COMBO_MULTIPLIER[Math.min(4, chanters.length)] || 1.0;
    this.spawnPopup(ally.x, ally.y - 52, `併せ ${chanters.length}人 (${mult}×)`, spell.color);
    this.state.logLine = `【${ally.name}】${existingChanters.length ? "加入" : "起手"}併せ【${spell.name}】（目前 ${chanters.length} 人・倍率 ${mult}×，待起點者下回合發動）！`;
    this.renderHUD();
    // B3：一律等待起點者下次行動時發動，不立刻引爆！
    setTimeout(() => this.finishStep(), 540);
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
    const mult = COMBO_MULTIPLIER[Math.min(4, count)] || 1.0;
    const avgMag = chanters.reduce((s, a) => s + a.mag, 0) / count;
    const names = chanters.map(a => a.name).join(" × ");

    for (const a of chanters) {
      a.chanting = null;
      a.action = "skill";
      a.actionTimer = 36;
    }

    this.banner = { text: `${count}人併せ爆發・${spell.name}（${mult}×）`, color: spell.color, timer: 95 };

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
      const rawDmg = Math.round((spell.basePower + avgMag * 1.15) * mult * (this.state.isAmbush && this.state.round === 1 ? 1.25 : 1));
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
    setTimeout(() => this.finishStep(), 880);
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
    setTimeout(() => this.finishStep(), 620);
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
      this.state.showComboMenu = !this.state.showComboMenu;
      this.state.showSpellMenu = false;
      this.state.showItemMenu = false;
      this.renderHUD();
      return;
    }
    if (cmd === "skill") {
      this.state.showSpellMenu = !this.state.showSpellMenu;
      this.state.showComboMenu = false;
      this.state.showItemMenu = false;
      this.renderHUD();
      return;
    }
    if (cmd === "item_menu") {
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
      if (!validInfo.get(target.uid)?.canHit) {
        this.state.logLine = `射程不足：${validInfo.get(target.uid)?.reason || "無法攻擊該目標"}`;
        this.renderHUD();
        return;
      }
      this.state.busy = true;
      ally.action = "attack";
      ally.actionTimer = 28;

      if (job.rangeType === "aoe_all") {
        if (ally.cannonMode === "single") {
          const dmg = Math.max(14, Math.round((ally.atk * 1.18 + ally.mag * 0.92) * ambushBonus * (0.92 + Math.random() * 0.16)));
          this.applyDamageToEnemy(target, dmg, "crit");
          this.state.logLine = `【${ally.name}】大筒切換【單發】集中砲擊【${target.name}】，造成 ${dmg} 點重創！`;
        } else {
          this.state.logLine = `【${ally.name}】大筒【散彈】齊射，火光吞噬敵方全體！`;
          for (const e of livingEnemies) {
            const dmg = Math.max(8, Math.round((ally.atk * 0.72 + ally.mag * 0.58) * ambushBonus * (0.9 + Math.random() * 0.2)));
            this.applyDamageToEnemy(e, dmg, "skill");
          }
        }
      } else if (job.rangeType === "sweep_row") {
        // 陰陽士／長柄橫掃：前列橫掃敵前列，後列單體直擊；陰陽士有機率觸發二連擊！
        const frontE = livingEnemies.filter(e => e.row === "front");
        const sweepTargets = (ally.row === "front" && frontE.length > 0) ? frontE : [target];
        const doubleHit = (job.doubleAttackChance && Math.random() < job.doubleAttackChance) ? 2 : 1;
        for (let hit = 0; hit < doubleHit; hit++) {
          for (const e of sweepTargets) {
            if (!e.alive) continue;
            const dmg = Math.max(9, Math.round((ally.atk * 0.85 + ally.mag * 0.48) * ambushBonus * (0.92 + Math.random() * 0.16)));
            this.applyDamageToEnemy(e, dmg, doubleHit > 1 ? "crit" : "normal");
          }
        }
        this.state.logLine = doubleHit > 1
          ? `【${ally.name}】靈鞭共鳴觸發【二連擊】！橫掃敵列造成連環重創！`
          : `【${ally.name}】揮舞長鞭橫掃敵列！`;
      } else if (job.rangeType === "pierce_line" && ally.row === "front") {
        // 長槍：同時貫穿前列目標＋後列大將！
        const captain = livingEnemies.find(e => e.isCaptain);
        const hitList = [target];
        if (captain && captain.uid !== target.uid) hitList.push(captain);
        this.state.logLine = `【${ally.name}】長槍貫穿突刺，直穿敵方前＋後列！`;
        for (const e of hitList) {
          const dmg = Math.max(9, Math.round((ally.atk * 1.08 + 7) * ambushBonus * (0.92 + Math.random() * 0.16)));
          this.applyDamageToEnemy(e, dmg, "slash");
        }
      } else {
        // 劍士近戰 / 弓手遠程狙擊
        const snipeMult = job.rangeType === "snipe_any" ? 1.15 : 1.25;
        const dmg = Math.max(10, Math.round((ally.atk * snipeMult + 8) * ambushBonus * (0.9 + Math.random() * 0.2)));
        this.applyDamageToEnemy(target, dmg, "slash");
        this.state.logLine = `【${ally.name}】${job.rangeType === "snipe_any" ? "遠程狙擊" : "猛烈斬擊"}【${target.name}】，造成 ${dmg} 點傷害！`;
      }
      setTimeout(() => this.finishStep(), 580);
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
      const dmg = Math.max(14, Math.round((ally.mag * 1.48 + 12) * ambushBonus));
      this.applyDamageToEnemy(target, dmg, "skill");
      this.state.logLine = `【${ally.name}】詠唱靈核術法轟擊【${target.name}】，造成 ${dmg} 點傷害！`;
      setTimeout(() => this.finishStep(), 620);
      return;
    }

    if (cmd === "ougi") {
      const rawOugi = ally.member.ougis?.[0] || createPersonalOugi(ally.member);
      if (!ally.member.ougis?.length) ally.member.ougis = [rawOugi];
      const ougi = getOugiDetailInfo(rawOugi);
      if (ally.mp < ougi.mpCost) {
        this.state.logLine = `【${ally.name}】技力不足（發動奧義需技力 ${ougi.mpCost}）！`;
        this.renderHUD();
        return;
      }
      if (ally.hp <= ougi.hpCost) {
        this.state.logLine = `【${ally.name}】體力不足（發動奧義需消耗體力 ${ougi.hpCost}）！`;
        this.renderHUD();
        return;
      }
      this.state.busy = true;
      ally.facingAway = false;
      ally.mp -= ougi.mpCost;
      ally.hp = Math.max(1, ally.hp - ougi.hpCost);
      ally.member.health = (ally.member.health ?? 100) <= 0 ? 0 : Math.max(1, (ally.member.health ?? 100) - ougi.healthCost);
      this.spawnPopup(ally.x, ally.y - 72, `體力-${ougi.hpCost} 健康-${ougi.healthCost}`, "#c53a28");

      this.playOugiCutIn(ally, ougi.name, () => {
        ally.action = "skill";
        ally.actionTimer = 38;
        if (ougi.targetType === "aoe_all") {
          for (const e of livingEnemies) {
            const dmg = Math.max(24, Math.round((ally.atk * 0.9 + ally.mag * 1.35 + 18) * ambushBonus));
            this.applyDamageToEnemy(e, dmg, "ougi");
          }
          this.state.logLine = `【自創奧義】${ally.name} 爆發【${ougi.name}】，轟碎敵方全體！`;
        } else if (ougi.targetType === "heal_all") {
          const healVal = Math.round(65 + ally.mag * 1.4);
          for (const a of this.state.allies.filter(x => x.alive)) {
            a.hp = Math.min(a.maxHp, a.hp + healVal);
            this.clearStatuses(a);
            this.spawnPopup(a.x, a.y - 46, `+${healVal} 天女祈福`, "#2f8f5b");
          }
          this.state.logLine = `【自創奧義】${ally.name} 施展【${ougi.name}】，全隊大幅回復並淨化異常！`;
        } else if (ougi.targetType === "sweep_row") {
          const frontE = this.state.enemies.filter(e => e.alive && e.row === "front");
          const rowE = frontE.length ? frontE : this.state.enemies.filter(e => e.alive);
          for (const e of rowE) {
            const dmg = Math.max(16, Math.round(ally.atk * ougi.powerMult));
            this.applyDamageToEnemy(e, dmg, "ougi");
          }
          this.state.logLine = `【自創奧義】${ally.name} 爆發【${ougi.name}】，橫掃敵方整列！`;
        } else if (ougi.targetType === "pierce_line") {
          const captain = livingEnemies.find(e => e.isCaptain);
          const list = captain && captain.uid !== target.uid ? [target, captain] : [target];
          for (const e of list) {
            const dmg = Math.max(28, Math.round((ally.atk * 1.45 + ally.mag * 0.95 + 16) * ambushBonus));
            this.applyDamageToEnemy(e, dmg, "ougi");
          }
          this.state.logLine = `【自創奧義】${ally.name} 爆發【${ougi.name}】，一擊貫穿大將防線！`;
        } else {
          const dmg = Math.max(32, Math.round((ally.atk * 1.65 + ally.mag * 1.15 + 22) * ambushBonus));
          this.applyDamageToEnemy(target, dmg, "ougi");
          this.state.logLine = `【自創奧義】${ally.name} 爆發【${ougi.name}】，重創【${target.name}】造成 ${dmg} 點傷害！`;
        }
        setTimeout(() => this.finishStep(), 720);
      });
    }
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

  applyDamageToEnemy(enemy, dmg, vfxType, customColor = null) {
    const wasAlive = enemy.alive;
    enemy.facingAway = false;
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
    this.hitStopFrames = vfxType === "ougi" || vfxType === "combo" ? 3 : 2;
    this.shakeMs = vfxType === "ougi" || vfxType === "combo" ? 280 : 140;
    this.spawnInkSlash(enemy.x, enemy.y - 24, vfxType, customColor);
    this.spawnPopup(enemy.x, enemy.y - 68, `-${dmg}`, customColor || (vfxType === "ougi" ? "#c89b3c" : "#b82c22"));
    this.renderHUD();
  }

  runEnemyTurn(enemy) {
    enemy.facingAway = false;
    const livingAllies = this.state.allies.filter(a => a.alive);
    if (!livingAllies.length) {
      this.finishBattle("defeat");
      return;
    }
    // 敵人優先打前列（若前列全倒才打後列）
    const frontAllies = livingAllies.filter(a => a.row === "front");
    const targetPool = frontAllies.length ? frontAllies : livingAllies;
    const target = targetPool[Math.floor(Math.random() * targetPool.length)];
    enemy.action = "attack";
    enemy.actionTimer = 26;

    const raw = Math.max(6, Math.round(enemy.atk * 1.15 - target.def * 0.35 + (Math.random() * 6 - 3)));
    const dmg = target.guarding ? Math.max(3, Math.round(raw * 0.45)) : raw;
    target.hp = Math.max(0, target.hp - dmg);
    target.action = target.guarding ? "defend" : "hit";
    target.actionTimer = 22;

    if (target.hp <= 0) {
      target.alive = false;
      target.chanting = null;
      target.action = "ko_defeated";
      target.actionTimer = 99999;
      if (!target.koHandled) {
        target.koHandled = true;
        applyBattleKO(target.member);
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
        return `<span class="turn-chip ${it.side} ${isCur ? "active" : ""}"><b>${badge}</b>${(it.ref.name || "單位").replace("【大將】", "")}</span>`;
      })
      .join("");

    // 2. 火把＋大將逃跑倒數＋轉盤
    const torchPill = document.getElementById("battle-torch-pill");
    if (torchPill) {
      torchPill.innerHTML = `火把 <b>${this.state.torchLeft}</b> ｜ 大將逃跑倒數 <b class="flee-num">${this.state.captainFleeLeft}</b> 回合`;
    }
    const rPill = document.getElementById("battle-roulette-pill");
    const rw = this.state.rewards;
    rPill.innerHTML = `${rw.isFever ? "<b class='fever-txt'>[熱火2×]</b> " : ""}銀 +${rw.gold} ｜ 奉 +${rw.soulFire} ｜ ${rw.bonusItem.name}`;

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
            <span><strong>${ally.name}</strong> 的作戰提案（採納 <b>忠誠+4</b>／否決 <b>忠誠-6</b>）</span>
            <button id="btn-reject-shingen" class="btn-wood-sm">改由當主下令（-6忠誠）</button>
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
        if (rejBtn) rejBtn.onclick = () => this.rejectSuggestionsForManual();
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
                <small>${cnt > 0 ? `已有${cnt}人・加入變 ${nextMult}×！` : `技力 ${sp.mpCost}・起手併せ(2人4×/3人6×/4人8×)`}</small>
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
      const raw = ally.member.ougis?.[0] || null;
      if (raw) {
        const info = getOugiDetailInfo(raw);
        ougiBtn.textContent = `奧義・${info.name.split("・")[1] || "秘傳"}`;
        ougiBtn.title = `[${info.jobName}] ${info.name}｜範圍：${info.rangeLabel}｜僅消耗健康度 ${info.healthCost}（不耗技力）｜創始：${info.creatorName}（第${info.generation}代）`;
        if (ougiInfoBar) {
          ougiInfoBar.innerHTML = `<span class="ougi-pill-tag">奧義規格</span> <strong>${info.name}</strong>（${info.jobName}｜${info.rangeLabel}）｜消耗：<b class="cost-health">健康度 -${info.healthCost}（不耗技力）</b>｜創始：${info.creatorName}（第${info.generation}代）`;
          ougiInfoBar.classList.remove("hidden");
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
            const modeLabel = ally.cannonMode === "single" ? "單發（高傷單體）" : "散彈（敵全體）";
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
    const swapBtn = document.getElementById("cmd-swap");
    if (swapBtn) swapBtn.disabled = !isAllyTurn;

    ["cmd-attack", "cmd-combo", "cmd-ougi", "cmd-skill", "cmd-item", "cmd-guard", "cmd-flee"].forEach(id => {
      const btn = document.getElementById(id);
      if (btn) btn.disabled = !isAllyTurn;
    });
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
      const dx = (W - dw) * 0.5, dy = (H - dh) * 0.45;
      ctx.save();
      ctx.imageSmoothingEnabled = true;
      ctx.drawImage(bgImg, dx, dy, dw, dh);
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
      for (const a of this.state.allies) {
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
          const n = Math.max(1, dnaFrameCount(actKey || "idle"));
          const fi = !a.alive ? n - 1 : Math.floor(this.tick / 7) % n;
          dnaFrame = getDNAFrame(dna, actKey || "idle", fi);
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
        ctx.ellipse(a.x, a.y + 4, 26, 8, 0, 0, Math.PI * 2);
        ctx.fill();

        // 行動中金箔腳圈
        if (activeActor && activeActor.ref === a) {
          ctx.strokeStyle = "#e0b34c";
          ctx.lineWidth = 2.6;
          ctx.beginPath();
          ctx.ellipse(a.x, a.y + 4, 34, 11, 0, 0, Math.PI * 2);
          ctx.stroke();
        }

        if (dnaFrame) {
          const drawSize = 70;
          const scaleX = (a.facingAway || a.fleeing) ? -1 : 1;
          ctx.save();
          ctx.translate(a.x, a.y - drawSize * 0.44);
          ctx.scale(scaleX, 1);
          drawDNAAligned(ctx, dnaFrame, drawSize);
          ctx.restore();
        } else if (sheet.img.complete && sheet.img.naturalWidth > 0) {
          const f = !a.alive
            ? Math.min(sheet.frames - 1, Math.floor((this.tick / 10) % sheet.frames))
            : Math.floor((this.tick / 7) % sheet.frames);
          // 原作比例：史萊姆約佔戰場高 15.9% (70/440)
          const drawSize = 70;
          // 朝向規則：精靈原圖已朝右(battle_back_right)，一般朝右(scaleX=1)，敵方奇襲背對或撤退時翻轉朝左(scaleX=-1)
          const scaleX = (a.facingAway || a.fleeing) ? -1 : 1;
          ctx.save();
          ctx.translate(a.x, a.y - drawSize * 0.44);
          ctx.scale(scaleX, 1);
          ctx.drawImage(sheet.img, f * sheet.size, 0, sheet.size, sheet.size, -drawSize / 2, -drawSize / 2, drawSize, drawSize);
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
        ctx.fillRect(a.x - 36, a.y + 10, 72, 16);
        ctx.fillStyle = !a.alive ? "#ff8a80" : "#fff3d6";
        ctx.font = "bold 11px serif";
        ctx.textAlign = "center";
        ctx.fillText(`${a.name}${!a.alive ? "✕" : ""}`, a.x, a.y + 22);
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
            const dSheet = this.getEnemySheet(e.def, "death");
            const drawSize = e.isCaptain ? 148 : 114;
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
        const sheet = this.getEnemySheet(e.def, e.action);
        const drawSize = e.isCaptain ? 148 : 114;

        ctx.fillStyle = "rgba(42, 30, 20, 0.28)";
        ctx.beginPath();
        ctx.ellipse(e.x, e.y + 22, e.isCaptain ? 44 : 32, 12, 0, 0, Math.PI * 2);
        ctx.fill();

        if (e.uid === this.state.selectedTargetUid) {
          ctx.strokeStyle = "#b82c22";
          ctx.lineWidth = 2.6;
          ctx.beginPath();
          ctx.ellipse(e.x, e.y + 22, e.isCaptain ? 52 : 39, 15, 0, 0, Math.PI * 2);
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

        if (e.isCaptain) {
          const bx = e.x - 52;
          const by = e.y - drawSize - 2;
          ctx.fillStyle = "#b82c22";
          ctx.fillRect(bx, by, 104, 22);
          ctx.strokeStyle = "#f2cf7e";
          ctx.lineWidth = 1.4;
          ctx.strokeRect(bx, by, 104, 22);
          ctx.fillStyle = "#fff4dc";
          ctx.font = "bold 12px serif";
          ctx.textAlign = "center";
          ctx.fillText(`【大將】逃跑 ${this.state.captainFleeLeft}`, e.x, by + 15);
        }

        // HP 條
        const barW = e.isCaptain ? 104 : 76;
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
    }

    // 銳利水墨斬擊 VFX
    this.vfx = this.vfx.filter(v => {
      v.life--;
      const t = 1 - v.life / v.maxLife;
      const alpha = Math.max(0, 1 - t * 1.15);
      ctx.save();
      ctx.globalAlpha = alpha;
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
    const tot = getMemberTotalStats(ally.member, this.state.customItems);
    ally.atk = tot.atk;
    ally.def = tot.def;
    ally.mag = tot.mag;
    ally.spd = tot.spd;
    this.state.showSwapMenu = false;
    this.spawnPopup(ally.x, ally.y - 54, `換裝：${item.name}`, "#d4a84b");
    this.state.logLine = `【${ally.name}】於戰鬥中迅速換裝【${item.name}】（攻 ${ally.atk}｜術 ${ally.mag}），不消耗行動回合！`;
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
