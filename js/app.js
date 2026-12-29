// app.js — 《帶著我的DNA前進吧》v0.2.0 俺屍2正統和紙繪卷主控流程與五大文明配樂
import { APP_VERSION, BGM_CATALOG, AudioManager, loadAllGameData, getBeastPortraitPath, getBeastThumbPath } from "./dataLoader.js";
import {
  DIMS, ELS, DIM_LABELS, EL_LABELS,
  computeMemberStats, createInitialMember, createOffspring, getAgePhase
} from "./genetics.js";
import { BattleEngine } from "./battleEngine.js";

const SAVE_KEY = "slime_dna_oreshika_save_v2";

const LUNAR_MONTHS = ["睦月", "如月", "彌生", "卯月", "皐月", "水無月", "文月", "葉月", "長月", "神無月", "霜月", "師走"];
const KANJI_NUMS = ["零", "一", "二", "三", "四", "五", "六", "七", "八", "九", "十"];

const DUNGEONS = [
  {
    id: "d_china", civKey: "china", tier: 1,
    name: "中華・崑崙雲海", civ: "中華神話", seal: "華",
    bgmTitle: "崑崙雲海",
    desc: "雲霧繚繞的崑崙仙山與青銅祭壇，古箏笛韻間鎮守著饕餮青銅將。",
  },
  {
    id: "d_japan", civKey: "japan", tier: 2,
    name: "日本・櫻嵐神域", civ: "日本神話", seal: "和",
    bgmTitle: "櫻嵐繪卷",
    desc: "凋零櫻瓣飛舞的朱紅鳥居古道，十三弦箏疾走中迎戰緋尾妖狐大將。",
  },
  {
    id: "d_greece", civKey: "greece", tier: 3,
    name: "希臘・奧林匹斯神殿", civ: "希臘神話", seal: "希",
    bgmTitle: "奧林匹斯豎琴",
    desc: "愛琴海日光灑落大理石崩柱，豎琴迴盪處盤踞金羽獅鷲大將。",
  },
  {
    id: "d_norse", civKey: "norse", tier: 4,
    name: "北歐・霜原遺跡", civ: "北歐神話", seal: "北",
    bgmTitle: "霜原戰歌",
    desc: "盧恩寒霧與極光籠罩的霜原巨石陣，霜鏈魔狼大將正待強者挑戰。",
  },
  {
    id: "d_egypt", civKey: "egypt", tier: 5,
    name: "埃及・尼羅冥殿", civ: "埃及神話", seal: "埃",
    bgmTitle: "尼羅日輪",
    desc: "金字塔與冥界天秤守護的青金石聖殿，冥殿胡狼大將執杖鎮守。",
  },
];

const TOWN_FACILITIES = [
  { key: "weapon", seal: "商", name: "商業・鍛冶武器舖", desc: "每級提升全族基礎攻擊力 +4，解鎖高階兵刃鍛造。" },
  { key: "armor",  seal: "復", name: "復興・織錦防具舖", desc: "每級提升全族基礎防禦力 +3，強化全族體魄。" },
  { key: "item",   seal: "娛", name: "娛樂・百草茶屋",   desc: "休養時額外回復全族健康度與體力，舒緩短命疲勞。" },
  { key: "shrine", seal: "宗", name: "宗教・祈願神樂社", desc: "每級提升戰鬥奉納點 +15% 與戰利品轉盤熱火率。" },
];

let gameData = null;
let audio = new AudioManager();
let battleEngine = null;
let state = null;

let prologueSceneIdx = 0;
let prologueLineIdx = 0;
let fusionCivFilter = "all";
let selectedBeastId = null;
let activeDungeon = null;
let torchLeft = 8;
let dungeonDepth = 1;

function toKanjiNum(n) {
  if (n <= 10) return KANJI_NUMS[n] || String(n);
  return String(n);
}

async function init() {
  initAmbientPetals();
  audio.onTrackChange = (key, info, muted) => {
    const lbl = document.getElementById("bgm-track-label");
    const btn = document.getElementById("btn-bgm-toggle");
    if (lbl && info) {
      lbl.textContent = muted ? `靜音・${info.title}` : info.title;
    }
    if (btn) btn.dataset.trackKey = key;
  };

  bindGlobalEvents();
  try {
    gameData = await loadAllGameData();
    battleEngine = new BattleEngine(document.getElementById("battle-canvas"), gameData, onBattleFinished);
    const saved = localStorage.getItem(SAVE_KEY);
    if (saved) {
      document.getElementById("btn-continue-game").classList.remove("hidden");
    }
  } catch (err) {
    console.error("資料載入失敗:", err);
    alert("遊戲資料載入失敗：" + err.message);
  }
}

