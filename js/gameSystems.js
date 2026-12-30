// gameSystems.js — v0.4.0 職業射程、合體詠唱、自創奧義完整規格、實體像素裝備庫(含時光之笛/熱狂火炬/特注傳家寶)與神獸神諭語錄

export const JOBS = Object.freeze({
  swordsman: {
    id: "swordsman",
    name: "劍士",
    seal: "劍",
    preferredRow: "front",
    rangeDesc: "前列近戰高傷（可斬敵前列，前列倒光後斬後列）",
    atkBonus: 6, defBonus: 4, magBonus: 0, spdBonus: 2,
    rangeType: "melee_front",
  },
  lancer: {
    id: "lancer",
    name: "長槍",
    seal: "槍",
    preferredRow: "front",
    rangeDesc: "前列貫穿突刺（一擊同時貫穿敵方前＋後列）",
    atkBonus: 4, defBonus: 3, magBonus: 1, spdBonus: 4,
    rangeType: "pierce_line",
  },
  archer: {
    id: "archer",
    name: "弓手",
    seal: "弓",
    preferredRow: "back",
    rangeDesc: "遠程狙擊（站後列亦無視前排，直狙後列【大將】）",
    atkBonus: 5, defBonus: 0, magBonus: 2, spdBonus: 6,
    rangeType: "snipe_any",
  },
  cannon: {
    id: "cannon",
    name: "大筒",
    seal: "砲",
    preferredRow: "back",
    rangeDesc: "全體轟炸（大口徑靈砲一舉覆蓋敵方全體）",
    atkBonus: 2, defBonus: 1, magBonus: 7, spdBonus: -1,
    rangeType: "aoe_all",
  },
});

export const JOB_LIST = Object.values(JOBS);

export const COMBO_SPELLS = Object.freeze({
  fire:  { id: "fire",  name: "火・烈焰陣", element: "火", color: "#d63b2f", glow: "rgba(214,59,47,0.45)", mpCost: 6, basePower: 34, chantLine: "聚炎於核，以烈火焚盡邪穢！" },
  water: { id: "water", name: "水・蒼濤陣", element: "水", color: "#2b6cb0", glow: "rgba(43,108,176,0.45)", mpCost: 6, basePower: 32, chantLine: "引滄溟之濤，蕩滌前方妖魔！" },
  wind:  { id: "wind",  name: "風・櫻嵐陣", element: "風", color: "#c95b7a", glow: "rgba(201,91,122,0.45)", mpCost: 6, basePower: 33, chantLine: "化萬千櫻刃，隨疾風斬斷退路！" },
  earth: { id: "earth", name: "土・巖崩陣", element: "土", color: "#b7882c", glow: "rgba(183,136,44,0.45)", mpCost: 6, basePower: 36, chantLine: "喚大地金巖，鎮壓眼前強敵！" },
});

export const COMBO_MULTIPLIER = Object.freeze({
  1: 1.25,
  2: 2.6,
  3: 4.5,
  4: 7.0,
});

