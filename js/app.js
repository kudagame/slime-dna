// app.js — 《帶著我的DNA前進吧》v0.3.0 和紙繪卷主控（迷宮走圖＋進言併せ＋神殿交神＋戰敗死亡傳承）
import { APP_VERSION, BGM_CATALOG, AudioManager, loadAllGameData, getBeastPortraitPath } from "./dataLoader.js";
import {
  DIMS, ELS, DIM_LABELS, EL_LABELS,
  computeMemberStats, createInitialMember, createOffspring, getAgePhase, getTribeName
} from "./genetics.js";
import { BattleEngine } from "./battleEngine.js";
import { DungeonWalker } from "./dungeonWalker.js";
import {
  JOBS, JOB_LIST, getItemById, getMemberTotalStats,
  createPersonalOugi, ensureMemberV3Fields, getBeastShrineDialogue,
} from "./gameSystems.js";
import {
  applyManorRest, resolvePostBattleHealth, resolvePartyWipe,
  buildDeathLegacyEvent, applyDeathAndSuccession, getHealthStatus,
} from "./defeatDeathModule.js";

const SAVE_KEY = "slime_dna_oreshika_save_v3";
const OLD_SAVE_KEY = "slime_dna_oreshika_save_v2";
const LUNAR_MONTHS = ["睦月", "如月", "彌生", "卯月", "皐月", "水無月", "文月", "葉月", "長月", "神無月", "霜月", "師走"];
const KANJI_NUMS = ["零", "一", "二", "三", "四", "五", "六", "七", "八", "九", "十"];

const DUNGEONS = [
  { id: "d_china", civKey: "china", tier: 1, torchMax: 8, name: "中華・崑崙雲海", civ: "中華神話", seal: "華", bgmTitle: "崑崙雲海", desc: "雲霧繚繞的崑崙仙山與青銅祭壇，古箏笛韻間鎮守著饕餮青銅將。" },
  { id: "d_japan", civKey: "japan", tier: 2, torchMax: 8, name: "日本・櫻嵐神域", civ: "日本神話", seal: "和", bgmTitle: "櫻嵐繪卷", desc: "凋零櫻瓣飛舞的朱紅鳥居古道，十三弦箏疾走中迎戰緋尾妖狐大將。" },
  { id: "d_greece", civKey: "greece", tier: 3, torchMax: 8, name: "希臘・奧林匹斯神殿", civ: "希臘神話", seal: "希", bgmTitle: "奧林匹斯豎琴", desc: "愛琴海日光灑落大理石崩柱，豎琴迴盪處盤踞金羽獅鷲大將。" },
  { id: "d_norse", civKey: "norse", tier: 4, torchMax: 8, name: "北歐・霜原遺跡", civ: "北歐神話", seal: "北", bgmTitle: "霜原戰歌", desc: "盧恩寒霧與極光籠罩的霜原巨石陣，霜鏈魔狼大將正待強者挑戰。" },
  { id: "d_egypt", civKey: "egypt", tier: 5, torchMax: 8, name: "埃及・尼羅冥殿", civ: "埃及神話", seal: "埃", bgmTitle: "尼羅日輪", desc: "金字塔與冥界天秤守護的青金石聖殿，冥殿胡狼大將執杖鎮守。" },
  { id: "d_celtic", civKey: "celtic", tier: 6, torchMax: 8, name: "凱爾特・巨石陣橡林", civ: "凱爾特神話", seal: "凱", bgmTitle: "霜原戰歌", desc: "滿月霧氣與古老橡木環抱的德魯伊巨石聖環，蒼藍靈火在符石間流轉。" },
  { id: "d_india", civKey: "india", tier: 7, torchMax: 8, name: "印度・金塔蓮池", civ: "印度神話", seal: "印", bgmTitle: "神詠共鳴", desc: "金色神塔與浮蓮倒映在星夜聖池之上，梵鐘迴響間湧動著太古神威。" },
  { id: "d_mesoamerica", civKey: "mesoamerica", tier: 8, torchMax: 8, name: "中南美・羽蛇石殿", civ: "中南美神話", seal: "羽", bgmTitle: "尼羅日輪", desc: "叢林雲海之上的階梯金字塔與翠綠羽蛇聖壇，烈日餘暉中迴盪古老鼓聲。" },
];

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
let prologueSceneIdx = 0;
let prologueLineIdx = 0;
let fusionCivFilter = "all";
let selectedBeastId = null;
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
  if (!raw) return null;
  if (!Array.isArray(raw.inventory)) raw.inventory = ["wp_cn_1", "ar_2", "ac_1", "cs_1", "cs_4"];
  if (!Array.isArray(raw.deceasedLineage)) raw.deceasedLineage = [];
  (raw.members || []).forEach((m, i) => ensureMemberV3Fields(m, i));
  return raw;
}

async function init() {
  initAmbientPetals();
  audio.onTrackChange = (key, info, muted) => {
    const lbl = document.getElementById("bgm-track-label");
    const btn = document.getElementById("btn-bgm-toggle");
    if (lbl && info) lbl.textContent = muted ? ("靜音・" + info.title) : info.title;
    if (btn) btn.dataset.trackKey = key;
  };
  bindGlobalEvents();
  try {
    gameData = await loadAllGameData();
    battleEngine = new BattleEngine(document.getElementById("battle-canvas"), gameData, onBattleFinished);
    dungeonWalker = new DungeonWalker(document.getElementById("dungeon-canvas"), {
      onChestOpen: handleDungeonChestOpen,
      onEncounter: handleDungeonEncounter,
      onTorchChange: handleDungeonTorchChange,
      onToast: (msg) => { const el = document.getElementById("dungeon-event-text"); if (el) el.textContent = msg; },
    });
    const saved = localStorage.getItem(SAVE_KEY) || localStorage.getItem(OLD_SAVE_KEY);
    if (saved) document.getElementById("btn-continue-game").classList.remove("hidden");
    renderTitleShowcase();
  } catch (err) {
    console.error("資料載入失敗:", err);
    alert("遊戲資料載入失敗：" + err.message);
  }
}

