import { ancestorBlessingTotalHtml } from "./ancestorBlessings.js?v=0.7.27";
import { displayMemberTraits } from "./beastAvailability.js?v=0.7.27";
import { memberSlimeSrc } from "./dnaArt.js?v=0.7.27";
// clanRecordsUI.js — 《帶著我的DNA前進吧》一族家譜長卷、族人錄（個人情報12軸雙鏈素質）、神嗣降臨命名儀式
import {
  DIMS, ELS, DIM_LABELS, EL_LABELS,
  computePotential, computeMemberStats, getAgePhase, getTribeName,
} from "./genetics.js?v=0.7.27";
import {
  JOBS, JOB_LIST, STARTER_JOB_IDS, getSpellById, getItemById,
  getMemberTotalStats, getOugiDetailInfo, ensureMemberV3Fields,
} from "./gameSystems.js?v=0.7.27";
import { birthClassCard, memberClassCard } from "./classGuideUI.js?v=0.7.27";
import { getHealthStatus } from "./defeatDeathModule.js?v=0.7.27";
import { getFamilyMembers } from "./clanLineage.js?v=0.7.27";
import { blessingBirthHtml, blessingStatusHtml } from "./blessings.js?v=0.7.27";

const EL_COLORS = {
  fire: "#c8442c",
  water: "#2d6fa3",
  wind: "#348a5b",
  earth: "#9c6d28",
};

const DIM_SUBTITLES = {
  xin: "性情・進言・秘術領悟",
  ji: "術法威力・屬性抗性",
  ti: "體力・攻防・敏速根基",
};

const RANDOM_NAMES = [
  "櫻丸", "澄流", "炎核", "朔月", "翡翠", "蒼刃", "琥珀", "霜華",
  "朱音", "雷鳴", "白露", "星砂", "紅蓮", "雪舞", "金烏", "青嵐",
  "紫電", "琉璃", "朝陽", "暮雲", "翠風", "玄武丸", "白虎丸", "鳳雛",
  "月影", "紅葉", "碧波", "陽炎", "銀雪", "蒼穹", "玉藻", "嵐丸",
];

