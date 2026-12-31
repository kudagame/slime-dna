import { bindAncestorBlessingState, ensureAncestorBlessings, createAncestorBlessing, formatAncestorBlessingTotals, ancestorBlessingOf, formatAncestorBlessing, ancestorBlessingTotalHtml } from "./ancestorBlessings.js?v=0.7.26";
import { memberSlimeSrc, dnaImageSrc, startDNAImageObserver } from "./dnaArt.js?v=0.7.26";
import { startUjigamiArtObserver } from "./ujigamiArt.js?v=0.7.26";
import { isBeastReleased, releasedBeasts, getReleasedTraits, rollDNAVisual } from "./beastAvailability.js?v=0.7.26";
// app.js — 《帶著我的DNA前進吧》v0.3.0 和紙繪卷主控（迷宮走圖＋進言併せ＋神殿交神＋戰敗死亡傳承）
import { APP_VERSION, BGM_CATALOG, AudioManager, loadAllGameData, getBeastPortraitPath, checkRemoteVersion } from "./dataLoader.js?v=0.7.26";
import {
  PREDUNGEON_KEY, hydrateAndMigrateState, saveCheckpoint, loadBestSave, hasAnySave, listBackups,
  restoreBackupById, hasLegacyRawBackup, restoreLegacyRawBackup,
  exportSavePayload, importSaveFromJsonText, clearAllCurrentSaves,
} from "./saveManager.js?v=0.7.26";
import {
  DIMS, ELS, DIM_LABELS, EL_LABELS,
  computeMemberStats, createInitialMember, createOffspring, getAgePhase, getTribeName,
  getBeastTwinBaseRate, evaluateTwinBirth, computeMemberAptitude, checkUjigamiEligibility, createUjigamiFromMember, ujigamiGeneScore,
  awardVictoryExp, ensureMemberGrowthFields, checkMonthlyScrollLearning, applyMonthlyTraining,
} from "./genetics.js?v=0.7.26";
import { BattleEngine } from "./battleEngine.js?v=0.7.26";
import { DungeonWalker } from "./dungeonWalker.js?v=0.7.26";
import {
  JOBS, JOB_LIST, STARTER_JOB_IDS, SPELLS_CATALOG, getSpellById,
  TIME_FLUTE_RESTORE_SEGMENTS, STAY_EXTRA_MONTH_HEALTH_COST, SPRINT_HEALTH_COST, getReturnExhaustionDeathChance,
  KISHIN_KILLS_TO_UNLOCK, DUNGEON_KISHIN_MAP,
  getItemById, getItemSellPrice, getItemJobLabel, getShopStock, getShrineFusionDiscount,
  OFFERING_ITEM_IDS, MAX_OFFERINGS_PER_GOD, OFFERING_DURATION_MONTHS, ENSHRINED_FUSION_DISCOUNT,
  getMaxEnshrinedCount, getBeastFavoriteOffering, decayShrineOfferings,
  getBeastLiberationItemId, claimNewlyLiberatedBeastRewards,
  getBeastUnlockRule, isBeastUnlocked,
  getMemberTotalStats, stackInventory, createHeirloomWeapon, advanceHeirloomKills,
  passDownHeirloomOnDeath, createPersonalOugi, getOugiDetailInfo,
  ensureHeirloomFields, recordHeirloomKishinDefeat, liftHeirloomCurses, markKishinDowned,
  ensureMemberV3Fields, getBeastShrineDialogue,
  getFestivalMonth, getFestivalEnemyScale, getSeasonAndTide,
  KISHIN_BOSS_STAGING, FESTIVAL_BOSSES, PRINCESS_RESCUE_BOSS,
  getEquipmentDetailInfo, buildThreeMonthForecast, buildAideMonthBriefing,
} from "./gameSystems.js?v=0.7.26";
import {
  applyManorRest, resolvePostBattleHealth, resolvePartyWipe,
  buildDeathLegacyEvent, applyDeathAndSuccession, getHealthStatus,
} from "./defeatDeathModule.js?v=0.7.26";
import { isGuidebook, unlockGuidebook, reconcileGuidebooks } from "./guidebooks.js?v=0.7.26";
import { initClassGuide, sortieClassHint, sortieSummary, trainingClassHint, guidebookPanel, showClassUnlock } from "./classGuideUI.js?v=0.7.26";
import { KeyboardNavigator } from "./keyboardNav.js?v=0.7.26";
import { isScroll, absorbLoot, reconcileScrolls, archiveLearnedScrolls, pendingScrollStatus, learnersOf, reqLabel } from "./scrollRules.js?v=0.7.26";
import { renderFamilyTreeScreen, renderMemberStatusScreen, queueBirthRevealEvents } from "./clanRecordsUI.js?v=0.7.26";
import { rollBlessingForFusion, ensureBlessingState, getBlessingDef } from "./blessings.js?v=0.7.26";

const SAVE_KEY = "slime_dna_oreshika_save_v3";
const OLD_SAVE_KEY = "slime_dna_oreshika_save_v2";
const LUNAR_MONTHS = ["睦月", "如月", "彌生", "卯月", "皐月", "水無月", "文月", "葉月", "長月", "神無月", "霜月", "師走"];
const KANJI_NUMS = ["零", "一", "二", "三", "四", "五", "六", "七", "八", "九", "十"];

const DUNGEONS = [
  { id: "d_china", civKey: "china", tier: 1, recLv: 1, torchMax: 8, name: "中華・崑崙雲海", civ: "中華神話", seal: "華", bgmTitle: "崑崙雲海", desc: "雲霧繚繞的崑崙仙山與青銅祭壇，古箏笛韻間鎮守著饕餮青銅將。" },
  { id: "d_japan", civKey: "japan", tier: 2, recLv: 3, torchMax: 8, name: "日本・櫻嵐神域", civ: "日本神話", seal: "和", bgmTitle: "櫻嵐繪卷", desc: "凋零櫻瓣飛舞的朱紅鳥居古道，十三弦箏疾走中迎戰緋尾妖狐大將。" },
  { id: "d_greece", civKey: "greece", tier: 3, recLv: 6, torchMax: 8, name: "希臘・奧林匹斯神殿", civ: "希臘神話", seal: "希", bgmTitle: "奧林匹斯豎琴", desc: "愛琴海日光灑落大理石崩柱，豎琴迴盪處盤踞金羽獅鷲大將。" },
  { id: "d_norse", civKey: "norse", tier: 4, recLv: 9, torchMax: 8, name: "北歐・霜原遺跡", civ: "北歐神話", seal: "北", bgmTitle: "霜原戰歌", desc: "盧恩寒霧與極光籠罩的霜原巨石陣，霜鏈魔狼大將正待強者挑戰。" },
  { id: "d_egypt", civKey: "egypt", tier: 5, recLv: 12, torchMax: 8, name: "埃及・尼羅冥殿", civ: "埃及神話", seal: "埃", bgmTitle: "尼羅日輪", desc: "金字塔與冥界天秤守護的青金石聖殿，冥殿胡狼大將執杖鎮守。" },
  { id: "d_celtic", civKey: "celtic", tier: 6, recLv: 15, torchMax: 8, name: "凱爾特・巨石陣橡林", civ: "凱爾特神話", seal: "凱", bgmTitle: "霜原戰歌", desc: "滿月霧氣與古老橡木環抱的德魯伊巨石聖環，蒼藍靈火在符石間流轉。" },
  { id: "d_india", civKey: "india", tier: 7, recLv: 18, torchMax: 8, name: "印度・金塔蓮池", civ: "印度神話", seal: "印", bgmTitle: "神詠共鳴", desc: "金色神塔與浮蓮倒映在星夜聖池之上，梵鐘迴響間湧動著太古神威。" },
  { id: "d_mesoamerica", civKey: "mesoamerica", tier: 8, recLv: 22, torchMax: 8, name: "中南美・羽蛇石殿", civ: "中南美神話", seal: "羽", bgmTitle: "尼羅日輪", desc: "叢林雲海之上的階梯金字塔與翠綠羽蛇聖壇，烈日餘暉中迴盪古老鼓聲。" },
];

const HYAKKI_DUNGEON = {
  id: "d_hyakki", civKey: "japan", tier: 4, torchMax: 8, isHyakki: true,
  name: "【百鬼祭】紅月神輿祭場", civ: "年度祭典", seal: "祭", bgmTitle: "神詠共鳴",
  desc: "每年一度的紅月妖魔祭場！場內火時計全程【朱紅熱火】，斬首祭場大將奪回祭具即可推進主線章節！",
};
const PRINCESS_DUNGEON = {
  id: "d_princess_shrine", civKey: "japan", tier: 4, torchMax: 8, isPrincessRescue: true,
  name: "【闇之神籬】花露公主囚禁魔殿", civ: "主線・公主救出", seal: "救", bgmTitle: "神詠共鳴",
  desc: "夜冥以結界封鎖的禁忌神籬。擊敗鎮守魔神【冥鎧魔神・力丸】救出花露公主，即可解禁隱藏職業【鬼頭】！",
};
const STORY_CHAPTERS = [
  "第一章・初燃白核（目標：奪回第 1 件祭具）",
  "第二章・神輿之影（目標：奪回第 2 件祭具）",
  "第三章・諸界遠征（目標：奪回第 3 件祭具）",
  "第四章・源核真相（目標：奪回第 4 件祭具）",
  "第五章・星穹決戰（目標：奪回第 5 件祭具）",
  "終章・跨越世代的傳承（全祭具奪還達成！）",
];
let pendingSortieDungeon = null;
let townModalMode = "invest";
let townShopTab = "weapon";

const TOWN_FACILITIES = [
  { key: "weapon", seal: "商", name: "商業・鍛冶武器舖", desc: "每級提升全族基礎攻擊力 +4，強化兵刃鋒芒。" },
  { key: "armor",  seal: "復", name: "復興・織錦防具舖", desc: "每級提升全族基礎防禦力 +3，強化全族體魄。" },
  { key: "item",   seal: "娛", name: "娛樂・百草茶屋",   desc: "休養時額外回復全族健康度與體力，舒緩短命疲勞。" },
  { key: "shrine", seal: "宗", name: "宗教・祈願神樂社", desc: "每級提升戰鬥奉納點 +15% 與戰利品轉盤熱火率。" },
];

let gameData = null;
let audio = new AudioManager();
let battleEngine = null;
let dungeonWalker = null;
let state = null;
let kbNav = null;
const INV_TAB_KEY = "slime_dna_inv_last_tab";
const INV_FIRST_TAB = "weapon";
function loadLastInvTab() {
  try {
    const t = localStorage.getItem(INV_TAB_KEY);
    if (t && document.querySelector('#inv-cat-tabs .civ-tab[data-cat="' + t + '"]')) return t;
  } catch (_) {}
  return INV_FIRST_TAB;
}
function rememberInvTab() {
  try { localStorage.setItem(INV_TAB_KEY, invCategory); } catch (_) {}
}
let invCategory = INV_FIRST_TAB;
let invSelectedId = null;
let invTargetMemberId = null;
let victoryCloseCallback = null;
let prologueSceneIdx = 0;
let prologueLineIdx = 0;
let fusionCivFilter = "all";
const fusionPreviewCache = new Map();
let selectedBeastId = null;
let selectedFusionParentId = null;
let activeDungeon = null;
let activePatrolId = null;
let dungeonRun = { dungeonName: "", pendingLoot: [] };
let torchLeft = 8;
let equipModalTab = "equip";
let equipSelectedMemberId = null;

function toKanjiNum(n) {
  if (n <= 10) return KANJI_NUMS[n] || String(n);
  return String(n);
}

function hydrateState(raw) {
  if (!raw) return raw;
  raw.inventory = Array.isArray(raw.inventory) ? raw.inventory : ["wp_sw_1", "wp_sw_1", "wp_ar_1", "ar_1", "ac_5", "cs_1", "cs_time_flute", "cs_fever_torch"];
  raw.heirlooms = Array.isArray(raw.heirlooms) ? raw.heirlooms : [];
  raw.dungeonShortcuts = (raw.dungeonShortcuts && typeof raw.dungeonShortcuts === "object") ? raw.dungeonShortcuts : {};
  raw.deceasedLineage = Array.isArray(raw.deceasedLineage) ? raw.deceasedLineage : [];
  if (!Array.isArray(raw.ownedScrolls)) raw.ownedScrolls = ["scroll_heal_1", "scroll_fire_1"];
  if (!Array.isArray(raw.unlockedJobs)) {
    const held = (raw.members || []).map(m => m?.job).filter(Boolean);
    raw.unlockedJobs = Array.from(new Set([...STARTER_JOB_IDS, ...held]));
  }
  if (!Array.isArray(raw.pendingBirths)) raw.pendingBirths = [];
  ensureBlessingState(raw); // 初啼恩賜：舊存檔沒有欄位＝沒有恩賜
  if (!raw.trainingAssignments || typeof raw.trainingAssignments !== "object") raw.trainingAssignments = {};
  if (!raw.kishinKills || typeof raw.kishinKills !== "object") raw.kishinKills = {};
  if (typeof raw.totalEnemyKills !== "number") raw.totalEnemyKills = 0;
  if (!Array.isArray(raw.unlockedBeastIds)) raw.unlockedBeastIds = [];
  if (!Array.isArray(raw.enshrinedBeastIds)) raw.enshrinedBeastIds = [];
  if (!raw.shrineOfferings || typeof raw.shrineOfferings !== "object") raw.shrineOfferings = {};
  if (!Array.isArray(raw.claimedLiberationRewards)) raw.claimedLiberationRewards = [];
  if (typeof raw.totalVictoryPoints !== "number") raw.totalVictoryPoints = 0;
  if (!Array.isArray(raw.ujigamiList)) raw.ujigamiList = [];
  if (!Array.isArray(raw.ujigamiHonored)) raw.ujigamiHonored = [];
  ensureAncestorBlessings(raw);
  for (const u of raw.ujigamiHonored) {
    if (typeof u.recordText === "string" && u.recordText.includes("舊神不朽，歸入祖靈之列")) {
      const seat = Number.isInteger(u.seatNo) ? "第 " + u.seatNo + " 柱" : "";
      const next = u.succeededBy;
      u.recordText = (u.honoredDate ? u.honoredDate + "，" : "") + "氏神【" + u.name + "】（第 " + (u.sourceGeneration || 1) + " 代先祖）欣慰地將" + seat + "神座傳予" +
        (next ? "第 " + (next.generation || 1) + " 代【" + next.sourceMemberName + "】昇天而成的氏神【" + next.name + "】" : "後人") + "，隨後消散於天地之間。";
    }
  }
  (raw.heirlooms || []).forEach(h => ensureHeirloomFields(h));
  if (!Array.isArray(raw.lostOugis)) raw.lostOugis = [];
  if (typeof raw.hyakkiMonth !== "number" || ![3, 6, 9, 12].includes(raw.hyakkiMonth)) raw.hyakkiMonth = 6;
  if (typeof raw.mainStoryChapter !== "number") raw.mainStoryChapter = 1;
  if (typeof raw.relicsReclaimed !== "number") raw.relicsReclaimed = 0;
  if (typeof raw.testUnlockAllBeasts !== "boolean") raw.testUnlockAllBeasts = false;
  if (typeof raw.testUnlockAllJobs !== "boolean") raw.testUnlockAllJobs = false;
  if (!raw._v050StarterGranted) {
    raw._v050StarterGranted = true;
    raw.inventory.push("cs_heal_s", "cs_heal_s", "cs_cure_status", "cs_bomb_fire", "tr_tea");
  }
  const eligible = (raw.members || []).filter(m => m && m.alive !== false && (m.ageMonths ?? 2) >= 2);
  if (!Array.isArray(raw.partyIds) || !raw.partyIds.length) {
    raw.partyIds = eligible.slice(0, 4).map(m => m.id);
  }
  if (!raw.leaderId || !eligible.some(m => m.id === raw.leaderId)) {
    raw.leaderId = (eligible.find(m => m.isHead) || eligible[0])?.id || null;
  }
  reconcileGuidebooks(raw, { notify: true });
  (raw.members || []).forEach((m, i) => {
    ensureMemberGrowthFields(m);
    ensureMemberV3Fields(m, i);
    if (!m.stats || !m.stats.axes) m.stats = computeMemberStats(m, raw.town || { weapon: 1, armor: 1 });
  });
  const scrollFix = reconcileScrolls(raw);
  if (scrollFix.archived.length && Array.isArray(raw.historyLog)) {
    for (const a of scrollFix.archived) {
      const line = "📜【" + a.spellName + "】已由" + a.learners.join("、") + "習得，卷物已收入一族術錄。";
      if (!raw.historyLog.includes(line)) raw.historyLog.unshift(line);
    }
  }
  bindAncestorBlessingState(raw);
  return raw;
}

async function init() {
  initAmbientPetals();
  initKeyboardNavigation();
  audio.onTrackChange = (key, info, muted) => {
    const lbl = document.getElementById("bgm-track-label");
    const btn = document.getElementById("btn-bgm-toggle");
    if (lbl && info) lbl.textContent = muted ? ("靜音・" + info.title) : info.title;
    if (btn) btn.dataset.trackKey = key;
  };
  bindGlobalEvents();
  try {
    gameData = await loadAllGameData();
    startDNAImageObserver();
    syncFusionAvailability();
    battleEngine = new BattleEngine(document.getElementById("battle-canvas"), gameData, onBattleFinished);
    attachStoryToBattle(battleEngine);
    dungeonWalker = new DungeonWalker(document.getElementById("dungeon-canvas"), {
      onChestOpen: handleDungeonChestOpen,
      onEncounter: handleDungeonEncounter,
      onInteractHint: (near) => {
        const btn = document.getElementById("btn-explore-nearest");
        const sp = btn?.querySelector("span");
        if (sp) sp.textContent = near?.actionLabel || "互動";
        if (btn) btn.classList.toggle("interact-ready", Boolean(near));
      },
      onTorchChange: (left, total, fever, feverWin, opts) => handleDungeonTorchChange(left, total, fever, feverWin, opts),
      onFloorChange: (curF, totF) => {
        const fPill = document.getElementById("dungeon-floor-pill");
        if (fPill) fPill.textContent = `${curF}F / ${totF}F`;
      },
      onTideChange: (tideKey, charmOn) => {
        const tPill = document.getElementById("dungeon-tide-pill");
        if (!tPill) return;
        const isLow = tideKey === "low" || charmOn;
        tPill.classList.toggle("tide-low", isLow);
        tPill.textContent = charmOn ? "🌊 引波退潮（暗道開）" : (tideKey === "low" ? "🌊 夏季退潮（暗道開）" : (tideKey === "high" ? "🌊 冬季漲潮" : "🌊 平水"));
      },
      onZoneChange: (zone) => {
        const zp = document.getElementById("dungeon-zone-pill");
        if (zp && zone) zp.textContent = zone.label;
      },
      onShortcutUnlock: (dungeonId, shortcutId) => {
        if (!dungeonId || !state) return;
        state.dungeonShortcuts = state.dungeonShortcuts || {};
        state.dungeonShortcuts[dungeonId] = true;
        if (shortcutId) {
          state.dungeonShortcutIds = state.dungeonShortcutIds || {};
          const list = Array.isArray(state.dungeonShortcutIds[dungeonId]) ? state.dungeonShortcutIds[dungeonId] : [];
          if (!list.includes(shortcutId)) list.push(shortcutId);
          state.dungeonShortcutIds[dungeonId] = list;
        }
        const p = document.getElementById("dungeon-shortcut-pill");
        if (p) p.classList.remove("hidden");
        saveState();
      },
      onLayoutSelected: (layoutId, layoutTitle) => {
        if (dungeonRun) { dungeonRun.layoutId = layoutId; dungeonRun.layoutTitle = layoutTitle; }
        if (state && activeDungeon) {
          state.activeDungeonLayout = { dungeonId: activeDungeon.id, civKey: activeDungeon.civKey, layoutId, layoutTitle };
        }
      },
      onToast: (msg) => { const el = document.getElementById("dungeon-event-text"); if (el) el.textContent = msg; },
      onSprintDrain: () => {
        for (const m of getActiveParty()) m.health = drainDungeonHealth(m, SPRINT_HEALTH_COST);
        const el = document.getElementById("dungeon-event-text");
        if (el) el.textContent = `【衝刺消耗】疾行消耗全隊健康度 -${SPRINT_HEALTH_COST}！`;
      },
      onTrapTriggered: () => {
        for (const m of getActiveParty()) m.health = drainDungeonHealth(m, 4);
      },
    });
    syncTitleSaveButtons();
    if (window.location.search.includes("debug=1")) {
      document.getElementById("settings-debug-zone")?.classList.remove("hidden");
    }
    checkRemoteVersion().then(info => {
      if (info?.hasUpdate) {
        const ub = document.getElementById("btn-update-banner");
        if (ub) { ub.classList.remove("hidden"); ub.onclick = () => document.getElementById("btn-force-update")?.click(); }
      }
    });
    renderTitleShowcase();
  } catch (err) {
    console.error("資料載入失敗:", err);
    alert("遊戲資料載入失敗：" + err.message);
  }
}

function showScreen(id) {
  setTimeout(() => kbNav?.updateHints(), 20);
  if (id !== "screen-dungeon" && dungeonWalker) dungeonWalker.setPaused(true);
  document.querySelectorAll(".screen").forEach(s => s.classList.remove("active"));
  const el = document.getElementById(id);
  if (el) el.classList.add("active");
  if (id === "screen-title") renderTitleShowcase();
  if (id === "screen-title" || id === "screen-hub" || id === "screen-prologue") audio.playScene("hub");
  else if (id === "screen-fusion") audio.playScene("fusion");
  else if (id === "screen-family" || id === "screen-member-status") audio.playScene("family");
  else if (id === "screen-dungeon" || id === "screen-battle") {
    if (activeDungeon?.civKey) audio.playScene(activeDungeon.civKey);
    else audio.playScene("battle");
  }
}

function showGlobalToast(msg, ms = 2600) {
  const el = document.getElementById("global-toast");
  if (!el) return;
  el.textContent = msg;
  el.classList.remove("hidden");
  clearTimeout(el._t);
  el._t = setTimeout(() => el.classList.add("hidden"), ms);
}

function acquireGuidebook(id) {
  const job = unlockGuidebook(state, id);
  if (!job) return false;
  addLog("【職業傳承】永久解鎖新職業【" + JOBS[job].name + "】！下一位新生族人即可就任。");
  const walker = dungeonWalker;
  let resume = false;
  showClassUnlock(job, {
    onOpen: () => {
      if (walker && document.getElementById("screen-dungeon")?.classList.contains("active")) {
        resume = !walker.paused;
        walker.setPaused(true);
      }
    },
    onClose: () => {
      if (resume && activeDungeon && walker === dungeonWalker && document.getElementById("screen-dungeon")?.classList.contains("active")) walker.setPaused(false);
    }
  });
  return true;
}

function showPendingClassNotices() {
  if (!state || !Array.isArray(state.pendingClassNotices) || !state.pendingClassNotices.length) return;
  const jobs = state.pendingClassNotices;
  delete state.pendingClassNotices;
  saveState("auto", { skipBackup: true });
  for (const job of jobs) showClassUnlock(job);
}

function saveState(reason = "auto", opts = {}) {
  if (!state) return;
  const repaired = reconcileGuidebooks(state);
  for (const job of repaired.unlocked) {
    addLog("【職業傳承】永久解鎖新職業【" + JOBS[job].name + "】！");
    showClassUnlock(job);
  }
  state.version = APP_VERSION;
  saveCheckpoint(state, reason, opts);
}

function syncTitleSaveButtons() {
  const newBtn = document.getElementById("btn-new-game");
  const contBtn = document.getElementById("btn-continue-game");
  if (!newBtn || !contBtn) return;
  if (hasAnySave()) {
    contBtn.classList.remove("hidden");
    contBtn.classList.remove("btn-wood");
    contBtn.classList.add("btn-hanko");
    newBtn.classList.remove("btn-hanko");
    newBtn.classList.add("btn-wood");
    if (contBtn.parentElement && contBtn.parentElement.firstElementChild !== contBtn) {
      contBtn.parentElement.insertBefore(contBtn, newBtn);
    }
  } else {
    contBtn.classList.add("hidden");
    newBtn.classList.remove("btn-wood");
    newBtn.classList.add("btn-hanko");
  }
}

let activeConfirmCallback = null;
function openConfirmModal({ title, body, okLabel = "確認", cancelLabel = "取消", onConfirm }) {
  const modal = document.getElementById("modal-confirm");
  if (!modal) { if (onConfirm) onConfirm(); return; }
  document.getElementById("confirm-modal-title").textContent = title || "請確認";
  document.getElementById("confirm-modal-body").textContent = body || "";
  const okBtn = document.getElementById("btn-confirm-ok");
  const cancelBtn = document.getElementById("btn-confirm-cancel");
  const cancelX = document.getElementById("btn-confirm-cancel-x");
  okBtn.textContent = okLabel;
  cancelBtn.textContent = cancelLabel;
  const close = () => {
    modal.classList.add("hidden");
    activeConfirmCallback = null;
    kbNav?.updateHints();
  };
  activeConfirmCallback = close;
  cancelBtn.onclick = close;
  cancelX.onclick = close;
  okBtn.onclick = () => { close(); if (onConfirm) onConfirm(); };
  modal.classList.remove("hidden");
  kbNav?.updateHints();
}

function requestDungeonRetreat() {
  if (!activeDungeon) return;
  openConfirmModal({
    title: "提前撤回屋敷確認",
    body: "確定要提前結束本月討伐並撤回屋敷嗎？撤回後將帶回本趟已獲得的戰利品，但會立刻結算本月並進入下一個月（消耗 1 個月壽命）。",
    okLabel: "確認撤回屋敷（結束本月）",
    cancelLabel: "繼續探索",
    onConfirm: () => finishDungeonSafely("全隊平安撤回屋敷，將迷宮收穫全數帶回！"),
  });
}

function renderSettingsBackups() {
  const statusEl = document.getElementById("settings-save-status");
  const listEl = document.getElementById("settings-backup-list");
  const legacyBtn = document.getElementById("btn-restore-legacy");
  if (statusEl) {
    statusEl.textContent = state
      ? `目前存檔：${state.clanName}（${state.calendar.year}年${state.calendar.month}月・v${APP_VERSION}）`
      : "尚未載入存檔。";
  }
  if (legacyBtn) legacyBtn.classList.toggle("hidden", !hasLegacyRawBackup());
  if (!listEl) return;
  const backups = listBackups();
  if (!backups.length) {
    listEl.innerHTML = "<div style='font-size:11.5px;color:#77624c'>尚無自動輪替備份。</div>";
    return;
  }
  listEl.innerHTML = backups.map(b => `
    <div class="backup-row">
      <span><strong>${b.reasonLabel || b.label || "自動備份"}</strong>｜${b.clanName || "一族"} ${b.calendar?.year ?? b.year ?? 1}年${b.calendar?.month ?? b.month ?? 4}月（${b.savedAtLabel || new Date(b.savedAt).toLocaleTimeString()}）</span>
      <button class="btn-wood-sm btn-restore-bk" data-bkid="${b.id}">讀取</button>
    </div>
  `).join("");
  listEl.querySelectorAll(".btn-restore-bk").forEach(btn => {
    btn.onclick = () => {
      const restored = restoreBackupById(btn.dataset.bkid);
      if (restored) {
        state = hydrateState(hydrateAndMigrateState(restored));
        document.getElementById("modal-settings")?.classList.add("hidden");
        showScreen("screen-hub"); renderHub();
        showGlobalToast("已成功讀取自動備份！");
        showPendingClassNotices();
      }
    };
  });
}

function addLog(text) {
  if (!state) return;
  const stamp = "[" + state.calendar.year + "年" + state.calendar.month + "月]";
  state.historyLog.unshift(stamp + " " + text);
  if (state.historyLog.length > 60) state.historyLog.pop();
}