function showScreen(id) {
  document.querySelectorAll(".screen").forEach(s => s.classList.remove("active"));
  const el = document.getElementById(id);
  if (el) el.classList.add("active");

  if (id === "screen-title" || id === "screen-hub" || id === "screen-prologue") {
    audio.playScene("hub");
  } else if (id === "screen-fusion") {
    audio.playScene("fusion");
  } else if (id === "screen-family") {
    audio.playScene("family");
  } else if (id === "screen-dungeon" || id === "screen-battle") {
    if (activeDungeon?.civKey) {
      audio.playScene(activeDungeon.civKey);
    } else {
      audio.playScene("battle");
    }
  }
}

function saveState() {
  if (!state) return;
  try { localStorage.setItem(SAVE_KEY, JSON.stringify(state)); } catch (_) {}
}

function addLog(text) {
  if (!state) return;
  const tag = `${state.calendar.year}年${state.calendar.month}月`;
  state.historyLog.unshift(`[${tag}] ${text}`);
  if (state.historyLog.length > 40) state.historyLog.length = 40;
}

function bindGlobalEvents() {
  document.getElementById("btn-bgm-toggle").onclick = () => {
    audio.toggleMute();
  };

  document.getElementById("btn-bgm-next").onclick = () => {
    audio.cycleTrack();
  };

  document.getElementById("btn-help-open").onclick = () => {
    document.getElementById("modal-settings").classList.remove("hidden");
  };
  document.getElementById("btn-settings-close").onclick = () => {
    document.getElementById("modal-settings").classList.add("hidden");
  };
  document.getElementById("range-volume").oninput = (e) => {
    audio.setVolume(e.target.value);
  };
  document.getElementById("btn-reset-save").onclick = () => {
    localStorage.removeItem(SAVE_KEY);
    location.reload();
  };

  // 右上角強制更新鈕（清除 Service Worker / Cache 並強制重載）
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
    url.searchParams.set("force_reload", String(Date.now()));
    location.replace(url.toString());
  };

  // 標題
  document.getElementById("btn-new-game").onclick = () => {
    audio.playScene("hub");
    startPrologue();
  };
  document.getElementById("btn-continue-game").onclick = () => {
    const raw = localStorage.getItem(SAVE_KEY);
    if (!raw) return;
    state = JSON.parse(raw);
    showScreen("screen-hub");
    renderHub();
  };

  // 序章
  document.getElementById("btn-prologue-skip").onclick = showClanCreation;
  document.getElementById("btn-prologue-next").onclick = nextPrologueLine;
  document.getElementById("btn-confirm-clan").onclick = confirmNewClan;

  // 據點五連掛牌指令
  document.getElementById("act-dungeon").onclick = openDungeonSelect;
  document.getElementById("act-fusion").onclick = openFusionScreen;
  document.getElementById("act-town").onclick = openTownModal;
  document.getElementById("act-rest").onclick = doClanRest;
  document.getElementById("btn-open-family").onclick = openFamilyScreen;
  document.getElementById("btn-trigger-demo-lw").onclick = () => {
    addLog("月輪悄然流轉，眾族人又增長一月齡數。");
    advanceMonth();
  };

  // 子畫面返回
  document.getElementById("btn-fusion-back").onclick = () => { showScreen("screen-hub"); renderHub(); };
  document.getElementById("btn-dungeon-back").onclick = () => {
    activeDungeon = null;
    showScreen("screen-hub");
    renderHub();
  };
  document.getElementById("btn-family-back").onclick = () => { showScreen("screen-hub"); renderHub(); };
  document.getElementById("btn-town-close").onclick = () => document.getElementById("modal-town").classList.add("hidden");

  // 迷宮探索
  document.getElementById("btn-explore-step").onclick = exploreDungeonStep;
  document.getElementById("btn-explore-boss").onclick = () => startDungeonBattle(true);
  document.getElementById("btn-explore-retreat").onclick = () => {
    addLog(`自【${activeDungeon?.name || "迷宮"}】平安撤回屋敷，結束本月行程。`);
    activeDungeon = null;
    advanceMonth();
  };

  // 戰鬥指令
  document.getElementById("cmd-attack").onclick = () => battleEngine.playerCommand("attack");
  document.getElementById("cmd-skill").onclick = () => battleEngine.playerCommand("skill");
  document.getElementById("cmd-guard").onclick = () => battleEngine.playerCommand("guard");
  document.getElementById("cmd-ougi").onclick = () => battleEngine.playerCommand("ougi");
  document.getElementById("cmd-flee").onclick = () => battleEngine.playerCommand("flee");
}

// ── 序章劇場 ──
function startPrologue() {
  prologueSceneIdx = 0;
  prologueLineIdx = 0;
  document.getElementById("prologue-dialogue-view").classList.remove("hidden");
  document.getElementById("prologue-create-view").classList.add("hidden");
  showScreen("screen-prologue");
  renderPrologueLine();
}