// 原作完整欄位：id, name, slot, job, tier, element, specialEffect, sellPrice, icon, stats, desc
export const ITEMS_CATALOG = Object.freeze([
  // 劍士武器
  { id: "wp_sw_1", name: "赤鐵雙手大劍", slot: "weapon", job: "swordsman", tier: 1, element: "無", specialEffect: "無特殊效果（穩健重斬）", sellPrice: 45, icon: "assets/items/032_雙手巨劍.png", stats: { atk: 6 }, desc: "厚實赤鐵鍛造的劍士大劍，刃身沉穩，適合初出茅廬的劍士斬破敵方前衛。" },
  { id: "wp_sw_2", name: "斬馬太刀", slot: "weapon", job: "swordsman", tier: 2, element: "風", specialEffect: "疾風一閃・會心率微升", sellPrice: 95, icon: "assets/items/034_斬馬大刀.png", stats: { atk: 11, spd: 2 }, desc: "鋒利無匹的長刀，收刀與斬擊行雲流水，一閃足以破甲。" },
  { id: "wp_sw_3", name: "精鍛斬馬刀", slot: "weapon", job: "swordsman", tier: 3, element: "火", specialEffect: "對妖鬼特攻 +15%", sellPrice: 170, icon: "assets/items/038_精鍛斬馬大刀.png", stats: { atk: 16, spd: 3 }, desc: "百煉成鋼的精鍛名刀，刀身隱現朱紅炎光，專斬迷宮妖鬼。" },
  { id: "wp_sw_4", name: "名匠雙手巨劍", slot: "weapon", job: "swordsman", tier: 4, element: "土", specialEffect: "重鎧壓制・防禦同步提升", sellPrice: 280, icon: "assets/items/040_名匠雙手巨劍.png", stats: { atk: 23, def: 3 }, desc: "城下名匠傾注魂火所鑄，重斬足以裂石，架刀亦可護身。" },
  { id: "wp_sw_5", name: "神符煉魔大劍", slot: "weapon", job: "swordsman", tier: 5, element: "火", specialEffect: "對【大將】特攻 +25%・附帶術力增幅", sellPrice: 450, icon: "assets/items/126_煉魔符機大劍.png", stats: { atk: 30, mag: 6 }, desc: "刻滿古神符紋的傳說大劍，出鞘時赤炎翻湧，專斬諸界大將。" },
  // 長槍武器
  { id: "wp_ln_1", name: "破陣長刃槍", slot: "weapon", job: "lancer", tier: 1, element: "無", specialEffect: "前後貫穿突刺（可直穿後列）", sellPrice: 48, icon: "assets/items/033_巨刃.png", stats: { atk: 6, spd: 2 }, desc: "適合貫穿敵方前後兩列的長柄利刃，為長槍手基本裝備。" },
  { id: "wp_ln_2", name: "精鍛貫雲槍", slot: "weapon", job: "lancer", tier: 2, element: "風", specialEffect: "先制身法強化・貫穿傷害穩定", sellPrice: 105, icon: "assets/items/037_精鍛巨刃.png", stats: { atk: 12, spd: 4 }, desc: "槍尖流轉寒光，突刺如疾風直貫敵陣深處。" },
  { id: "wp_ln_3", name: "灰岩破甲長槍", slot: "weapon", job: "lancer", tier: 3, element: "土", specialEffect: "破甲重擊・對重裝敵人傷害 +20%", sellPrice: 185, icon: "assets/items/039_精鍛灰岩重劍.png", stats: { atk: 18, def: 4 }, desc: "沉重如山的秘岩長槍，揮刺之間貫穿重甲如紙。" },
  { id: "wp_ln_4", name: "聖紋貫日神槍", slot: "weapon", job: "lancer", tier: 4, element: "水", specialEffect: "神域祝禱・對怨靈妖魔特攻 +20%", sellPrice: 310, icon: "assets/items/063_朝聖者之杖.png", stats: { atk: 24, mag: 6 }, desc: "纏繞神域祝禱之力的聖紋長槍，一擊貫穿陣線震懾全場。" },
  // 弓手武器
  { id: "wp_ar_1", name: "樺木和弓", slot: "weapon", job: "archer", tier: 1, element: "無", specialEffect: "無視前排直狙後列【大將】", sellPrice: 45, icon: "assets/items/051_樺木長弓.png", stats: { atk: 6, spd: 3 }, desc: "輕巧靈敏的入門和弓，可安穩站於後排精準狙擊敵方大將。" },
  { id: "wp_ar_2", name: "紫杉強弓", slot: "weapon", job: "archer", tier: 2, element: "風", specialEffect: "疾矢追風・出手速度大幅提升", sellPrice: 100, icon: "assets/items/052_紫杉長弓.png", stats: { atk: 11, spd: 5 }, desc: "彈性絕佳的紫杉古木弓，弦放之間箭矢疾如流星。" },
  { id: "wp_ar_3", name: "龍骨狙擊長弓", slot: "weapon", job: "archer", tier: 3, element: "風", specialEffect: "對大將必殺率提升・對飛行妖魔 +20%", sellPrice: 190, icon: "assets/items/056_精鍛龍骨長弓.png", stats: { atk: 18, spd: 6 }, desc: "取遠古龍骨雕琢而成的長弓，專為斬首敵方大將而生。" },
  { id: "wp_ar_4", name: "名匠破雲神弓", slot: "weapon", job: "archer", tier: 4, element: "水", specialEffect: "破雲貫穿・高命中狙擊", sellPrice: 300, icon: "assets/items/058_名匠長弓.png", stats: { atk: 25, spd: 8 }, desc: "百步穿楊的名匠傑作，弦響之際便已分出勝負。" },
  { id: "wp_ar_5", name: "金石符導神弓", slot: "weapon", job: "archer", tier: 5, element: "火", specialEffect: "符紋導矢・攻擊與術法雙重特化", sellPrice: 460, icon: "assets/items/129_金石符導弓.png", stats: { atk: 31, mag: 8, spd: 8 }, desc: "金箔與符石導引箭勢的頂級神弓，箭落必穿妖核。" },
  // 大筒武器
  { id: "wp_cn_1", name: "祈禱靈筒", slot: "weapon", job: "cannon", tier: 1, element: "火", specialEffect: "散彈全體轟擊（覆蓋敵全軍）", sellPrice: 55, icon: "assets/items/059_見習祈禱杖.png", stats: { mag: 7, atk: 3 }, desc: "匯聚靈力轟擊敵方全體的初階大筒，掃蕩雜魚效率極佳。" },
  { id: "wp_cn_2", name: "日輪轟雷筒", slot: "weapon", job: "cannon", tier: 2, element: "火", specialEffect: "日輪炎爆・對水屬性敵人增傷", sellPrice: 120, icon: "assets/items/062_日輪短杖.png", stats: { mag: 13, atk: 5 }, desc: "銘刻日輪紋章的靈砲，砲口火光耀目震懾妖魔。" },
  { id: "wp_cn_3", name: "白金聖炎大筒", slot: "weapon", job: "cannon", tier: 3, element: "水", specialEffect: "聖炎彈幕・合體詠唱威力微升", sellPrice: 210, icon: "assets/items/066_白金聖杖.png", stats: { mag: 20, atk: 8 }, desc: "白金鑄造的巨型靈筒，彈幕覆蓋整個戰場無所遁形。" },
  { id: "wp_cn_4", name: "藍晶煉爐神筒", slot: "weapon", job: "cannon", tier: 5, element: "水", specialEffect: "禁忌靈砲・全場毀滅砲擊", sellPrice: 480, icon: "assets/items/127_藍晶煉爐杖.png", stats: { mag: 29, atk: 10 }, desc: "內置藍晶核心的禁忌神砲，一發足以震山撼地。" },
  // 防具
  { id: "ar_1", name: "旅人和風布衣", slot: "armor", tier: 1, element: "無", specialEffect: "輕便耐穿（全職業通用）", sellPrice: 40, icon: "assets/items/068_旅人布衣.png", stats: { def: 5, maxHp: 12 }, desc: "輕便耐穿的旅途常服，能為初入迷宮的史萊姆抵擋皮肉之傷。" },
  { id: "ar_2", name: "赤岩鎖子羽織", slot: "armor", tier: 2, element: "土", specialEffect: "減輕物理斬擊傷害", sellPrice: 90, icon: "assets/items/070_赤岩鎖衣.png", stats: { def: 10, maxHp: 22 }, desc: "赤鐵環扣編織的輕鎧羽織，兼顧防禦與靈活身法。" },
  { id: "ar_3", name: "水晶靈紋胸甲", slot: "armor", tier: 3, element: "水", specialEffect: "靈紋護體・同步提升術法抗性", sellPrice: 175, icon: "assets/items/071_水晶胸甲.png", stats: { def: 16, mag: 4, maxHp: 32 }, desc: "折射靈光的晶甲，大幅減輕妖魔重擊與術法侵蝕。" },
  { id: "ar_4", name: "監視者重鎧", slot: "armor", tier: 4, element: "土", specialEffect: "不動如山・體力上限大幅強化", sellPrice: 290, icon: "assets/items/072_監視者重鎧.png", stats: { def: 22, maxHp: 48 }, desc: "古神殿守衛留下的厚重戰鎧，穿戴後宛如銅牆鐵壁。" },
  { id: "ar_5", name: "黑煉符殼神甲", slot: "armor", tier: 5, element: "火", specialEffect: "黑檀神符加護・全屬性防護", sellPrice: 460, icon: "assets/items/122_黑煉符殼甲.png", stats: { def: 28, mag: 6, maxHp: 64 }, desc: "黑檀符紋加護的頂尖寶甲，唯有勇闖深層迷宮者方可得見。" },
  // 飾品
  { id: "ac_1", name: "銀紋疾風戒", slot: "accessory", tier: 1, element: "風", specialEffect: "步履生風・搶佔先制行動順序", sellPrice: 55, icon: "assets/items/084_銀戒指.png", stats: { spd: 6 }, desc: "戴上後步履生風，在戰場上能搶先敵人一步出招。" },
  { id: "ac_2", name: "水晶靈核戒", slot: "accessory", tier: 2, element: "水", specialEffect: "增幅合體詠唱與術法傷害", sellPrice: 115, icon: "assets/items/086_水晶戒指.png", stats: { mag: 9, spd: 4 }, desc: "能與史萊姆靈核共振的晶戒，顯著提升術法與合體詠唱威力。" },
  { id: "ac_3", name: "水晶鎮魂護符", slot: "accessory", tier: 3, element: "水", specialEffect: "鎮魂護核・降低戰敗健康度耗損", sellPrice: 195, icon: "assets/items/091_水晶護符.png", stats: { def: 10, maxHp: 25 }, desc: "守護一族魂核不滅的淨化護符，深受年邁族人珍視。" },
  { id: "ac_4", name: "監視者之眼", slot: "accessory", tier: 4, element: "風", specialEffect: "洞察破綻・大幅強化攻擊與速度", sellPrice: 310, icon: "assets/items/092_監視者之眼.png", stats: { atk: 12, spd: 8 }, desc: "能看穿敵方大將弱點的秘寶飾品，斬首戰術核心裝備。" },
  { id: "ac_5", name: "福緣幸運石", slot: "accessory", tier: 2, element: "土", specialEffect: "全能力均衡提升・戰意高昂", sellPrice: 110, icon: "assets/items/097_幸運石.png", stats: { atk: 4, def: 4, spd: 4 }, desc: "深受族人喜愛的護身石，佩戴時攻守敏均衡強化。" },
  // 消耗品與迷宮探索秘寶
  { id: "cs_time_flute", name: "時光回溯之笛", slot: "consumable", exploreItem: true, tier: 2, element: "風", specialEffect: "迷宮專用：倒轉恢復 2 格火把時間（上限 8 格）", sellPrice: 120, icon: "assets/items/110_心願星砂.png", effect: { torchRestore: 2 }, desc: "流傳於古神殿的時砂骨笛。在迷宮探索中吹響可倒轉 2 格火把時間，爭取衝刺深層與討伐大將的寶貴時機！" },
  { id: "cs_fever_torch", name: "熱狂火炬", slot: "consumable", exploreItem: true, tier: 3, element: "火", specialEffect: "迷宮專用：立刻點燃朱紅熱火 2 格（掉寶＆奉納×2）", sellPrice: 150, icon: "assets/items/109_成長果實.png", effect: { feverBoost: 2 }, desc: "浸過神獸秘油的朱紅火炬。迷宮中使用可立刻燃起 2 格朱紅熱火時段，期間戰利品稀有格激增、奉納點雙倍！" },
  { id: "cs_1", name: "月光延壽露", slot: "consumable", tier: 2, element: "水", specialEffect: "立即回復單一族人 40 點健康度與 60 點體力", sellPrice: 80, icon: "assets/items/111_月光露.png", effect: { health: 40, hp: 60 }, desc: "珍貴的月光秘藥，能立即撫平施展奧義或倒地所造成的健康度折損。" },
  { id: "cs_2", name: "彩虹鎮魂秘露", slot: "consumable", tier: 4, element: "水", specialEffect: "全體存活族人回復 50 點健康度與 100 點體力", sellPrice: 220, icon: "assets/items/112_彩虹月光露.png", effect: { partyHealth: 50, partyHp: 100 }, desc: "七彩神露，一飲便能讓全族人恢復巔峰健康度與體力！" },
  { id: "cs_3", name: "血脈成長靈果", slot: "consumable", tier: 3, element: "土", specialEffect: "族人永久獲得攻擊＋4、魔力＋4", sellPrice: 160, icon: "assets/items/109_成長果實.png", effect: { permAtk: 4, permMag: 4 }, desc: "蘊含神域靈氣的珍果，服下後可永久激發史萊姆體內的戰鬥潛能。" },
  { id: "cs_4", name: "心願星砂供品", slot: "consumable", tier: 2, element: "無", specialEffect: "立即轉化為 +120 奉納點", sellPrice: 90, icon: "assets/items/110_心願星砂.png", effect: { soulFire: 120 }, desc: "獻給神龕的星砂供品，能立刻轉化為神殿交神所需的奉納魂火！" },
]);

