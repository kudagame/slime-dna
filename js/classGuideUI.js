// classGuideUI.js — 職業說明、射程圖與職業指南（只讀取資料，不改變遊戲規則）
import { JOBS, JOB_LIST, STARTER_JOB_IDS, OUGI_TEMPLATES, getItemById } from "./gameSystems.js?v=0.7.10";

const esc = (s) => String(s ?? "").replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;").replaceAll('"', "&quot;");
const rowName = (r) => r === "back" ? "後列" : "前列";

const T = {
  swordsman: {
    role: "前列斬將・攻守兼備", weapon: "劍", color: "#a83226",
    front: "敵前列 1 體", back: "無法普通攻擊",
    pros: "一刀重擊前列敵人，攻防兼備，適合在陣前迎敵。",
    cons: "站後列無法普通攻擊；敵前列還在時，打不到後列大將。",
    position: "站上前列，替後列夥伴擋住敵人。",
  },
  lancer: {
    role: "貫穿敵陣・直取大將", weapon: "長槍", color: "#8a5a1c",
    front: "任一敵人＋敵方大將", back: "敵前列 1 體",
    pros: "站前列時，刺向任一敵人會同時貫穿敵方大將。打倒大將即獲勝！",
    cons: "站後列只能刺敵前列的一名敵人，無法貫穿。",
    position: "站上前列，才能使出貫穿突刺。",
  },
  archer: {
    role: "遠距狙擊・點殺大將", weapon: "弓", color: "#365743",
    front: "任一敵人 1 體", back: "任一敵人 1 體",
    pros: "前後列都能射擊任意敵人，開場就能直取後列大將，出手也快。",
    cons: "一次只射一名敵人；職業本身沒有防禦加成，不宜站前列挨打。",
    position: "留在後列，躲在前列夥伴身後狙擊。",
  },
  cannon: {
    role: "重砲轟炸・清場火力", weapon: "大筒", color: "#9b451d",
    front: "敵全體／單發 1 體", back: "敵全體／單發 1 體",
    pros: "散彈轟擊敵方全體；戰鬥中按【換裝】可切換成單發，重創一名敵人。",
    cons: "散彈對每名敵人的傷害較低，出手較慢，防禦加成也低。",
    position: "留在後列，從遠處轟擊全場。",
  },
  naginata: {
    role: "長刃橫掃・壓制前列", weapon: "薙刀", color: "#3f6170",
    front: "敵前列全體", back: "敵前列 1 體",
    pros: "站前列一刀掃過敵方整排前列，攻防兼備，後退也能攻擊。",
    cons: "對單一敵人的傷害低於劍士；敵前列還在時，普通攻擊打不到後列大將。",
    position: "站上前列，橫掃敵軍前排。",
  },
  breaker: {
    role: "重斧猛攻・前列硬漢", weapon: "槌・斧", color: "#6f3f2b",
    front: "敵前列 1 體", back: "無法普通攻擊",
    pros: "攻擊和防禦加成在八個基本職業中最高，重擊單體，也扛得住攻擊。",
    cons: "出手最慢，術法偏弱；站後列無法普通攻擊。",
    position: "站上前列，用重斧逐一擊破敵軍。",
  },
  monk: {
    role: "迅捷先攻・近身襲擊", weapon: "拳甲", color: "#99601f",
    front: "敵前列 1 體", back: "無法普通攻擊",
    pros: "八個基本職業中出手最快，搶先重擊一名前列敵人。",
    cons: "比劍士容易受傷；站後列無法普通攻擊，每次普通攻擊只打一名敵人。",
    position: "站上前列，搶在敵人之前出手。",
  },
  dancer: {
    role: "扇舞全場・術法支援", weapon: "扇", color: "#963f68",
    front: "敵全體", back: "敵全體",
    pros: "前後列都能扇擊敵方全體，擅長施術與回復，還能領悟全隊回復奧義。",
    cons: "普通攻擊對單一敵人傷害較低，而且不能像大筒一樣切換成單發；防禦加成低。",
    position: "留在後列，以扇舞和術法支援全隊。",
  },
  onigashira: {
    role: "狂戰鬼神・自主突擊", weapon: "無專用武器", color: "#7d2424",
    front: "隨機 1 體", back: "隨機 1 體",
    pros: "攻擊、防禦加成極高，無論站在哪一列都會猛襲敵人。",
    cons: "戰鬥中無法指揮，隨機攻擊一名敵人，不一定會打大將；沒有專用武器。",
    position: "站上前列，憑高防禦頂住敵軍。",
  },
  onmyoshi: {
    role: "長鞭術師・連續攻擊", weapon: "長鞭", color: "#4c427d",
    front: "敵前列全體", back: "敵前列 1 體",
    pros: "術力加成最高，出手極快；普通攻擊有 25% 機率再打一次。",
    cons: "預設站在後列，後列只能打敵前列一名敵人；防禦加成低。",
    position: "想橫掃敵前列就到屋敷改站前列；想避開攻擊就留在後列。",
  },
};