function showScreen(id) {
  if (id !== "screen-dungeon" && dungeonWalker) dungeonWalker.setPaused(true);
  document.querySelectorAll(".screen").forEach(s => s.classList.remove("active"));
  const el = document.getElementById(id);
  if (el) el.classList.add("active");
  if (id === "screen-title") renderTitleShowcase();
  if (id === "screen-title" || id === "screen-hub" || id === "screen-prologue") audio.playScene("hub");
  else if (id === "screen-fusion") audio.playScene("fusion");
  else if (id === "screen-family") audio.playScene("family");
  else if (id === "screen-dungeon" || id === "screen-battle") {
    if (activeDungeon?.civKey) audio.playScene(activeDungeon.civKey);
    else audio.playScene("battle");
  }
}

function saveState() {
  if (!state) return;
  state.version = APP_VERSION;
  localStorage.setItem(SAVE_KEY, JSON.stringify(state));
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
    document.getElementById("modal-settings").classList.remove("hidden");
  };
  document.getElementById("btn-settings-close").onclick = () => document.getElementById("modal-settings").classList.add("hidden");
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

  document.getElementById("btn-new-game").onclick = () => startPrologue();
  document.getElementById("btn-continue-game").onclick = () => {
    const raw = localStorage.getItem(SAVE_KEY) || localStorage.getItem(OLD_SAVE_KEY);
    if (raw) { state = hydrateState(JSON.parse(raw)); showScreen("screen-hub"); renderHub(); }
  };
  document.getElementById("btn-prologue-skip").onclick = () => showClanCreation();
  document.getElementById("btn-prologue-next").onclick = () => nextPrologueLine();
  document.getElementById("btn-confirm-clan").onclick = () => confirmNewClan();

  document.getElementById("act-dungeon").onclick = () => openDungeonSelect();
  document.getElementById("act-fusion").onclick = () => openFusionScreen();
  document.getElementById("act-town").onclick = () => openTownModal();
  document.getElementById("act-rest").onclick = () => doClanRest();
  document.getElementById("btn-open-family").onclick = () => openFamilyScreen();
  document.getElementById("btn-trigger-demo-lw").onclick = () => advanceMonth();

  document.getElementById("btn-open-equip").onclick = () => openEquipOugiModal("equip");
  document.getElementById("btn-open-ougi").onclick = () => openEquipOugiModal("ougi");
  document.getElementById("btn-equip-ougi-close").onclick = () => {
    document.getElementById("modal-equip-ougi").classList.add("hidden");
    renderHub();
  };
  document.getElementById("tab-equip").onclick = () => { equipModalTab = "equip"; renderEquipOugiModal(); };
  document.getElementById("tab-ougi").onclick = () => { equipModalTab = "ougi"; renderEquipOugiModal(); };

  document.getElementById("btn-fusion-back").onclick = () => { showScreen("screen-hub"); renderHub(); };
  document.getElementById("btn-dungeon-back").onclick = () => { dungeonWalker?.stop(); activeDungeon = null; showScreen("screen-hub"); renderHub(); };
  document.getElementById("btn-family-back").onclick = () => { showScreen("screen-hub"); renderHub(); };
  document.getElementById("btn-town-close").onclick = () => document.getElementById("modal-town").classList.add("hidden");

  document.getElementById("btn-explore-nearest").onclick = () => dungeonWalker?.triggerNearestEncounter(false);
  document.getElementById("btn-explore-boss").onclick = () => dungeonWalker?.triggerNearestEncounter(true);
  document.getElementById("btn-explore-retreat").onclick = () => finishDungeonSafely("全隊平安撤回屋敷，將迷宮收穫全數帶回！");

  document.querySelectorAll(".dpad-btn").forEach(btn => {
    const dx = Number(btn.dataset.dx || 0);
    const dy = Number(btn.dataset.dy || 0);
    const press = (e) => { e.preventDefault(); dungeonWalker?.setDpad(dx, dy); };
    const release = (e) => { e.preventDefault(); dungeonWalker?.setDpad(0, 0); };
    btn.addEventListener("pointerdown", press);
    btn.addEventListener("pointerup", release);
    btn.addEventListener("pointerleave", release);
    btn.addEventListener("pointercancel", release);
  });

  document.getElementById("cmd-attack").onclick = () => battleEngine.playerCommand("attack");
  document.getElementById("cmd-combo").onclick = () => battleEngine.playerCommand("combo_menu");
  document.getElementById("cmd-ougi").onclick = () => battleEngine.playerCommand("ougi");
  document.getElementById("cmd-skill").onclick = () => battleEngine.playerCommand("skill");
  document.getElementById("cmd-guard").onclick = () => battleEngine.playerCommand("guard");
  document.getElementById("cmd-flee").onclick = () => battleEngine.playerCommand("flee");
}

function startPrologue() {
  prologueSceneIdx = 0; prologueLineIdx = 0;
  showScreen("screen-prologue");
  document.getElementById("prologue-dialogue-view").classList.remove("hidden");
  document.getElementById("prologue-create-view").classList.add("hidden");
  renderPrologueLine();
}

function renderPrologueLine() {
  const scenes = gameData.script?.prologue?.scenes || [];
  const sc = scenes[prologueSceneIdx];
  if (!sc) { showClanCreation(); return; }
  const line = sc.lines?.[prologueLineIdx];
  if (!line) { prologueSceneIdx++; prologueLineIdx = 0; renderPrologueLine(); return; }
  document.getElementById("prologue-scene-tag").textContent = sc.title || ("第 " + (prologueSceneIdx + 1) + " 幕");
  const speakerName = line.speaker || "旁白";
  document.getElementById("prologue-speaker").textContent = speakerName;
  document.getElementById("prologue-text").textContent = line.text || "";
  const pWrap = document.getElementById("prologue-portrait-wrap");
  const pImg = document.getElementById("prologue-portrait-img");
  const castPortraits = {
    "小露": "assets/characters/66_shizuku.png",
    "夜冥": "assets/characters/67_yomei.png",
    "白核": "assets/characters/68_shirokaku.png",
    "刻影": "assets/characters/69_kokuei.png",
    "萬華": "assets/characters/70_manka.png",
  };
  if (pWrap && pImg) {
    if (castPortraits[speakerName]) {
      pImg.src = castPortraits[speakerName];
      pImg.alt = speakerName;
      pWrap.classList.remove("hidden");
    } else {
      pWrap.classList.add("hidden");
    }
  }
  document.getElementById("prologue-progress").textContent = "第 " + (prologueSceneIdx + 1) + " 幕・" + (prologueLineIdx + 1) + " / " + sc.lines.length;
}