function bindGlobalEvents() {
  document.getElementById("btn-bgm-toggle").onclick = () => audio.toggleMute();
  document.getElementById("btn-bgm-next").onclick = () => audio.nextTrack();
  document.getElementById("btn-help-open").onclick = () => {
    const sel = document.getElementById("settings-bgm-select");
    if (sel && sel.options.length === 0) {
      sel.innerHTML = Object.entries(BGM_CATALOG).map(([k, v]) => "<option value=\"" + k + "\">" + v.title + "</option>").join("");
      sel.onchange = () => audio.playScene(sel.value);
    }
    if (sel && audio.currentKey) sel.value = audio.currentKey;
    renderSettingsBackups();
    document.getElementById("modal-settings").classList.remove("hidden");
  };
  document.getElementById("btn-export-save")?.addEventListener("click", () => {
    if (!state) return showGlobalToast("目前沒有可匯出的存檔。");
    const payload = exportSavePayload(state);
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: "application/json" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = `slime_dna_${state.clanName}_v${APP_VERSION}.json`;
    a.click();
    showGlobalToast("已匯出存檔 JSON！");
  });
  document.getElementById("btn-import-save")?.addEventListener("click", () => document.getElementById("input-import-save")?.click());
  document.getElementById("input-import-save")?.addEventListener("change", async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const txt = await file.text();
      const imported = importSaveFromJsonText(txt, state);
      if (imported?.state) {
        state = hydrateState(hydrateAndMigrateState(imported.state));
        saveState("import", { phase: "hub", forceBackup: true });
        document.getElementById("modal-settings")?.classList.add("hidden");
        showScreen("screen-hub"); renderHub();
        showGlobalToast("存檔匯入成功！");
      showPendingClassNotices();
      }
    } catch (err) { showGlobalToast("匯入失敗：" + err.message); }
    e.target.value = "";
  });
  document.getElementById("btn-restore-legacy")?.addEventListener("click", () => {
    const res = restoreLegacyRawBackup();
    if (res?.state) {
      state = hydrateState(hydrateAndMigrateState(res.state));
      document.getElementById("modal-settings")?.classList.add("hidden");
      showScreen("screen-hub"); renderHub();
      showGlobalToast("已救回舊版原始存檔！");
      showPendingClassNotices();
    }
  });
  document.getElementById("btn-settings-close").onclick = () => document.getElementById("modal-settings").classList.add("hidden");
  initClassGuide({ getState: () => state });
  const volEl = document.getElementById("range-volume"); if (volEl) volEl.oninput = () => audio.setVolume(Number(volEl.value));
  const resetBtn = document.getElementById("btn-reset-save"); if (resetBtn) resetBtn.onclick = () => {
    if (confirm("確定要清除目前的一族存檔並重新展開繪卷嗎？")) {
      localStorage.removeItem(SAVE_KEY);
      localStorage.removeItem(OLD_SAVE_KEY);
      location.reload();
    }
  };
  document.getElementById("btn-force-update").onclick = async () => {
    try {
      if ("serviceWorker" in navigator) {
        const regs = await navigator.serviceWorker.getRegistrations();
        await Promise.all(regs.map(r => r.unregister()));
      }
      if ("caches" in window) {
        const keys = await caches.keys();
        await Promise.all(keys.map(k => caches.delete(k)));
      }
    } catch (_) {}
    const url = new URL(location.href);
    url.searchParams.set("v", APP_VERSION + "_" + Date.now());
    location.replace(url.toString());
  };

  document.getElementById("btn-new-game").onclick = () => {
    if (hasAnySave()) {
      openConfirmModal({
        title: "展開新的一族繪卷",
        body: "目前已有進行中的一族存檔，展開新的一族繪卷將會覆蓋現有進度，確定要重新開始嗎？",
        okLabel: "確定重新開始",
        cancelLabel: "返回標題",
        onConfirm: () => startPrologue(),
      });
    } else {
      startPrologue();
    }
  };
  document.getElementById("btn-continue-game").onclick = () => {
    const loaded = loadBestSave();
    if (loaded?.state) {
      state = hydrateState(hydrateAndMigrateState(loaded.state));
      showScreen("screen-hub"); renderHub();
      showPendingClassNotices();
      if (loaded.note) showGlobalToast(loaded.note);
    }
  };
  document.getElementById("btn-prologue-skip").onclick = () => activeStory ? skipStory() : showClanCreation();
  document.getElementById("btn-prologue-next").onclick = () => nextPrologueLine();
  document.querySelector(".prologue-speech-box")?.addEventListener("click", (e) => {
    if (e.target.closest("button")) return;
    nextPrologueLine();
  });
  document.getElementById("btn-confirm-clan").onclick = () => confirmNewClan();

  document.getElementById("act-dungeon").onclick = () => openDungeonSelect();
  document.getElementById("act-fusion").onclick = () => openFusionScreen();
  document.getElementById("act-town").onclick = () => openTownModal();
  document.getElementById("act-rest").onclick = () => doClanRest();
  document.getElementById("btn-open-family").onclick = () => openFamilyScreen();
  const syncTestButtons = () => {
    const b1 = document.getElementById("btn-test-unlock-beasts");
    const b2 = document.getElementById("btn-test-unlock-jobs");
    if (b1) b1.textContent = `神獸全解放：${state?.testUnlockAllBeasts ? "開" : "關"}`;
    if (b2) b2.textContent = `10 職業全解鎖（含鬼頭/陰陽士）：${state?.testUnlockAllJobs ? "開" : "關"}`;
  };
  document.getElementById("btn-help-open")?.addEventListener("click", syncTestButtons);
  const tAdv = document.getElementById("btn-test-advance-month");
  if (tAdv) tAdv.onclick = () => { document.getElementById("modal-settings")?.classList.add("hidden"); advanceMonth(); };
  const tBoss = document.getElementById("btn-test-boss-now");
  if (tBoss) tBoss.onclick = () => {
    document.getElementById("modal-settings")?.classList.add("hidden");
    if (activeDungeon && dungeonWalker) dungeonWalker.triggerNearestEncounter(true);
    else addLog("請先進入迷宮後再使用「迷宮內直闖大將」！");
  };
  const tBeasts = document.getElementById("btn-test-unlock-beasts");
  if (tBeasts) tBeasts.onclick = () => {
    if (!state) return;
    state.testUnlockAllBeasts = !state.testUnlockAllBeasts;
    saveState(); syncTestButtons();
    if (document.getElementById("screen-fusion")?.classList.contains("active")) { renderFusionGrid(); renderFusionDetail(); }
  };
  const tJobs = document.getElementById("btn-test-unlock-jobs");
  if (tJobs) tJobs.onclick = () => {
    if (!state) return;
    state.testUnlockAllJobs = !state.testUnlockAllJobs;
    saveState(); syncTestButtons();
  };
  const tHyakki = document.getElementById("btn-test-jump-hyakki");
  if (tHyakki) tHyakki.onclick = () => {
    if (!state) return;
    document.getElementById("modal-settings")?.classList.add("hidden");
    state.calendar.month = state.hyakkiMonth - 1;
    if (state.calendar.month < 1) { state.calendar.month = 12; state.calendar.year = Math.max(1, state.calendar.year - 1); }
    advanceMonth();
  };

  document.getElementById("btn-open-equip").onclick = () => openEquipOugiModal("all");
  document.getElementById("btn-open-ougi").onclick = () => openEquipOugiModal("ougi");
  document.getElementById("btn-equip-ougi-close").onclick = () => {
    document.getElementById("modal-equip-ougi").classList.add("hidden");
    if (activeDungeon && document.getElementById("screen-dungeon")?.classList.contains("active")) {
      dungeonWalker?.setPaused(false);
      updateDungeonQuickItemCounts();
    } else {
      renderHub();
    }
    kbNav?.updateHints();
  };
  document.getElementById("btn-sell-duplicates").onclick = () => sellAllDuplicateEquipment();
  document.querySelectorAll("#inv-cat-tabs .civ-tab").forEach(btn => {
    btn.onclick = () => {
      invCategory = btn.dataset.cat || INV_FIRST_TAB;
      rememberInvTab();
      invSelectedId = null;
      renderEquipOugiModal();
    };
  });
  const btnDungeonBag = document.getElementById("btn-dungeon-open-bag");
  if (btnDungeonBag) btnDungeonBag.onclick = () => {
    dungeonWalker?.setPaused(true);
    openEquipOugiModal("all");
  };
  const btnTimeFlute = document.getElementById("btn-use-time-flute");
  if (btnTimeFlute) btnTimeFlute.onclick = () => useDungeonQuickItem("cs_time_flute");
  const btnFeverTorch = document.getElementById("btn-use-fever-torch");
  if (btnFeverTorch) btnFeverTorch.onclick = () => useDungeonQuickItem("cs_fever_torch");
  const btnVictoryClose = document.getElementById("btn-victory-close");
  if (btnVictoryClose) btnVictoryClose.onclick = () => {
    document.getElementById("modal-victory").classList.add("hidden");
    const cb = victoryCloseCallback;
    victoryCloseCallback = null;
    if (cb) cb();
    kbNav?.updateHints();
  };

  document.getElementById("btn-fusion-back").onclick = () => { showScreen("screen-hub"); renderHub(); };
  window.addEventListener("keydown", (e) => {
    const fusScreen = document.getElementById("screen-fusion");
    if (!fusScreen || !fusScreen.classList.contains("active")) return;
    if (document.querySelector(".modal:not(.hidden)")) return;
    const tag = (document.activeElement?.tagName || "").toLowerCase();
    const inForm = tag === "select" || tag === "input" || tag === "textarea";
    const k = e.key.toLowerCase();
    if (!inForm && ["arrowleft", "arrowright", "arrowup", "arrowdown"].includes(k)) {
      const list = getAllAvailableFusionGods().filter(b => fusionCivFilter === "all" || b.civilization?.id === fusionCivFilter);
      if (!list.length) return;
      const curIdx = Math.max(0, list.findIndex(b => b.id === selectedBeastId));
      const grid = document.getElementById("fusion-beast-grid");
      const cols = Math.max(1, grid ? getComputedStyle(grid).gridTemplateColumns.split(" ").filter(Boolean).length : 1);
      let nextIdx = curIdx;
      if (k === "arrowright") nextIdx = Math.min(list.length - 1, curIdx + 1);
      else if (k === "arrowleft") nextIdx = Math.max(0, curIdx - 1);
      else if (k === "arrowdown") nextIdx = Math.min(list.length - 1, curIdx + cols);
      else if (k === "arrowup") nextIdx = Math.max(0, curIdx - cols);
      if (nextIdx !== curIdx) {
        selectedBeastId = list[nextIdx].id;
        renderFusionGrid();
        renderFusionDetail();
        const selectedCard = document.querySelector(`#fusion-beast-grid [data-bid="${selectedBeastId}"]`);
        selectedCard?.focus({ preventScroll: true });
        selectedCard?.scrollIntoView({ block: "nearest", inline: "nearest", behavior: "auto" });
      }
      e.preventDefault();
    } else if (!inForm && (k === "[" || k === "]" || k === "q" || k === "e")) {
      const tabs = Array.from(document.querySelectorAll("#fusion-civ-tabs .civ-tab")).filter(t => !t.hidden);
      const curT = Math.max(0, tabs.findIndex(t => t.classList.contains("active")));
      const delta = (k === "]" || k === "e") ? 1 : -1;
      tabs[(curT + delta + tabs.length) % tabs.length]?.click();
      e.preventDefault();
    } else if (!inForm && k === "enter" && tag !== "button") {
      const btn = document.getElementById("btn-execute-fusion");
      if (btn && !btn.disabled) { btn.click(); e.preventDefault(); }
    }
  });
  const btnDBack = document.getElementById("btn-dungeon-back"); if (btnDBack) btnDBack.onclick = () => { dungeonWalker?.stop(); activeDungeon = null; clearDungeonShrineRecovery(); showScreen("screen-hub"); renderHub(); };
  document.getElementById("btn-family-back").onclick = () => { showScreen("screen-hub"); renderHub(); };
  document.getElementById("btn-town-close").onclick = () => document.getElementById("modal-town").classList.add("hidden");

  document.getElementById("btn-explore-nearest").onclick = () => dungeonWalker?.interactNearest();
  const dSpellBtn = document.getElementById("btn-dungeon-spell");
  if (dSpellBtn) dSpellBtn.onclick = () => toggleDungeonSpellPopover();
  const cmdItem = document.getElementById("cmd-item");
  if (cmdItem) cmdItem.onclick = () => battleEngine?.playerCommand("item_menu");
  const cmdSwap = document.getElementById("cmd-swap");
  if (cmdSwap) cmdSwap.onclick = () => battleEngine?.toggleSwapMenu();
  const btnNextFloor = document.getElementById("btn-dungeon-next-floor");
  if (btnNextFloor) btnNextFloor.onclick = () => {
    if (!dungeonWalker?.running) return;
    const nextIdx = (dungeonWalker.floorIndex + 1) % dungeonWalker.totalFloors;
    dungeonWalker.goToFloor(nextIdx);
  };
  document.getElementById("btn-use-tide-charm")?.addEventListener("click", () => useDungeonQuickItem("item_tide_charm"));
  document.getElementById("btn-use-ward-incense")?.addEventListener("click", () => useDungeonQuickItem("item_ward_incense"));
  document.getElementById("btn-use-lure-incense")?.addEventListener("click", () => useDungeonQuickItem("item_lure_incense"));
  document.getElementById("btn-test-princess-event")?.addEventListener("click", () => {
    if (!state) return;
    state.princessKidnapped = true;
    state.princessRescued = false;
    saveState();
    showGlobalToast("【測試】已觸發花露公主遭擄事件！出陣迷宮可選【闇之神籬】救出公主並解禁鬼頭！");
    renderHub();
  });
  document.getElementById("btn-sortie-prep-close")?.addEventListener("click", () => {
    document.getElementById("modal-sortie-prep")?.classList.add("hidden");
    kbNav?.updateHints();
  });
  document.getElementById("btn-sortie-open-bag")?.addEventListener("click", () => openEquipOugiModal("weapon"));
  document.getElementById("btn-sortie-confirm")?.addEventListener("click", () => {
    if (!pendingSortieDungeon) return;
    const party = getActiveParty();
    if (!party.length) return;
    document.getElementById("modal-sortie-prep")?.classList.add("hidden");
    enterDungeon(pendingSortieDungeon);
  });
  document.getElementById("btn-monthly-report-close")?.addEventListener("click", () => {
    document.getElementById("modal-monthly-report")?.classList.add("hidden");
    kbNav?.updateHints();
  });
  document.getElementById("btn-explore-retreat").onclick = () => requestDungeonRetreat();

  document.getElementById("cmd-attack").onclick = () => battleEngine.playerCommand("attack");
  document.getElementById("cmd-combo").onclick = () => battleEngine.playerCommand("combo_menu");
  document.getElementById("cmd-ougi").onclick = () => battleEngine.playerCommand("ougi");
  document.getElementById("cmd-skill").onclick = () => battleEngine.playerCommand("skill");
  document.getElementById("cmd-guard").onclick = () => battleEngine.playerCommand("guard");
  document.getElementById("cmd-flee").onclick = () => battleEngine.playerCommand("flee");
}

// ── 主線後期與結局：沿用序章的卷軸對話畫面 ──
const SCENE_PORTRAITS = {
  yomei_mask_cracked: ["assets/characters/67_yomei_mask_cracked.webp?v=g02-redraw", "夜冥・面具裂開"],
  yomei_breakdown: ["assets/characters/67_yomei_breakdown.webp?v=g02-redraw", "夜冥・崩潰"],
  yomei_released: ["assets/characters/67_yomei_released.webp?v=g02-redraw", "夜冥・敗亡釋然"],
  shizuku_wing_burned: ["assets/characters/66_shizuku_wing_burned.webp?v=g02-redraw", "小露・翅膀燒焦"],
  shizuku_wing_bandaged: ["assets/characters/66_shizuku_wing_bandaged.webp?v=g02-redraw", "小露・折翼後堅決隨行"],
  shizuku_curse_lifted: ["assets/characters/66_shizuku_curse_lifted.webp?v=g02-redraw", "小露・解咒落淚"],
};
let activeStory = null;

function getStoryScene(id) {
  const s = gameData?.script;
  if (!s) return null;
  const main = (s.main_story?.chapters || []).flatMap(c => c.scenes || []).find(sc => sc.scene === id);
  if (main) return main;
  const tr = (s.true_ending?.scenes || []).find(sc => sc.scene === id);
  if (tr) return tr;
  const fb = s.rival_yomei?.final_battle;
  const pm = /^F-01-P([123])$/.exec(id);
  if (pm && fb) {
    const p = fb.phases.find(x => x.phase === Number(pm[1]));
    return p ? { scene: id, title: fb.title + "・第" + ["一", "二", "三"][p.phase - 1] + "階段 " + p.name, lines: p.lines } : null;
  }
  if (id === "F-01-defeat" && fb) return { scene: id, title: fb.title + "・落櫻", lines: fb.defeat };
  if (id === "normal_ending" && s.normal_ending) {
    const n = s.normal_ending;
    return { scene: id, title: n.title, lines: [...n.lines, ...(n.family_roll?.closing || [])], fadeIn: true, choice: n.choice };
  }
  return null;
}

function markStorySeen(id) {
  if (!state) return;
  if (!Array.isArray(state.storySeen)) state.storySeen = [];
  if (!state.storySeen.includes(id)) {
    state.storySeen.push(id);
    saveState("story");
  }
}

function storyExtras() {
  let el = document.getElementById("story-extra");
  if (!el) {
    el = document.createElement("div");
    el.id = "story-extra";
    el.className = "story-extra hidden";
    document.querySelector("#screen-prologue .prologue-speech-box")?.appendChild(el);
  }
  return el;
}

function clearStoryChoices() {
  const el = storyExtras();
  el.replaceChildren();
  el.classList.add("hidden");
  document.querySelector("#screen-prologue .dialogue-footer")?.classList.remove("hidden");
}

function showStoryChoices(prompt, options) {
  const el = storyExtras();
  el.replaceChildren();
  if (prompt) {
    const p = document.createElement("p");
    p.className = "story-choice-prompt";
    p.textContent = prompt;
    el.appendChild(p);
  }
  for (const o of options) {
    const b = document.createElement("button");
    b.type = "button";
    b.className = "btn-wood-sm";
    b.dataset.storyChoice = o.id;
    b.textContent = o.text;
    b.onclick = (e) => { e.stopPropagation(); o.action(); };
    el.appendChild(b);
  }
  el.classList.remove("hidden");
  document.querySelector("#screen-prologue .dialogue-footer")?.classList.add("hidden");
  el.querySelector("button")?.focus({ preventScroll: true });
}

function openStoryScreen(onDone) {
  const screen = document.getElementById("screen-prologue");
  activeStory = {
    scenes: [], sceneIdx: 0, lineIdx: 0, onDone,
    wasActive: screen.classList.contains("active"),
    scrollY: window.scrollY,
    choiceOpen: false, menu: false,
  };
  screen.classList.add("active", "story-overlay");
  document.body.classList.add("story-overlay-open");
  document.getElementById("prologue-dialogue-view").classList.remove("hidden");
  document.getElementById("prologue-create-view").classList.add("hidden");
  const skip = document.getElementById("btn-prologue-skip");
  skip.textContent = "略過劇情 →";
  skip.classList.remove("hidden");
  clearStoryChoices();
  document.activeElement?.blur?.();
}

function playStoryScenes(ids, onDone = null, lineIdx = 0) {
  const scenes = ids.map(getStoryScene).filter(Boolean);
  if (!scenes.length) { if (onDone) onDone(); return; }
  if (!activeStory) openStoryScreen(onDone);
  activeStory.scenes = scenes;
  activeStory.sceneIdx = 0;
  activeStory.lineIdx = Math.min(lineIdx, scenes[0].lines.length - 1);
  activeStory.choiceOpen = false;
  activeStory.menu = false;
  const sources = new Set();
  for (const sc of scenes) for (const l of sc.lines) {
    if (Object.prototype.hasOwnProperty.call(SCENE_PORTRAITS, l.portrait)) sources.add(SCENE_PORTRAITS[l.portrait][0]);
  }
  sources.forEach(src => { const img = new Image(); img.src = src; });
  renderPrologueLine();
}

function closeStoryScreen(runCallback = true) {
  if (!activeStory) return;
  const cb = activeStory.onDone;
  activeStory = null;
  const screen = document.getElementById("screen-prologue");
  screen.classList.remove("active", "story-overlay");
  document.body.classList.remove("story-overlay-open");
  document.getElementById("btn-prologue-skip").textContent = "略過序章 →";
  clearStoryChoices();
  window.scrollTo(0, 0);
  if (runCallback && cb) cb();
  kbNav?.updateHints();
}

function finishStoryScene() {
  const sc = activeStory.scenes[activeStory.sceneIdx];
  markStorySeen(sc.scene);
  activeStory.sceneIdx++;
  activeStory.lineIdx = 0;
  if (activeStory.sceneIdx >= activeStory.scenes.length) closeStoryScreen();
  else renderPrologueLine();
}

function showEndingChoice(sc) {
  activeStory.choiceOpen = true;
  document.getElementById("btn-prologue-skip").classList.add("hidden");
  showStoryChoices(sc.choice.prompt, sc.choice.options.map(o => ({
    id: o.id,
    text: o.id === "end_rest" ? "回到屋敷，稍後再讀真結局" : o.text,
    action: () => {
      activeStory.choiceOpen = false;
      clearStoryChoices();
      document.getElementById("btn-prologue-skip").classList.remove("hidden");
      if (o.id === "end_continue") {
        activeStory.scenes.splice(activeStory.sceneIdx + 1, 0, ...(gameData.script.true_ending?.scenes || []));
      }
      finishStoryScene();
    },
  })));
}

function nextStoryLine() {
  if (!activeStory || activeStory.choiceOpen || activeStory.menu) return;
  const sc = activeStory.scenes[activeStory.sceneIdx];
  if (activeStory.lineIdx + 1 < sc.lines.length) {
    activeStory.lineIdx++;
    renderPrologueLine();
  } else if (sc.choice) {
    showEndingChoice(sc);
  } else finishStoryScene();
}

function skipStory() {
  if (!activeStory) return;
  if (activeStory.menu) { closeStoryScreen(); return; }
  if (activeStory.choiceOpen) return;
  // 略過時仍保留結局選擇
  const choiceIdx = activeStory.scenes.findIndex((sc, i) => i >= activeStory.sceneIdx && sc.choice);
  const end = choiceIdx >= 0 ? choiceIdx : activeStory.scenes.length;
  for (let i = activeStory.sceneIdx; i < end; i++) markStorySeen(activeStory.scenes[i].scene);
  if (choiceIdx >= 0) {
    activeStory.sceneIdx = choiceIdx;
    const sc = activeStory.scenes[choiceIdx];
    activeStory.lineIdx = sc.lines.length - 1;
    renderPrologueLine();
    showEndingChoice(sc);
  } else closeStoryScreen();
}

function openStoryArchive() {
  if (!state || activeStory) return;
  const relics = state.relicsReclaimed || 0;
  openStoryScreen(null);
  activeStory.menu = true;
  document.getElementById("prologue-scene-tag").textContent = "主線繪卷";
  document.getElementById("btn-prologue-skip").textContent = "關閉 →";
  document.getElementById("prologue-speaker").textContent = "旁白";
  document.getElementById("prologue-text").textContent = "選擇要閱讀的一段故事。";
  document.getElementById("prologue-portrait-wrap").classList.add("hidden");
  const options = [];
  if (relics >= 4) options.push({ id: "ch4", text: "第四章至第五章・小露折翼", action: () => playStoryScenes(["C4-03", "C5-01"]) });
  if (relics >= 5) {
    options.push({ id: "final", text: "最終決戰・秩序王座", action: () => playStoryScenes(["F-01-P1", "F-01-P2", "F-01-P3"]) });
    options.push({ id: "ending", text: "決戰之後・櫻色殘火", action: () => playStoryScenes(["F-01-defeat", "normal_ending"]) });
    options.push({ id: "true", text: "真結局・萬華開時", action: () => playStoryScenes((gameData.script.true_ending?.scenes || []).map(sc => sc.scene)) });
  }
  showStoryChoices("", options);
}

function renderHubStoryPortrait() {
  if (!state) return;
  const relics = state.relicsReclaimed || 0;
  let btn = document.getElementById("btn-story-archive");
  if (!btn) {
    btn = document.createElement("button");
    btn.id = "btn-story-archive";
    btn.type = "button";
    btn.className = "btn-wood-sm";
    btn.textContent = "閱讀主線繪卷";
    btn.onclick = openStoryArchive;
    document.querySelector("#screen-hub .shizuku-speech")?.appendChild(btn);
  }
  btn.classList.toggle("hidden", relics < 4);
  const img = document.querySelector("#screen-hub .shizuku-portrait-img");
  if (!img) return;
  let p = ["assets/characters/66_shizuku.png", "引路花精・小露"];
  if (relics >= 5 && Array.isArray(state.storySeen) && state.storySeen.includes("T-04")) p = SCENE_PORTRAITS.shizuku_curse_lifted;
  else if (relics >= 4) p = SCENE_PORTRAITS.shizuku_wing_bandaged;
  if (img.getAttribute("src") !== p[0]) img.setAttribute("src", p[0]);
  img.alt = p[1];
}

function formatStoryText(text) {
  const head = getHeadMember();
  const values = {
    head: head?.name || "當主",
    name: head?.name || "",
    first_name: state?.members?.[0]?.name || head?.name || "初代",
    gen: head?.generation || state?.members?.length || 1,
    clan: state?.clanName || "",
    year: state?.calendar?.year || 1,
    month: state?.calendar?.month || 4,
  };
  return String(text || "").replace(/\{(\w+)\}/g, (m, k) => Object.prototype.hasOwnProperty.call(values, k) ? String(values[k]) : m);
}

window.addEventListener("keydown", (e) => {
  if (!activeStory) return;
  if (e.ctrlKey || e.metaKey || e.altKey) return;
  e.stopImmediatePropagation();
  const k = e.key.toLowerCase();
  const buttons = Array.from(document.querySelectorAll("#screen-prologue button"))
    .filter(b => b.checkVisibility() && !b.disabled);
  if (k === "tab" || ((activeStory.choiceOpen || activeStory.menu) && ["arrowdown", "arrowup", "arrowleft", "arrowright"].includes(k))) {
    e.preventDefault();
    const list = activeStory.choiceOpen || activeStory.menu ? buttons.filter(b => b.id !== "btn-prologue-skip") : buttons;
    if (!list.length) return;
    const dir = (k === "tab" && e.shiftKey) || k === "arrowup" || k === "arrowleft" ? -1 : 1;
    const i = list.indexOf(document.activeElement);
    list[(i < 0 ? (dir > 0 ? 0 : list.length - 1) : (i + dir + list.length) % list.length)].focus({ preventScroll: true });
    return;
  }
  if (k === "enter" || k === " " || k === "z") {
    e.preventDefault();
    if (e.repeat) return;
    if (activeStory.choiceOpen || activeStory.menu || document.activeElement?.id === "btn-prologue-skip") {
      const a = document.activeElement;
      if (a && buttons.includes(a)) a.click();
    } else nextStoryLine();
  } else if (k === "escape" || k === "x") {
    e.preventDefault();
    if (!e.repeat) skipStory();
  }
}, true);

function attachStoryToBattle(engine) {
  const isFinal = st => Boolean(st?.isBoss && st.bossStaging?.isFestivalBoss && st.bossStaging.id === "fest_boss_5" && (state?.relicsReclaimed || 0) < 5);
  const showBossDialogue = engine.showBossDialogue.bind(engine);
  const advanceTurn = engine.advanceTurn.bind(engine);
  const finishBattle = engine.finishBattle.bind(engine);

  engine.showBossDialogue = (stage, onContinue) => {
    const st = engine.state;
    if (!isFinal(st) || stage !== "intro" || !getStoryScene("F-01-P1")) {
      showBossDialogue(stage, onContinue);
      return;
    }
    const seen = Array.isArray(state.storySeen) ? state.storySeen : [];
    const before = [];
    if (!seen.includes("C4-03")) before.push("C4-03");
    if (!seen.includes("C5-01")) before.push("C5-01");
    st.phase = "story";
    st.storyPhase = 1;
    const intro = () => showBossDialogue(stage, () => {
      st.phase = "story";
      playStoryScenes(["F-01-P1"], () => onContinue?.());
    });
    if (before.length) playStoryScenes(before, intro);
    else intro();
  };

  const pendingPhases = st => {
    const cap = st.enemies?.find(e => e.isCaptain);
    if (!cap) return [];
    const ratio = cap.alive ? cap.hp / Math.max(1, cap.maxHp) : 0;
    const out = [];
    const current = st.storyPhase || 1;
    if (current < 2 && ratio <= 2 / 3) out.push("F-01-P2");
    if (current < 3 && ratio <= 1 / 3) out.push("F-01-P3");
    if (out.length) st.storyPhase = out[out.length - 1] === "F-01-P3" ? 3 : 2;
    return out;
  };

  engine.advanceTurn = () => {
    const st = engine.state;
    if (isFinal(st) && st.phase === "active") {
      const cap = st.enemies.find(e => e.isCaptain);
      const leader = st.allies.find(a => a.isLeader);
      if (cap?.alive && (!leader || leader.alive)) {
        const phases = pendingPhases(st);
        if (phases.length) {
          st.phase = "story";
          st.busy = true;
          playStoryScenes(phases, () => {
            if (engine.state !== st) return;
            st.phase = "active";
            st.busy = false;
            engine.advanceTurn();
          });
          return;
        }
      }
    }
    return advanceTurn();
  };

  engine.finishBattle = result => {
    const st = engine.state;
    if (isFinal(st) && st.phase === "active" && result === "victory") {
      // 一擊擊敗時，仍依序補上尚未播放的階段台詞
      const phases = pendingPhases(st);
      if (phases.length) {
        st.phase = "story";
        st.busy = true;
        playStoryScenes(phases, () => {
          if (engine.state !== st) return;
          st.phase = "active";
          finishBattle(result);
        });
        return;
      }
    }
    return finishBattle(result);
  };
}

function startPrologue() {
  document.getElementById("btn-prologue-skip").textContent = "略過序章 →";
  prologueSceneIdx = 0; prologueLineIdx = 0;
  ["assets/characters/67_yomei_young_adventurer.png", "assets/characters/67_yomei_young_defeated.png"].forEach(src => {
    const img = new Image();
    img.src = src;
  });
  showScreen("screen-prologue");
  document.getElementById("prologue-dialogue-view").classList.remove("hidden");
  document.getElementById("btn-prologue-skip")?.classList.remove("hidden");
  document.getElementById("prologue-create-view").classList.add("hidden");
  renderPrologueLine();
}

function renderPrologueLine() {
  let sc, line, sceneIdx, lineIdx;
  if (activeStory) {
    sceneIdx = activeStory.sceneIdx; lineIdx = activeStory.lineIdx;
    sc = activeStory.scenes[sceneIdx];
    line = sc.lines[lineIdx];
  } else {
    sceneIdx = prologueSceneIdx; lineIdx = prologueLineIdx;
    const scenes = gameData.script?.prologue?.scenes || [];
    sc = scenes[prologueSceneIdx];
    if (!sc) { showClanCreation(); return; }
    line = sc.lines?.[prologueLineIdx];
    if (!line) { prologueSceneIdx++; prologueLineIdx = 0; renderPrologueLine(); return; }
  }  document.getElementById("prologue-scene-tag").textContent = sc.title || ("第 " + (prologueSceneIdx + 1) + " 幕");
  const speakerName = line.speaker || "旁白";
  document.getElementById("prologue-speaker").textContent = speakerName;
  document.getElementById("prologue-text").textContent = activeStory ? formatStoryText(line.text) : (line.text || "");
  const pWrap = document.getElementById("prologue-portrait-wrap");
  const pImg = document.getElementById("prologue-portrait-img");
  const castPortraits = [
    ["小露", "assets/characters/66_shizuku.png"],
    ["夜冥", "assets/characters/67_yomei.png"],
    ["白核", "assets/characters/68_shirokaku.png"],
    ["刻影", "assets/characters/69_kokuei.png"],
    ["萬華", "assets/characters/70_manka.png"],
  ];
  if (pWrap && pImg) {
    const hit = castPortraits.find(([k]) => speakerName.includes(k));
    // 序章 P-01 的夜冥仍是少年冒險者，只使用對應情境立繪，不能用百年後的魔王立繪
    const youngYomei = speakerName.includes("年輕") && speakerName.includes("夜冥");
    const youngPortraits = {
      yomei_young_adventurer: ["assets/characters/67_yomei_young_adventurer.png", "年輕的夜冥・新手冒險者"],
      yomei_young_defeated: ["assets/characters/67_yomei_young_defeated.png", "年輕的夜冥・被史萊姆打倒"],
    };
    let portrait = hit ? [hit[1], speakerName] : null;
    if (sc.scene === "P-01" || youngYomei) {
      portrait = Object.prototype.hasOwnProperty.call(youngPortraits, line.portrait) ? youngPortraits[line.portrait] : null;
    } else if (Object.prototype.hasOwnProperty.call(SCENE_PORTRAITS, line.portrait)) {
      portrait = SCENE_PORTRAITS[line.portrait];
    }
    if (portrait) {
      pImg.src = portrait[0];
      pImg.alt = portrait[1];
      pWrap.classList.remove("hidden");
    } else {
      pWrap.classList.add("hidden");
    }
  }
  document.getElementById("prologue-progress").textContent = "第 " + (sceneIdx + 1) + " 幕・" + (lineIdx + 1) + " / " + sc.lines.length;
  if (activeStory) {
    const stage = document.querySelector("#screen-prologue .prologue-stage");
    stage.classList.remove("story-fade-in");
    if (sc.fadeIn && lineIdx === 0) {
      void stage.offsetWidth;
      stage.classList.add("story-fade-in");
    }
  }
}

function nextPrologueLine() {
  if (activeStory) { nextStoryLine(); return; }
  const scenes = gameData.script?.prologue?.scenes || [];
  const sc = scenes[prologueSceneIdx];
  if (!sc) { showClanCreation(); return; }
  prologueLineIdx++;
  if (prologueLineIdx >= (sc.lines?.length || 0)) { prologueSceneIdx++; prologueLineIdx = 0; }
  if (prologueSceneIdx >= Math.min(2, scenes.length)) showClanCreation();
  else renderPrologueLine();
}

function showClanCreation() {
  document.getElementById("prologue-dialogue-view").classList.add("hidden");
  document.getElementById("prologue-create-view").classList.remove("hidden");
  document.getElementById("btn-prologue-skip")?.classList.add("hidden");
  document.getElementById("prologue-scene-tag").textContent = "立族";
}