export function getItemById(id, customItems = []) {
  if (!id) return null;
  if (Array.isArray(customItems)) {
    const found = customItems.find(it => it && it.id === id);
    if (found) return found;
  }
  return ITEMS_CATALOG.find(it => it.id === id) || null;
}

export function getItemSellPrice(item) {
  if (!item) return 0;
  if (item.isHeirloom) return 0; // 傳家寶不可變賣
  if (typeof item.sellPrice === "number") return item.sellPrice;
  return (item.tier || 1) * 45;
}

export function getItemJobLabel(item) {
  if (!item) return "—";
  if (item.slot === "consumable") return item.exploreItem ? "迷宮探索專用（快捷鍵 1 / 2）" : "行囊消耗品（全族通用）";
  if (item.job && JOBS[item.job]) return `${JOBS[item.job].name}專屬（${JOBS[item.job].preferredRow === "front" ? "前列向" : "後列向"}）`;
  return "全職業通用";
}

export function drawRandomLootItem(tier = 1, allowConsumable = true) {
  const maxTier = Math.min(5, Math.max(1, tier + 1));
  const pool = ITEMS_CATALOG.filter(it => it.tier <= maxTier && (allowConsumable || it.slot !== "consumable"));
  return pool[Math.floor(Math.random() * pool.length)] || ITEMS_CATALOG[0];
}

