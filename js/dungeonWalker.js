import { getDNAFrame, drawDNAAligned } from "./dnaArt.js?v=0.7.10";
import { getMemberDNA } from "./beastAvailability.js?v=0.7.10";
// dungeonWalker.js — v0.6.0 捲軸探索迷宮引擎（大於一畫面鏡頭捲動、未探索迷霧、右下火時計小地圖、8文明Tileset、多佈局隨機、跨趟捷徑保留、防穿牆AI與雙向偷襲）
import { drawRandomLootItem, TIME_FLUTE_RESTORE_SEGMENTS, TORCH_STEP_PX } from "./gameSystems.js?v=0.7.10";

const CIV_PALETTES = Object.freeze({
  china:       { paper: "#efe3c6", wall: "#3c3127", wallTop: "#5c4a38", floor: "#e3d3b1", floorMid: "#d9c49d", floorDeep: "#cdb284", accent: "#c53a28", gold: "#c8962e", fog: "rgba(14,10,8,0.92)" },
  japan:       { paper: "#f2e7cf", wall: "#2e2832", wallTop: "#4d3e49", floor: "#e6d8be", floorMid: "#dac7a8", floorDeep: "#ccb291", accent: "#c93830", gold: "#c99a32", fog: "rgba(12,9,14,0.92)" },
  greece:      { paper: "#f0ead8", wall: "#38424d", wallTop: "#5b6a7a", floor: "#e2dcc7", floorMid: "#d5ceb6", floorDeep: "#c5bca0", accent: "#2f6b9e", gold: "#c69c3a", fog: "rgba(10,14,20,0.92)" },
  norse:       { paper: "#e5ebee", wall: "#1a2738", wallTop: "#283d56", floor: "#9ab9d1", floorMid: "#83a6c2", floorDeep: "#6c91b0", accent: "#2a9db8", gold: "#b0d4e8", fog: "rgba(8,14,22,0.93)" },
  egypt:       { paper: "#f0dfba", wall: "#4a3822", wallTop: "#755a34", floor: "#e4cf9f", floorMid: "#d8be86", floorDeep: "#c9aa6a", accent: "#b84323", gold: "#d4a028", fog: "rgba(18,12,6,0.92)" },
  celtic:      { paper: "#e3ebe4", wall: "#24362c", wallTop: "#3d5948", floor: "#d2dfd4", floorMid: "#bfd2c3", floorDeep: "#aac2af", accent: "#2c7c66", gold: "#b8a86a", fog: "rgba(8,14,11,0.95)" },
  india:       { paper: "#f4e6d2", wall: "#46283a", wallTop: "#6b3f57", floor: "#e9d4b8", floorMid: "#dcc2a0", floorDeep: "#cdac84", accent: "#c7582a", gold: "#dfa432", fog: "rgba(18,9,15,0.92)" },
  mesoamerica: { paper: "#ece4cc", wall: "#221b28", wallTop: "#392e42", floor: "#52465c", floorMid: "#473b50", floorDeep: "#3b3044", accent: "#25a888", gold: "#e2a832", fog: "rgba(12,9,16,0.93)" },
});

const ZONES = [
  { id: "shallow", code: "s", label: "淺層・入口外圍", tierBonus: 0, color: "#4f7c54" },
  { id: "mid",     code: "m", label: "中層・妖氣迴廊", tierBonus: 1, color: "#b7882c" },
  { id: "deep",    code: "d", label: "深層・大將領域", tierBonus: 2, color: "#b82c22" },
];

const TILE_POS = Object.freeze({
  floor_s0: [0, 0], floor_s1: [1, 0], floor_m0: [2, 0], floor_m1: [3, 0], floor_d0: [4, 0], floor_d1: [5, 0],
  water: [6, 0], bridge: [7, 0],
  wall_top: [0, 1], wall_front: [1, 1], wall_corner: [2, 1], wall_accent: [3, 1], gate_lock: [4, 1], gate_open: [5, 1],
  lever: [6, 1], gimmick: [7, 1],
  pillar: [0, 2], lantern: [1, 2], tree: [2, 2], statue: [3, 2], chest_normal: [4, 2], chest_rare: [5, 2],
  marker_a: [6, 2], marker_b: [7, 2],
});

const INDIA_POOL_PAL = Object.freeze({
  red:    ["#783026", "#b22c30", "#de4844", "#f67e6c", "rgba(255,195,180,0.82)"],
  blue:   ["#2a406c", "#2660ba", "#4292e8", "#7cc2f8", "rgba(200,236,255,0.82)"],
  green:  ["#265638", "#248e5c", "#42be7e", "#80e2a8", "rgba(204,248,220,0.82)"],
  yellow: ["#7c5c22", "#c48e22", "#eabc3e", "#fade7a", "rgba(255,244,192,0.82)"],
  purple: ["#4e306c", "#7e44ba", "#a468e0", "#ca9cf6", "rgba(232,212,255,0.82)"],
  cyan:   ["#225860", "#249ca8", "#44ccd4", "#86eaee", "rgba(210,250,252,0.82)"],
  rose:   ["#76344c", "#ba4a76", "#e472a0", "#f8a8c8", "rgba(255,218,234,0.82)"],
});

const WARP_COLORS = Object.freeze({
  vermilion: "#d93b2b", gold: "#e0ab2b", red: "#de4844", blue: "#3c8ee8",
  green: "#34b874", yellow: "#e6b834", purple: "#9c5ce0", cyan: "#38c4cc", rose: "#e06ca0",
});