function confirmNewClan() {
  const clanName = document.getElementById("input-clan-name").value.trim() || "白核一族";
  const headName = document.getElementById("input-head-name").value.trim() || "白露";
  const styleRadio = document.querySelector('input[name="init-style"]:checked');
  const initStyle = styleRadio ? styleRadio.value : "style2";
  const altStyle = initStyle === "style1" ? "style2" : "style1";
  const town = { weapon: 1, armor: 1, item: 1, shrine: 1 };

  const m1 = ensureMemberV3Fields(createInitialMember(headName, initStyle, true, 0, town), 0);
  m1.job = "swordsman"; m1.row = "front";
  m1.equipment = { weapon: "wp_sw_1", armor: "ar_1", accessory: null };
  m1.ougis = [createPersonalOugi(m1)];

  const m2 = ensureMemberV3Fields(createInitialMember("青嵐", altStyle, false, 1, town), 1);
  m2.job = "archer"; m2.row = "back";
  m2.equipment = { weapon: "wp_ar_1", armor: null, accessory: null };

  const m3 = ensureMemberV3Fields(createInitialMember("月澄", initStyle, false, 2, town), 2);
  m3.job = "lancer"; m3.row = "front";
  m3.equipment = { weapon: "wp_ln_1", armor: null, accessory: null };

  state = {
    version: APP_VERSION,
    clanName,
    calendar: { year: 1, month: 4 },
    resources: { gold: 560, soulfire: 320 },
    town,
    fusionCounts: {},
    inventory: ["wp_sw_1", "wp_sw_2", "wp_ar_1", "wp_ln_1", "wp_on_1", "ar_1", "ar_1", "ac_1", "cs_1", "cs_time_flute", "cs_fever_torch", "item_tide_charm", "item_ward_incense", "item_lure_incense", "item_smoke_bomb"], heirlooms: [], dungeonShortcuts: {},
    deceasedLineage: [],
    members: [m1, m2, m3],
    historyLog: ["[1年4月] 「" + clanName + "」點燃屋敷燈籠，初代當主「" + headName + "」領悟【" + m1.ougis[0].name + "】，率領族人踏上破咒之旅。"],
  };
  state = hydrateState(state);
  saveState();
  playLanternCutscene(clanName, () => { showScreen("screen-hub"); renderHub(); });
}

function renderTitleShowcase() {
  const wrap = document.getElementById("title-showcase-row");
  if (!wrap) return;
  let deceased = [];
  try {
    const raw = localStorage.getItem(SAVE_KEY) || localStorage.getItem(OLD_SAVE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      deceased = (parsed.deceasedLineage && parsed.deceasedLineage.length)
        ? parsed.deceasedLineage
        : (parsed.members || []).filter(m => m && m.alive === false);
    }
  } catch (_) {}

  if (deceased.length > 0) {
    const recent = deceased.slice(-4);
    window.__petalIntensity = 2.0;
    wrap.classList.add("memorial-mode");
    wrap.innerHTML = recent.map((m, idx) =>
      `<div class="title-slime-pedestal memorial-slime" style="animation-delay:${(idx * 0.25).toFixed(2)}s" title="${m.name}（第${m.generation}代・${getTribeName(m.style)}）">` +
      `<div class="slime-doll-wrap"><img src="${memberSlimeSrc(m, `assets/slime_v8_rig/${m.style}/views/front_34/composed_256.png`)}" alt="${m.name}" class="pixel-img title-slime" /><div class="doll-accessory-layer" data-slot="memorial-${m.id}"></div></div></div>`
    ).join("");
  } else {
    window.__petalIntensity = 1.0;
    wrap.classList.remove("memorial-mode");
    wrap.innerHTML = `<div class="title-slime-pedestal title-slime-solo"><div class="slime-doll-wrap"><img src="assets/slime_v8_rig/style2/views/front_34/composed_256.png" alt="靈族史萊姆" class="pixel-img title-slime" /><div class="doll-accessory-layer" data-slot="title-solo"></div></div></div>`;
  }
}

function playLanternCutscene(clanName, onDone) {
  const overlay = document.getElementById("cutscene-lantern");
  const titleEl = document.getElementById("lantern-clan-title");
  if (!overlay) { if (onDone) onDone(); return; }
  if (titleEl) titleEl.textContent = (clanName || "白核一族") + "・燈火重燃";
  overlay.classList.remove("hidden", "fading-out", "lit");
  void overlay.offsetWidth;
  overlay.classList.add("lit");
  let finished = false;
  const finish = () => {
    if (finished) return; finished = true; overlay.onclick = null;
    overlay.classList.add("fading-out");
    setTimeout(() => { overlay.classList.add("hidden"); overlay.classList.remove("fading-out", "lit"); if (onDone) onDone(); }, 300);
  };
  overlay.onclick = finish;
  setTimeout(finish, 2000);
}

function getLivingMembers() { return (state?.members || []).filter(m => m && m.alive !== false); }
function getHeadMember() { const living = getLivingMembers(); return living.find(m => m.isHead) || living[0]; }
function getAssignedTrainerIds() {
  return new Set(Object.values(state?.trainingAssignments || {}).filter(Boolean));
}
function getEligibleCombatMembers() {
  const trainers = getAssignedTrainerIds();
  return getLivingMembers().filter(m => (m.ageMonths ?? 2) >= 2 && !trainers.has(m.id));
}
function getActiveParty() {
  const eligible = getEligibleCombatMembers();
  const byId = new Map(eligible.map(m => [m.id, m]));
  let party = (state?.partyIds || []).map(id => byId.get(id)).filter(Boolean).slice(0, 4);
  if (!party.length) party = eligible.slice(0, 4);
  return party;
}
function getPartyLeader(party = null) {
  const p = party || getActiveParty();
  return p.find(m => m.id === state?.leaderId) || p.find(m => m.isHead) || p[0] || null;
}
function getUnlockedJobList() {
  if (state?.testUnlockAllJobs) return JOB_LIST;
  const set = new Set(state?.unlockedJobs || STARTER_JOB_IDS);
  return JOB_LIST.filter(j => set.has(j.id));
}

function renderHub() {
  if (!state) return;
  renderHubStoryPortrait();
  const mIdx = (state.calendar.month - 1) % 12;
  const report = gameData.script?.monthly_reports?.months?.[mIdx] || { season: "櫻開", season_text: "滿山櫻花盛開，亦已開始飄落。" };
  document.getElementById("hub-era-year").textContent = "櫻曆" + toKanjiNum(state.calendar.year) + "年";
  document.getElementById("hub-lunar-month").textContent = LUNAR_MONTHS[mIdx] || "卯月";
  document.getElementById("hub-date-label").textContent = "第 " + state.calendar.year + " 年 " + state.calendar.month + " 月";
  document.getElementById("hub-season-tag").textContent = report.season || "櫻開";
  document.getElementById("hub-clan-name").textContent = state.clanName;
  document.getElementById("res-gold").textContent = state.resources.gold;
  document.getElementById("res-soulfire").textContent = state.resources.soulfire;
  document.getElementById("hub-month-text").textContent = report.season_text || "";

  const head = getHeadMember();
  const allSLines = gameData.script?.guide_shizuku?.lines || [];
  const monthLines = allSLines.filter(l => l.situation === "month_start");
  const sLines = monthLines.length ? monthLines : allSLines;
  const picked = sLines[(state.calendar.year * 12 + state.calendar.month) % Math.max(1, sLines.length)];
  const rawLine = picked?.text || "早安，{head}。新的一個月，屋敷燈籠已經點好了。";
  document.getElementById("hub-shizuku-line").textContent = rawLine.replaceAll("{head}", head?.name || "當主").replaceAll("{clan}", state.clanName).replaceAll("{month}", String(state.calendar.month));

  // v0.7.0：月初隨從小露狀態提醒 ＋ 未來三個月預報
  const briefing = buildAideMonthBriefing(state);
  const alertsEl = document.getElementById("hub-aide-alerts");
  if (alertsEl) {
    alertsEl.innerHTML = briefing.alerts.slice(0, 4).map(a =>
      `<li class="alert-${a.level}">${a.text}</li>`
    ).join("");
  }
  const forecastEl = document.getElementById("hub-forecast-strip");
  if (forecastEl) {
    const fc = buildThreeMonthForecast(state);
    forecastEl.innerHTML = fc.map(f => `
      <div class="forecast-card ${f.isFestival ? "is-festival" : ""}">
        <div class="forecast-head">
          <span>${f.year}年${f.month}月（${f.season}）</span>
          <span class="forecast-tide" style="background:${f.tideColor}">${f.tideLabel.split("（")[0]}</span>
        </div>
        ${f.events.slice(0, 2).map(ev => `<div class="forecast-ev" title="${ev.text}"><b style="color:${ev.color}">[${ev.tag}]</b> ${ev.text}</div>`).join("")}
      </div>
    `).join("");
  }

  const t = state.town;
  document.getElementById("hub-town-summary").textContent = `商${toKanjiNum(t.weapon)}・復${toKanjiNum(t.armor)}・娛${toKanjiNum(t.item)}・宗${toKanjiNum(t.shrine)} ｜ 行囊 ${state.inventory.length} 件`;

  // 在世族人：顯示全部在世族人，分成「出陣小隊」與「在家／訓育中」兩列（不再只取前 4 名）
  const livingAll = getLivingMembers();
  const partyNow = getActiveParty();
  const partyIdSet = new Set(partyNow.map(m => m.id));
  const homeMembers = livingAll.filter(m => !partyIdSet.has(m.id));
  const hubTrainers = getAssignedTrainerIds();
  const rosterEl = document.getElementById("hub-roster-list");
  const renderCard = (m, idx, group) => {
    ensureMemberV3Fields(m, idx);
    const total = getMemberTotalStats(m);
    const remain = Math.max(0, m.lifespanMonths - m.ageMonths);
    const hpPct = Math.round(((m.stats.hp ?? total.maxHp) / total.maxHp) * 100);
    const hVal = Math.max(0, Math.min(100, Math.round(m.health ?? 100)));
    const hStat = getHealthStatus(m);
    const wp = m.equipment?.weapon ? getItemById(m.equipment.weapon) : null;
    const ar = m.equipment?.armor ? getItemById(m.equipment.armor) : null;
    const imgSrc = memberSlimeSrc(m, `assets/slime_v8_rig/${m.style}/views/front_34/composed_256.png`);
    const wpHtml = wp ? `<img src="${wp.icon}" class="pixel-img mini-eq-icon" title="${wp.name}" />` : "";
    const arHtml = ar ? `<img src="${ar.icon}" class="pixel-img mini-eq-icon" title="${ar.name}" />` : "";
    const ougiHtml = m.ougis?.length ? `<div class="pr-ougi-tag">奧義：${m.ougis[0].name}</div>` : "";
    const isInfant = (m.ageMonths ?? 2) < 2;
    const statusHtml = group === "party" ? ""
      : `<span class="pr-status-tag ${isInfant ? "infant" : ""}">${isInfant ? `訓育中・${m.ageMonths ?? 0}月齡` : (hubTrainers.has(m.id) ? "指導中・留守" : "在家")}</span>`;
    const rowCtrl = group === "party"
      ? `<button class="pr-row-badge btn-toggle-row" data-mid="${m.id}">${m.row === "front" ? "前列" : "後列"}</button>`
      : "";
    return `<div class="party-ribbon-card ${hVal < 45 ? "health-warn" : ""} ${group === "home" ? "pr-home-card" : ""}" data-mid="${m.id}">` +
      `<div class="pr-avatar">${m.isHead ? '<span class="pr-head-seal">當主</span>' : ""}<img src="${imgSrc}" alt="${m.name}" class="pixel-img" /><span class="pr-job-badge" title="${JOBS[m.job]?.name || "劍士"}（職業於誕生／訓育期決定，滿2月齡初陣後固定）">${JOBS[m.job]?.name || "劍士"}</span></div>` +
      `<div class="pr-body">` +
        `<div class="pr-top"><strong>${m.name}</strong>${statusHtml}<span class="pr-meta">第${m.generation}代・${getTribeName(m.style)}・忠${m.loyalty ?? 80}</span></div>` +
        `<div class="pr-bar-row"><span class="pr-bar-k">體</span><div class="pr-bar"><i style="width:${hpPct}%;background:#b82c22"></i></div><span class="pr-bar-v">${m.stats.hp ?? total.maxHp}</span></div>` +
        `<div class="pr-bar-row"><span class="pr-bar-k">健</span><div class="pr-bar"><i style="width:${hVal}%;background:${hVal < 45 ? "#c53a28" : "#2f8f5b"}"></i></div><span class="pr-bar-v">${hVal}</span></div>` +
        `<div class="pr-life-row"><span>殘壽 ${remain}月・${hStat.label}</span><div class="pr-mini-icons">${wpHtml}${arHtml}${rowCtrl}</div></div>` +
        ougiHtml +
      `</div></div>`;
  };
  const groupHtml = (label, list, group, emptyText) => `<div class="hub-roster-group hub-roster-${group}">` +
    `<div class="hub-roster-group-label">${label}<small>${list.length} 名</small></div>` +
    `<div class="hub-party-strip">${list.length ? list.map((m, i) => renderCard(m, i, group)).join("") : `<span class="hub-roster-empty">${emptyText}</span>`}</div></div>`;
  rosterEl.innerHTML = `<div class="hub-roster-groups">` +
    groupHtml("出陣小隊", partyNow, "party", "目前沒有可出陣的族人") +
    (homeMembers.length ? groupHtml("在家／訓育中", homeMembers, "home", "") : "") +
    `</div>`;
  rosterEl.classList.add("hub-roster-host");

  rosterEl.querySelectorAll(".party-ribbon-card").forEach(card => {
    card.onclick = () => openMemberStatusScreen(card.dataset.mid, "screen-hub");
  });
  rosterEl.querySelectorAll(".btn-toggle-row").forEach(btn => {
    btn.onclick = (e) => {
      e.stopPropagation();
      const m = state.members.find(x => x.id === btn.dataset.mid);
      if (m) { m.row = m.row === "front" ? "back" : "front"; saveState(); renderHub(); }
    };
  });
  rosterEl.querySelectorAll(".pr-job-select").forEach(sel => {
    sel.onclick = (e) => e.stopPropagation();
    sel.onchange = (e) => {
      e.stopPropagation();
      const m = state.members.find(x => x.id === sel.dataset.mid);
      if (m && JOBS[sel.value]) {
        m.job = sel.value;
        m.row = JOBS[m.job].preferredRow || m.row;
        saveState();
        renderHub();
      }
    };
  });
  document.getElementById("hub-history-log").innerHTML = state.historyLog.slice(0, 7).map(l => `<li>${l}</li>`).join("");
}

function initKeyboardNavigation() {
  const catOrder = ["weapon", "armor", "accessory", "consumable", "treasure", "guidebook", "scroll", "spells", "ougi", "training", "gift"];
  kbNav = new KeyboardNavigator({
    onDungeonKey: (k) => {
      if (k === "1") { useDungeonQuickItem("cs_time_flute"); return true; }
      if (k === "2") { useDungeonQuickItem("cs_fever_torch"); return true; }
      if (k === "3") { useDungeonQuickItem("item_tide_charm"); return true; }
      if (k === "4") { useDungeonQuickItem("item_ward_incense"); return true; }
      if (k === "5") { useDungeonQuickItem("item_lure_incense"); return true; }
      if (k === "m") { toggleDungeonSpellPopover(); return true; }
      if (k === "i") { dungeonWalker?.setPaused(true); openEquipOugiModal("all"); return true; }
      if (k === "e" || k === "enter" || k === "z") { dungeonWalker?.interactNearest(); return true; }
      if (k === "escape" || k === "x") {
        if (!document.getElementById("modal-confirm")?.classList.contains("hidden")) {
          document.getElementById("btn-confirm-cancel")?.click();
          return true;
        }
        requestDungeonRetreat();
        return true;
      }
      if (k === "o") { document.getElementById("btn-help-open")?.click(); return true; }
      return false;
    },
    onBattleKey: (k, e) => {
      if (k === "o") { document.getElementById("btn-help-open")?.click(); return true; }
      const shingenBox = document.getElementById("battle-shingen-box");
      if (shingenBox && !shingenBox.classList.contains("hidden")) {
        if (k === "1" || k === "2" || k === "3") {
          const btn = shingenBox.querySelector(`.shingen-plaque[data-sidx="${Number(k) - 1}"]`);
          if (btn) { btn.click(); return true; }
        }
        if (k === "x" || k === "escape" || k === "4") {
          document.getElementById("btn-reject-shingen")?.click();
          return true;
        }
      }
      const cmdMap = { "1": "cmd-attack", "2": "cmd-combo", "3": "cmd-ougi", "4": "cmd-skill", "5": "cmd-guard", "6": "cmd-flee" };
      if (cmdMap[k]) {
        const b = document.getElementById(cmdMap[k]);
        if (b && !b.disabled) { b.click(); return true; }
      }
      // 方向鍵／Tab 循環目標（先前列、後後列）；Enter／Z 確認攻擊目前目標
      const st = battleEngine?.state;
      const subOpen = st && (st.showComboMenu || st.showSpellMenu || st.showItemMenu || st.showSwapMenu);
      if (!subOpen && ["arrowleft", "arrowup", "arrowright", "arrowdown", "tab"].includes(k)) {
        const dir = (k === "arrowleft" || k === "arrowup" || (k === "tab" && e?.shiftKey)) ? -1 : 1;
        if (battleEngine.cycleTarget(dir)) return true;
      }
      if (!subOpen && (k === "enter" || k === "z")) {
        // 進言面板開啟時，Enter 不可繞過進言直接攻擊隱藏的指令
        if (shingenBox && !shingenBox.classList.contains("hidden")) return false;
        const b = document.getElementById("cmd-attack");
        if (b && !b.disabled && st && st.phase === "active" && !st.busy) { b.click(); return true; }
      }
      if (k === "q" || k === "e") {
        const chips = Array.from(document.querySelectorAll("#battle-target-row .target-chip"));
        if (chips.length > 1) {
          const cur = chips.findIndex(c => c.classList.contains("selected"));
          const next = (cur + (k === "e" ? 1 : -1) + chips.length) % chips.length;
          chips[next].click();
          return true;
        }
      }
      return false;
    },
    onInventoryTabSwitch: (dir) => {
      const idx = catOrder.indexOf(invCategory);
      invCategory = catOrder[((idx < 0 ? 0 : idx) + dir + catOrder.length) % catOrder.length];
      rememberInvTab();
      invSelectedId = null;
      renderEquipOugiModal();
    },
    onInventoryMemberSwitch: (dir) => {
      if (document.querySelector("#equip-ougi-body .cg-book")) return;
      const living = getLivingMembers();
      if (!living.length) return;
      const idx = living.findIndex(m => m.id === invTargetMemberId);
      invTargetMemberId = living[(idx + dir + living.length) % living.length].id;
      renderEquipOugiModal();
    },
    onEscape: (sid) => {
      if (sid === "screen-fusion") document.getElementById("btn-fusion-back")?.click();
      else if (sid === "screen-family") document.getElementById("btn-family-back")?.click();
      else if (sid === "screen-member-status") document.getElementById("btn-ms-back")?.click();
      else if (sid === "screen-dungeon-select") document.getElementById("btn-dselect-back")?.click();
    },
  });
  kbNav.init();
  window.addEventListener("keydown", (e) => {
    const tag = (e.target?.tagName || "").toLowerCase();
    if (tag === "input" || tag === "textarea" || tag === "select") return;
    if (e.key.toLowerCase() === "o") {
      const m = document.getElementById("modal-settings");
      if (m) {
        m.classList.toggle("hidden");
        kbNav?.updateHints();
      }
    }
    if (e.key.toLowerCase() === "t" && document.getElementById("screen-hub")?.classList.contains("active") && !kbNav?.getActiveModal()) {
      openTownModal();
    }
  });
}

function updateDungeonQuickItemCounts() {
  const pairs = [
    ["cs_time_flute", "qty-time-flute", "btn-use-time-flute"],
    ["cs_fever_torch", "qty-fever-torch", "btn-use-fever-torch"],
    ["item_tide_charm", "qty-tide-charm", "btn-use-tide-charm"],
    ["item_ward_incense", "qty-ward-incense", "btn-use-ward-incense"],
    ["item_lure_incense", "qty-lure-incense", "btn-use-lure-incense"],
  ];
  for (const [id, qId, bId] of pairs) {
    const cnt = (state?.inventory || []).filter(x => x === id).length;
    const qEl = document.getElementById(qId);
    const bEl = document.getElementById(bId);
    if (qEl) qEl.textContent = `×${cnt}`;
    if (bEl) bEl.disabled = cnt <= 0;
  }
}

function useDungeonQuickItem(itemId) {
  if (!state || !dungeonWalker || !dungeonWalker.running) return;
  const idx = state.inventory.indexOf(itemId);
  if (idx < 0) {
    const ev = document.getElementById("dungeon-event-text");
    if (ev) ev.textContent = itemId === "cs_time_flute" ? "行囊中已無【時光回溯之笛】！" : "行囊中已無【熱狂火炬】！";
    return;
  }
  state.inventory.splice(idx, 1);
  if (itemId === "cs_time_flute") {
    dungeonWalker.restoreTorch(TIME_FLUTE_RESTORE_SEGMENTS);
    addLog("在迷宮吹響【時光回溯之笛】，恢復 2 格火把時間！");
  } else if (itemId === "cs_fever_torch") {
    dungeonWalker.igniteFever(2);
    addLog("點燃【熱狂火炬】，立刻引爆朱紅熱火雙倍時段！");
  }
  else if (itemId === "item_tide_charm") {
    state.inventory.splice(idx, 1);
    dungeonWalker.applyTideCharm();
    document.getElementById("dungeon-event-text").textContent = "【引波御守】已發動！淹水區域暫時退潮，水下暗道開放通行！";
  } else if (itemId === "item_ward_incense") {
    state.inventory.splice(idx, 1);
    dungeonWalker.useWardIncense();
    document.getElementById("dungeon-event-text").textContent = "【退魔香】已點燃！靈霧隱蔽隊伍氣息，妖魔暫時不會追擊！";
  } else if (itemId === "item_lure_incense") {
    state.inventory.splice(idx, 1);
    dungeonWalker.useLureIncense();
    document.getElementById("dungeon-event-text").textContent = "【招鬼香】已點燃！強制點燃 2 格紅火熱潮，雙倍奉納與掉寶！";
  }
  saveState();
  updateDungeonQuickItemCounts();
}

function toggleDungeonSpellPopover() {
  const pop = document.getElementById("dungeon-spell-popover");
  if (!pop || !dungeonWalker) return;
  const willOpen = pop.classList.contains("hidden");
  if (!willOpen) { pop.classList.add("hidden"); return; }
  const party = getActiveParty();
  const dungeonSpells = SPELLS_CATALOG.filter(s => s.dungeonEffect);
  const rows = dungeonSpells.map(sp => {
    const caster = party.find(m => (m.learnedSpells || []).includes(sp.id) && (m.stats?.mp ?? m.stats?.maxMp ?? 20) >= sp.mpCost);
    const anyKnows = party.some(m => (m.learnedSpells || []).includes(sp.id));
    return `<button class="dungeon-spell-btn" data-spid="${sp.id}" ${caster ? "" : "disabled"}>
      <div><strong>[${sp.element}] ${sp.name}</strong>（技力 ${sp.mpCost}）<div style="font-size:11px;color:#5c4938">${sp.desc}</div></div>
      <span>${caster ? `${caster.name}施放` : (anyKnows ? "技力不足" : "未習得(需卷物)")}</span>
    </button>`;
  }).join("");
  pop.innerHTML = `<h4>✨ 迷宮移動術（需取得卷物並翌月習得）</h4><div class="dungeon-spell-list">${rows}</div>`;
  pop.querySelectorAll("button[data-spid]").forEach(btn => {
    btn.onclick = () => {
      const sp = getSpellById(btn.dataset.spid);
      if (!sp) return;
      const caster = getActiveParty().find(m => (m.learnedSpells || []).includes(sp.id) && (m.stats?.mp ?? m.stats?.maxMp ?? 20) >= sp.mpCost);
      if (!caster) return;
      caster.stats.mp = Math.max(0, (caster.stats.mp ?? caster.stats.maxMp) - sp.mpCost);
      dungeonWalker.castDungeonSpell(sp.dungeonEffect, sp.name);
      pop.classList.add("hidden");
      saveState();
    };
  });
  pop.classList.remove("hidden");
}

function openEquipOugiModal(cat = null) {
  invCategory = cat && cat !== "all" && cat !== "equip" ? cat : loadLastInvTab();
  rememberInvTab();
  invSelectedId = null;
  const living = getLivingMembers();
  if (!invTargetMemberId || !living.find(m => m.id === invTargetMemberId)) {
    invTargetMemberId = living[0]?.id || null;
  }
  document.getElementById("modal-equip-ougi").classList.remove("hidden");
  renderEquipOugiModal();
  kbNav?.updateHints();
}

function sellAllDuplicateEquipment() {
  if (!state) return;
  const stacked = stackInventory(state.inventory || [], state.heirlooms || []);
  let soldCount = 0;
  let earnedGold = 0;
  for (const row of stacked) {
    if (row.item.slot === "consumable" || row.item.isHeirloom || row.item.slot === "scroll" || row.item.slot === "guidebook") continue;
    if (row.count > 1) {
      const extra = row.count - 1;
      const unitPrice = getItemSellPrice(row.item);
      for (let i = 0; i < extra; i++) {
        const idx = state.inventory.indexOf(row.id);
        if (idx >= 0) {
          state.inventory.splice(idx, 1);
          soldCount++;
          earnedGold += unitPrice;
        }
      }
    }
  }
  if (soldCount > 0) {
    state.resources.gold += earnedGold;
    addLog(`一鍵變賣 ${soldCount} 件重複裝備，獲得 +${earnedGold} 銀兩！`);
    saveState();
    renderEquipOugiModal();
  }
}