function renderPrologueLine() {
  const scenes = gameData.script?.prologue?.scenes || [];
  const sc = scenes[prologueSceneIdx];
  if (!sc) { showClanCreation(); return; }
  const line = sc.lines?.[prologueLineIdx];
  if (!line) {
    prologueSceneIdx++;
    prologueLineIdx = 0;
    renderPrologueLine();
    return;
  }
  document.getElementById("prologue-scene-tag").textContent = `第 ${prologueSceneIdx + 1} 幕`;
  document.getElementById("prologue-speaker").textContent = line.speaker || "旁白";
  document.getElementById("prologue-text").textContent = line.text || "";
  document.getElementById("prologue-progress").textContent = `${prologueLineIdx + 1} / ${sc.lines.length}`;
}

function nextPrologueLine() {
  const scenes = gameData.script?.prologue?.scenes || [];
  const sc = scenes[prologueSceneIdx];
  if (!sc) { showClanCreation(); return; }
  prologueLineIdx++;
  if (prologueLineIdx >= sc.lines.length) {
    prologueSceneIdx++;
    prologueLineIdx = 0;
  }
  if (prologueSceneIdx >= scenes.length) showClanCreation();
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
  const initStyle = styleRadio ? styleRadio.value : "style1";
  const altStyle = initStyle === "style1" ? "style2" : "style1";

  const town = { weapon: 1, armor: 1, item: 1, shrine: 1 };
  const m1 = createInitialMember(headName, initStyle, true, 0, town);
  const m2 = createInitialMember("青嵐", altStyle, false, 1, town);
  const m3 = createInitialMember("月澄", initStyle, false, 2, town);
  m3.row = "back";

  state = {
    version: APP_VERSION,
    clanName,
    calendar: { year: 1, month: 4 },
    resources: { gold: 500, soulfire: 280 },
    town,
    fusionCounts: {},
    members: [m1, m2, m3],
    historyLog: [`[1年4月] 「${clanName}」點燃屋敷燈籠，初代當主「${headName}」率領族人踏上破咒之旅。`],
  };

  saveState();
  showScreen("screen-hub");
  renderHub();
}

// ── 據點屋敷渲染 ──
function getLivingMembers() {
  return (state?.members || []).filter(m => m.alive);
}
function getHeadMember() {
  const living = getLivingMembers();
  return living.find(m => m.isHead) || living[0];
}

function renderHub() {
  if (!state) return;
  const mIdx = (state.calendar.month - 1) % 12;
  const report = gameData.script?.monthly_reports?.months?.[mIdx] || { season: "櫻開", season_text: "滿山櫻花盛開，亦已開始飄落。" };

  document.getElementById("hub-era-year").textContent = `櫻曆${toKanjiNum(state.calendar.year)}年`;
  document.getElementById("hub-lunar-month").textContent = LUNAR_MONTHS[mIdx] || "卯月";
  document.getElementById("hub-date-label").textContent = `第 ${state.calendar.year} 年 ${state.calendar.month} 月`;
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
  document.getElementById("hub-shizuku-line").textContent = rawLine
    .replaceAll("{head}", head?.name || "當主")
    .replaceAll("{clan}", state.clanName);

  const t = state.town;
  document.getElementById("hub-town-summary").textContent =
    `商${toKanjiNum(t.weapon)}・復${toKanjiNum(t.armor)}・娛${toKanjiNum(t.item)}・宗${toKanjiNum(t.shrine)}`;

  // 底部《俺屍2》經典橫向小隊列
  const living = getLivingMembers().slice(0, 4);
  const rosterEl = document.getElementById("hub-roster-list");
  rosterEl.innerHTML = living.map(m => {
    const remain = Math.max(0, m.lifespanMonths - m.ageMonths);
    const hpPct = Math.round(((m.stats.hp ?? m.stats.maxHp) / m.stats.maxHp) * 100);
    const mpPct = Math.round(((m.stats.mp ?? m.stats.maxMp) / m.stats.maxMp) * 100);
    const imgSrc = `assets/slime_v8_rig/${m.style}/views/front_34/composed_256.png`;
    return `
      <div class="party-ribbon-card" data-mid="${m.id}" title="點按切換前陣／後陣">
        <div class="pr-avatar">
          ${m.isHead ? '<span class="pr-head-seal">當主</span>' : ""}
          <img src="${imgSrc}" alt="${m.name}" class="pixel-img" />
        </div>
        <div class="pr-body">
          <div class="pr-top">
            <strong>${m.name}</strong>
            <span class="pr-meta">第${m.generation}代・${m.ageMonths}月</span>
          </div>
          <div class="pr-bar-row">
            <span class="pr-bar-k">體</span>
            <div class="pr-bar"><i style="width:${hpPct}%;background:#b82c22"></i></div>
            <span class="pr-bar-v">${m.stats.hp ?? m.stats.maxHp}</span>
          </div>
          <div class="pr-bar-row">
            <span class="pr-bar-k">技</span>
            <div class="pr-bar"><i style="width:${mpPct}%;background:#2b5c8a"></i></div>
            <span class="pr-bar-v">${m.stats.mp ?? m.stats.maxMp}</span>
          </div>
          <div class="pr-life-row">
            <span>殘壽 ${remain} 月</span>
            <span class="pr-row-badge">${m.row === "front" ? "前陣" : "後陣"}</span>
          </div>
        </div>
      </div>
    `;
  }).join("");

  rosterEl.querySelectorAll(".party-ribbon-card").forEach(card => {
    card.onclick = () => {
      const m = state.members.find(x => x.id === card.dataset.mid);
      if (m) {
        m.row = m.row === "front" ? "back" : "front";
        saveState();
        renderHub();
      }
    };
  });

  document.getElementById("hub-history-log").innerHTML =
    state.historyLog.slice(0, 6).map(l => `<li>${l}</li>`).join("");
}