function nextPrologueLine() {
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
    inventory: ["wp_cn_1", "ar_2", "ac_1", "cs_1", "cs_4"],
    deceasedLineage: [],
    members: [m1, m2, m3],
    historyLog: ["[1年4月] 「" + clanName + "」點燃屋敷燈籠，初代當主「" + headName + "」領悟【" + m1.ougis[0].name + "】，率領族人踏上破咒之旅。"],
  };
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
      `<div class="slime-doll-wrap"><img src="assets/slime_v8_rig/${m.style}/views/front_34/composed_256.png" alt="${m.name}" class="pixel-img title-slime" /><div class="doll-accessory-layer" data-slot="memorial-${m.id}"></div></div></div>`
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

function renderHub() {
  if (!state) return;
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

  const t = state.town;
  document.getElementById("hub-town-summary").textContent = `商${toKanjiNum(t.weapon)}・復${toKanjiNum(t.armor)}・娛${toKanjiNum(t.item)}・宗${toKanjiNum(t.shrine)} ｜ 行囊 ${state.inventory.length} 件`;

  const living = getLivingMembers().slice(0, 4);
  const rosterEl = document.getElementById("hub-roster-list");
  rosterEl.innerHTML = living.map((m, idx) => {
    ensureMemberV3Fields(m, idx);
    const total = getMemberTotalStats(m);
    const remain = Math.max(0, m.lifespanMonths - m.ageMonths);
    const hpPct = Math.round(((m.stats.hp ?? total.maxHp) / total.maxHp) * 100);
    const hVal = Math.max(0, Math.min(100, Math.round(m.health ?? 100)));
    const hStat = getHealthStatus(m);
    const job = JOBS[m.job] || JOBS.swordsman;
    const wp = m.equipment?.weapon ? getItemById(m.equipment.weapon) : null;
    const ar = m.equipment?.armor ? getItemById(m.equipment.armor) : null;
    const imgSrc = `assets/slime_v8_rig/${m.style}/views/front_34/composed_256.png`;
    const wpHtml = wp ? `<img src="${wp.icon}" class="pixel-img mini-eq-icon" title="${wp.name}" />` : "";
    const arHtml = ar ? `<img src="${ar.icon}" class="pixel-img mini-eq-icon" title="${ar.name}" />` : "";
    const ougiHtml = m.ougis?.length ? `<div class="pr-ougi-tag">奧義：${m.ougis[0].name}</div>` : "";
    return `<div class="party-ribbon-card ${hVal < 45 ? "health-warn" : ""}" data-mid="${m.id}">` +
      `<div class="pr-avatar">${m.isHead ? '<span class="pr-head-seal">當主</span>' : ""}<img src="${imgSrc}" alt="${m.name}" class="pixel-img" /><span class="pr-job-seal">${job.name}</span></div>` +
      `<div class="pr-body">` +
        `<div class="pr-top"><strong>${m.name}</strong><span class="pr-meta">第${m.generation}代・${getTribeName(m.style)}・忠${m.loyalty ?? 80}</span></div>` +
        `<div class="pr-bar-row"><span class="pr-bar-k">體</span><div class="pr-bar"><i style="width:${hpPct}%;background:#b82c22"></i></div><span class="pr-bar-v">${m.stats.hp ?? total.maxHp}</span></div>` +
        `<div class="pr-bar-row"><span class="pr-bar-k">健</span><div class="pr-bar"><i style="width:${hVal}%;background:${hVal < 45 ? "#c53a28" : "#2f8f5b"}"></i></div><span class="pr-bar-v">${hVal}</span></div>` +
        `<div class="pr-life-row"><span>殘壽 ${remain}月・${hStat.label}</span><div class="pr-mini-icons">${wpHtml}${arHtml}<button class="pr-row-badge btn-toggle-row" data-mid="${m.id}">${m.row === "front" ? "前列" : "後列"}</button></div></div>` +
        ougiHtml +
      `</div></div>`;
  }).join("");

  rosterEl.querySelectorAll(".btn-toggle-row").forEach(btn => {
    btn.onclick = (e) => {
      e.stopPropagation();
      const m = state.members.find(x => x.id === btn.dataset.mid);
      if (m) { m.row = m.row === "front" ? "back" : "front"; saveState(); renderHub(); }
    };
  });
  document.getElementById("hub-history-log").innerHTML = state.historyLog.slice(0, 7).map(l => `<li>${l}</li>`).join("");
}

function openEquipOugiModal(tab = "equip") {
  equipModalTab = tab;
  const living = getLivingMembers();
  if (!equipSelectedMemberId || !living.some(m => m.id === equipSelectedMemberId)) equipSelectedMemberId = living[0]?.id || null;
  document.getElementById("modal-equip-ougi").classList.remove("hidden");
  renderEquipOugiModal();
}