let ougiTeachPickerFor = null;
let ougiListScroll = 0;
function renderEquipOugiModal() {
  const body = document.getElementById("equip-ougi-body");
  const bookRepair = reconcileGuidebooks(state);
  if (bookRepair.unlocked.length || bookRepair.returned) {
    state.pendingClassNotices = Array.from(new Set([...(state.pendingClassNotices || []), ...bookRepair.unlocked]));
    saveState("equipment", { skipBackup: true });
    setTimeout(showPendingClassNotices, 0);
  }
  const nonItemTab = ["ougi", "spells", "training", "gift"].includes(invCategory);
  const previousScroll = body.dataset.category === invCategory ? (body.firstElementChild?.scrollTop || 0) : 0;
  body.replaceChildren();
  body.dataset.category = invCategory;
  body.classList.toggle("inv-nonitem-body", nonItemTab);
  document.getElementById("btn-sell-duplicates")?.classList.toggle("hidden", nonItemTab);
  const goldBadge = document.getElementById("inv-gold-badge");
  if (goldBadge) goldBadge.textContent = `銀兩：${state.resources.gold} ｜ 奉納：${state.resources.soulfire}`;

  document.querySelectorAll("#inv-cat-tabs .civ-tab").forEach(btn => {
    btn.classList.toggle("active", btn.dataset.cat === invCategory);
  });

  const living = getLivingMembers();
  living.forEach((m, i) => { ensureMemberGrowthFields(m); ensureMemberV3Fields(m, i); });
  if (!invTargetMemberId || !living.find(m => m.id === invTargetMemberId)) {
    invTargetMemberId = living[0]?.id || null;
  }
  const targetMember = living.find(m => m.id === invTargetMemberId) || living[0];

  // ── 術與卷物一覽（O1+O2+O3） ──
  if (invCategory === "spells") {
    const ownedSet = new Set(state.ownedScrolls || []);
    body.innerHTML = `
      <section class="inv-full-panel">
        <p>
          <strong>卷物習得法則：</strong>先自迷宮戰利品／寶箱取得「術之卷物」（一族已取得 ${SPELLS_CATALOG.filter(sp => ownedSet.has(sp.scrollId) || (state.inventory || []).includes(sp.scrollId) || learnersOf(state, sp.id).length).length}/${SPELLS_CATALOG.length} 卷），返家推進一個月後，心／技素質達標的族人即自動習得！有族人習得後，卷物會收入此術錄，不再佔行囊。輔助術不可併せ，採「重ねがけ」疊加。
        </p>
        <div class="clan-panel-grid">
          ${SPELLS_CATALOG.map(sp => {
            const hasScroll = ownedSet.has(sp.scrollId) || (state.inventory || []).includes(sp.scrollId);
            const allLearners = learnersOf(state, sp.id);
            const learners = allLearners.filter(l => l.alive).map(l => l.name);
            const goneLearners = allLearners.filter(l => !l.alive).map(l => l.name);
            const rec = state.clanSpellRecord?.[sp.scrollId] || {};
            const learned = allLearners.length > 0;
            const pending = (state.inventory || []).includes(sp.scrollId);
            const badge = learned ? "已收入術錄" : (pending ? "待習得" : (hasScroll ? "已持卷物" : "未得卷物"));
            const when = rec.learnedAt?.month ? `（櫻曆 ${rec.learnedAt.year} 年 ${rec.learnedAt.month} 月習得）` : "";
            const dimL = sp.reqDim === "xin" ? "心" : "技";
            const elL = EL_LABELS[sp.reqEl] || sp.reqEl;
            return `<div class="clan-sub-card" style="${hasScroll ? "" : "opacity:0.65"}">
              <div style="display:flex;justify-content:space-between;align-items:center">
                <strong>[${sp.element}] ${sp.name}（技力 ${sp.mpCost}）</strong>
                <span class="hanko-mini" style="background:${learned ? "#2d6a4f" : (pending ? "#9a6b12" : "#6c6258")}">${badge}</span>
              </div>
              <small style="color:#66513c">習得門檻：${dimL}${elL} ≥ ${sp.reqVal} ｜ ${sp.canCombo ? "可併せ(4/6/8×)" : (sp.category === "buff" ? "輔助・重ねがけ" : "特殊術")}${sp.dungeonEffect ? " ｜ ★迷宮可用" : ""}</small>
              <div>${sp.desc}</div>
              <small style="color:#2b5c8a">已習得族人：${learners.length ? learners.join("、") : "尚無"}${goneLearners.length ? `（已故：${goneLearners.join("、")}）` : ""}${when}</small>
              ${pending ? `<small style="display:block;color:#9a6b12">${pendingScrollStatus(state, sp.scrollId)}</small>` : ""}
            </div>`;
          }).join("")}
        </div>
      </section>`;
    return;
  }

  // ── 新生兒訓育分頁（F1+F2+F3：0`1月齡不可出陣、指派留守指導者、親子同職繼承奧義） ──
  if (invCategory === "training") {
    const infants = living.filter(m => (m.ageMonths ?? 2) < 2);
    const adults = living.filter(m => (m.ageMonths ?? 2) >= 2);
    const unlockedJobs = getUnlockedJobList();
    if (!infants.length) {
      const pending = state.pendingBirths?.length || 0;
      const pendingHtml = pending ? '<div class="train-inherit yes">已有 ' + pending + ' 名新嗣將於下個月初誕生。</div>' : "";
      body.innerHTML = '<section class="inv-full-panel inv-empty-panel"><div class="inv-empty-content">' +
        '<span class="hanko-seal seal-lg">育</span><h3>目前沒有待訓育的新生兒</h3>' +
        '<p>0～1 月齡的新生兒會在這裡接受訓育。交神後，新嗣將於<strong>下個月初</strong>誕生，可指派留守長輩訓育 2 個月；由同職業親代指導，還能繼承親代奧義。</p>' +
        pendingHtml + '</div></section>';
      return;
    }
    const cards = infants.map(c => {
      const curTrainerId = state.trainingAssignments?.[c.id] || "";
      const curTrainer = adults.find(a => a.id === curTrainerId);
      const parentId = c.parents?.slimeParentId || c.parentId;
      const parent = state.members.find(m => m.id === parentId);
      const isParentTrainer = Boolean(curTrainer && c.parents?.slimeParentId === curTrainer.id);
      const sameJob = Boolean(curTrainer && curTrainer.job === c.job);
      const childKeys = new Set((c.ougis || []).map(o => o.templateKey || o.name));
      const newOugis = (curTrainer?.ougis || []).filter(o => {
        const key = o.templateKey || o.name;
        if (childKeys.has(key)) return false;
        childKeys.add(key);
        return true;
      });
      const willInherit = isParentTrainer && sameJob && newOugis.length > 0;
      let inheritance;
      if (willInherit) inheritance = "🔥 下月初將繼承：【" + newOugis.map(o => o.name).join("、") + "】";
      else if (!curTrainer) inheritance = "目前自主修習，不會繼承奧義。請指派同職業親代指導。";
      else if (!isParentTrainer) inheritance = "指導者不是親代，本次只提升成長，不會傳承奧義。";
      else if (!sameJob) inheritance = "親代與子代職業不同，本次不會傳承奧義。親代職業為【" + (JOBS[curTrainer.job]?.name || "未知") + "】。";
      else if (!(curTrainer.ougis || []).length) inheritance = "親代尚未習得秘傳奧義，目前沒有可傳承的奧義。";
      else inheritance = "子代已習得親代所持有的全部秘傳奧義。";

      let forecast;
      if (curTrainer?.stats?.raw) {
        const young = (curTrainer.ageMonths ?? 8) < 13;
        const rows = [
          { label:"成功", chance:young ? 22 : 55, mult:1 },
          { label:"普通", chance:young ? 43 : 33, mult:.70 },
          { label:"未盡理想", chance:young ? 35 : 12, mult:.40 }
        ];
        const tr = rows.map(row => {
          let sum = 0;
          for (const d of DIMS) for (const e of ELS) sum += Math.max(1, Math.round(((curTrainer.stats.raw[d]?.[e] ?? 16) * .18 + 1.5) * row.mult));
          return '<tr><td>' + row.label + '</td><td>' + row.chance + '%</td><td>+' + sum + '</td><td>+' + Math.max(4, Math.round(14 * row.mult)) + '</td><td>+' + Math.max(2, Math.round(6 * row.mult)) + '</td></tr>';
        }).join("");
        forecast = '<table class="train-forecast"><thead><tr><th>成果</th><th>機率</th><th>素質合計</th><th>體力</th><th>技力</th></tr></thead><tbody>' + tr + '</tbody></table>';
      } else {
        forecast = '<div class="train-self">12 軸素質合計 +0～12（每軸 55% 機率 +1）<br>體力 +2 ｜ 技力 +1</div>';
      }
      const duplicate = curTrainer && infants.some(other => other.id !== c.id && state.trainingAssignments?.[other.id] === curTrainer.id);
      const jobOptions = unlockedJobs.map(j => '<option value="' + j.id + '"' + (j.id === c.job ? " selected" : "") + '>' + j.name + '</option>').join("");
      const mentorOptions = adults.map(a => {
        const isPar = c.parents?.slimeParentId === a.id;
          const tag = isPar
            ? (a.job === c.job && a.ougis?.length ? " ★親代同職可傳奧義（不扣忠誠）" : " ★親代指導（不扣忠誠）")
            : (a.ageMonths < 13 ? "（年輕・忠誠−4）" : "（老練指導）");
        return '<option value="' + a.id + '"' + (a.id === curTrainerId ? " selected" : "") + '>' + a.name + '（' + a.ageMonths + '月齡・' + JOBS[a.job]?.name + '）' + tag + '</option>';
      }).join("");
      const parentDesc = parent ? [JOBS[parent.job]?.name, parent.alive === false ? "已故" : (parent.ageMonths ?? 0) + "月齡", "奧義 " + (parent.ougis?.length || 0) + " 項"].filter(Boolean).join("・") : "一族血脈";
      const trainerDesc = curTrainer ? [JOBS[curTrainer.job]?.name, curTrainer.ageMonths + "月齡", "忠誠 " + (curTrainer.loyalty ?? 80)].join("・") : "不佔留守名額，成長較少";
      const trainerNote = curTrainer ? ((curTrainer.ageMonths ?? 8) < 13 ? "未滿 13 月齡・指導者忠誠 −4" : "老練指導・無忠誠扣減") : "無額外代價";
      return `<article class="clan-sub-card train-card">
        <header class="train-card-head">
          <img class="train-sprite" src="${memberSlimeSrc(c, `assets/slime_v8_rig/${c.style === "style1" ? "style1" : "style2"}/views/front_34/composed_256.png`)}" alt="">
          <div><h4>${c.name}</h4><div class="train-meta">第${c.generation}代・${getTribeName(c.style)}・${c.ageMonths ?? 0}月齡・${JOBS[c.job]?.name || "劍士"}</div></div>
          <span class="train-progress">已訓育 ${c.trainedMonths || 0} 月</span>
        </header>
        <div class="train-card-main">
          <div class="train-column">
            <div class="train-info">
              <div><small>親代</small><strong>${c.parents?.slimeParentName || parent?.name || "初代"}</strong><span>${parentDesc}</span><span>神獸：${c.parents?.beastName || "純血"}</span></div>
              <div><small>本月指導者</small><strong>${curTrainer ? curTrainer.name : "自主修習"}</strong><span>${trainerDesc}</span><span>${trainerNote}</span></div>
            </div>
            <div class="train-controls">
              <label>子代職業（滿 2 月齡前可選）<select class="train-job-sel" data-cid="${c.id}" data-kb-item="true">${jobOptions}</select></label>
              <label>選擇留守指導者<select class="train-mentor-sel" data-cid="${c.id}" data-kb-item="true"><option value="">自主修習（不佔留守名額）</option>${mentorOptions}</select></label>
            </div>
            ${trainingClassHint(c)}
            ${duplicate ? '<div class="train-inherit">注意：同一位指導者也負責其他新生兒，忠誠代價會分別計算。</div>' : ""}
          </div>
          <div class="train-column">
            <div class="train-result"><h5>下月初預期成果</h5>${forecast}</div>
            <div class="train-inherit ${willInherit ? "yes" : ""}"><strong>奧義傳承</strong><div>${inheritance}</div><small>子代目前奧義：${(c.ougis || []).map(o => o.name).join("、") || "尚無"}</small></div>
          </div>
        </div>
      </article>`;
    }).join("");
    body.innerHTML = '<section class="inv-full-panel"><div class="inv-panel-heading"><h4>幼年新生兒訓育</h4><span>共 ' + infants.length + ' 名・下個月初結算</span></div>' +
      '<p>0～1 月齡新生兒不可出陣。指導者當月須留守屋敷，不可出陣或交神；由<strong>同職業親代</strong>指導，可傳承【秘傳奧義】。</p>' +
      '<div class="clan-panel-grid train-grid ' + (infants.length === 1 ? "train-single" : "") + '">' + cards + '</div></section>';
    body.querySelectorAll(".train-job-sel").forEach(sel => {
      sel.onchange = () => {
        const ch = state.members.find(m => m.id === sel.dataset.cid);
        if (ch) { ch.job = sel.value; ch.row = JOBS[ch.job]?.preferredRow || "front"; saveState(); renderEquipOugiModal(); }
      };
    });
    body.querySelectorAll(".train-mentor-sel").forEach(sel => {
      sel.onchange = () => {
        state.trainingAssignments = state.trainingAssignments || {};
        if (sel.value) state.trainingAssignments[sel.dataset.cid] = sel.value;
        else delete state.trainingAssignments[sel.dataset.cid];
        saveState(); renderEquipOugiModal();
      };
    });
    if (previousScroll && body.firstElementChild) body.firstElementChild.scrollTop = previousScroll;
    return;
  }

  // ── 授與珍品分頁（#18 提升忠誠度，防止離家出走） ──
  if (invCategory === "gift") {
    const treasures = stackInventory(state.inventory || [], state.heirlooms || []).filter(s => s.item.slot === "treasure");
    body.innerHTML = `
      <section class="inv-full-panel">
        <p>
          <strong>忠誠與授與法則：</strong>非當主族人若忠誠度低於 <strong>20</strong>（且非殘櫻臨終期），月初將可能帶著銀兩與道具<strong>離家出走</strong>！將珍品名品授與族人可大幅提升忠誠度。
        </p>
        <div class="clan-panel-grid">
          ${living.map(m => `<div class="clan-sub-card">
            <div style="display:flex;justify-content:space-between">
              <strong>${m.isHead ? "★當主 " : ""}${m.name}（${JOBS[m.job]?.name}）</strong>
              <span style="color:${(m.loyalty ?? 80) < 35 ? "#b82c22" : "#2d6a4f"};font-weight:700">忠誠 ${m.loyalty ?? 80}/100</span>
            </div>
            ${(m.loyalty ?? 80) < 35 ? `<small style="color:#b82c22">⚠ 忠誠度危險！請盡快授與珍品安撫！</small>` : ""}
            <div style="display:flex;flex-wrap:wrap;gap:5px;margin-top:4px">
              ${treasures.length ? treasures.map(tr => `<button class="btn-wood-sm btn-gift-tr" data-mid="${m.id}" data-tid="${tr.id}">贈 ${tr.item.name} (×${tr.count}, +${tr.item.effect?.loyalty || 16})</button>`).join("") : `<small style="color:#77624c">行囊無珍品（請至城下商店街購買）</small>`}
            </div>
          </div>`).join("")}
        </div>
      </section>`;
    body.querySelectorAll(".btn-gift-tr").forEach(btn => {
      btn.onclick = () => {
        const mem = state.members.find(x => x.id === btn.dataset.mid);
        const item = getItemById(btn.dataset.tid);
        const idx = state.inventory.indexOf(btn.dataset.tid);
        if (!mem || !item || idx < 0) return;
        state.inventory.splice(idx, 1);
        const gain = item.effect?.loyalty || 16;
        mem.loyalty = Math.min(100, (mem.loyalty ?? 80) + gain);
        addLog(`將珍品【${item.name}】授與【${mem.name}】，${mem.name}欣喜不已（忠誠 +${gain} → ${mem.loyalty}）！`);
        saveState(); renderEquipOugiModal();
      };
    });
    return;
  }

  // ── 秘傳奧義分頁（O5 素質達標創作 / O6 僅耗健康度不耗技力 / O7 親代訓練繼承與斷代復活） ──
  // 重新設計：依職業分組的精簡清單＋詳情；只顯示健康度消耗；傳授改為「挑選可習得的同職業後代」。
  if (invCategory === "ougi") {
    const allOugis = [];
    const seen = new Set();
    for (const m of state.members) {
      for (const og of (m.ougis || [])) {
        if (!seen.has(og.id)) {
          seen.add(og.id);
          allOugis.push({ ougi: getOugiDetailInfo(og), holders: living.filter(x => (x.ougis || []).some(o => o.id === og.id)) });
        }
      }
    }
    if (!allOugis.length) {
      body.innerHTML = `
        <div class="inv-ougi-list"><p style="padding:16px;color:#66513c">一族尚未開創秘傳奧義。帶族人於迷宮取得 1 場勝利後，即可依其姓名與職業領悟專屬自創奧義！</p></div>
        <div class="inv-ougi-detail"><div class="inv-lore-box">奧義法則：發動奧義只消耗珍貴的<strong>健康度</strong>，威力遠超常規攻擊；同職業的後代可世代傳承，並能觸發【奧義併擊】。</div></div>`;
      return;
    }
    const jobOrder = JOB_LIST.map(j => j.id);
    allOugis.sort((a, b) => jobOrder.indexOf(a.ougi.job) - jobOrder.indexOf(b.ougi.job));
    if (!invSelectedId || !allOugis.find(x => x.ougi.id === invSelectedId)) {
      invSelectedId = allOugis[0].ougi.id;
    }
    const sel = allOugis.find(x => x.ougi.id === invSelectedId) || allOugis[0];
    const og = sel.ougi;
    const knows = (m) => (m.ougis || []).some(o => o.id === og.id || (og.templateKey && o.templateKey === og.templateKey));
    const creator = state.members.find(m => m.id === og.creatorId) || state.members.find(m => m.name === og.creatorName) || null;
    const isDescendantOfCreator = (m) => {
      if (!creator) return (m.generation || 1) > (og.generation || 1);
      let cur = m; const guard = new Set();
      while (cur && !guard.has(cur.id)) {
        guard.add(cur.id);
        const pid = cur.parents?.slimeParentId;
        if (!pid) return false;
        if (pid === creator.id) return true;
        cur = state.members.find(x => x.id === pid);
      }
      return false;
    };
    const sameJob = living.filter(m => m.job === og.job && m.id !== creator?.id);
    const eligibleStudents = sameJob.filter(m => !knows(m) && isDescendantOfCreator(m));
    const sameJobNotDesc = sameJob.filter(m => !knows(m) && !isDescendantOfCreator(m));
    const trainers = getAssignedTrainerIds();
    const stateTag = (m) => (m.ageMonths ?? 2) < 2 ? "訓育中" : (trainers.has(m.id) ? "指導中" : ((state.partyIds || []).includes(m.id) ? "出陣" : "在家"));
    const esc = (t) => String(t ?? "").replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));

    const groups = [];
    for (const entry of allOugis) {
      let g = groups.find(x => x.job === entry.ougi.job);
      if (!g) { g = { job: entry.ougi.job, items: [] }; groups.push(g); }
      g.items.push(entry);
    }
    const listHtml = groups.map(g => `
      <div class="ougi-group">
        <div class="ougi-group-head"><span class="hanko-mini">${JOBS[g.job]?.seal || "奧"}</span><strong>${JOBS[g.job]?.name || "其他"}</strong><small>${g.items.length} 式</small></div>
        ${g.items.map(entry => {
          const o = entry.ougi;
          const kn = entry.holders.map(h => h.name).join("、");
          return `<button class="ougi-row ${o.id === og.id ? "selected" : ""}" data-kb-item="true" data-ougi-id="${o.id}">
            <span class="ougi-row-name">${esc(o.name)}</span>
            <span class="ougi-row-meta">創始 ${esc(o.creatorName)}・${kn ? "習得 " + esc(kn) : "<em>目前無人習得</em>"}</span>
            <span class="ougi-row-cost" title="消耗健康度">健 -${o.healthCost}</span>
          </button>`;
        }).join("")}
      </div>`).join("");

    const holdersHtml = sel.holders.length
      ? sel.holders.map(h => `<span class="ougi-chip">${esc(h.name)}<small>${JOBS[h.job]?.name || ""}・${stateTag(h)}</small></span>`).join("")
      : `<span class="ougi-none">目前沒有在世族人習得（秘傳仍保留於家譜，可由同職業後代承接）</span>`;
    const eligibleHtml = eligibleStudents.length
      ? eligibleStudents.map(m => `<span class="ougi-chip ougi-chip-learn">${esc(m.name)}<small>${m.ageMonths ?? 0}月齡・${stateTag(m)}</small></span>`).join("")
      : `<span class="ougi-none">目前沒有可習得的同職業後代${sameJobNotDesc.length ? "（同職業但非創始族人後代：" + sameJobNotDesc.map(m => esc(m.name)).join("、") + "）" : ""}</span>`;

    const pickerHtml = ougiTeachPickerFor === og.id && eligibleStudents.length ? `
      <div class="ougi-teach-picker" role="group" aria-label="選擇傳授對象">
        <div class="ougi-teach-picker-title">選擇要傳授的同職業後代：</div>
        ${eligibleStudents.map(m => `<button class="btn-wood-sm ougi-teach-target" data-kb-item="true" data-teach-ougi="${og.id}" data-student="${m.id}">${esc(m.name)}<small>${JOBS[m.job]?.name}・${m.ageMonths ?? 0}月齡・${stateTag(m)}</small></button>`).join("")}
        <button class="btn-wood-sm ougi-teach-cancel" data-kb-item="true">取消</button>
      </div>` : "";

    body.innerHTML = `
      <div class="inv-ougi-list ougi-compact-list">${listHtml}</div>
      <div class="inv-ougi-detail ougi-detail-v2">
        <div class="inv-detail-hero">
          <span class="hanko-seal seal-lg">${JOBS[og.job]?.seal || "奧"}</span>
          <div>
            <h4 class="ougi-detail-name">${esc(og.name)}</h4>
            <div class="ougi-detail-sub">創始族人：<strong>${esc(og.creatorName)}</strong>${creator && creator.alive === false ? "（已故）" : ""} ｜ ${og.jobName}專屬${og.inheritable === false ? "" : " ｜ 可傳承給同職業後代"}</div>
          </div>
        </div>
        <div class="ougi-fact-row">
          <span><small>作用範圍</small><b>${esc(og.rangeLabel)}</b></span>
          <span><small>消耗</small><b class="ougi-cost">健康度 -${og.healthCost}</b></span>
          ${og.powerMult ? `<span><small>威力</small><b>${og.powerMult} 倍</b></span>` : ""}
        </div>
        <div class="inv-lore-box ougi-effect"><strong>奧義效果：</strong>${esc(og.desc)}</div>
        <div class="ougi-people"><small>在世已習得</small><div class="ougi-chip-row">${holdersHtml}</div></div>
        <div class="ougi-people"><small>可習得（同職業後代）</small><div class="ougi-chip-row">${eligibleHtml}</div></div>
        <p class="ougi-rule-note">傳承法則：同職業的親代在子代 0～1 月齡訓育期間指導，子代即可繼承；也可在此直接傳授給同職業後代。施放只消耗健康度，不耗體力與技力。</p>
        <div class="inv-action-bar ougi-action-bar">
          ${eligibleStudents.length
            ? `<button class="btn-hanko ougi-teach-open" data-kb-item="true" data-ougi-teach-open="${og.id}">傳授【${esc(og.name)}】▸ 選擇後代</button>`
            : `<span class="ougi-none">${sameJob.some(m => !knows(m)) ? "沒有可傳授的同職業後代。" : "同職業的在世後代皆已習得，或目前沒有同職業後代。"}</span>`}
        </div>
        ${pickerHtml}
      </div>
    `;
    const listEl = body.querySelector(".inv-ougi-list");
    if (listEl) listEl.scrollTop = ougiListScroll;
    listEl?.addEventListener("scroll", () => { ougiListScroll = listEl.scrollTop; });
    body.querySelectorAll("[data-ougi-id]").forEach(btn => {
      btn.onclick = () => {
        if (listEl) ougiListScroll = listEl.scrollTop;
        invSelectedId = btn.dataset.ougiId; ougiTeachPickerFor = null; renderEquipOugiModal();
        body.querySelector(`[data-ougi-id="${invSelectedId}"]`)?.focus({ preventScroll: true });
      };
    });
    body.querySelector(".ougi-teach-open")?.addEventListener("click", () => {
      ougiTeachPickerFor = og.id; renderEquipOugiModal();
      body.querySelector(".ougi-teach-target")?.focus();
    });
    body.querySelector(".ougi-teach-cancel")?.addEventListener("click", () => {
      ougiTeachPickerFor = null; renderEquipOugiModal();
      body.querySelector(".ougi-teach-open")?.focus();
    });
    body.querySelectorAll("[data-teach-ougi]").forEach(btn => {
      btn.onclick = () => {
        const st = state.members.find(m => m.id === btn.dataset.student);
        if (!st) return;
        st.ougis = st.ougis || [];
        st.ougis.push({ ...og, inheritedFrom: og.creatorName });
        addLog(`【奧義傳承】${st.name} 繼承了秘傳奧義【${og.name}】！`);
        ougiTeachPickerFor = null;
        saveState();
        renderEquipOugiModal();
      };
    });
    return;
  }

  // ── 雙欄分類行囊（武器 / 防具 / 飾品 / 道具 / 珍品 / 指南書 / 卷物） ──
  const allStacked = stackInventory(state.inventory || [], state.heirlooms || []);
  const filtered = allStacked.filter(row => row.item.slot === invCategory);

  if (!invSelectedId || !filtered.find(r => r.id === invSelectedId)) {
    invSelectedId = filtered[0]?.id || null;
  }
  const selRow = filtered.find(r => r.id === invSelectedId) || null;
  const item = selRow?.item || null;

  const isEquipItem = Boolean(item && ["weapon", "armor", "accessory"].includes(item.slot));
  const isBook = Boolean(item && item.slot === "guidebook");
  const isScrollItem = isScroll(item);
  const isTreasure = Boolean(item && item.slot === "treasure");
  const eff0 = item?.effect || {};
  const bagUsable = Boolean(item && item.slot === "consumable" && !item.exploreItem && !item.dungeonOnly &&
    (eff0.health || eff0.hp || eff0.partyHealth || eff0.partyHp || eff0.permAtk || eff0.soulFire));
  const needsMember = isEquipItem || (bagUsable && !eff0.partyHealth && !eff0.partyHp && !eff0.soulFire && Boolean(eff0.health || eff0.hp || eff0.permAtk));
  const inDungeonNow = Boolean(activeDungeon && dungeonWalker?.running);

  // 計算選中裝備對目標族人的即時能力對比（只對可裝備的武具）
  let compareHtml = "";
  let canEquip = false;
  let equipReason = "";
  if (isEquipItem && targetMember) {
    const jobMatch = !item.job || item.job === "any" || item.job === targetMember.job;
    canEquip = jobMatch;
    if (!jobMatch) equipReason = `需為【${JOBS[item.job]?.name}】方可裝備（目前：${JOBS[targetMember.job]?.name}）`;

    const beforeStats = getMemberTotalStats(targetMember, state.heirlooms || []);
    const simMember = {
      ...targetMember,
      equipment: { ...(targetMember.equipment || {}), [item.slot]: item.id },
    };
    const afterStats = getMemberTotalStats(simMember, state.heirlooms || []);
    const fmtDiff = (label, a, b) => {
      const d = b - a;
      const cls = d > 0 ? "diff-up" : (d < 0 ? "diff-down" : "diff-same");
      const sign = d > 0 ? `+${d} ▲` : (d < 0 ? `${d} ▼` : "±0");
      return `<span>${label}：${a} → <b class="${cls}">${b} (${sign})</b></span>`;
    };
    const curEquippedId = targetMember.equipment?.[item.slot];
    const curEquipped = curEquippedId ? getItemById(curEquippedId, state.heirlooms || []) : null;
    compareHtml = `
      <div class="inv-compare-box">
        <div style="margin-bottom:5px;color:#ffe082;font-weight:700">
          目標族人【${targetMember.name}】（LV ${targetMember.level || 1}・${JOBS[targetMember.job]?.name}・${targetMember.row === "front" ? "前列" : "後列"}）目前${item.slot === "weapon" ? "武器" : (item.slot === "armor" ? "防具" : "飾品")}：${curEquipped ? curEquipped.name : "無"}
        </div>
        <div style="display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:4px">
          ${fmtDiff("攻擊", beforeStats.atk, afterStats.atk)}
          ${fmtDiff("防禦", beforeStats.def, afterStats.def)}
          ${fmtDiff("術力", beforeStats.mag, afterStats.mag)}
          ${fmtDiff("速度", beforeStats.spd, afterStats.spd)}
          ${fmtDiff("體力上限", beforeStats.maxHp, afterStats.maxHp)}
        </div>
      </div>`;
  }

  const statSummary = item?.stats
    ? Object.entries(item.stats).map(([k, v]) => ({ atk: "攻擊", def: "防禦", mag: "術力", spd: "速度", maxHp: "體力上限" }[k] + " +" + v)).join("、")
    : (item?.slot === "consumable" ? "消耗／迷宮探索效果" : "無");

  const sellPrice = item ? getItemSellPrice(item) : 0;
  const canSell = Boolean(item && !item.isHeirloom && !isScrollItem && !isBook && sellPrice > 0);

  // 一行規則：是否消耗
  let ruleLine = "";
  let statusLine = "";
  if (item) {
    if (isScrollItem) {
      ruleLine = "不必使用：帶回後翌月結算，素質達標的族人自動習得；有人習得後卷物收入一族術錄，不再佔行囊。";
      statusLine = pendingScrollStatus(state, item.id);
    } else if (isBook) {
      const unlocked = (state.unlockedJobs || []).includes(item.unlocksJob);
      ruleLine = "不必使用、不能裝備：取得即永久解鎖職業，指南書保留在行囊作為記錄。";
      statusLine = unlocked ? `已解鎖【${JOBS[item.unlocksJob]?.name}】` : "尚未解鎖";
    } else if (isTreasure) {
      ruleLine = "授與族人後消耗 1 件，提升忠誠度；也可變賣換銀兩。請至【授與珍品】分頁授與。";
    } else if (isEquipItem) {
      ruleLine = item.isHeirloom ? "裝備用：傳家武具不會消耗，也不能變賣。" : "裝備用：不會消耗，換下的武具會回到行囊。";
    } else if (item.exploreItem || item.dungeonOnly) {
      ruleLine = "迷宮探索中使用，使用後消耗 1 件。";
    } else if (bagUsable) {
      ruleLine = "使用後消耗 1 件。";
    } else {
      ruleLine = "戰鬥中使用，使用後消耗 1 件；不能在行囊直接使用。";
    }
  }

  const rowSub = (it) => {
    if (it.slot === "scroll") return pendingScrollStatus(state, it.id);
    if (it.slot === "guidebook") return (state.unlockedJobs || []).includes(it.unlocksJob) ? `職業指南書 ｜ 已解鎖【${JOBS[it.unlocksJob]?.name}】` : "職業指南書 ｜ 尚未解鎖";
    if (it.isHeirloom) return "傳家寶不可變賣";
    return `${getItemJobLabel(it)} ｜ 售價 ${getItemSellPrice(it)} 銀兩`;
  };

  let actionHtml = "";
  if (item) {
    if (isEquipItem) {
      actionHtml = `<button id="btn-inv-equip" class="btn-hanko" ${canEquip ? "" : "disabled"} title="${equipReason}">${canEquip ? `裝備給【${targetMember?.name}】` : equipReason}</button>`;
    } else if (item.slot === "consumable" && (item.exploreItem || item.dungeonOnly)) {
      actionHtml = `<button id="btn-inv-use" class="btn-hanko" ${inDungeonNow ? "" : "disabled"}>${inDungeonNow ? "立刻於迷宮使用" : "限迷宮探索中使用"}</button>`;
    } else if (bagUsable) {
      const label = (eff0.partyHealth || eff0.partyHp) ? "全族使用" : (eff0.soulFire ? "獻上供品" : `對【${targetMember?.name}】使用`);
      actionHtml = `<button id="btn-inv-use" class="btn-hanko">${label}</button>`;
    } else if (isTreasure) {
      actionHtml = `<button id="btn-inv-goto-gift" class="btn-hanko">前往【授與珍品】</button>`;
    }
  }

  const memberPickerHtml = needsMember ? `
        <div>
          <small style="display:block;color:#6b5239;margin-bottom:5px;font-weight:700">選擇對象（Tab 切換｜顯示剩餘壽命・健康・體力）：</small>
          <div class="inv-member-strip">
            ${living.map(m => {
              const remainMo = Math.max(0, (m.lifespanMonths ?? 24) - (m.ageMonths ?? 0));
              const hlth = Math.round(m.health ?? 100);
              const totM = getMemberTotalStats(m, state.heirlooms || []);
              const curHp = Math.round(m.stats?.hp ?? totM.maxHp);
              const lifeCls = remainMo <= 3 ? "danger" : (remainMo <= 6 ? "warn" : "ok");
              const hlthCls = hlth <= 40 ? "danger" : (hlth <= 70 ? "warn" : "ok");
              return `
              <button class="inv-member-pill ${m.id === targetMember?.id ? "active" : ""}" data-sel-member="${m.id}">
                <span class="inv-mp-top"><strong>${m.name}</strong><small>${JOBS[m.job]?.name}・${m.ageMonths ?? 0}/${m.lifespanMonths ?? 24}月</small></span>
                <span class="inv-mp-meta">
                  <span class="inv-mp-tag ${lifeCls}">剩${remainMo}月</span>
                  <span class="inv-mp-tag ${hlthCls}">健康${hlth}</span>
                  <span class="inv-mp-tag">體${curHp}/${totM.maxHp}</span>
                </span>
              </button>`;
            }).join("")}
          </div>
          ${(() => {
            const ef = item.effect || {};
            if (!bagUsable || !targetMember) return "";
            if (ef.health || ef.hp) {
              const curH = Math.round(targetMember.health ?? 100);
              const nextH = Math.min(100, curH + (ef.health || 0));
              const totT = getMemberTotalStats(targetMember, state.heirlooms || []);
              const curHp = Math.round(targetMember.stats?.hp ?? totT.maxHp);
              const nextHp = Math.min(totT.maxHp, curHp + (ef.hp || 0));
              const remT = Math.max(0, (targetMember.lifespanMonths ?? 24) - (targetMember.ageMonths ?? 0));
              return `<div class="inv-consumable-preview">使用預覽【${targetMember.name}】：剩餘壽命 <strong>${remT} 個月</strong>${ef.health ? ` ｜ 健康 <strong>${curH} → ${nextH}</strong>/100` : ""}${ef.hp ? ` ｜ 體力 <strong>${curHp} → ${nextHp}</strong>/${totT.maxHp}` : ""}</div>`;
            }
            return "";
          })()}
        </div>` : ((bagUsable && (eff0.partyHealth || eff0.partyHp)) ? `<div class="inv-consumable-preview">全族使用：${living.length} 名在世族人${eff0.partyHealth ? `健康 +${eff0.partyHealth}（上限100）` : ""}${eff0.partyHp ? ` ｜ 體力 +${eff0.partyHp}` : ""}</div>` : "");

  const emptyText = {
    scroll: "目前沒有待習得的卷物。已習得的卷物都收入【一族術錄】了。",
    guidebook: "目前沒有職業指南書。",
    treasure: "目前沒有珍品。",
  }[invCategory] || "此分類目前沒有道具。前往迷宮開寶箱、斬首大將或於據點鍛造特注武具吧！";

  body.innerHTML = `
    <div class="inv-left-list">
      ${filtered.length ? filtered.map(row => {
        const tierLabel = row.item.isHeirloom ? `傳家 Lv.${row.item.heirloomLevel || 1}` : `階位 ${toKanjiNum(row.item.tier || 1)}`;
        return `
          <button class="inv-row-btn ${row.id === invSelectedId ? "selected" : ""} ${row.item.isHeirloom ? "heirloom-row" : ""}" data-kb-item="true" data-item-id="${row.id}">
            <img src="${row.item.icon}" alt="${row.item.name}" class="inv-row-icon" />
            <div class="inv-row-main">
              <div class="inv-row-title">${row.item.name} <small style="color:#8b5a2b">[${tierLabel}]</small></div>
              <div class="inv-row-sub">${rowSub(row.item)}</div>
            </div>
            <span class="inv-qty-pill">×${row.count}</span>
          </button>`;
      }).join("") : `<p style="padding:16px;color:#66513c">${emptyText}</p>`}
    </div>

    <div class="inv-right-detail">
      ${item ? `
        <div class="inv-detail-hero">
          <img src="${item.icon}" alt="${item.name}" class="inv-detail-icon" />
          <div>
            <h4 style="margin:0;font-size:18px">${item.name} ${item.isHeirloom ? `<span class="lv-jump-badge">第 ${item.generations || 1} 代・特注 Lv.${item.heirloomLevel || 1}</span>` : ""}</h4>
            <div style="font-size:12.5px;color:#6b5239;margin-top:4px">
              持有數量：<strong>×${selRow.count}</strong> ｜ 屬性：<strong>${item.element || "無"}</strong> ｜ 階位：<strong>${toKanjiNum(item.tier || 1)}</strong>
            </div>
          </div>
        </div>

        <div class="inv-rule-line" data-rule="${item.slot}"><strong>規則：</strong>${ruleLine}</div>
        ${statusLine ? `<div class="inv-status-line" data-status="${item.slot}">${statusLine}</div>` : ""}

        <div class="inv-spec-strip">
          ${isEquipItem ? `<div class="inv-spec-chip"><small>能力加成</small><strong>${statSummary}</strong></div>` : ""}
          ${isEquipItem || item.slot === "consumable" ? `<div class="inv-spec-chip"><small>${item.slot === "consumable" ? "用途" : "適用職業"}</small><strong>${getItemJobLabel(item)}</strong></div>` : ""}
          ${item.specialEffect && !isBook ? `<div class="inv-spec-chip"><small>特殊效果</small><strong>${item.specialEffect}</strong></div>` : ""}
        </div>

        ${item.isHeirloom ? `
          <div class="inv-spec-chip" style="border-color:#c8962e;background:#fff6dc">
            <small>特注傳家武具成長（第 ${item.generations || 1} 代）</small>
            <strong>Lv.${item.heirloomLevel || 1} ｜ 討伐魂力 ${item.killCount || 0} / ${item.nextKills || 4}</strong>
          </div>` : ""}

        <div class="inv-lore-box">${item.desc}</div>

        ${isBook ? guidebookPanel(item, state) : memberPickerHtml}

        ${compareHtml}

        <div class="inv-action-bar">
          ${actionHtml}
          ${canSell ? `<button id="btn-inv-sell-one" class="btn-wood">變賣 1 件 (+${sellPrice} 銀兩)</button>` : ""}
        </div>
      ` : `<div class="inv-lore-box">${emptyText}</div>`}
    </div>
  `;

  kbNav?.updateHints();
  // 綁定互動事件
  body.querySelectorAll("[data-item-id]").forEach(btn => {
    btn.onclick = () => { invSelectedId = btn.dataset.itemId; renderEquipOugiModal(); };
  });
  body.querySelectorAll("[data-sel-member]").forEach(btn => {
    btn.onclick = () => { invTargetMemberId = btn.dataset.selMember; renderEquipOugiModal(); };
  });
  body.querySelectorAll("[data-set-job]").forEach(btn => {
    btn.onclick = () => {
      if (!targetMember) return;
      targetMember.job = btn.dataset.setJob;
      targetMember.row = JOBS[targetMember.job].preferredRow;
      saveState();
      renderEquipOugiModal();
    };
  });
  const rowToggle = body.querySelector("[data-toggle-row]");
  if (rowToggle && targetMember) {
    rowToggle.onclick = () => {
      targetMember.row = targetMember.row === "front" ? "back" : "front";
      saveState();
      renderEquipOugiModal();
    };
  }
  const eqBtn = document.getElementById("btn-inv-equip");
  if (eqBtn && item && targetMember && !isGuidebook(item)) {
    eqBtn.onclick = () => {
      if (isGuidebook(item) || !["weapon", "armor", "accessory"].includes(item.slot)) return;
      const prevId = targetMember.equipment?.[item.slot];
      const invIdx = state.inventory.indexOf(item.id);
      if (invIdx >= 0) state.inventory.splice(invIdx, 1);
      if (prevId) state.inventory.push(prevId);
      targetMember.equipment[item.slot] = item.id;
      addLog(`【${targetMember.name}】裝備了【${item.name}】！`);
      saveState();
      renderEquipOugiModal();
    };
  }
  const useBtn = document.getElementById("btn-inv-use");
  if (useBtn && item && targetMember) {
    useBtn.onclick = () => {
      if (item.slot !== "consumable") return;
      if (item.exploreItem || item.dungeonOnly) {
        if (!(activeDungeon && dungeonWalker?.running)) return;
        document.getElementById("modal-equip-ougi").classList.add("hidden");
        dungeonWalker?.setPaused(false);
        useDungeonQuickItem(item.id);
        return;
      }
      const invIdx = state.inventory.indexOf(item.id);
      if (invIdx < 0) return;
      state.inventory.splice(invIdx, 1);
      const eff = item.effect || {};
      if (eff.health) {
        targetMember.health = Math.min(100, (targetMember.health ?? 100) + eff.health);
        const tot = getMemberTotalStats(targetMember, state.heirlooms || []);
        targetMember.stats.hp = Math.min(tot.maxHp, (targetMember.stats.hp || 0) + (eff.hp || 0));
        addLog(`【${targetMember.name}】飲下${item.name}，健康度 +${eff.health}、體力大幅回復！`);
      } else if (eff.partyHealth) {
        for (const lm of living) {
          lm.health = Math.min(100, (lm.health ?? 100) + eff.partyHealth);
          const tot = getMemberTotalStats(lm, state.heirlooms || []);
          lm.stats.hp = Math.min(tot.maxHp, (lm.stats.hp || 0) + (eff.partyHp || 0));
        }
        addLog(`全族飲下${item.name}，全體健康度 +${eff.partyHealth}！`);
      } else if (eff.hp) {
        const tot = getMemberTotalStats(targetMember, state.heirlooms || []);
        targetMember.stats.hp = Math.min(tot.maxHp, (targetMember.stats.hp || 0) + eff.hp);
        addLog(`【${targetMember.name}】服下${item.name}，體力回復 +${eff.hp}！`);
      } else if (eff.partyHp) {
        for (const lm of living) {
          const tot = getMemberTotalStats(lm, state.heirlooms || []);
          lm.stats.hp = Math.min(tot.maxHp, (lm.stats.hp || 0) + eff.partyHp);
        }
        addLog(`全族服下${item.name}，全體體力回復 +${eff.partyHp}！`);
      } else if (eff.permAtk) {
        targetMember.stats.atk += eff.permAtk;
        targetMember.stats.mag += eff.permMag || 0;
        addLog(`【${targetMember.name}】服下${item.name}，永久攻擊 +${eff.permAtk}、術力 +${eff.permMag || 0}！`);
      } else if (eff.soulFire) {
        state.resources.soulfire += eff.soulFire;
        addLog(`獻上${item.name}，獲得 +${eff.soulFire} 奉納點！`);
      }
      saveState();
      renderEquipOugiModal();
    };
  }
  const giftJump = document.getElementById("btn-inv-goto-gift");
  if (giftJump) giftJump.onclick = () => { invCategory = "gift"; rememberInvTab(); renderEquipOugiModal(); };
  const sellBtn = document.getElementById("btn-inv-sell-one");
  if (sellBtn && item && !item.isHeirloom) {
    sellBtn.onclick = () => {
      if (isScroll(item) || item.slot === "guidebook") return;
      const invIdx = state.inventory.indexOf(item.id);
      if (invIdx < 0) return;
      state.inventory.splice(invIdx, 1);
      state.resources.gold += sellPrice;
      addLog(`變賣【${item.name}】，獲得 +${sellPrice} 銀兩！`);
      saveState();
      renderEquipOugiModal();
    };
  }
}

