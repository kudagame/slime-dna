// scrollRules.js — 術之卷物：帶回即登記一族術錄；翌月有族人習得後，卷物收入術錄、不再佔行囊
import { SPELLS_CATALOG, getSpellByScrollId, getItemById } from "./gameSystems.js";

export function isScroll(item) {
  return Boolean(item && item.slot === "scroll");
}

export function reqLabel(sp) {
  const dim = sp.reqDim === "xin" ? "心" : "技";
  const el = { fire: "火", water: "水", wind: "風", earth: "土" }[sp.reqEl] || sp.reqEl;
  return dim + el + "≥" + sp.reqVal;
}

function ensure(s) {
  if (!Array.isArray(s.ownedScrolls)) s.ownedScrolls = [];
  if (!Array.isArray(s.inventory)) s.inventory = [];
  if (!s.clanSpellRecord || typeof s.clanSpellRecord !== "object") s.clanSpellRecord = {};
}

function allMembers(s) {
  return [...(Array.isArray(s.members) ? s.members : []), ...(Array.isArray(s.deceasedLineage) ? s.deceasedLineage : [])].filter(Boolean);
}

export function learnersOf(s, spellId) {
  const seen = new Set();
  const out = [];
  for (const m of allMembers(s)) {
    if (Array.isArray(m.learnedSpells) && m.learnedSpells.includes(spellId) && !seen.has(m.id)) {
      seen.add(m.id);
      out.push({ id: m.id, name: m.name, alive: m.alive !== false && !(s.deceasedLineage || []).includes(m) });
    }
  }
  return out;
}

export function spellLearnedByClan(s, sp) {
  return learnersOf(s, sp.id).length > 0;
}

/** 一族是否已取得此卷物（術錄、行囊或已有族人習得） */
export function clanHasScroll(s, scrollId) {
  const sp = getSpellByScrollId(scrollId);
  if (!sp) return false;
  return (s.ownedScrolls || []).includes(scrollId) || (s.inventory || []).includes(scrollId) || spellLearnedByClan(s, sp);
}

function stamp(s) {
  const c = s.calendar || {};
  return { year: c.year ?? null, month: c.month ?? null };
}

function record(s, sp, patch) {
  const rec = s.clanSpellRecord[sp.scrollId] || { scrollId: sp.scrollId, spellId: sp.id, spellName: sp.name };
  Object.assign(rec, patch);
  s.clanSpellRecord[sp.scrollId] = rec;
  return rec;
}

/** 迷宮戰利品入袋：卷物登記術錄；已取得或已習得的重複卷物不再放入行囊。回傳實際放入行囊的 id。 */
export function absorbLoot(s, ids = []) {
  ensure(s);
  const kept = [];
  const notes = [];
  for (const id of ids) {
    const item = getItemById(id, s.heirlooms || []);
    if (!isScroll(item)) { kept.push(id); continue; }
    const sp = getSpellByScrollId(id);
    if (!sp) { kept.push(id); continue; }
    const dup = clanHasScroll(s, id) || kept.includes(id);
    if (!(s.ownedScrolls).includes(id)) s.ownedScrolls.push(id);
    if (dup) {
      notes.push("【" + item.name + "】一族術錄已有記載，重複的卷物不再佔行囊。");
      continue;
    }
    record(s, sp, { obtained: stamp(s) });
    if (spellLearnedByClan(s, sp)) {
      record(s, sp, { archived: true });
      notes.push("【" + sp.name + "】一族已有族人習得，卷物直接收入一族術錄。");
      continue;
    }
    kept.push(id);
  }
  return { kept, notes };
}

/**
 * 舊存檔整理＋每月同步：
 * - 行囊裡的卷物登記進 ownedScrolls（舊版從未登記，導致翌月永遠不會判定習得）
 * - 已有族人習得的卷物移出行囊，記入一族術錄
 * - 重複卷物只留一卷
 */
export function reconcileScrolls(s) {
  const result = { registered: [], archived: [], duplicates: 0 };
  if (!s || typeof s !== "object") return result;
  ensure(s);
  const counts = new Map();
  const next = [];
  for (const id of s.inventory) {
    const item = typeof id === "string" ? getItemById(id, s.heirlooms || []) : id;
    if (!isScroll(item)) { next.push(id); continue; }
    const sid = typeof id === "string" ? id : id.id;
    const sp = getSpellByScrollId(sid);
    if (!sp) { next.push(id); continue; }
    if (!s.ownedScrolls.includes(sid)) { s.ownedScrolls.push(sid); result.registered.push(sid); }
    const n = (counts.get(sid) || 0) + 1;
    counts.set(sid, n);
    if (spellLearnedByClan(s, sp)) {
      const learners = learnersOf(s, sp.id);
      record(s, sp, { archived: true, learners: learners.map(l => l.name) });
      if (n === 1) result.archived.push({ scrollId: sid, name: item.name, spellName: sp.name, learners: learners.map(l => l.name) });
      continue;
    }
    if (n > 1) { result.duplicates++; continue; }
    next.push(id);
  }
  // 已登記但行囊沒有、且已習得的卷物也補記術錄
  for (const sid of s.ownedScrolls) {
    const sp = getSpellByScrollId(sid);
    if (sp && spellLearnedByClan(s, sp) && !s.clanSpellRecord[sid]?.archived) {
      record(s, sp, { archived: true, learners: learnersOf(s, sp.id).map(l => l.name) });
    }
  }
  s.inventory = next;
  return result;
}

/** 月初習得後呼叫：把已習得的卷物收入術錄，回傳本次收入的卷物。 */
export function archiveLearnedScrolls(s, spellReports = []) {
  ensure(s);
  const byScroll = new Map();
  for (const r of spellReports) {
    const sp = SPELLS_CATALOG.find(x => x.id === r.spellId);
    if (!sp) continue;
    if (!byScroll.has(sp.scrollId)) byScroll.set(sp.scrollId, { sp, names: [] });
    byScroll.get(sp.scrollId).names.push(r.memberName);
  }
  const out = [];
  for (const [sid, { sp, names }] of byScroll) {
    const had = s.inventory.includes(sid);
    s.inventory = s.inventory.filter(id => id !== sid);
    if (!s.ownedScrolls.includes(sid)) s.ownedScrolls.push(sid);
    const prev = s.clanSpellRecord[sid] || {};
    const first = !prev.archived;
    record(s, sp, {
      archived: true,
      learners: Array.from(new Set([...(prev.learners || []), ...learnersOf(s, sp.id).map(l => l.name)])),
      learnedAt: first ? stamp(s) : prev.learnedAt,
      firstLearners: first ? names : prev.firstLearners,
    });
    if (first) out.push({ scrollId: sid, spellName: sp.name, names, removed: had });
  }
  return out;
}

/** 行囊中待習得卷物的狀態文字 */
export function pendingScrollStatus(s, scrollId) {
  const sp = getSpellByScrollId(scrollId);
  if (!sp) return "";
  const living = (s.members || []).filter(m => m && m.alive !== false);
  let best = 0;
  for (const m of living) {
    const v = m.stats?.raw?.[sp.reqDim]?.[sp.reqEl] ?? 0;
    if (v > best) best = v;
  }
  if (best >= sp.reqVal) return "待翌月結算：已有族人達標（" + reqLabel(sp) + "），月初自動習得";
  return "尚無族人達標：需要 " + reqLabel(sp) + "（目前最高 " + best + "）";
}
