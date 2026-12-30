// gameSystems.js — v0.3.0 職業射程、合體詠唱、自創奧義傳授、32件實體像素裝備庫與40神獸神諭語錄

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

export const ITEMS_CATALOG = Object.freeze([
  // 劍士武器
  { id: "wp_sw_1", name: "赤鐵雙手大劍", slot: "weapon", job: "swordsman", tier: 1, icon: "assets/items/032_雙手巨劍.png", stats: { atk: 6 }, desc: "厚實赤鐵鍛造的劍士大劍，斬擊穩健。" },
  { id: "wp_sw_2", name: "斬馬太刀", slot: "weapon", job: "swordsman", tier: 2, icon: "assets/items/034_斬馬大刀.png", stats: { atk: 11, spd: 2 }, desc: "鋒利無匹的長刀，一閃破甲。" },
  { id: "wp_sw_3", name: "精鍛斬馬刀", slot: "weapon", job: "swordsman", tier: 3, icon: "assets/items/038_精鍛斬馬大刀.png", stats: { atk: 16, spd: 3 }, desc: "百煉成鋼的精鍛名刀，刀身隱現朱光。" },
  { id: "wp_sw_4", name: "名匠雙手巨劍", slot: "weapon", job: "swordsman", tier: 4, icon: "assets/items/040_名匠雙手巨劍.png", stats: { atk: 23, def: 3 }, desc: "名匠傾注魂火所鑄，重斬足以裂石。" },
  { id: "wp_sw_5", name: "神符煉魔大劍", slot: "weapon", job: "swordsman", tier: 5, icon: "assets/items/126_煉魔符機大劍.png", stats: { atk: 30, mag: 6 }, desc: "刻滿古神符紋的傳說大劍，專斬大將。" },
  // 長槍武器
  { id: "wp_ln_1", name: "破陣長刃槍", slot: "weapon", job: "lancer", tier: 1, icon: "assets/items/033_巨刃.png", stats: { atk: 6, spd: 2 }, desc: "適合貫穿敵方前後兩列的長柄利刃。" },
  { id: "wp_ln_2", name: "精鍛貫雲槍", slot: "weapon", job: "lancer", tier: 2, icon: "assets/items/037_精鍛巨刃.png", stats: { atk: 12, spd: 4 }, desc: "槍尖流轉寒光，突刺直貫敵陣深處。" },
  { id: "wp_ln_3", name: "灰岩破甲長槍", slot: "weapon", job: "lancer", tier: 3, icon: "assets/items/039_精鍛灰岩重劍.png", stats: { atk: 18, def: 4 }, desc: "沉重如山的秘岩長槍，貫穿重甲如紙。" },
  { id: "wp_ln_4", name: "聖紋貫日神槍", slot: "weapon", job: "lancer", tier: 4, icon: "assets/items/063_朝聖者之杖.png", stats: { atk: 24, mag: 6 }, desc: "纏繞神域祝禱之力的長槍，一擊震懾全場。" },
  // 弓手武器
  { id: "wp_ar_1", name: "樺木和弓", slot: "weapon", job: "archer", tier: 1, icon: "assets/items/051_樺木長弓.png", stats: { atk: 6, spd: 3 }, desc: "輕巧靈敏的入門長弓，可從後排狙擊大將。" },
  { id: "wp_ar_2", name: "紫杉強弓", slot: "weapon", job: "archer", tier: 2, icon: "assets/items/052_紫杉長弓.png", stats: { atk: 11, spd: 5 }, desc: "彈性絕佳的紫杉古木弓，箭矢疾如流星。" },
  { id: "wp_ar_3", name: "龍骨狙擊長弓", slot: "weapon", job: "archer", tier: 3, icon: "assets/items/056_精鍛龍骨長弓.png", stats: { atk: 18, spd: 6 }, desc: "取遠古龍骨雕琢而成，專為斬首敵方大將而生。" },
  { id: "wp_ar_4", name: "名匠破雲神弓", slot: "weapon", job: "archer", tier: 4, icon: "assets/items/058_名匠長弓.png", stats: { atk: 25, spd: 8 }, desc: "百步穿楊的名匠傑作，弦響即分勝負。" },
  { id: "wp_ar_5", name: "金石符導神弓", slot: "weapon", job: "archer", tier: 5, icon: "assets/items/129_金石符導弓.png", stats: { atk: 31, mag: 8, spd: 8 }, desc: "金箔與符石導引箭勢，箭落必穿妖核。" },
  // 大筒武器
  { id: "wp_cn_1", name: "祈禱靈筒", slot: "weapon", job: "cannon", tier: 1, icon: "assets/items/059_見習祈禱杖.png", stats: { mag: 7, atk: 3 }, desc: "匯聚靈力轟擊敵方全體的初階大筒。" },
  { id: "wp_cn_2", name: "日輪轟雷筒", slot: "weapon", job: "cannon", tier: 2, icon: "assets/items/062_日輪短杖.png", stats: { mag: 13, atk: 5 }, desc: "銘刻日輪紋章的靈砲，火光耀目。" },
  { id: "wp_cn_3", name: "白金聖炎大筒", slot: "weapon", job: "cannon", tier: 3, icon: "assets/items/066_白金聖杖.png", stats: { mag: 20, atk: 8 }, desc: "白金鑄造的巨型靈筒，彈幕覆蓋全戰場。" },
  { id: "wp_cn_4", name: "藍晶煉爐神筒", slot: "weapon", job: "cannon", tier: 5, icon: "assets/items/127_藍晶煉爐杖.png", stats: { mag: 29, atk: 10 }, desc: "內置藍晶核心的禁忌神砲，一發震山撼地。" },
  // 防具
  { id: "ar_1", name: "旅人和風布衣", slot: "armor", tier: 1, icon: "assets/items/068_旅人布衣.png", stats: { def: 5, maxHp: 12 }, desc: "輕便耐穿的旅途常服。" },
  { id: "ar_2", name: "赤岩鎖子羽織", slot: "armor", tier: 2, icon: "assets/items/070_赤岩鎖衣.png", stats: { def: 10, maxHp: 22 }, desc: "赤鐵環扣編織的輕鎧，兼顧防禦與身法。" },
  { id: "ar_3", name: "水晶靈紋胸甲", slot: "armor", tier: 3, icon: "assets/items/071_水晶胸甲.png", stats: { def: 16, mag: 4, maxHp: 32 }, desc: "折射靈光的晶甲，大幅減輕妖魔重擊。" },
  { id: "ar_4", name: "監視者重鎧", slot: "armor", tier: 4, icon: "assets/items/072_監視者重鎧.png", stats: { def: 22, maxHp: 48 }, desc: "古神殿守衛留下的厚重戰鎧。" },
  { id: "ar_5", name: "黑煉符殼神甲", slot: "armor", tier: 5, icon: "assets/items/122_黑煉符殼甲.png", stats: { def: 28, mag: 6, maxHp: 64 }, desc: "黑檀符紋加護的頂尖寶甲。" },
  // 飾品
  { id: "ac_1", name: "銀紋疾風戒", slot: "accessory", tier: 1, icon: "assets/items/084_銀戒指.png", stats: { spd: 6 }, desc: "戴上後步履生風，搶佔先機。" },
  { id: "ac_2", name: "水晶靈核戒", slot: "accessory", tier: 2, icon: "assets/items/086_水晶戒指.png", stats: { mag: 9, spd: 4 }, desc: "增幅合體詠唱與術法威力的晶戒。" },
  { id: "ac_3", name: "水晶鎮魂護符", slot: "accessory", tier: 3, icon: "assets/items/091_水晶護符.png", stats: { def: 10, maxHp: 25 }, desc: "守護一族魂核不滅的淨化護符。" },
  { id: "ac_4", name: "監視者之眼", slot: "accessory", tier: 4, icon: "assets/items/092_監視者之眼.png", stats: { atk: 12, spd: 8 }, desc: "看穿大將破綻的秘寶飾品。" },
  { id: "ac_5", name: "福緣幸運石", slot: "accessory", tier: 2, icon: "assets/items/097_幸運石.png", stats: { atk: 4, def: 4, spd: 4 }, desc: "深受族人喜愛的護身石，佩戴時戰意高昂。" },
  // 消耗品
  { id: "cs_1", name: "月光延壽露", slot: "consumable", tier: 2, icon: "assets/items/111_月光露.png", effect: { health: 40, hp: 60 }, desc: "珍貴的月光秘藥，立即回復指定族人 40 點健康度與體力。" },
  { id: "cs_2", name: "彩虹鎮魂秘露", slot: "consumable", tier: 4, icon: "assets/items/112_彩虹月光露.png", effect: { partyHealth: 50, partyHp: 100 }, desc: "七彩神露，一次回復全體存活族人 50 點健康度與體力！" },
  { id: "cs_3", name: "血脈成長靈果", slot: "consumable", tier: 3, icon: "assets/items/109_成長果實.png", effect: { permAtk: 4, permMag: 4 }, desc: "蘊含神域靈氣的果實，讓族人永久攻擊＋4、魔力＋4。" },
  { id: "cs_4", name: "心願星砂供品", slot: "consumable", tier: 2, icon: "assets/items/110_心願星砂.png", effect: { soulFire: 120 }, desc: "獻給神龕的星砂供品，立刻轉化為 +120 奉納點！" },
]);