function drainDungeonHealth(m, cost) {
  const cur = m.health ?? 100;
  if (dungeonRun?.extendedStayIds?.includes(m.id)) return Math.max(0, cur - cost);
  return cur <= 0 ? 0 : Math.max(1, cur - cost);
}

function advanceMonth(stayingInDungeon = false, returnDeaths = []) {
  state.calendar.month++;
  if (state.calendar.month > 12) { state.calendar.month = 1; state.calendar.year++; }

  const reportSections = [];

  // 1. F1/F2/F3：0～1 月齡新生兒月度訓育結算（先訓育再長大一月）
  const trainReports = [];
  const infants = getLivingMembers().filter(m => (m.ageMonths ?? 2) < 2);
  for (const child of infants) {
    const trainerId = state.trainingAssignments?.[child.id];
    const trainer = trainerId ? getLivingMembers().find(x => x.id === trainerId) : null;
    const rep = applyMonthlyTraining(child, trainer, state.town);
    trainReports.push(rep);
  }
  state.trainingAssignments = {};
  if (trainReports.length) {
    reportSections.push({
      cls: "",
      title: "🎓 幼年新生兒訓育成果（0～1 月齡）",
      items: trainReports.map(r =>
        `<strong>${r.childName}</strong>（指導：${r.trainerName}｜${r.outcomeLabel}）：12 軸素質總計 +${r.totalGain}、體力 +${r.hpInc}、技力 +${r.mpInc}${r.inheritedOugis.length ? `｜🔥 <strong>繼承親代奧義：【${r.inheritedOugis.join("、")}】！</strong>` : ""}${r.loyaltyPenalty ? `（年輕指導者忠誠 -${r.loyaltyPenalty}）` : ""}`
      ),
    });
  }

  // 1.5 神社供物隨月份自然消耗（3 個月後失效）
  const expiredOf = decayShrineOfferings(state);
  if (expiredOf > 0) addLog(`神社有 ${expiredOf} 品供物因時月流逝而自然消散。`);

  // 2. 全族老化、健康度變化與壽終檢查
  const dyingQueue = [...returnDeaths];
  const returnedDeadIds = new Set(returnDeaths.map(d => d.member.id));
  for (const m of getLivingMembers()) {
    if (returnedDeadIds.has(m.id)) continue;
    m.ageMonths++;
    const phase = getAgePhase(m);
    const extended = stayingInDungeon === true && activeDungeon && dungeonRun?.extendedStayIds?.includes(m.id);
    if (phase.id === "decline") {
      // 依原作健康度半減則：壽終前 1~2 個月加齡導致健康度逐月減半
      m.health = Math.max(0, Math.floor((m.health ?? 100) * 0.5));
    } else if (!stayingInDungeon && !(extended && (m.health ?? 100) <= 0)) {
      // 依原作屋敷自然回復：幼年／初生 +40、櫻滿開 +32（迷宮續留不享屋敷回復）
      const homeHeal = (phase.id === "infant" || phase.id === "youth") ? 40 : 32;
      m.health = Math.min(100, (m.health ?? 100) + homeHeal);
    }
    if (activeDungeon) recordDungeonCondition(m);
    m.stats = computeMemberStats(m, state.town);
    if (extended && (m.health ?? 100) <= 0 && m.ageMonths < m.lifespanMonths) continue;
    if (m.ageMonths >= m.lifespanMonths || m.health <= 0) {
      dyingQueue.push({ member: m, causeOfDeath: m.health <= 0 ? (extended ? "health_exhausted" : "battle_kia") : "lifespan_end" });
    }
  }

  // 3. G2：交神孩子翌月正式誕生（0 月齡）
  const bornItems = [];
  const newlyBornEntries = [];
  if (Array.isArray(state.pendingBirths) && state.pendingBirths.length > 0) {
    const births = state.pendingBirths.splice(0);
    for (const pb of births) {
      const parent = state.members.find(m => m.id === pb.parentId) || getHeadMember();
      const beast = gameData.beasts.find(b => b.id === pb.beastId) || findClanUjigami(pb.beastId);
      if (!parent || !beast) {
        state.pendingBirths.push(pb);
        continue;
      }
      const countToBorn = pb.isTwin ? 2 : 1;
      const twinGroupId = pb.isTwin ? ("twin_" + Date.now() + "_" + Math.floor(Math.random() * 999)) : null;
      const pair = [];
      for (let bi = 0; bi < countToBorn; bi++) {
        const child = ensureMemberV3Fields(
          createOffspring(parent, beast, pb.prevCount || 0, state.town, state.members.length, pb.prevCount || 0),
          state.members.length
        );
        child.parentId = parent.id;
        child.job = pb.childJob || parent.job || "swordsman";
        child.row = JOBS[child.job]?.preferredRow || "front";
        child.birthMonth = `${state.calendar.year}年${state.calendar.month}月`;
        // 初啼恩賜：交神當下已決定；舊存檔的待產孩子沒有此欄＝沒有恩賜
        child.blessing = getBlessingDef(pb.blessing) ? pb.blessing : null;
        if (twinGroupId) child.twinGroupId = twinGroupId;
        state.members.push(child);
        pair.push(child);
        newlyBornEntries.push({ child, parent, beast });
      }
      if (pair.length === 2) {
        pair[0].twinSiblingId = pair[1].id;
        pair[0].twinSiblingName = pair[1].name;
        pair[1].twinSiblingId = pair[0].id;
        pair[1].twinSiblingName = pair[0].name;
        const bDef = getBlessingDef(pair[0].blessing);
        addLog(`🌸✨【雙子誕生！】${parent.name} × ${beast.name} 誕下雙胞胎新嗣【${pair[0].name}】與【${pair[1].name}】（雙子 2 人併せ威力可達 5×）！${bDef ? `身負初啼恩賜【${bDef.name}】！` : ""}`);
        bornItems.push(`🌸✨ <strong>雙子誕生！【${pair[0].name}】＆【${pair[1].name}】</strong>（第 ${pair[0].generation} 代・0 月齡・雙子併せ 5× 加成，請至「新生兒訓育」指派指導者！）${bDef ? `<br>✦ 初啼恩賜【<b>${bDef.name}</b>】：${bDef.short}` : ""}`);
      } else {
        const child = pair[0];
        const bDef = getBlessingDef(child.blessing);
        addLog(`✨【翌月新嗣誕生】${parent.name} × ${beast.name} 之子【${child.name}】（0月齡・${JOBS[child.job]?.name}）平安來到屋敷！${bDef ? `身負初啼恩賜【${bDef.name}】！` : ""}`);
        bornItems.push(`<strong>${child.name}</strong>（第 ${child.generation} 代・${getTribeName(child.style)}・${JOBS[child.job]?.name}・0 月齡，請至「新生兒訓育」指派指導者！）${bDef ? `<br>✦ 初啼恩賜【<b>${bDef.name}</b>】：${bDef.short}` : ""}`);
      }
    }
  }
  if (bornItems.length) {
    reportSections.push({ cls: "", title: "🌸 神嗣降臨・翌月誕生", items: bornItems });
  }

  // 4. O2：術之卷物翌月習得結算
  reconcileScrolls(state);
  const spellReports = checkMonthlyScrollLearning(state.members, state.ownedScrolls || [], state.town);
  const archivedScrolls = archiveLearnedScrolls(state, spellReports);
  if (spellReports.length) {
    for (const a of archivedScrolls) {
      const msg = "【" + a.spellName + "】已由" + a.names.join("、") + "習得，卷物已收入一族術錄";
      addLog("📜" + msg);
    }
    if (archivedScrolls.length) {
      const msg = archivedScrolls.map(a => "【" + a.spellName + "】已由" + a.names.join("、") + "習得").join("；") + "，卷物已收入一族術錄";
      setTimeout(() => showGlobalToast(msg, 5200), 600);
      // 多卷同時習得時合併成一則提示，避免後面的蓋掉前面的

    }
    for (const sr of spellReports) addLog(`📜【卷物習得】${sr.memberName} 素質達標，正式習得【${sr.spellName}】！`);
    reportSections.push({
      cls: "",
      title: "📜 秘術卷物・月初習得發表",
      items: (() => {
        const byName = new Map();
        for (const sr of spellReports) {
          if (!byName.has(sr.spellName)) byName.set(sr.spellName, { element: sr.element, names: [] });
          byName.get(sr.spellName).names.push(sr.memberName);
        }
        return [...byName].map(([name, g]) => `<strong>【${name}】</strong>已由${g.names.join("、")}習得（[${g.element}]），卷物已收入一族術錄。`);
      })(),
    });
  }

  // 5. #18：忠誠過低離家出走事件（忠誠 < 20、非當主、非殘櫻臨終期）
  const runaways = [];
  for (const m of getLivingMembers()) {
    if (returnedDeadIds.has(m.id)) continue;
    if (m.isHead || (m.ageMonths ?? 2) < 2) continue;
    const phase = getAgePhase(m);
    if (phase.id === "decline") continue; // 原作規則：死期將近者不出陣也不降忠誠、不家出
    if ((m.loyalty ?? 80) < 20) {
      m.alive = false;
      m.ranAway = true;
      const stolenGold = Math.min(state.resources.gold, Math.round(state.resources.gold * 0.15) + 30);
      state.resources.gold = Math.max(0, state.resources.gold - stolenGold);
      const stealIdx = (state.inventory || []).findIndex(id => !getItemById(id, state.heirlooms)?.isHeirloom);
      let stolenItemName = "";
      if (stealIdx >= 0) {
        const sid = state.inventory.splice(stealIdx, 1)[0];
        stolenItemName = getItemById(sid, state.heirlooms)?.name || "";
      }
      addLog(`【離家出走】${m.name} 因忠誠過低負氣出走，帶走 ${stolenGold} 銀兩${stolenItemName ? `與【${stolenItemName}】` : ""}！`);
      runaways.push(`<strong>${m.name}</strong> 忠誠度過低負氣出走！帶走 <b>${stolenGold} 銀兩</b>${stolenItemName ? `與【${stolenItemName}】` : ""}。（請記得於行囊授與珍品安撫族人）`);
    }
  }
  if (runaways.length) {
    reportSections.push({ cls: "runaway", title: "💔 一族變故・族人離家出走", items: runaways });
  }

  // 6. #17：百鬼祭月份通知
  if (state.calendar.month === state.hyakkiMonth) {
    addLog(`🔥【百鬼祭開幕】${state.calendar.year}年${LUNAR_MONTHS[state.calendar.month - 1]}，紅月神輿降臨！祭場火時計全程朱紅熱火！`);
    reportSections.push({
      cls: "hyakki",
      title: "🔥 年度盛事・【百鬼祭】紅月開幕！",
      items: [
        `本月迷宮選單已開放限時【百鬼祭・紅月神輿祭場】，全場火時計 100% 朱紅熱火！`,
        `目前主線：${STORY_CHAPTERS[Math.min(STORY_CHAPTERS.length - 1, state.relicsReclaimed || 0)]}`,
      ],
    });
  }

  saveState();

  const showMonthlyReport = () => {
    if (!stayingInDungeon) {
      showScreen("screen-hub");
      renderHub();
    }
    if (reportSections.length > 0) {
      const mModal = document.getElementById("modal-monthly-report");
      const mBody = document.getElementById("monthly-report-body");
      document.getElementById("monthly-report-title").textContent = `📜 ${state.calendar.year}年 ${LUNAR_MONTHS[state.calendar.month - 1]}・月初補佐報告`;
      mBody.innerHTML = reportSections.map(sec => `
        <div class="report-section ${sec.cls}">
          <h4>${sec.title}</h4>
          <ul>${sec.items.map(it => `<li>${it}</li>`).join("")}</ul>
        </div>
      `).join("");
      mModal?.classList.remove("hidden");
      kbNav?.updateHints();
    }
  };

  const finishFlow = () => {
    if (newlyBornEntries.length > 0 && !stayingInDungeon) {
      showScreen("screen-hub");
      renderHub();
      queueBirthRevealEvents(newlyBornEntries, {
        state,
        gameData,
        getBeastPortraitPath,
        onChildConfirmed: (child, parent, beast) => {
          addLog(`🌸【神嗣命名】${parent?.name || "親代"} × ${beast?.name || "神獸"} 之子定名【${child.name}】（${JOBS[child.job]?.name || "劍士"}），正式銘刻家譜！`);
          saveState("birth_named");
          renderHub();
        },
      }, showMonthlyReport);
    } else {
      showMonthlyReport();
    }
  };

  if (dyingQueue.length > 0) queueDeathLegacyEvents(dyingQueue, finishFlow);
  else finishFlow();
}

function previewHeirloomKatami(member, state, causeOfDeath) {
  const wpId = member?.equipment?.weapon;
  const item = wpId ? getItemById(wpId, state.heirlooms || []) : null;
  if (!item?.isHeirloom) return null;
  ensureHeirloomFields(item);
  const living = (state.members || []).filter(m => m && m.alive !== false && m.id !== member.id && m.job === member.job);
  const idx = (m) => state.members.indexOf(m);
  const byYoungest = (a, b) => ((a.ageMonths ?? 0) - (b.ageMonths ?? 0)) || (idx(b) - idx(a));
  const children = living.filter(m => m.parents?.slimeParentId === member.id || m.parentId === member.id).sort(byYoungest);
  const heir = children[0] || [...living].sort(byYoungest)[0] || null;
  const plan = item.abilityPlan || [];
  const willAdd = heir && item.kishinDefeatedWhileOwned && (item.addedAbilities || []).length < plan.length;
  const nextId = willAdd ? plan[(item.addedAbilities || []).length] : null;
  const abilityName = nextId ? ({ crit_s: "會心率小幅上升", evade_s: "迴避率小幅上升", hit_poison: "攻擊時附加【毒】", hit_confuse: "攻擊時附加【混亂】", guard_seal: "封印防止", guard_poison: "毒防止", guard_confuse: "混亂防止", captain_s: "對敵大將小特效" })[nextId] : null;
  const lines = [];
  if (heir) {
    lines.push(`【形見分け】特注武具【${item.name}】將傳給【${heir.name}】（${children.length ? "實子" : "同職業中最年幼者"}）。`);
    lines.push(abilityName ? `傳承之際，武具將附加能力【${abilityName}】。` : "這次不會附加新能力。");
  } else {
    lines.push(`【形見分け】族中沒有同職業的繼承者，特注武具【${item.name}】將收回行囊。`);
  }
  const curseName = member.downedByKishin && (causeOfDeath === "battle_kia" || causeOfDeath === "health_exhausted") ? member.downedByKishin.kishinName : (item.curse?.kishinName || null);
  if (curseName) lines.push(`【${curseName}之咒】持有人被鬼神打倒，武具將遭到詛咒；討伐${curseName}即可解咒。`);
  return { lines, curseName };
}

/** 在座氏神＋已消散並歸入祖靈祝福錄的氏神（查血統、供奉紀錄用） */
function findClanUjigami(id) {
  return (state?.ujigamiList || []).find(u => u && u.id === id) || (state?.ujigamiHonored || []).find(u => u && u.id === id) || undefined;
}
let pendingSeatHandover = null;

/** 氏神顯示用編號：在座者以名冊位置為第 1–20 柱 */
function ujigamiSeatLabel(god) {
  const i = (state?.ujigamiList || []).findIndex(u => u && u.id === god?.id);
  const n = i >= 0 ? i + 1 : god?.seatNo;
  if (Number.isInteger(n) && n >= 1 && n <= 20) return "氏神・第" + String(n).padStart(2, "0") + "柱";
  return "氏神";
}

function ujigamiReplaceBoxHtml(member, check) {
  const list = state.ujigamiList || [];
  const weakestId = check.weakestId;
  const rows = list.map(u => {
    const can = (check.replaceableIds || []).includes(u.id);
    const g = ujigamiGeneScore(u, state);
    return `<label class="lw-uji-seat ${can ? "" : "is-locked"}" style="display:flex;align-items:center;gap:8px;padding:6px 8px;border:1px solid ${can ? "#d8bf86" : "#ddd2bd"};border-radius:6px;background:${can ? "rgba(255,252,240,0.9)" : "rgba(220,214,200,0.45)"};cursor:${can ? "pointer" : "not-allowed"};font-size:12.5px">
      <input type="radio" name="lw-uji-seat" value="${u.id}" ${can ? "" : "disabled"} ${u.id === weakestId && can ? "checked" : ""} />
      <span class="ujigami-portrait" style="width:40px;height:40px;flex:0 0 40px"><img src="${getFusionGodPortrait(u)}" alt="${u.name}" /></span>
      <span style="flex:1"><strong>${u.name}</strong> <small>第 ${u.sourceGeneration || 1} 代先祖</small>${u.id === weakestId ? ' <span class="hanko-mini">最弱</span>' : ""}<br><small>基因資訊 ${g}｜素質點 ${u.aptitude || 0}</small><br><small style="color:#7a5318">祝福魔素：${formatAncestorBlessing(createAncestorBlessing(u, state))}</small></span>
      ${can ? "" : '<small style="color:#8a6a4a">不可讓座</small>'}
    </label>`;
  }).join("");
  return `<div class="lw-ujigami-box lw-uji-replace" style="margin-top:10px;padding:10px 12px;border:1.5px solid #c8962e;border-radius:8px;background:rgba(255,244,210,0.88)">
      <div style="font-weight:700;color:#8c5a18;margin-bottom:4px">氏神二十柱已滿・先祖傳座</div>
      <p style="margin:4px 0 6px;font-size:12.5px;line-height:1.6">天門之前，二十座神位無一空缺。刻影翻開神籍，朗聲稟報：「這孩子的戰功，天界早已傳遍！哪位先祖願意親手傳座，將此生絕學化作一族的祝福？」</p>
      <p style="margin:4px 0 8px;font-size:12.5px;line-height:1.6">第 ${member.generation} 代【${member.name}】的魂火直衝雲霄（基因資訊 ${check.geneScore}）。要由哪一位先祖傳下神座？</p>
      <div style="display:flex;align-items:center;gap:8px;padding:6px 8px;margin-bottom:8px;border:1.5px dashed #b8862e;border-radius:6px;background:rgba(255,248,224,0.95)">
        <span class="ujigami-portrait" style="width:48px;height:48px;flex:0 0 48px"><img src="${memberSlimeSrc(member, "assets/slime_v8_rig/" + (member.style === "style2" ? "style2" : "style1") + "/views/front_34/composed_256.png")}" alt="${member.name}" /></span>
        <span style="flex:1;font-size:12.5px"><strong>後來者：${member.name}</strong><br><small>第 ${member.generation} 代・基因資訊 ${check.geneScore}｜素質點 ${check.aptitude}</small></span>
      </div>
      <div style="display:flex;flex-direction:column;gap:5px;max-height:230px;overflow-y:auto;margin-bottom:8px">${rows}
        <label class="lw-uji-seat" style="display:flex;align-items:center;gap:8px;padding:6px 8px;border:1px solid #c9b48d;border-radius:6px;background:rgba(245,238,220,0.8);cursor:pointer;font-size:12.5px">
          <input type="radio" name="lw-uji-seat" value="" />
          <span>不替換——讓【${member.name}】安然歸砂，二十柱氏神不動</span>
        </label>
      </div>
      <div style="display:flex;align-items:center;gap:6px;font-size:12px">
        <label for="input-lw-ujigami-name">氏神神號：</label>
        <input id="input-lw-ujigami-name" type="text" maxlength="16" value="${member.name}之神" style="padding:4px 8px;border:1px solid #c9b48d;border-radius:6px;background:#fff;font-size:12.5px" />
      </div>
    </div>`;
}


/** 神座讓渡：舊氏神消散、留下祝福魔素並歸入祖靈祝福錄，新氏神入座 */
function showUjigamiHandoverScene(h, done) {
  const list = state.ujigamiList || [];
  const idx = list.findIndex(u => u && u.id === h.seatId);
  if (idx < 0) { done(); return; }
  const old = list[idx];
  const member = h.member;
  const seatIndex = old.index; // 內部編號會影響交神遺傳，維持原值
  const seatNo = idx + 1; // 顯示用的神座編號（1–20）
  const uji = createUjigamiFromMember(member, h.name, state);
  uji.index = seatIndex;
  uji.succeededFrom = { id: old.id, name: old.name };
  const date = state?.calendar ? `${state.calendar.year}年${state.calendar.month}月` : "";
  const oldGene = ujigamiGeneScore(old, state);
  const blessing = createAncestorBlessing(old, state);
  const blessingText = formatAncestorBlessing(blessing);
  const farewell = `「好一個【${member.name}】！你在戰場上護住同族、斬破強敵的英姿，我在天上全都看在眼裡。哈哈——這樣的後人，比我當年強太多了！這座神座，你坐上去吧！我以你為傲！」`;
  const living = (state.members || []).filter(m => m && m.alive !== false && m.stats);
  const beforeVitals = living.map(m => getMemberTotalStats(m, state.heirlooms || []));
  state.ujigamiHonored = Array.isArray(state.ujigamiHonored) ? state.ujigamiHonored : [];
  state.ujigamiHonored.push({
    ...old,
    honoredDate: date,
    seatNo,
    ancestorBlessing: blessing,
    succeededBy: { id: uji.id, name: uji.name, sourceMemberName: member.name, generation: member.generation || 1 },
    recordText: `${date ? date + "，" : ""}氏神【${old.name}】（第 ${old.sourceGeneration || 1} 代先祖）欣慰地將第 ${seatNo} 柱神座傳予第 ${member.generation} 代【${member.name}】昇天而成的氏神【${uji.name}】，隨後消散於天地之間。`,
  });
  list[idx] = uji;
  state.ujigamiList = list;
  bindAncestorBlessingState(state);
  // 原本滿體力、滿技力的族人，直接獲得提高後的上限
  living.forEach((m, i) => {
    const after = getMemberTotalStats(m, state.heirlooms || []);
    if (typeof m.stats.hp === "number" && m.stats.hp >= beforeVitals[i].maxHp) m.stats.hp = after.maxHp;
    if (typeof m.stats.mp === "number" && m.stats.mp >= beforeVitals[i].maxMp) m.stats.mp = after.maxMp;
  });
  // 讓座的氏神若正奉祀於神社，隨之退座
  if (Array.isArray(state.enshrinedBeastIds)) state.enshrinedBeastIds = state.enshrinedBeastIds.filter(id => id !== old.id);
  addLog(`⛩️【神座相傳】氏神【${old.name}】欣然將第 ${seatNo} 柱神座傳予第 ${member.generation} 代【${member.name}】，後者昇天為氏神【${uji.name}】！【${old.name}】消散於天地之間，留下祝福魔素：全族 ${blessingText}。`);
  saveState();

  const modal = document.getElementById("modal-lastwords");
  const body = document.getElementById("lastwords-body");
  const lwClose = document.getElementById("btn-lw-close");
  body.innerHTML = `<div class="uji-handover-scene" style="text-align:center">
      <span class="hanko-mini">天門・先祖傳座</span>
      <h3 style="margin:6px 0 10px">【${old.name}】欣然傳下神座</h3>
      <div style="display:flex;justify-content:center;align-items:flex-end;gap:18px;margin:8px 0 12px">
        <div style="flex:0 0 42%"><div class="ujigami-portrait" style="width:110px;height:110px"><img src="${getFusionGodPortrait(old)}" alt="${old.name}" /></div><div style="font-size:12.5px;margin-top:4px"><strong>${old.name}</strong><br><small>第 ${old.sourceGeneration || 1} 代先祖・基因資訊 ${oldGene}</small></div></div>
        <div style="font-size:26px;color:#b8862e;padding-bottom:40px">→</div>
        <div style="flex:0 0 42%"><div class="ujigami-portrait" style="width:110px;height:110px"><img src="${getFusionGodPortrait(uji)}" alt="${uji.name}" /></div><div style="font-size:12.5px;margin-top:4px"><strong>${uji.name}</strong><br><small>第 ${member.generation} 代・基因資訊 ${uji.geneScore}</small></div></div>
      </div>
      <p class="lw-quote" style="text-align:left">${farewell}<br><small style="color:#8c5a18">——【${old.name}】</small></p>
      <p style="font-size:12.5px;line-height:1.6;text-align:left">【${old.name}】大笑著放下神環，身形化作點點金光，消散於天地之間。一縷淡淡的祝福魔素隨風落下，融入一族血脈。第 ${seatNo} 柱神座上，新的氏神【${uji.name}】睜開了眼。</p>
      <div class="uji-handover-blessing" style="margin:8px 0 4px;padding:6px 8px;border:1px solid #c8962e;border-radius:6px;background:rgba(255,244,210,0.9);font-size:12.5px;line-height:1.5"><b>祝福魔素・全族永久</b><br>${blessingText}<div style="font-size:11.5px;color:#6f4b1d">累計 ${(state.ujigamiHonored.length)} 位先祖：${formatAncestorBlessingTotals(state)}</div></div>
      <p style="font-size:11.5px;margin:4px 0 0">📜 已銘刻於《一族家譜》的〈祖靈祝福錄〉。</p>
    </div>`;
  lwClose.textContent = "✓ 銘刻於家譜";
  lwClose.onclick = () => { modal.classList.add("hidden"); done(); };
  modal.classList.remove("hidden");
}