function renderEquipOugiModal() {
  document.getElementById("tab-equip").classList.toggle("active", equipModalTab === "equip");
  document.getElementById("tab-ougi").classList.toggle("active", equipModalTab === "ougi");
  const body = document.getElementById("equip-ougi-body");
  const living = getLivingMembers();
  if (!living.length) { body.innerHTML = "<p>目前沒有存活族人。</p>"; return; }

  if (equipModalTab === "equip") {
    const member = living.find(m => m.id === equipSelectedMemberId) || living[0];
    equipSelectedMemberId = member.id;
    const total = getMemberTotalStats(member);
    const job = JOBS[member.job] || JOBS.swordsman;
    const slotHtml = ["weapon", "armor", "accessory"].map(slot => {
      const slotName = slot === "weapon" ? "武器" : (slot === "armor" ? "防具" : "飾品");
      const eqItem = member.equipment?.[slot] ? getItemById(member.equipment[slot]) : null;
      const inner = eqItem
        ? `<img src="${eqItem.icon}" class="pixel-img eq-icon" alt="${eqItem.name}" /><strong>${eqItem.name}</strong><button class="btn-wood-sm btn-unequip" data-slot="${slot}">卸下</button>`
        : `<span class="eq-empty">未裝備</span>`;
      return `<div class="eq-slot-card"><span class="eq-slot-label">${slotName}</span>${inner}</div>`;
    }).join("");

    const invHtml = state.inventory.length ? state.inventory.map((itemId, idx) => {
      const it = getItemById(itemId);
      if (!it) return "";
      const jobMismatch = it.slot === "weapon" && it.job && it.job !== member.job;
      const btnLbl = it.slot === "consumable" ? "使用" : (jobMismatch ? ("限" + JOBS[it.job]?.name) : "裝備");
      return `<div class="inv-item-card ${jobMismatch ? "dimmed" : ""}"><img src="${it.icon}" class="pixel-img eq-icon" alt="${it.name}" /><div class="inv-item-meta"><strong>${it.name}</strong><small>${it.desc}</small></div><button class="btn-hanko btn-sm btn-use-inv" data-idx="${idx}" ${jobMismatch ? "disabled" : ""}>${btnLbl}</button></div>`;
    }).join("") : "<p class='empty-hint'>行囊目前空空如也，快去迷宮開啟寶箱與轉盤奪取神兵吧！</p>";

    const pickHtml = living.map(m => `<button class="civ-tab ${m.id === member.id ? "active" : ""}" data-pick="${m.id}">${m.isHead ? "★" : ""}${m.name}（${JOBS[m.job]?.name}）</button>`).join("");
    const jobHtml = JOB_LIST.map(j => `<button class="job-chip ${member.job === j.id ? "active" : ""}" data-job="${j.id}" title="${j.rangeDesc}">${j.name}</button>`).join("");

    body.innerHTML = `<div class="member-pick-row">${pickHtml}</div>` +
      `<div class="eq-member-summary"><div><strong>${member.name}</strong>（第${member.generation}代・${getTribeName(member.style)}・健康 ${member.health ?? 100}・忠誠 ${member.loyalty ?? 80}）` +
      `<div class="eq-stats-line">體 ${total.maxHp} ｜ 攻 ${total.atk} ｜ 防 ${total.def} ｜ 魔 ${total.mag} ｜ 速 ${total.spd}</div>` +
      `<div class="eq-job-picker"><span>職業切換：</span>${jobHtml}</div><small class="job-range-hint">射程：${job.rangeDesc}</small></div></div>` +
      `<div class="eq-slots-row">${slotHtml}</div><h4 class="inv-head">一族行囊（${state.inventory.length} 件實體像素裝備／秘藥）</h4><div class="inv-grid">${invHtml}</div>`;

    body.querySelectorAll("[data-pick]").forEach(b => { b.onclick = () => { equipSelectedMemberId = b.dataset.pick; renderEquipOugiModal(); }; });
    body.querySelectorAll("[data-job]").forEach(b => {
      b.onclick = () => {
        const newJob = b.dataset.job;
        if (member.job !== newJob) {
          if (member.equipment?.weapon) {
            const oldW = getItemById(member.equipment.weapon);
            if (oldW?.job && oldW.job !== newJob) { state.inventory.push(member.equipment.weapon); member.equipment.weapon = null; }
          }
          member.job = newJob; member.row = JOBS[newJob].preferredRow; saveState(); renderEquipOugiModal();
        }
      };
    });
    body.querySelectorAll(".btn-unequip").forEach(b => {
      b.onclick = () => { const sl = b.dataset.slot; if (member.equipment?.[sl]) { state.inventory.push(member.equipment[sl]); member.equipment[sl] = null; saveState(); renderEquipOugiModal(); } };
    });
    body.querySelectorAll(".btn-use-inv").forEach(b => {
      b.onclick = () => {
        const idx = Number(b.dataset.idx);
        const it = getItemById(state.inventory[idx]);
        if (!it) return;
        if (it.slot === "consumable") {
          state.inventory.splice(idx, 1);
          const ef = it.effect || {};
          if (ef.health) member.health = Math.min(100, (member.health ?? 100) + ef.health);
          if (ef.hp) member.stats.hp = Math.min(getMemberTotalStats(member).maxHp, (member.stats.hp ?? 0) + ef.hp);
          if (ef.partyHealth) { for (const m of living) { m.health = Math.min(100, (m.health ?? 100) + ef.partyHealth); m.stats.hp = Math.min(getMemberTotalStats(m).maxHp, (m.stats.hp ?? 0) + (ef.partyHp || 60)); } }
          if (ef.permAtk) member.stats.atk += ef.permAtk;
          if (ef.permMag) member.stats.mag += ef.permMag;
          if (ef.soulFire) state.resources.soulfire += ef.soulFire;
          addLog(`使用【${it.name}】強化了【${member.name}】與一族！`);
        } else {
          state.inventory.splice(idx, 1);
          if (member.equipment?.[it.slot]) state.inventory.push(member.equipment[it.slot]);
          member.equipment[it.slot] = it.id;
        }
        saveState(); renderEquipOugiModal();
      };
    });
  } else {
    const mentors = living.filter(m => m.ougis && m.ougis.length > 0);
    if (!mentors.length) { body.innerHTML = "<p class='empty-hint'>目前尚無族人領悟自創奧義。出戰迷宮取得勝利即可領悟專屬奧義！</p>"; return; }
    const cardsHtml = mentors.map(mt => mt.ougis.map(og => {
      const students = living.filter(s => s.id !== mt.id && !(s.ougis || []).some(x => x.name === og.name));
      const optsHtml = students.map(s => `<option value="${s.id}">${s.name}（第${s.generation}代・${JOBS[s.job]?.name}）</option>`).join("");
      const passCtrl = students.length
        ? `<select class="select-student" data-mid="${mt.id}" data-oname="${og.name}">${optsHtml}</select><button class="btn-hanko btn-sm btn-teach-ougi" data-mid="${mt.id}" data-oname="${og.name}">傳授奧義</button>`
        : `<span class="eq-empty">全體族人皆已習得此奧義</span>`;
      return `<div class="ougi-card"><div><span class="hanko-mini">奧義</span><strong>【${og.name}】</strong><small>創招者：${og.creatorName}（發動耗健康 -${og.healthCost}・技力 ${og.mpCost}）</small></div><div class="ougi-pass-row">${passCtrl}</div></div>`;
    }).join("")).join("");
    body.innerHTML = `<p class="modal-sub">老一代族人可將刻有己名的自創奧義傳授給年輕子代，留名《一族家譜》世代相承！</p><div class="ougi-inherit-list">${cardsHtml}</div>`;
    body.querySelectorAll(".btn-teach-ougi").forEach(btn => {
      btn.onclick = () => {
        const mt = living.find(x => x.id === btn.dataset.mid);
        const og = mt?.ougis?.find(x => x.name === btn.dataset.oname);
        const sel = body.querySelector(`.select-student[data-mid="${btn.dataset.mid}"][data-oname="${btn.dataset.oname}"]`);
        const student = living.find(x => x.id === sel?.value);
        if (!mt || !og || !student) return;
        student.ougis = student.ougis || [];
        student.ougis.push({ ...og, inheritedFrom: mt.name });
        student.loyalty = Math.min(100, (student.loyalty ?? 80) + 8);
        addLog(`【奧義傳承】${mt.name} 將自創奧義【${og.name}】親手傳授給 ${student.name}！`);
        saveState(); renderEquipOugiModal();
      };
    });
  }
}