/**
 * 將行囊道具 ID 陣列自動堆疊為 [{ item, count, id }]
 */
export function stackInventory(inventoryIds = [], customItems = []) {
  const map = new Map();
  for (const id of inventoryIds) {
    const item = getItemById(id, customItems);
    if (!item) continue;
    if (map.has(id)) {
      map.get(id).count += 1;
    } else {
      map.set(id, { id, item, count: 1 });
    }
  }
  return Array.from(map.values()).sort((a, b) => {
    if (Boolean(b.item.isHeirloom) !== Boolean(a.item.isHeirloom)) return b.item.isHeirloom ? 1 : -1;
    if ((b.item.tier || 1) !== (a.item.tier || 1)) return (b.item.tier || 1) - (a.item.tier || 1);
    return a.item.name.localeCompare(b.item.name, "zh-Hant");
  });
}

// ══ 特注傳家寶武器（打造、討伐成長、代代傳承） ══
const HEIRLOOM_ICONS = {
  swordsman: "assets/items/126_煉魔符機大劍.png",
  lancer:    "assets/items/063_朝聖者之杖.png",
  archer:    "assets/items/129_金石符導弓.png",
  cannon:    "assets/items/127_藍晶煉爐杖.png",
};

export function createHeirloomWeapon({ clanName = "白核", customName = "", job = "swordsman", element = "火" } = {}) {
  const jobObj = JOBS[job] || JOBS.swordsman;
  const weaponKind = job === "swordsman" ? "太刀" : (job === "lancer" ? "神槍" : (job === "archer" ? "和弓" : "靈筒"));
  const name = (customName || "").trim() || `${clanName}家傳・${element}魂${weaponKind}`;
  const id = `heirloom_${job}_${Date.now()}_${Math.floor(Math.random() * 999)}`;
  const stats = job === "cannon"
    ? { mag: 16, atk: 8, spd: 2 }
    : (job === "archer" ? { atk: 16, spd: 6, mag: 3 } : { atk: 17, def: 3, spd: 3 });

  return {
    id,
    name,
    slot: "weapon",
    job,
    tier: 4,
    element,
    isHeirloom: true,
    heirloomLevel: 1,
    killCount: 0,
    nextKills: 4,
    generations: 1,
    sellPrice: 0,
    icon: HEIRLOOM_ICONS[job] || HEIRLOOM_ICONS.swordsman,
    stats,
    specialEffect: `【特注傳家寶】討伐妖魔累積魂力自動進化；歷代傳承時永久附加「先代加護」`,
    desc: `由${clanName}一族傾注銀兩與奉納魂火特注打造的${jobObj.name}傳家武具。隨每一代持有人斬落迷宮妖魔而成長，見證一族跨越世代的奮戰！`,
  };
}