/** 《一族家譜》：累計祝福魔素顯示於上方，〈祖靈祝福錄〉附於末尾 */
function renderUjigamiHonoredRecord() {
  const viewport = document.getElementById("family-tree-container");
  if (!viewport) return;
  viewport.querySelector("#ujigami-honored-record")?.remove();
  viewport.querySelector("#ujigami-blessing-total")?.remove();
  const honored = Array.isArray(state?.ujigamiHonored) ? state.ujigamiHonored : [];
  if (!honored.length) return;
  const summary = document.createElement("div");
  summary.id = "ujigami-blessing-total";
  summary.innerHTML = ancestorBlessingTotalHtml(state);
  const strip = viewport.querySelector(".family-summary-strip");
  if (strip) strip.insertAdjacentElement("afterend", summary);
  else viewport.prepend(summary);
  const box = document.createElement("div");
  box.id = "ujigami-honored-record";
  box.style.cssText = "margin:12px 10px 16px;padding:10px 12px;border:1.5px solid #c8962e;border-radius:8px;background:rgba(255,248,228,0.92)";
  box.innerHTML = `<div style="font-weight:700;color:#8c5a18;margin-bottom:6px">〈祖靈祝福錄〉— 消散於天地之間的先祖（${honored.length}）</div>` +
    honored.map(u => `<div style="display:flex;gap:8px;align-items:center;padding:6px 0;border-top:1px dashed #d8bf86">
        <span class="ujigami-portrait" style="width:44px;height:44px;flex:0 0 44px"><img src="${getFusionGodPortrait(u)}" alt="${u.name}" /></span>
        <div style="font-size:12.5px;line-height:1.55">${u.recordText || `氏神【${u.name}】傳下神座，消散於天地之間。`}
          <div class="uji-record-blessing" style="color:#7a5318;font-weight:600">祝福魔素：${formatAncestorBlessing(ancestorBlessingOf(u, state))}</div>
        </div>
      </div>`).join("");
  viewport.appendChild(box);
}

function queueDeathLegacyEvents(queue, onAllDone) {
  if (!queue.length) { if (onAllDone) onAllDone(); return; }
  const { member, causeOfDeath, injury } = queue.shift();
  const stateProxy = { year: state.calendar.year, month: state.calendar.month, members: state.members, deceasedLineage: state.deceasedLineage, historyLog: state.historyLog };
  const ev = buildDeathLegacyEvent(member, stateProxy, { causeOfDeath });
  if (causeOfDeath === "health_exhausted" || queue.some(q => q.causeOfDeath === "health_exhausted")) {
    const pendingIds = new Set(queue.map(q => q.member.id));
    const survivors = ev.heirCandidates.filter(c => !pendingIds.has(c.id));
    if (survivors.length) ev.heirCandidates = survivors;
  }
  const heirOpts = ev.heirCandidates.map(c => `<option value="${c.id}">${c.name}（第${c.generation}代・${c.tribeName}・殘壽 ${c.remainMonths} 月）</option>`).join("");
  const heirBox = ev.requiresHeirSelection ? `<div class="lw-heir-box"><label for="select-lw-heir">託付當主之印予下一代：</label><select id="select-lw-heir">${heirOpts}</select></div>` : "";
  const extinctHtml = ev.clanExtinct ? `<p class="lw-extinct-warn">一族最後的燈火熄滅了……願先代遺影永存於標題繪卷。</p>` : "";
  const ujiCheck = checkUjigamiEligibility(member, state);
  const ujigamiBox = ujiCheck.eligible && ujiCheck.needsReplacement
    ? ujigamiReplaceBoxHtml(member, ujiCheck)
    : ujiCheck.eligible
    ? `<div class="lw-ujigami-box" style="margin-top:10px;padding:10px 12px;border:1.5px solid #c8962e;border-radius:8px;background:rgba(255,244,210,0.88)">
        <div style="font-weight:700;color:#8c5a18;margin-bottom:4px">氏神昇天之兆（素質點 ${ujiCheck.aptitude}・符合昇天條件！）</div>
        <label style="display:flex;align-items:center;gap:6px;font-size:12.5px;margin-bottom:6px;cursor:pointer">
          <input type="checkbox" id="chk-lw-ujigami" checked />
          <span>奉【${member.name}】昇天為一族氏神（日後可於融魂神殿與後代交神！）</span>
        </label>
        <div style="display:flex;align-items:center;gap:6px;font-size:12px">
          <label for="input-lw-ujigami-name">氏神神號：</label>
          <input id="input-lw-ujigami-name" type="text" maxlength="16" value="${member.name}之神" style="padding:4px 8px;border:1px solid #c9b48d;border-radius:6px;background:#fff;font-size:12.5px" />
        </div>
      </div>`
    : ujiCheck.full
    ? `<div class="lw-ujigami-full" style="margin-top:10px;padding:10px 12px;border:1px solid #c9b48d;border-radius:8px;background:rgba(245,238,220,0.85);font-size:12.5px;line-height:1.6">
        <div style="font-weight:700;color:#8c5a18;margin-bottom:4px">${ujiCheck.reason}</div>
        <div>天門前的二十座神位紋風不動，【${member.name}】未能撼動任何一座神座，將安然歸砂，留名家譜。</div>
      </div>`
    : "";

  const katamiPreview = previewHeirloomKatami(member, state, causeOfDeath);
  const katamiPreviewHtml = katamiPreview ? `<div class="lw-katami-box" style="margin-top:10px;padding:9px 12px;border:1.5px solid ${katamiPreview.curseName ? "#6b3fa0" : "#c8962e"};border-radius:8px;background:rgba(255,248,230,0.9);font-size:12.5px">${katamiPreview.lines.map(t => `<div>${t}</div>`).join("")}</div>` : "";

  const modal = document.getElementById("modal-lastwords");
  document.getElementById("lastwords-body").innerHTML =
    `<div class="kokuei-death-guide"><img src="assets/characters/69_kokuei.png" alt="時砂守望者・刻影" class="kokuei-guide-img" /><div class="kokuei-guide-copy"><span class="hanko-mini">司命</span><strong>時砂守望者・刻影</strong><p>「每一粒落下的櫻砂，都將化作下一個後代前行的力量。」</p></div></div>` +
      `<div class="lw-dying-hero"><img src="${ev.dyingSprite.gif4x}" class="pixel-img lw-dying-gif" alt="${ev.memberName} 臨終凋零" />` +
    `<div class="lw-meta-col"><span class="hanko-mini">${ev.causeLabel}</span><h4>${ev.title}</h4><small>第 ${ev.generation} 代・${ev.tribeName}・享年 ${member.ageMonths} 月</small></div></div>` +
    `<p class="lw-quote">「${ev.lastWords}」</p>${ev.legacyPrompt && ev.legacyPrompt !== ev.lastWords && !String(ev.lastWords || "").includes("下一個後代") ? `<p class="lw-legacy-line">「${ev.legacyPrompt}」</p>` : ""}` + heirBox + ujigamiBox + katamiPreviewHtml + extinctHtml;
  modal.classList.remove("hidden");
  const lwClose = document.getElementById("btn-lw-close");
  lwClose.textContent = "✓ 銘刻於家譜";

  const finishLastWords = () => {
    const chosenHeirId = document.getElementById("select-lw-heir")?.value || null;
    if (ujiCheck.eligible && ujiCheck.needsReplacement) {
      const seatId = document.querySelector('input[name="lw-uji-seat"]:checked')?.value || "";
      if (seatId) pendingSeatHandover = { member, seatId, name: document.getElementById("input-lw-ujigami-name")?.value || `${member.name}之神` };
    } else if (ujiCheck.eligible && document.getElementById("chk-lw-ujigami")?.checked) {
      const customUjiName = document.getElementById("input-lw-ujigami-name")?.value || `${member.name}之神`;
      const uji = createUjigamiFromMember(member, customUjiName, state);
      state.ujigamiList = state.ujigamiList || [];
      state.ujigamiList.push(uji);
      addLog(`✨【氏神昇天】第 ${member.generation} 代【${member.name}】功德圓滿，昇天成為氏神【${uji.name}】（素質點 ${uji.aptitude}）！日後可於融魂神殿交神。`);
      showGlobalToast(`${member.name} 昇天成為氏神【${uji.name}】！`, 4200);
    }
    const passed = passDownHeirloomOnDeath(member, state, { causeOfDeath });
    let katamiHtml = "";
    if (passed) {
      const lines = [];
      if (passed.heirName) {
        lines.push(`【形見分け】${passed.fromName} 的特注武具【${passed.weaponName}】傳給了【${passed.heirName}】（第 ${passed.generations} 代）！`);
        lines.push(passed.addedAbility ? `武具甦醒，附加能力【${passed.addedAbility}】！` : "這次沒有附加新能力。");
      } else {
        lines.push(`【形見分け】族中沒有同職業的繼承者，${passed.fromName} 的特注武具【${passed.weaponName}】收回行囊。`);
      }
      if (passed.curseName) lines.push(`【${passed.curseName}之咒】持有人被鬼神打倒，武具遭到詛咒！討伐${passed.curseName}即可解咒。`);
      lines.forEach(t => addLog(t));
      showGlobalToast(lines.join(" "), 5200);
      katamiHtml = `<div class="lw-katami-box" style="margin-top:10px;padding:9px 12px;border:1.5px solid ${passed.curseName ? "#6b3fa0" : "#c8962e"};border-radius:8px;background:rgba(255,248,230,0.9);font-size:12.5px">` +
        lines.map(t => `<div>${t}</div>`).join("") + `</div>`;
    }
    applyDeathAndSuccession(stateProxy, member.id, chosenHeirId, { causeOfDeath });
    state.deceasedLineage = stateProxy.deceasedLineage;
    saveState();
    modal.classList.add("hidden");
    if (pendingSeatHandover) {
      const h = pendingSeatHandover;
      pendingSeatHandover = null;
      showUjigamiHandoverScene(h, () => queueDeathLegacyEvents(queue, onAllDone));
      return;
    }
    queueDeathLegacyEvents(queue, onAllDone);
  };
  lwClose.onclick = finishLastWords;

  if (causeOfDeath === "health_exhausted") {
    const body = document.getElementById("lastwords-body");
    const legacyHtml = body.innerHTML;
    const name = escapeStoryText(member.name);
    const witness = state.members.find(m => m.alive !== false && m.id !== member.id);
    const witnessName = witness ? escapeStoryText(witness.name) : "";
    const scene = injury?.injured
      ? "屋敷大門才剛推開，" + name + "便再也撐不住了。一路帶回的重傷讓腳步猛然停下，武器從手中滑落，摔在玄關前！"
      : "望見屋敷門前的燈火時，" + name + "終於露出了笑容。然而才踏進大門，積壓多日的疲憊便讓" + name + "倒了下來……";
    const cry = witness
      ? witnessName + "衝上前扶住倒下的同伴：「" + name + "！已經到家了！睜開眼睛啊！你不是說還要和大家並肩作戰嗎！」"
      : "宅門內空無一人。" + name + "倚著門柱，望向廊下仍然燃著的燈火……";
    body.innerHTML = '<div class="exhaustion-scene"><span class="hanko-mini">屋敷門前</span><h3>' + name + '，倒在了歸途的終點</h3>' +
      '<p>' + scene + '</p><p>' + cry + '</p>' +
      '<p>' + name + '用盡最後的力氣抬起頭，留下了臨終的託付……</p></div>';
    lwClose.onclick = () => {
      lwClose.textContent = "✕ 銘刻於家譜";
      body.innerHTML = legacyHtml;
      lwClose.onclick = finishLastWords;
      kbNav?.updateHints?.();
    };
    lwClose.textContent = "聆聽臨終遺言 [Enter]";
  }
}

function getAllAvailableFusionGods() {
  return [...releasedBeasts(gameData?.beasts || []), ...(state?.ujigamiList || [])];
}

function isFusionGodUnlocked(god) {
  if (!god) return false;
  if (god.isUjigami) return true;
  return isBeastUnlocked(god, state);
}

/** 氏神的生前模樣：優先用昇天時存下的外觀，舊存檔則回查族人或已故名錄 */
function getUjigamiLook(god) {
  if (!god?.isUjigami) return null;
  if (god.sourceLook) return god.sourceLook;
  const src = (state?.members || []).find(m => m && m.id === god.sourceMemberId)
    || (state?.deceasedLineage || []).find(m => m && m.id === god.sourceMemberId);
  if (src) return src;
  return { id: god.sourceMemberId, style: "style1", colors: god.inherited_colors || null, parents: null };
}

function getFusionGodPortrait(god) {
  if (!god) return "";
  if (god.isUjigami) {
    const look = getUjigamiLook(god);
    const style = look?.style === "style2" ? "style2" : "style1";
    return memberSlimeSrc(look, "assets/slime_v8_rig/" + style + "/views/front_34/composed_256.png");
  }
  return getBeastPortraitPath(god);
}

function ujigamiPortraitHtml(god, imgHtml) {
  return god?.isUjigami ? '<span class="ujigami-portrait">' + imgHtml + '</span>' : imgHtml;
}

function syncFusionAvailability() {
  const visible = releasedBeasts(gameData?.beasts || []);
  const counts = {};
  visible.forEach(b => {
    const civ = b.civilization?.id;
    counts[civ] = (counts[civ] || 0) + 1;
  });
  const ujiCntEl = document.getElementById("fusion-ujigami-count");
  if (ujiCntEl) ujiCntEl.textContent = String((state?.ujigamiList || []).length);
  document.querySelectorAll("#fusion-civ-tabs .civ-tab").forEach(tab => {
    const civ = tab.dataset.civ;
    if (civ === "ujigami") { tab.style.display = ""; return; }
    const count = civ === "all" ? visible.length : (counts[civ] || 0);
    const label = tab.textContent.replace(/\s*[（(]\d+[）)]\s*$/, "").trim();
    tab.textContent = label + " (" + count + ")";
    tab.hidden = count === 0;
  });
  if (fusionCivFilter !== "all" && fusionCivFilter !== "ujigami" && !counts[fusionCivFilter]) fusionCivFilter = "all";
  const filtered = visible.filter(b => fusionCivFilter === "all" || b.civilization?.id === fusionCivFilter);
  if (!filtered.some(b => b.id === selectedBeastId)) selectedBeastId = filtered[0]?.id || null;
  const title = document.querySelector("#screen-fusion .sub-title-group h2");
  if (title) title.textContent = "融魂交神之儀 — " + visible.length + "柱神獸神龕";
  const sub = document.querySelector("#act-fusion .plaque-sub");
  if (sub) sub.textContent = visible.length + "柱神獸傳血";
}

function openFusionScreen() {
  showScreen("screen-fusion");
  syncFusionAvailability();
  document.getElementById("fusion-soulfire").textContent = state.resources.soulfire;
  const openShrineBtn = document.getElementById("btn-fusion-open-shrine");
  if (openShrineBtn) openShrineBtn.onclick = () => openTownModal("shrine");
  document.querySelectorAll("#fusion-civ-tabs .civ-tab").forEach(tab => {
    tab.classList.toggle("active", tab.dataset.civ === fusionCivFilter);
    tab.onclick = () => {
      fusionCivFilter = tab.dataset.civ;
      document.querySelectorAll("#fusion-civ-tabs .civ-tab").forEach(t => t.classList.remove("active"));
      tab.classList.add("active");
      renderFusionGrid();
    };
  });
  renderFusionGrid();
  renderFusionDetail();
}

function getBeastFusionCost(beast) {
  const count = state.fusionCounts[beast.id] || 0;
  const tiers = beast.fusion?.tiers || [];
  const tierIdx = Math.min(count, Math.max(0, tiers.length - 1));
  const raw = tiers[tierIdx]?.cost ?? beast.fusion?.first_fusion_cost ?? 100;
  const isEnshrined = Array.isArray(state?.enshrinedBeastIds) && state.enshrinedBeastIds.includes(beast.id);
  const discount = Math.min(0.42, getShrineFusionDiscount(state?.town?.shrine || 1) + (isEnshrined ? ENSHRINED_FUSION_DISCOUNT : 0));
  return Math.max(20, Math.round(raw * (1 - discount)));
}

function renderFusionGrid() {
  const list = getAllAvailableFusionGods().filter(b => fusionCivFilter === "all" || b.civilization?.id === fusionCivFilter);
  if (list.length > 0 && !list.some(b => b.id === selectedBeastId)) {
    selectedBeastId = list[0].id;
    renderFusionDetail();
  }
  const roster = document.getElementById("fusion-beast-grid");
  if (!list.length && fusionCivFilter === "ujigami") {
    roster.innerHTML = `<div class="combo-empty" style="padding:12px">尚無昇天氏神（族人基因資訊夠高、在歷代心技體能力值留下紀錄，且勝過先前氏神，離世時方可昇天並於此交神）。</div>`;
    return;
  }
  roster.innerHTML = list.map(b => {
    const unlocked = isFusionGodUnlocked(b);
    const cost = getBeastFusionCost(b);
    const civSeal = b.isUjigami ? "氏" : (b.civilization?.name || "神").slice(0, 1);
    const canAfford = state.resources.soulfire >= cost;
    const fCnt = state.fusionCounts?.[b.id] || 0;
    const thumb = getFusionGodPortrait(b);
    return `<button class="shrine-thumb-card ${selectedBeastId === b.id ? "selected" : ""} ${unlocked ? "" : "locked"}" data-bid="${b.id}">` +
      `<div class="stc-img-wrap">${ujigamiPortraitHtml(b, `<img src="${thumb}" alt="${b.name}" loading="lazy" />`)}<span class="stc-seal">${unlocked ? civSeal : "🔒"}</span>${fCnt > 0 ? `<span class="stc-lv">Lv.${fCnt + 1}</span>` : ""}</div>` +
      `<div class="stc-info"><strong class="stc-name">${b.name}</strong><span class="stc-cost ${unlocked && canAfford ? "" : "short"}">${unlocked ? `${cost} 奉納` : "未解放"}</span></div></button>`;
  }).join("");
  roster.querySelectorAll(".shrine-thumb-card").forEach(el => {
    el.onclick = () => {
      selectedBeastId = el.dataset.bid;
      renderFusionGrid();
      renderFusionDetail();
      if (window.innerWidth <= 760) {
        document.getElementById("fusion-detail-content")?.scrollIntoView({ behavior: "smooth", block: "start" });
      }
    };
  });
}

function renderFusionDetail() {
  const visible = getAllAvailableFusionGods();
  const beast = visible.find(b => b.id === selectedBeastId) || visible[0];
  if (!beast) {
    document.getElementById("fusion-detail-content").innerHTML = "";
    return;
  }
  const unlocked = isFusionGodUnlocked(beast);
  const unlockRule = beast.isUjigami
    ? { type: "ujigami", label: `一族第 ${beast.sourceGeneration} 代先祖昇天氏神（素質點 ${beast.aptitude}）` }
    : getBeastUnlockRule(beast);
  const fCnt = state.fusionCounts?.[beast.id] || 0;
  const godGrowthPct = Math.min(80, fCnt * 8);
  const shrineDiscPct = Math.round(getShrineFusionDiscount(state?.town?.shrine || 1) * 100);
  const cost = getBeastFusionCost(beast);
  const canAfford = state.resources.soulfire >= cost;
  const living = getLivingMembers();
  const trainers = getAssignedTrainerIds();
  const eligibleParents = living.filter(m => (m.ageMonths ?? 0) >= 8 && !trainers.has(m.id));
  const canFuse = unlocked && canAfford && eligibleParents.length > 0;
  const portrait = getFusionGodPortrait(beast);
  const col = beast.inherited_colors || {};
  const customKoushin = beast.isUjigami ? null : (gameData.koushinDialoguesByName?.[beast.name] || gameData.koushinDialoguesById?.[beast.id] || null);
  const dlg = beast.isUjigami
    ? {
        archetypeLabel: `第${beast.sourceGeneration || 1}代先祖・氏神`,
        stageLabel: `素質點 ${beast.aptitude || 8000}`,
        greet: `「後輩啊，我乃第 ${beast.sourceGeneration || 1} 代先祖【${beast.sourceMemberName}】。讓我以氏神之魂，為一族延續更強的血脈吧！」`,
        insufficient: `「奉納魂火尚不足 ${cost}，待準備齊全再來神龕呼喚先祖吧。」`,
        accept: `「願我一族之血脈生生不息——帶著我的 DNA 繼續前進吧！」`,
      }
    : getBeastShrineDialogue(beast, cost, fCnt, customKoushin);
  const elColors = { fire: "#b82c22", water: "#2b5c8a", wind: "#366b4c", earth: "#b0842c" };

  const geneCols = DIMS.map(d => {
    const rows = ELS.map(e => {
      const val = beast.genes?.[d]?.[e] ?? 0;
      const pct = Math.min(100, Math.round((val / 22) * 100));
      return `<div class="gene-bar-row"><span>${EL_LABELS[e]}</span><div class="gene-bar-track"><div class="gene-bar-fill" style="width:${pct}%;background:${elColors[e]}"></div></div><span style="width:18px;text-align:right;font-weight:700">${val}</span></div>`;
    }).join("");
    return `<div class="gene-col-box"><h4>${DIM_LABELS[d]}基因</h4>${rows}</div>`;
  }).join("");

  const validFusionParents = living.filter(m => (m.ageMonths ?? 0) >= 8 && !trainers.has(m.id));
  if (!validFusionParents.some(m => m.id === selectedFusionParentId)) {
    selectedFusionParentId = validFusionParents[0]?.id || null;
  }
  const parentOpts = living.map(m => {
    const age = m.ageMonths ?? 0;
    const isTr = trainers.has(m.id);
    const ok = age >= 8 && !isTr;
    const selAttr = ok && m.id === selectedFusionParentId ? "selected" : "";
    const reason = isTr ? "（本月擔任指導者・不可交神）" : (age < 8 ? `（未滿8月齡・尚差 ${8 - age} 月元服）` : "（已元服・可交神）");
    return `<option value="${m.id}" ${ok ? "" : "disabled"} ${selAttr}>${m.name}（${age}月齡・${JOBS[m.job]?.name}）${reason}</option>`;
  }).join("");

  document.getElementById("fusion-detail-content").innerHTML =
    `<div class="shrine-altar-stage"><div class="shrine-gold-halo"></div>` +
    `<div class="shrine-altar-hero">` +
      `<div class="shrine-altar-portrait-wrap">${ujigamiPortraitHtml(beast, `<img src="${portrait}" alt="${beast.name}" class="shrine-altar-portrait" />`)}</div>` +
      `<div class="shrine-altar-meta">` +
        `<div class="shrine-altar-badge-row"><span class="hanko-mini">${beast.isUjigami ? ujigamiSeatLabel(beast) : (beast.civilization?.name || "諸界") + "・第" + String(beast.index).padStart(2, "0") + "柱"}</span><span class="archetype-tag">${dlg.archetypeLabel}</span></div>` +
        `<h3 class="shrine-altar-name">${beast.name} <span class="shrine-lv-pill">神格 Lv.${fCnt + 1}${godGrowthPct ? ` (基因+${godGrowthPct}%)` : ""}</span></h3>` +
        `<div class="shrine-altar-cost-row"><span>所需奉納：<strong>${cost}</strong>${shrineDiscPct ? ` <small>(神社-${shrineDiscPct}%)</small>` : ""}</span><span class="shrine-stage-pill">${dlg.stageLabel}</span></div>` +
        `<div class="shrine-oracle-box"><div class="oracle-speaker">${beast.name}・神諭</div><p id="shrine-oracle-text" class="oracle-text">${canAfford ? dlg.greet : dlg.insufficient}</p></div>` +
      `</div>` +
    `</div></div>` +
    `<div class="dna-swatch-row" style="justify-content:center;margin:8px 0"><span>遺傳核色：</span><i class="dna-dot" style="background:${col.body_primary || "#6EC6FF"}"></i><i class="dna-dot" style="background:${col.accent_glow || "#FFD966"}"></i><i class="dna-dot" style="background:${col.outline_tint || "#1E3A5F"}"></i><span>｜ 喜好供品：${beast.fusion?.preferred_offering || "春芽"}</span></div>` +
    fusionDNAPreview(beast) +
    `<div class="gene-scroll-grid">${geneCols}</div>` +
    `<div class="fusion-action-box"><div class="fusion-parent-row"><label for="select-fusion-parent">參與融魂族人：</label><select id="select-fusion-parent">${parentOpts}</select><span style="font-size:12px;color:var(--ink-mid)">（子代職業將於翌月降臨屋敷、檢視十二軸素質後選定）</span></div>` +
    `<div class="fusion-exec-row">${(() => {
    const libId = getBeastLiberationItemId(beast);
    if (!libId) return "";
    const libIt = getItemById(libId);
    const claimed = (state.claimedLiberationRewards || []).includes(beast.id);
    return libIt ? `<div style="font-size:12px;color:#8c5a18;margin-bottom:4px">解放記念道具：<strong>${libIt.name}</strong>（${claimed ? "已領取入袋" : "解放時獲贈"}・${libIt.specialEffect}）</div>` : "";
  })()}${(() => {
    const sampleParent = eligibleParents[0] || living[0];
    const tInfo = evaluateTwinBirth(sampleParent, beast, state);
    return tInfo.baseRate > 2 || tInfo.clanMult > 1
      ? `<div style="font-size:11.5px;color:#5a4b8c;margin-bottom:3px">✨ 雙子降臨機率：${tInfo.probabilityPct}%（${tInfo.baseRate > 2 ? `易生雙子神獸 ${tInfo.baseRate}/64` : "一般 2/64"}${tInfo.clanMult > 1 ? ` × 人數補正 ${tInfo.clanMult}倍` : ""}；雙子 2 人併せ威力 5×！）</div>`
      : "";
  })()}<div class="fusion-cost-note">所需奉納點：<strong>${cost}</strong>${shrineDiscPct ? `（神社Lv.${state.town.shrine} 折扣-${shrineDiscPct}%）` : ""}（持有 ${state.resources.soulfire}）${unlocked ? "" : `<br/><span style="color:#b82c22">🔒 解放條件：${unlockRule.label}</span>`}</div>` +
    `<button id="btn-execute-fusion" class="btn-hanko btn-lg" ${canFuse ? "" : "disabled"}>${!unlocked ? "神獸尚未解放" : (!eligibleParents.length ? "無滿 8 月齡元服族人" : (!canAfford ? "奉納點不足" : "叩拜神龕・執行融魂交神（翌月誕生）"))}</button></div></div>`;

  const execBtn = document.getElementById("btn-execute-fusion");
  const fpSel = document.getElementById("select-fusion-parent");
  if (fpSel) fpSel.onchange = () => { selectedFusionParentId = fpSel.value; };
  if (execBtn && canFuse) execBtn.onclick = () => executeFusion(beast, cost, dlg);
}

function fusionDNAPreview(beast) {
  const available = getReleasedTraits(beast);
  if (!available.length) return "";
  let preview = fusionPreviewCache.get(beast.id);
  if (!preview) {
    preview = rollDNAVisual(null, beast.id, 0);
    fusionPreviewCache.set(beast.id, preview);
  }
  const esc = v => String(v).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  return '<div class="fusion-dna-preview"><img class="pixel-img" src="' + dnaImageSrc(preview, "") + '" alt="' + esc(beast.name) + '後代外觀範例" />' +
    '<div><strong>可遺傳的外觀特徵</strong><div class="fusion-dna-tags">' + available.map(t => '<span>' + esc(t.name) + '</span>').join("") + '</div>' +
    '<small>子代會顯現少量特徵；眼型與嘴型另行遺傳。連續承接同一神獸，血脈會加深。</small></div></div>';
}

function executeFusion(beast, cost, dlg) {
  if (!beast.isUjigami && (!isBeastReleased(beast) || !isBeastUnlocked(beast, state))) return;
  const parentId = document.getElementById("select-fusion-parent")?.value;
  const parent = state.members.find(m => m.id === parentId);
  const childJob = parent?.job || "swordsman";
  if (!parent || (parent.ageMonths ?? 0) < 8) return;
  const prevCount = state.fusionCounts[beast.id] || 0;

  state.resources.soulfire -= cost;
  state.fusionCounts[beast.id] = prevCount + 1;
  state.pendingBirths = state.pendingBirths || [];
  const blessing = rollBlessingForFusion(state, beast.id, prevCount);
  const twinRoll = evaluateTwinBirth(parent, beast, state);
  state.pendingBirths.push({
    parentId: parent.id,
    beastId: beast.id,
    beastName: beast.name,
    childJob,
    prevCount,
    blessing,
    isTwin: twinRoll.isTwin,
  });
  addLog(`【融魂交神】${parent.name} 與神獸【${beast.name}】完成交神（神格成長至 Lv.${prevCount + 2}），新嗣將於下個月初以 0 月齡誕生！`);
  saveState();

  const modal = document.getElementById("modal-fusion-ceremony");
  const closeBtn = document.getElementById("btn-ceremony-close");
  document.getElementById("ceremony-title").textContent = `融魂交神之儀 — ${parent.name} × ${beast.name}`;
  document.getElementById("ceremony-body").innerHTML =
    `<p class="ceremony-quote"><strong>${beast.name}：</strong>${dlg.accept}</p>` +
    `<div class="ceremony-intimate">……經過一夜纏綿，兩股魂火於神龕霧靄中孕育為全新的生命之核……</div>` +
    `<div class="ceremony-child-card">${ujigamiPortraitHtml(beast, `<img src="${getFusionGodPortrait(beast)}" style="width:90px;height:90px;object-fit:contain;border-radius:8px;margin-bottom:6px" />`)}` +
    `<h4 style="margin:4px 0">神嗣孕育中・將於【下個月初】平安降臨屋敷！</h4>` +
    `<p style="font-size:12.5px;color:var(--ink-mid)">新嗣將於下月初降臨屋敷，屆時可檢視十二軸素質後命名並選定初任職業（0～1 月齡可由長輩訓育傳承奧義！）</p>` +
    `<p style="font-size:12px;color:#8c261b">神獸【${beast.name}】神格提升至 Lv.${prevCount + 2}（下次再見時基因將更為強大！）</p></div>`;
  closeBtn.textContent = "✓ 結束本月・迎接翌月新嗣";
  closeBtn.classList.remove("hidden");
  modal.classList.remove("hidden");
  closeBtn.onclick = () => { modal.classList.add("hidden"); advanceMonth(); };
}