function advanceMonth() {
  state.calendar.month++;
  if (state.calendar.month > 12) { state.calendar.month = 1; state.calendar.year++; }
  const dyingQueue = [];
  for (const m of getLivingMembers()) {
    m.ageMonths++;
    const phase = getAgePhase(m);
    if (phase.id === "decline") m.health = Math.max(0, (m.health ?? 100) - 24);
    else m.health = Math.min(100, (m.health ?? 100) + 4);
    if (m.ageMonths >= m.lifespanMonths || m.health <= 0) {
      dyingQueue.push({ member: m, causeOfDeath: m.health <= 0 ? "battle_kia" : "lifespan_end" });
    }
  }
  saveState();
  if (dyingQueue.length > 0) queueDeathLegacyEvents(dyingQueue, () => { showScreen("screen-hub"); renderHub(); });
  else { showScreen("screen-hub"); renderHub(); }
}

function queueDeathLegacyEvents(queue, onAllDone) {
  if (!queue.length) { if (onAllDone) onAllDone(); return; }
  const { member, causeOfDeath } = queue.shift();
  const stateProxy = { year: state.calendar.year, month: state.calendar.month, members: state.members, deceasedLineage: state.deceasedLineage, historyLog: state.historyLog };
  const ev = buildDeathLegacyEvent(member, stateProxy, { causeOfDeath });
  const heirOpts = ev.heirCandidates.map(c => `<option value="${c.id}">${c.name}（第${c.generation}代・${c.tribeName}・殘壽 ${c.remainMonths} 月）</option>`).join("");
  const heirBox = ev.requiresHeirSelection ? `<div class="lw-heir-box"><label for="select-lw-heir">託付當主之印予下一代：</label><select id="select-lw-heir">${heirOpts}</select></div>` : "";
  const extinctHtml = ev.clanExtinct ? `<p class="lw-extinct-warn">一族最後的燈火熄滅了……願先代遺影永存於標題繪卷。</p>` : "";

  const modal = document.getElementById("modal-lastwords");
  document.getElementById("lastwords-body").innerHTML =
    `<div class="kokuei-death-guide"><img src="assets/characters/69_kokuei.png" alt="時砂守望者・刻影" class="kokuei-guide-img" /><div class="kokuei-guide-copy"><span class="hanko-mini">時砂司命</span><strong>時砂守望者・刻影</strong><p>「每一粒落下的櫻砂，都將化作下一個後代前行的力量。」</p></div></div>` +
      `<div class="lw-dying-hero"><img src="${ev.dyingSprite.gif4x}" class="pixel-img lw-dying-gif" alt="${ev.memberName} 臨終凋零" />` +
    `<div class="lw-meta-col"><span class="hanko-mini">${ev.causeLabel}</span><h4>${ev.title}</h4><small>第 ${ev.generation} 代・${ev.tribeName}・享年 ${member.ageMonths} 月</small></div></div>` +
    `<p class="lw-quote">「${ev.lastWords}」</p><p class="lw-legacy-line">「${ev.legacyPrompt}」</p>` + heirBox + extinctHtml;
  modal.classList.remove("hidden");

  document.getElementById("btn-lw-close").onclick = () => {
    const chosenHeirId = document.getElementById("select-lw-heir")?.value || null;
    applyDeathAndSuccession(stateProxy, member.id, chosenHeirId, { causeOfDeath });
    state.deceasedLineage = stateProxy.deceasedLineage;
    saveState();
    modal.classList.add("hidden");
    queueDeathLegacyEvents(queue, onAllDone);
  };
}

function openFusionScreen() {
  showScreen("screen-fusion");
  document.getElementById("fusion-soulfire").textContent = state.resources.soulfire;
  if (!selectedBeastId && gameData.beasts.length) selectedBeastId = gameData.beasts[0].id;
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
  return tiers[tierIdx]?.cost ?? beast.fusion?.first_fusion_cost ?? 100;
}

function renderFusionGrid() {
  const list = gameData.beasts.filter(b => fusionCivFilter === "all" || b.civilization?.id === fusionCivFilter);
  if (list.length > 0 && !list.some(b => b.id === selectedBeastId)) {
    selectedBeastId = list[0].id;
    renderFusionDetail();
  }
  const roster = document.getElementById("fusion-beast-grid");
  roster.innerHTML = list.map(b => {
    const cost = getBeastFusionCost(b);
    const civSeal = (b.civilization?.name || "神").slice(0, 1);
    const canAfford = state.resources.soulfire >= cost;
    return `<button class="shrine-roster-row ${selectedBeastId === b.id ? "selected" : ""}" data-bid="${b.id}">` +
      `<span class="sr-num">第${String(b.index).padStart(2, "0")}柱</span><span class="sr-seal">${civSeal}</span><strong class="sr-name">${b.name}</strong>` +
      `<span class="sr-cost ${canAfford ? "" : "short"}">${cost} 奉納</span></button>`;
  }).join("");
  roster.querySelectorAll(".shrine-roster-row").forEach(el => {
    el.onclick = () => { selectedBeastId = el.dataset.bid; renderFusionGrid(); renderFusionDetail(); };
  });
}