export function advanceHeirloomKills(member, kills = 0, customItems = []) {
  if (!member || kills <= 0) return null;
  const wpId = member.equipment?.weapon;
  if (!wpId) return null;
  const item = getItemById(wpId, customItems);
  if (!item || !item.isHeirloom) return null;

  item.killCount = (item.killCount || 0) + kills;
  let levelsGained = 0;
  let atkGain = 0;
  let subGain = 0;
  while (item.killCount >= (item.nextKills || 4) && (item.heirloomLevel || 1) < 20) {
    item.killCount -= (item.nextKills || 4);
    item.heirloomLevel = (item.heirloomLevel || 1) + 1;
    item.nextKills = Math.round(4 + item.heirloomLevel * 2.5);
    levelsGained += 1;
    const da = 3 + Math.floor(item.heirloomLevel / 3);
    const ds = 1 + (item.heirloomLevel % 2);
    item.stats.atk = (item.stats.atk || 0) + da;
    if (item.job === "cannon") item.stats.mag = (item.stats.mag || 0) + da;
    else item.stats.spd = (item.stats.spd || 0) + ds;
    atkGain += da;
    subGain += ds;
  }
  if (levelsGained > 0) {
    item.tier = Math.min(5, 3 + Math.floor(item.heirloomLevel / 2));
    return {
      weaponName: item.name,
      memberName: member.name,
      newLevel: item.heirloomLevel,
      levelsGained,
      atkGain,
      subGain,
      generations: item.generations || 1,
    };
  }
  return null;
}

export function passDownHeirloomOnDeath(member, state) {
  if (!member || !state) return null;
  const wpId = member.equipment?.weapon;
  if (!wpId) return null;
  const item = getItemById(wpId, state.heirlooms || []);
  if (!item || !item.isHeirloom) return null;

  member.equipment.weapon = null;
  state.inventory = state.inventory || [];
  if (!state.inventory.includes(wpId)) state.inventory.push(wpId);
  item.generations = (item.generations || 1) + 1;
  item.stats.atk = (item.stats.atk || 0) + 3;
  item.stats.def = (item.stats.def || 0) + 2;
  item.specialEffect = `【特注傳家寶・第 ${item.generations} 代先代加護】討伐成長＋歷代先祖魂力加持`;
  return { weaponName: item.name, generations: item.generations, fromName: member.name };
}