const OUGI_RANGE = {
  single: "所選的單一敵人",
  aoe_all: "敵方全體",
  heal_all: "我方全體回復並解除異常",
  sweep_row: "敵方前列全體",
  pierce_line: "所選敵人＋敵方大將",
};
const EL = { fire: "火", water: "水", wind: "風", earth: "土" };
const DIM = { xin: "心", ji: "技", ti: "體" };

let uid = 0;
let getState = () => null;
let returnFocus = null;

function jobOf(id) { return JOBS[id] || JOBS.swordsman; }
function textOf(id) { return T[id] || T.swordsman; }
function normRow(r) { return r === "back" ? "back" : "front"; }

function recommended(id) {
  const j = jobOf(id);
  if (j.id === "onmyoshi") return "預設後列；橫掃需站前列";
  return rowName(j.preferredRow);
}

function unlockText(id) {
  const j = jobOf(id);
  if (j.starter) return "開局即可選擇";
  if (j.guidebookId) {
    const b = getItemById(j.guidebookId);
    return b ? "取得【" + b.name + "】：武器鋪 " + b.shopReqLv + " 級起有售，迷宮戰利品中也可能出現" : "取得對應的職業指南書";
  }
  if (j.id === "onigashira") return "前往【闇之神籬】救出花露公主";
  if (j.id === "onmyoshi") return "奪回 5 件祭具";
  return "";
}

function unlockedSet() {
  const s = getState();
  if (!s) return null;
  return new Set((s.unlockedJobs && s.unlockedJobs.length) ? s.unlockedJobs : STARTER_JOB_IDS);
}

function seal(id, extra = "") {
  const j = jobOf(id);
  return '<span class="cg-seal ' + extra + '" style="--cg-color:' + textOf(j.id).color + '" aria-hidden="true">' + esc(j.seal) + '</span>';
}

function pattern(id, row) {
  const j = jobOf(id);
  const front = normRow(row) === "front";
  // [敵前列上, 敵前列下, 敵後列大將]；hit=同時命中，pick=可選其中一名，none=打不到
  switch (j.rangeType) {
    case "aoe_all": return ["hit", "hit", "hit"];
    case "snipe_any": return ["pick", "pick", "pick"];
    case "random_any": return ["pick", "pick", "pick"];
    case "pierce_line": return front ? ["hit", "pick", "hit"] : ["pick", "pick", "none"];
    case "sweep_row": return front ? ["hit", "hit", "none"] : ["pick", "pick", "none"];
    default: return front ? ["pick", "pick", "none"] : ["none", "none", "none"];
  }
}

function diagram(id, row, mini = false) {
  const j = jobOf(id);
  row = normRow(row);
  const p = pattern(j.id, row);
  const desc = textOf(j.id)[row];
  const labels = { hit: "命中", pick: "可選", none: "打不到" };
  const cell = (k, i) => '<i class="cg-unit cg-' + k + '" aria-hidden="true" title="' + labels[k] + '">' +
    (mini ? "" : (i === 2 ? "將" : (k === "none" ? "×" : "敵"))) + '</i>';
  return '<div class="cg-diagram ' + (mini ? "cg-mini" : "") + '" role="img" aria-label="' + esc("我方" + rowName(row) + "：" + desc) + '">' +
    '<div class="cg-side"><span class="cg-col-label">' + rowName(row) + '</span><span class="cg-self" style="--cg-color:' + textOf(j.id).color + '">' + esc(j.seal) + '</span></div>' +
    '<span class="cg-arrow" aria-hidden="true">→</span>' +
    '<div class="cg-side cg-enemies"><span class="cg-col-label">敵前列</span>' + cell(p[0], 0) + cell(p[1], 1) + '</div>' +
    '<div class="cg-side cg-enemies"><span class="cg-col-label">敵後列</span>' + cell(p[2], 2) + '</div>' +
    '</div>';
}

