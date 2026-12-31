// 《帶著我的DNA前進吧》v0.7.27：Google 登入＋雲端存檔
// 沿用艾爾琳之旅 cloud.js 的做法（Firebase Auth Google 登入、iOS 主畫面版改用轉址、Firestore 交易寫入、兩邊都有進度時讓玩家自己選）。
// 訪客：完全照舊，只存這台裝置。登入後：每次存檔也寫到雲端 slimeDnaSaves/{uid}；雲端沒有就上傳本機；兩邊都有就問玩家要留哪一份。
(() => {
"use strict";
const Q = new URLSearchParams(location.search);
const LOCAL = /^(localhost|127\.0\.0\.1)$/.test(location.hostname);
const MOCK = LOCAL && Q.get("cloudmock") === "1";
const SAVE_KEY = "slime_dna_oreshika_save_v3";
const OLD_SAVE_KEY = "slime_dna_oreshika_save_v2";
const PREDUNGEON_KEY = "slime_dna_oreshika_predungeon_v4";
const SYNC_KEY = "slime_dna_cloud_sync_v1";
const DIRTY_KEY = "slime_dna_cloud_dirty_v1";
const BAK_LOCAL = "slime_dna_cloud_bak_local";
const BAK_CLOUD = "slime_dna_cloud_bak_cloud";
const RESET_KEY = "slime_dna_cloud_reset_v1";
const REDIRECT_KEY = "slime_dna_cloud_redirect";
const CFG = {
  apiKey: "AIzaSyBzz0qTCPB8WjIH1EoIrb-SPs9ucrXgIPU",
  authDomain: /\.github\.io$/.test(location.hostname) ? location.hostname : "erinn-journey.firebaseapp.com",
  projectId: "erinn-journey",
  storageBucket: "erinn-journey.firebasestorage.app",
  messagingSenderId: "300449011425",
  appId: "1:300449011425:web:49dd8fbda1c7ab1fa689a0",
};
const st = { fb: null, auth: null, db: null, user: null, ready: false, busy: false, status: "", err: "", signing: false,
  modal: null, applying: false, timer: 0, retry: 0, askedNoLocal: false, mock: MOCK };
window.__slimeCloud = st;

const lsGet = (k) => { try { return localStorage.getItem(k); } catch (_) { return null; } };
const lsSet = (k, v) => { try { localStorage.setItem(k, v); } catch (_) {} };
const lsDel = (k) => { try { localStorage.removeItem(k); } catch (_) {} };
const jGet = (k) => { try { return JSON.parse(lsGet(k) || "null"); } catch (_) { return null; } };
const esc = (s) => String(s == null ? "" : s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
const el = (t, c, h) => { const e = document.createElement(t); if (c) e.className = c; if (h != null) e.innerHTML = h; return e; };
function hashStr(s) { let h1 = 0xdeadbeef, h2 = 0x41c6ce57; for (let i = 0; i < s.length; i++) { const c = s.charCodeAt(i); h1 = Math.imul(h1 ^ c, 2654435761); h2 = Math.imul(h2 ^ c, 1597334677); }
  h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909); h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
  return (h2 >>> 0).toString(16).padStart(8, "0") + (h1 >>> 0).toString(16).padStart(8, "0"); }
const syncRec = (uid) => { const r = jGet(SYNC_KEY) || {}; return r[uid] || null; };
const setSyncRec = (uid, h) => { const r = jGet(SYNC_KEY) || {}; r[uid] = { h, at: Date.now() }; lsSet(SYNC_KEY, JSON.stringify(r)); };
const fmt = (ts) => { const t = typeof ts === "number" ? ts : Date.parse(ts || ""); return t ? new Date(t).toLocaleString("zh-TW", { hour12: false, year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit" }) : "（不明）"; };

function readLocal() {
  let raw = lsGet(SAVE_KEY), key = SAVE_KEY;
  if (!raw) { raw = lsGet(OLD_SAVE_KEY); key = OLD_SAVE_KEY; }
  if (!raw) return null;
  let s = null; try { s = JSON.parse(raw); } catch (_) { return null; }
  if (!s || typeof s !== "object") return null;
  const pre = lsGet(PREDUNGEON_KEY);
  return { raw, key, pre: pre || null, state: s, h: hashStr(raw + "\u0000" + (pre || "")) };
}
function summarize(s) {
  s = s || {};
  const members = Array.isArray(s.members) ? s.members : [];
  const head = members.find((m) => m && m.alive !== false && m.isHead) || members.find((m) => m && m.alive !== false) || members[0];
  const gens = members.map((m) => Number(m && m.generation) || 1);
  const gen = Math.max(Number(head && head.generation) || 1, ...(gens.length ? gens : [1]));
  const savedAt = s.sessionContext && s.sessionContext.savedAt;
  return {
    clan: s.clanName || "白核一族", gen, head: (head && head.name) || "當主",
    living: members.filter((m) => m && m.alive !== false).length,
    year: (s.calendar && s.calendar.year) || 1, month: (s.calendar && s.calendar.month) || 4,
    savedAt: savedAt || null, ts: Date.parse(savedAt || "") || 0,
  };
}
async function enc(str) {
  if (str.length < 200000 || typeof CompressionStream === "undefined") return { enc: "json", data: str };
  try {
    const bs = new Blob([str]).stream().pipeThrough(new CompressionStream("gzip"));
    const u = new Uint8Array(await new Response(bs).arrayBuffer()); let s = "";
    for (let i = 0; i < u.length; i += 0x8000) s += String.fromCharCode.apply(null, u.subarray(i, i + 0x8000));
    return { enc: "gz64", data: btoa(s) };
  } catch (_) { return { enc: "json", data: str }; }
}
async function dec(e, data) {
  if (e === "gz64") { const b = Uint8Array.from(atob(data), (c) => c.charCodeAt(0)); return await new Response(new Blob([b]).stream().pipeThrough(new DecompressionStream("gzip"))).text(); }
  return data;
}
const tmo = (p, ms, w) => Promise.race([p, new Promise((_, j) => setTimeout(() => j(new Error("timeout " + w)), ms))]);

const css = `
#slimeCloudBtn{background:rgba(28,20,16,.72);color:#f4e6c8;border:1px solid rgba(200,155,60,.55);border-radius:6px;padding:5px 9px;font-size:12px;font-family:inherit;cursor:pointer;backdrop-filter:blur(4px);display:inline-flex;align-items:center;gap:5px;max-width:46vw;white-space:nowrap}
#slimeCloudBtn:hover{background:rgba(184,44,34,.88);border-color:#e0b34c;color:#fff}
#slimeCloudBtn .g{width:14px;height:14px;border-radius:50%;background:#fff url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 48 48'%3E%3Cpath fill='%23EA4335' d='M24 9.5c3.5 0 6.6 1.2 9 3.6l6.7-6.7C35.6 2.4 30.2 0 24 0 14.6 0 6.6 5.4 2.7 13.3l7.8 6C12.4 13.7 17.7 9.5 24 9.5z'/%3E%3Cpath fill='%234285F4' d='M46.1 24.5c0-1.6-.1-3.1-.4-4.5H24v9h12.4c-.5 2.9-2.2 5.3-4.6 6.9l7.4 5.7c4.3-4 6.9-9.9 6.9-17.1z'/%3E%3Cpath fill='%23FBBC05' d='M10.5 28.7c-.5-1.4-.8-3-.8-4.7s.3-3.2.8-4.7l-7.8-6C1 16.6 0 20.2 0 24s1 7.4 2.7 10.7l7.8-6z'/%3E%3Cpath fill='%2334A853' d='M24 48c6.5 0 11.9-2.1 15.9-5.8l-7.4-5.7c-2.1 1.4-4.8 2.3-8.5 2.3-6.3 0-11.6-4.2-13.5-10l-7.8 6C6.6 42.6 14.6 48 24 48z'/%3E%3C/svg%3E") center/11px no-repeat;flex:none}
#slimeCloudBtn .nm{max-width:7em;overflow:hidden;text-overflow:ellipsis}
#slimeCloudBtn.hidden{display:none!important}
.slime-cloud-row{display:flex;flex-wrap:wrap;gap:8px;align-items:center;margin-bottom:6px}
.slime-cloud-note{font-size:12.5px;opacity:.9;margin:4px 0 6px}
#slimeCloudModal{position:fixed;inset:0;z-index:3000;background:rgba(8,5,3,.8);display:flex;align-items:center;justify-content:center;padding:12px;font-family:inherit;color:#f4e6c8}
#slimeCloudModal .box{background:#221710;border:2px solid #c89b3c;border-radius:12px;padding:16px 16px 14px;max-width:min(680px,96vw);max-height:92vh;overflow:auto;box-sizing:border-box;box-shadow:0 8px 30px rgba(0,0,0,.6)}
#slimeCloudModal h2{margin:0 0 6px;font-size:19px;color:#ffe9b8}
#slimeCloudModal p{margin:4px 0 10px;font-size:13px;line-height:1.6}
#slimeCloudModal .cards{display:flex;gap:10px;flex-wrap:wrap}
#slimeCloudModal .card{flex:1 1 230px;background:#2e2016;border:1px solid #7a5a2a;border-radius:10px;padding:10px 12px}
#slimeCloudModal .card h3{margin:0 0 6px;font-size:15px;color:#ffe0a0}
#slimeCloudModal .tag{display:inline-block;font-size:11px;background:#3d6b2a;color:#eaffd8;border-radius:8px;padding:1px 7px;margin-left:6px}
#slimeCloudModal table{width:100%;font-size:13px;border-collapse:collapse}
#slimeCloudModal td{padding:2px 0;vertical-align:top}
#slimeCloudModal td:first-child{opacity:.75;width:5.5em}
#slimeCloudModal button{margin-top:8px;width:100%;font:inherit;font-weight:bold;font-size:15px;color:#2a1a08;background:linear-gradient(#ffe7a6,#d6ac54);border:0;border-radius:8px;padding:9px;cursor:pointer}
#slimeCloudModal button.later{background:rgba(255,255,255,.1);color:#f3dfb0;border:1px solid #8c6a33;font-size:13px}
#slimeCloudToast{position:fixed;left:50%;bottom:18px;transform:translateX(-50%);z-index:3100;background:rgba(28,20,16,.92);color:#ffe9b8;border:1px solid #c89b3c;border-radius:8px;padding:8px 14px;font-size:13px;max-width:90vw;pointer-events:none}
`;
const styleEl = el("style"); styleEl.textContent = css; document.head.appendChild(styleEl);

const corner = document.querySelector(".utility-corner");
const btn = el("button", "hidden"); btn.id = "slimeCloudBtn"; btn.type = "button";
if (corner) corner.insertBefore(btn, corner.firstChild); else document.body.appendChild(btn);
btn.addEventListener("click", (e) => { e.stopPropagation(); if (st.user) openSettings(); else signIn(); });

const settingsBody = document.querySelector("#modal-settings .settings-body");
const block = el("div", "settings-block");
block.innerHTML = `<h4>Google 帳號與雲端存檔</h4><p id="slime-cloud-status" class="slime-cloud-note">尚未登入：進度只存在這台裝置。</p>
  <div class="slime-cloud-row"><button type="button" id="btn-cloud-signin" class="btn-wood-sm">用 Google 登入</button><button type="button" id="btn-cloud-signout" class="btn-wood-sm hidden">登出 Google 帳號</button></div>`;
if (settingsBody) settingsBody.insertBefore(block, settingsBody.firstChild);
const statusEl = block.querySelector("#slime-cloud-status");
const signinBtn = block.querySelector("#btn-cloud-signin");
const signoutBtn = block.querySelector("#btn-cloud-signout");
signinBtn.addEventListener("click", () => signIn());
signoutBtn.addEventListener("click", () => doSignOut());
function openSettings() { document.getElementById("btn-help-open")?.click(); }

function toast(msg, ms = 3200) { let t = document.getElementById("slimeCloudToast"); if (!t) { t = el("div"); t.id = "slimeCloudToast"; document.body.appendChild(t); } t.textContent = msg; clearTimeout(toast.t); toast.t = setTimeout(() => t.remove(), ms); }

function drawUI() {
  const u = st.user, onTitle = !!document.getElementById("screen-title")?.classList.contains("active");
  btn.classList.toggle("hidden", !st.fb || !onTitle || !!st.modal);
  if (!u) { btn.innerHTML = `<span class="g"></span>${st.signing ? "登入中…" : "Google 登入"}`; btn.title = st.err || "登入後，一族存檔會存到你的 Google 帳號，換裝置也能接著玩"; }
  else { const nm = u.displayName || (u.email || "玩家").split("@")[0]; btn.innerHTML = `<span class="g"></span><span class="nm">${esc(nm)}</span>`; btn.title = "已登入 Google：" + (st.status || "") + "（點此開啟設定可登出）"; }
  if (!st.fb) { statusEl.textContent = "雲端存檔暫時無法使用（連不上雲端服務），遊戲照常進行，進度存在這台裝置。"; signinBtn.classList.add("hidden"); signoutBtn.classList.add("hidden"); return; }
  if (!u) {
    statusEl.textContent = "尚未登入：進度只存在這台裝置。登入 Google 後，存檔會同步到雲端，換裝置也能接著玩。" + (st.err ? "　⚠ " + st.err : "");
    signinBtn.classList.remove("hidden"); signinBtn.textContent = st.signing ? "登入中…" : "用 Google 登入"; signoutBtn.classList.add("hidden");
  } else {
    statusEl.textContent = `已登入：${u.displayName || u.email || "Google 帳號"}　｜　${st.status || "準備同步"}${st.err ? "　⚠ " + st.err : ""}`;
    signinBtn.classList.add("hidden"); signoutBtn.classList.remove("hidden");
  }
}
setInterval(drawUI, 400);

function modal(html) {
  return new Promise((res) => {
    const m = el("div"); m.id = "slimeCloudModal"; st.modal = m; m.innerHTML = `<div class="box">${html}</div>`;
    for (const t of ["pointerdown", "mousedown", "touchstart", "click", "mouseup", "pointerup", "keydown"]) m.addEventListener(t, (e) => e.stopPropagation());
    for (const b of m.querySelectorAll("button")) b.addEventListener("click", () => { m.remove(); st.modal = null; res(b.dataset.k); });
    document.body.appendChild(m); drawUI();
  });
}
function card(title, sum, other, key) {
  const tag = sum.ts && other.ts && sum.ts > other.ts ? '<span class="tag">較新</span>' : "";
  return `<div class="card"><h3>${title}${tag}</h3><table>
    <tr><td>一族</td><td>${esc(sum.clan)}</td></tr>
    <tr><td>世代</td><td>第 ${sum.gen} 代（當主 ${esc(sum.head)}）</td></tr>
    <tr><td>年月</td><td>${sum.year} 年 ${sum.month} 月・族人 ${sum.living} 名</td></tr>
    <tr><td>最後儲存</td><td>${fmt(sum.savedAt)}</td></tr></table>
    <button data-k="${key}">保留這份存檔</button></div>`;
}
function chooser(local, cloud, why) {
  const a = summarize(local.state), b = cloud.sum && cloud.sum.clan ? cloud.sum : summarize(cloud.state);
  return modal(`<h2>要用哪一份存檔？</h2><p>${why}<br>沒選的那份不會消失：會另外備份在這台裝置。</p>
    <div class="cards">${card("這台裝置的存檔", a, b, "local")}${card("Google 帳號的雲端存檔", b, a, "cloud")}</div>
    <button class="later" data-k="later">先不要，登出（繼續用這台裝置的存檔）</button>`);
}

let backend = null;
function fsBackend() {
  const F = st.fb, ref = () => F.doc(st.db, "slimeDnaSaves", st.user.uid);
  return {
    async read() { const s = await tmo(F.getDoc(ref()), 15000, "read"); return s.exists() ? s.data() : null; },
    async write(doc, expectH, h) {
      return await tmo(F.runTransaction(st.db, async (tx) => {
        const cur = await tx.get(ref()); const ch = cur.exists() ? cur.data().h : null;
        if (expectH !== undefined && ch !== null && ch !== expectH && ch !== h) return { conflict: true };
        tx.set(ref(), Object.assign({}, doc, { at: F.serverTimestamp() })); return { ok: true };
      }), 20000, "write");
    },
    async remove() { if (F.deleteDoc) await F.deleteDoc(ref()); else await F.setDoc(ref(), { v: 0, h: "", ts: 0, enc: "json", data: "null" }); },
  };
}
async function readCloud() {
  const d = await backend.read(); if (!d || typeof d.data !== "string" || d.v === 0) return null;
  const raw = await dec(d.enc, d.data); let s = null; try { s = JSON.parse(raw); } catch (_) { return null; }
  if (!s || typeof s !== "object") return null;
  const pre = d.pre ? await dec(d.preEnc || "json", d.pre) : null;
  return { h: d.h, raw, pre, state: s, sum: d.sum || null };
}
async function writeCloud(local, expectH) {
  const e = await enc(local.raw), sum = summarize(local.state);
  const doc = { v: 1, h: local.h, ts: sum.ts || Date.now(), enc: e.enc, data: e.data,
    sum: { clan: sum.clan, gen: sum.gen, head: sum.head, living: sum.living, year: sum.year, month: sum.month, savedAt: sum.savedAt, ts: sum.ts },
    dev: (navigator.userAgent || "").slice(0, 120) };
  if (local.pre) { const p = await enc(local.pre); doc.preEnc = p.enc; doc.pre = p.data; }
  const r = await backend.write(doc, expectH, local.h);
  if (r && r.conflict) return false;
  setSyncRec(st.user.uid, local.h); return true;
}
function applyCloud(cloud) {
  const old = readLocal();
  st.applying = true;
  if (old) lsSet(BAK_LOCAL, JSON.stringify({ at: new Date().toISOString(), key: old.key, raw: old.raw, pre: old.pre }));
  setSyncRec(st.user.uid, cloud.h);
  lsDel(DIRTY_KEY);
  if (old && old.key === OLD_SAVE_KEY) lsDel(OLD_SAVE_KEY);
  lsSet(SAVE_KEY, cloud.raw);
  if (cloud.pre) lsSet(PREDUNGEON_KEY, cloud.pre); else lsDel(PREDUNGEON_KEY);
  st.status = "載入雲端存檔…"; drawUI();
  try { sessionStorage.setItem("slime_dna_cloud_loaded", "1"); } catch (_) {}
  setTimeout(() => location.reload(), 200);
}
function ok(t) { st.status = t + " " + new Date().toLocaleTimeString("zh-TW", { hour12: false, hour: "2-digit", minute: "2-digit" }); st.retry = 0; drawUI(); }
function later(fn) { clearTimeout(st.rt); const d = Math.min(60000, 5000 * Math.pow(2, st.retry++)); st.rt = setTimeout(() => { if (navigator.onLine) fn(); }, d); }

async function resolveChoice(k, cloud, msg) {
  if (k === "local") {
    const local = readLocal();
    if (cloud) lsSet(BAK_CLOUD, JSON.stringify({ at: new Date().toISOString(), raw: cloud.raw, pre: cloud.pre }));
    if (local) await writeCloud(local, cloud ? cloud.h : undefined);
    lsDel(DIRTY_KEY); ok(msg || "已同步（保留這台的存檔）"); st.ready = true;
  } else if (k === "cloud") { lsDel(DIRTY_KEY); applyCloud(cloud); }
  else { await doSignOut(); }
}

async function reconcile() {
  const u = st.user; if (!u || st.busy || !backend) return; st.busy = true; st.status = "檢查雲端存檔…"; drawUI();
  try {
    if (lsGet(RESET_KEY) === u.uid) {
      lsDel(RESET_KEY); await backend.remove();
      const r = jGet(SYNC_KEY) || {}; delete r[u.uid]; lsSet(SYNC_KEY, JSON.stringify(r)); lsDel(DIRTY_KEY);
      st.ready = true; ok("已清除雲端存檔"); return;
    }
    const local = readLocal(); const cloud = await readCloud(); if (st.user !== u) return;
    if (!cloud) {
      if (local) { await writeCloud(local, undefined); lsDel(DIRTY_KEY); ok("已建立雲端存檔"); }
      else ok("雲端尚無存檔");
    } else if (local && cloud.h === local.h) {
      setSyncRec(u.uid, local.h); lsDel(DIRTY_KEY); ok("已同步");
    } else if (!local) {
      const b = cloud.sum && cloud.sum.clan ? cloud.sum : summarize(cloud.state);
      const k = await modal(`<h2>雲端有你的一族存檔</h2><p>這台裝置還沒有存檔。要從雲端接續【${esc(b.clan)}】第 ${b.gen} 代的進度嗎？<br>最後儲存：${fmt(b.savedAt)}</p>
        <button data-k="cloud">接續雲端存檔</button><button class="later" data-k="fresh">在這台開始新的一族（之後的存檔會覆蓋雲端）</button>`);
      if (k === "cloud") { applyCloud(cloud); return; }
      st.ready = true; ok("在這台開始新進度"); return;
    } else {
      const k = await chooser(local, cloud, "這台裝置和你的 Google 帳號各有一份存檔。");
      await resolveChoice(k, cloud, "已同步（保留這台的存檔）"); if (k === "cloud" || k === "later") return;
    }
    st.ready = true;
    if (lsGet(DIRTY_KEY) === u.uid) schedule(10);
  } catch (e) {
    st.ready = false; st.status = navigator.onLine ? "雲端暫時連不上，稍後重試" : "離線：連線後同步"; console.warn("cloud reconcile", e); later(reconcile);
  } finally { st.busy = false; drawUI(); }
}

function schedule(ms) {
  if (!st.user) return; lsSet(DIRTY_KEY, st.user.uid); clearTimeout(st.timer);
  st.timer = setTimeout(flush, ms == null ? 1500 : ms);
  if (st.ready && !/待同步/.test(st.status)) { st.status = "有新進度，待同步"; drawUI(); }
}
async function flush() {
  const u = st.user; if (!u || lsGet(DIRTY_KEY) !== u.uid) return;
  if (!st.ready) return;
  if (!navigator.onLine && !MOCK) { st.status = "離線：進度先存在這台，連線後同步"; drawUI(); return; }
  if (st.busy) { clearTimeout(st.timer); st.timer = setTimeout(flush, 1500); return; }
  st.busy = true;
  try {
    const local = readLocal(); if (!local) { lsDel(DIRTY_KEY); return; }
    const rec = syncRec(u.uid);
    const okW = await writeCloud(local, rec ? rec.h : undefined);
    if (okW) { ok("已同步"); const now = readLocal(); if (!now || now.h === local.h) lsDel(DIRTY_KEY); else { st.busy = false; schedule(); } }
    else {
      st.busy = false; const cloud = await readCloud();
      if (!cloud) { await writeCloud(readLocal(), undefined); lsDel(DIRTY_KEY); ok("已同步"); }
      else { const k = await chooser(readLocal(), cloud, "雲端存檔在別台裝置更新過，和這台的進度不同。"); await resolveChoice(k, cloud); }
    }
  } catch (e) { st.status = navigator.onLine ? "同步失敗，稍後重試" : "離線：已排隊，連線後同步"; console.warn("cloud flush", e); later(flush); }
  finally { st.busy = false; drawUI(); }
}
st.reconcile = reconcile; st.flush = flush; st.readLocal = readLocal;

// 監看本機存檔寫入：本機存檔流程完全不動，只在寫入後多排一次雲端同步
const _set = Storage.prototype.setItem, _remove = Storage.prototype.removeItem;
Storage.prototype.setItem = function (k, v) {
  const r = _set.apply(this, arguments);
  try { if (this === localStorage && (k === SAVE_KEY || k === PREDUNGEON_KEY) && st.user && !st.applying) schedule(); } catch (_) {}
  return r;
};
Storage.prototype.removeItem = function (k) {
  const r = _remove.apply(this, arguments);
  try {
    if (this === localStorage && st.user && !st.applying) {
      if (k === SAVE_KEY) lsSet(RESET_KEY, st.user.uid);
      else if (k === PREDUNGEON_KEY) schedule();
    }
  } catch (_) {}
  return r;
};
addEventListener("online", () => { st.retry = 0; if (!st.user) return; if (!st.ready) reconcile(); else flush(); });
addEventListener("offline", () => { if (st.user) { st.status = "離線：進度先存在這台，連線後同步"; drawUI(); } });
document.addEventListener("visibilitychange", () => { if (document.visibilityState === "hidden" && st.user && st.ready && lsGet(DIRTY_KEY) === st.user.uid) { clearTimeout(st.timer); flush(); } });
addEventListener("pagehide", () => { if (st.user && st.ready && lsGet(DIRTY_KEY) === st.user.uid) flush(); });

// 「清除存檔重開」：登入中時記下，重新載入後把雲端那份也清掉
// （見下方 removeItem 監看：主存檔被「清除存檔重開」刪掉時記下）

const ua = navigator.userAgent || "";
const inLineApp = /\bLine\//i.test(ua);
const standaloneIOS = () => { const ios = /iP(hone|ad|od)/.test(ua) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
  return ios && (navigator.standalone === true || matchMedia("(display-mode: standalone)").matches || matchMedia("(display-mode: fullscreen)").matches); };
async function signIn() {
  if (!st.fb || st.signing) return;
  st.err = "";
  if (inLineApp && !MOCK) {
    await modal(`<h2>請改用 Chrome 或 Safari 開啟</h2><p>你現在是在 LINE 內建的瀏覽器裡，Google 不允許在這裡登入。<br>請點右上角（或右下角）的「⋯」選單，選擇「以其他瀏覽器開啟」，用 Chrome（Android）或 Safari（iPhone）打開本頁，再按 Google 登入。<br>不登入也沒關係，進度一樣會存在這台裝置。</p><button data-k="ok">知道了</button>`);
    return;
  }
  st.signing = true; drawUI();
  const F = st.fb;
  try {
    if (MOCK) { await mockSignIn(); }
    else {
      const p = new F.GoogleAuthProvider(); p.setCustomParameters({ prompt: "select_account" });
      if (standaloneIOS()) { sessionStorage.setItem(REDIRECT_KEY, "1"); await F.signInWithRedirect(st.auth, p); return; }
      try { await F.signInWithPopup(st.auth, p); }
      catch (e) { if (/popup-blocked|operation-not-supported|web-storage-unsupported/.test(e.code || "")) { sessionStorage.setItem(REDIRECT_KEY, "1"); await F.signInWithRedirect(st.auth, p); return; } throw e; }
    }
  } catch (e) {
    if (!/popup-closed-by-user|cancelled-popup-request/.test(e.code || "")) st.err = "登入失敗：" + (e.code || e.message || e).toString().replace("auth/", "");
    console.warn("signIn", e);
  } finally { st.signing = false; drawUI(); }
}
async function doSignOut() {
  try { if (st.user && st.ready && lsGet(DIRTY_KEY) === st.user.uid && navigator.onLine) await flush(); } catch (_) {}
  st.ready = false; clearTimeout(st.timer);
  try { if (MOCK) mockSignOut(); else await st.fb.signOut(st.auth); } catch (_) {}
  st.user = null; st.status = ""; drawUI();
}
st.signIn = signIn; st.signOut = doSignOut;

function loadScript(src) { return new Promise((r, j) => { const s = document.createElement("script"); s.src = src; s.onload = r; s.onerror = () => j(new Error(src)); document.head.appendChild(s); }); }
function onUser(u) { const prev = st.user; st.user = u || null; st.ready = false; if (u && (!prev || prev.uid !== u.uid)) setTimeout(reconcile, 300); if (!u) st.status = ""; drawUI(); }

// 測試用：只在 localhost 加 ?cloudmock=1 時啟用，用 localStorage 模擬雲端，不連 Firebase
function mockSignIn() { const t = window.__slimeCloudTestUser || { uid: "mock-user-1", name: "測試一族長", email: "test@example.com" }; lsSet("slime_dna_cloudmock_user", JSON.stringify(t)); onUser({ uid: t.uid, displayName: t.name, email: t.email }); return Promise.resolve(); }
function mockSignOut() { lsDel("slime_dna_cloudmock_user"); }
function mockBackend() {
  const key = () => "slime_dna_cloudmock_doc_" + st.user.uid;
  return {
    async read() { return jGet(key()); },
    async write(doc, expectH, h) { const cur = jGet(key()); const ch = cur ? cur.h : null; if (expectH !== undefined && ch !== null && ch !== expectH && ch !== h) return { conflict: true }; lsSet(key(), JSON.stringify(doc)); return { ok: true }; },
    async remove() { lsDel(key()); },
  };
}

async function init() {
  if (MOCK) {
    st.fb = { mock: true }; backend = mockBackend();
    const t = jGet("slime_dna_cloudmock_user"); if (t) onUser({ uid: t.uid, displayName: t.name, email: t.email });
  } else {
    if (!window.__FB) await loadScript("vendor/fb.js");
    const F = window.__FB; st.fb = F;
    const app = F.initializeApp(CFG);
    st.auth = F.initializeAuth(app, { persistence: [F.indexedDBLocalPersistence, F.browserLocalPersistence], popupRedirectResolver: F.browserPopupRedirectResolver });
    st.db = F.getFirestore(app);
    backend = fsBackend();
    F.onAuthStateChanged(st.auth, (u) => onUser(u));
    if (sessionStorage.getItem(REDIRECT_KEY)) {
      sessionStorage.removeItem(REDIRECT_KEY);
      F.getRedirectResult(st.auth).catch((e) => { st.err = "登入沒有完成：" + (e.code || e.message || "").replace("auth/", "") + (standaloneIOS() ? "（可改用 Safari 開啟網址登入）" : ""); drawUI(); console.warn("redirect", e); });
    }
  }
  try { if (sessionStorage.getItem("slime_dna_cloud_loaded")) { sessionStorage.removeItem("slime_dna_cloud_loaded"); toast("已從雲端載入一族存檔，按「續寫前世存檔」接著玩"); } } catch (_) {}
  drawUI();
}
init().catch((e) => { console.warn("cloud init", e); st.fb = null; drawUI(); });
})();