export function getItemById(id) {
  return ITEMS_CATALOG.find(it => it.id === id) || null;
}

export function drawRandomLootItem(tier = 1, allowConsumable = true) {
  const maxTier = Math.min(5, Math.max(1, tier + 1));
  const pool = ITEMS_CATALOG.filter(it => it.tier <= maxTier && (allowConsumable || it.slot !== "consumable"));
  return pool[Math.floor(Math.random() * pool.length)] || ITEMS_CATALOG[0];
}

export function getMemberEquipmentBonuses(member) {
  const bonus = { atk: 0, def: 0, mag: 0, spd: 0, maxHp: 0 };
  const eq = member?.equipment || {};
  for (const slot of ["weapon", "armor", "accessory"]) {
    const item = eq[slot] ? getItemById(eq[slot]) : null;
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

export function getMemberTotalStats(member) {
  const base = member?.stats || { maxHp: 90, hp: 90, maxMp: 30, mp: 30, atk: 24, def: 18, mag: 20, spd: 22 };
  const b = getMemberEquipmentBonuses(member);
  return {
    maxHp: (base.maxHp || 90) + b.maxHp,
    hp: Math.min((base.maxHp || 90) + b.maxHp, (base.hp ?? base.maxHp ?? 90) + b.maxHp),
    maxMp: base.maxMp || 30,
    mp: base.mp ?? base.maxMp ?? 30,
    atk: (base.atk || 20) + b.atk,
    def: (base.def || 16) + b.def,
    mag: (base.mag || 18) + b.mag,
    spd: (base.spd || 20) + b.spd,
  };
}

/**
 * 依據族人姓名與職業／基因，自創專屬命名奧義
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
  const pool = suffixMap[job] || suffixMap.swordsman;
  const hash = (member?.name || "A").split("").reduce((s, c) => s + c.charCodeAt(0), 0);
  const title = `${prefix}・${pool[hash % pool.length]}`;
  const targetType = job === "cannon" ? "aoe_all" : (job === "lancer" ? "pierce_line" : "single_any");
  return {
    id: `ougi_${member?.id || Date.now()}`,
    name: title,
    creatorId: member?.id || null,
    creatorName: member?.name || "先祖",
    inheritedFrom: null,
    job,
    targetType,
    powerMult: job === "cannon" ? 2.15 : (job === "lancer" ? 2.45 : 2.95),
    healthCost: 8,
    mpCost: 8,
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

// ══ 40 神獸 8 大神格口吻專屬語錄 ══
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