// ── 月末推進、衰老、臨終遺言與當主繼承 ──
function advanceMonth() {
  state.calendar.month++;
  if (state.calendar.month > 12) {
    state.calendar.month = 1;
    state.calendar.year++;
  }

  const dyingQueue = [];
  for (const m of getLivingMembers()) {
    m.ageMonths++;
    const phase = getAgePhase(m);
    if (phase.id === "decline") {
      m.health = Math.max(0, m.health - 22);
    } else {
      m.health = Math.min(100, m.health + 5);
    }
    const nextStats = computeMemberStats(m, state.town);
    m.stats = nextStats;
    m.stats.hp = Math.min(nextStats.maxHp, (m.stats.hp ?? nextStats.maxHp) + Math.round(nextStats.maxHp * 0.35));
    m.stats.mp = Math.min(nextStats.maxMp, (m.stats.mp ?? nextStats.maxMp) + Math.round(nextStats.maxMp * 0.45));

    if (m.ageMonths >= m.lifespanMonths || m.health <= 0) {
      m.alive = false;
      m.deathMonth = `${state.calendar.year}年${state.calendar.month}月`;
      dyingQueue.push(m);
    }
  }

  saveState();
  showScreen("screen-hub");
  renderHub();

  if (dyingQueue.length > 0) {
    triggerLastWords(dyingQueue[0]);
  }
}

function triggerLastWords(member) {
  const entries = gameData.script?.last_words?.entries || [];
  const matched = entries.filter(e => e.category === member.personality);
  const pool = matched.length ? matched : entries;
  const pick = pool[Math.floor(Math.random() * pool.length)] || { text: "把我的核紋帶去下一代吧。" };

  let successorNote = "";
  if (member.isHead) {
    member.isHead = false;
    const living = getLivingMembers();
    if (living.length > 0) {
      living[0].isHead = true;
      successorNote = `當主之印已由【${living[0].name}】正式繼承！`;
      addLog(`當主「${member.name}」安詳歸於時砂（享年 ${member.ageMonths} 月），由「${living[0].name}」繼任當主。`);
    } else {
      const reborn = createInitialMember("白芽", "style2", true, 0, state.town);
      reborn.generation = member.generation + 1;
      state.members.push(reborn);
      successorNote = `屋敷餘核凝結出遺腹繼承者【${reborn.name}】，一族血脈得以延續。`;
      addLog(`「${member.name}」歸於時砂，遺核凝結出新當主「${reborn.name}」。`);
    }
  } else {
    addLog(`族人「${member.name}」歸於時砂（享年 ${member.ageMonths} 月）。`);
  }

  const imgSrc = `assets/slime_v8_rig/${member.style}/views/front_34/composed_256.png`;
  document.getElementById("lastwords-body").innerHTML = `
    <div style="text-align:center">
      <img src="${imgSrc}" class="pixel-img" style="width:84px;height:84px;margin-bottom:8px" alt="${member.name}" />
      <h3>${member.name}（第 ${member.generation} 代・享年 ${member.ageMonths} 月）</h3>
    </div>
    <p class="ceremony-quote">「${pick.text}」</p>
    ${successorNote ? `<p style="font-weight:800;color:var(--vermilion-dark);margin-top:8px">${successorNote}</p>` : ""}
  `;
  document.getElementById("modal-lastwords").classList.remove("hidden");
  document.getElementById("btn-lw-close").onclick = () => {
    document.getElementById("modal-lastwords").classList.add("hidden");
    saveState();
    renderHub();
  };
}