function legend() {
  return '<div class="cg-legend"><span><i class="cg-hit"></i>同時命中</span><span><i class="cg-pick"></i>可選目標</span><span><i class="cg-none"></i>打不到</span></div>';
}

function rangePair(id, currentRow = null) {
  const j = jobOf(id);
  let html = '<div class="cg-range-pair">';
  for (const r of ["front", "back"]) {
    html += '<div class="cg-range-box ' + (currentRow === r ? "is-current" : "") + '">' +
      '<div class="cg-range-title">我方站' + rowName(r) + (currentRow === r ? '<b>目前站位</b>' : '') + '</div>' +
      diagram(j.id, r) + '<p>' + esc(textOf(j.id)[r]) + (j.id === "onmyoshi" ? '，有機率二連擊' : '') + '</p></div>';
  }
  html += '</div>' + legend();
  if (["swordsman", "breaker", "monk", "lancer", "naginata", "onmyoshi"].includes(j.id)) {
    html += '<p class="cg-note">敵方前列全部倒下後，原本只能打前列的攻擊就能改打後列。</p>';
  }
  if (j.id === "lancer") html += '<p class="cg-note">長槍站前列時可任選一名敵人；選中大將以外的敵人，會連帶刺中大將。</p>';
  if (j.id === "onigashira") html += '<p class="cg-note">鬼頭會自行隨機挑選一名敵人攻擊。</p>';
  if (j.id === "cannon") html += '<p class="cg-note">圖示為預設的散彈；切換成單發後，可集中攻擊任意一名敵人。</p>';
  return html;
}

function signed(n) { return n > 0 ? "+" + n : String(n); }

function details(id, currentRow = null) {
  const j = jobOf(id);
  const t = textOf(j.id);
  let html = rangePair(j.id, currentRow);
  html += '<p class="cg-position"><b>站位建議：</b>' + esc(t.position) + ' 可回屋敷切換前後列。</p>';
  html += '<div class="cg-stats" aria-label="職業能力加成"><span>職業加成</span>' +
    [["攻擊", j.atkBonus], ["防禦", j.defBonus], ["術力", j.magBonus], ["敏速", j.spdBonus]]
      .map(([k, v]) => '<span>' + k + ' <b>' + signed(v) + '</b></span>').join("") + '</div>';
  html += '<p><b>裝備：</b>' + (j.id === "onigashira" ? "沒有專用武器，戰鬥中不能更換武器。" : "專用武器為" + esc(t.weapon) + "，不能使用其他職業的專用武器。") +
    ' 一般防具與飾品全職業通用。</p>';
  if (j.id === "onigashira") {
    html += '<p><b>奧義與術法：</b>鬼頭在戰鬥中自主攻擊，玩家無法指揮牠施放奧義或術法。</p>';
  } else {
    const list = OUGI_TEMPLATES[j.id] || [];
    if (["onmyoshi"].includes(j.id)) {
      html += '<p><b>奧義：</b>' + list.map(o => esc(o.name || o.suffix) + '（' + esc(OUGI_RANGE[o.targetType] || "") + '）').join('、') + '。</p>';
    } else {
      html += '<div class="cg-ougi"><b>職業奧義</b><ul>' + list.map(o =>
        '<li><strong>' + esc(o.suffix || o.name) + '</strong>：' + esc(OUGI_RANGE[o.targetType] || "") +
        '<small>消耗健康 ' + o.healthCost + '｜習得條件：' + esc((DIM[o.reqDim] || "") + "・" + (EL[o.reqEl] || "")) + ' ' + o.reqVal + '</small></li>'
      ).join("") + '</ul></div>';
    }
    html += '<p><b>術法：</b>所有職業都能從卷物習得術法，不受職業限制；術力越高，攻擊與回復術越強。</p>';
  }
  html += '<p><b>開放條件：</b>' + esc(unlockText(j.id)) + '</p>';
  return html;
}