export function getMemberEquipmentBonuses(member, customItems = []) {
  const bonus = { atk: 0, def: 0, mag: 0, spd: 0, maxHp: 0 };
  const eq = member?.equipment || {};
  for (const slot of ["weapon", "armor", "accessory"]) {
    const item = eq[slot] ? getItemById(eq[slot], customItems) : null;
    if (item?.stats) {
      bonus.atk += item.stats.atk || 0;
      bonus.def += item.stats.def || 0;
      bonus.mag += item.stats.mag || 0;
      bonus.spd += item.stats.spd || 0;
      bonus.maxHp += item.stats.maxHp || 0;
    }
  }
  const job = JOBS[member?.job] || JOBS.swordsman;
  bonus.atk += job.atkBonus;
  bonus.def += job.defBonus;
  bonus.mag += job.magBonus;
  bonus.spd += job.spdBonus;
  return bonus;
}

export function getMemberTotalStats(member, customItems = []) {
  const base = member?.stats || { maxHp: 90, hp: 90, maxMp: 30, mp: 30, atk: 24, def: 18, mag: 20, spd: 22 };
  const b = getMemberEquipmentBonuses(member, customItems);
  const maxHp = (base.maxHp || 90) + b.maxHp;
  return {
    maxHp,
    hp: Math.min(maxHp, (base.hp ?? base.maxHp ?? 90) + b.maxHp),
    maxMp: base.maxMp || 30,
    mp: base.mp ?? base.maxMp ?? 30,
    atk: (base.atk || 20) + b.atk,
    def: (base.def || 16) + b.def,
    mag: (base.mag || 18) + b.mag,
    spd: (base.spd || 20) + b.spd,
  };
}

/**
 * 依據族人姓名與職業／基因，自創專屬命名奧義（完整原作規格：適用職業、範圍、消耗體力與健康度、創始人、併擊）
 */
export function createPersonalOugi(member) {
  const job = member?.job || "swordsman";
  const prefix = member?.name ? `${member.name}流` : "血脈流";
  const suffixMap = {
    swordsman: ["蒼炎絕斬", "紅蓮斷獄斬", "一閃碎星劍"],
    lancer:    ["貫雲裂空槍", "疾風破陣突", "龍影穿心刺"],
    archer:    ["日輪貫星矢", "櫻嵐絕影箭", "天穹斬首射"],
    cannon:    ["轟雷滅魔砲", "星火焚天彈", "蒼穹震嶽砲"],
  };
  const descMap = {
    swordsman: "燃燒生命健康度將全身戰意灌注劍鋒，無視敵方防禦架勢斬出致命絕殺。",
    lancer:    "折損健康度化作疾電槍勢，一舉貫穿敵方前後兩列並震碎護甲。",
    archer:    "燃燒魂火凝成貫星絕矢，無視前排掩護直取敵方大將要害。",
    cannon:    "以健康度為代價超載靈筒核心，釋放覆蓋全場的毀滅砲火。",
  };
  const pool = suffixMap[job] || suffixMap.swordsman;
  const hash = (member?.name || "A").split("").reduce((s, c) => s + c.charCodeAt(0), 0);
  const title = `${prefix}・${pool[hash % pool.length]}`;
  const targetType = job === "cannon" ? "aoe_all" : (job === "lancer" ? "pierce_line" : "single_any");
  const rangeLabel = targetType === "aoe_all" ? "敵全體" : (targetType === "pierce_line" ? "敵前後貫穿一列" : "敵單體（直取目標）");
  return {
    id: `ougi_${member?.id || Date.now()}`,
    name: title,
    creatorId: member?.id || null,
    creatorName: member?.name || "先祖",
    inheritedFrom: null,
    inheritable: true,
    job,
    targetType,
    rangeLabel,
    powerMult: job === "cannon" ? 2.15 : (job === "lancer" ? 2.45 : 2.95),
    hpCost: job === "cannon" ? 16 : 12,
    healthCost: job === "cannon" ? 10 : 8,
    mpCost: 8,
    comboDesc: "同職業且習得此奧義的後代可於戰鬥中觸發【奧義併擊】，集結歷代魂火使傷害倍增！",
    desc: descMap[job] || descMap.swordsman,
  };
}