// ── 神獸融魂（交神神龕） ──
function openFusionScreen() {
  showScreen("screen-fusion");
  document.getElementById("fusion-soulfire").textContent = state.resources.soulfire;
  if (!selectedBeastId && gameData.beasts.length) {
    selectedBeastId = gameData.beasts[0].id;
  }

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
  const grid = document.getElementById("fusion-beast-grid");
  grid.innerHTML = list.map(b => {
    const cost = getBeastFusionCost(b);
    const thumb = getBeastThumbPath(b);
    return `
      <div class="beast-cell ${selectedBeastId === b.id ? "selected" : ""}" data-bid="${b.id}">
        <img src="${thumb}" alt="${b.name}" loading="lazy" />
        <div class="beast-cell-name">#${String(b.index).padStart(2, "0")} ${b.name}</div>
        <div class="beast-cell-cost">${cost} 奉納</div>
      </div>
    `;
  }).join("");

  grid.querySelectorAll(".beast-cell").forEach(el => {
    el.onclick = () => {
      selectedBeastId = el.dataset.bid;
      renderFusionGrid();
      renderFusionDetail();
    };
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

  const elColors = { fire: "#b82c22", water: "#2b5c8a", wind: "#366b4c", earth: "#b0842c" };
  const geneCols = DIMS.map(d => `
    <div class="gene-col-box">
      <h4>${DIM_LABELS[d]}基因</h4>
      ${ELS.map(e => {
        const val = beast.genes?.[d]?.[e] ?? 0;
        const pct = Math.min(100, Math.round((val / 22) * 100));
        return `
          <div class="gene-bar-row">
            <span>${EL_LABELS[e]}</span>
            <div class="gene-bar-track"><div class="gene-bar-fill" style="width:${pct}%;background:${elColors[e]}"></div></div>
            <span style="width:18px;text-align:right;font-weight:700">${val}</span>
          </div>
        `;
      }).join("")}
    </div>
  `).join("");

  const detailEl = document.getElementById("fusion-detail-content");
  detailEl.innerHTML = `
    <div class="shrine-top-hero">
      <div class="shrine-portrait-frame">
        <img src="${portrait}" alt="${beast.name}" />
        <span class="shrine-vname">${beast.name}</span>
      </div>
      <div class="shrine-meta">
        <span class="hanko-mini">${beast.civilization?.name || "神話"}・第${String(beast.index).padStart(2, "0")}柱</span>
        <h3>${beast.name}</h3>
        <p class="shrine-lore">${beast.primary_attribute?.description || beast.unlock?.description || ""}</p>
        <div class="dna-swatch-row">
          <span>遺傳核色：</span>
          <i class="dna-dot" style="background:${col.body_primary || "#6EC6FF"}"></i>
          <i class="dna-dot" style="background:${col.accent_glow || "#FFD966"}"></i>
          <i class="dna-dot" style="background:${col.outline_tint || "#1E3A5F"}"></i>
          <span>｜ 喜好供品：${beast.fusion?.preferred_offering || "春芽"}</span>
        </div>
      </div>
    </div>

    <div class="gene-scroll-grid">${geneCols}</div>

    <div class="fusion-action-box">
      <div class="fusion-parent-row">
        <label for="select-fusion-parent">參與融魂族人：</label>
        <select id="select-fusion-parent">
          ${living.map(m => `<option value="${m.id}">${m.name}（第${m.generation}代・${m.ageMonths}月齡・${m.style === "style1" ? "粗輪廓" : "無邊線"}）</option>`).join("")}
        </select>
      </div>
      <div class="fusion-exec-row">
        <div class="fusion-cost-note">
          所需奉納點：<strong>${cost}</strong>（持有 ${state.resources.soulfire}）
        </div>
        <button id="btn-execute-fusion" class="btn-hanko btn-lg" ${canAfford ? "" : "disabled"}>
          ${canAfford ? "執行融魂交神（耗 1 月）" : "奉納點不足"}
        </button>
      </div>
    </div>
  `;

  const execBtn = document.getElementById("btn-execute-fusion");
  if (execBtn && canAfford) {
    execBtn.onclick = () => executeFusion(beast, cost);
  }
}

function executeFusion(beast, cost) {
  const parentId = document.getElementById("select-fusion-parent")?.value;
  const parent = state.members.find(m => m.id === parentId) || getHeadMember();
  const prevCount = state.fusionCounts[beast.id] || 0;
  const child = createOffspring(parent, beast, prevCount, state.town, state.members.length);
  child.parentId = parent.id;
  child.birthMonth = `${state.calendar.year}年${state.calendar.month}月`;

  state.resources.soulfire -= cost;
  state.fusionCounts[beast.id] = prevCount + 1;
  state.members.push(child);
  addLog(`【${parent.name}】與神獸【${beast.name}】完成融魂交神，誕生第 ${child.generation} 代新嗣【${child.name}】！`);
  saveState();

  const tones = gameData.script?.fusion_ritual?.tones || {};
  const toneKeys = Object.keys(tones);
  const pickedToneKey = toneKeys[(beast.index || 1) % Math.max(1, toneKeys.length)];
  const stageKey = prevCount === 0 ? "first" : (prevCount < 3 ? "familiar" : "close");
  const stageObj = tones[pickedToneKey]?.stages?.[stageKey];
  const beforeTxt = (stageObj?.before?.[0]?.text || "讓吾見識汝一族的微光。").replaceAll("{trait}", child.traits[0]);
  const birthTxt = (stageObj?.birth?.[0]?.text || "願這孩子繼承吾之血脈。").replaceAll("{trait}", child.traits[0]);

  const modal = document.getElementById("modal-fusion-ceremony");
  const closeBtn = document.getElementById("btn-ceremony-close");
  document.getElementById("ceremony-title").textContent = `融魂交神之儀 — ${parent.name} × ${beast.name}`;
  document.getElementById("ceremony-body").innerHTML = `
    <div class="ceremony-portraits">
      <img src="assets/slime_v8_rig/${parent.style}/views/front_34/composed_256.png" class="pixel-img" alt="${parent.name}" />
      <span class="hanko-seal">融魂</span>
      <img src="${getBeastPortraitPath(beast)}" alt="${beast.name}" />
    </div>
    <p class="ceremony-quote"><strong>${beast.name}：</strong>「${beforeTxt}」</p>
    <div style="border-top:1px dashed rgba(35,27,21,0.3);width:100%;padding-top:10px">
      <img src="assets/slime_v8_rig/${child.style}/views/front_34/composed_256.png" class="pixel-img" style="width:76px;height:76px" alt="${child.name}" />
      <h4 style="margin:4px 0">新世代誕生：【${child.name}】（第 ${child.generation} 代・${child.style === "style1" ? "風格1 粗輪廓" : "風格2 無邊線"}）</h4>
      <p style="font-size:12.5px;color:var(--ink-mid)">遺傳特徵：${child.traits.join("、")} ｜ 預期壽命：${child.lifespanMonths} 月</p>
    </div>
    <p class="ceremony-quote"><strong>${beast.name}：</strong>「${birthTxt}」</p>
  `;
  closeBtn.classList.remove("hidden");
  modal.classList.remove("hidden");
  closeBtn.onclick = () => {
    modal.classList.add("hidden");
    advanceMonth();
  };
}

// ── 五大文明迷宮選擇與火把探索 ──
function openDungeonSelect() {
  activeDungeon = null;
  showScreen("screen-dungeon");
  document.getElementById("dungeon-header-title").textContent = "五大文明神域 — 選擇本月討伐迷宮";
  document.getElementById("dungeon-select-view").classList.remove("hidden");
  document.getElementById("dungeon-explore-view").classList.add("hidden");

  const listEl = document.getElementById("dungeon-select-view");
  listEl.innerHTML = DUNGEONS.map(d => `
    <div class="dungeon-scroll-card washi-scroll-box">
      <div>
        <div class="dungeon-card-top">
          <span class="hanko-seal">${d.seal}</span>
          <span class="dungeon-tier-seal">階位 ${toKanjiNum(d.tier)}</span>
        </div>
        <h3 class="dungeon-card-title">${d.name}</h3>
        <div class="dungeon-card-bgm">♪ 文化主題曲：《${d.bgmTitle}》</div>
        <p class="dungeon-card-desc">${d.desc}</p>
      </div>
      <button class="btn-hanko" data-did="${d.id}">出陣此神域</button>
    </div>
  `).join("");

  listEl.querySelectorAll("button[data-did]").forEach(btn => {
    btn.onclick = () => {
      const dg = DUNGEONS.find(x => x.id === btn.dataset.did);
      if (dg) enterDungeon(dg);
    };
  });
}

function enterDungeon(dungeon) {
  activeDungeon = dungeon;
  torchLeft = 8;
  dungeonDepth = 1;
  // 自動切換該文明專屬原創配樂！
  audio.playScene(dungeon.civKey);

  document.getElementById("dungeon-header-title").textContent = `討伐中 — ${dungeon.name}`;
  document.getElementById("dungeon-civ-badge").textContent = dungeon.civ;
  document.getElementById("dungeon-active-name").textContent = dungeon.name;
  document.getElementById("dungeon-bgm-note").textContent = `♪ 現正奏響：《${dungeon.bgmTitle}》`;
  document.getElementById("dungeon-select-view").classList.add("hidden");
  document.getElementById("dungeon-explore-view").classList.remove("hidden");
  updateDungeonUI(`小隊點燃本月火把，踏入【${dungeon.name}】，古樂《${dungeon.bgmTitle}》於神域迴盪。`, "火把點燃");
}

function updateDungeonUI(msg, visualLabel = "神域探索") {
  document.getElementById("dungeon-depth-label").textContent = `深度 ${dungeonDepth} / 5`;
  document.getElementById("dungeon-event-visual").textContent = visualLabel;
  document.getElementById("dungeon-event-text").textContent = msg;

  const segs = document.getElementById("torch-segments");
  segs.innerHTML = Array.from({ length: 8 }, (_, i) => `<div class="torch-seg ${i < torchLeft ? "lit" : ""}"></div>`).join("");

  const bossBtn = document.getElementById("btn-explore-boss");
  bossBtn.classList.toggle("hidden", dungeonDepth < 4);
  document.getElementById("btn-explore-step").disabled = torchLeft <= 0;
}

function exploreDungeonStep() {
  if (!activeDungeon || torchLeft <= 0) return;
  torchLeft--;
  dungeonDepth = Math.min(5, dungeonDepth + 1);

  const roll = Math.random();
  if (roll < 0.65 || dungeonDepth === 2) {
    startDungeonBattle(false);
  } else {
    const goldFound = 45 + activeDungeon.tier * 30;
    state.resources.gold += goldFound;
    saveState();
    updateDungeonUI(`於神域古箱尋得散落銀兩 +${goldFound} 兩！尚餘火把 ${torchLeft} 格。`, "古箱得寶");
  }
}

function startDungeonBattle(isBoss) {
  const party = getLivingMembers().slice(0, 4);
  if (!party.length) return;
  showScreen("screen-battle");
  // 保持對應文明文化主題曲播放
  if (activeDungeon?.civKey) audio.playScene(activeDungeon.civKey);
  battleEngine.startBattle({
    party,
    dungeon: activeDungeon,
    isBoss,
    shrineLevel: state.town.shrine || 1,
    torchLeft,
  });
}

function onBattleFinished({ result, rewards, isBoss }) {
  if (result === "victory" && rewards) {
    state.resources.gold += rewards.gold;
    state.resources.soulfire += rewards.soulfire;
    if (rewards.bonusItem.includes("奉納+25")) state.resources.soulfire += 25;
    if (rewards.bonusItem.includes("銀兩+40")) state.resources.gold += 40;
    addLog(`於【${activeDungeon.name}】擊破${isBoss ? "深處頭目" : "妖魔大將"}！獲銀兩 +${rewards.gold}、奉納 +${rewards.soulfire}。`);
    saveState();

    if (isBoss || torchLeft <= 0) {
      activeDungeon = null;
      advanceMonth();
    } else {
      showScreen("screen-dungeon");
      updateDungeonUI(`大將擊破！轉盤戰利品全數入手（銀兩 +${rewards.gold}、奉納 +${rewards.soulfire}）。`, "凱旋大捷");
    }
  } else {
    addLog(`於【${activeDungeon?.name || "迷宮"}】撤退回屋敷，本月討伐告一段落。`);
    activeDungeon = null;
    advanceMonth();
  }
}

// ── 據點投資（和紙帳冊） ──
function openTownModal() {
  const grid = document.getElementById("town-facility-grid");
  grid.innerHTML = TOWN_FACILITIES.map(f => {
    const lv = state.town[f.key] || 1;
    const cost = lv * 180;
    const maxed = lv >= 5;
    const canBuy = !maxed && state.resources.gold >= cost;
    return `
      <div class="town-ledger-card">
        <div class="town-ledger-top">
          <span><span class="hanko-mini">${f.seal}</span> <strong>${f.name}</strong></span>
          <span class="season-stamp">階 ${toKanjiNum(lv)} / 五</span>
        </div>
        <p>${f.desc}</p>
        <button class="btn-hanko-sm" data-fkey="${f.key}" data-cost="${cost}" ${canBuy ? "" : "disabled"}>
          ${maxed ? "已臻至善" : `投入 ${cost} 兩振興`}
        </button>
      </div>
    `;
  }).join("");

  grid.querySelectorAll("button[data-fkey]").forEach(btn => {
    btn.onclick = () => {
      const key = btn.dataset.fkey;
      const cost = Number(btn.dataset.cost);
      if (state.resources.gold < cost) return;
      state.resources.gold -= cost;
      state.town[key] = (state.town[key] || 1) + 1;
      const fac = TOWN_FACILITIES.find(x => x.key === key);
      addLog(`投入 ${cost} 兩振興【${fac.name}】至第 ${state.town[key]} 階！`);
      document.getElementById("modal-town").classList.add("hidden");
      advanceMonth();
    };
  });

  document.getElementById("modal-town").classList.remove("hidden");
}

// ── 族人休養 ──
function doClanRest() {
  const healBonus = 18 + (state.town.item - 1) * 8;
  for (const m of getLivingMembers()) {
    m.health = Math.min(100, m.health + healBonus);
    m.stats.hp = m.stats.maxHp;
    m.stats.mp = m.stats.maxMp;
  }
  addLog(`全族於屋敷靜養一月，體力技力全滿、健康回復 +${healBonus}%。`);
  advanceMonth();
}

// ── 《一族家譜》橫向和紙墨線家系圖長卷 ──
function openFamilyScreen() {
  showScreen("screen-family");
  const container = document.getElementById("family-tree-container");
  const maxGen = Math.max(1, ...state.members.map(m => m.generation));

  let colsHtml = "";
  for (let g = 1; g <= maxGen; g++) {
    const genList = state.members.filter(m => m.generation === g);
    colsHtml += `
      <div class="family-gen-col" data-gen="${g}">
        <div class="gen-col-header">
          <span class="hanko-mini">第${toKanjiNum(g)}代</span>
          <strong>第 ${g} 世代血脈（${genList.length} 名）</strong>
        </div>
        ${genList.map(m => {
          const imgSrc = `assets/slime_v8_rig/${m.style}/views/front_34/composed_256.png`;
          const beast = m.parents?.beastId ? gameData.beasts.find(b => b.id === m.parents.beastId) : null;
          const beastImg = m.parents?.beastThumb || (beast ? getBeastThumbPath(beast) : "");
          const lifeStr = m.alive
            ? `生於 ${m.birthMonth || "1年4月"}・現 ${m.ageMonths}/${m.lifespanMonths} 月`
            : `歿於 ${m.deathMonth || "—"}・享年 ${m.ageMonths} 月`;
          return `
            <div class="family-node-card ${m.alive ? "" : "deceased"}" data-node-id="${m.id}" data-parent-id="${m.parents?.slimeParentId || m.parentId || ""}">
              <div class="fn-portraits">
                <img src="${imgSrc}" alt="${m.name}" class="pixel-img fn-slime" />
                ${beastImg ? `<img src="${beastImg}" alt="${beast.name}" class="fn-beast" title="神獸血親：${beast.name}" />` : ""}
              </div>
              <div class="fn-info">
                <div class="fn-name-row">
                  <strong>${m.name}</strong>
                  ${m.isHead ? '<span class="hanko-mini">當主</span>' : ""}
                  <span class="fn-status ${m.alive ? "alive" : ""}">${m.alive ? "健在" : "歸於時砂"}</span>
                </div>
                <div class="fn-lineage">血統：${m.parents?.slimeParentName || "遠古白核"} × ${m.parents?.beastName || "初代純血"}</div>
                <div>${lifeStr}</div>
                <div class="fn-traits">遺傳：${(m.traits || []).join("、")}</div>
                <div class="dna-swatch-row" style="margin-top:3px">
                  <i class="dna-dot" style="background:${m.colors?.body || "#6EC6FF"}"></i>
                  <i class="dna-dot" style="background:${m.colors?.core || "#FFD966"}"></i>
                  <i class="dna-dot" style="background:${m.colors?.eyes || "#1E3A5F"}"></i>
                </div>
              </div>
            </div>
          `;
        }).join("")}
      </div>
    `;
  }

  container.innerHTML = `
    <div class="family-canvas-stage" id="family-canvas-stage">
      <svg class="family-svg-lines" id="family-svg-lines"></svg>
      ${colsHtml}
    </div>
  `;

  // 繪製世代墨線連結（由父母節點右緣連至子代節點左緣）
  requestAnimationFrame(drawFamilyInkLines);
}

function drawFamilyInkLines() {
  const stage = document.getElementById("family-canvas-stage");
  const svg = document.getElementById("family-svg-lines");
  if (!stage || !svg) return;

  const sRect = stage.getBoundingClientRect();
  svg.setAttribute("viewBox", `0 0 ${stage.scrollWidth} ${stage.scrollHeight}`);
  let paths = "";

  const nodes = stage.querySelectorAll(".family-node-card[data-parent-id]");
  nodes.forEach(childEl => {
    const pid = childEl.dataset.parentId;
    if (!pid) return;
    const parentEl = stage.querySelector(`.family-node-card[data-node-id="${pid}"]`);
    if (!parentEl) return;

    const pRect = parentEl.getBoundingClientRect();
    const cRect = childEl.getBoundingClientRect();
    const x1 = pRect.right - sRect.left;
    const y1 = pRect.top + pRect.height / 2 - sRect.top;
    const x2 = cRect.left - sRect.left;
    const y2 = cRect.top + cRect.height / 2 - sRect.top;
    const mx = (x1 + x2) / 2;

    paths += `
      <path d="M ${x1} ${y1} C ${mx} ${y1}, ${mx} ${y2}, ${x2} ${y2}"
            fill="none" stroke="#2a1f18" stroke-width="2.2" stroke-linecap="round" />
      <circle cx="${x1}" cy="${y1}" r="3.5" fill="#b82c22" />
      <circle cx="${x2}" cy="${y2}" r="3.5" fill="#c89b3c" stroke="#2a1f18" stroke-width="1" />
    `;
  });
  svg.innerHTML = paths;
}

// ── 背景飄落櫻瓣 ──
function initAmbientPetals() {
  const c = document.getElementById("petal-canvas");
  const ctx = c.getContext("2d");
  const resize = () => { c.width = window.innerWidth; c.height = window.innerHeight; };
  resize();
  window.addEventListener("resize", resize);

  const petals = Array.from({ length: 22 }, () => ({
    x: Math.random() * window.innerWidth,
    y: Math.random() * window.innerHeight,
    vx: -0.35 - Math.random() * 0.55,
    vy: 0.4 + Math.random() * 0.65,
    r: 3 + Math.random() * 3.5,
    rot: Math.random() * Math.PI * 2,
  }));

  const draw = () => {
    ctx.clearRect(0, 0, c.width, c.height);
    ctx.fillStyle = "rgba(214, 122, 138, 0.36)";
    for (const p of petals) {
      p.x += p.vx;
      p.y += p.vy;
      p.rot += 0.014;
      if (p.x < -12) p.x = c.width + 12;
      if (p.y > c.height + 12) { p.y = -12; p.x = Math.random() * c.width; }
      ctx.save();
      ctx.translate(p.x, p.y);
      ctx.rotate(p.rot);
      ctx.beginPath();
      ctx.ellipse(0, 0, p.r, p.r * 0.5, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
    requestAnimationFrame(draw);
  };
  draw();
}

init();