function renderFusionDetail() {
  const beast = gameData.beasts.find(b => b.id === selectedBeastId) || gameData.beasts[0];
  if (!beast) return;
  const cost = getBeastFusionCost(beast);
  const canAfford = state.resources.soulfire >= cost;
  const living = getLivingMembers();
  const portrait = getBeastPortraitPath(beast);
  const col = beast.inherited_colors || {};
  const dlg = getBeastShrineDialogue(beast, cost);
  const elColors = { fire: "#b82c22", water: "#2b5c8a", wind: "#366b4c", earth: "#b0842c" };

  const geneCols = DIMS.map(d => {
    const rows = ELS.map(e => {
      const val = beast.genes?.[d]?.[e] ?? 0;
      const pct = Math.min(100, Math.round((val / 22) * 100));
      return `<div class="gene-bar-row"><span>${EL_LABELS[e]}</span><div class="gene-bar-track"><div class="gene-bar-fill" style="width:${pct}%;background:${elColors[e]}"></div></div><span style="width:18px;text-align:right;font-weight:700">${val}</span></div>`;
    }).join("");
    return `<div class="gene-col-box"><h4>${DIM_LABELS[d]}基因</h4>${rows}</div>`;
  }).join("");

  const parentOpts = living.map(m => `<option value="${m.id}">${m.name}（第${m.generation}代・${getTribeName(m.style)}・${JOBS[m.job]?.name}）</option>`).join("");
  const jobOpts = JOB_LIST.map(j => `<option value="${j.id}">${j.name}</option>`).join("");

  document.getElementById("fusion-detail-content").innerHTML =
    `<div class="shrine-altar-stage"><div class="shrine-gold-halo"></div>` +
    `<div class="shrine-altar-badge-row"><span class="hanko-mini">${beast.civilization?.name || "諸界"}・第${String(beast.index).padStart(2, "0")}柱</span><span class="archetype-tag">神格：${dlg.archetypeLabel}</span></div>` +
    `<div class="shrine-altar-portrait-wrap"><img src="${portrait}" alt="${beast.name}" class="shrine-altar-portrait" /><span class="shrine-vname">${beast.name}</span></div>` +
    `<div class="shrine-oracle-box"><div class="oracle-speaker">${beast.name}・神諭</div><p id="shrine-oracle-text" class="oracle-text">${canAfford ? dlg.greet : dlg.insufficient}</p></div></div>` +
    `<div class="dna-swatch-row" style="justify-content:center;margin:8px 0"><span>遺傳核色：</span><i class="dna-dot" style="background:${col.body_primary || "#6EC6FF"}"></i><i class="dna-dot" style="background:${col.accent_glow || "#FFD966"}"></i><i class="dna-dot" style="background:${col.outline_tint || "#1E3A5F"}"></i><span>｜ 喜好供品：${beast.fusion?.preferred_offering || "春芽"}</span></div>` +
    `<div class="gene-scroll-grid">${geneCols}</div>` +
    `<div class="fusion-action-box"><div class="fusion-parent-row"><label for="select-fusion-parent">參與融魂族人：</label><select id="select-fusion-parent">${parentOpts}</select><label for="select-child-job">子代職業：</label><select id="select-child-job">${jobOpts}</select></div>` +
    `<div class="fusion-exec-row"><div class="fusion-cost-note">所需奉納點：<strong>${cost}</strong>（持有 ${state.resources.soulfire}）</div>` +
    `<button id="btn-execute-fusion" class="btn-hanko btn-lg" ${canAfford ? "" : "disabled"}>${canAfford ? "叩拜神龕・執行融魂交神" : "奉納點不足"}</button></div></div>`;

  const execBtn = document.getElementById("btn-execute-fusion");
  if (execBtn && canAfford) execBtn.onclick = () => executeFusion(beast, cost, dlg);
}

function executeFusion(beast, cost, dlg) {
  const parentId = document.getElementById("select-fusion-parent")?.value;
  const childJob = document.getElementById("select-child-job")?.value || "archer";
  const parent = state.members.find(m => m.id === parentId) || getHeadMember();
  const prevCount = state.fusionCounts[beast.id] || 0;
  const child = ensureMemberV3Fields(createOffspring(parent, beast, prevCount, state.town, state.members.length), state.members.length);
  child.parentId = parent.id;
  child.job = childJob;
  child.row = JOBS[childJob]?.preferredRow || "front";
  child.birthMonth = `${state.calendar.year}年${state.calendar.month}月`;

  state.resources.soulfire -= cost;
  state.fusionCounts[beast.id] = prevCount + 1;
  state.members.push(child);
  addLog(`【${parent.name}】於神殿與神獸【${beast.name}】完成融魂交神，誕生第 ${child.generation} 代新嗣【${child.name}】（${JOBS[child.job].name}）！`);
  saveState();

  const modal = document.getElementById("modal-fusion-ceremony");
  const closeBtn = document.getElementById("btn-ceremony-close");
  document.getElementById("ceremony-title").textContent = `融魂交神之儀 — ${parent.name} × ${beast.name}`;
  document.getElementById("ceremony-body").innerHTML =
    `<div class="ceremony-portraits"><img src="assets/slime_v8_rig/${parent.style}/views/front_34/composed_256.png" class="pixel-img" alt="${parent.name}" /><span class="hanko-seal">融魂</span><img src="${getBeastPortraitPath(beast)}" alt="${beast.name}" /></div>` +
    `<p class="ceremony-quote"><strong>${beast.name}：</strong>${dlg.accept}</p>` +
    `<div style="border-top:1px dashed rgba(35,27,21,0.3);width:100%;padding-top:10px"><img src="assets/slime_v8_rig/${child.style}/views/front_34/composed_256.png" class="pixel-img" style="width:78px;height:78px" alt="${child.name}" />` +
    `<h4 style="margin:4px 0">新世代誕生：【${child.name}】（第 ${child.generation} 代・${getTribeName(child.style)}・${JOBS[child.job].name}）</h4>` +
    `<p style="font-size:12.5px;color:var(--ink-mid)">遺傳特徵：${child.traits.join("、")} ｜ 預期壽命：${child.lifespanMonths} 月</p></div>` +
    `<p class="ceremony-quote"><strong>${beast.name}：</strong>${dlg.farewell}</p>`;
  closeBtn.classList.remove("hidden");
  playFusionMistCutscene(parent.name, beast.name, () => modal.classList.remove("hidden"));
  closeBtn.onclick = () => { modal.classList.add("hidden"); advanceMonth(); };
}

function openDungeonSelect() {
  activeDungeon = null;
  dungeonWalker?.stop();
  showScreen("screen-dungeon");
  document.getElementById("dungeon-header-title").textContent = "八大文明神域 — 選擇本月討伐迷宮";
  document.getElementById("dungeon-select-view").classList.remove("hidden");
  document.getElementById("dungeon-explore-view").classList.add("hidden");
  const listEl = document.getElementById("dungeon-select-view");
  listEl.innerHTML = DUNGEONS.map(d =>
    `<div class="dungeon-scroll-card washi-scroll-box"><div><div class="dungeon-card-top"><span class="hanko-seal">${d.seal}</span><span class="dungeon-tier-seal">階位 ${toKanjiNum(d.tier)}</span></div>` +
    `<h3 class="dungeon-card-title">${d.name}</h3><div class="dungeon-card-bgm">♪ 文化主題曲：《${d.bgmTitle}》</div><p class="dungeon-card-desc">${d.desc}</p></div>` +
    `<button class="btn-hanko" data-did="${d.id}">出陣此神域</button></div>`
  ).join("");
  listEl.querySelectorAll("button[data-did]").forEach(btn => {
    btn.onclick = () => { const dg = DUNGEONS.find(x => x.id === btn.dataset.did); if (dg) enterDungeon(dg); };
  });
}