function openDungeonSelect() {
  activeDungeon = null;
  dungeonWalker?.stop();
  showScreen("screen-dungeon");
  document.getElementById("dungeon-header-title").textContent = "八大文明神域 — 選擇本月討伐迷宮";
  document.getElementById("dungeon-select-wrap")?.classList.remove("hidden");
  document.getElementById("dungeon-select-view")?.classList.remove("hidden");
  document.getElementById("dungeon-explore-view")?.classList.add("hidden");
  const listEl = document.getElementById("dungeon-select-view");
  const isHyakkiNow = state.calendar.month === state.hyakkiMonth;
  const specialDungeons = [];
  if (isHyakkiNow) specialDungeons.push(HYAKKI_DUNGEON);
  if (state.princessKidnapped && !state.princessRescued) specialDungeons.push(PRINCESS_DUNGEON);
  const allDungeons = [...specialDungeons, ...DUNGEONS];
  const party = getActiveParty();
  const avgLv = party.length ? Math.round(party.reduce((acc, m) => acc + (m.level || 1), 0) / party.length) : 1;
  const clearedCount = Object.keys(state.dungeonShortcuts || {}).length + Object.keys(state.kishinKills || {}).filter(k => (state.kishinKills[k] || 0) > 0).length;
  const maxUnlockedTier = Math.min(8, 2 + clearedCount + (state.relicsReclaimed || 0));
  listEl.innerHTML = allDungeons.map(d => {
    const kInfo = DUNGEON_KISHIN_MAP[d.id];
    const kKills = state.kishinKills?.[d.id] || 0;
    const kTag = kInfo ? ` ・鬼神 ${Math.min(KISHIN_KILLS_TO_UNLOCK, kKills)}/${KISHIN_KILLS_TO_UNLOCK}` : "";
    const recLv = d.recLv || (d.isHyakki ? 4 : d.tier * 2);
    const isSpecial = Boolean(d.isHyakki || d.isPrincessRescue);
    const isLocked = !isSpecial && d.tier > maxUnlockedTier && !state.dungeonShortcuts?.[d.id];
    const lvWarn = !isLocked && avgLv + 3 < recLv;
    const recBadge = `<span class="dungeon-rec-lv ${lvWarn ? "warn" : ""}">建議 Lv.${recLv}+${lvWarn ? "（戰力偏低）" : ""}</span>`;
    return `<div class="dungeon-scroll-card washi-scroll-box ${d.isHyakki ? "hyakki-dungeon-card" : ""} ${isLocked ? "dungeon-locked" : ""}"><div><div class="dungeon-card-top"><span class="hanko-seal">${d.seal}</span><span class="dungeon-tier-seal">${d.isHyakki ? "🔥 全程朱紅熱火" : `階位 ${toKanjiNum(d.tier)}${state.dungeonShortcuts?.[d.id] ? " ・🗝捷徑" : ""}${kTag}`}</span>${recBadge}</div>` +
      `<h3 class="dungeon-card-title">${d.name}</h3><div class="dungeon-card-bgm">♪ 文化主題曲：《${d.bgmTitle}》</div><p class="dungeon-card-desc">${d.desc}</p>${isLocked ? `<p class="dungeon-lock-note">🔒 尚未解封：擊破前階迷宮大將、開啟捷徑或奪回百鬼祭祭具即可開放。</p>` : ""}</div>` +
      (isLocked
        ? `<button class="btn-wood" disabled>🔒 尚未解封</button>`
        : `<button class="btn-hanko" data-did="${d.id}">編成討伐隊・出陣</button>`) + `</div>`;
  }).join("");
  listEl.querySelectorAll("button[data-did]").forEach(btn => {
    btn.onclick = () => {
      const dg = allDungeons.find(x => x.id === btn.dataset.did);
      if (dg) openSortiePrepModal(dg);
    };
  });
}

function openSortiePrepModal(dungeon) {
  pendingSortieDungeon = dungeon;
  const modal = document.getElementById("modal-sortie-prep");
  document.getElementById("sortie-prep-title").textContent = `⚔ 出陣準備・${dungeon.name}`;
  renderSortiePrepBody();
  modal?.classList.remove("hidden");
  kbNav?.updateHints();
}

function renderSortiePrepBody() {
  const body = document.getElementById("sortie-prep-body");
  if (!body) return;
  const living = getLivingMembers();
  const trainers = getAssignedTrainerIds();
  const partySet = new Set(getActiveParty().map(m => m.id));
  const leader = getPartyLeader();

  body.innerHTML = living.map(m => {
    const age = m.ageMonths ?? 2;
    const isInfant = age < 2;
    const isTrainer = trainers.has(m.id);
    const eligible = !isInfant && !isTrainer;
    const inParty = partySet.has(m.id);
    const isLeader = leader && leader.id === m.id;
    const reason = isInfant ? "0～1 月齡訓育中（不可出陣）" : (isTrainer ? "本月擔任指導者（不可出陣）" : "");
    return `<div class="prep-member-card ${inParty ? "selected" : ""} ${eligible ? "" : "disabled"}">
      <div style="display:flex;justify-content:space-between;align-items:center">
        <strong>${isLeader ? "★隊長 " : ""}${m.name}（${JOBS[m.job]?.name}）</strong>
        <span>Lv.${m.level || 1}・${age}月齡</span>
      </div>
      <small>體力 ${getMemberTotalStats(m).maxHp} ｜ 健 ${m.health ?? 100} ｜ 忠誠 ${m.loyalty ?? 80} ｜ ${m.row === "front" ? "前列" : "後列"}</small>
      ${sortieClassHint(m)}
      ${reason ? `<small style="color:#b82c22">${reason}</small>` : `
        <div class="prep-card-actions">
          <button class="btn-wood-sm btn-prep-inspect" data-mid="${m.id}">查看屬性</button>
          <button class="btn-wood-sm btn-prep-toggle" data-mid="${m.id}">${inParty ? "✓ 已編入討伐隊" : "＋ 編入討伐隊"}</button>
          ${inParty ? `<button class="btn-wood-sm btn-prep-leader" data-mid="${m.id}" ${isLeader ? "disabled" : ""}>${isLeader ? "★ 目前隊長" : "指定為隊長"}</button>` : ""}
        </div>
      `}
    </div>`;
  }).join("");

  body.insertAdjacentHTML("afterbegin", sortieSummary(getActiveParty()));
  body.querySelectorAll(".btn-prep-inspect").forEach(btn => {
    btn.onclick = () => openMemberStatusScreen(btn.dataset.mid, "screen-dungeon-select");
  });
  body.querySelectorAll(".btn-prep-toggle").forEach(btn => {
    btn.onclick = () => {
      const id = btn.dataset.mid;
      const cur = new Set(getActiveParty().map(m => m.id));
      if (cur.has(id)) {
        if (cur.size <= 1) return; // 至少 1 人
        cur.delete(id);
      } else {
        if (cur.size >= 4) return; // 最多 4 人
        cur.add(id);
      }
      state.partyIds = Array.from(cur);
      if (!cur.has(state.leaderId)) state.leaderId = state.partyIds[0] || null;
      saveState(); renderSortiePrepBody();
    };
  });
  body.querySelectorAll(".btn-prep-leader").forEach(btn => {
    btn.onclick = () => {
      state.leaderId = btn.dataset.mid;
      saveState(); renderSortiePrepBody();
    };
  });
}

// 地藏存檔點：保存當下進度及已取得的戰利品；中斷後由既有機制回到屋敷。
// 進行中的這一趟迷宮狀態不變，正常返回時仍只發一次戰利品。
function handleDungeonSavePoint(info) {
  if (!state || !activeDungeon || !dungeonRun) return false;
  const previous = localStorage.getItem(PREDUNGEON_KEY);
  const previousSave = state.dungeonShrineSave;
  try {
    const recovery = JSON.parse(JSON.stringify(state));
    const absorbed = absorbLoot(recovery, dungeonRun.pendingLoot || []);
    recovery.inventory = recovery.inventory || [];
    recovery.inventory.push(...absorbed.kept);
    const record = { ...info, savedAt: new Date().toISOString() };
    recovery.dungeonShrineSave = record;
    recovery.sessionContext = {
      phase: "hub", dungeonId: null, dungeonName: null,
      savedAt: record.savedAt, lastReason: "dungeon_shrine",
    };
    localStorage.setItem(PREDUNGEON_KEY, JSON.stringify(recovery));
    state.dungeonShrineSave = record;
    const ok = saveCheckpoint(state, "dungeon_shrine", { phase: "dungeon", forceBackup: true });
    if (!ok) throw new Error("save checkpoint failed");
    const ev = document.getElementById("dungeon-event-text");
    if (ev) ev.textContent = "地藏石燈籠已存檔。重新載入會帶著此時的戰利品回到屋敷。";
    return true;
  } catch (err) {
    console.error("[Dungeon] shrine save failed:", err);
    try {
      if (previous === null) localStorage.removeItem(PREDUNGEON_KEY);
      else localStorage.setItem(PREDUNGEON_KEY, previous);
    } catch (_) {}
    if (previousSave === undefined) delete state.dungeonShrineSave;
    else state.dungeonShrineSave = previousSave;
    return false;
  }
}

// 離開迷宮後清除地藏留下的復原快照，避免之後讀回舊進度。
function clearDungeonShrineRecovery() {
  try {
    const raw = localStorage.getItem(PREDUNGEON_KEY);
    if (raw && JSON.parse(raw)?.sessionContext?.lastReason === "dungeon_shrine") {
      localStorage.removeItem(PREDUNGEON_KEY);
    }
  } catch (err) {
    console.error("[Dungeon] failed to clear shrine save:", err);
  }
}

function enterDungeon(dungeon) {
  clearDungeonShrineRecovery();
  activeDungeon = dungeon;
  for (const pm of getActiveParty()) {
    const tot = getMemberTotalStats(pm);
    if (!pm.stats) pm.stats = {};
    pm.stats.maxHp = tot.maxHp;
    pm.stats.maxMp = tot.maxMp;
    pm.stats.hp = tot.maxHp;
    pm.stats.mp = tot.maxMp;
  }
  dungeonRun = { dungeon, pendingLoot: [], conditions: {}, koBaseline: Object.fromEntries(getLivingMembers().map(m => [m.id, m.battleKOCount || 0])) };
  torchLeft = dungeon.torchMax || 8;
  showScreen("screen-dungeon");
  document.getElementById("dungeon-select-wrap")?.classList.add("hidden");
  document.getElementById("dungeon-explore-view")?.classList.remove("hidden");
  audio.playScene(dungeon.civKey || "battle");
  document.getElementById("dungeon-title-bar").textContent = dungeon.name;
  const scPill = document.getElementById("dungeon-shortcut-pill");
  if (scPill) scPill.classList.toggle("hidden", !state.dungeonShortcuts?.[dungeon.id]);
  renderPendingLootUI();
  updateDungeonQuickItemCounts();

  const living = getLivingMembers();
  const avgLv = living.reduce((s, m) => s + (m.level || 1), 0) / Math.max(1, living.length);
  const partyPower = avgLv * 0.95 + (state.town.weapon - 1) * 0.35;

  if (!dungeonWalker) {
    dungeonWalker = new DungeonWalker(document.getElementById("dungeon-canvas"), {
      onTorchChange: (left, total, fever, feverWin) => handleDungeonTorchChange(left, total, fever, feverWin),
      onChestOpen: (item) => handleDungeonChestOpen(item),
      onEncounter: (info) => handleDungeonEncounter(info),
      onInteractHint: (near) => {
        const btn = document.getElementById("btn-explore-nearest");
        const sp = btn?.querySelector("span");
        if (sp) sp.textContent = near?.actionLabel || "互動";
        if (btn) btn.classList.toggle("interact-ready", Boolean(near));
      },
      onZoneChange: (zone) => {
        const zp = document.getElementById("dungeon-zone-pill");
        if (zp && zone) zp.textContent = zone.label;
      },
      onShortcutUnlock: (dungeonId, shortcutId) => {
        if (!dungeonId || !state) return;
        state.dungeonShortcuts = state.dungeonShortcuts || {};
        state.dungeonShortcuts[dungeonId] = true;
        if (shortcutId) {
          state.dungeonShortcutIds = state.dungeonShortcutIds || {};
          const list = Array.isArray(state.dungeonShortcutIds[dungeonId]) ? state.dungeonShortcutIds[dungeonId] : [];
          if (!list.includes(shortcutId)) list.push(shortcutId);
          state.dungeonShortcutIds[dungeonId] = list;
        }
        const p = document.getElementById("dungeon-shortcut-pill");
        if (p) p.classList.remove("hidden");
        saveState();
      },
      onLayoutSelected: (layoutId, layoutTitle) => {
        if (dungeonRun) { dungeonRun.layoutId = layoutId; dungeonRun.layoutTitle = layoutTitle; }
        if (state && activeDungeon) {
          state.activeDungeonLayout = { dungeonId: activeDungeon.id, civKey: activeDungeon.civKey, layoutId, layoutTitle };
        }
      },
      onToast: (msg) => {
        const el = document.getElementById("dungeon-event-text");
        if (el) el.textContent = msg;
      },
      onSprintDrain: () => {
        for (const m of getActiveParty()) {
          m.health = drainDungeonHealth(m, SPRINT_HEALTH_COST);
        }
        const el = document.getElementById("dungeon-event-text");
        if (el) el.textContent = `【衝刺消耗】疾行消耗了全隊健康度 -${SPRINT_HEALTH_COST}！`;
      },
      onTrapTriggered: () => {
        for (const m of getActiveParty()) {
          m.health = drainDungeonHealth(m, 4);
        }
      },
    });
  }
  const leader = getPartyLeader(living);
  const mapsV2 = gameData.dungeonMapsV2?.dungeons?.[dungeon.civKey] || null;
  const v2Layouts = mapsV2?.layouts || [];
  const chosenLay = v2Layouts.length ? v2Layouts[0] : null;
  const chosenLayoutId = chosenLay?.layoutId || "A";
  dungeonRun.layoutId = chosenLayoutId;
  dungeonRun.layoutTitle = chosenLay?.title || "";
  state.activeDungeonLayout = {
    dungeonId: dungeon.id,
    civKey: dungeon.civKey,
    layoutId: chosenLayoutId,
    layoutTitle: chosenLay?.title || "",
  };
  dungeonWalker.callbacks.onSavePoint = handleDungeonSavePoint;
  saveState("pre_dungeon", { phase: "dungeon", preDungeon: true });
  dungeonWalker.start(dungeon, leader || living[0], {
    mapsV2,
    layoutId: chosenLayoutId,
    shortcutUnlocked: Boolean(state.dungeonShortcuts?.[dungeon.id]),
    unlockedShortcutIds: state.dungeonShortcutIds?.[dungeon.id] || [],
    allRedFire: Boolean(dungeon.isHyakki),
    tide: getSeasonAndTide(state.calendar.month).tide,
    lootOpts: { ownedScrolls: state.ownedScrolls || [], unlockedJobs: state.unlockedJobs || STARTER_JOB_IDS },
    partyPower,
  });
}

function handleDungeonTorchChange(left, total, isFever, feverWin = [4, 5], opts = {}) {
  torchLeft = left;
  const txt = document.getElementById("dungeon-torch-text");
  if (txt) txt.textContent = `${left} / ${total}`;
  const segs = document.getElementById("torch-segments");
  if (segs) {
    segs.innerHTML = Array.from({ length: total }, (_, i) => {
      const segNum = i + 1;
      const lit = segNum <= left ? "lit" : "";
      const fev = (feverWin || []).includes(segNum) ? "fever-seg" : "";
      return `<span class="torch-seg ${lit} ${fev}" title="${fev ? "朱紅熱火格（掉寶＆奉納×2）" : "普通火把格"}"></span>`;
    }).join("");
  }
  const badge = document.getElementById("dungeon-fever-badge");
  if (badge) badge.classList.toggle("hidden", !isFever);
  const mechEl = document.getElementById("dungeon-mech-status");
  if (mechEl && dungeonWalker) {
    mechEl.textContent = `🔑${dungeonWalker.hasKey ? 1 : 0} 札${dungeonWalker.hasPlaque ? 1 : 0}`;
  }
  if (left <= 0 && !opts?.inEncounter && activeDungeon && document.getElementById("screen-dungeon")?.classList.contains("active")) {
    openTorchEmptyModal();
  }
}

function recordDungeonCondition(m) {
  if (!activeDungeon || !dungeonRun || !m) return;
  dungeonRun.conditions = dungeonRun.conditions || {};
  const prev = dungeonRun.conditions[m.id] || {};
  const maxHp = m.stats?.maxHp || prev.maxHp || 0;
  const hp = Number.isFinite(m.stats?.hp) ? m.stats.hp : prev.hp;
  const baseline = dungeonRun.koBaseline?.[m.id] ?? 0;
  const downed = Boolean(prev.downed || (m.battleKOCount || 0) > baseline || m.battleStatus === "ko");
  dungeonRun.conditions[m.id] = { hp, maxHp, downed };
}

function getDungeonInjury(m, run = dungeonRun) {
  const prev = run?.conditions?.[m.id] || {};
  const hp = Number.isFinite(m.stats?.hp) ? m.stats.hp : prev.hp;
  const maxHp = m.stats?.maxHp || prev.maxHp || 0;
  const downed = Boolean(prev.downed || (m.battleKOCount || 0) > (run?.koBaseline?.[m.id] ?? (m.battleKOCount || 0)) || m.battleStatus === "ko");
  const lowHp = Number.isFinite(hp) && maxHp > 0 && hp / maxHp <= 0.35;
  return { injured: downed || lowHp, downed, hp, maxHp };
}

function escapeStoryText(v) {
  return String(v).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
}

function openTorchEmptyModal() {
  if (!activeDungeon) return;
  dungeonWalker?.setPaused(true);
  const modal = document.getElementById("modal-torch-empty");
  const body = document.getElementById("torch-empty-body");
  const party = getActiveParty();
  const esc = escapeStoryText;
  const risks = [];
  const partyAtRisk = new Set();
  const leader = getPartyLeader(party);
  for (const m of party) {
    const before = m.health ?? 100;
    let after = Math.max(0, before - STAY_EXTRA_MONTH_HEALTH_COST);
    const later = getAgePhase({ ...m, ageMonths: (m.ageMonths ?? 4) + 1 }).id === "decline";
    if (later) after = Math.max(0, after - 24);
    else if (after > 0) after = Math.min(100, after + 4);
    const nowChance = dungeonRun?.extendedStayIds?.includes(m.id) ? getReturnExhaustionDeathChance(before) : 0;
    const chance = getReturnExhaustionDeathChance(after);
    if (chance > 0 || nowChance > 0) {
      partyAtRisk.add(m.id);
      const injury = getDungeonInjury(m);
      const name = esc(m.name);
      const self = false;
      let speech;
      if (injury.injured) {
        speech = self
          ? (injury.downed ? "我" + name + "剛才在戰場上倒過一次……傷口還在撕裂。再在外頭滯留下去，我恐怕撐不回屋敷了……" : "我" + name + "傷得太重了……再在外頭滯留下去，恐怕會性命垂危啊……")
          : (injury.downed ? name + "在這趟戰鬥中倒下過，好不容易才撐到現在……身上的傷還沒癒合，再在外頭滯留下去，恐怕會性命垂危啊！" : name + "傷得太重，再在外頭滯留下去，恐怕會性命垂危啊……");
      } else if (after <= 0 || before <= 15) {
        speech = self
          ? "我" + name + "已經精疲力盡……連站都站不穩了。再待一個月，這條命恐怕就要交代在這裡！"
          : name + "已經疲勞到極限，連腳步都站不穩了……再不回頭，恐怕就再也見不到屋敷的燈火了！";
      } else {
        speech = self
          ? "我" + name + "已經過於疲勞……不能再硬撐下去了啊……"
          : name + "已經過於疲勞……再留在這座迷宮裡，回家的路上隨時可能倒下！";
      }
      const riskText = chance >= 1 ? "回屋敷必定過世" : "回屋敷過世機率 " + Math.round(chance * 100) + "%";
      const nowText = nowChance > 0 ? "；現在返回：" + (nowChance >= 1 ? "必定過世" : Math.round(nowChance * 100) + "%") : "";
      const kind = injury.injured ? "重傷" : "疲勞";
      const hpText = injury.injured && Number.isFinite(injury.hp) ? " ｜ 體力 " + Math.round(injury.hp) + "/" + Math.round(injury.maxHp) : "";
      risks.push('<li class="' + (injury.injured ? "risk-injured" : "risk-tired") + '"><span class="risk-kind">' + kind + '</span><p>「' + speech + '」</p><small>健康 ' + before + ' → ' + after + hpText + ' ｜ ' + riskText + nowText + '</small></li>');
    }
  }
  const leaderAtRisk = Boolean(leader && partyAtRisk.has(leader.id));
  const speakerRole = leaderAtRisk || !leader ? "補佐" : "隊長";
  const leaderName = leaderAtRisk || !leader ? "小露" : esc(leader.name);
  const intro = risks.length
    ? "可惡……火把全熄了！大家都別逞強，先看看彼此的狀況！健康過低的族人，就算現在撐得住，回家後也可能撐不過去！"
    : "最後一把火也熄了……大家現在還撐得住！不過再往裡走，誰也不知道會遇上什麼。健康過低的族人，回家後可能撐不過去啊！";
  body.innerHTML = '<div class="torch-risk-warning"><div class="torch-speaker"><span class="hanko-mini">' + speakerRole + '</span><strong>' + leaderName + '</strong></div>' +
    '<p class="torch-intro">「' + intro + '」</p>' +
    (risks.length ? '<ul>' + risks.join("") + '</ul>' : '<p class="torch-intro">「現在帶回戰利品，或再點燃火把繼續前進……由我們來決定！」</p>') +
    '<small class="torch-numbers">續留一個月：全隊健康度 -' + STAY_EXTRA_MONTH_HEALTH_COST + '（最低 0，歸零不會自然恢復） ｜ 目前戰利品 ' + (dungeonRun?.pendingLoot?.length || 0) + ' 件</small></div>';
  modal?.classList.remove("hidden");
  document.getElementById("btn-torch-return").onclick = () => {
    modal?.classList.add("hidden");
    finishDungeonSafely("火時計燃盡，討伐隊攜帶戰利品平安歸還屋敷！");
  };
  document.getElementById("btn-torch-stay").onclick = () => {
    modal?.classList.add("hidden");
    const stayIds = [];
    for (const m of getActiveParty()) {
      m.health = Math.max(0, (m.health ?? 100) - STAY_EXTRA_MONTH_HEALTH_COST);
      stayIds.push(m.id);
    }
    dungeonRun.extendedStayIds = Array.from(new Set([...(dungeonRun.extendedStayIds || []), ...stayIds]));
    addLog(`【迷宮續留】決定於【${activeDungeon.name}】再探一個月！全隊健康度 -${STAY_EXTRA_MONTH_HEALTH_COST}。`);
    advanceMonth(true);
    dungeonWalker?.refillTorchForStay();
  };
  kbNav?.updateHints();
}

function handleDungeonChestOpen(item) {
  if (!item || !dungeonRun) return;
  dungeonRun.pendingLoot.push(item.id);
  acquireGuidebook(item.id);
  const ev = document.getElementById("dungeon-event-text");
  if (ev) ev.textContent = isGuidebook(item) ? `開啟寶箱！獲得【${item.name}】，已永久解鎖職業【${JOBS[item.unlocksJob].name}】！` : `開啟寶箱！獲得【${item.name}】，平安撤回即入行囊！`;
  renderPendingLootUI();
}

function renderPendingLootUI() {
  const el = document.getElementById("dungeon-pending-loot");
  if (!el) return;
  const list = dungeonRun?.pendingLoot || [];
  if (!list.length) {
    el.innerHTML = `<small style="color:#6b5239">本趟戰利品：尚未拾取</small>`;
    return;
  }
  el.innerHTML = list.map(id => {
    const it = getItemById(id, state.heirlooms || []);
    return it ? `<span class="loot-chip"><img src="${it.icon}" alt="" /> ${it.name}</span>` : "";
  }).join("");
}

function handleDungeonEncounter({ patrolId, isBoss, isAmbush, ambushType, zone, isFever, torchLeft: tl }) {
  activePatrolId = patrolId;
  showScreen("screen-battle");
  audio.playScene(isBoss ? "boss" : (activeDungeon?.civKey || "battle"));
  if (!battleEngine) {
    battleEngine = new BattleEngine(document.getElementById("battle-canvas"), gameData, onBattleFinished);
    attachStoryToBattle(battleEngine);
  }
  const party = getActiveParty();
  const leader = getPartyLeader(party);
  battleEngine.startBattle({
    party,
    leaderId: leader?.id || null,
    inventory: state.inventory,
    totalEnemyKills: state.totalEnemyKills || 0,
    ownedScrolls: state.ownedScrolls || [],
    unlockedJobs: state.unlockedJobs || STARTER_JOB_IDS,
    lostOugis: state.lostOugis || [],
    onConsumeItem: () => saveState(),
    shrineOfferings: state.shrineOfferings,
    enshrinedBeasts: (state.enshrinedBeastIds || []).map(id => {
      const b = gameData?.beasts?.find(x => x.id === id) || findClanUjigami(id);
      return b ? { id: b.id, name: b.name } : null;
    }).filter(Boolean),
    onConsumeOffering: (res) => {
      addLog(`✨【神之加護】奉祀神獸【${res.beastName}】消耗【${res.itemName}】降下${res.kind === "defense" ? "完全防禦" : "必中會心"}加護！`);
      saveState();
    },
    dungeon: activeDungeon,
    isBoss,
    isAmbush,
    ambushType: ambushType || (isAmbush ? "player" : "none"),
    zone,
    isFever,
    shrineLevel: state.town.shrine || 1,
    torchLeft: tl,
    customItems: state.heirlooms || [],
    enemyScale: getFestivalEnemyScale(state),
    bossStaging: isBoss ? (() => {
      if (activeDungeon?.isPrincessRescue) return { ...PRINCESS_RESCUE_BOSS, isPrincessBoss: true };
      if (activeDungeon?.isHyakki) {
        const idx = Math.min(FESTIVAL_BOSSES.length - 1, state.relicsReclaimed || 0);
        return { ...FESTIVAL_BOSSES[idx], isFestivalBoss: true };
      }
      return KISHIN_BOSS_STAGING[activeDungeon?.id] || null;
    })() : null,
  });
}

function finishDungeonSafely(logText) {
  dungeonWalker?.stop();
  // 返回屋敷當下，依回家時的健康度判定續留族人是否因健康耗盡而過世
  const returnDeaths = [];
  const extendedIds = new Set(activeDungeon ? (dungeonRun?.extendedStayIds || []) : []);
  for (const m of getLivingMembers()) {
    if (!extendedIds.has(m.id)) continue;
    const health = m.health ?? 100;
    const chance = getReturnExhaustionDeathChance(health);
    if (chance >= 1 || (chance > 0 && Math.random() < chance)) {
      returnDeaths.push({ member: m, causeOfDeath: "health_exhausted", injury: getDungeonInjury(m) });
      addLog(`【健康耗盡】${m.name} 在迷宮續留後健康度僅剩 ${health}，返回屋敷時終於撐不住了……`);
    } else if (chance > 0) {
      addLog(`【驚險返家】${m.name} 健康度僅剩 ${health}，勉強撐回了屋敷，請盡快休養！`);
    }
  }
  if (dungeonRun) { dungeonRun.extendedStayIds = []; }
  if (dungeonRun.pendingLoot.length) {
    const absorbed = absorbLoot(state, dungeonRun.pendingLoot);
    state.inventory.push(...absorbed.kept);
    addLog(`${logText}（帶回 ${dungeonRun.pendingLoot.length} 件秘寶裝備）`);
    for (const n of absorbed.notes) addLog(n);
  } else addLog(logText);
  dungeonRun.pendingLoot = [];
  activeDungeon = null;
  clearDungeonShrineRecovery();
  saveState();
  advanceMonth(false, returnDeaths);
}

function onBattleFinished(payload) {
  try {
    return onBattleFinishedInner(payload || {});
  } catch (err) {
    console.error("[onBattleFinished] recovered from error:", err);
    try {
      showScreen(activeDungeon ? "screen-dungeon" : "screen-hub");
      dungeonWalker?.setPaused(false);
    } catch {}
  }
}