export function getOugiDetailInfo(ougi) {
  if (!ougi) return null;
  const jobObj = JOBS[ougi.job] || JOBS.swordsman;
  const rangeLabel = ougi.rangeLabel || (
    ougi.targetType === "aoe_all" ? "敵全體"
    : (ougi.targetType === "pierce_line" ? "敵前後貫穿一列" : "敵單體（直取目標）")
  );
  return {
    ...ougi,
    jobName: jobObj.name,
    rangeLabel,
    hpCost: ougi.hpCost ?? 12,
    healthCost: ougi.healthCost ?? 8,
    mpCost: ougi.mpCost ?? 8,
    inheritable: ougi.inheritable !== false,
    creatorName: ougi.creatorName || "先祖",
    comboDesc: ougi.comboDesc || "同職業且習得此奧義的族人可發動【奧義併擊】，威力隨參戰人數倍增。",
    desc: ougi.desc || "消耗體力與健康度燃燒生命魂火，對敵陣施放一族秘傳絕招。",
  };
}

export function ensureMemberV3Fields(member, idx = 0) {
  if (!member) return member;
  if (!member.job) {
    member.job = idx === 0 ? "swordsman" : (idx === 1 ? "archer" : (idx % 2 === 0 ? "lancer" : "cannon"));
  }
  if (!member.row) {
    member.row = JOBS[member.job]?.preferredRow || "front";
  }
  if (typeof member.loyalty !== "number") {
    member.loyalty = 82;
  }
  if (typeof member.health !== "number") {
    member.health = 100;
  }
  if (!member.equipment) {
    member.equipment = { weapon: null, armor: null, accessory: null };
  }
  if (!Array.isArray(member.ougis)) {
    member.ougis = [];
  }
  if (typeof member.battlesWon !== "number") {
    member.battlesWon = 0;
  }
  return member;
}

// ══ 65 神獸 8 大神格口吻專屬語錄 ══
const ARCHETYPE_DIALOGUES = Object.freeze({
  war: {
    label: "威嚴戰神",
    greet: (b) => `「來者報上名號！吾乃${(b.name || b.name_zh || '神獸')}。若汝之血脈懷抱戰意與膽魄，便獻上奉納，借走吾之剛猛魂力！」`,
    insufficient: (b, cost) => `「哼，區區奉納還不足以承受吾之戰魂！先去迷宮斬落大將，備齊 ${cost} 奉納點再來叩拜吧。」`,
    accept: (b) => `「好眼神！吾就將${(b.primary_attribute?.name || b.element || "烈炎")}與百戰之骨刻進汝族核中——今夜，見證新生戰魂的誕生！」`,
    farewell: (b) => `「記住，真正的強者不懼短壽，只懼平庸。帶上吾之血脈，去粉碎諸界神域吧！」`,
  },
  sky: {
    label: "高冷天神",
    greet: (b) => `「……凡世的短命一族竟能踏入雲上神殿。吾乃${(b.name || b.name_zh || '神獸')}，俯瞰蒼穹千載，汝欲求何等血脈？」`,
    insufficient: (b, cost) => `「雲上之力豈容輕借。魂火未達 ${cost} 之數，便先退回塵世歷練吧。」`,
    accept: (b) => `「既懷破咒之志，吾便降下一縷天光與汝融魂。莫要辜負這份高潔的血統。」`,
    farewell: (b) => `「天幕之上，吾會靜觀汝之後代能飛得多高。去吧，讓星辰記住汝族之名。」`,
  },
  trickster: {
    label: "狡黠妖神",
    greet: (b) => `「嘻嘻，這不是那群壽命短得像煙火的小史萊姆嗎？我是${(b.name || b.name_zh || '神獸')}喔～想借我的基因，可別被玩得團團轉呀！」`,
    insufficient: (b, cost) => `「哎呀呀～奉納點還差一點呢！至少得湊足 ${cost} 點，人家才肯陪你共度良宵嘛♪」`,
    accept: (b) => `「成交～♪ 今晚就把我最靈動狡黠的妖核分你一半，生出來的孩子保證機靈得不得了！」`,
    farewell: (b) => `「好玩好玩！下次帶著更稀奇的戰利品再來神殿找我玩喔，別太早熄燈啦～」`,
  },
  mother: {
    label: "慈愛母神",
    greet: (b) => `「辛苦了，背負短命宿命的孩子們。我是${(b.name || b.name_zh || '神獸')}，願以柔和神光擁抱你們疲憊的魂核。」`,
    insufficient: (b, cost) => `「別急，孩子。再累積到 ${cost} 奉納點時再回來吧，神殿的燈火永遠為你們留著。」`,
    accept: (b) => `「來吧，將你的手交給我。願吾之慈愛與堅韌，化作新生命最穩固的庇護。」`,
    farewell: (b) => `「願這個孩子在短暫而璀璨的歲月裡，被夥伴與希望深深包圍。一路順風。」`,
  },
  underworld: {
    label: "冷峻冥神",
    greet: (b) => `「生者竟敢直視冥界之瞳……吾乃${(b.name || b.name_zh || '神獸')}。既然你們每日都在與死神賽跑，便更懂魂力的重量。」`,
    insufficient: (b, cost) => `「靈魂的代價分毫不差。未湊齊 ${cost} 奉納點前，冥府之門不會為汝敞開。」`,
    accept: (b) => `「很有覺悟。吾將幽冥的冷靜與斬斷宿命的鋒芒託付於汝——讓後代踏過死亡繼續前進。」`,
    farewell: (b) => `「當汝終有一日歸於時砂，吾會在彼岸迎候。但在那之前，燃盡最後一絲魂火吧。」`,
  },
  sea: {
    label: "海嵐神",
    greet: (b) => `「哈哈！聽見浪潮咆哮了嗎？吾乃${(b.name || b.name_zh || '神獸')}！像波濤一樣奔騰不息，才是活著的證明！」`,
    insufficient: (b, cost) => `「這點浪花可掀不起大潮！再攢夠 ${cost} 奉納點，再來跟吾一起掀起狂瀾！」`,
    accept: (b) => `「痛快！就讓澎湃的海嵐之力注入汝族血脈，生個能掀翻迷宮的猛將吧！」`,
    farewell: (b) => `「揚帆出陣吧！有吾之海嵐護航，區區妖魔算得了什麼！」`,
  },
  forge: {
    label: "鍛造神",
    greet: (b) => `「鏗鏘——好一塊待鍛的史萊姆原石！吾乃${(b.name || b.name_zh || '神獸')}，專司淬鍊筋骨與神兵之魂。」`,
    insufficient: (b, cost) => `「爐火還不夠旺啊！去湊足 ${cost} 奉納點當燃料，吾再替汝鍛出絕世子嗣！」`,
    accept: (b) => `「開爐！今夜就用神火與千錘百鍊之技，把吾最精純的基因打進下一代的核裡！」`,
    farewell: (b) => `「成器了！好生磨礪這個孩子，必能成為斬開命運枷鎖的利刃！」`,
  },
  ancient: {
    label: "古靈",
    greet: (b) => `「嗡……跨越萬年風沙而來的微光啊。吾乃${(b.name || b.name_zh || '神獸')}，見證過無數王朝興衰，如今聽見了汝族的呼喚。」`,
    insufficient: (b, cost) => `「古印尚未甦醒……待奉納魂火匯聚至 ${cost} 之時，再來喚醒吾之真名。」`,
    accept: (b) => `「古老的血脈與嶄新的器皿交會……今夜，讓失落的太古神性在汝族核中重燃！」`,
    farewell: (b) => `「星軌已轉動。帶著這份太古記憶，去寫下屬於你們史萊姆一族的神話吧。」`,
  },
});

