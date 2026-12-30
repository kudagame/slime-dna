import { initBeastAvailability } from "./beastAvailability.js?v=0.7.16";
// dataLoader.js — v0.4.0 載入 65 神獸、原創劇本、v3/武者鬼無黑框像素魔物與 10 首原創配樂
export const APP_VERSION = "0.7.16";

export const BGM_CATALOG = {
  hub:         { src: "assets/music_ost/01_unquestionable_melancholy.mp3",     title: "無問的哀愁",   scene: "據點屋敷" },
  fusion:      { src: "assets/music_ost/02_reincarnation_hourglass.mp3",       title: "輪迴沙漏",     scene: "融魂交神" },
  battle:      { src: "assets/music_ost/03_ink_sakura_march.mp3",              title: "墨櫻行軍",     scene: "迷宮討伐" },
  boss:        { src: "assets/music_ost/04_divine_anthem_resonance.mp3",       title: "神詠共鳴",     scene: "大將決戰" },
  family:      { src: "assets/music_ost/05_petals_still_remain.mp3",           title: "落瓣猶存",     scene: "一族家譜" },
  china:       { src: "assets/music_ost/cultures/06_china_kunlun_clouds.mp3",  title: "崑崙雲海",     scene: "中華神域" },
  japan:       { src: "assets/music_ost/cultures/07_japan_sakura_storm.mp3",   title: "櫻嵐繪卷",     scene: "日本神域" },
  greece:      { src: "assets/music_ost/cultures/08_greece_olympus_lyre.mp3",  title: "奧林匹斯豎琴", scene: "希臘神域" },
  norse:       { src: "assets/music_ost/cultures/09_norse_frost_warriors.mp3", title: "霜原戰歌",     scene: "北歐神域" },
  egypt:       { src: "assets/music_ost/cultures/10_egypt_nile_sun_disk.mp3",  title: "尼羅日輪",     scene: "埃及神域" },
  celtic:      { src: "assets/music_ost/cultures/09_norse_frost_warriors.mp3", title: "霜原戰歌",     scene: "凱爾特神域" },
  india:       { src: "assets/music_ost/04_divine_anthem_resonance.mp3",       title: "神詠共鳴",     scene: "印度神域" },
  mesoamerica: { src: "assets/music_ost/cultures/10_egypt_nile_sun_disk.mp3",  title: "尼羅日輪",     scene: "中南美神域" },
};

const TRACK_KEYS = Object.keys(BGM_CATALOG);

export class AudioManager {
  constructor() {
    this.audio = new Audio();
    this.audio.loop = true;
    this.audio.volume = 0.45;
    this.muted = false;
    this.currentKey = null;
    this.onTrackChange = null;
  }

  playScene(key) {
    const info = BGM_CATALOG[key];
    if (!info) return;
    if (this.currentKey === key) {
      if (!this.muted && this.audio.paused) this.audio.play().catch(() => {});
      return;
    }
    this.currentKey = key;
    this.audio.src = info.src;
    this.onTrackChange?.(info);
    if (!this.muted) {
      this.audio.play().catch(() => {});
    }
  }

  toggleMute() {
    this.muted = !this.muted;
    if (this.muted) {
      this.audio.pause();
    } else if (this.currentKey) {
      this.audio.play().catch(() => {});
    }
    return this.muted;
  }

  nextTrack() {
    const idx = TRACK_KEYS.indexOf(this.currentKey);
    const nextKey = TRACK_KEYS[(idx + 1) % TRACK_KEYS.length];
    this.playScene(nextKey);
    return BGM_CATALOG[nextKey];
  }

  setVolume(v) {
    this.audio.volume = Math.max(0, Math.min(1, Number(v) || 0));
  }
}

let availabilityPromise = null;
export function loadBeastAvailability() {
  if (!availabilityPromise) {
    availabilityPromise = fetch("data/beast_availability.json?v=" + APP_VERSION, { cache: "no-cache" })
      .then(r => { if (!r.ok) throw new Error("beast_availability " + r.status); return r.json(); })
      .then(d => { initBeastAvailability(d); return d; })
      .catch(err => {
        console.warn(err);
        initBeastAvailability({ beasts: {} });
        return { beasts: {} };
      });
  }
  return availabilityPromise;
}