function onBattleFinishedInner({ result, rewards, isBoss, newlyLearnedOugis }) {
  const party = getActiveParty();
  if (activeDungeon) party.forEach(recordDungeonCondition);
  const festivalStepBefore = isBoss && activeDungeon?.isHyakki ? (state.relicsReclaimed || 0) : -1;
  if (result === "defeat") {
    dungeonWalker?.stop();
    const wipeProxy = { money: state.resources.gold, devotion: state.resources.soulfire, members: state.members };
    const report = resolvePartyWipe(wipeProxy, dungeonRun, { party });
    state.resources.gold = wipeProxy.money;
    state.resources.soulfire = wipeProxy.devotion;
    dungeonRun.pendingLoot = [];
    addLog(`【全軍潰敗】在${report.dungeonName}潰敗撤回，遺失 ${report.lostLootCount} 件未帶回戰利品、折損 ${report.moneyLost} 銀兩與 ${report.devotionLost} 奉納點。`);
    clearDungeonShrineRecovery();
    saveState();
    const modal = document.getElementById("modal-wipe");
    const penHtml = report.partyPenalties.map(p => `<div>${p.memberName}：健康 ${p.healthBefore} → <b style="color:#b82c22">${p.healthAfter}</b></div>`).join("");
    document.getElementById("wipe-body").innerHTML =
      `<p class="wipe-narrative">${report.narrative}</p>` +
      `<div class="wipe-loss-grid"><div class="wipe-loss-box"><span>沒收戰利品</span><strong>${report.lostLootCount} 件</strong></div><div class="wipe-loss-box"><span>折損銀兩</span><strong>-${report.moneyLost} 兩</strong></div><div class="wipe-loss-box"><span>折損奉納點</span><strong>-${report.devotionLost} 點</strong></div></div>` +
      `<div class="wipe-health-list">${penHtml}</div>`;
    modal.classList.remove("hidden");
    document.getElementById("btn-wipe-close").onclick = () => {
      modal.classList.add("hidden");
      activeDungeon = null;
      const dyingQ = (report.fallenMembers || []).map(f => { const m = f.member || state.members.find(x => x.id === f.memberId); return m ? { member: m, causeOfDeath: f.causeOfDeath } : null; }).filter(Boolean);
      if (dyingQ.length) queueDeathLegacyEvents(dyingQ, () => advanceMonth());
      else advanceMonth();
    };
    return;
  }

  let newlyUnlockedBattleClass = null;
  const postHealth = resolvePostBattleHealth(party);
  const growthReports = [];
  const heirloomUpgrades = [];

  if (result === "victory" && rewards) {
    state.resources.gold += rewards.gold;
    state.resources.soulfire += rewards.soulFire;
    if (rewards.bonusItem) dungeonRun.pendingLoot.push(rewards.bonusItem.id);
    newlyUnlockedBattleClass = rewards.bonusItem ? unlockGuidebook(state, rewards.bonusItem.id) : null;
    if (newlyUnlockedBattleClass) addLog("【職業傳承】永久解鎖新職業【" + JOBS[newlyUnlockedBattleClass].name + "】！下一位新生族人即可就任。");
    if (activePatrolId) dungeonWalker?.markPatrolDefeated(activePatrolId);
    state.totalEnemyKills = (state.totalEnemyKills || 0) + (rewards.killedCount || 1);
    if (isBoss && result === "victory" && activeDungeon && DUNGEON_KISHIN_MAP[activeDungeon.id] && !activeDungeon.isHyakki && !activeDungeon.isPrincessRescue) {
      recordHeirloomKishinDefeat(party.filter(m => m && m.alive !== false && (m.stats?.hp ?? 1) > 0), state.heirlooms || []);
      for (const lf of liftHeirloomCurses(state, activeDungeon.id)) {
        addLog(`【解咒】${lf.kishinName} 倒下，特注武具【${lf.weaponName}】的詛咒消散了！`);
        showGlobalToast(`【解咒】【${lf.weaponName}】的詛咒消散了！`, 3800);
      }
    }
    if (isBoss && activeDungeon) {
      if (activeDungeon.isPrincessRescue) {
        state.princessRescued = true;
        state.princessKidnapped = false;
        state.unlockedJobs = Array.isArray(state.unlockedJobs) ? state.unlockedJobs : [...STARTER_JOB_IDS];
        if (!state.unlockedJobs.includes("onigashira")) state.unlockedJobs.push("onigashira");
        addLog(`👑【公主救出成功】擊敗冥鎧魔神・力丸，成功救回花露公主！隱藏狂戰職業【鬼頭】正式解禁！`);
        showGlobalToast("👑 花露公主救出成功！隱藏職業【鬼頭】解禁！", 4200);
      } else if (activeDungeon.isHyakki) {
        state.relicsReclaimed = Math.min(5, (state.relicsReclaimed || 0) + 1);
        state.festivalClearCount = (state.festivalClearCount || 0) + 1;
        state.mainStoryChapter = Math.min(6, state.relicsReclaimed + 1);
        const newScale = getFestivalEnemyScale(state);
        addLog(`🏆【百鬼祭勝利】奪回第 ${state.relicsReclaimed} 件祭具！諸界迷宮妖魔全面強化（倍率 ${newScale}×）！`);
        if (state.relicsReclaimed === 4 && !state.princessRescued) {
          state.princessKidnapped = true;
          addLog(`⚠【主線事件】花露公主遭夜冥擄走並囚禁於【闇之神籬】！請整頓戰力前往救出公主！`);
          showGlobalToast("⚠ 花露公主遭擄！新迷宮【闇之神籬】現世！", 4200);
        }
        if (state.relicsReclaimed >= 5 && !state.onmyoshiUnlocked) {
          state.onmyoshiUnlocked = true;
          state.unlockedJobs = Array.isArray(state.unlockedJobs) ? state.unlockedJobs : [...STARTER_JOB_IDS];
          if (!state.unlockedJobs.includes("onmyoshi")) state.unlockedJobs.push("onmyoshi");
          addLog(`✨【終章解禁】擊破枯櫻咒王・夜冥！隱藏職業【陰陽士】正式解禁！`);
          showGlobalToast("✨ 終章通關！隱藏職業【陰陽士】正式解禁！", 4200);
        }
      } else if (DUNGEON_KISHIN_MAP[activeDungeon.id]) {
        state.kishinKills = state.kishinKills || {};
        state.kishinKills[activeDungeon.id] = (state.kishinKills[activeDungeon.id] || 0) + 1;
        const cnt = state.kishinKills[activeDungeon.id];
        const kName = DUNGEON_KISHIN_MAP[activeDungeon.id].kishinName;
        if (cnt === KISHIN_KILLS_TO_UNLOCK) {
          const freed = gameData.beasts.filter(b => DUNGEON_KISHIN_MAP[activeDungeon.id].beastIndices.includes(b.index) && isBeastReleased(b));
          if (freed.length) {
            addLog(`✨【神獸解放】累計討伐【${kName}】達 ${cnt} 次！${freed.map(b => "【" + b.name + "】").join("")}已於融魂神殿解放！`);
          } else {
            addLog(`⚔ 累計討伐迷宮鬼神【${kName}】達 ${cnt} 次！`);
          }
        } else if (cnt < KISHIN_KILLS_TO_UNLOCK) {
          addLog(`⚔ 討伐迷宮鬼神【${kName}】進度：${cnt} / ${KISHIN_KILLS_TO_UNLOCK} 次`);
        }
      }
    }

    const newlyClaimedLib = claimNewlyLiberatedBeastRewards(gameData?.beasts || [], state);
    for (const lr of newlyClaimedLib) {
      addLog(`【解放記念】解放神獸【${lr.beastName}】，獲贈專屬記念道具【${lr.item?.name || lr.itemId}】！`);
      showGlobalToast(`解放記念：獲贈【${lr.item?.name || lr.itemId}】！`, 3800);
    }
    if (newlyClaimedLib.length) rewards.liberationRewards = newlyClaimedLib;

        const expEach = Math.max(20, rewards.expTotal || 55);
    state.totalVictoryPoints = (state.totalVictoryPoints || 0) + expEach;
    for (const m of party) {
      if (m.alive !== false && (m.stats?.hp ?? 1) > 0) {
        const rep = awardVictoryExp(m, expEach, state.town);
        growthReports.push(rep);
        const kills = rewards.killsByMember?.[m.id] || 0;
        const hUp = advanceHeirloomKills(m, kills, state.heirlooms || []);
        if (hUp) heirloomUpgrades.push(hUp);
      }
    }

    addLog(`於【${activeDungeon.name}】獲得戰勝點 +${expEach}、${rewards.gold} 銀兩、${rewards.soulFire} 奉納點與【${rewards.bonusItem?.name}】！`);
    for (const nl of (newlyLearnedOugis || [])) addLog(`【奧義開眼】${nl.memberName} 在實戰中領悟自創奧義【${nl.ougiName}】！`);
    for (const hu of heirloomUpgrades) addLog(`【傳家寶進化】${hu.weaponName} 升至 Lv.${hu.newLevel}（攻擊 +${hu.atkGain}）！`);
  }
  saveState();

  const dyingQ = (postHealth.fallenMembers || []).map(f => { const m = f.member || state.members.find(x => x.id === f.memberId); return m ? { member: m, causeOfDeath: f.causeOfDeath } : null; }).filter(Boolean);
  const proceedAfterSettlement = () => {
    const afterDeaths = () => {
      // 同場戰鬥中持有人被鬼神打倒而離世：詛咒在形見分け時才附上，這裡再確認一次，已討伐的鬼神之咒隨即消散
      if (isBoss && result === "victory" && activeDungeon && DUNGEON_KISHIN_MAP[activeDungeon.id] && !activeDungeon.isHyakki && !activeDungeon.isPrincessRescue) {
        for (const lf of liftHeirloomCurses(state, activeDungeon.id)) {
          addLog(`【解咒】${lf.kishinName} 倒下，特注武具【${lf.weaponName}】的詛咒消散了！`);
          showGlobalToast(`【解咒】【${lf.weaponName}】的詛咒消散了！`, 3800);
        }
      }
      if (isBoss && result === "victory") finishDungeonSafely(`成功討伐【${activeDungeon.name}】迷宮大將軍團，凱旋而歸！`);
      else if (torchLeft <= 0) { showScreen("screen-dungeon"); openTorchEmptyModal(); }
      else { showScreen("screen-dungeon"); renderPendingLootUI(); updateDungeonQuickItemCounts(); dungeonWalker?.setPaused(false); }
    };
    const continueSettlement = () => {
      if (dyingQ.length) queueDeathLegacyEvents(dyingQ, afterDeaths);
      else afterDeaths();
    };
    if (result === "victory" && rewards && festivalStepBefore === 3) {
      playStoryScenes(["C4-03", "C5-01"], continueSettlement);
    } else if (result === "victory" && rewards && festivalStepBefore === 4) {
      playStoryScenes(["F-01-defeat", "normal_ending"], continueSettlement);
    } else continueSettlement();
  };

  if (result === "victory" && rewards) {
    openVictoryModal(rewards, growthReports, newlyLearnedOugis || [], heirloomUpgrades, proceedAfterSettlement);
    if (newlyUnlockedBattleClass) showClassUnlock(newlyUnlockedBattleClass);
  } else {
    proceedAfterSettlement();
  }
}

function openVictoryModal(rewards, growthReports, newlyLearnedOugis, heirloomUpgrades, onClose) {
  const modal = document.getElementById("modal-victory");
  const body = document.getElementById("victory-body");
  if (!modal || !body) { if (onClose) onClose(); return; }
  victoryCloseCallback = onClose;

  body.innerHTML = `
    <div class="victory-summary-bar">
      <div class="victory-stat-tile"><small>獲得戰勝點（擊殺 ${rewards.killedCount || 1}/${rewards.totalEnemies || 3} 敵）</small><strong>+${rewards.expTotal || 55} EXP</strong></div>
      <div class="victory-stat-tile"><small>戰利銀兩</small><strong>+${rewards.gold} 銀兩</strong></div>
      <div class="victory-stat-tile"><small>奉納魂火${rewards.isFever ? "（熱火×2）" : ""}</small><strong>+${rewards.soulFire} 點</strong></div>
      <div class="victory-stat-tile"><small>轉盤戰利品</small><strong style="font-size:14px">${rewards.bonusItem ? rewards.bonusItem.name : "無"}</strong></div>
    </div>

    ${Array.isArray(rewards?.liberationRewards) && rewards.liberationRewards.length ? `<div style="background:rgba(212,160,40,0.14);border:1.5px solid #c8962e;border-radius:8px;padding:8px 12px;margin-bottom:10px;font-size:12.5px;color:#6e4710"><strong>神獸解放記念道具獲贈！</strong><br/>${rewards.liberationRewards.map(lr => `解放【${lr.beastName}】→ 獲得【<strong>${lr.item?.name || lr.itemId}</strong>】（${lr.item?.specialEffect || ""}）`).join("<br/>")}</div>` : ""}
    <div class="victory-member-grid">
      ${growthReports.map(rep => {
        const mName = rep.memberName || rep.name || "族人";
        const oldLv = rep.beforeLv ?? rep.oldLevel ?? 1;
        const newLv = rep.afterLv ?? rep.newLevel ?? oldLv;
        const leveledUp = Boolean((rep.levelsGained || 0) > 0 || rep.leveledUp || newLv > oldLv);
        const hpGain = rep.deltaHp ?? rep.hpGain ?? 0;
        const mpGain = rep.deltaMp ?? rep.mpGain ?? 0;
        const expNow = rep.expNow ?? 0;
        const nextExp = Math.max(1, rep.nextExp ?? 100);
        const pct = Math.min(100, Math.round((expNow / nextExp) * 100));
        const dimZh = { xin: "心", ji: "技", ti: "體" };
        const elZh = { fire: "火", water: "水", wind: "風", earth: "土" };
        const computedAxes = [];
        if (rep.deltaAxes) {
          for (const [d, els] of Object.entries(rep.deltaAxes)) {
            for (const [e, val] of Object.entries(els || {})) {
              if (val > 0) computedAxes.push({ label: `${dimZh[d] || d}・${elZh[e] || e}`, delta: val });
            }
          }
          computedAxes.sort((a, b) => b.delta - a.delta);
        }
        const topAxes = (rep.axisGains && rep.axisGains.length ? rep.axisGains : computedAxes).slice(0, 6);
        return `
          <div class="victory-member-card ${leveledUp ? "leveled-up" : ""}">
            <div style="display:flex;justify-content:space-between;align-items:center">
              <strong style="font-size:15px">${mName}</strong>
              ${leveledUp
                ? `<span class="lv-jump-badge">LV ${oldLv} → LV ${newLv} ▲</span>`
                : `<span style="font-size:12px;color:#6b5239">LV ${newLv}</span>`}
            </div>
            <div class="exp-bar-track"><div class="exp-bar-fill" style="width:${pct}%"></div></div>
            <div style="font-size:11.5px;color:#6b5239">戰勝點 +${rep.expGain || 0}（${expNow} / ${nextExp}）</div>
            ${leveledUp ? `
              <div class="stat-jump-pills">
                ${hpGain > 0 ? `<span class="stat-jump-pill">體力 +${hpGain}</span>` : ""}
                ${mpGain > 0 ? `<span class="stat-jump-pill">技力 +${mpGain}</span>` : ""}
                ${topAxes.map(ax => `<span class="stat-jump-pill">${ax.label} +${ax.delta}</span>`).join("")}
              </div>` : `<div style="font-size:11.5px;color:#8a7256;margin-top:4px">距離下次升級還差 ${Math.max(0, nextExp - expNow)} 戰勝點</div>`}
            ${(rep.newSpells || []).map(sp => `<div class="victory-congrats-banner">✦ 領悟新術：【${sp.name}】（${sp.desc}）</div>`).join("")}
          </div>`;
      }).join("")}
    </div>

    ${newlyLearnedOugis.map(nl => `<div class="victory-congrats-banner">🔥 【自創奧義開眼】${nl.memberName} 領悟了專屬奧義【${nl.ougiName}】！</div>`).join("")}
    ${heirloomUpgrades.map(hu => `<div class="victory-congrats-banner">⚔ 【特注傳家寶成長】${hu.memberName} 的【${hu.weaponName}】進化至 Lv.${hu.newLevel}（攻擊 +${hu.atkGain}）！</div>`).join("")}
  `;
  modal.classList.remove("hidden");
  kbNav?.updateHints();
}

function openTownModal(mode = "invest") {
  townModalMode = mode;
  const modal = document.getElementById("modal-town");
  const grid = document.getElementById("town-facility-grid");
  const shopPanel = document.getElementById("town-shop-panel");
  const shrinePanel = document.getElementById("town-shrine-panel");
  const tabInvest = document.getElementById("tab-town-invest");
  const tabShop = document.getElementById("tab-town-shop");
  const tabShrine = document.getElementById("tab-town-shrine");
  const sub = document.getElementById("town-modal-sub");
  if (tabInvest) { tabInvest.classList.toggle("active", townModalMode === "invest"); tabInvest.onclick = () => openTownModal("invest"); }
  if (tabShop) { tabShop.classList.toggle("active", townModalMode === "shop"); tabShop.onclick = () => openTownModal("shop"); }
  if (tabShrine) { tabShrine.classList.toggle("active", townModalMode === "shrine"); tabShrine.onclick = () => openTownModal("shrine"); }
  if (grid) grid.classList.toggle("hidden", townModalMode !== "invest");
  if (shopPanel) shopPanel.classList.toggle("hidden", townModalMode !== "shop");
  if (shrinePanel) shrinePanel.classList.toggle("hidden", townModalMode !== "shrine");
  if (townModalMode === "shop" && shopPanel) {
    if (sub) sub.textContent = `城下商店街（目前銀兩：${state.resources.gold}）— 設施等級越高，上架品越豐富且進貨越便宜。`;
    renderTownShopPanel(shopPanel);
    modal.classList.remove("hidden");
    kbNav?.updateHints();
    return;
  }
  if (townModalMode === "shrine" && shrinePanel) {
    const maxSlots = getMaxEnshrinedCount(state.town?.shrine || 1);
    if (sub) sub.textContent = `神社奉祀（Lv.${state.town?.shrine || 1}・最多奉祀 ${maxSlots} 柱）— 奉祀神獸交神奉納點再減 15%；供奉供物後，戰鬥中機率降下【必中會心】或【完全防禦】神之加護！`;
    renderTownShrinePanel(shrinePanel);
    modal.classList.remove("hidden");
    kbNav?.updateHints();
    return;
  }
  if (sub) sub.textContent = "投入銀兩振興城下設施（武器屋／防具屋／藥屋雜貨／神社），隨發展度擴充商品、降價並減少交神奉納點。";
  const forgeGold = 200;
  const forgeSoul = 120;
  const canForge = state.resources.gold >= forgeGold && state.resources.soulfire >= forgeSoul;

  grid.innerHTML = TOWN_FACILITIES.map(f => {
    const lv = state.town[f.key]; const cost = 150 * lv; const can = state.resources.gold >= cost;
    return `<div class="town-card"><div><div style="display:flex;align-items:center;gap:8px;margin-bottom:4px"><span class="hanko-mini">${f.seal}</span><h4>${f.name} — 階位 ${toKanjiNum(lv)}</h4></div><p>${f.desc}</p></div>` +
      `<button class="btn-hanko" data-fkey="${f.key}" data-cost="${cost}" ${can ? "" : "disabled"}>${can ? ("投資 " + cost + " 銀兩升級") : ("銀兩不足 (" + cost + ")")}</button></div>`;
  }).join("") + `
    <div class="heirloom-forge-box" style="grid-column:1 / -1">
      <div style="display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:6px">
        <div style="display:flex;align-items:center;gap:8px">
          <span class="hanko-mini">特注</span>
          <h4 style="margin:0">打造【特注傳家武具】（討伐自動升級・代代傳承先代加護）</h4>
        </div>
        <small style="color:#6b5239">費用：${forgeGold} 銀兩 ＋ ${forgeSoul} 奉納點（目前：${state.resources.gold} 銀兩 / ${state.resources.soulfire} 奉納）</small>
      </div>
      <div class="heirloom-forge-row">
        <select id="forge-job">
          ${JOB_LIST.map(j => `<option value="${j.id}">${j.name}專屬</option>`).join("")}
        </select>
        <select id="forge-element">
          <option value="火">火屬性</option>
          <option value="水">水屬性</option>
          <option value="風">風屬性</option>
          <option value="土">土屬性</option>
        </select>
        <input id="forge-name" type="text" maxlength="14" placeholder="自訂傳家武具名（留白自動命名）" />
        <button id="btn-forge-heirloom" class="btn-hanko" ${canForge ? "" : "disabled"}>${canForge ? "打造特注傳家寶" : "資源不足"}</button>
      </div>
    </div>
  `;

  grid.querySelectorAll("button[data-fkey]").forEach(btn => {
    btn.onclick = () => {
      const k = btn.dataset.fkey; const cost = Number(btn.dataset.cost);
      if (state.resources.gold < cost) return;
      const fac = TOWN_FACILITIES.find(f => f.key === k);
      state.resources.gold -= cost; state.town[k]++;
      for (const m of getLivingMembers()) {
        const prevHp = m.stats?.hp ?? 80;
        m.stats = computeMemberStats(m, state.town);
        m.stats.hp = Math.min(m.stats.maxHp, prevHp + 10);
      }
      addLog(`投入 ${cost} 銀兩振興【${fac?.name || "城下設施"}】至階位 ${toKanjiNum(state.town[k])}（不消耗當月行動）！`);
      saveState();
      renderHub();
      openTownModal("invest");
    };
  });

  const forgeBtn = document.getElementById("btn-forge-heirloom");
  if (forgeBtn) {
    forgeBtn.onclick = () => {
      if (state.resources.gold < forgeGold || state.resources.soulfire < forgeSoul) return;
      state.resources.gold -= forgeGold;
      state.resources.soulfire -= forgeSoul;
      const job = document.getElementById("forge-job")?.value || "swordsman";
      const element = document.getElementById("forge-element")?.value || "火";
      const customName = document.getElementById("forge-name")?.value || "";
      const wp = createHeirloomWeapon({ clanName: state.clanName, customName, job, element });
      state.heirlooms = state.heirlooms || [];
      state.heirlooms.push(wp);
      state.inventory.push(wp.id);
      addLog(`【特注鍛造】名匠為一族打造了傳家武具【${wp.name}】，已收入一族行囊！`);
      saveState();
      modal.classList.add("hidden");
      renderHub();
    };
  }
  modal.classList.remove("hidden");
  kbNav?.updateHints();
}

function renderTownShrinePanel(panel, lastRippleBeastId = null) {
  if (!panel) return;
  const maxSlots = getMaxEnshrinedCount(state.town?.shrine || 1);
  state.enshrinedBeastIds = (state.enshrinedBeastIds || []).slice(0, maxSlots);
  state.shrineOfferings = state.shrineOfferings || {};

  const allGods = [
    ...releasedBeasts(gameData?.beasts || []).filter(b => isBeastUnlocked(b, state)),
    ...(state.ujigamiList || []),
  ];
  const enshrinedObjs = state.enshrinedBeastIds
    .map(id => allGods.find(g => g.id === id))
    .filter(Boolean);

  const ownedOfferings = stackInventory(state.inventory || [], state.heirlooms)
    .filter(s => s.item?.slot === "offering");

  const slotCardsHtml = enshrinedObjs.length
    ? enshrinedObjs.map(g => {
        const list = state.shrineOfferings[g.id] || [];
        const thumb = getFusionGodPortrait(g);
        const slotsHtml = Array.from({ length: MAX_OFFERINGS_PER_GOD }).map((_, idx) => {
          const entry = list[idx];
          if (!entry) return `<div class="shrine-of-slot" title="空供物位"><span>空</span></div>`;
          const it = getItemById(entry.itemId);
          return `<div class="shrine-of-slot filled ${entry.isFavorite ? "fav" : ""}" title="${it?.name || "供物"}（剩餘 ${entry.monthsLeft} 月${entry.isFavorite ? "・神獸最愛！" : ""}）"><img src="${it?.icon || "assets/items/110_心願星砂.png"}" alt="" /><span class="shrine-of-months">${entry.monthsLeft}月</span></div>`;
        }).join("");
        const offerBtns = list.length >= MAX_OFFERINGS_PER_GOD
          ? `<small style="color:#8c261b">供物已達上限（4/4）</small>`
          : (ownedOfferings.length
              ? ownedOfferings.map(s => `<button class="btn-wood-sm btn-shrine-offer" data-bid="${g.id}" data-iid="${s.id}" title="供奉 ${s.item.name}">供奉 ${s.item.name} ×${s.count}</button>`).join("")
              : `<small style="color:var(--ink-light)">尚無供物，可先至「城下商店街 → 神社供物」購置。</small>`);
        return `<div class="shrine-god-card ${lastRippleBeastId === g.id ? "ripple-fav" : ""}">
          <div class="shrine-god-head">
            ${ujigamiPortraitHtml(g, `<img src="${thumb}" alt="${g.name}" />`)}
            <div style="flex:1">
              <strong>${g.name}${g.isUjigami ? "（氏神）" : ""}</strong>
              <div style="font-size:11px;color:var(--ink-light)">交神奉納 -15% ｜ 供物 ${list.length}/${MAX_OFFERINGS_PER_GOD}</div>
            </div>
            <button class="btn-wood-sm btn-shrine-remove" data-bid="${g.id}">請回</button>
          </div>
          <div class="shrine-offering-slots">${slotsHtml}</div>
          <div class="shrine-offer-actions">${offerBtns}</div>
        </div>`;
      }).join("")
    : `<div class="combo-empty">神社尚未奉祀任何神獸。請從下方已解放名錄中迎請神獸入祀（最多 ${maxSlots} 柱）。</div>`;

  const candidates = allGods.filter(g => !state.enshrinedBeastIds.includes(g.id));
  const candHtml = candidates.length
    ? candidates.map(g => `<button class="btn-wood-sm btn-shrine-add" data-bid="${g.id}" ${state.enshrinedBeastIds.length >= maxSlots ? "disabled" : ""}>+ 奉祀 ${g.name}${g.isUjigami ? "（氏神）" : ""}</button>`).join("")
    : `<small>所有已解放神獸皆已奉祀中。</small>`;

  panel.innerHTML = `
    <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:6px">
      <strong>目前奉祀神龕（${enshrinedObjs.length} / ${maxSlots} 柱）</strong>
      <button id="btn-shrine-goto-buy" class="btn-wood-sm">前往採買供物</button>
    </div>
    <div class="shrine-slot-bar">${slotCardsHtml}</div>
    <div>
      <strong style="font-size:12.5px">迎請已解放神獸／氏神入祀：</strong>
      <div class="shrine-candidate-grid" style="margin-top:6px">${candHtml}</div>
    </div>
  `;

  const gotoBuy = panel.querySelector("#btn-shrine-goto-buy");
  if (gotoBuy) gotoBuy.onclick = () => { townShopTab = "offering"; openTownModal("shop"); };

  panel.querySelectorAll(".btn-shrine-add").forEach(btn => {
    btn.onclick = () => {
      const bid = btn.dataset.bid;
      if (state.enshrinedBeastIds.length >= maxSlots || state.enshrinedBeastIds.includes(bid)) return;
      state.enshrinedBeastIds.push(bid);
      const god = allGods.find(x => x.id === bid);
      addLog(`【神社奉祀】已迎請【${god?.name || bid}】入祀神社（交神奉納 -15%，可獻供物祈求神之加護）！`);
      saveState();
      renderTownShrinePanel(panel);
    };
  });

  panel.querySelectorAll(".btn-shrine-remove").forEach(btn => {
    btn.onclick = () => {
      const bid = btn.dataset.bid;
      state.enshrinedBeastIds = state.enshrinedBeastIds.filter(id => id !== bid);
      saveState();
      renderTownShrinePanel(panel);
    };
  });

  panel.querySelectorAll(".btn-shrine-offer").forEach(btn => {
    btn.onclick = () => {
      const bid = btn.dataset.bid;
      const iid = btn.dataset.iid;
      const list = state.shrineOfferings[bid] || [];
      if (list.length >= MAX_OFFERINGS_PER_GOD) return;
      const invIdx = state.inventory.indexOf(iid);
      if (invIdx < 0) return;
      state.inventory.splice(invIdx, 1);
      const god = allGods.find(x => x.id === bid);
      const favId = getBeastFavoriteOffering(god);
      const isFav = favId === iid;
      list.push({ itemId: iid, monthsLeft: OFFERING_DURATION_MONTHS, isFavorite: isFav });
      state.shrineOfferings[bid] = list;
      const item = getItemById(iid);
      if (isFav) {
        addLog(`✨【供物共鳴】獻上【${item?.name}】給【${god?.name}】，神龕盪起金色水紋——正是神獸最愛！加護發動率大幅提升！`);
        showGlobalToast(`✨ 水紋共鳴！【${god?.name}】非常喜愛【${item?.name}】！`, 3200);
      } else {
        addLog(`【神社供物】獻上【${item?.name}】給【${god?.name}】（囤積 ${list.length}/${MAX_OFFERINGS_PER_GOD}）。`);
      }
      saveState();
      renderTownShrinePanel(panel, isFav ? bid : null);
    };
  });
}

function renderTownShopPanel(panel) {
  const stock = getShopStock(townShopTab, state.town);
  const discPct = Math.min(30, Math.max(0, ((townShopTab === "weapon" ? state.town.weapon : (townShopTab === "armor" ? state.town.armor : state.town.item)) - 1) * 4));
  panel.innerHTML = `
    <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:6px">
      <div class="shop-cat-tabs">
        <button class="btn-wood-sm ${townShopTab === "weapon" ? "active" : ""}" data-stab="weapon">武器屋 (Lv.${state.town.weapon})</button>
        <button class="btn-wood-sm ${townShopTab === "armor" ? "active" : ""}" data-stab="armor">防具・飾品屋 (Lv.${state.town.armor})</button>
        <button class="btn-wood-sm ${townShopTab === "item" ? "active" : ""}" data-stab="item">藥屋・雜貨 (Lv.${state.town.item})</button>
        <button class="btn-wood-sm ${townShopTab === "treasure" ? "active" : ""}" data-stab="treasure">珍品名品店 (Lv.${state.town.item})</button>
        <button class="btn-wood-sm ${townShopTab === "offering" ? "active" : ""}" data-stab="offering">神社供物 (Lv.${state.town.shrine})</button>
      </div>
      <strong>持有銀兩：${state.resources.gold} 兩${discPct ? `（發展度折扣 -${discPct}%）` : ""}</strong>
    </div>
    <div class="shop-grid">
      ${stock.map(({ item, price }) => {
        const ownedBook = item.slot === "guidebook" && (state.unlockedJobs || []).includes(item.unlocksJob);
        const canBuy = !ownedBook && state.resources.gold >= price;
        return `<div class="shop-item-card">
          <img src="${item.icon}" alt="${item.name}" class="pixel-img" />
          <div class="shop-item-info">
            <strong>${item.name}</strong>
            <small>${item.specialEffect || item.desc}</small>
            <small style="color:#8c261b;font-weight:700">${price} 銀兩</small>
          </div>
          <button class="btn-hanko-sm btn-shop-buy" data-iid="${item.id}" data-price="${price}" ${canBuy ? "" : "disabled"}>${ownedBook ? "已解鎖" : (canBuy ? "購買" : "不足")}</button>
        </div>`;
      }).join("")}
    </div>
  `;
  panel.querySelectorAll("button[data-stab]").forEach(b => {
    b.onclick = () => { townShopTab = b.dataset.stab; renderTownShopPanel(panel); };
  });
  panel.querySelectorAll(".btn-shop-buy").forEach(b => {
    b.onclick = () => {
      const price = Number(b.dataset.price);
      const item = getItemById(b.dataset.iid);
      if (!item || state.resources.gold < price) return;
      state.resources.gold -= price;
      let newShopClass = null;
      if (item.slot === "guidebook" && item.unlocksJob) {
        state.unlockedJobs = state.unlockedJobs || [...STARTER_JOB_IDS];
        newShopClass = unlockGuidebook(state, item.id);
        addLog(`於城下商店街購入【${item.name}】，永久解鎖職業【${JOBS[item.unlocksJob]?.name}】！`);
      } else {
        state.inventory.push(item.id);
        addLog(`於城下商店街花費 ${price} 銀兩購入【${item.name}】！`);
      }
      saveState(); renderHub(); renderTownShopPanel(panel);
      if (newShopClass) showClassUnlock(newShopClass);
    };
  });
}

function doClanRest() {
  const living = getLivingMembers();
  const restRes = applyManorRest(living, state.town.item);
  for (const m of living) { const total = getMemberTotalStats(m); m.stats.hp = total.maxHp; m.stats.mp = total.maxMp; }
  addLog(`全族於屋敷休養生息，體力技力全滿、健康度回復 +${restRes.recoveryCap ?? 20}！`);
  saveState();
  advanceMonth();
}

function openMemberStatusScreen(memberId, returnScreen = "screen-hub") {
  showScreen("screen-member-status");
  renderMemberStatusScreen({
    state,
    memberId,
    returnScreen,
    gameData,
    getBeastPortraitPath,
    onSwitchMember: (nextId, ret) => openMemberStatusScreen(nextId, ret),
    onBack: (ret) => {
      showScreen(ret || "screen-hub");
      if (ret === "screen-family") openFamilyScreen();
      else if (ret === "screen-dungeon-select") renderSortiePrepBody();
      else renderHub();
    },
    onOpenEquip: (mid) => {
      invTargetMemberId = mid;
      openEquipOugiModal("all");
    },
  });
}

function openFamilyScreen() {
  showScreen("screen-family");
  renderFamilyTreeScreen({
    state,
    gameData,
    getBeastPortraitPath,
    onSelectMember: (mid) => openMemberStatusScreen(mid, "screen-family"),
  });
  renderUjigamiHonoredRecord();
}

function initAmbientPetals() {
  const canvas = document.getElementById("petal-canvas");
  if (!canvas) return;
  const ctx = canvas.getContext("2d");
  const resize = () => { canvas.width = window.innerWidth; canvas.height = window.innerHeight; };
  resize(); window.addEventListener("resize", resize);
  const petals = Array.from({ length: 34 }, () => ({ x: Math.random() * window.innerWidth, y: Math.random() * window.innerHeight, vx: -0.35 - Math.random() * 0.55, vy: 0.45 + Math.random() * 0.65, r: 3 + Math.random() * 3.2, rot: Math.random() * Math.PI * 2, vr: (Math.random() - 0.5) * 0.04 }));
  const loop = () => {
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    const intensity = window.__petalIntensity || 1.0;
    const activeCount = Math.min(petals.length, Math.round(18 * intensity));
    for (let i = 0; i < activeCount; i++) {
      const p = petals[i];
      p.x += p.vx * (intensity > 1.2 ? 1.25 : 1); p.y += p.vy * (intensity > 1.2 ? 1.15 : 1); p.rot += p.vr;
      if (p.x < -20) p.x = canvas.width + 20;
      if (p.y > canvas.height + 20) { p.y = -20; p.x = Math.random() * canvas.width; }
      ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(p.rot);
      ctx.fillStyle = intensity > 1.2 ? "rgba(226, 134, 152, 0.55)" : "rgba(218, 132, 146, 0.35)";
      ctx.beginPath(); ctx.ellipse(0, 0, p.r * 1.5, p.r * 0.72, 0, 0, Math.PI * 2); ctx.fill(); ctx.restore();
    }
    requestAnimationFrame(loop);
  };
  requestAnimationFrame(loop);
}

if (new URLSearchParams(location.search).get("debug") === "1") {
  window.__slimeStoryDebug = {
    play: (ids, line = 0) => playStoryScenes(ids, null, line),
    close: () => closeStoryScreen(),
    get battle() { return battleEngine; },
    get state() { return state; },
    enterFestival: () => enterDungeon(HYAKKI_DUNGEON),
    enterDungeonById: (id) => { const dg = DUNGEONS.find(d => d.id === id); if (dg) enterDungeon(dg); return Boolean(dg); },
    fightFestivalBoss: () => {
      if (!activeDungeon?.isHyakki) enterDungeon(HYAKKI_DUNGEON);
      handleDungeonEncounter({ patrolId: null, isBoss: true, torchLeft: 8 });
    },
  };
}
init();

// 氏神肖像：像素光環與多色階重繪
startUjigamiArtObserver();