function guideButton(id = "", label = "比較全部職業") {
  return '<button type="button" class="cg-btn" data-cg-open="' + esc(id) + '">' + esc(label) + '</button>';
}

function toggleButton(target) {
  return '<button type="button" class="cg-btn cg-toggle" data-cg-toggle="' + target + '" aria-expanded="false" aria-controls="' + target + '"><span>詳細說明</span><span aria-hidden="true"> ▾</span></button>';
}

function inheritance(parent, id) {
  if (!parent) return "";
  const name = esc(parent.name || "親代");
  const has = Array.isArray(parent.ougis) && parent.ougis.length > 0;
  if (parent.job === id) {
    if (parent.alive === false) return '<p class="cg-inherit">與親代' + name + '同職，但親代已故，無法由親代指導傳承。</p>';
    if (has) return '<p class="cg-inherit is-good">傳承機會：與' + name + '同職！0～1 月齡由親代指導，可繼承' + esc(parent.ougis.map(o => o.name).join("、")) + '。</p>';
    return '<p class="cg-inherit">與親代' + name + '同職；親代目前還沒有可傳承的奧義。</p>';
  }
  if (has && parent.alive !== false) return '<p class="cg-inherit">與親代' + name + '不同職，無法繼承親代的奧義（親代為' + esc(jobOf(parent.job).name) + '）。</p>';
  return "";
}

export function birthClassCard(id, parent) {
  const j = jobOf(id);
  const t = textOf(j.id);
  const row = normRow(j.preferredRow);
  const key = "cg-detail-" + (++uid);
  return '<section class="cg-card cg-birth" aria-label="' + esc(j.name) + '職業說明">' +
    '<div class="cg-head">' + seal(j.id) + '<div class="cg-title"><strong>' + esc(j.name) + '</strong><span>' + esc(t.role) + '</span></div>' +
    '<span class="cg-tag">' + (j.id === "onmyoshi" ? esc(recommended(j.id)) : '推薦站位：' + esc(recommended(j.id))) + '</span></div>' +
    '<div class="cg-main"><div class="cg-preview">' + diagram(j.id, row) + '<p>' + esc(t[row]) + '</p></div>' +
    '<dl class="cg-pros"><div><dt>長處</dt><dd>' + esc(t.pros) + '</dd></div><div><dt>短處</dt><dd>' + esc(t.cons) + '</dd></div></dl></div>' +
    inheritance(parent, j.id) +
    '<div class="cg-actions">' + toggleButton(key) + guideButton(j.id) + '</div>' +
    '<div class="cg-details" id="' + key + '" hidden>' + details(j.id) + '</div></section>';
}

export function memberClassCard(m) {
  const j = jobOf(m.job);
  const t = textOf(j.id);
  const row = normRow(m.row);
  const key = "cg-detail-" + (++uid);
  const mismatch = j.rangeType === "melee_front" && row === "back";
  return '<section class="cg-card cg-member" aria-label="職業特性">' +
    '<div class="cg-head">' + seal(j.id) + '<div class="cg-title"><strong>' + esc(j.name) + '</strong><span>' + esc(t.role) + '</span></div>' +
    '<span class="cg-tag ' + (mismatch ? "is-warn" : "") + '">目前' + rowName(row) + ' → ' + esc(t[row]) + '</span></div>' +
    '<p class="cg-member-pro">' + esc(t.pros) + '</p>' +
    '<div class="cg-actions">' + toggleButton(key) + guideButton(j.id) + '</div>' +
    '<div class="cg-details" id="' + key + '" hidden><dl class="cg-pros"><div><dt>長處</dt><dd>' + esc(t.pros) + '</dd></div><div><dt>短處</dt><dd>' + esc(t.cons) + '</dd></div></dl>' +
    '<p><b>' + (j.id === "onmyoshi" ? '站位：' : '推薦站位：') + '</b>' + esc(recommended(j.id)) + '</p>' +
    details(j.id, row) + '</div></section>';
}

