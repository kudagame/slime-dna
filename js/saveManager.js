// saveManager.js — 《帶著我的DNA前進吧》v0.4.1 多檢查點自動存檔、輪替備份、跨版遷移與匯出匯入
import { APP_VERSION } from "./dataLoader.js?v=0.7.15";
import { computeMemberStats, ensureMemberGrowthFields, createInitialMember } from "./genetics.js?v=0.7.15";
import { ensureMemberV3Fields } from "./gameSystems.js?v=0.7.15";
import { reconcileGuidebooks } from "./guidebooks.js?v=0.7.15";

export const SAVE_SCHEMA_VERSION = 4;
export const SAVE_KEY = "slime_dna_oreshika_save_v3";
export const OLD_SAVE_KEY = "slime_dna_oreshika_save_v2";
export const BACKUPS_KEY = "slime_dna_oreshika_backups_v4";
export const PREDUNGEON_KEY = "slime_dna_oreshika_predungeon_v4";
export const LEGACY_RAW_BACKUP_KEY = "slime_dna_oreshika_legacy_raw_backup";
export const MAX_BACKUPS = 5;

const REASON_LABELS = {
  clan_created: "立族開門",
  month_start: "每月初",
  pre_dungeon: "出陣進迷宮前",
  post_battle: "戰鬥結束後",
  return_manor: "平安回屋敷",
  fusion: "融魂交神後",
  town_invest: "據點投資後",
  heirloom_forge: "打造傳家武具",
  equipment: "整頓裝備行囊",
  manor_rest: "屋敷休養後",
  shortcut_unlock: "開啟捷徑石門",
  succession: "世代傳承後",
  manual: "手動備份",
  imported: "匯入存檔",
};

export function getCheckpointLabel(reason) {
  return REASON_LABELS[reason] || reason || "自動存檔";
}