export async function loadAllGameData() {
  await loadBeastAvailability();
  const beastFiles = [
    "data/beasts_01_10.json",
    "data/beasts_11_20_japan.json",
    "data/beasts_21_30_greek.json",
    "data/beasts_31_40_norse.json",
    "data/beasts_41_50_egypt.json",
    "data/beasts_51_65_world.json",
  ];

  const [bResults, scriptData, mainCastData, enemyInfo, dungeonMapsV2, koushinData] = await Promise.all([
    Promise.all(beastFiles.map(url => fetch(url + "?v=" + APP_VERSION).then(r => r.json()))),
    fetch("data/slime_dna_master_script_zhTW.json?v=" + APP_VERSION).then(r => r.json()),
    fetch("data/main_cast_66_70.json?v=" + APP_VERSION).then(r => r.json()),
    loadEnemyManifestV3(),
    fetch("data/dungeon_maps_v2.json?v=" + APP_VERSION).then(r => r.ok ? r.json() : null).catch(() => null),
    fetch("data/koushin_dialogues_zhTW.json?v=" + APP_VERSION).then(r => r.ok ? r.json() : null).catch(() => null),
  ]);

  const beasts = bResults.flatMap(d => d.beasts || []);
  beasts.sort((a, b) => (a.index || 0) - (b.index || 0));
  const mainCast = mainCastData?.characters || [];
  const mainCastById = Object.fromEntries(mainCast.map(c => [c.id, c]));

  const koushinList = koushinData?.dialogues || [];
  const koushinDialoguesByName = Object.fromEntries(koushinList.map(k => [k.name, k]));
  const koushinDialoguesById = Object.fromEntries(koushinList.map(k => [k.id, k]));

  return {
    koushinDialoguesByName,
    koushinDialoguesById,
    beasts,
    mainCast,
    mainCastById,
    script: scriptData,
    enemies: enemyInfo.enemies,
    enemyBaseDir: enemyInfo.baseDir,
    enemyTierVersion: enemyInfo.version,
    dungeonMapsV2,
  };
}

async function loadEnemyManifestV3() {
  try {
    const r4 = await fetch("assets/battle_enemies_v4/enemies_v4_manifest.json?v=" + APP_VERSION);
    if (r4.ok) {
      const data4 = await r4.json();
      return { enemies: data4, baseDir: "assets/battle_enemies_v4/", version: "v4" };
    }
  } catch (_) {}
  try {
    const r3 = await fetch("assets/battle_enemies_v3/enemies_v3_manifest.json?v=" + APP_VERSION);
    if (r3.ok) {
      const data = await r3.json();
      return { enemies: data, baseDir: "assets/battle_enemies_v3/", version: "v3" };
    }
  } catch (_) {}
  const r1 = await fetch("assets/battle_enemies_v1/enemies_v1_manifest.json");
  const data1 = await r1.json();
  return { enemies: data1, baseDir: "assets/battle_enemies_v1/", version: "v1" };
}

export function getBeastPortraitPath(beast) {
  if (!beast || !beast.art) return "";
  return beast.art.portrait || beast.art.pixel_256 || beast.art.battle_sprite || "";
}

export function getBeastThumbPath(beast) {
  if (!beast || !beast.art) return "";
  return beast.art.codex_thumbnail || beast.art.battle_sprite || beast.art.portrait || "";
}

export async function checkRemoteVersion() {
  try {
    const res = await fetch("version.json?t=" + Date.now(), { cache: "no-store" });
    if (!res.ok) return null;
    const data = await res.json();
    if (!data || !data.version) return null;
    return { remoteVersion: String(data.version), localVersion: APP_VERSION, hasUpdate: String(data.version) !== APP_VERSION, notes: data.notes || "" };
  } catch (_) { return null; }
}