export function sortieClassHint(m) {
  const j = jobOf(m.job);
  const row = normRow(m.row);
  const warn = j.rangeType === "melee_front" && row === "back";
  return '<button type="button" class="cg-sortie-hint ' + (warn ? "is-warn" : "") + '" data-cg-open="' + esc(j.id) + '" data-cg-row="' + row + '" aria-label="' +
    esc(m.name + "，" + j.name + "，" + rowName(row) + "，" + textOf(j.id)[row] + "。查看職業說明") + '">' +
    diagram(j.id, row, true) + '<span class="cg-sortie-text"><b>' + seal(j.id, "cg-seal-xs") + esc(j.name) + '・' + rowName(row) + '</b><span>' +
    esc(textOf(j.id)[row]) + '</span></span><span class="cg-chev" aria-hidden="true">›</span></button>';
}

export function sortieSummary(party) {
  const hasFront = party.some(m => normRow(m.row) === "front");
  const direct = party.some(m => {
    const j = jobOf(m.job);
    return ["snipe_any", "aoe_all"].includes(j.rangeType) || (j.rangeType === "pierce_line" && normRow(m.row) === "front");
  });
  const msgs = [];
  if (!hasFront) msgs.push("隊伍沒有前列成員，敵人會直接攻擊後列！");
  if (!direct) msgs.push("目前無人能直接攻擊後列大將，可加入弓手、前列長槍或大筒。");
  if (!msgs.length) msgs.push("前列抵擋敵軍，後列支援；打倒敵方大將即可獲勝。");
  return '<div class="cg-sortie-summary"><span>' + esc(msgs.join(" ")) + '</span>' + guideButton("", "職業指南") + '</div>';
}

function commonRules() {
  return '<ul class="cg-rules">' +
    '<li>敵人優先攻擊我方前列；前列全部倒下後才會攻擊後列。隊長倒下即敗走。</li>' +
    '<li>打倒敵方大將即可獲勝。本指南比較的是各職業的普通攻擊。</li>' +
    '<li>想換站位或職業，回到屋敷下方的出陣族人卡調整。</li>' +
    '<li>0～1 月齡由同職業親代指導，可傳承親代奧義。奧義消耗健康度，不消耗技力；戰鬥中使用最先學會的一招。</li>' +
    '</ul>';
}

function ensureModal() {
  let modal = document.getElementById("modal-class-guide");
  if (modal) return modal;
  modal = document.createElement("div");
  modal.id = "modal-class-guide";
  modal.className = "modal hidden";
  modal.innerHTML = '<div class="cg-modal washi-scroll-box" role="dialog" aria-modal="true" aria-labelledby="cg-modal-title">' +
    '<div class="cg-modal-head"><h3 id="cg-modal-title">職業指南</h3><button type="button" id="btn-class-guide-close" class="cg-close" aria-label="關閉職業指南">✕</button></div>' +
    '<div class="cg-modal-body" id="cg-modal-body"></div></div>';
  document.body.appendChild(modal);
  modal.querySelector("#btn-class-guide-close").addEventListener("click", closeClassGuide);
  modal.addEventListener("click", (e) => { if (e.target === modal) closeClassGuide(); });
  return modal;
}