function enterDungeon(dungeon) {
  activeDungeon = dungeon; activePatrolId = null; torchLeft = dungeon.torchMax || 8;
  dungeonRun = { dungeonName: dungeon.name, pendingLoot: [] };
  audio.playScene(dungeon.civKey);
  document.getElementById("dungeon-header-title").textContent = `實地探索 — ${dungeon.name}`;
  document.getElementById("dungeon-civ-badge").textContent = dungeon.civ;
  document.getElementById("dungeon-active-name").textContent = dungeon.name;
  document.getElementById("dungeon-bgm-note").textContent = `♪ 《${dungeon.bgmTitle}》`;
  document.getElementById("dungeon-select-view").classList.add("hidden");
  document.getElementById("dungeon-explore-view").classList.remove("hidden");
  renderPendingLootUI();
  dungeonWalker.start(dungeon, getHeadMember());
}

function handleDungeonTorchChange(left, total, isFever) {
  torchLeft = left;
  document.getElementById("dungeon-depth-label").textContent = isFever ? "🔥 熱火雙倍中" : `餘焰 ${left} / ${total}`;
  document.getElementById("dungeon-fever-badge")?.classList.toggle("hidden", !isFever);
  const segEl = document.getElementById("torch-segments");
  if (segEl) {
    segEl.innerHTML = Array.from({ length: total }, (_, i) => `<div class="torch-seg ${i < left ? (isFever ? "fever" : "lit") : ""}"></div>`).join("");
  }
  if (left <= 0) finishDungeonSafely("本月火把燃盡，全隊平安帶著收穫返回屋敷！");
}

function handleDungeonChestOpen(item) {
  dungeonRun.pendingLoot.push(item.id);
  document.getElementById("dungeon-event-text").textContent = `開啟迷宮寶箱！獲得實體秘寶【${item.name}】（撤回屋敷後入庫）！`;
  renderPendingLootUI();
}

function renderPendingLootUI() {
  const el = document.getElementById("dungeon-pending-loot");
  if (!el) return;
  if (!dungeonRun.pendingLoot.length) {
    el.innerHTML = `<span class="pending-empty">尚未拾獲寶箱秘寶（走近地圖上的金色寶箱即可開啟）</span>`;
    return;
  }
  el.innerHTML = `<span class="pending-label">本次戰利：</span>` + dungeonRun.pendingLoot.map(id => {
    const it = getItemById(id);
    return it ? `<span class="pending-chip"><img src="${it.icon}" class="pixel-img" alt="${it.name}" />${it.name}</span>` : "";
  }).join("");
}

function handleDungeonEncounter({ patrolId, isBoss, isAmbush, isFever, torchLeft: tl }) {
  activePatrolId = patrolId;
  showScreen("screen-battle");
  battleEngine.startBattle({
    party: getLivingMembers().slice(0, 4), dungeon: activeDungeon,
    isBoss, isAmbush, isFever, shrineLevel: state.town.shrine, torchLeft: tl,
  });
}

function finishDungeonSafely(logText) {
  dungeonWalker?.stop();
  if (dungeonRun.pendingLoot.length) {
    state.inventory.push(...dungeonRun.pendingLoot);
    addLog(`${logText}（帶回 ${dungeonRun.pendingLoot.length} 件秘寶裝備）`);
  } else addLog(logText);
  dungeonRun.pendingLoot = [];
  activeDungeon = null;
  saveState();
  advanceMonth();
}

function onBattleFinished({ result, rewards, isBoss, newlyLearnedOugis }) {
  const party = getLivingMembers().slice(0, 4);
  if (result === "defeat") {
    dungeonWalker?.stop();
    const wipeProxy = { money: state.resources.gold, devotion: state.resources.soulfire, members: state.members };
    const report = resolvePartyWipe(wipeProxy, dungeonRun, { party });
    state.resources.gold = wipeProxy.money;
    state.resources.soulfire = wipeProxy.devotion;
    dungeonRun.pendingLoot = [];
    addLog(`【全軍潰敗】在${report.dungeonName}潰敗撤回，遺失 ${report.lostLootCount} 件未帶回戰利品、折損 ${report.moneyLost} 銀兩與 ${report.devotionLost} 奉納點。`);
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
      const dyingQ = (report.fallenMembers || []).map(f => { const m = state.members.find(x => x.id === f.memberId); return m ? { member: m, causeOfDeath: f.causeOfDeath } : null; }).filter(Boolean);
      if (dyingQ.length) queueDeathLegacyEvents(dyingQ, () => advanceMonth());
      else advanceMonth();
    };
    return;
  }

  const postHealth = resolvePostBattleHealth(party);
  if (result === "victory" && rewards) {
    state.resources.gold += rewards.gold;
    state.resources.soulfire += rewards.soulFire;
    if (rewards.bonusItem) dungeonRun.pendingLoot.push(rewards.bonusItem.id);
    if (activePatrolId) dungeonWalker?.markPatrolDefeated(activePatrolId);
    addLog(`於【${activeDungeon.name}】斬首大將，獲得 ${rewards.gold} 銀兩、${rewards.soulFire} 奉納點與【${rewards.bonusItem?.name}】！`);
    for (const nl of (newlyLearnedOugis || [])) addLog(`【奧義開眼】${nl.memberName} 在實戰中領悟自創奧義【${nl.ougiName}】！`);
  }
  saveState();

  const dyingQ = (postHealth.fallenMembers || []).map(f => { const m = state.members.find(x => x.id === f.memberId); return m ? { member: m, causeOfDeath: f.causeOfDeath } : null; }).filter(Boolean);
  const afterDeaths = () => {
    if (isBoss && result === "victory") finishDungeonSafely(`成功討伐【${activeDungeon.name}】迷宮大將軍團，凱旋而歸！`);
    else if (torchLeft <= 0) finishDungeonSafely("本月火把燃盡，全隊平安帶著收穫返回屋敷！");
    else { showScreen("screen-dungeon"); renderPendingLootUI(); dungeonWalker?.setPaused(false); }
  };
  if (dyingQ.length) queueDeathLegacyEvents(dyingQ, afterDeaths);
  else afterDeaths();
}