function formatTimeLabel(date = new Date()) {
  const pad = (n) => String(n).padStart(2, "0");
  return `${date.getFullYear()}/${pad(date.getMonth() + 1)}/${pad(date.getDate())} ${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

function safeClone(obj) {
  try {
    return JSON.parse(JSON.stringify(obj));
  } catch (_) {
    return null;
  }
}

/**
 * 在遷移或解析舊存檔前，先把未動過的原始字串備份到獨立 key，確保絕不覆蓋或遺失玩家既有進度。
 */
export function preserveRawSaveIfNeeded(rawStr, sourceKey = SAVE_KEY) {
  if (!rawStr || typeof rawStr !== "string") return;
  try {
    const existingRaw = localStorage.getItem(LEGACY_RAW_BACKUP_KEY);
    if (existingRaw) {
      try {
        const parsed = JSON.parse(existingRaw);
        if (parsed && parsed.raw === rawStr) return;
      } catch (_) {}
    }
    // 僅在尚未備份、或原始字串屬於較舊 schema (< 4) 或無法解析時保留
    let shouldPreserve = !existingRaw;
    try {
      const obj = JSON.parse(rawStr);
      if (!obj || (obj.saveSchema || 0) < SAVE_SCHEMA_VERSION) shouldPreserve = true;
    } catch (_) {
      shouldPreserve = true;
    }
    if (shouldPreserve) {
      localStorage.setItem(LEGACY_RAW_BACKUP_KEY, JSON.stringify({
        sourceKey,
        preservedAt: new Date().toISOString(),
        preservedAtLabel: formatTimeLabel(),
        raw: rawStr,
      }));
    }
  } catch (err) {
    console.warn("[SaveManager] preserveRawSaveIfNeeded failed:", err);
  }
}

/**
 * 容忍任何舊版（v0.2/v0.3.0/v0.3.2/v0.4.0）、缺欄位或半途狀態的存檔遷移與修復。
 */
export function hydrateAndMigrateState(raw) {
  if (!raw || typeof raw !== "object") return null;
  const s = safeClone(raw);
  if (!s || typeof s !== "object") return null;

  s.saveSchema = SAVE_SCHEMA_VERSION;
  s.version = APP_VERSION;
  s.clanName = (typeof s.clanName === "string" && s.clanName.trim()) ? s.clanName.trim() : "白核一族";

  const yr = Number(s.calendar?.year);
  const mo = Number(s.calendar?.month);
  s.calendar = {
    year: Number.isFinite(yr) && yr >= 1 ? Math.floor(yr) : 1,
    month: Number.isFinite(mo) && mo >= 1 && mo <= 12 ? Math.floor(mo) : 4,
  };

  const gold = Number(s.resources?.gold);
  const soulfire = Number(s.resources?.soulfire);
  s.resources = {
    gold: Number.isFinite(gold) && gold >= 0 ? Math.floor(gold) : 500,
    soulfire: Number.isFinite(soulfire) && soulfire >= 0 ? Math.floor(soulfire) : 300,
  };

  const t = s.town && typeof s.town === "object" ? s.town : {};
  s.town = {
    weapon: Math.max(1, Math.floor(Number(t.weapon) || 1)),
    armor: Math.max(1, Math.floor(Number(t.armor) || 1)),
    item: Math.max(1, Math.floor(Number(t.item) || 1)),
    shrine: Math.max(1, Math.floor(Number(t.shrine) || 1)),
  };

  s.fusionCounts = (s.fusionCounts && typeof s.fusionCounts === "object" && !Array.isArray(s.fusionCounts)) ? s.fusionCounts : {};
  s.inventory = Array.isArray(s.inventory)
    ? s.inventory.filter(x => typeof x === "string" && x.length > 0)
    : ["wp_sw_1", "wp_sw_1", "wp_ar_1", "ar_1", "ac_1", "cs_1", "cs_time_flute", "cs_fever_torch"];
  s.heirlooms = Array.isArray(s.heirlooms) ? s.heirlooms.filter(h => h && typeof h === "object" && h.id) : [];
  s.dungeonShortcuts = (s.dungeonShortcuts && typeof s.dungeonShortcuts === "object" && !Array.isArray(s.dungeonShortcuts)) ? s.dungeonShortcuts : {};
  s.deceasedLineage = Array.isArray(s.deceasedLineage) ? s.deceasedLineage.filter(Boolean) : [];
  // v0.7.0 欄位安全遷移（百鬼祭月份/次數、公主救出、鬼頭/陰陽士解鎖、迷宮討伐統計）
  if (![3, 6, 9, 12].includes(Number(s.festivalMonth))) {
    const m0 = ((Number(s.calendar?.month || 4) + 5 - 1) % 12) + 1;
    s.festivalMonth = [3, 6, 9, 12].reduce((best, c) => Math.abs(c - m0) < Math.abs(best - m0) ? c : best, 9);
  }
  s.festivalClearCount = Number.isFinite(Number(s.festivalClearCount)) ? Math.max(0, Math.floor(Number(s.festivalClearCount))) : 0;
  s.relicsRecovered = Number.isFinite(Number(s.relicsRecovered)) ? Math.max(0, Math.floor(Number(s.relicsRecovered))) : s.festivalClearCount;
  s.princessKidnapped = Boolean(s.princessKidnapped);
  s.princessRescued = Boolean(s.princessRescued);
  s.onmyoshiUnlocked = Boolean(s.onmyoshiUnlocked);
  if (!Array.isArray(s.unlockedJobs)) s.unlockedJobs = ["swordsman", "lancer", "archer"];
  if (s.princessRescued && !s.unlockedJobs.includes("onigashira")) s.unlockedJobs.push("onigashira");
  if (s.onmyoshiUnlocked && !s.unlockedJobs.includes("onmyoshi")) s.unlockedJobs.push("onmyoshi");
  s.kishinKills = (s.kishinKills && typeof s.kishinKills === "object" && !Array.isArray(s.kishinKills)) ? s.kishinKills : {};
  s.totalEnemyKills = Number.isFinite(Number(s.totalEnemyKills)) ? Math.max(0, Math.floor(Number(s.totalEnemyKills))) : 0;
  s.storyChapter = Number.isFinite(Number(s.storyChapter)) ? Math.max(1, Math.floor(Number(s.storyChapter))) : 1;

  s.historyLog = Array.isArray(s.historyLog) ? s.historyLog.filter(x => typeof x === "string").slice(0, 60) : [];

  if (!Array.isArray(s.members) || s.members.length === 0) {
    const fallbackHead = ensureMemberV3Fields(createInitialMember("白露", "style2", true, 0, s.town), 0);
    s.members = [fallbackHead];
  } else {
    s.members = s.members.filter(m => m && typeof m === "object").map((m, i) => {
      try {
        if (typeof m.name !== "string" || !m.name.trim()) m.name = "族人" + (i + 1);
        if (!m.id) m.id = "m_migrated_" + i + "_" + Date.now();
        if (m.alive === undefined) m.alive = true;
        if (!Number.isFinite(Number(m.generation))) m.generation = 1;
        if (!Number.isFinite(Number(m.ageMonths))) m.ageMonths = 2;
        if (!Number.isFinite(Number(m.lifespanMonths)) || m.lifespanMonths < 6) m.lifespanMonths = 22;
        if (!Number.isFinite(Number(m.health))) m.health = 100;
        if (!Number.isFinite(Number(m.loyalty))) m.loyalty = 85;
        ensureMemberGrowthFields(m);
        ensureMemberV3Fields(m, i);
        if (!m.stats || !m.stats.axes || !Number.isFinite(Number(m.stats.maxHp))) {
          const prevHp = Number(m.stats?.hp);
          const prevMp = Number(m.stats?.mp);
          m.stats = computeMemberStats(m, s.town);
          if (Number.isFinite(prevHp) && prevHp > 0) m.stats.hp = Math.min(m.stats.maxHp, prevHp);
          if (Number.isFinite(prevMp) && prevMp >= 0) m.stats.mp = Math.min(m.stats.maxMp, prevMp);
        }
        return m;
      } catch (err) {
        console.warn("[SaveManager] member repair fallback:", err);
        return ensureMemberV3Fields(createInitialMember(m.name || ("族人" + (i + 1)), "style2", i === 0, i, s.town), i);
      }
    });
  }

  // 確保若尚有存活族人，必有一位當主
  const living = s.members.filter(m => m.alive !== false);
  if (living.length > 0 && !living.some(m => m.isHead && m.job !== "onigashira")) {
    const elig = living.find(m => m.job !== "onigashira") || living[0];
    living.forEach(m => { m.isHead = (m === elig); });
  }

  const sc = s.sessionContext && typeof s.sessionContext === "object" ? s.sessionContext : {};
  s.sessionContext = {
    phase: ["hub", "dungeon", "battle"].includes(sc.phase) ? sc.phase : "hub",
    dungeonId: sc.dungeonId || null,
    dungeonName: sc.dungeonName || null,
    savedAt: sc.savedAt || new Date().toISOString(),
    lastReason: sc.lastReason || "month_start",
  };

  reconcileGuidebooks(s, { notify: true });
  return s;
}

export function listBackups() {
  try {
    const raw = localStorage.getItem(BACKUPS_KEY);
    if (!raw) return [];
    const arr = JSON.parse(raw);
    return Array.isArray(arr) ? arr.filter(b => b && b.data) : [];
  } catch (_) {
    return [];
  }
}

export function hasLegacyRawBackup() {
  try {
    return Boolean(localStorage.getItem(LEGACY_RAW_BACKUP_KEY));
  } catch (_) {
    return false;
  }
}

export function getLegacyRawBackupInfo() {
  try {
    const raw = localStorage.getItem(LEGACY_RAW_BACKUP_KEY);
    if (!raw) return null;
    return JSON.parse(raw);
  } catch (_) {
    return null;
  }
}

export function hasAnySave() {
  try {
    if (localStorage.getItem(SAVE_KEY) || localStorage.getItem(OLD_SAVE_KEY) || localStorage.getItem(PREDUNGEON_KEY)) return true;
    if (listBackups().length > 0) return true;
    if (hasLegacyRawBackup()) return true;
  } catch (_) {}
  return false;
}

/**
 * 寫入檢查點存檔並自動輪替備份。
 * @param {object} state
 * @param {string} reason - e.g. "month_start", "pre_dungeon", "post_battle", "return_manor", "fusion", "town_invest", "equipment"
 * @param {object} opts - { phase?: "hub"|"dungeon"|"battle", dungeonId?: string, dungeonName?: string, skipBackup?: boolean, isPreDungeon?: boolean, clearPreDungeon?: boolean }
 */
export function saveCheckpoint(state, reason = "auto", opts = {}) {
  if (!state) return false;
  try {
    const now = new Date();
    state.saveSchema = SAVE_SCHEMA_VERSION;
    state.version = APP_VERSION;
    state.sessionContext = {
      phase: opts.phase || state.sessionContext?.phase || "hub",
      dungeonId: opts.dungeonId !== undefined ? opts.dungeonId : (opts.phase === "hub" ? null : (state.sessionContext?.dungeonId || null)),
      dungeonName: opts.dungeonName !== undefined ? opts.dungeonName : (opts.phase === "hub" ? null : (state.sessionContext?.dungeonName || null)),
      savedAt: now.toISOString(),
      savedAtLabel: formatTimeLabel(now),
      lastReason: reason,
    };

    const json = JSON.stringify(state);
    localStorage.setItem(SAVE_KEY, json);

    if (opts.isPreDungeon) {
      const preSnap = safeClone(state);
      if (preSnap) {
        preSnap.sessionContext = {
          phase: "hub",
          dungeonId: null,
          dungeonName: null,
          savedAt: now.toISOString(),
          savedAtLabel: formatTimeLabel(now),
          lastReason: "pre_dungeon",
        };
        localStorage.setItem(PREDUNGEON_KEY, JSON.stringify(preSnap));
      }
    }
    if (opts.clearPreDungeon) {
      localStorage.removeItem(PREDUNGEON_KEY);
    }

    if (!opts.skipBackup) {
      pushRotatingBackup(state, reason, now);
    }
    return true;
  } catch (err) {
    console.error("[SaveManager] saveCheckpoint failed:", err);
    return false;
  }
}

function pushRotatingBackup(state, reason, now = new Date()) {
  try {
    const backups = listBackups();
    const livingCount = (state.members || []).filter(m => m && m.alive !== false).length;
    const head = (state.members || []).find(m => m && m.alive !== false && m.isHead) || (state.members || [])[0];
    const cleanData = safeClone(state);
    if (!cleanData) return;
    // 備份檔統一標記為可安全載入的 hub 階段，避免讀備份時卡在迷宮半途
    cleanData.sessionContext = {
      ...(cleanData.sessionContext || {}),
      phase: "hub",
      dungeonId: null,
      dungeonName: null,
    };

    const entry = {
      id: "bk_" + now.getTime() + "_" + Math.floor(Math.random() * 1000),
      savedAt: now.toISOString(),
      savedAtLabel: formatTimeLabel(now),
      reason,
      reasonLabel: getCheckpointLabel(reason),
      calendar: { ...(state.calendar || { year: 1, month: 4 }) },
      clanName: state.clanName || "白核一族",
      headName: head?.name || "當主",
      livingCount,
      schemaVersion: SAVE_SCHEMA_VERSION,
      appVersion: APP_VERSION,
      data: cleanData,
    };

    // 若最新一筆備份同月同原因且在 4 秒內，直接更新該筆避免浪費 5 個輪替格
    if (
      backups.length > 0 &&
      backups[0].reason === reason &&
      backups[0].calendar?.year === entry.calendar.year &&
      backups[0].calendar?.month === entry.calendar.month &&
      (now.getTime() - new Date(backups[0].savedAt).getTime()) < 4000
    ) {
      backups[0] = entry;
    } else {
      backups.unshift(entry);
    }

    while (backups.length > MAX_BACKUPS) backups.pop();
    localStorage.setItem(BACKUPS_KEY, JSON.stringify(backups));
  } catch (err) {
    console.warn("[SaveManager] pushRotatingBackup failed (storage quota?):", err);
  }
}

/**
 * 嘗試依序從主存檔 → 進迷宮前快照 → 舊版 key → 輪替備份 → 舊版原始備份載入最佳存檔。
 * 回傳 { state, source, notice } 或 null。
 */
export function loadBestSave() {
  const tryParseAndHydrate = (rawStr, sourceKey) => {
    if (!rawStr) return null;
    preserveRawSaveIfNeeded(rawStr, sourceKey);
    try {
      const parsed = JSON.parse(rawStr);
      return hydrateAndMigrateState(parsed);
    } catch (err) {
      console.warn("[SaveManager] Failed to parse " + sourceKey + ":", err);
      return null;
    }
  };

  // 1. 檢查主存檔
  const rawPrimary = localStorage.getItem(SAVE_KEY);
  const primary = tryParseAndHydrate(rawPrimary, SAVE_KEY);
  if (primary) {
    // 若玩家是在迷宮探索或戰鬥途中重整，自動退回「進迷宮前」的安全存檔，避免卡在半途
    if (primary.sessionContext?.phase === "dungeon" || primary.sessionContext?.phase === "battle") {
      const rawPre = localStorage.getItem(PREDUNGEON_KEY);
      const preState = tryParseAndHydrate(rawPre, PREDUNGEON_KEY);
      if (preState) {
        preState.sessionContext.phase = "hub";
        localStorage.removeItem(PREDUNGEON_KEY);
        localStorage.setItem(SAVE_KEY, JSON.stringify(preState));
        return {
          state: preState,
          source: "pre_dungeon_rollback",
          notice: "偵測到上次於迷宮或戰鬥途中中斷，已安全退回【出陣進迷宮前】的屋敷存檔！",
        };
      }
      // 沒有 pre_dungeon 快照時（例如從 v0.3.2 升級上來），安全重置為屋敷狀態並保留所有族人與資源
      primary.sessionContext.phase = "hub";
      primary.sessionContext.dungeonId = null;
      primary.sessionContext.dungeonName = null;
      localStorage.setItem(SAVE_KEY, JSON.stringify(primary));
      return {
        state: primary,
        source: "primary_recovered",
        notice: "已從舊版存檔安全修復並返回屋敷，所有族人與資源均已保留！",
      };
    }
    return { state: primary, source: "primary", notice: null };
  }

  // 2. 若主存檔損壞或不存在，嘗試 pre-dungeon 快照
  const preFallback = tryParseAndHydrate(localStorage.getItem(PREDUNGEON_KEY), PREDUNGEON_KEY);
  if (preFallback) {
    preFallback.sessionContext.phase = "hub";
    localStorage.setItem(SAVE_KEY, JSON.stringify(preFallback));
    return {
      state: preFallback,
      source: "pre_dungeon_fallback",
      notice: "主存檔異常，已自動還原【出陣進迷宮前】的安全存檔。",
    };
  }

  // 3. 嘗試舊版 v2 key
  const oldV2 = tryParseAndHydrate(localStorage.getItem(OLD_SAVE_KEY), OLD_SAVE_KEY);
  if (oldV2) {
    oldV2.sessionContext.phase = "hub";
    localStorage.setItem(SAVE_KEY, JSON.stringify(oldV2));
    return {
      state: oldV2,
      source: "legacy_v2",
      notice: "已自動遷移舊版存檔至 v" + APP_VERSION + " 格式！",
    };
  }

  // 4. 依序嘗試輪替備份（由新到舊）
  const backups = listBackups();
  for (const bk of backups) {
    const recovered = hydrateAndMigrateState(bk.data);
    if (recovered) {
      recovered.sessionContext.phase = "hub";
      localStorage.setItem(SAVE_KEY, JSON.stringify(recovered));
      return {
        state: recovered,
        source: "backup",
        notice: `主存檔異常，已自動退回備份存檔（${bk.savedAtLabel}・${bk.calendar.year}年${bk.calendar.month}月・${bk.reasonLabel}）。`,
      };
    }
  }

  // 5. 最後嘗試舊版原始備份字串
  const legacyInfo = getLegacyRawBackupInfo();
  if (legacyInfo?.raw) {
    const recovered = tryParseAndHydrate(legacyInfo.raw, LEGACY_RAW_BACKUP_KEY);
    if (recovered) {
      recovered.sessionContext.phase = "hub";
      localStorage.setItem(SAVE_KEY, JSON.stringify(recovered));
      return {
        state: recovered,
        source: "legacy_raw",
        notice: "已從保留的舊版原始存檔成功救回您的一族紀錄！",
      };
    }
  }

  return null;
}

export function restoreBackupById(backupId) {
  const backups = listBackups();
  const target = backups.find(b => b.id === backupId);
  if (!target || !target.data) return null;
  const hydrated = hydrateAndMigrateState(target.data);
  if (!hydrated) return null;
  hydrated.sessionContext.phase = "hub";
  localStorage.removeItem(PREDUNGEON_KEY);
  localStorage.setItem(SAVE_KEY, JSON.stringify(hydrated));
  return { state: hydrated, backup: target };
}

export function restoreLegacyRawBackup() {
  const info = getLegacyRawBackupInfo();
  if (!info?.raw) return null;
  try {
    const parsed = JSON.parse(info.raw);
    const hydrated = hydrateAndMigrateState(parsed);
    if (!hydrated) return null;
    hydrated.sessionContext.phase = "hub";
    localStorage.removeItem(PREDUNGEON_KEY);
    localStorage.setItem(SAVE_KEY, JSON.stringify(hydrated));
    return hydrated;
  } catch (err) {
    console.error("[SaveManager] restoreLegacyRawBackup failed:", err);
    return null;
  }
}

export function exportSavePayload(currentState) {
  const st = currentState || loadBestSave()?.state || null;
  return {
    format: "slime_dna_save_export",
    schemaVersion: SAVE_SCHEMA_VERSION,
    appVersion: APP_VERSION,
    exportedAt: new Date().toISOString(),
    state: st,
    backups: listBackups(),
  };
}

export function importSaveFromJsonText(jsonText, currentState = null) {
  const parsed = JSON.parse(jsonText);
  // 支援匯出包裝檔或純 state JSON
  const candidate = (parsed && parsed.format === "slime_dna_save_export" && parsed.state)
    ? parsed.state
    : parsed;
  const hydrated = hydrateAndMigrateState(candidate);
  if (!hydrated) throw new Error("存檔內容格式不符或已損壞");

  // 匯入前先備份目前進度
  if (currentState) {
    pushRotatingBackup(currentState, "manual", new Date());
  }
  hydrated.sessionContext.phase = "hub";
  localStorage.removeItem(PREDUNGEON_KEY);
  saveCheckpoint(hydrated, "imported", { phase: "hub", clearPreDungeon: true });
  return hydrated;
}

export function clearAllCurrentSaves(keepLegacyRaw = true) {
  localStorage.removeItem(SAVE_KEY);
  localStorage.removeItem(OLD_SAVE_KEY);
  localStorage.removeItem(PREDUNGEON_KEY);
  localStorage.removeItem(BACKUPS_KEY);
  if (!keepLegacyRaw) localStorage.removeItem(LEGACY_RAW_BACKUP_KEY);
}