export function openClassGuide(id = "", row = null) {
  const modal = ensureModal();
  if (modal.classList.contains("hidden")) returnFocus = document.activeElement;
  const unlocked = unlockedSet();
  const selected = JOBS[id] ? id : "";
  let html = '<p class="cg-intro">十種戰法，各有所長。點選職業，查看射程、長短處與奧義。</p>' +
    '<div class="cg-table-wrap"><table class="cg-table"><thead><tr><th scope="col">職業</th><th scope="col">推薦站位</th><th scope="col">站前列時</th><th scope="col">站後列時</th><th scope="col">攻擊／防禦／術力／敏速</th></tr></thead><tbody>';
  for (const j of JOB_LIST) {
    const t = textOf(j.id);
    const locked = unlocked ? !unlocked.has(j.id) : false;
    html += '<tr class="' + (selected === j.id ? "is-selected " : "") + (locked ? "is-locked" : "") + '" data-cg-table-row="' + j.id + '">' +
      '<th scope="row"><button type="button" class="cg-pick-btn" data-cg-pick="' + j.id + '" aria-pressed="' + (selected === j.id) + '">' + seal(j.id) +
      '<span><b>' + esc(j.name) + '</b><small>' + esc(t.role) + (locked ? '・未解鎖' : '') + '</small></span></button></th>' +
      '<td data-label="推薦站位">' + (j.id === "onmyoshi" ? "前後皆可" : esc(recommended(j.id))) + '</td>' +
      '<td data-label="站前列時">' + esc(t.front) + '</td><td data-label="站後列時">' + esc(t.back) + '</td>' +
      '<td data-label="能力加成">' + [j.atkBonus, j.defBonus, j.magBonus, j.spdBonus].map(signed).join(" ／ ") + '</td></tr>';
  }
  html += '</tbody></table></div>';
  if (selected) {
    const j = JOBS[selected], t = textOf(selected);
    html += '<section class="cg-card cg-guide-selected" id="cg-guide-selected" tabindex="-1" aria-label="' + esc(j.name) + '詳細說明">' +
      '<div class="cg-head">' + seal(selected) + '<div class="cg-title"><strong>' + esc(j.name) + '</strong><span>' + esc(t.role) + '</span></div>' +
      '<span class="cg-tag">' + (selected === "onmyoshi" ? esc(recommended(selected)) : '推薦站位：' + esc(recommended(selected))) + '</span></div>' +
      '<dl class="cg-pros"><div><dt>長處</dt><dd>' + esc(t.pros) + '</dd></div><div><dt>短處</dt><dd>' + esc(t.cons) + '</dd></div></dl>' +
      details(selected, row) + '</section>';
  }
  html += '<section class="cg-common"><h4>當主心得・戰陣要則</h4>' + commonRules() + '</section>';
  modal.querySelector("#cg-modal-body").innerHTML = html;
  document.body.appendChild(modal);
  modal.classList.remove("hidden");
  const body = modal.querySelector("#cg-modal-body");
  body.scrollTop = 0;
  if (selected) {
    const target = modal.querySelector("#cg-guide-selected");
    target.focus({ preventScroll: true });
    body.scrollTop = target.offsetTop - body.offsetTop - 8;
  } else {
    modal.querySelector("#btn-class-guide-close").focus({ preventScroll: true });
  }
}

export function closeClassGuide() {
  const modal = document.getElementById("modal-class-guide");
  if (!modal || modal.classList.contains("hidden")) return;
  modal.classList.add("hidden");
  if (returnFocus && document.body.contains(returnFocus) && typeof returnFocus.focus === "function") returnFocus.focus({ preventScroll: true });
  returnFocus = null;
}

function setExpanded(btn, open) {
  const panel = document.getElementById(btn.dataset.cgToggle);
  if (!panel) return;
  panel.hidden = !open;
  btn.setAttribute("aria-expanded", String(open));
  btn.innerHTML = '<span>' + (open ? "收合說明" : "詳細說明") + '</span><span aria-hidden="true">' + (open ? " ▴" : " ▾") + '</span>';
}