function escHtml(s) {
  return String(s ?? "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
}

function toKanjiGen(n) {
  const map = ["零", "壹", "貳", "參", "肆", "伍", "陸", "柒", "捌", "玖", "拾"];
  if (n >= 0 && n < map.length) return map[n];
  return String(n);
}

function causeOfDeathLabel(m) {
  if (m.alive) return "存世";
  if (m.ranAway) return "離家出走";
  if (m.causeOfDeath === "battle_kia") return "戰死沙場";
  if (m.causeOfDeath === "health_exhausted") return "健康耗盡";
  return "壽終歸砂";
}

function resolveBeastThumb(member, gameData, getBeastPortraitPath, state = null) {
  const bid = member?.parents?.beastId;
  if (typeof bid === "string" && bid.startsWith("ujigami_")) {
    // 與氏神交神所生的孩子：神親肖像用氏神生前的族人模樣
    const god = (state?.ujigamiList || []).find(u => u && u.id === bid) || (state?.ujigamiHonored || []).find(u => u && u.id === bid);
    const look = god?.sourceLook || (state?.members || []).find(m => m && m.id === god?.sourceMemberId) || null;
    if (look) return memberSlimeSrc(look, "assets/slime_v8_rig/" + (look.style === "style2" ? "style2" : "style1") + "/views/front_34/composed_256.png");
  }
  if (member?.parents?.beastThumb) return member.parents.beastThumb;
  const ujiBid = member?.parents?.beastId;
  if ((ujiBid || member?.parents?.beastName) && gameData?.beasts && getBeastPortraitPath) {
    const bname = member?.parents?.beastName;
    const b = gameData.beasts.find(x => (bid && x.id === bid) || (bname && x.name === bname));
    if (b) return getBeastPortraitPath(b);
  }
  return "";
}

function getBeastBirthLine(beast, child, gameData) {
  const scriptBeasts = gameData?.script?.beasts || [];
  const entry = scriptBeasts.find(b => b.id === beast?.id || b.name === beast?.name);
  if (entry?.birth?.length) {
    const raw = entry.birth[Math.floor(Math.random() * entry.birth.length)];
    return String(raw).replaceAll("{child}", child.name).replaceAll("{beast}", beast?.name || "神獸");
  }
  const trait = displayMemberTraits(child)[0] || ((beast?.name || "神獸") + "血紋");
  return "「吾之一縷血脈已凝於此子核心。願【" + child.name + "】承繼" + trait + "，踏破短命之咒。」";
}

// =========================================================================
// 1. 《一族家譜》橫向和紙墨線長卷（含觸控、滑鼠拖曳、鍵盤捲動與節點導覽）
// =========================================================================
let familyCleanup = null;

export function renderFamilyTreeScreen(ctx) {
  const { state, gameData, getBeastPortraitPath, onSelectMember } = ctx;
  const viewport = document.getElementById("family-tree-container");
  if (!viewport || !state) return;

  if (familyCleanup) { familyCleanup(); familyCleanup = null; }

  const members = getFamilyMembers(state);
  if (!members.length) {
    viewport.innerHTML = '<div class="family-empty-note">尚無族人銘刻於家譜。</div>';
    return;
  }

  const byGen = new Map();
  for (const m of members) {
    const g = Math.max(1, Number(m.generation) || 1);
    if (!byGen.has(g)) byGen.set(g, []);
    byGen.get(g).push(m);
  }
  const gens = [...byGen.keys()].sort((a, b) => a - b);
  const livingCount = members.filter(m => m.alive).length;
  const deadCount = members.length - livingCount;

  const colsHtml = gens.map(g => {
    const genMembers = byGen.get(g);
    const nodesHtml = genMembers.map(m => {
      ensureMemberV3Fields(m, 0);
      const pid = m.parents?.slimeParentId || m.parentId || "";
      const parentName = m.parents?.slimeParentName || (pid ? (members.find(x => x.id === pid)?.name || "") : "遠古白核");
      const beastName = m.parents?.beastName || m.beastParent || (g === 1 ? "初代純血" : "");
      const beastThumb = resolveBeastThumb(m, gameData, getBeastPortraitPath, ctx.state);
      const jobName = JOBS[m.job]?.name || "劍士";
      const age = m.ageMonths ?? 0;
      const life = m.lifespanMonths ?? 20;
      const remain = Math.max(0, life - age);
      const statusText = m.alive
        ? ("存世・殘壽 " + remain + "月・健康 " + Math.round(m.health ?? 100))
        : ("故去・" + causeOfDeathLabel(m) + "（享年 " + age + "月）");
      const ougiHtml = m.ougis?.length
        ? ('<div class="fn-ougi">奧義：' + escHtml(m.ougis[0].name) + (m.ougis[0].inheritedFrom ? ("（承自 " + escHtml(m.ougis[0].inheritedFrom) + "）") : "") + '</div>')
        : "";
      const traitsText = displayMemberTraits(m).slice(0, 2).join("・");
      const slimeImg = memberSlimeSrc(m, "assets/slime_v8_rig/" + (m.style || "style1") + "/views/front_34/composed_256.png");
      const beastHtml = beastThumb
        ? ('<img src="' + escHtml(beastThumb) + '" class="fn-beast" alt="' + escHtml(beastName) + '" title="融魂神獸：' + escHtml(beastName) + '" />')
        : ('<span class="fn-pure-seal">' + (g === 1 ? "純血" : "神血") + '</span>');

      return '<div class="family-node-card ' + (m.alive ? "is-alive" : "deceased") + '" tabindex="0" role="button" aria-label="查看 ' + escHtml(m.name) + ' 屬性" data-nid="' + escHtml(m.id) + '" data-pid="' + escHtml(pid) + '">' +
        (m.isHead ? '<span class="hanko-mini fn-head-badge">當主</span>' : "") +
        '<div class="fn-portraits"><img src="' + slimeImg + '" class="pixel-img fn-slime" alt="' + escHtml(m.name) + '" />' + beastHtml + '</div>' +
        '<div class="fn-info">' +
          '<div class="fn-name-row"><strong>' + escHtml(m.name) + '</strong><span class="fn-status ' + (m.alive ? "alive" : "dead") + '">' + (m.alive ? "存世" : causeOfDeathLabel(m)) + '</span></div>' +
          '<div class="fn-meta-line">' + escHtml(jobName) + '・Lv.' + (m.level || 1) + '・' + age + '/' + life + '月</div>' +
          '<div class="fn-lineage">' + (g === 1 ? "初代源流：遠古白核" : ("親：" + escHtml(parentName) + " × 神：" + escHtml(beastName))) + '</div>' +
          '<div class="fn-life-line">' + escHtml(statusText) + '</div>' +
          (traitsText ? ('<div class="fn-traits">核紋：' + escHtml(traitsText) + '</div>') : "") +
          ougiHtml +
          '<div class="fn-inspect-hint">點擊查看 12 軸素質 ▸</div>' +
        '</div></div>';
    }).join("");

    return '<div class="family-gen-col" data-gen="' + g + '">' +
      '<div class="gen-col-header"><span class="hanko-mini">第' + toKanjiGen(g) + '代</span><strong>第 ' + toKanjiGen(g) + ' 世代</strong><span class="gen-col-count">' + genMembers.length + ' 名</span></div>' +
      '<div class="gen-col-nodes">' + nodesHtml + '</div></div>';
  }).join("");

  viewport.innerHTML =
    '<div class="family-summary-strip">' +
      '<span>共 <b>' + gens.length + '</b> 代血脈 ｜ 存世 <b>' + livingCount + '</b> 名 ｜ 歸砂 <b>' + deadCount + '</b> 名</span>' +
      '<span class="family-controls-hint">← → ↑ ↓ 捲動與選擇・Enter 查看屬性・可拖曳長卷</span>' +
    '</div>' +
    '<div class="family-scroll-inner" id="family-scroll-inner">' +
      '<div class="family-canvas-stage" id="family-stage">' +
        '<svg class="family-svg-lines" id="family-lines-svg" aria-hidden="true"></svg>' +
        colsHtml +
      '</div></div>';

  const scrollInner = document.getElementById("family-scroll-inner");
  const stage = document.getElementById("family-stage");

  stage.querySelectorAll(".family-node-card").forEach(card => {
    const open = () => {
      if (onSelectMember) onSelectMember(card.dataset.nid);
    };
    card.addEventListener("click", open);
    card.addEventListener("keydown", (e) => {
      if (e.key === "Enter" || e.key === " ") {
        e.preventDefault();
        open();
      }
    });
  });

  let isDragging = false, startX = 0, startScroll = 0;
  const onPointerDown = (e) => {
    if (e.pointerType === "touch") return;
    if (e.target.closest(".family-node-card")) return;
    isDragging = true;
    startX = e.clientX;
    startScroll = scrollInner.scrollLeft;
    scrollInner.classList.add("is-dragging");
  };
  const onPointerMove = (e) => {
    if (!isDragging) return;
    scrollInner.scrollLeft = startScroll - (e.clientX - startX);
  };
  const onPointerUp = () => {
    if (!isDragging) return;
    isDragging = false;
    scrollInner.classList.remove("is-dragging");
  };
  scrollInner.addEventListener("pointerdown", onPointerDown);
  window.addEventListener("pointermove", onPointerMove);
  window.addEventListener("pointerup", onPointerUp);

  const onKeyDown = (e) => {
    const screen = document.getElementById("screen-family");
    if (!screen || !screen.classList.contains("active")) return;
    if (document.querySelector(".modal:not(.hidden)")) return;
    const cards = Array.from(stage.querySelectorAll(".family-node-card"));
    if (!cards.length) return;
    const activeIdx = cards.indexOf(document.activeElement);
    if (e.key === "ArrowRight") {
      e.preventDefault();
      const next = activeIdx < 0 ? 0 : Math.min(cards.length - 1, activeIdx + 1);
      cards[next].focus({ preventScroll: false });
      cards[next].scrollIntoView({ behavior: "smooth", block: "nearest", inline: "center" });
    } else if (e.key === "ArrowLeft") {
      e.preventDefault();
      const prev = activeIdx < 0 ? 0 : Math.max(0, activeIdx - 1);
      cards[prev].focus({ preventScroll: false });
      cards[prev].scrollIntoView({ behavior: "smooth", block: "nearest", inline: "center" });
    } else if (e.key === "ArrowDown") {
      e.preventDefault();
      scrollInner.scrollBy({ top: 120, behavior: "smooth" });
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      scrollInner.scrollBy({ top: -120, behavior: "smooth" });
    }
  };
  window.addEventListener("keydown", onKeyDown);

  const redraw = () => drawFamilyInkLines();
  window.addEventListener("resize", redraw);

  familyCleanup = () => {
    scrollInner.removeEventListener("pointerdown", onPointerDown);
    window.removeEventListener("pointermove", onPointerMove);
    window.removeEventListener("pointerup", onPointerUp);
    window.removeEventListener("keydown", onKeyDown);
    window.removeEventListener("resize", redraw);
  };

  requestAnimationFrame(() => {
    drawFamilyInkLines();
    setTimeout(drawFamilyInkLines, 160);
  });
}

export function drawFamilyInkLines() {
  const stage = document.getElementById("family-stage");
  const svg = document.getElementById("family-lines-svg");
  if (!stage || !svg) return;
  const w = Math.max(stage.scrollWidth, stage.offsetWidth);
  const h = Math.max(stage.scrollHeight, stage.offsetHeight);
  svg.setAttribute("viewBox", "0 0 " + w + " " + h);
  svg.setAttribute("width", String(w));
  svg.setAttribute("height", String(h));

  const sRect = stage.getBoundingClientRect();
  const nodes = new Map();
  stage.querySelectorAll(".family-node-card").forEach(n => nodes.set(n.dataset.nid, n));

  const paths = [];
  stage.querySelectorAll(".family-node-card").forEach(childEl => {
    const pid = childEl.dataset.pid;
    if (!pid || !nodes.has(pid)) return;
    const pR = nodes.get(pid).getBoundingClientRect();
    const cR = childEl.getBoundingClientRect();
    const x1 = Math.round(pR.right - sRect.left);
    const y1 = Math.round(pR.top + pR.height / 2 - sRect.top);
    const x2 = Math.round(cR.left - sRect.left);
    const y2 = Math.round(cR.top + cR.height / 2 - sRect.top);
    const mx = Math.round((x1 + x2) / 2);
    paths.push('<path d="M ' + x1 + " " + y1 + " C " + mx + " " + y1 + ", " + mx + " " + y2 + ", " + x2 + " " + y2 + '" fill="none" stroke="#5a412d" stroke-width="2.6" stroke-linecap="round" opacity="0.88" />');
    paths.push('<circle cx="' + x1 + '" cy="' + y1 + '" r="3.6" fill="#9a241c" />');
    paths.push('<circle cx="' + x2 + '" cy="' + y2 + '" r="3.6" fill="#c89b3c" stroke="#3b281c" stroke-width="1.2" />');
  });
  svg.innerHTML = paths.join("");
}

// =========================================================================
// 2. 專屬《族人錄・個人情報》介面（12軸心技體×火水風土雙鏈素質＋裝備奧義秘術）
// =========================================================================
function buildTwelveAxisHtml(member, town, opts = {}) {
  const { highlightGodBoost = false, compact = false } = opts;
  const pot = computePotential(member.geneA, member.geneB);
  const stats = computeMemberStats(member, town || { weapon: 1, armor: 1 });
  const parentLabel = member.parents?.slimeParentName || "親代";
  const beastLabel = member.parents?.beastName || "神獸";

  let maxGene = 36;
  for (const d of DIMS) {
    for (const e of ELS) {
      maxGene = Math.max(maxGene, member.geneA?.[d]?.[e] || 0, member.geneB?.[d]?.[e] || 0, pot[d][e] || 0);
    }
  }
  const scaleMax = Math.max(40, Math.ceil(maxGene * 1.12));

  const topGodAxes = new Set();
  if (highlightGodBoost) {
    const diffs = [];
    for (const d of DIMS) {
      for (const e of ELS) {
        const a = member.geneA?.[d]?.[e] ?? 10;
        const b = member.geneB?.[d]?.[e] ?? 10;
        diffs.push({ key: d + "_" + e, diff: b - a, b });
      }
    }
    diffs.sort((x, y) => (y.diff - x.diff) || (y.b - x.b));
    diffs.slice(0, 3).filter(x => x.diff >= 0).forEach(x => topGodAxes.add(x.key));
  }

  const cols = DIMS.map(d => {
    const rows = ELS.map(e => {
      const a = Math.round(member.geneA?.[d]?.[e] ?? 10);
      const b = Math.round(member.geneB?.[d]?.[e] ?? 10);
      const pVal = Math.round(pot[d][e] ?? 10);
      const curVal = Math.round(stats.raw?.[d]?.[e] ?? pVal);
      const pctA = Math.min(100, Math.round((a / scaleMax) * 100));
      const pctB = Math.min(100, Math.round((b / scaleMax) * 100));
      const aDom = a >= b;
      const isTopGod = topGodAxes.has(d + "_" + e);
      const elColor = EL_COLORS[e];

      return '<div class="axis-row ' + (isTopGod ? "god-boost-row" : "") + '">' +
        '<div class="axis-head">' +
          '<span class="axis-el-pill" style="background:' + elColor + '">' + EL_LABELS[e] + '</span>' +
          '<span class="axis-cur-val" title="目前實戰數值（含等級成長與年齡階段）">實值 <b>' + curVal + '</b></span>' +
          '<span class="axis-pot-val" title="雙鏈合成素質潛力">素質 ' + pVal + '</span>' +
          (isTopGod ? '<span class="god-boost-tag">★神血優勢</span>' : "") +
        '</div>' +
        '<div class="gene-dual-bars">' +
          '<div class="gene-bar-line ' + (aDom ? "is-expressed" : "is-latent") + '" title="親代遺傳鏈（' + escHtml(parentLabel) + '）：' + a + (aDom ? "［表出］" : "［潛在］") + '">' +
            '<span class="gb-tag gb-parent">' + (aDom ? "表" : "潛") + '親</span>' +
            '<div class="gb-track"><i class="gb-fill-parent" style="width:' + pctA + '%"></i></div>' +
            '<span class="gb-num">' + a + '</span>' +
          '</div>' +
          '<div class="gene-bar-line ' + (!aDom ? "is-expressed" : "is-latent") + '" title="神獸遺傳鏈（' + escHtml(beastLabel) + '）：' + b + (!aDom ? "［表出］" : "［潛在］") + '">' +
            '<span class="gb-tag gb-god">' + (!aDom ? "表" : "潛") + '神</span>' +
            '<div class="gb-track"><i class="gb-fill-god" style="width:' + pctB + '%"></i></div>' +
            '<span class="gb-num">' + b + '</span>' +
          '</div>' +
        '</div></div>';
    }).join("");

    return '<div class="axis-dim-card">' +
      '<div class="axis-dim-head"><span class="hanko-mini">' + DIM_LABELS[d] + '</span><div><strong>' + DIM_LABELS[d] + '之素質</strong><small>' + DIM_SUBTITLES[d] + '</small></div></div>' +
      '<div class="axis-rows">' + rows + '</div></div>';
  }).join("");

  return '<div class="gene-legend-bar ' + (compact ? "compact" : "") + '">' +
    '<span><i class="lg-dot lg-parent"></i> 親代鏈（' + escHtml(parentLabel) + '）</span>' +
    '<span><i class="lg-dot lg-god"></i> 神獸鏈（' + escHtml(beastLabel) + '）</span>' +
    '<span><b>表</b>＝主導表出素質 ｜ <b>潛</b>＝潛在待隔代遺傳 ｜ <b>實值</b>＝當前戰力數值</span>' +
    '</div><div class="twelve-axis-grid ' + (compact ? "compact" : "") + '">' + cols + '</div>';
}

let statusKeyCleanup = null;

export function renderMemberStatusScreen(ctx) {
  const {
    state, memberId, returnScreen = "screen-hub",
    gameData, getBeastPortraitPath,
    onSwitchMember, onBack, onOpenEquip,
  } = ctx;

  const container = document.getElementById("member-status-body");
  if (!container || !state || !state.members?.length) return;

  if (statusKeyCleanup) { statusKeyCleanup(); statusKeyCleanup = null; }

  const members = state.members;
  let idx = members.findIndex(m => m.id === memberId);
  if (idx < 0) idx = 0;
  const m = members[idx];
  ensureMemberV3Fields(m, idx);

  const total = getMemberTotalStats(m, state.heirlooms || []);
  const phase = getAgePhase(m);
  const hStat = getHealthStatus(m);
  const job = JOBS[m.job] || JOBS.swordsman;
  const age = m.ageMonths ?? 0;
  const life = m.lifespanMonths ?? 20;
  const remain = Math.max(0, life - age);
  const hpNow = Math.min(total.maxHp, m.stats?.hp ?? total.maxHp);
  const mpNow = Math.min(total.maxMp, m.stats?.mp ?? total.maxMp);
  const hpPct = Math.max(0, Math.min(100, Math.round((hpNow / Math.max(1, total.maxHp)) * 100)));
  const mpPct = Math.max(0, Math.min(100, Math.round((mpNow / Math.max(1, total.maxMp)) * 100)));
  const hVal = Math.max(0, Math.min(100, Math.round(m.health ?? 100)));
  const loy = Math.max(0, Math.min(100, Math.round(m.loyalty ?? 80)));
  const expPct = Math.max(0, Math.min(100, Math.round(((m.exp || 0) / Math.max(1, m.nextExp || 50)) * 100)));

  const slimeImg = memberSlimeSrc(m, "assets/slime_v8_rig/" + (m.style || "style1") + "/views/front_34/composed_256.png");
  const beastThumb = resolveBeastThumb(m, gameData, getBeastPortraitPath, ctx.state);
  const parentName = m.parents?.slimeParentName || "遠古白核";
  const beastName = m.parents?.beastName || "初代純血";

  const switcherEl = document.getElementById("ms-member-counter");
  if (switcherEl) switcherEl.textContent = (idx + 1) + " / " + members.length + "（" + m.name + "）";

  const prevBtn = document.getElementById("btn-ms-prev");
  const nextBtn = document.getElementById("btn-ms-next");
  const backBtn = document.getElementById("btn-ms-back");

  const goPrev = () => {
    const pIdx = (idx - 1 + members.length) % members.length;
    onSwitchMember(members[pIdx].id, returnScreen);
  };
  const goNext = () => {
    const nIdx = (idx + 1) % members.length;
    onSwitchMember(members[nIdx].id, returnScreen);
  };
  if (prevBtn) prevBtn.onclick = goPrev;
  if (nextBtn) nextBtn.onclick = goNext;
  if (backBtn) backBtn.onclick = () => onBack(returnScreen);

  const eqSlots = [
    { key: "weapon", label: "武器" },
    { key: "armor", label: "防具" },
    { key: "accessory", label: "飾品" },
  ];
  const equipHtml = eqSlots.map(sl => {
    const itemId = m.equipment?.[sl.key];
    const item = itemId ? getItemById(itemId, state.heirlooms || []) : null;
    if (!item) {
      return '<div class="ms-eq-row empty"><span class="ms-eq-slot">' + sl.label + '</span><span class="ms-eq-name">未裝備</span></div>';
    }
    const statParts = [];
    if (item.stats?.atk) statParts.push("攻+" + item.stats.atk);
    if (item.stats?.def) statParts.push("防+" + item.stats.def);
    if (item.stats?.mag) statParts.push("術+" + item.stats.mag);
    if (item.stats?.spd) statParts.push("速+" + item.stats.spd);
    if (item.stats?.maxHp) statParts.push("體+" + item.stats.maxHp);
    return '<div class="ms-eq-row"><span class="ms-eq-slot">' + sl.label + '</span>' +
      (item.icon ? ('<img src="' + escHtml(item.icon) + '" class="pixel-img ms-eq-icon" alt="" />') : "") +
      '<div class="ms-eq-info"><strong>' + (item.isHeirloom ? "★" : "") + escHtml(item.name) + '</strong><small>' + escHtml(statParts.join("・") || item.desc || "") + '</small>' + (item.isHeirloom && item.specialEffect ? '<small class="ms-eq-heirloom">' + escHtml(item.specialEffect) + '</small>' : '') + '</div></div>';
  }).join("");

  const ougiHtml = (m.ougis && m.ougis.length)
    ? m.ougis.map(o => {
        const info = getOugiDetailInfo(o);
        return '<div class="ms-ougi-card"><div class="ms-ougi-head"><strong>' + escHtml(o.name) + '</strong><span class="hanko-mini">健康 -' + (info.healthCost || o.healthCost || 8) + '</span></div>' +
          '<small>' + escHtml(info.desc || o.desc || "氏族秘傳奧義") + (o.inheritedFrom ? (" ｜ 承自 " + escHtml(o.inheritedFrom)) : "") + '</small></div>';
      }).join("")
    : '<div class="ms-empty-muted">尚未開創或繼承氏族奧義（於 0～1 月齡由同職業親代訓育或戰鬥覺醒可得）</div>';

  const spellIds = Array.isArray(m.learnedSpells) ? m.learnedSpells : [];
  const spellsHtml = spellIds.length
    ? ('<div class="ms-spell-chips">' + spellIds.map(sid => {
        const sp = getSpellById(sid);
        if (!sp) return "";
        const c = EL_COLORS[sp.element] || "#5a4636";
        return '<span class="ms-spell-chip" style="border-color:' + c + '" title="' + escHtml(sp.desc || "") + '"><i style="background:' + c + '">' + (EL_LABELS[sp.element] || "術") + '</i>' + escHtml(sp.name) + ' <small>MP' + (sp.mpCost || 4) + '</small></span>';
      }).join("") + '</div>')
    : '<div class="ms-empty-muted">尚未習得秘術（持有術之卷物且心技素質達標時，於翌月初自動習得）</div>';

  const bodySwatch = m.colors?.body || "#9CD4FF";
  const coreSwatch = m.colors?.core || "#FFD873";
  const traitsHtml = displayMemberTraits(m).map(t => '<span class="ms-trait-tag">' + escHtml(t) + '</span>').join("");

  container.innerHTML =
    '<div class="ms-layout">' +
      '<aside class="ms-profile-pane washi-scroll-box">' +
        '<div class="ms-portrait-stage">' +
          (m.isHead ? '<span class="hanko-seal ms-head-seal">當主</span>' : "") +
          '<span class="ms-status-pill ' + (m.alive ? "alive" : "dead") + '">' + (m.alive ? "存世" : causeOfDeathLabel(m)) + '</span>' +
          '<img src="' + slimeImg + '" class="pixel-img ms-big-sprite" alt="' + escHtml(m.name) + '" />' +
          '<div class="ms-dna-swatches"><span title="體表色"><i style="background:' + escHtml(bodySwatch) + '"></i>體色</span><span title="核心色"><i style="background:' + escHtml(coreSwatch) + '"></i>核紋</span></div>' +
        '</div>' +
        '<div class="ms-identity-head">' +
          '<h3>' + escHtml(m.name) + '</h3>' +
          '<div class="ms-sub-badges"><span class="hanko-mini">第' + toKanjiGen(m.generation || 1) + '代</span><span>' + escHtml(job.name) + '</span><span>' + getTribeName(m.style) + '</span><span>' + (m.row === "front" ? "前列" : "後列") + '</span></div>' +
          '<div class="ms-personality">性情：<b>' + escHtml(m.personalityLabel || "沉著冷靜") + '</b></div>' +
          (traitsHtml ? ('<div class="ms-traits-row">' + traitsHtml + '</div>') : "") +
          blessingStatusHtml(m, escHtml) +
          ancestorBlessingTotalHtml(state) +
        '</div>' +
        '<div class="ms-parents-box">' +
          (beastThumb ? ('<img src="' + escHtml(beastThumb) + '" class="ms-beast-thumb" alt="' + escHtml(beastName) + '" />') : "") +
          '<div><div class="ms-parents-label">血脈淵源</div><div class="ms-parents-names">' + escHtml(parentName) + ' × <b>' + escHtml(beastName) + '</b></div>' +
            (m.birthMonth ? ('<small>誕生於 ' + escHtml(m.birthMonth) + '</small>') : "") +
          '</div></div>' +
        '<div class="ms-vitals-list">' +
          '<div class="ms-vital-row"><span>體力 HP</span><div class="ms-bar"><i style="width:' + hpPct + '%;background:#b82c22"></i></div><b>' + hpNow + ' / ' + total.maxHp + '</b></div>' +
          '<div class="ms-vital-row"><span>技力 MP</span><div class="ms-bar"><i style="width:' + mpPct + '%;background:#2d6fa3"></i></div><b>' + mpNow + ' / ' + total.maxMp + '</b></div>' +
          '<div class="ms-vital-row"><span>健康度</span><div class="ms-bar"><i style="width:' + hVal + '%;background:' + (hVal < 45 ? "#c53a28" : "#2f8f5b") + '"></i></div><b>' + hVal + '（' + escHtml(hStat.label) + '）</b></div>' +
          '<div class="ms-vital-row"><span>忠誠度</span><div class="ms-bar"><i style="width:' + loy + '%;background:' + (loy < 35 ? "#c53a28" : "#c89b3c") + '"></i></div><b>' + loy + ' / 100</b></div>' +
          '<div class="ms-vital-row"><span>戰勝點 Lv.' + (m.level || 1) + '</span><div class="ms-bar"><i style="width:' + expPct + '%;background:#7c5a38"></i></div><b>' + (m.exp || 0) + ' / ' + (m.nextExp || 50) + '</b></div>' +
        '</div>' +
        '<div class="ms-lifespan-box ' + (phase.danger ? "danger" : "") + '">' +
          '<div><span>已歷月齡</span><b>' + age + ' 個月</b></div>' +
          '<div><span>殘餘壽命</span><b>' + (m.alive ? ("約 " + remain + " 個月") : "已歸時砂") + '</b></div>' +
          '<div><span>人生階段</span><b>' + escHtml(phase.label) + '</b></div>' +
        '</div>' +
        '<div class="ms-combat-grid">' +
          '<div><span>攻擊</span><b>' + total.atk + '</b></div>' +
          '<div><span>防禦</span><b>' + total.def + '</b></div>' +
          '<div><span>術力</span><b>' + total.mag + '</b></div>' +
          '<div><span>敏速</span><b>' + total.spd + '</b></div>' +
        '</div>' +
      '</aside>' +
      '<main class="ms-detail-pane">' +
        memberClassCard(m) +
        '<section class="ms-panel washi-scroll-box">' +
          '<div class="ms-panel-head"><h4>十二軸心・技・體 雙鏈遺傳素質</h4><span class="ms-panel-sub">對照親代與神獸遺傳基因條及當前成長實值</span></div>' +
          buildTwelveAxisHtml(m, state.town) +
        '</section>' +
        '<div class="ms-bottom-grid">' +
          '<section class="ms-panel washi-scroll-box">' +
            '<div class="ms-panel-head"><h4>隨身武具</h4>' + (m.alive && onOpenEquip ? '<button id="btn-ms-open-equip" class="btn-wood-sm">前往行囊換裝</button>' : "") + '</div>' +
            '<div class="ms-eq-list">' + equipHtml + '</div>' +
          '</section>' +
          '<section class="ms-panel washi-scroll-box">' +
            '<div class="ms-panel-head"><h4>氏族奧義與秘術</h4><span class="ms-panel-sub">奧義 ' + (m.ougis?.length || 0) + ' 式・術法 ' + spellIds.length + ' 種</span></div>' +
            '<div class="ms-ougi-list">' + ougiHtml + '</div>' +
            '<div class="ms-spells-wrap"><div class="ms-sub-heading">已習得秘術</div>' + spellsHtml + '</div>' +
          '</section>' +
        '</div>' +
      '</main>' +
    '</div>';

  // 窄螢幕將職業說明移到族人姓名下方
  if (window.matchMedia("(max-width: 980px)").matches) {
    container.querySelector(".ms-identity-head")?.insertAdjacentElement("afterend", container.querySelector(".cg-member"));
  }

  const eqBtn = document.getElementById("btn-ms-open-equip");
  if (eqBtn && onOpenEquip) eqBtn.onclick = () => onOpenEquip(m.id);

  const onKey = (e) => {
    const screen = document.getElementById("screen-member-status");
    if (!screen || !screen.classList.contains("active")) return;
    if (document.querySelector(".modal:not(.hidden)")) return;
    const tag = (e.target?.tagName || "").toLowerCase();
    if (tag === "input" || tag === "textarea" || tag === "select") return;
    if (e.key === "ArrowLeft" || e.key === "[") { e.preventDefault(); goPrev(); }
    else if (e.key === "ArrowRight" || e.key === "]") { e.preventDefault(); goNext(); }
    else if (e.key === "Escape") { e.preventDefault(); onBack(returnScreen); }
  };
  window.addEventListener("keydown", onKey);
  statusKeyCleanup = () => window.removeEventListener("keydown", onKey);
}

// =========================================================================
// 3. 交神後《神嗣降臨・命名與血脈揭示儀式》
// =========================================================================
export function queueBirthRevealEvents(entries, ctx, onAllDone) {
  if (!entries || !entries.length) {
    if (onAllDone) onAllDone();
    return;
  }
  const modal = document.getElementById("modal-birth-reveal");
  const body = document.getElementById("birth-reveal-body");
  if (!modal || !body) {
    if (onAllDone) onAllDone();
    return;
  }

  const queue = entries.slice();
  const { state, gameData, getBeastPortraitPath, onChildConfirmed } = ctx;

  const showNext = () => {
    if (!queue.length) {
      modal.classList.add("hidden");
      if (onAllDone) onAllDone();
      return;
    }
    const { child, parent, beast } = queue.shift();
    ensureMemberV3Fields(child, state.members.length);
    const slimeImg = memberSlimeSrc(child, "assets/slime_v8_rig/" + (child.style || "style1") + "/views/front_34/composed_256.png");
    const beastThumb = resolveBeastThumb(child, gameData, getBeastPortraitPath, ctx.state);
    const birthLine = getBeastBirthLine(beast, child, gameData);
    const unlockedJobs = (state.unlockedJobs && state.unlockedJobs.length) ? state.unlockedJobs : STARTER_JOB_IDS;
    const jobOptions = JOB_LIST
      .filter(j => unlockedJobs.includes(j.id) || j.id === child.job)
      .map(j => '<option value="' + j.id + '" ' + (j.id === child.job ? "selected" : "") + '>' + escHtml(j.name) + '（' + (j.preferredRow === "front" ? "前列" : "後列") + '）</option>')
      .join("");
    const traitsHtml = displayMemberTraits(child).map(t => '<span class="ms-trait-tag">' + escHtml(t) + '</span>').join("");

    body.innerHTML =
      '<div class="birth-hero-row">' +
        '<div class="birth-sprite-card">' +
          '<span class="hanko-mini">第' + toKanjiGen(child.generation || 2) + '代・新嗣</span>' +
          '<img src="' + slimeImg + '" class="pixel-img birth-big-sprite" alt="' + escHtml(child.name) + '" />' +
          '<div class="ms-traits-row">' + traitsHtml + '</div>' +
        '</div>' +
        '<div class="birth-story-col">' +
          '<div class="birth-parents-banner">' +
            (beastThumb ? ('<img src="' + escHtml(beastThumb) + '" class="birth-beast-portrait" alt="' + escHtml(beast?.name || "") + '" />') : "") +
            '<div><div class="birth-lineage-title">' + escHtml(parent?.name || "親代") + ' × <b>' + escHtml(beast?.name || "神獸") + '</b> 之子降臨屋敷！</div>' +
            '<p class="birth-god-quote">' + escHtml(birthLine) + '</p></div>' +
          '</div>' +
          '<div class="birth-meta-pills">' +
            '<span>壽元：<b>' + child.lifespanMonths + ' 個月</b></span>' +
            '<span>性情：<b>' + escHtml(child.personalityLabel || "沉著冷靜") + '</b></span>' +
            '<span>狀態：<b>0 月齡（留家訓育期）</b></span>' +
          '</div>' +
          blessingBirthHtml(child, escHtml) +
          '<div class="birth-naming-form">' +
            '<label class="birth-field"><span>為新生族人命名</span><div class="birth-name-input-row"><input id="birth-input-name" type="text" maxlength="10" value="' + escHtml(child.name) + '" placeholder="輸入名字" /><button id="btn-birth-random-name" type="button" class="btn-wood-sm">🎲 隨機取名</button></div></label>' +
            '<label class="birth-field"><span>初任職業</span><select id="birth-select-job">' + jobOptions + '</select></label>' +
          '</div>' +
        '</div>' +
      '</div>' +
      '<div id="birth-class-card" aria-live="polite">' + birthClassCard(child.job, parent) + '</div>' +
      '<div class="birth-genes-section">' +
        '<div class="ms-panel-head"><h4>神獸 × 親代 十二軸遺傳素質對照</h4><span class="ms-panel-sub">一眼看清神明賜予的優勢素質與親代傳承底蘊</span></div>' +
        buildTwelveAxisHtml(child, state.town, { highlightGodBoost: true, compact: true }) +
      '</div>' +
      '<div class="birth-footer-actions">' +
        '<span class="birth-queue-hint">' + (queue.length ? ("尚有 " + queue.length + " 位新生兒待命名") : "命名完成後將正式銘刻入《一族家譜》") + '</span>' +
        '<button id="btn-birth-confirm" class="btn-hanko btn-lg">✓ 命名完成・迎入屋敷</button>' +
      '</div>';

    modal.classList.remove("hidden");

    const nameInput = document.getElementById("birth-input-name");
    const randBtn = document.getElementById("btn-birth-random-name");
    const jobSel = document.getElementById("birth-select-job");
    const confirmBtn = document.getElementById("btn-birth-confirm");

    if (randBtn && nameInput) {
      randBtn.onclick = () => {
        const pick = RANDOM_NAMES[Math.floor(Math.random() * RANDOM_NAMES.length)];
        nameInput.value = pick;
        nameInput.focus();
      };
    }

    const confirm = () => {
      const cleanName = (nameInput?.value || "").trim().slice(0, 10) || child.name;
      const chosenJob = jobSel?.value || child.job;
      child.name = cleanName;
      if (JOBS[chosenJob]) {
        child.job = chosenJob;
        child.row = JOBS[chosenJob].preferredRow || child.row;
      }
      child.stats = computeMemberStats(child, state.town);
      if (onChildConfirmed) onChildConfirmed(child, parent, beast);
      showNext();
    };

    if (jobSel) {
      const updateClassCard = () => {
        const host = document.getElementById("birth-class-card");
        if (!host || !JOBS[jobSel.value]) return;
        const wasOpen = !!host.querySelector('[data-cg-toggle][aria-expanded="true"]');
        host.innerHTML = birthClassCard(jobSel.value, parent);
        const btn = host.querySelector("[data-cg-toggle]");
        if (wasOpen && btn) btn.click();
        host.dataset.job = jobSel.value;
      };
      const host = document.getElementById("birth-class-card");
      if (host) host.dataset.job = jobSel.value;
      const sync = () => {
        const h = document.getElementById("birth-class-card");
        if (h && h.dataset.job !== jobSel.value) updateClassCard();
      };
      jobSel.addEventListener("change", sync);
      jobSel.addEventListener("input", sync);
    }

    if (confirmBtn) confirmBtn.onclick = confirm;
    if (nameInput) {
      nameInput.focus();
      nameInput.select();
      nameInput.onkeydown = (e) => {
        if (e.key === "Enter") { e.preventDefault(); confirm(); }
      };
    }
  };

  showNext();
}
