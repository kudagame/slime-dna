// guidebooks.js — 職業指南書：取得即永久解鎖，不能裝備
import { JOBS, STARTER_JOB_IDS, getItemById } from "./gameSystems.js?v=0.7.16";

export function isGuidebook(item) {
  return Boolean(item && (item.slot === "guidebook" || item.unlocksJob));
}

export function unlockGuidebook(s, id) {
  const book = getItemById(id, s?.heirlooms || []);
  if (!s || !isGuidebook(book) || !book.unlocksJob || !JOBS[book.unlocksJob]) return null;
  if (!Array.isArray(s.unlockedJobs) || !s.unlockedJobs.length) s.unlockedJobs = [...STARTER_JOB_IDS];
  if (s.unlockedJobs.includes(book.unlocksJob)) return null;
  s.unlockedJobs.push(book.unlocksJob);
  return book.unlocksJob;
}

export function reconcileGuidebooks(s, { notify = false } = {}) {
  const result = { unlocked: [], returned: 0 };
  if (!s || typeof s !== "object") return result;
  if (!Array.isArray(s.inventory)) s.inventory = [];
  const historical = new Set();
  const members = Array.isArray(s.members) ? s.members : [];
  const deceased = Array.isArray(s.deceasedLineage) ? s.deceasedLineage : [];
  const unlock = (id) => {
    const job = unlockGuidebook(s, id);
    if (job) result.unlocked.push(job);
  };
  const scan = (m, isHistorical) => {
    if (!m || !m.equipment || typeof m.equipment !== "object") return;
    for (const slot of Object.keys(m.equipment)) {
      const raw = m.equipment[slot];
      const id = typeof raw === "string" ? raw : raw?.id;
      if (!id || !isGuidebook(getItemById(id, s.heirlooms || []))) continue;
      const key = m.id + ":" + slot + ":" + id;
      if (slot === "guidebook") delete m.equipment[slot];
      else m.equipment[slot] = null;
      unlock(id);
      if (isHistorical && (historical.has(key) || s.inventory.includes(id))) continue;
      historical.add(key);
      s.inventory.push(id);
      result.returned++;
    }
  };
  members.forEach(m => scan(m, false));
  deceased.forEach(m => scan(m, true));
  for (const id of s.inventory) if (typeof id === "string") unlock(id);
  if (notify && result.unlocked.length) {
    const pending = Array.isArray(s.pendingClassNotices) ? s.pendingClassNotices : [];
    s.pendingClassNotices = Array.from(new Set([...pending, ...result.unlocked]));
    if (Array.isArray(s.historyLog)) {
      for (const job of result.unlocked) {
        s.historyLog.unshift("職業指南書已生效：永久解鎖職業【" + JOBS[job].name + "】！");
      }
      s.historyLog = s.historyLog.slice(0, 60);
    }
  }
  return result;
}