let initialized = false;
export function initClassGuide(opts = {}) {
  if (opts.getState) getState = opts.getState;
  if (initialized) return;
  initialized = true;
  ensureModal();
  window.addEventListener("keydown", unlockKeydown, true);

  document.addEventListener("click", (e) => {
    const target = e.target instanceof Element ? e.target : null;
    if (!target) return;
    const toggle = target.closest("[data-cg-toggle]");
    if (toggle) {
      setExpanded(toggle, toggle.getAttribute("aria-expanded") !== "true");
      return;
    }
    const open = target.closest("[data-cg-open]");
    if (open) {
      openClassGuide(open.dataset.cgOpen || "", open.dataset.cgRow || null);
      return;
    }
    const pick = target.closest("[data-cg-pick]");
    if (pick) openClassGuide(pick.dataset.cgPick);
  });

  window.addEventListener("keydown", (e) => {
    const modal = document.getElementById("modal-class-guide");
    const isOpen = modal && !modal.classList.contains("hidden");
    const k = e.key.toLowerCase();
    if (isOpen) {
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      e.stopImmediatePropagation();
      const focusables = Array.from(modal.querySelectorAll('button:not([disabled]), [tabindex="0"]')).filter(el => el.offsetParent !== null);
      const active = document.activeElement;
      if (k === "escape" || k === "x") {
        e.preventDefault();
        closeClassGuide();
      } else if (k === "tab" || ["arrowdown", "arrowup", "arrowleft", "arrowright", "s", "w", "a", "d"].includes(k)) {
        e.preventDefault();
        if (!focusables.length) return;
        const back = (k === "tab" && e.shiftKey) || ["arrowup", "arrowleft", "w", "a"].includes(k);
        let i = focusables.indexOf(active);
        if (i < 0) i = back ? 0 : -1;
        const next = focusables[(i + (back ? -1 : 1) + focusables.length) % focusables.length];
        next.focus({ preventScroll: true });
        next.scrollIntoView({ block: "nearest", inline: "nearest" });
      } else if (k === "enter" || k === " " || k === "z") {
        e.preventDefault();
        if (!e.repeat && active && modal.contains(active) && active.tagName === "BUTTON") active.click();
      }
      return;
    }

    const active = e.target instanceof Element ? e.target : null;
    const card = active?.closest(".cg-card");
    if (!card) return;
    if (k === "escape") {
      const expanded = card.querySelector('[data-cg-toggle][aria-expanded="true"]');
      if (expanded) {
        e.preventDefault();
        e.stopImmediatePropagation();
        setExpanded(expanded, false);
        expanded.focus({ preventScroll: true });
      }
      return;
    }
    if (active.matches("button") && (k === "enter" || k === " " || k === "z")) {
      e.preventDefault();
      e.stopImmediatePropagation();
      if (!e.repeat) active.click();
    }
  }, true);

  // 出陣提示與訓練提示上的按鈕也要能用 Enter 直接啟動
  window.addEventListener("keydown", (e) => {
    const modal = document.getElementById("modal-class-guide");
    if (modal && !modal.classList.contains("hidden")) return;
    const active = e.target instanceof Element ? e.target : null;
    if (!active || !active.matches("button[data-cg-open]") || active.closest(".cg-card")) return;
    const k = e.key.toLowerCase();
    if (k === "enter" || k === " " || k === "z") {
      e.preventDefault();
      e.stopImmediatePropagation();
      if (!e.repeat) active.click();
    }
  }, true);
  window.addEventListener("keyup", (e) => {
    const active = e.target instanceof Element ? e.target : null;
    if (e.key === " " && active?.closest(".cg-card, #modal-class-guide, #modal-class-unlock, [data-cg-open]")) e.preventDefault();
  }, true);
}

export function trainingClassHint(child) {
  const j = jobOf(child.job);
  const t = textOf(j.id);
  const row = normRow(child.row);
  return '<div class="cg-train">' + seal(j.id) + '<span><b>' + esc(j.name) + '</b>・' + esc(t.role) + '｜目前' + rowName(row) + '：' + esc(t[row]) + '</span>' +
    guideButton(j.id, "查看職業") + '</div>';
}


export function guidebookPanel(item, s) {
  const id = item.unlocksJob;
  const j = jobOf(id), t = textOf(id);
  const unlocked = Boolean(s && Array.isArray(s.unlockedJobs) && s.unlockedJobs.includes(id));
  return '<section class="cg-book" data-book-job="' + esc(id) + '" data-book-state="' + (unlocked ? "unlocked" : "locked") + '" aria-label="職業指南書狀態">' +
    '<div class="cg-book-state ' + (unlocked ? "is-unlocked" : "is-locked") + '">' +
      '<strong>' + (unlocked ? "已解鎖【" + esc(j.name) + "】" : "未解鎖") + '</strong>' +
      '<span>' + (unlocked ? "全族永久習得，不必裝備或使用此書。" : esc(unlockText(id))) + '</span></div>' +
    '<p class="cg-book-role">' + seal(id) + '<b>' + esc(j.name) + '</b><span>' + esc(t.role) + '</span></p>' +
    '<p>' + esc(t.pros) + '</p>' +
    '<p class="cg-book-range">推薦站位：' + esc(recommended(id)) + '｜前列：' + esc(t.front) + '｜後列：' + esc(t.back) + '</p>' +
    '<div class="cg-book-where"><b>' + (unlocked ? "在哪裡選擇【" + esc(j.name) + "】？" : "解鎖後如何選擇？") + '</b>' +
      '<ul><li>下一位新生族人命名時，於【初任職業】選擇。</li>' +
      '<li>0～1 月齡的新生兒，可到行囊【新生兒訓育】改選。</li></ul></div>' +
    '<div class="cg-actions"><button type="button" class="btn-hanko cg-book-guide" data-cg-open="' + esc(id) + '">查看職業指南</button></div>' +
    '</section>';
}