export function getBeastArchetype(beast) {
  if (beast?.archetype && ARCHETYPE_DIALOGUES[beast.archetype]) return beast.archetype;
  const name = ((beast?.name || beast?.name_zh) || "") + " " + (beast?.title || "") + " " + (beast?.lore || "");
  const el = (beast?.primary_attribute?.name || beast?.element) || "";
  if (/冥|死|阿努比斯|地獄|冥犬|幽|夜|死神|鴉|烏鴉|黑/.test(name)) return "underworld";
  if (/狐|狸|河童|天狗|洛基|妖|魅|精靈|貓/.test(name)) return "trickster";
  if (/海|鯤|龍王|波塞冬|水|濤|鯨|蛇|蛟|魚/.test(name)) return "sea";
  if (/鍛|鐵|鎚|雷神|巨|熊|金|匠|鋼/.test(name)) return "forge";
  if (/鳳|鶴|鹿|白澤|母|花|月|女神|天照|雅典娜|芙蕾雅|光/.test(name)) return "mother";
  if (/虎|戰|獅|狼|饕餮|窮奇|武|炎|火|朱雀|赤/.test(name) || el === "火") return "war";
  if (/天|鷹|鷲|風|雷|雲|星|日|奧丁|宙斯/.test(name) || el === "風" || el === "雷") return "sky";
  return "ancient";
}

export function getBeastShrineDialogue(beast, cost = 120) {
  const key = getBeastArchetype(beast);
  const pack = ARCHETYPE_DIALOGUES[key] || ARCHETYPE_DIALOGUES.ancient;
  return {
    archetypeKey: key,
    archetypeLabel: pack.label,
    greet: pack.greet(beast),
    insufficient: pack.insufficient(beast, cost),
    accept: pack.accept(beast),
    farewell: pack.farewell(beast),
  };
}