function openTownModal() {
  const modal = document.getElementById("modal-town");
  const grid = document.getElementById("town-facility-grid");
  grid.innerHTML = TOWN_FACILITIES.map(f => {
    const lv = state.town[f.key]; const cost = 150 * lv; const can = state.resources.gold >= cost;
    return `<div class="town-card"><div><div style="display:flex;align-items:center;gap:8px;margin-bottom:4px"><span class="hanko-mini">${f.seal}</span><h4>${f.name} — 階位 ${toKanjiNum(lv)}</h4></div><p>${f.desc}</p></div>` +
      `<button class="btn-hanko" data-fkey="${f.key}" data-cost="${cost}" ${can ? "" : "disabled"}>${can ? ("投資 " + cost + " 銀兩升級") : ("銀兩不足 (" + cost + ")")}</button></div>`;
  }).join("");
  grid.querySelectorAll("button[data-fkey]").forEach(btn => {
    btn.onclick = () => {
      const k = btn.dataset.fkey; const cost = Number(btn.dataset.cost);
      if (state.resources.gold < cost) return;
      state.resources.gold -= cost; state.town[k]++;
      for (const m of getLivingMembers()) { const prevHp = m.stats.hp; m.stats = computeMemberStats(m.genes, state.town); m.stats.hp = Math.min(m.stats.maxHp, prevHp + 10); }
      addLog(`投入 ${cost} 銀兩振興城下設施，次月正式生效！`);
      saveState(); modal.classList.add("hidden"); advanceMonth();
    };
  });
  modal.classList.remove("hidden");
}

function doClanRest() {
  const living = getLivingMembers();
  const restRes = applyManorRest(living, state.town.item);
  for (const m of living) { const total = getMemberTotalStats(m); m.stats.hp = total.maxHp; m.stats.mp = total.maxMp; }
  addLog(`全族於屋敷休養生息，體力技力全滿、健康度回復 +${restRes.recoveryAmount}！`);
  saveState();
  advanceMonth();
}

function openFamilyScreen() {
  showScreen("screen-family");
  const viewport = document.getElementById("family-tree-container");
  const byGen = new Map();
  for (const m of state.members) { const g = m.generation || 1; if (!byGen.has(g)) byGen.set(g, []); byGen.get(g).push(m); }
  const gens = [...byGen.keys()].sort((a, b) => a - b);
  const colsHtml = gens.map(g => {
    const nodes = byGen.get(g).map(m => {
      const ougiBadge = m.ougis?.length ? `<div class="fam-ougi">奧義：${m.ougis[0].name}${m.ougis[0].inheritedFrom ? ("（承自 " + m.ougis[0].inheritedFrom + "）") : ""}</div>` : "";
      const lifeTxt = m.alive ? `存世・健康 ${m.health ?? 100}` : `歸於時砂（${m.causeOfDeath === "battle_kia" ? "戰死" : "壽終"}）`;
      const beastHtml = m.beastParent ? `<div class="fam-beast">融魂：${m.beastParent}</div>` : "";
      return `<div class="family-node ${m.alive ? "" : "dead"}" data-nid="${m.id}" data-pid="${m.parentId || ""}">` +
        `${m.isHead ? '<span class="hanko-mini" style="position:absolute;top:6px;right:6px">當主</span>' : ""}` +
        `<img src="assets/slime_v8_rig/${m.style}/views/front_34/composed_256.png" class="pixel-img" alt="${m.name}" /><strong>${m.name}</strong>` +
        `<div class="fam-meta">${getTribeName(m.style)}・${JOBS[m.job]?.name || "劍士"}・${m.ageMonths}/${m.lifespanMonths}月</div>` +
        `<div class="fam-meta">${lifeTxt}</div>${beastHtml}${ougiBadge}</div>`;
    }).join("");
    return `<div class="family-gen-col"><div class="family-gen-title">第 ${toKanjiNum(g)} 代</div>${nodes}</div>`;
  }).join("");
  viewport.innerHTML = `<div class="family-canvas-stage" id="family-stage"><svg class="family-lines-svg" id="family-lines-svg"></svg>${colsHtml}</div>`;
  requestAnimationFrame(() => drawFamilyInkLines());
}

function drawFamilyInkLines() {
  const stage = document.getElementById("family-stage");
  const svg = document.getElementById("family-lines-svg");
  if (!stage || !svg) return;
  const sRect = stage.getBoundingClientRect();
  svg.setAttribute("width", String(stage.scrollWidth));
  svg.setAttribute("height", String(stage.scrollHeight));
  const nodes = new Map();
  stage.querySelectorAll(".family-node").forEach(n => nodes.set(n.dataset.nid, n));
  const paths = [];
  stage.querySelectorAll(".family-node").forEach(childEl => {
    const pid = childEl.dataset.pid;
    if (!pid || !nodes.has(pid)) return;
    const pR = nodes.get(pid).getBoundingClientRect();
    const cR = childEl.getBoundingClientRect();
    const x1 = pR.right - sRect.left, y1 = pR.top + pR.height / 2 - sRect.top;
    const x2 = cR.left - sRect.left, y2 = cR.top + cR.height / 2 - sRect.top, mx = (x1 + x2) / 2;
    paths.push(`<path d="M ${x1} ${y1} C ${mx} ${y1}, ${mx} ${y2}, ${x2} ${y2}" fill="none" stroke="#5c4632" stroke-width="2.2" stroke-linecap="round" />`);
  });
  svg.innerHTML = paths.join("");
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

function playFusionMistCutscene(parentName, beastName, onDone) {
  const ov = document.getElementById("cutscene-fusion-mist");
  if (!ov) { if (onDone) onDone(); return; }
  const sub = document.getElementById("fusion-mist-sub");
  if (sub) sub.textContent = `${parentName} 與 ${beastName} 之魂核交融，新的血脈正於花霧中孕育……`;
  ov.classList.remove("hidden", "fading-out"); void ov.offsetWidth; ov.classList.add("active");
  let done = false;
  const finish = () => {
    if (done) return; done = true; ov.onclick = null; ov.classList.add("fading-out");
    setTimeout(() => { ov.classList.add("hidden"); ov.classList.remove("active", "fading-out"); if (onDone) onDone(); }, 300);
  };
  ov.onclick = finish;
  setTimeout(finish, 1650);
}

init();