const unlockQueue = [];
let unlockCurrent = null;
function unlockModal() { return document.getElementById("modal-class-unlock"); }
function isUnlockOpen() { const m = unlockModal(); return Boolean(m && !m.classList.contains("hidden")); }

export function showClassUnlock(id, callbacks = {}) {
  if (!JOBS[id]) return;
  if (unlockCurrent?.id === id || unlockQueue.some(q => q.id === id)) return;
  unlockQueue.push({ id, ...callbacks });
  if (!unlockCurrent) nextUnlock();
}

function nextUnlock() {
  unlockCurrent = unlockQueue.shift() || null;
  if (!unlockCurrent) return;
  let modal = unlockModal();
  if (!modal) {
    modal = document.createElement("div");
    modal.id = "modal-class-unlock";
    modal.className = "modal hidden";
    document.body.appendChild(modal);
  }
  const id = unlockCurrent.id, j = JOBS[id], t = textOf(id);
  unlockCurrent.previousFocus = document.activeElement;
  if (unlockCurrent.onOpen) unlockCurrent.onOpen();
  modal.innerHTML = '<div class="cg-modal cg-unlock washi-scroll-box" role="dialog" aria-modal="true" aria-labelledby="cg-unlock-title">' +
    '<div class="cg-modal-head"><h3>新職業解鎖</h3><button type="button" class="cg-close" data-unlock-close aria-label="關閉解鎖提示">✕</button></div>' +
    '<div class="cg-unlock-body"><div class="cg-unlock-title">' + seal(id) + '<p id="cg-unlock-title">解鎖新職業【' + esc(j.name) + '】！<br>下一位新生族人即可就任</p></div>' +
    '<p class="cg-unlock-desc">' + esc(t.role) + '。也可於【新生兒訓育】為 0～1 月齡的新生兒改選。</p>' +
    '<div class="cg-actions"><button type="button" class="cg-btn" data-cg-open="' + esc(id) + '">查看職業指南</button>' +
    '<button type="button" class="btn-hanko" data-unlock-close>知道了，繼續！</button></div></div></div>';
  modal.classList.remove("hidden");
  modal.querySelectorAll("[data-unlock-close]").forEach(b => b.addEventListener("click", closeUnlock));
  modal.querySelector(".cg-unlock-body [data-unlock-close]").focus({ preventScroll: true });
}

function closeUnlock() {
  if (!unlockCurrent) return;
  const done = unlockCurrent;
  unlockModal().classList.add("hidden");
  unlockCurrent = null;
  if (done.onClose) done.onClose();
  if (unlockQueue.length) { nextUnlock(); return; }
  const f = done.previousFocus;
  if (f && document.body.contains(f) && typeof f.focus === "function") f.focus({ preventScroll: true });
}

function unlockKeydown(e) {
  if (!isUnlockOpen()) return;
  const guide = document.getElementById("modal-class-guide");
  if (guide && !guide.classList.contains("hidden")) return;
  if (e.ctrlKey || e.metaKey || e.altKey) return;
  e.stopImmediatePropagation();
  const modal = unlockModal();
  const focusables = Array.from(modal.querySelectorAll("button:not([disabled])"));
  const active = document.activeElement;
  const k = e.key.toLowerCase();
  if (k === "escape" || k === "x") {
    e.preventDefault();
    closeUnlock();
  } else if (k === "tab" || ["arrowdown", "arrowup", "arrowleft", "arrowright", "s", "w", "a", "d"].includes(k)) {
    e.preventDefault();
    const back = (k === "tab" && e.shiftKey) || ["arrowup", "arrowleft", "w", "a"].includes(k);
    let i = focusables.indexOf(active);
    if (i < 0) i = back ? 0 : -1;
    focusables[(i + (back ? -1 : 1) + focusables.length) % focusables.length]?.focus();
  } else if (k === "enter" || k === " " || k === "z") {
    e.preventDefault();
    if (!e.repeat && active && modal.contains(active) && active.tagName === "BUTTON") active.click();
  }
}