function mulberry32(seed) {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export class DungeonWalker {
  constructor(canvas, callbacks) {
    this.canvas = canvas;
    this.ctx = canvas.getContext("2d");
    this.callbacks = callbacks || {};
    this.rafId = null;
    this.running = false;
    this.paused = false;
    this.tick = 0;

    this.keys = new Set();
    this.dpadDir = { dx: 0, dy: 0 };
    this.moveTarget = null;
    this.stepAccum = 0;

    this.dungeon = null;
    this.layoutData = null;
    this.layoutId = "A";
    this.layoutTitle = "";
    this.partyLeadStyle = "style2";
    this.partyPower = 1.5;
    this.shortcutUnlocked = false;
    this.unlockedShortcutIds = new Set();
    this.shortcutCooldown = 0;
    this.warpCooldown = 0;
    this.currentZoneId = "shallow";

    this.leadImg = null;
    this.tilesetImg = null;
    this.tilesetCache = new Map();
    this.chestIcons = new Map();

    this.viewCols = 16;
    this.viewRows = 9;
    this.tileW = 68;
    this.tileH = 54;
    this.canvas.width = this.viewCols * this.tileW;
    this.canvas.height = this.viewRows * this.tileH;

    this.cols = 16;
    this.rows = 9;
    this.worldW = this.cols * this.tileW;
    this.worldH = this.rows * this.tileH;
    this.camX = 0;
    this.camY = 0;

    this.grid = [];
    this.zoneGrid = [];
    this.explored = new Uint8Array(16 * 9);
    this.poolColorMap = new Map();
    this.sluiceBridgeSet = new Set();
    this.mapCanvas = document.createElement("canvas");
    this.mapCtx = this.mapCanvas.getContext("2d");
    this.mapDirty = true;

    this.player = { x: 136, y: 243, r: 14, facing: 0, dir: "right", flipX: false, walkBob: 0 };
    this.chests = [];
    this.patrols = [];
    this.keyItems = [];
    this.doors = [];
    this.shortcuts = [];
    this.warps = [];
    this.rooms = [];
    this.sparkles = [];
    this.banner = null;

    this.torchTotal = 8;
    this.torchLeft = 8;
    this.allRedFire = false;
    this.feverWindow = [4, 5];

    this.hasteTimer = 0;
    this.freezeTimer = 0;
    this.stealthTimer = 0;
    this.sprintAccum = 0;

    this.collectedKeys = new Set();
    this.hasKey = false;
    this.hasPlaque = false;
    this.lootOpts = {};

    this.minimapR = 76;
    this.minimapCx = this.canvas.width - this.minimapR - 18;
    this.minimapCy = this.canvas.height - this.minimapR - 18;

    this._onKeyDown = (e) => {
      if (!this.running || this.paused) return;
      const k = e.key.toLowerCase();
      if (["arrowup", "arrowdown", "arrowleft", "arrowright", "w", "a", "s", "d"].includes(k)) {
        e.preventDefault();
        this.keys.add(k);
        this.moveTarget = null;
      } else if (e.key === "Shift") {
        this.keys.add("Shift");
      } else if (k === "e" || k === " " || k === "enter") {
        if (document.activeElement && document.activeElement.tagName === "BUTTON") return;
        e.preventDefault();
        this.interactNearest();
      }
    };
    this._onKeyUp = (e) => {
      this.keys.delete(e.key.toLowerCase());
      if (e.key === "Shift") this.keys.delete("Shift");
    };
    this._onPointerDown = (e) => {
      if (!this.running || this.paused) return;
      const rect = this.canvas.getBoundingClientRect();
      const sx = (e.clientX - rect.left) * (this.canvas.width / rect.width);
      const sy = (e.clientY - rect.top) * (this.canvas.height / rect.height);
      if (Math.hypot(sx - this.minimapCx, sy - this.minimapCy) <= this.minimapR + 10) return;
      this.moveTarget = {
        x: Math.max(this.tileW, Math.min(this.worldW - this.tileW, sx + this.camX)),
        y: Math.max(this.tileH, Math.min(this.worldH - this.tileH, sy + this.camY)),
      };
    };
  }

  loadImg(src) {
    const img = new Image();
    img.src = src;
    return img;
  }

  loadTileset(civKey) {
    const key = civKey || "japan";
    if (this.tilesetCache.has(key)) {
      const cached = this.tilesetCache.get(key);
      if (cached.complete && cached.naturalWidth > 0) this.mapDirty = true;
      return cached;
    }
    const img = new Image();
    img.onload = () => { this.mapDirty = true; };
    img.src = "assets/dungeon_tilesets/tileset_" + key + ".png?v=0.7.10";
    this.tilesetCache.set(key, img);
    return img;
  }

  isFever() {
    return this.allRedFire || this.feverWindow.includes(this.torchLeft);
  }

  getZoneAt(x, y) {
    const col = Math.max(0, Math.min(this.cols - 1, Math.floor(x / this.tileW)));
    const row = Math.max(0, Math.min(this.rows - 1, Math.floor(y / this.tileH)));
    const zc = this.zoneGrid?.[row]?.[col];
    if (zc === "d") return ZONES[2];
    if (zc === "m") return ZONES[1];
    if (zc === "s") return ZONES[0];
    const ratio = col / Math.max(1, this.cols - 1);
    return ratio >= 0.66 ? ZONES[2] : (ratio >= 0.33 ? ZONES[1] : ZONES[0]);
  }

  getZoneForX(x) {
    return this.getZoneAt(x, this.player.y);
  }

  start(dungeon, leadMember, opts = {}) {
    this.stop();
    this.dungeon = dungeon;
    this.partyLeadStyle = leadMember?.style === "style1" ? "style1" : "style2";
    this.partyLeadDna = getMemberDNA(leadMember);
    this.partyPower = Math.max(1, Number(opts.partyPower) || 1.5);
    this.shortcutUnlocked = Boolean(opts.shortcutUnlocked);
    this.unlockedShortcutIds = new Set(Array.isArray(opts.unlockedShortcutIds) ? opts.unlockedShortcutIds : []);
    this.shortcutCooldown = 0;
    this.warpCooldown = 0;
    this.currentZoneId = "shallow";

    const rigBase = "assets/slime_v8_rig/" + this.partyLeadStyle + "/views/";
    this.leadViews = {
      front: this.loadImg(rigBase + "front_34/composed_256.png"),
      side: this.loadImg(rigBase + "side_right/composed_256.png"),
      back: this.loadImg(rigBase + "battle_back_right/composed_256.png"),
    };
    this.leadImg = this.leadViews.side;
    this.tilesetImg = this.loadTileset(dungeon?.civKey || "japan");

    this.torchTotal = dungeon.torchMax || 8;
    this.torchLeft = this.torchTotal;
    this.allRedFire = Boolean(opts.allRedFire || dungeon.isHyakki);
    this.mapsV2Dungeon = opts.mapsV2 || null;
    this.tide = opts.tide || "mid"; // "low" (夏退潮) | "mid" (春秋平水) | "high" (冬漲潮)
    this.tideCharmActive = false;
    this.totalFloors = Math.max(2, (this.mapsV2Dungeon?.layouts || []).length);
    this.floorIndex = 0; // 0 = 1F, 1 = 2F, 2 = 3F
    this.stairs = [];
    this.lootOpts = opts.lootOpts || {};
    this.hasteTimer = 0;
    this.freezeTimer = 0;
    this.stealthTimer = 0;
    this.sprintAccum = 0;
    this.collectedKeys = new Set();
    this.hasKey = false;
    this.hasPlaque = false;

    if (this.allRedFire) {
      this.feverWindow = Array.from({ length: this.torchTotal }, (_, i) => i + 1);
    } else {
      const mid = Math.max(2, Math.floor(this.torchTotal / 2));
      this.feverWindow = [mid, mid + 1];
    }
    this.stepAccum = 0;
    this.moveTarget = null;
    this.keys.clear();
    this.dpadDir = { dx: 0, dy: 0 };
    this.sparkles = [];
    this.banner = null;

    this.buildMap(dungeon, opts.mapsV2 || null, opts.layoutId || null);
    this.running = true;
    this.paused = false;

    window.addEventListener("keydown", this._onKeyDown);
    window.addEventListener("keyup", this._onKeyUp);
    this.canvas.addEventListener("pointerdown", this._onPointerDown);

    this.callbacks.onLayoutSelected?.(this.layoutId, this.layoutTitle);
    this.callbacks.onTorchChange?.(this.torchLeft, this.torchTotal, this.isFever(), this.feverWindow);
    this.callbacks.onZoneChange?.(this.getZoneAt(this.player.x, this.player.y));
    this.callbacks.onFloorChange?.(this.floorIndex + 1, this.totalFloors);
    this.callbacks.onTideChange?.(this.tide, this.tideCharmActive);
    this.loop();
  }

  stop() {
    this.running = false;
    this.paused = false;
    if (this.rafId) cancelAnimationFrame(this.rafId);
    this.rafId = null;
    window.removeEventListener("keydown", this._onKeyDown);
    window.removeEventListener("keyup", this._onKeyUp);
    this.canvas.removeEventListener("pointerdown", this._onPointerDown);
  }

  setPaused(flag) {
    this.paused = Boolean(flag);
    if (this.paused) {
      this.keys.clear();
      this.moveTarget = null;
      this.dpadDir = { dx: 0, dy: 0 };
    }
  }

  setDpad(dx, dy) {
    this.dpadDir = { dx, dy };
    if (dx !== 0 || dy !== 0) this.moveTarget = null;
  }

  refillTorchForStay() {
    if (!this.running) return;
    this.torchLeft = this.torchTotal;
    this.stepAccum = 0;
    this.paused = false;
    this.spawnSparkle(this.player.x, this.player.y, "#e04832", 24);
    this.showBanner("續留再探一個月！重新點燃 8 格火時計！", "#c53a28");
    this.callbacks.onTorchChange?.(this.torchLeft, this.torchTotal, this.isFever(), this.feverWindow);
  }

  castDungeonSpell(effectType, spellName = "迷宮術") {
    if (!this.running) return false;
    if (effectType === "haste") {
      this.hasteTimer = 720;
      this.spawnSparkle(this.player.x, this.player.y, "#159a8c", 24);
      this.showBanner("詠唱【" + spellName + "】！移動速度大幅提升 12 秒！", "#159a8c");
      return true;
    }
    if (effectType === "freeze") {
      this.freezeTimer = 480;
      this.spawnSparkle(this.player.x, this.player.y, "#4e67a8", 24);
      this.showBanner("詠唱【" + spellName + "】！場上所有妖魔定住 8 秒！", "#4e67a8");
      return true;
    }
    if (effectType === "stealth") {
      this.stealthTimer = 600;
      this.spawnSparkle(this.player.x, this.player.y, "#689f77", 24);
      this.showBanner("詠唱【" + spellName + "】！隱匿氣息 10 秒，妖魔不會主動追擊！", "#2d6a4f");
      return true;
    }
    if (effectType === "disarm") {
      let cnt = 0;
      // 繪製多層迷宮上下樓階梯光陣
    for (const st of (this.stairs || [])) {
      const pulse = 0.75 + Math.sin(this.tick * 0.12) * 0.25;
      ctx.save();
      ctx.fillStyle = st.kind === "down" ? `rgba(218, 165, 52, ${0.32 * pulse})` : `rgba(84, 168, 214, ${0.32 * pulse})`;
      ctx.beginPath();
      ctx.arc(st.x, st.y, 24, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = st.kind === "down" ? "#f0cf72" : "#9ce0ff";
      ctx.lineWidth = 2.4;
      ctx.stroke();
      ctx.fillStyle = "#fff6de";
      ctx.font = "bold 12px serif";
      ctx.textAlign = "center";
      ctx.fillText(st.kind === "down" ? "▼ " + st.label : "▲ " + st.label, st.x, st.y - 28);
      ctx.restore();
    }

    for (const ch of this.chests) {
        if (ch.trapped && !ch.opened) { ch.trapped = false; cnt++; }
      }
      this.spawnSparkle(this.player.x, this.player.y, "#d49b2a", 24);
      this.showBanner(cnt > 0 ? "詠唱【" + spellName + "】！解除 " + cnt + " 座寶箱陷阱！" : "詠唱【" + spellName + "】！確認周圍寶箱皆無陷阱！", "#b7882c");
      return true;
    }
    return false;
  }

  restoreTorch(amount = TIME_FLUTE_RESTORE_SEGMENTS) {
    if (!this.running) return false;
    const before = this.torchLeft;
    this.torchLeft = Math.min(this.torchTotal, this.torchLeft + amount);
    const gained = this.torchLeft - before;
    this.spawnSparkle(this.player.x, this.player.y, "#6ec6ff", 22);
    this.showBanner("時光回溯之笛響起！火把恢復 +" + (gained || amount) + " 格！", "#2b6cb0");
    this.callbacks.onTorchChange?.(this.torchLeft, this.torchTotal, this.isFever(), this.feverWindow);
    return true;
  }

  igniteFever(segments = 2) {
    if (!this.running) return false;
    const set = new Set(this.feverWindow);
    for (let i = 0; i < segments; i++) {
      set.add(Math.max(1, this.torchLeft - i));
    }
    this.feverWindow = Array.from(set).sort((a, b) => a - b);
    this.spawnSparkle(this.player.x, this.player.y, "#e04832", 26);
    this.showBanner("熱狂火炬點燃！朱紅熱火雙倍時段即刻爆發！", "#d63b2f");
    this.callbacks.onTorchChange?.(this.torchLeft, this.torchTotal, this.isFever(), this.feverWindow);
    return true;
  }

  isShortcutOpen(sc) {
    return this.unlockedShortcutIds.has(sc.id) || (this.shortcutUnlocked && this.shortcuts.length === 1);
  }

  unlockShortcut(sc) {
    if (!sc) return;
    const already = this.unlockedShortcutIds.has(sc.id);
    this.unlockedShortcutIds.add(sc.id);
    this.shortcutUnlocked = true;
    if (sc.kind === "sluice" && Array.isArray(sc.cells)) {
      for (const [cx, cy] of sc.cells) this.sluiceBridgeSet.add(cx + "," + cy);
      this.mapDirty = true;
    }
    if (!already) {
      this.spawnSparkle(sc.x, sc.y, "#e0b34c", 28);
      this.showBanner("開啟【" + sc.name + "】！日後再訪本迷宮也能直接通行！", "#b7882c");
      this.callbacks.onShortcutUnlock?.(this.dungeon?.id, sc.id);
      this.callbacks.onToast?.("已永久解鎖【" + sc.name + "】，下次入迷宮可直接推進深層！");
    }
  }

  teleportPlayer(tx, ty, msg) {
    this.player.x = tx;
    this.player.y = ty;
    this.shortcutCooldown = 75;
    this.warpCooldown = 75;
    this.moveTarget = null;
    this.updateCamera(true);
    this.revealFog();
    this.spawnSparkle(this.player.x, this.player.y, "#e0b34c", 24);
    if (msg) this.showBanner(msg, "#c8962e");
    this.checkZoneUpdate();
  }

  hasKeyFor(keyId) {
    if (!keyId) return true;
    if (this.collectedKeys.has(keyId)) return true;
    if (keyId.startsWith("fuda_") && this.hasPlaque) return true;
    if (keyId.startsWith("key_") && this.hasKey) return true;
    return false;
  }

  tryOpenDoor(d) {
    if (d.opened) return true;
    if (this.hasKeyFor(d.key)) {
      d.opened = true;
      this.spawnSparkle(d.x, d.y, "#e0b34c", 24);
      this.showBanner("解開【" + d.name + "】！道路暢通無阻！", "#c8962e");
      if (d.opensShortcut) {
        const sc = this.shortcuts.find(s => s.id === d.opensShortcut);
        if (sc) this.unlockShortcut(sc);
      }
      return true;
    }
    this.showBanner("【" + d.name + "】緊鎖著，需先於迷宮取得對應的鑰匙或木札！", "#a33024");
    return false;
  }

  goToFloor(targetIdx) {
    if (!this.running || targetIdx < 0 || targetIdx >= this.totalFloors) return false;
    this.floorIndex = targetIdx;
    const layouts = this.mapsV2Dungeon?.layouts || [];
    const lay = layouts[targetIdx % Math.max(1, layouts.length)] || null;
    this.buildMap(this.dungeon, this.mapsV2Dungeon, lay?.layoutId || null);
    this.showBanner(`抵達【${this.dungeon?.name || "迷宮"}・${this.floorIndex + 1}F】！`, "#b7882c");
    this.callbacks.onFloorChange?.(this.floorIndex + 1, this.totalFloors);
    return true;
  }

  applyTideCharm() {
    this.tideCharmActive = true;
    this.mapDirty = true;
    this.showBanner("【引波御守】發動！淹水暗道退潮開啟，水路全面可通行！", "#2d8a68");
    this.callbacks.onTideChange?.(this.tide, this.tideCharmActive);
  }

  useWardIncense() {
    this.stealthTimer = Math.max(this.stealthTimer, 540);
    this.showBanner("【退魔香】點燃！靈霧遮蔽氣息，妖魔暫時無法追擊！", "#2b6cb0");
  }

  useLureIncense() {
    this.igniteFever(2);
    this.showBanner("【招鬼香】點燃！戰意沸騰，立刻進入 2 格紅火雙倍時段！", "#c53a28");
  }

  interactNearest() {
    if (!this.running || this.paused) return false;
    for (const st of (this.stairs || [])) {
      if (Math.hypot(this.player.x - st.x, this.player.y - st.y) < 68) {
        this.goToFloor(st.targetFloor);
        return true;
      }
    }
    for (const k of this.keyItems) {
      if (!k.collected && Math.hypot(this.player.x - k.x, this.player.y - k.y) < 64) {
        this.collectKey(k);
        return true;
      }
    }
    for (const d of this.doors) {
      if (!d.opened && Math.hypot(this.player.x - d.x, this.player.y - d.y) < 66) {
        this.tryOpenDoor(d);
        return true;
      }
    }
    for (const sc of this.shortcuts) {
      const open = this.isShortcutOpen(sc);
      if (!open && Math.hypot(this.player.x - sc.x, this.player.y - sc.y) < 68) {
        this.unlockShortcut(sc);
        return true;
      }
      if (open && this.shortcutCooldown <= 0 && sc.aPx && sc.bPx) {
        if (Math.hypot(this.player.x - sc.aPx.x, this.player.y - sc.aPx.y) < 64) {
          this.teleportPlayer(sc.bPx.x, sc.bPx.y, "經【" + sc.name + "】直達深處！");
          return true;
        }
        if (sc.kind !== "sand_drop" && Math.hypot(this.player.x - sc.bPx.x, this.player.y - sc.bPx.y) < 64) {
          this.teleportPlayer(sc.aPx.x, sc.aPx.y, "經【" + sc.name + "】折返！");
          return true;
        }
      }
    }
    if (this.warpCooldown <= 0) {
      for (const w of this.warps) {
        if (Math.hypot(this.player.x - w.x, this.player.y - w.y) < 60 && w.toPx) {
          const label = w.kind === "torii" ? "同色鳥居傳送陣" : "七色湯池傳送";
          this.teleportPlayer(w.toPx.x, w.toPx.y, "啟動【" + label + "】，瞬移至另一端！");
          return true;
        }
      }
    }
    for (const ch of this.chests) {
      if (!ch.opened && Math.hypot(this.player.x - ch.x, this.player.y - ch.y) < 68) {
        this.openChest(ch);
        return true;
      }
    }
    this.triggerNearestEncounter(false);
    return true;
  }

  collectKey(k) {
    k.collected = true;
    this.collectedKeys.add(k.id);
    if (k.id.startsWith("fuda_") || (k.name && k.name.includes("木札"))) {
      this.hasPlaque = true;
    } else {
      this.hasKey = true;
    }
    this.spawnSparkle(k.x, k.y, "#e0b34c", 22);
    this.showBanner("取得【" + k.name + "】！可開啟迷宮內對應封印！", "#c8962e");
    this.callbacks.onTorchChange?.(this.torchLeft, this.torchTotal, this.isFever(), this.feverWindow);
  }

  openChest(ch) {
    ch.opened = true;
    if (ch.trapped) {
      ch.trapped = false;
      this.callbacks.onTrapTriggered?.();
      this.showBanner("觸發寶箱陷阱（全隊健康 -4）！仍取得【" + ch.item.name + "】！", "#b82c22");
    } else {
      this.showBanner("開啟" + (ch.rare ? "秘鑰藍箱" : "朱紅寶箱") + "！獲得【" + ch.item.name + "】", "#b7882c");
    }
    this.spawnSparkle(ch.x, ch.y, "#d4a028", 18);
    this.callbacks.onChestOpen?.(ch.item);
  }

  buildMap(dungeon, mapsV2Dungeon, forcedLayoutId) {
    const layouts = mapsV2Dungeon?.layouts || [];
    let lay = null;
    if (layouts.length > 0) {
      if (forcedLayoutId) lay = layouts.find(l => l.layoutId === forcedLayoutId) || null;
      if (!lay) lay = layouts[Math.floor(Math.random() * layouts.length)];
    }
    if (!lay) {
      this.layoutData = null;
      this.layoutId = "A";
      this.layoutTitle = "基本迴廊";
      this.cols = 16;
      this.rows = 9;
      this.grid = Array.from({ length: 9 }, (_, r) => Array.from({ length: 16 }, (_, c) => (r === 0 || r === 8 || c === 0 || c === 15 ? 1 : 0)));
      this.zoneGrid = Array.from({ length: 9 }, () => Array.from({ length: 16 }, (_, c) => (c < 5 ? "s" : c < 11 ? "m" : "d")));
      this.worldW = this.cols * this.tileW;
      this.worldH = this.rows * this.tileH;
      this.explored = new Uint8Array(this.cols * this.rows);
      this.player.x = 2.5 * this.tileW;
      this.player.y = 4.5 * this.tileH;
      this.poolColorMap.clear();
      this.sluiceBridgeSet.clear();
      this.keyItems = []; this.doors = []; this.shortcuts = []; this.warps = []; this.rooms = []; this.chests = []; this.patrols = [];
      this.updateCamera(true);
      this.revealFog();
      this.mapDirty = true;
      return;
    }

    this.layoutData = lay;
    this.layoutId = lay.layoutId;
    this.layoutTitle = lay.title || "";
    this.cols = lay.width;
    this.rows = lay.height;
    this.worldW = this.cols * this.tileW;
    this.worldH = this.rows * this.tileH;

    this.grid = lay.grid.map(row => Array.from(row, ch => Number(ch)));
    this.zoneGrid = (lay.zoneGrid || []).map(row => Array.from(row));
    this.explored = new Uint8Array(this.cols * this.rows);

    this.poolColorMap = new Map();
    for (const pt of (lay.poolTiles || [])) {
      this.poolColorMap.set(pt.col + "," + pt.row, pt.color);
    }

    this.sluiceBridgeSet = new Set();
    this.rooms = lay.rooms || [];

    const cx = (col) => (col + 0.5) * this.tileW;
    const cy = (row) => (row + 0.5) * this.tileH;

    this.player.x = cx(lay.spawn[0]);
    this.player.y = cy(lay.spawn[1]);
    this.player.facing = 0; this.player.dir = "right"; this.player.flipX = false;

    this.keyItems = (lay.keys || [])
      .filter(k => k.col !== null && k.col !== undefined && k.row !== null && k.row !== undefined)
      .map(k => ({ ...k, x: cx(k.col), y: cy(k.row), collected: false }));

    this.shortcuts = (lay.shortcuts || []).map(sc => {
      const item = {
        ...sc,
        x: cx(sc.col),
        y: cy(sc.row),
        aPx: sc.aPos ? { x: cx(sc.aPos[0]), y: cy(sc.aPos[1]) } : null,
        bPx: sc.bPos ? { x: cx(sc.bPos[0]), y: cy(sc.bPos[1]) } : null,
      };
      if (this.shortcutUnlocked && this.unlockedShortcutIds.size === 0) {
        this.unlockedShortcutIds.add(sc.id);
      }
      if (this.unlockedShortcutIds.has(sc.id) && sc.kind === "sluice" && Array.isArray(sc.cells)) {
        for (const [sx, sy] of sc.cells) this.sluiceBridgeSet.add(sx + "," + sy);
      }
      return item;
    });

    this.doors = (lay.doors || []).map(d => ({
      ...d,
      x: cx(d.col),
      y: cy(d.row),
      opened: Boolean(d.opensShortcut && this.unlockedShortcutIds.has(d.opensShortcut)),
    }));

    this.warps = (lay.warps || []).map(w => ({
      ...w,
      x: cx(w.col),
      y: cy(w.row),
      toPx: Array.isArray(w.to) ? { x: cx(w.to[0]), y: cy(w.to[1]) } : null,
    }));

    this.chestIcons.clear();
    this.chests = (lay.chests || []).map((ch, idx) => {
      const isRare = Boolean(ch.rare);
      const item = drawRandomLootItem(this.isFever() || isRare, this.lootOpts);
      if (item?.icon && !this.chestIcons.has(item.icon)) {
        this.chestIcons.set(item.icon, this.loadImg(item.icon));
      }
      return {
        id: "ch_" + idx,
        col: ch.col, row: ch.row,
        x: cx(ch.col), y: cy(ch.row),
        rare: isRare,
        kind: ch.kind || (isRare ? "blue_once" : "red_refresh"),
        room: ch.room || "",
        opened: false,
        trapped: !isRare && Math.random() < 0.22,
        item,
      };
    });

    this.patrols = (lay.patrols || []).map((pt, idx) => {
      const [pCol, pRow, tier] = pt;
      const isBoss = tier === "boss";
      const startX = cx(pCol);
      const startY = cy(pRow);
      const waypoints = this.buildPatrolWaypoints(pCol, pRow, isBoss ? 2 : 4);
      const zoneBonus = tier === "deep" || isBoss ? 2 : (tier === "mid" ? 1 : 0);
      const enemyPower = (dungeon.recommendedLevel || 1) * 0.9 + zoneBonus * 0.85 + (isBoss ? 1.8 : 0);
      return {
        id: "pat_" + idx + "_" + tier,
        x: startX, y: startY,
        r: isBoss ? 19 : 15,
        isBoss, tier, alive: true,
        facing: Math.PI,
        baseSpeed: isBoss ? 0.95 : (tier === "deep" ? 1.38 : tier === "mid" ? 1.25 : 1.12),
        power: enemyPower,
        aiState: "patrol",
        waypoints, wpIdx: 0,
      };
    });

    // 多層迷宮樓梯配置（1F→2F→最深層，靠近按 [E] 或點擊按鈕上下樓）
    this.stairs = [];
    if (this.floorIndex < this.totalFloors - 1) {
      // 在深區尋找一格可走地板放置往下一層（更深處）的階梯
      let sx = (this.cols - 3 + 0.5) * this.tileW, sy = (Math.floor(this.rows / 2) + 0.5) * this.tileH;
      outerDown: for (let c = this.cols - 2; c >= Math.floor(this.cols * 0.55); c--) {
        for (let r = 1; r < this.rows - 1; r++) {
          if (this.grid[r]?.[c] === 0) { sx = (c + 0.5) * this.tileW; sy = (r + 0.5) * this.tileH; break outerDown; }
        }
      }
      this.stairs.push({ kind: "down", targetFloor: this.floorIndex + 1, x: sx, y: sy, label: `前往 ${this.floorIndex + 2}F` });
    }
    if (this.floorIndex > 0) {
      this.stairs.push({ kind: "up", targetFloor: this.floorIndex - 1, x: this.player.x + 28, y: this.player.y, label: `返回 ${this.floorIndex}F` });
    }

    this.updateCamera(true);
    this.revealFog();
    this.mapDirty = true;
  }

  isWaterPassable() {
    return this.tide === "low" || this.tideCharmActive;
  }

  isTileWalkableBase(col, row) {
    if (col < 0 || col >= this.cols || row < 0 || row >= this.rows) return false;
    const v = this.grid[row][col];
    if (v === 1) return false;
    if (v === 2) return this.sluiceBridgeSet.has(col + "," + row) || this.isWaterPassable();
    return true;
  }

  buildPatrolWaypoints(startCol, startRow, maxDist) {
    const cx = (col) => (col + 0.5) * this.tileW;
    const cy = (row) => (row + 0.5) * this.tileH;
    const pts = [{ x: cx(startCol), y: cy(startRow) }];
    const dirs = [[1, 0], [-1, 0], [0, 1], [0, -1]];
    let curC = startCol, curR = startRow;
    for (let step = 0; step < 2; step++) {
      let best = null;
      for (const [dc, dr] of dirs) {
        let nc = curC, nr = curR, walked = 0;
        for (let k = 1; k <= maxDist; k++) {
          if (this.isTileWalkableBase(curC + dc * k, curR + dr * k)) {
            nc = curC + dc * k; nr = curR + dr * k; walked = k;
          } else break;
        }
        if (walked >= 2 && (!best || walked > best.walked)) best = { c: nc, r: nr, walked };
      }
      if (best && (best.c !== curC || best.r !== curR)) {
        curC = best.c; curR = best.r;
        pts.push({ x: cx(curC), y: cy(curR) });
      }
      dirs.push(dirs.shift());
    }
    return pts;
  }

  canWalk(x, y, r = 13, isPlayer = false) {
    const pts = [
      [x - r, y - r], [x + r, y - r], [x - r, y + r], [x + r, y + r],
      [x, y - r], [x, y + r], [x - r, y], [x + r, y],
    ];
    for (const [px, py] of pts) {
      if (!this.isTileWalkableBase(Math.floor(px / this.tileW), Math.floor(py / this.tileH))) return false;
    }
    for (const sc of this.shortcuts) {
      if (sc.kind === "push_rock" && !this.isShortcutOpen(sc)) {
        if (Math.hypot(x - sc.x, y - sc.y) < r + 18) {
          if (isPlayer) this.showBanner("巨岩擋住去路！靠近按 [E] 推落巨岩開通捷徑！", "#9c7225");
          return false;
        }
      }
    }
    for (const d of this.doors) {
      if (!d.opened && Math.hypot(x - d.x, y - d.y) < r + 18) {
        if (isPlayer && this.tryOpenDoor(d)) return true;
        return false;
      }
    }
    return true;
  }

  moveEntityWithCollision(ent, vx, vy, isPlayer = false) {
    const oldX = ent.x, oldY = ent.y;
    const rad = ent.r || 13;
    if (this.canWalk(ent.x + vx, ent.y + vy, rad, isPlayer)) {
      ent.x += vx; ent.y += vy;
    } else {
      if (vx !== 0 && this.canWalk(ent.x + vx, ent.y, rad, isPlayer)) ent.x += vx;
      if (vy !== 0 && this.canWalk(ent.x, ent.y + vy, rad, isPlayer)) ent.y += vy;
    }
    return Math.hypot(ent.x - oldX, ent.y - oldY);
  }

  updateCamera(instant = false) {
    const targetX = Math.max(0, Math.min(Math.max(0, this.worldW - this.canvas.width), this.player.x - this.canvas.width / 2));
    const targetY = Math.max(0, Math.min(Math.max(0, this.worldH - this.canvas.height), this.player.y - this.canvas.height / 2));
    if (instant) { this.camX = targetX; this.camY = targetY; }
    else { this.camX += (targetX - this.camX) * 0.16; this.camY += (targetY - this.camY) * 0.16; }
  }

  revealFog() {
    const pCol = Math.floor(this.player.x / this.tileW);
    const pRow = Math.floor(this.player.y / this.tileH);
    const inDark = this.grid[pRow]?.[pCol] === 8;
    const rad = inDark ? 3.8 : 5.0;
    const rCeil = Math.ceil(rad);
    for (let r = Math.max(0, pRow - rCeil); r <= Math.min(this.rows - 1, pRow + rCeil); r++) {
      for (let c = Math.max(0, pCol - rCeil); c <= Math.min(this.cols - 1, pCol + rCeil); c++) {
        if (Math.hypot(c - pCol, r - pRow) <= rad) this.explored[r * this.cols + c] = 1;
      }
    }
  }

  spawnSparkle(x, y, color, count = 10) {
    for (let i = 0; i < count; i++) {
      const a = Math.random() * Math.PI * 2;
      const spd = 0.8 + Math.random() * 2.4;
      this.sparkles.push({ x, y, vx: Math.cos(a) * spd, vy: Math.sin(a) * spd, color, life: 22 + Math.random() * 14 });
    }
  }

  showBanner(text, color = "#c53a28") {
    this.banner = { text, color, timer: 145 };
  }

  consumeTorch(amount = 1, opts = {}) {
    this.torchLeft = Math.max(0, this.torchLeft - amount);
    this.callbacks.onTorchChange?.(this.torchLeft, this.torchTotal, this.isFever(), this.feverWindow, opts);
    if (this.torchLeft <= 0 && !opts.inEncounter) {
      this.paused = true;
      this.showBanner("火把已燃盡！可選擇返回屋敷或續留再探一個月！", "#b82c22");
    }
  }

  markPatrolDefeated(patrolId) {
    const p = this.patrols.find(x => x.id === patrolId);
    if (p) p.alive = false;
  }

  checkZoneUpdate() {
    const z = this.getZoneAt(this.player.x, this.player.y);
    if (z.id !== this.currentZoneId) {
      this.currentZoneId = z.id;
      this.callbacks.onZoneChange?.(z);
      this.showBanner("踏入【" + z.label + "】！", z.color);
    }
  }

  triggerNearestEncounter(preferBoss = false) {
    if (!this.running || this.paused) return;
    if (this.torchLeft <= 0) {
      this.callbacks.onTorchChange?.(0, this.torchTotal, false, this.feverWindow, { inEncounter: false });
      return;
    }
    const alive = this.patrols.filter(p => p.alive);
    if (!alive.length) return;
    let target = preferBoss ? alive.find(p => p.isBoss) : null;
    if (!target) {
      alive.sort((a, b) => Math.hypot(a.x - this.player.x, a.y - this.player.y) - Math.hypot(b.x - this.player.x, b.y - this.player.y));
      target = alive[0];
    }
    this.paused = true;
    // 依原作火時計規則：進入戰鬥時火時計暫停，不額外消耗火把
    this.callbacks.onEncounter?.({
      patrolId: target.id, isBoss: target.isBoss, ambushType: "none", isAmbush: false,
      zone: this.getZoneAt(target.x, target.y), isFever: this.isFever(), torchLeft: this.torchLeft,
    });
  }

  update() {
    this.tick++;
    if (this.shortcutCooldown > 0) this.shortcutCooldown--;
    if (this.warpCooldown > 0) this.warpCooldown--;
    if (this.banner && this.banner.timer > 0) this.banner.timer--;
    this.sparkles = this.sparkles.filter(s => { s.x += s.vx; s.y += s.vy; s.life--; return s.life > 0; });
    if (this.paused) return;

    let dx = this.dpadDir.dx, dy = this.dpadDir.dy;
    if (this.keys.has("w") || this.keys.has("arrowup")) dy -= 1;
    if (this.keys.has("s") || this.keys.has("arrowdown")) dy += 1;
    if (this.keys.has("a") || this.keys.has("arrowleft")) dx -= 1;
    if (this.keys.has("d") || this.keys.has("arrowright")) dx += 1;

    if (dx === 0 && dy === 0 && this.moveTarget) {
      const tx = this.moveTarget.x - this.player.x, ty = this.moveTarget.y - this.player.y;
      const dist = Math.hypot(tx, ty);
      if (dist > 6) { dx = tx / dist; dy = ty / dist; } else { this.moveTarget = null; }
    }

    if (this.hasteTimer > 0) this.hasteTimer--;
    if (this.freezeTimer > 0) this.freezeTimer--;
    if (this.stealthTimer > 0) this.stealthTimer--;

    const isSprinting = this.keys.has("Shift");
    const speed = 3.05 * (this.hasteTimer > 0 ? 1.5 : 1.0) * (isSprinting ? 1.38 : 1.0);
    if (dx !== 0 || dy !== 0) {
      const len = Math.hypot(dx, dy) || 1;
      const vx = (dx / len) * speed, vy = (dy / len) * speed;
      const moved = this.moveEntityWithCollision(this.player, vx, vy, true);
      if (moved > 0.1) {
        this.player.facing = Math.atan2(vy, vx);
        const ax = Math.abs(vx), ay = Math.abs(vy);
        if (ay > ax * 1.15) {
          this.player.dir = vy < 0 ? "up" : "down";
          this.player.flipX = vy < 0 ? (vx < -0.15) : false;
        } else {
          this.player.dir = vx < 0 ? "left" : "right";
          this.player.flipX = vx < 0;
        }
        this.player.walkBob += isSprinting ? 0.36 : 0.25;
        this.stepAccum += moved;
        this.revealFog();
        if (isSprinting) {
          this.sprintAccum += moved;
          if (this.sprintAccum >= 220) { this.sprintAccum = 0; this.callbacks.onSprintDrain?.(); }
        }
        this.checkZoneUpdate();
        if (this.stepAccum >= TORCH_STEP_PX) {
          this.stepAccum = 0;
          this.consumeTorch(1, { inEncounter: false });
          if (!this.running || this.paused || this.torchLeft <= 0) return;
        }
      } else {
        this.moveTarget = null;
      }
    }

    this.updateCamera(false);

    for (const k of this.keyItems) {
      if (!k.collected && Math.hypot(this.player.x - k.x, this.player.y - k.y) < 30) this.collectKey(k);
    }
    for (const sc of this.shortcuts) {
      const open = this.isShortcutOpen(sc);
      if (!open && sc.kind !== "push_rock" && Math.hypot(this.player.x - sc.x, this.player.y - sc.y) < 28) {
        this.unlockShortcut(sc);
      } else if (open && this.shortcutCooldown <= 0 && sc.aPx && sc.bPx) {
        if (Math.hypot(this.player.x - sc.aPx.x, this.player.y - sc.aPx.y) < 24) {
          this.teleportPlayer(sc.bPx.x, sc.bPx.y, "經【" + sc.name + "】直達深處！");
        } else if (sc.kind !== "sand_drop" && Math.hypot(this.player.x - sc.bPx.x, this.player.y - sc.bPx.y) < 24) {
          this.teleportPlayer(sc.aPx.x, sc.aPx.y, "經【" + sc.name + "】折返！");
        }
      }
    }
    if (this.warpCooldown <= 0) {
      for (const w of this.warps) {
        if (w.toPx && Math.hypot(this.player.x - w.x, this.player.y - w.y) < 22) {
          const label = w.kind === "torii" ? "同色鳥居傳送陣" : "七色湯池傳送";
          this.teleportPlayer(w.toPx.x, w.toPx.y, "啟動【" + label + "】，瞬移至另一端！");
          break;
        }
      }
    }
    for (const ch of this.chests) {
      if (!ch.opened && Math.hypot(this.player.x - ch.x, this.player.y - ch.y) < 32) this.openChest(ch);
    }

    for (const p of this.patrols) {
      if (!p.alive) continue;
      const toPlayerX = this.player.x - p.x, toPlayerY = this.player.y - p.y;
      const pDist = Math.hypot(toPlayerX, toPlayerY);
      if (pDist > 820) continue;
      if (this.freezeTimer > 0) { p.aiState = "frozen"; continue; }
      const visionDist = p.isBoss ? 185 : 205;
      let targetVx = 0, targetVy = 0;
      if (this.stealthTimer <= 0 && pDist < visionDist && pDist > 4) {
        p.aiState = "chase";
        const chaseSpd = p.baseSpeed * (p.isBoss ? 1.28 : 1.40);
        targetVx = (toPlayerX / pDist) * chaseSpd;
        targetVy = (toPlayerY / pDist) * chaseSpd;
      } else {
        p.aiState = "patrol";
        const wp = p.waypoints[p.wpIdx] || p.waypoints[0];
        if (wp) {
          const tx = wp.x - p.x, ty = wp.y - p.y, dist = Math.hypot(tx, ty);
          if (dist < 6) p.wpIdx = (p.wpIdx + 1) % p.waypoints.length;
          else { targetVx = (tx / dist) * p.baseSpeed; targetVy = (ty / dist) * p.baseSpeed; }
        }
      }
      let moved = this.moveEntityWithCollision(p, targetVx, targetVy, false);
      if (moved < 0.08 && p.aiState !== "patrol") {
        const altSpd = p.baseSpeed * 1.1;
        if (Math.abs(targetVx) >= Math.abs(targetVy)) moved = this.moveEntityWithCollision(p, 0, toPlayerY >= 0 ? altSpd : -altSpd, false);
        else moved = this.moveEntityWithCollision(p, toPlayerX >= 0 ? altSpd : -altSpd, 0, false);
      } else if (moved < 0.08 && p.aiState === "patrol") {
        p.wpIdx = (p.wpIdx + 1) % p.waypoints.length;
      }
      if (moved > 0.05) p.facing = Math.atan2(targetVy, targetVx);

      const newDist = Math.hypot(this.player.x - p.x, this.player.y - p.y);
      if (newDist < 29 && this.torchLeft > 0) {
        const enemyToPlayerAngle = Math.atan2(this.player.y - p.y, this.player.x - p.x);
        const enemyDot = Math.cos(p.facing) * Math.cos(enemyToPlayerAngle) + Math.sin(p.facing) * Math.sin(enemyToPlayerAngle);
        const playerToEnemyAngle = Math.atan2(p.y - this.player.y, p.x - this.player.x);
        const playerDot = Math.cos(this.player.facing) * Math.cos(playerToEnemyAngle) + Math.sin(this.player.facing) * Math.sin(playerToEnemyAngle);
        let ambushType = "none";
        if (enemyDot < -0.25) ambushType = "player";
        else if (p.aiState === "chase" && playerDot < -0.25) ambushType = "enemy";
        const z = this.getZoneAt(p.x, p.y);
        this.paused = true;
        // 依原作火時計規則：遭遇戰鬥時火時計暫停，不額外扣火把
        if (ambushType === "player") this.showBanner("背後偷襲成功・我方先制奇襲！", "#c53a28");
        else if (ambushType === "enemy") this.showBanner("遭妖魔自背後奇襲・敵方先動！", "#7a1c1c");
        this.callbacks.onEncounter?.({
          patrolId: p.id, isBoss: p.isBoss, ambushType, isAmbush: ambushType === "player",
          zone: z, isFever: this.isFever(), torchLeft: this.torchLeft,
        });
        break;
      }
    }
  }

  drawTile(ctx, key, dx, dy) {
    const pos = TILE_POS[key];
    if (!pos || !this.tilesetImg || !this.tilesetImg.complete || this.tilesetImg.naturalWidth === 0) return false;
    ctx.drawImage(this.tilesetImg, pos[0] * this.tileW, pos[1] * this.tileH, this.tileW, this.tileH, dx, dy, this.tileW, this.tileH);
    return true;
  }

  drawIndiaPool(ctx, x, y, colorKey) {
    const pal = INDIA_POOL_PAL[colorKey] || INDIA_POOL_PAL.purple;
    const tw = this.tileW, th = this.tileH;
    const drawOval = (padX, padY, fill) => {
      ctx.fillStyle = fill;
      ctx.beginPath();
      ctx.ellipse(x + tw / 2, y + th / 2, tw / 2 - padX, th / 2 - padY, 0, 0, Math.PI * 2);
      ctx.fill();
    };
    drawOval(3, 3, pal[0]); drawOval(6, 6, pal[1]); drawOval(11, 10, pal[2]); drawOval(17, 14, pal[3]);
    ctx.strokeStyle = pal[4];
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.ellipse(x + tw / 2, y + th / 2, tw / 2 - 14, th / 2 - 12, 0, Math.PI * 1.1, Math.PI * 1.85);
    ctx.stroke();
    ctx.fillStyle = "rgba(255,255,255,0.52)";
    ctx.beginPath();
    ctx.ellipse(x + 26, y + 18, 4.5, 2.5, -0.2, 0, Math.PI * 2);
    ctx.fill();
  }

  rebuildMapCanvas() {
    this.mapDirty = false;
    this.mapCanvas.width = this.worldW;
    this.mapCanvas.height = this.worldH;
    const ctx = this.mapCtx;
    const civ = this.dungeon?.civKey || "japan";
    const pal = CIV_PALETTES[civ] || CIV_PALETTES.japan;
    const tw = this.tileW, th = this.tileH;
    const hasSheet = this.tilesetImg && this.tilesetImg.complete && this.tilesetImg.naturalWidth > 0;

    ctx.fillStyle = pal.wall;
    ctx.fillRect(0, 0, this.worldW, this.worldH);

    for (let r = 0; r < this.rows; r++) {
      for (let c = 0; c < this.cols; c++) {
        const v = this.grid[r][c];
        const x = c * tw, y = r * th;
        const zc = this.zoneGrid?.[r]?.[c] || "s";
        const variant = (r * 7 + c * 3) % 2;
        if (v === 1) {
          const southOpen = r + 1 < this.rows && this.grid[r + 1][c] !== 1;
          if (!hasSheet || !this.drawTile(ctx, southOpen ? "wall_front" : "wall_top", x, y)) {
            ctx.fillStyle = southOpen ? pal.wall : pal.wallTop;
            ctx.fillRect(x, y, tw, th);
          }
        } else if (v === 2) {
          if (this.sluiceBridgeSet.has(c + "," + r)) {
            if (!hasSheet || !this.drawTile(ctx, "bridge", x, y)) { ctx.fillStyle = pal.gold; ctx.fillRect(x, y, tw, th); }
            ctx.fillStyle = "rgba(40, 110, 170, 0.28)";
            ctx.fillRect(x, y, tw, th);
          } else if (!hasSheet || !this.drawTile(ctx, "water", x, y)) {
            ctx.fillStyle = "#265a7e"; ctx.fillRect(x, y, tw, th);
          }
        } else if (v === 3) {
          if (!hasSheet || !this.drawTile(ctx, "bridge", x, y)) { ctx.fillStyle = "#9c7b52"; ctx.fillRect(x, y, tw, th); }
        } else {
          if (!hasSheet || !this.drawTile(ctx, "floor_" + zc + variant, x, y)) {
            ctx.fillStyle = zc === "d" ? pal.floorDeep : (zc === "m" ? pal.floorMid : pal.floor);
            ctx.fillRect(x, y, tw, th);
          }
          if (v === 4) {
            const pCol = this.poolColorMap.get(c + "," + r);
            if (civ === "india" && pCol) this.drawIndiaPool(ctx, x, y, pCol);
            else if (hasSheet) this.drawTile(ctx, "gimmick", x, y);
          }
        }
      }
    }

    for (let r = 0; r < this.rows; r++) {
      for (let c = 0; c < this.cols; c++) {
        const x = c * tw, y = r * th, v = this.grid[r][c];
        if (v === 1 && r + 1 < this.rows && this.grid[r + 1][c] !== 1) {
          const g = ctx.createLinearGradient(0, y + th, 0, y + th + 14);
          g.addColorStop(0, "rgba(0,0,0,0.42)");
          g.addColorStop(1, "rgba(0,0,0,0)");
          ctx.fillStyle = g;
          ctx.fillRect(x, y + th, tw, 14);
        }
        if (v === 8) { ctx.fillStyle = "rgba(5, 6, 18, 0.45)"; ctx.fillRect(x, y, tw, th); }
        else if (v === 9) { ctx.fillStyle = "rgba(210, 240, 255, 0.22)"; ctx.fillRect(x, y, tw, th); }
        else if (v === 2 && r > 0 && this.grid[r - 1][c] !== 1 && this.grid[r - 1][c] !== 2) {
          ctx.fillStyle = "rgba(0,0,0,0.34)"; ctx.fillRect(x, y, tw, 6);
        }
      }
    }

    if (hasSheet) {
      let seed = 1337;
      for (const ch of (civ + this.layoutId)) seed = (seed * 31 + ch.charCodeAt(0)) >>> 0;
      const rng = mulberry32(seed);
      const wallProps = ["egypt", "greece", "india", "mesoamerica", "china"].includes(civ) ? ["pillar", "statue"] : ["tree", "pillar"];
      const floorProps = ["lantern", "tree", "pillar", "statue"];
      for (let r = 1; r < this.rows - 1; r++) {
        for (let c = 1; c < this.cols - 1; c++) {
          if (this.grid[r][c] === 1 && this.grid[r + 1][c] === 1 && rng() < 0.032) {
            this.drawTile(ctx, wallProps[Math.floor(rng() * wallProps.length)], c * tw, r * th - 6);
          } else if (this.grid[r][c] === 0 && this.grid[r - 1][c] === 1 && rng() < 0.13) {
            this.drawTile(ctx, floorProps[Math.floor(rng() * floorProps.length)], c * tw, r * th - 10);
          }
        }
      }
    }
  }

  render() {
    if (this.mapDirty) this.rebuildMapCanvas();
    const ctx = this.ctx;
    const vw = this.canvas.width, vh = this.canvas.height;
    const civ = this.dungeon?.civKey || "japan";
    const pal = CIV_PALETTES[civ] || CIV_PALETTES.japan;
    const camX = Math.round(this.camX), camY = Math.round(this.camY);

    ctx.clearRect(0, 0, vw, vh);
    ctx.drawImage(this.mapCanvas, camX, camY, vw, vh, 0, 0, vw, vh);

    ctx.save();
    ctx.translate(-camX, -camY);
    const inView = (x, y, pad = 90) => x >= camX - pad && x <= camX + vw + pad && y >= camY - pad && y <= camY + vh + pad;

    for (const w of this.warps) {
      if (!inView(w.x, w.y)) continue;
      const col = WARP_COLORS[w.color] || pal.gold;
      const pulse = 0.65 + 0.35 * Math.sin(this.tick * 0.08);
      ctx.save();
      ctx.strokeStyle = col; ctx.globalAlpha = pulse; ctx.lineWidth = 3;
      ctx.beginPath(); ctx.ellipse(w.x, w.y + 4, 22, 14, 0, 0, Math.PI * 2); ctx.stroke();
      ctx.globalAlpha = 1;
      if (w.kind === "torii") {
        ctx.fillStyle = col;
        ctx.fillRect(w.x - 16, w.y - 22, 32, 5); ctx.fillRect(w.x - 13, w.y - 14, 26, 4);
        ctx.fillRect(w.x - 11, w.y - 18, 4, 28); ctx.fillRect(w.x + 7, w.y - 18, 4, 28);
      }
      ctx.restore();
    }

    for (const sc of this.shortcuts) {
      const open = this.isShortcutOpen(sc);
      if (!open && inView(sc.x, sc.y)) {
        if (sc.kind === "push_rock") {
          ctx.fillStyle = "#5c5147"; ctx.beginPath(); ctx.arc(sc.x, sc.y, 20, 0, Math.PI * 2); ctx.fill();
          ctx.strokeStyle = "#2b241e"; ctx.lineWidth = 2.5; ctx.stroke();
          ctx.fillStyle = "#fff8e8"; ctx.font = "bold 11px sans-serif"; ctx.textAlign = "center";
          ctx.fillText("巨岩[E]", sc.x, sc.y - 23);
        } else {
          if (!this.drawTile(ctx, "gate_lock", sc.x - this.tileW / 2, sc.y - this.tileH / 2)) {
            ctx.fillStyle = "#6c5238"; ctx.fillRect(sc.x - 18, sc.y - 18, 36, 36);
          }
          ctx.fillStyle = "#ffe59c"; ctx.font = "bold 11px sans-serif"; ctx.textAlign = "center";
          ctx.fillText("捷徑機關[E]", sc.x, sc.y - 24);
        }
      }
      if (open) {
        const nodes = [
          sc.aPx ? { ...sc.aPx, label: "捷徑・" + sc.name } : null,
          sc.bPx && sc.kind !== "sand_drop" ? { ...sc.bPx, label: "折返・" + sc.name } : null,
        ].filter(Boolean);
        for (const nd of nodes) {
          if (!inView(nd.x, nd.y)) continue;
          const pulse = 0.7 + 0.3 * Math.sin(this.tick * 0.09);
          ctx.save();
          ctx.fillStyle = "rgba(224, 180, 70, " + (0.28 * pulse).toFixed(2) + ")";
          ctx.beginPath(); ctx.ellipse(nd.x, nd.y + 4, 22, 13, 0, 0, Math.PI * 2); ctx.fill();
          ctx.strokeStyle = "#f2c95a"; ctx.lineWidth = 2.5; ctx.stroke();
          ctx.fillStyle = "#fff5d2"; ctx.font = "bold 11px sans-serif"; ctx.textAlign = "center";
          ctx.fillText(nd.label + " [E]", nd.x, nd.y - 16);
          ctx.restore();
        }
      }
    }

    for (const d of this.doors) {
      if (d.opened || !inView(d.x, d.y)) continue;
      if (!this.drawTile(ctx, "gate_lock", d.x - this.tileW / 2, d.y - this.tileH / 2)) {
        ctx.fillStyle = "#5c2e28"; ctx.fillRect(d.x - 20, d.y - 20, 40, 40);
      }
      ctx.fillStyle = "#ffd98a"; ctx.font = "bold 11px sans-serif"; ctx.textAlign = "center";
      ctx.fillText("🔒" + d.name, d.x, d.y - 22);
    }

    for (const k of this.keyItems) {
      if (k.collected || !inView(k.x, k.y)) continue;
      const bob = Math.sin(this.tick * 0.1) * 4;
      ctx.save();
      ctx.fillStyle = "rgba(235, 190, 70, 0.32)";
      ctx.beginPath(); ctx.arc(k.x, k.y + bob, 16, 0, Math.PI * 2); ctx.fill();
      if (!this.drawTile(ctx, "marker_a", k.x - this.tileW / 2, k.y - this.tileH / 2 + bob)) {
        ctx.fillStyle = "#f2c95a"; ctx.beginPath(); ctx.arc(k.x, k.y + bob, 9, 0, Math.PI * 2); ctx.fill();
      }
      ctx.fillStyle = "#fff8dc"; ctx.font = "bold 11px sans-serif"; ctx.textAlign = "center";
      ctx.fillText(k.name, k.x, k.y - 20 + bob);
      ctx.restore();
    }

    for (const ch of this.chests) {
      if (!inView(ch.x, ch.y)) continue;
      if (ch.opened) ctx.globalAlpha = 0.38;
      if (!this.drawTile(ctx, ch.rare ? "chest_rare" : "chest_normal", ch.x - this.tileW / 2, ch.y - this.tileH / 2)) {
        ctx.fillStyle = ch.rare ? "#2e6fb8" : "#c54228"; ctx.fillRect(ch.x - 14, ch.y - 11, 28, 22);
      }
      ctx.globalAlpha = 1;
      if (!ch.opened) {
        ctx.fillStyle = ch.rare ? "#b9e2ff" : "#ffe6a3";
        ctx.font = "bold 10px sans-serif"; ctx.textAlign = "center";
        ctx.fillText(ch.rare ? "藍箱" : "寶箱", ch.x, ch.y - 18);
      }
    }

    if (this.moveTarget && inView(this.moveTarget.x, this.moveTarget.y)) {
      ctx.strokeStyle = "rgba(255, 240, 175, 0.78)"; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.arc(this.moveTarget.x, this.moveTarget.y, 8 + Math.sin(this.tick * 0.2) * 3, 0, Math.PI * 2); ctx.stroke();
    }

    for (const p of this.patrols) {
      if (!p.alive || !inView(p.x, p.y)) continue;
      const pCol = Math.floor(p.x / this.tileW), pRow = Math.floor(p.y / this.tileH);
      if (pRow >= 0 && pRow < this.rows && pCol >= 0 && pCol < this.cols && !this.explored[pRow * this.cols + pCol]) continue;
      const bob = Math.sin(this.tick * 0.14 + p.x * 0.05) * 3;
      ctx.save();
      ctx.fillStyle = "rgba(0,0,0,0.34)";
      ctx.beginPath(); ctx.ellipse(p.x, p.y + p.r - 1, p.r * 0.9, p.r * 0.42, 0, 0, Math.PI * 2); ctx.fill();
      const grad = ctx.createRadialGradient(p.x - 4, p.y - 6 + bob, 2, p.x, p.y + bob, p.r + 3);
      if (p.isBoss) { grad.addColorStop(0, "#ffd580"); grad.addColorStop(0.45, "#d63026"); grad.addColorStop(1, "#4a0c12"); }
      else if (p.tier === "deep") { grad.addColorStop(0, "#ff9e78"); grad.addColorStop(0.55, "#a62b38"); grad.addColorStop(1, "#321024"); }
      else { grad.addColorStop(0, "#c89eff"); grad.addColorStop(0.55, "#5e358c"); grad.addColorStop(1, "#1e1233"); }
      ctx.fillStyle = grad; ctx.beginPath(); ctx.arc(p.x, p.y + bob, p.r, 0, Math.PI * 2); ctx.fill();
      const fx = Math.cos(p.facing) * 6, fy = Math.sin(p.facing) * 4;
      ctx.fillStyle = p.aiState === "frozen" ? "#9ce8ff" : "#fff5b8";
      ctx.beginPath(); ctx.arc(p.x + fx - 3, p.y + fy - 2 + bob, 2.5, 0, Math.PI * 2); ctx.arc(p.x + fx + 3, p.y + fy - 2 + bob, 2.5, 0, Math.PI * 2); ctx.fill();
      ctx.textAlign = "center";
      if (p.isBoss) { ctx.fillStyle = "#ffe59c"; ctx.font = "bold 12px sans-serif"; ctx.fillText("👹大將", p.x, p.y - p.r - 8 + bob); }
      else if (p.aiState === "chase") { ctx.fillStyle = "#ff4e38"; ctx.font = "bold 15px sans-serif"; ctx.fillText("！", p.x, p.y - p.r - 6 + bob); }
      else if (p.aiState === "frozen") { ctx.fillStyle = "#9ce8ff"; ctx.font = "bold 11px sans-serif"; ctx.fillText("眠", p.x, p.y - p.r - 6 + bob); }
      ctx.restore();
    }

    {
      const bob = Math.sin(this.player.walkBob) * 3;
      ctx.save();
      if (this.stealthTimer > 0) ctx.globalAlpha = 0.55;
      ctx.fillStyle = "rgba(0,0,0,0.34)";
      ctx.beginPath(); ctx.ellipse(this.player.x, this.player.y + 15, 16, 7, 0, 0, Math.PI * 2); ctx.fill();
      if (this.hasteTimer > 0) {
        ctx.strokeStyle = "rgba(28, 210, 190, 0.72)"; ctx.lineWidth = 2.5;
        ctx.beginPath(); ctx.ellipse(this.player.x, this.player.y + 12, 22, 10, 0, 0, Math.PI * 2); ctx.stroke();
      }
      const dir = this.player.dir || "right";
      const viewImg = dir === "down"
        ? (this.leadViews?.front || this.leadImg)
        : (dir === "up" ? (this.leadViews?.back || this.leadImg) : (this.leadViews?.side || this.leadImg));
      const dnaFrame = this.partyLeadDna
        ? getDNAFrame(this.partyLeadDna, Math.abs(bob) > 0.2 ? "move" : "idle", Math.floor(this.tick / 7))
        : null;
      if (dnaFrame) {
        ctx.save();
        ctx.translate(this.player.x, this.player.y - 4 + bob);
        if (this.player.flipX || dir === "left") ctx.scale(-1, 1);
        drawDNAAligned(ctx, dnaFrame, 48);
        ctx.restore();
      } else if (viewImg && viewImg.complete && viewImg.naturalWidth > 0) {
        ctx.save();
        ctx.translate(this.player.x, this.player.y - 4 + bob);
        if (this.player.flipX) ctx.scale(-1, 1);
        ctx.drawImage(viewImg, -24, -24, 48, 48);
        ctx.restore();
      } else {
        ctx.fillStyle = "#6fd0f0"; ctx.beginPath(); ctx.arc(this.player.x, this.player.y + bob, 16, 0, Math.PI * 2); ctx.fill();
      }
      ctx.restore();
    }

    for (const s of this.sparkles) {
      if (!inView(s.x, s.y)) continue;
      ctx.fillStyle = s.color; ctx.globalAlpha = Math.max(0, Math.min(1, s.life / 24));
      ctx.beginPath(); ctx.arc(s.x, s.y, 3.2, 0, Math.PI * 2); ctx.fill();
    }
    ctx.globalAlpha = 1;

    const cStart = Math.max(0, Math.floor(camX / this.tileW) - 1);
    const cEnd = Math.min(this.cols - 1, Math.ceil((camX + vw) / this.tileW) + 1);
    const rStart = Math.max(0, Math.floor(camY / this.tileH) - 1);
    const rEnd = Math.min(this.rows - 1, Math.ceil((camY + vh) / this.tileH) + 1);
    const pCol = this.player.x / this.tileW, pRow = this.player.y / this.tileH;
    const liveSight = this.grid[Math.floor(pRow)]?.[Math.floor(pCol)] === 8 ? 3.8 : 5.2;

    for (let r = rStart; r <= rEnd; r++) {
      for (let c = cStart; c <= cEnd; c++) {
        const exp = this.explored[r * this.cols + c];
        const x = c * this.tileW, y = r * this.tileH;
        if (!exp) {
          ctx.fillStyle = pal.fog; ctx.fillRect(x, y, this.tileW, this.tileH);
        } else {
          const dist = Math.hypot(c + 0.5 - pCol, r + 0.5 - pRow);
          if (dist > liveSight) {
            const alpha = Math.min(0.42, (dist - liveSight) * 0.14);
            ctx.fillStyle = "rgba(10, 8, 14, " + alpha.toFixed(2) + ")";
            ctx.fillRect(x, y, this.tileW, this.tileH);
          }
        }
      }
    }
    ctx.restore();

    const pxScreen = this.player.x - camX, pyScreen = this.player.y - camY;
    const vig = ctx.createRadialGradient(pxScreen, pyScreen, 165, pxScreen, pyScreen, 520);
    vig.addColorStop(0, "rgba(0,0,0,0)"); vig.addColorStop(1, "rgba(8,6,12,0.44)");
    ctx.fillStyle = vig; ctx.fillRect(0, 0, vw, vh);

    const curRoom = this.getCurrentRoomName();
    const roomTag = curRoom ? (this.layoutTitle + "・" + curRoom) : ("佈局 " + this.layoutId + "・" + this.layoutTitle);
    ctx.save();
    ctx.font = "bold 13px sans-serif";
    const twTag = ctx.measureText(roomTag).width + 20;
    ctx.fillStyle = "rgba(18, 14, 16, 0.72)";
    ctx.beginPath(); ctx.roundRect(12, 10, twTag, 26, 6); ctx.fill();
    ctx.strokeStyle = "rgba(220, 185, 110, 0.55)"; ctx.lineWidth = 1; ctx.stroke();
    ctx.fillStyle = "#f9ead0"; ctx.textAlign = "left"; ctx.fillText(roomTag, 22, 27);
    ctx.restore();

    this.renderFireClockMinimap(ctx);

    if (this.banner && this.banner.timer > 0) {
      const a = Math.min(1, this.banner.timer / 24);
      ctx.save(); ctx.globalAlpha = a; ctx.font = "bold 15px sans-serif";
      const bw = Math.min(vw - 80, ctx.measureText(this.banner.text).width + 44);
      const bx = (vw - bw) / 2, by = 46;
      ctx.fillStyle = "rgba(20, 14, 16, 0.88)";
      ctx.beginPath(); ctx.roundRect(bx, by, bw, 34, 8); ctx.fill();
      ctx.strokeStyle = this.banner.color; ctx.lineWidth = 2; ctx.stroke();
      ctx.fillStyle = "#fff6e2"; ctx.textAlign = "center"; ctx.fillText(this.banner.text, vw / 2, by + 22);
      ctx.restore();
    }
  }

  getCurrentRoomName() {
    if (!this.rooms.length) return "";
    const pCol = this.player.x / this.tileW, pRow = this.player.y / this.tileH;
    let best = null, bestD = 7.5;
    for (const rm of this.rooms) {
      const d = Math.hypot(rm.col - pCol, rm.row - pRow);
      if (d < bestD) { bestD = d; best = rm; }
    }
    return best ? best.name : "";
  }

  renderFireClockMinimap(ctx) {
    const cx = this.minimapCx, cy = this.minimapCy, R = this.minimapR;
    const scale = 3.1;
    const pCol = this.player.x / this.tileW, pRow = this.player.y / this.tileH;

    ctx.save();
    ctx.shadowColor = "rgba(0,0,0,0.55)"; ctx.shadowBlur = 12;
    ctx.fillStyle = "rgba(216, 198, 156, 0.92)";
    ctx.beginPath(); ctx.arc(cx, cy, R, 0, Math.PI * 2); ctx.fill();
    ctx.shadowBlur = 0;

    ctx.save();
    ctx.beginPath(); ctx.arc(cx, cy, R - 7, 0, Math.PI * 2); ctx.clip();

    const maxTiles = Math.ceil((R - 6) / scale) + 1;
    const r0 = Math.max(0, Math.floor(pRow) - maxTiles), r1 = Math.min(this.rows - 1, Math.ceil(pRow) + maxTiles);
    const c0 = Math.max(0, Math.floor(pCol) - maxTiles), c1 = Math.min(this.cols - 1, Math.ceil(pCol) + maxTiles);
    for (let r = r0; r <= r1; r++) {
      for (let c = c0; c <= c1; c++) {
        if (!this.explored[r * this.cols + c]) continue;
        const v = this.grid[r][c];
        if (v === 1) continue;
        const mx = cx + (c - pCol) * scale, my = cy + (r - pRow) * scale;
        if (v === 2 && !this.sluiceBridgeSet.has(c + "," + r)) ctx.fillStyle = "#3a6e96";
        else if (v === 3 || this.sluiceBridgeSet.has(c + "," + r)) ctx.fillStyle = "#a67c46";
        else if (v === 4) ctx.fillStyle = "#7e4ab8";
        else ctx.fillStyle = "#2b221c";
        ctx.fillRect(mx - scale * 0.5, my - scale * 0.5, scale + 0.6, scale + 0.6);
      }
    }

    for (const ch of this.chests) {
      if (ch.opened || !this.explored[ch.row * this.cols + ch.col]) continue;
      const mx = cx + (ch.col - pCol) * scale, my = cy + (ch.row - pRow) * scale;
      ctx.fillStyle = ch.rare ? "#4cc2ff" : "#f5c242";
      ctx.fillRect(mx - 2.5, my - 2.5, 5, 5);
    }

    for (const sc of this.shortcuts) {
      if (!this.isShortcutOpen(sc)) continue;
      for (const pos of [sc.aPos, sc.bPos]) {
        if (!pos) continue;
        const mx = cx + (pos[0] - pCol) * scale, my = cy + (pos[1] - pRow) * scale;
        ctx.fillStyle = "#32d488";
        ctx.beginPath(); ctx.arc(mx, my, 3, 0, Math.PI * 2); ctx.fill();
      }
    }

    for (const p of this.patrols) {
      if (!p.alive) continue;
      const ec = p.x / this.tileW, er = p.y / this.tileH;
      const dist = Math.hypot(ec - pCol, er - pRow);
      const exp = this.explored[Math.floor(er) * this.cols + Math.floor(ec)];
      if (dist > 12 && !exp) continue;
      const mx = cx + (ec - pCol) * scale, my = cy + (er - pRow) * scale;
      if (p.isBoss) {
        ctx.fillStyle = (this.tick % 30 < 15) ? "#ff3b28" : "#ffd260";
        ctx.beginPath(); ctx.moveTo(mx, my - 5); ctx.lineTo(mx + 5, my); ctx.lineTo(mx, my + 5); ctx.lineTo(mx - 5, my); ctx.closePath(); ctx.fill();
      } else {
        ctx.fillStyle = "#e03828";
        ctx.beginPath(); ctx.arc(mx, my, 2.7, 0, Math.PI * 2); ctx.fill();
      }
    }

    ctx.save();
    ctx.translate(cx, cy); ctx.rotate(this.player.facing + Math.PI / 2);
    ctx.fillStyle = "#f2b828"; ctx.strokeStyle = "#3b2310"; ctx.lineWidth = 1.4;
    ctx.beginPath(); ctx.moveTo(0, -6.5); ctx.lineTo(-4.8, 5); ctx.lineTo(0, 2.5); ctx.lineTo(4.8, 5); ctx.closePath(); ctx.fill(); ctx.stroke();
    ctx.restore();

    ctx.restore();

    ctx.strokeStyle = "#4a331d"; ctx.lineWidth = 5;
    ctx.beginPath(); ctx.arc(cx, cy, R - 2, 0, Math.PI * 2); ctx.stroke();
    ctx.strokeStyle = "#c99b44"; ctx.lineWidth = 1.5;
    ctx.beginPath(); ctx.arc(cx, cy, R - 6, 0, Math.PI * 2); ctx.stroke();

    const total = this.torchTotal || 8;
    for (let i = 0; i < total; i++) {
      const segNum = i + 1;
      const angle = -Math.PI / 2 + (i * Math.PI * 2) / total;
      const fx = cx + Math.cos(angle) * (R - 2), fy = cy + Math.sin(angle) * (R - 2);
      const lit = segNum <= this.torchLeft;
      const isFev = this.allRedFire || this.feverWindow.includes(segNum);
      ctx.beginPath(); ctx.ellipse(fx, fy, 5.2, 7.2, angle + Math.PI / 2, 0, Math.PI * 2);
      if (lit) {
        ctx.fillStyle = isFev ? "#ff482c" : "#4cb6f5"; ctx.fill();
        ctx.strokeStyle = isFev ? "#ffe099" : "#d4f2ff"; ctx.lineWidth = 1.2; ctx.stroke();
      } else {
        ctx.fillStyle = "#3a3538"; ctx.fill();
      }
    }
    ctx.restore();
  }

  loop() {
    if (!this.running) return;
    this.update();
    this.render();
    this.rafId = requestAnimationFrame(() => this.loop());
  }
}
