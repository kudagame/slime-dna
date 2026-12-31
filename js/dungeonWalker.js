import { getDNAFrame, drawDNAAligned } from "./dnaArt.js?v=0.7.26";
import { getMemberDNA } from "./beastAvailability.js?v=0.7.26";
// dungeonWalker.js — v0.6.0 捲軸探索迷宮引擎（大於一畫面鏡頭捲動、未探索迷霧、右下火時計小地圖、8文明Tileset、多佈局隨機、跨趟捷徑保留、防穿牆AI與雙向偷襲）
import { drawRandomLootItem, TIME_FLUTE_RESTORE_SEGMENTS, TORCH_STEP_PX } from "./gameSystems.js?v=0.7.26";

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
    this.encounterInvuln = 0;
    this._portalLockKey = null;
    this._lastInteractHintKey = "";
    this.currentZoneId = "shallow";

    this.leadImg = null;
    this.tilesetImg = null;
    this.tilesetCache = new Map();
    this.obliquePacks = new Map();
    this.chestIcons = new Map();

    this.viewCols = 16;
    this.viewRows = 9;
    this.tileW = 64;
    this.tileH = 56;
    this.canvas.width = 1024;
    this.canvas.height = 560;

    this.cols = 16;
    this.rows = 9;
    this.worldW = this.cols * this.tileW;
    this.worldH = this.rows * this.tileH;
    this.camX = 0;
    this.camY = 0;
    this.camLookX = 0;
    this.camLookY = 0;

    this.grid = [];
    this.zoneGrid = [];
    this.explored = new Uint8Array(16 * 9);
    this.poolColorMap = new Map();
    this.sluiceBridgeSet = new Set();
    this.mapCanvas = document.createElement("canvas");
    this.mapCtx = this.mapCanvas.getContext("2d");
    this.fogCanvas = document.createElement("canvas");
    this.fogCtx = this.fogCanvas.getContext("2d");
    this.mapDirty = true;
    this.baseMapSrc = null;
    this.baseMapImg = null;
    this.baseMapFailed = false;
    this.showCollisionOverlay = false;

    this.player = { x: 136, y: 243, vx: 0, vy: 0, r: 11.5, facing: 0, dir: "right", flipX: false, walkBob: 0 };
    this.chests = [];
    this.patrols = [];
    this.keyItems = [];
    this.doors = [];
    this.shortcuts = [];
    this.warps = [];
    this.rooms = [];
    this.worldProps = [];
    this.sparkles = [];
    this.ambientParticles = [];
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

    this.joy = {
      active: false,
      pointerId: null,
      ox: 0, oy: 0,
      cx: 0, cy: 0,
      r: 56,
      dx: 0, dy: 0,
      moved: false,
      downTime: 0,
    };
    this._lastFrameTime = 0;
    this._resizeObs = null;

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
    this._toCanvasCoords = (e) => {
      const rect = this.canvas.getBoundingClientRect();
      if (!rect.width || !rect.height) return { sx: 0, sy: 0 };
      return {
        sx: (e.clientX - rect.left) * (this.canvas.width / rect.width),
        sy: (e.clientY - rect.top) * (this.canvas.height / rect.height),
      };
    };

    this._onPointerDown = (e) => {
      if (!this.running || this.paused) return;
      if (this.joy.pointerId !== null) return;
      const { sx, sy } = this._toCanvasCoords(e);
      if (Math.hypot(sx - this.minimapCx, sy - this.minimapCy) <= this.minimapR + 12) return;
      e.preventDefault();
      try { this.canvas.setPointerCapture(e.pointerId); } catch (_) {}
      const r = Math.max(44, Math.min(58, Math.round(Math.min(this.canvas.width, this.canvas.height) * 0.125)));
      let ox = Math.max(r + 12, Math.min(this.canvas.width - r - 12, sx));
      let oy = Math.max(r + 44, Math.min(this.canvas.height - r - 12, sy));
      const distMini = Math.hypot(ox - this.minimapCx, oy - this.minimapCy);
      const minClear = r + this.minimapR + 14;
      if (distMini < minClear && distMini > 0.1) {
        const ang = Math.atan2(oy - this.minimapCy, ox - this.minimapCx);
        ox = Math.max(r + 12, this.minimapCx + Math.cos(ang) * minClear);
        oy = Math.max(r + 44, this.minimapCy + Math.sin(ang) * minClear);
      }
      this.joy.pointerId = e.pointerId;
      this.joy.r = r;
      this.joy.ox = ox;
      this.joy.oy = oy;
      this.joy.cx = sx;
      this.joy.cy = sy;
      this.joy.dx = 0;
      this.joy.dy = 0;
      this.joy.moved = false;
      this.joy.active = false;
      this.joy.downTime = performance.now();
    };

    this._onPointerMove = (e) => {
      if (!this.running || this.paused) return;
      if (this.joy.pointerId !== e.pointerId) return;
      e.preventDefault();
      const { sx, sy } = this._toCanvasCoords(e);
      this.joy.cx = sx;
      this.joy.cy = sy;
      const ddx = sx - this.joy.ox;
      const ddy = sy - this.joy.oy;
      const dist = Math.hypot(ddx, ddy);
      if (dist > 8) {
        this.joy.moved = true;
        this.joy.active = true;
        this.moveTarget = null;
      }
      const dz = this.joy.r * 0.20;
      if (dist > dz) {
        const mag = Math.min(1, (dist - dz) / (this.joy.r - dz));
        this.joy.dx = (ddx / dist) * mag;
        this.joy.dy = (ddy / dist) * mag;
      } else {
        this.joy.dx = 0;
        this.joy.dy = 0;
      }
    };

    this._onPointerUp = (e) => {
      if (this.joy.pointerId !== e.pointerId) return;
      const wasMoved = this.joy.moved;
      const { sx, sy } = this._toCanvasCoords(e);
      this.joy.pointerId = null;
      this.joy.active = false;
      this.joy.dx = 0;
      this.joy.dy = 0;
      this.joy.moved = false;
      if (!wasMoved && this.running && !this.paused) {
        if (this.getNearestInteractable()) {
          this.interactNearest();
        } else {
          this.moveTarget = {
            x: Math.max(this.tileW, Math.min(this.worldW - this.tileW, sx + this.camX)),
            y: Math.max(this.tileH, Math.min(this.worldH - this.tileH, sy + this.camY)),
          };
        }
      }
    };

    this._onResize = () => {
      if (this.running) this.resizeCanvas();
    };
  }

  resizeCanvas() {
    const parent = this.canvas.parentElement;
    const pw = parent ? parent.clientWidth : 1024;
    const ph = parent ? parent.clientHeight : 560;
    if (pw < 80 || ph < 80) return;
    const zoom = pw < 540 ? Math.max(0.78, Math.min(0.90, pw / 460)) : 1.0;
    const cw = Math.max(360, Math.round(pw / zoom));
    const ch = Math.max(320, Math.round(ph / zoom));
    if (this.canvas.width !== cw || this.canvas.height !== ch) {
      this.canvas.width = cw;
      this.canvas.height = ch;
    }
    this.minimapR = Math.max(46, Math.min(72, Math.round(Math.min(cw, ch) * 0.13)));
    this.minimapCx = cw - this.minimapR - 14;
    this.minimapCy = ch - this.minimapR - 14;
    this.fogCanvas.width = Math.max(48, Math.ceil(cw / 8));
    this.fogCanvas.height = Math.max(48, Math.ceil(ch / 8));
    this.updateCamera(true);
  }

  loadObliquePack(civKey) {
    if (civKey !== "japan") return null;
    if (this.obliquePacks.has(civKey)) return this.obliquePacks.get(civKey);
    const names = [
      "floor_shallow", "floor_mid", "floor_deep", "water", "bridge",
      "wall_top", "wall_front", "wall_relief",
      "prop_torii", "prop_lantern", "prop_pillar", "prop_sakura",
      "prop_chest", "prop_chest_rare", "prop_boulder", "prop_arch",
    ];
    const pack = {};
    for (const n of names) {
      const img = new Image();
      img.onload = () => { this.mapDirty = true; };
      img.src = "assets/dungeon_oblique/" + civKey + "/" + n + ".png";
      pack[n] = img;
    }
    this.obliquePacks.set(civKey, pack);
    return pack;
  }

  initAmbientParticles(civKey) {
    const count = 34;
    this.ambientParticles = [];
    for (let i = 0; i < count; i++) {
      this.ambientParticles.push({
        x: Math.random() * Math.max(600, this.canvas.width),
        y: Math.random() * Math.max(400, this.canvas.height),
        vx: civKey === "japan" ? (-0.35 - Math.random() * 0.45) : (Math.random() - 0.5) * 0.4,
        vy: civKey === "japan" ? (0.28 + Math.random() * 0.45) : (civKey === "norse" ? (0.45 + Math.random() * 0.5) : (-0.15 - Math.random() * 0.3)),
        size: 1.8 + Math.random() * 2.4,
        phase: Math.random() * Math.PI * 2,
        kind: (civKey === "japan" && i % 3 === 0) ? "firefly" : "petal",
      });
    }
  }

  facilityScale() {
    return this.dungeon?.civKey === "japan" ? 1 : 0.5;
  }

  getPortalKeyAt(px, py, maxDist = 34) {
    for (const st of (this.stairs || [])) {
      if (Math.hypot(px - st.x, py - st.y) < maxDist) return "st_" + st.kind + "_" + st.targetFloor;
    }
    for (let i = 0; i < this.warps.length; i++) {
      const w = this.warps[i];
      if (Math.hypot(px - w.x, py - w.y) < maxDist) return "w_" + i;
    }
    for (const sc of this.shortcuts) {
      if (this.isShortcutOpen(sc) && sc.aPx && sc.bPx) {
        if (Math.hypot(px - sc.aPx.x, py - sc.aPx.y) < maxDist) return "sc_a_" + sc.id;
        if (sc.kind !== "sand_drop" && Math.hypot(px - sc.bPx.x, py - sc.bPx.y) < maxDist) return "sc_b_" + sc.id;
      }
    }
    return null;
  }

  getNearestInteractable(maxDist = 52) {
    const px = this.player.x, py = this.player.y;
    const scFac = this.facilityScale();
    const portalDist = Math.min(34, maxDist);
    for (const k of this.keyItems) {
      if (!k.collected && Math.hypot(px - k.x, py - k.y) < maxDist) {
        return { key: "k_" + k.id, x: k.x, y: k.y - 26, actionLabel: "拾取鑰匙", label: "拾取 " + (k.name || "鑰匙") };
      }
    }
    for (const d of this.doors) {
      if (!d.opened && Math.hypot(px - d.x, py - d.y) < maxDist + 4) {
        return { key: "d_" + d.id, x: d.x, y: d.y - 44, actionLabel: "開啟門鎖", label: "開啟門鎖" };
      }
    }
    for (const ch of this.chests) {
      if (!ch.opened && Math.hypot(px - ch.x, py - ch.y) < maxDist) {
        const img = this.facilitySprite(this.chestFacilityName(ch));
        const dh = img ? img.naturalHeight * scFac : 40;
        return { key: "ch_" + ch.id, x: ch.x, y: ch.y + 14 - dh - 10, actionLabel: "開啟寶箱", label: "開啟寶箱" };
      }
    }
    for (const sc of this.shortcuts) {
      if (sc.kind === "push_rock" && !this.isShortcutOpen(sc) && Math.hypot(px - sc.x, py - sc.y) < maxDist + 4) {
        const img = this.facilitySprite("boulder");
        const dh = img ? img.naturalHeight * scFac : 44;
        return { key: "sc_u_" + sc.id, x: sc.x, y: sc.y + 16 - dh - 10, actionLabel: "開啟捷徑", label: "推落巨岩" };
      }
      if (this.isShortcutOpen(sc) && sc.aPx && sc.bPx) {
        const ka = "sc_a_" + sc.id, kb = "sc_b_" + sc.id;
        if (this._portalLockKey !== ka && Math.hypot(px - sc.aPx.x, py - sc.aPx.y) < portalDist) {
          return { key: ka, isPortal: true, x: sc.aPx.x, y: sc.aPx.y - 30, actionLabel: "進入捷徑", label: "進入捷徑" };
        }
        if (sc.kind !== "sand_drop" && this._portalLockKey !== kb && Math.hypot(px - sc.bPx.x, py - sc.bPx.y) < portalDist) {
          return { key: kb, isPortal: true, x: sc.bPx.x, y: sc.bPx.y - 30, actionLabel: "進入捷徑", label: "進入捷徑" };
        }
      }
    }
    for (let i = 0; i < this.warps.length; i++) {
      const w = this.warps[i];
      const wk = "w_" + i;
      if (this._portalLockKey !== wk && Math.hypot(px - w.x, py - w.y) < portalDist) {
        return { key: wk, isPortal: true, x: w.x, y: w.y - 34, actionLabel: "進入傳送", label: w.label || "進入傳送" };
      }
    }
    for (const st of (this.stairs || [])) {
      const stk = "st_" + st.kind + "_" + st.targetFloor;
      if (this._portalLockKey !== stk && Math.hypot(px - st.x, py - st.y) < portalDist) {
        const img = st.kind === "down" && !(st.drawnInMap && this.hasReadyBaseMap()) ? this.facilitySprite("stairs_down") : null;
        const dh = img ? img.naturalHeight * scFac : 32;
        return { key: stk, isPortal: true, x: st.x, y: st.y + 14 - dh - 10, actionLabel: st.label, label: st.label };
      }
    }
    for (const sp of (this.savePoints || [])) {
      if (Math.hypot(px - sp.x, py - sp.y) < maxDist) {
        const img = this.facilitySprite("save_shrine");
        const dh = img ? img.naturalHeight * scFac : 46;
        const sName = this.dungeon?.civKey === "greece" ? "神龕存檔" : this.dungeon?.civKey === "norse" ? "火盆存檔" : "石燈存檔";
        return { key: "sp_" + sp.col + "_" + sp.row, x: sp.x, y: sp.y + 14 - dh - 10, actionLabel: sName, label: sName };
      }
    }
    return null;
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
    img.src = "assets/dungeon_tilesets/tileset_" + key + ".png?v=0.7.26";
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
    this.encounterInvuln = 90;
    this._portalLockKey = null;
    this.currentZoneId = "shallow";

    const rigBase = "assets/slime_v8_rig/" + this.partyLeadStyle + "/views/";
    this.leadViews = {
      front: this.loadImg(rigBase + "front_34/composed_256.png"),
      side: this.loadImg(rigBase + "side_right/composed_256.png"),
      back: this.loadImg(rigBase + "battle_back_right/composed_256.png"),
    };
    this.leadImg = this.leadViews.side;
    this.tilesetImg = this.loadTileset(dungeon?.civKey || "japan");
    this.loadObliquePack(dungeon?.civKey || "japan");
    this.facilitySprite("boulder");
    this.initAmbientParticles(dungeon?.civKey || "japan");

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
    if (typeof window !== "undefined") window.__dungeonWalker = this;
    this.running = true;
    this.paused = false;

    window.addEventListener("keydown", this._onKeyDown);
    window.addEventListener("keyup", this._onKeyUp);
    this.canvas.addEventListener("pointerdown", this._onPointerDown);
    this.canvas.addEventListener("pointermove", this._onPointerMove);
    this.canvas.addEventListener("pointerup", this._onPointerUp);
    this.canvas.addEventListener("pointercancel", this._onPointerUp);
    window.addEventListener("resize", this._onResize);
    this.resizeCanvas();
    if (typeof ResizeObserver !== "undefined" && this.canvas.parentElement) {
      this._resizeObs?.disconnect();
      this._resizeObs = new ResizeObserver(() => { if (this.running) this.resizeCanvas(); });
      this._resizeObs.observe(this.canvas.parentElement);
    }
    this._lastFrameTime = performance.now();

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
    this.canvas.removeEventListener("pointermove", this._onPointerMove);
    this.canvas.removeEventListener("pointerup", this._onPointerUp);
    this.canvas.removeEventListener("pointercancel", this._onPointerUp);
    window.removeEventListener("resize", this._onResize);
    this._resizeObs?.disconnect();
    this._resizeObs = null;
    this.joy.active = false;
    this.joy.pointerId = null;
    this.joy.dx = 0; this.joy.dy = 0;
  }

  setPaused(flag) {
    const wasPaused = this.paused;
    this.paused = Boolean(flag);
    if (wasPaused && !this.paused) this.encounterInvuln = Math.max(this.encounterInvuln || 0, 90);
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
    this.shortcutCooldown = 45;
    this.warpCooldown = 45;
    this.encounterInvuln = 90;
    this._portalLockKey = this.getPortalKeyAt(tx, ty, 44);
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
    this.encounterInvuln = 90;
    this._portalLockKey = this.getPortalKeyAt(this.player.x, this.player.y, 44);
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
    // 同一次按鍵會同時經過 walker 與鍵盤導覽兩個 keydown 處理，避免一次 E 互動兩次（下樓後又在新樓層觸發遭遇或折返）。
    const now = performance.now();
    if (this._lastInteractAt != null && now - this._lastInteractAt < 50) return false;
    this._lastInteractAt = now;
    for (const st of (this.stairs || [])) {
      if (Math.hypot(this.player.x - st.x, this.player.y - st.y) < 36) {
        this.goToFloor(st.targetFloor);
        return true;
      }
    }
    for (const k of this.keyItems) {
      if (!k.collected && Math.hypot(this.player.x - k.x, this.player.y - k.y) < 54) {
        this.collectKey(k);
        return true;
      }
    }
    for (const d of this.doors) {
      if (!d.opened && Math.hypot(this.player.x - d.x, this.player.y - d.y) < 58) {
        this.tryOpenDoor(d);
        return true;
      }
    }
    for (const sc of this.shortcuts) {
      const open = this.isShortcutOpen(sc);
      if (!open && Math.hypot(this.player.x - sc.x, this.player.y - sc.y) < 56) {
        this.unlockShortcut(sc);
        return true;
      }
      if (open && this.shortcutCooldown <= 0 && sc.aPx && sc.bPx) {
        if (Math.hypot(this.player.x - sc.aPx.x, this.player.y - sc.aPx.y) < 36) {
          this.teleportPlayer(sc.bPx.x, sc.bPx.y, "經【" + sc.name + "】直達深處！");
          return true;
        }
        if (sc.kind !== "sand_drop" && Math.hypot(this.player.x - sc.bPx.x, this.player.y - sc.bPx.y) < 36) {
          this.teleportPlayer(sc.aPx.x, sc.aPx.y, "經【" + sc.name + "】折返！");
          return true;
        }
      }
    }
    if (this.warpCooldown <= 0) {
      for (const w of this.warps) {
        if (Math.hypot(this.player.x - w.x, this.player.y - w.y) < 36 && w.toPx) {
          const label = w.kind === "torii" ? "同色鳥居傳送陣" : (w.kind === "shrine" ? (w.label || "祠門傳送") : "七色湯池傳送");
          this.teleportPlayer(w.toPx.x, w.toPx.y, "啟動【" + label + "】，瞬移至另一端！");
          return true;
        }
      }
    }
    for (const ch of this.chests) {
      if (!ch.opened && Math.hypot(this.player.x - ch.x, this.player.y - ch.y) < 54) {
        this.openChest(ch);
        return true;
      }
    }
    for (const sp of (this.savePoints || [])) {
      if (Math.hypot(this.player.x - sp.x, this.player.y - sp.y) < 54) {
        const ok = this.callbacks.onSavePoint?.({ dungeonId: this.dungeon?.id, floor: this.floorIndex + 1, col: sp.col, row: sp.row });
        if (ok) {
          this.spawnSparkle(sp.x, sp.y - 30, "#f7d98c", 20);
          this.showBanner("【" + (this.dungeon?.civKey === "greece" ? "神龕" : this.dungeon?.civKey === "norse" ? "火盆" : "地藏石燈籠") + "】已存檔！重新載入時會帶著目前的戰利品回到屋敷。", "#c8962e");
        } else {
          this.showBanner("【" + (this.dungeon?.civKey === "greece" ? "神龕" : this.dungeon?.civKey === "norse" ? "火盆" : "地藏石燈籠") + "】存檔失敗，請再試一次。", "#b82c22");
        }
        return true;
      }
    }
    return false;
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
      if (!lay) lay = layouts[0];
    }
    if (!lay) {
      this.savePoints = [];
      this.layoutData = null;
      this.baseMapSrc = null; this.baseMapImg = null; this.baseMapFailed = false;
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
    this.baseMapSrc = lay.baseMap || null;
    this.baseMapImg = null;
    this.baseMapFailed = false;
    if (this.baseMapSrc) {
      const bmImg = new Image();
      bmImg.onload = () => { if (this.baseMapImg === bmImg) this.mapDirty = true; };
      bmImg.onerror = () => { if (this.baseMapImg === bmImg) { this.baseMapFailed = true; this.mapDirty = true; } };
      bmImg.src = this.baseMapSrc;
      this.baseMapImg = bmImg;
    }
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
    this.player.r = 16;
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

    this.savePoints = ["japan", "greece", "norse", "egypt"].includes(dungeon?.civKey) ? (lay.savePoints || []).map(([col, row]) => ({ col, row, x: cx(col), y: cy(row) })) : [];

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
        locked: Boolean(ch.locked),
        requiresKey: Boolean(ch.requiresKey),
        keyId: ch.keyId || null,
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
        r: isBoss ? 24 : 19,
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
      let sx, sy;
      if (Array.isArray(lay.stairsDown) && lay.stairsDown.length >= 2) {
        sx = cx(lay.stairsDown[0]);
        sy = cy(lay.stairsDown[1]);
      } else {
        sx = (this.cols - 3 + 0.5) * this.tileW;
        sy = (Math.floor(this.rows / 2) + 0.5) * this.tileH;
        outerDown: for (let c = this.cols - 2; c >= Math.floor(this.cols * 0.55); c--) {
          for (let r = 1; r < this.rows - 1; r++) {
            if (this.grid[r]?.[c] === 0) { sx = (c + 0.5) * this.tileW; sy = (r + 0.5) * this.tileH; break outerDown; }
          }
        }
      }
      this.stairs.push({ kind: "down", targetFloor: this.floorIndex + 1, x: sx, y: sy, drawnInMap: Boolean(lay.stairsDownInMap), label: `前往 ${this.floorIndex + 2}F` });
    }
    if (this.floorIndex > 0) {
      const hasFixedUp = Array.isArray(lay.stairsUp) && lay.stairsUp.length >= 2;
      const ux = hasFixedUp ? cx(lay.stairsUp[0]) : (this.player.x + 28);
      const uy = hasFixedUp ? cy(lay.stairsUp[1]) : this.player.y;
      this.stairs.push({ kind: "up", targetFloor: this.floorIndex - 1, x: ux, y: uy, drawnInMap: Boolean(lay.stairsUpInMap), label: `返回 ${this.floorIndex}F` });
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
    if (v === 2) return !this.layoutData?.waterBlocked && (this.sluiceBridgeSet.has(col + "," + row) || this.isWaterPassable());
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
    const rad = ent.r || 12;
    if (this.canWalk(ent.x + vx, ent.y + vy, rad, isPlayer)) {
      ent.x += vx; ent.y += vy;
    } else {
      let movedX = false, movedY = false;
      if (vx !== 0 && this.canWalk(ent.x + vx, ent.y, rad, isPlayer)) {
        ent.x += vx; movedX = true;
      }
      if (vy !== 0 && this.canWalk(ent.x, ent.y + vy, rad, isPlayer)) {
        ent.y += vy; movedY = true;
      }
      if (isPlayer) {
        if (!movedX && Math.abs(vx) > 0.2 && Math.abs(vy) < Math.abs(vx) * 0.65) {
          const nudgeSpd = Math.min(Math.abs(vx) * 0.85, 2.8);
          for (const off of [7, 13, 19]) {
            const upOk = this.canWalk(ent.x + Math.sign(vx) * 4, ent.y - off, rad, false);
            const dnOk = this.canWalk(ent.x + Math.sign(vx) * 4, ent.y + off, rad, false);
            if (upOk && !dnOk && this.canWalk(ent.x, ent.y - nudgeSpd, rad, false)) { ent.y -= nudgeSpd; break; }
            if (dnOk && !upOk && this.canWalk(ent.x, ent.y + nudgeSpd, rad, false)) { ent.y += nudgeSpd; break; }
          }
        } else if (!movedY && Math.abs(vy) > 0.2 && Math.abs(vx) < Math.abs(vy) * 0.65) {
          const nudgeSpd = Math.min(Math.abs(vy) * 0.85, 2.8);
          for (const off of [7, 13, 19]) {
            const lfOk = this.canWalk(ent.x - off, ent.y + Math.sign(vy) * 4, rad, false);
            const rtOk = this.canWalk(ent.x + off, ent.y + Math.sign(vy) * 4, rad, false);
            if (lfOk && !rtOk && this.canWalk(ent.x - nudgeSpd, ent.y, rad, false)) { ent.x -= nudgeSpd; break; }
            if (rtOk && !lfOk && this.canWalk(ent.x + nudgeSpd, ent.y, rad, false)) { ent.x += nudgeSpd; break; }
          }
        }
      }
    }
    return Math.hypot(ent.x - oldX, ent.y - oldY);
  }

  updateCamera(instant = false, dt = 1 / 60) {
    const desiredLookX = Math.max(-44, Math.min(44, (this.player.vx || 0) * 11));
    const desiredLookY = Math.max(-34, Math.min(34, (this.player.vy || 0) * 9));
    if (instant) {
      this.camLookX = 0; this.camLookY = 0;
    } else {
      const lk = 1 - Math.exp(-4.5 * dt);
      this.camLookX += (desiredLookX - this.camLookX) * lk;
      this.camLookY += (desiredLookY - this.camLookY) * lk;
    }
    const maxCamX = Math.max(0, this.worldW - this.canvas.width);
    const maxCamY = Math.max(0, this.worldH - this.canvas.height);
    const targetX = maxCamX > 0
      ? Math.max(0, Math.min(maxCamX, this.player.x + this.camLookX - this.canvas.width / 2))
      : -(this.canvas.width - this.worldW) / 2;
    const targetY = maxCamY > 0
      ? Math.max(0, Math.min(maxCamY, this.player.y + this.camLookY - this.canvas.height / 2))
      : -(this.canvas.height - this.worldH) / 2;
    if (instant) {
      this.camX = targetX; this.camY = targetY;
    } else {
      const k = 1 - Math.exp(-8.5 * dt);
      this.camX += (targetX - this.camX) * k;
      this.camY += (targetY - this.camY) * k;
    }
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
    const now = performance.now();
    const dt = this._lastFrameTime ? Math.min(0.05, Math.max(0.004, (now - this._lastFrameTime) / 1000)) : (1 / 60);
    this._lastFrameTime = now;
    const dt60 = dt * 60;

    this.tick++;
    if (this.shortcutCooldown > 0) this.shortcutCooldown--;
    if (this.warpCooldown > 0) this.warpCooldown--;
    if (this.encounterInvuln > 0) this.encounterInvuln--;
    if (this.banner && this.banner.timer > 0) this.banner.timer--;
    this.sparkles = this.sparkles.filter(s => { s.x += s.vx * dt60; s.y += s.vy * dt60; s.life--; return s.life > 0; });

    const vw = this.canvas.width, vh = this.canvas.height;
    for (const pt of this.ambientParticles) {
      pt.phase += dt * 2.2;
      pt.x += (pt.vx + Math.sin(pt.phase) * 0.25) * dt60;
      pt.y += pt.vy * dt60;
      if (pt.x < -12) pt.x = vw + 12;
      if (pt.x > vw + 12) pt.x = -12;
      if (pt.y < -12) pt.y = vh + 12;
      if (pt.y > vh + 12) pt.y = -12;
    }

    if (this.paused) return;

    let dx = this.dpadDir.dx + (this.joy.active ? this.joy.dx : 0);
    let dy = this.dpadDir.dy + (this.joy.active ? this.joy.dy : 0);
    let kbX = 0, kbY = 0;
    if (this.keys.has("w") || this.keys.has("arrowup")) kbY -= 1;
    if (this.keys.has("s") || this.keys.has("arrowdown")) kbY += 1;
    if (this.keys.has("a") || this.keys.has("arrowleft")) kbX -= 1;
    if (this.keys.has("d") || this.keys.has("arrowright")) kbX += 1;
    if (kbX !== 0 || kbY !== 0) {
      const kLen = Math.hypot(kbX, kbY) || 1;
      dx = kbX / kLen;
      dy = kbY / kLen;
    } else {
      const jLen = Math.hypot(dx, dy);
      if (jLen > 1) { dx /= jLen; dy /= jLen; }
    }

    if (dx === 0 && dy === 0 && this.moveTarget) {
      const tx = this.moveTarget.x - this.player.x, ty = this.moveTarget.y - this.player.y;
      const dist = Math.hypot(tx, ty);
      if (dist > 8) { dx = tx / dist; dy = ty / dist; } else { this.moveTarget = null; }
    }

    if (this.hasteTimer > 0) this.hasteTimer--;
    if (this.freezeTimer > 0) this.freezeTimer--;
    if (this.stealthTimer > 0) this.stealthTimer--;

    const isSprinting = this.keys.has("Shift");
    const maxSpeed = 3.55 * (this.hasteTimer > 0 ? 1.48 : 1.0) * (isSprinting ? 1.36 : 1.0);
    const pCol = Math.floor(this.player.x / this.tileW);
    const pRow = Math.floor(this.player.y / this.tileH);
    const onIce = this.grid[pRow]?.[pCol] === 9;

    const targetVx = dx * maxSpeed;
    const targetVy = dy * maxSpeed;
    const accelRate = (dx !== 0 || dy !== 0) ? (onIce ? 5.0 : 18.0) : (onIce ? 2.1 : 22.0);
    const blend = 1 - Math.exp(-accelRate * dt);
    this.player.vx = (this.player.vx || 0) + (targetVx - (this.player.vx || 0)) * blend;
    this.player.vy = (this.player.vy || 0) + (targetVy - (this.player.vy || 0)) * blend;
    if (Math.hypot(this.player.vx, this.player.vy) < 0.06 && dx === 0 && dy === 0) {
      this.player.vx = 0; this.player.vy = 0;
    }

    const stepVx = this.player.vx * dt60;
    const stepVy = this.player.vy * dt60;
    if (Math.abs(stepVx) > 0.01 || Math.abs(stepVy) > 0.01) {
      const moved = this.moveEntityWithCollision(this.player, stepVx, stepVy, true);
      if (moved > 0.08) {
        const dirVx = (dx !== 0 || dy !== 0) ? dx : this.player.vx;
        const dirVy = (dx !== 0 || dy !== 0) ? dy : this.player.vy;
        this.player.facing = Math.atan2(dirVy, dirVx);
        const ax = Math.abs(dirVx), ay = Math.abs(dirVy);
        if (ay > ax * 1.12) {
          this.player.dir = dirVy < 0 ? "up" : "down";
          this.player.flipX = dirVy < 0 ? (dirVx < -0.15) : false;
        } else {
          this.player.dir = dirVx < 0 ? "left" : "right";
          this.player.flipX = dirVx < 0;
        }
        this.player.walkBob += (isSprinting ? 0.38 : 0.27) * dt60;
        this.stepAccum += moved;
        this.revealFog();
        if (isSprinting) {
          this.sprintAccum += moved;
          if (this.sprintAccum >= 220) { this.sprintAccum = 0; this.callbacks.onSprintDrain?.(); }
        }
        if (this.stepAccum >= TORCH_STEP_PX) {
          this.stepAccum -= TORCH_STEP_PX;
          this.consumeTorch(1, { inEncounter: false });
        }
        this.checkZoneUpdate();
        const nr = Math.floor(this.player.y / this.tileH), nc = Math.floor(this.player.x / this.tileW);
        if (this.grid[nr]?.[nc] === 7 && this.layoutData?.dropTo) {
          const [tx, ty] = this.layoutData.dropTo;
          this.teleportPlayer(tx, ty, "踏入流沙落坑，滑落至下層密道！");
        }
      } else if (this.moveTarget) {
        this.moveTarget = null;
      }
    }
    this.updateCamera(false, dt);

    if (this._portalLockKey) {
      const curP = this.getPortalKeyAt(this.player.x, this.player.y, 48);
      if (curP !== this._portalLockKey) this._portalLockKey = null;
    }
    for (const k of this.keyItems) {
      if (!k.collected && Math.hypot(this.player.x - k.x, this.player.y - k.y) < 32) this.collectKey(k);
    }
    for (const sc of this.shortcuts) {
      const open = this.isShortcutOpen(sc);
      if (!open && sc.kind !== "push_rock" && Math.hypot(this.player.x - sc.x, this.player.y - sc.y) < 30) {
        this.unlockShortcut(sc);
      }
    }
    for (const ch of this.chests) {
      if (!ch.opened && Math.hypot(this.player.x - ch.x, this.player.y - ch.y) < 32) this.openChest(ch);
    }
    const nearNow = this.getNearestInteractable();
    const nearKey = nearNow ? nearNow.key : "";
    if (nearKey !== this._lastInteractHintKey) {
      this._lastInteractHintKey = nearKey;
      this.callbacks.onInteractHint?.(nearNow);
    }

    for (const p of this.patrols) {
      if (!p.alive) continue;
      const toPlayerX = this.player.x - p.x, toPlayerY = this.player.y - p.y;
      const pDist = Math.hypot(toPlayerX, toPlayerY);
      if (pDist > 820) continue;
      if (this.freezeTimer > 0) { p.aiState = "frozen"; continue; }
      const liveSight = (this.isFever() ? 4.4 : 3.7) * this.tileW;
      const visionDist = Math.min(p.isBoss ? 185 : 200, liveSight * 0.9);
      let targetVx = 0, targetVy = 0;
      if (this.stealthTimer <= 0 && this.encounterInvuln <= 0 && pDist < visionDist && pDist > 4) {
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
      const hitDist = (this.player.r || 16) + (p.r || 19) - 4;
      if (this.encounterInvuln <= 0 && newDist < hitDist && newDist < liveSight && this.torchLeft > 0) {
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


  // 日本迷宮設施圖：素材已縮至遊戲尺寸，以 1:1 最近鄰繪製。
  facilitySprite(name) {
    const civ = this.dungeon?.civKey;
    if (!["japan", "greece", "norse", "egypt"].includes(civ)) return null;
    // 希臘 O3、北歐 O4、埃及 O5a 用各自設施圖；埃及存檔點與貓砂坑尚未有圖，沿用原本畫法。
    const folders = {
      japan: ["boulder", "save_shrine", "stairs_down", "key", "chest_red_closed", "chest_red_open", "chest_blue_closed", "chest_blue_open"],
      greece: ["save_shrine", "key", "chest_red_closed", "chest_red_open", "chest_blue_closed", "chest_blue_open", "shortcut_column", "stairs_up", "water_gate_closed", "stepping_stones"],
      norse: ["save_shrine", "key", "chest_red_closed", "chest_red_open", "chest_blue_closed", "chest_blue_open", "ice_wall", "shortcut_runestone"],
      egypt: ["chest_red_closed", "chest_red_open", "chest_blue_closed", "chest_blue_open", "key_fuda_i", "key_fuda_ro", "key_fuda_ha", "door_i", "door_ro", "door_ha"],
    };
    if (!this.civFacilities) this.civFacilities = {};
    if (!this.civFacilities[civ]) {
      this.civFacilities[civ] = {};
      for (const n of folders[civ]) {
        const img = new Image();
        img.src = "assets/dungeon_props/" + civ + "/" + n + ".png";
        this.civFacilities[civ][n] = img;
      }
    }
    const img = this.civFacilities[civ][name];
    return img && img.complete && img.naturalWidth > 0 ? img : null;
  }

  // 地圖在畫布上的一顆美術像素大約幾 px。道具要跟它所在的地圖同一顆像素大小。
  mapPixelBlock() {
    const src = String(this.baseMapSrc || this.layoutData?.baseMap || "");
    if (src.includes("greece_2f")) return 5;
    if (src.includes("norse_")) return 6;
    if (src.includes("egypt_1f")) return 7;
    if (src.includes("egypt_2f")) return 6;
    if (src.includes("egypt_")) return 6;
    if (src.includes("greece_1f") || src.includes("japan_")) return 2;
    return this.dungeon?.civKey === "japan" ? 2 : 4;
  }

  // 先縮到「顯示尺寸 / 地圖像素」，再以最近鄰放大，讓道具的像素塊等於地圖的像素塊。
  pixelMatchedFacility(img, block) {
    if (!this._facPixelCache) this._facPixelCache = new Map();
    const sc = this.facilityScale();
    const key = img.src + "|" + block + "|" + sc;
    const hit = this._facPixelCache.get(key);
    if (hit) return hit;
    const dw = Math.max(1, Math.round(img.naturalWidth * sc));
    const dh = Math.max(1, Math.round(img.naturalHeight * sc));
    const sw = Math.max(1, Math.round(dw / block));
    const sh = Math.max(1, Math.round(dh / block));
    const small = document.createElement("canvas");
    small.width = sw;
    small.height = sh;
    const sctx = small.getContext("2d");
    // 最近鄰取樣，避免平均縮小把道具抹成比地圖更糊的色塊。
    sctx.imageSmoothingEnabled = false;
    sctx.drawImage(img, 0, 0, sw, sh);
    const pix = sctx.getImageData(0, 0, sw, sh);
    const data = pix.data;
    for (let i = 3; i < data.length; i += 4) data[i] = data[i] < 96 ? 0 : 255;
    sctx.putImageData(pix, 0, 0);
    const out = document.createElement("canvas");
    out.width = sw * block;
    out.height = sh * block;
    const octx = out.getContext("2d");
    octx.imageSmoothingEnabled = false;
    octx.drawImage(small, 0, 0, sw, sh, 0, 0, out.width, out.height);
    const rec = { canvas: out, w: out.width, h: out.height };
    this._facPixelCache.set(key, rec);
    return rec;
  }

  drawFacilitySprite(ctx, img, x, bottom) {
    const rec = this.pixelMatchedFacility(img, this.mapPixelBlock());
    const w = rec.w;
    const h = rec.h;
    this.drawGroundShadow(ctx, x, bottom - 3, Math.max(14, w * 0.42), Math.max(5, w * 0.14), 0.34);
    ctx.save();
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(rec.canvas, Math.round(x - w / 2), Math.round(bottom - h), w, h);
    ctx.restore();
  }

  // 紅箱＝一般寶箱（red_refresh）；藍箱＝稀有寶箱（rare / blue_once，俗稱秘鑰藍箱）或上鎖寶箱。
  chestFacilityName(ch) {
    const blue = Boolean(ch.rare || ch.kind === "blue_once" || ch.locked || ch.requiresKey || ch.keyId);
    return "chest_" + (blue ? "blue_" : "red_") + (ch.opened ? "open" : "closed");
  }

  hasReadyBaseMap() {
    return Boolean(this.baseMapImg && !this.baseMapFailed && this.baseMapImg.complete && this.baseMapImg.naturalWidth > 0);
  }

  rebuildMapCanvas() {
    this.mapDirty = false;
    this.mapCanvas.width = this.worldW;
    this.mapCanvas.height = this.worldH;
    const ctx = this.mapCtx;
    ctx.imageSmoothingEnabled = false;
    if (this.hasReadyBaseMap()) {
      ctx.drawImage(this.baseMapImg, 0, 0, this.worldW, this.worldH);
      this.worldProps = [];
      return;
    }
    const civ = this.dungeon?.civKey || "japan";
    const pal = CIV_PALETTES[civ] || CIV_PALETTES.japan;
    const tw = this.tileW, th = this.tileH;
    const hasSheet = this.tilesetImg && this.tilesetImg.complete && this.tilesetImg.naturalWidth > 0;
    const pack = this.obliquePacks.get(civ);
    const ready = (k) => pack?.[k] && pack[k].complete && pack[k].naturalWidth > 0;
    const useOblique = Boolean(pack && ready("floor_shallow") && ready("wall_front") && ready("wall_top"));

    ctx.fillStyle = useOblique ? "#12101a" : pal.wall;
    ctx.fillRect(0, 0, this.worldW, this.worldH);

    for (let r = 0; r < this.rows; r++) {
      for (let c = 0; c < this.cols; c++) {
        const v = this.grid[r][c];
        const x = c * tw, y = r * th;
        const zc = this.zoneGrid?.[r]?.[c] || "s";
        const hash = ((r * 73 + c * 37) ^ (r * c * 13)) & 255;
        const variant = hash % 2;

        if (v === 1) {
          if (useOblique) {
            ctx.drawImage(pack.wall_top, x, y, tw, th);
            const nearOpen = (r > 0 && this.grid[r - 1][c] !== 1) || (r + 1 < this.rows && this.grid[r + 1][c] !== 1)
              || (c > 0 && this.grid[r][c - 1] !== 1) || (c + 1 < this.cols && this.grid[r][c + 1] !== 1);
            if (!nearOpen) {
              ctx.fillStyle = "rgba(8, 7, 14, 0.42)";
              ctx.fillRect(x, y, tw, th);
            }
          } else if (!hasSheet || !this.drawTile(ctx, "wall_top", x, y)) {
            ctx.fillStyle = pal.wallTop;
            ctx.fillRect(x, y, tw, th);
          }
        } else if (v === 2) {
          if (this.sluiceBridgeSet.has(c + "," + r)) {
            if (useOblique && ready("water")) ctx.drawImage(pack.water, x, y, tw, th);
            if (useOblique && ready("bridge")) ctx.drawImage(pack.bridge, x, y, tw, th);
            else if (!hasSheet || !this.drawTile(ctx, "bridge", x, y)) { ctx.fillStyle = pal.gold; ctx.fillRect(x, y, tw, th); }
          } else if (useOblique && ready("water")) {
            ctx.drawImage(pack.water, x, y, tw, th);
          } else if (!hasSheet || !this.drawTile(ctx, "water", x, y)) {
            ctx.fillStyle = "#1c3f5c"; ctx.fillRect(x, y, tw, th);
          }
        } else if (v === 3) {
          if (useOblique && ready("water")) ctx.drawImage(pack.water, x, y, tw, th);
          ctx.fillStyle = "rgba(0,0,0,0.34)";
          ctx.fillRect(x, y + th - 6, tw, 10);
          if (useOblique && ready("bridge")) ctx.drawImage(pack.bridge, x, y - 2, tw, th + 2);
          else if (!hasSheet || !this.drawTile(ctx, "bridge", x, y)) { ctx.fillStyle = "#9c7b52"; ctx.fillRect(x, y, tw, th); }
        } else {
          if (useOblique) {
            const flKey = zc === "d" ? "floor_deep" : (zc === "m" ? "floor_mid" : "floor_shallow");
            const flImg = ready(flKey) ? pack[flKey] : pack.floor_shallow;
            ctx.drawImage(flImg, x, y, tw, th);
            if (hash % 5 === 0) {
              ctx.fillStyle = "rgba(18, 12, 26, 0.08)";
              ctx.fillRect(x, y, tw, th);
            }
          } else if (!hasSheet || !this.drawTile(ctx, "floor_" + zc + variant, x, y)) {
            ctx.fillStyle = zc === "d" ? pal.floorDeep : (zc === "m" ? pal.floorMid : pal.floor);
            ctx.fillRect(x, y, tw, th);
          }
          if (v === 4) {
            const pCol = this.poolColorMap.get(c + "," + r);
            if (civ === "india" && pCol) this.drawIndiaPool(ctx, x, y, pCol);
            else if (!useOblique && hasSheet) this.drawTile(ctx, "gimmick", x, y);
          }
        }
      }
    }

    for (let r = 0; r < this.rows; r++) {
      for (let c = 0; c < this.cols; c++) {
        const x = c * tw, y = r * th, v = this.grid[r][c];
        if (v === 1) {
          const southOpen = r + 1 < this.rows && this.grid[r + 1][c] !== 1;
          const northOpen = r > 0 && this.grid[r - 1][c] !== 1;
          const eastOpen = c + 1 < this.cols && this.grid[r][c + 1] !== 1;
          const westOpen = c > 0 && this.grid[r][c - 1] !== 1;

          if (southOpen) {
            const faceH = Math.round(th * 1.24);
            const faceY = y + th - faceH;
            if (useOblique) {
              const useRelief = ((r * 13 + c * 29) % 11 === 0) && ready("wall_relief");
              ctx.drawImage(useRelief ? pack.wall_relief : pack.wall_front, x, faceY, tw, faceH);
              ctx.fillStyle = "rgba(185, 200, 160, 0.24)";
              ctx.fillRect(x, faceY, tw, 2);
              ctx.fillStyle = "rgba(6, 5, 12, 0.65)";
              ctx.fillRect(x, y + th - 2, tw, 3);
            } else {
              if (!hasSheet || !this.drawTile(ctx, "wall_front", x, faceY)) {
                ctx.fillStyle = pal.wall;
                ctx.fillRect(x, faceY, tw, faceH);
              }
              ctx.fillStyle = "rgba(255, 240, 210, 0.16)";
              ctx.fillRect(x, faceY, tw, 3);
              ctx.fillStyle = "rgba(0,0,0,0.45)";
              ctx.fillRect(x, y + th - 2, tw, 3);
            }
            const g = ctx.createLinearGradient(0, y + th, 0, y + th + 18);
            g.addColorStop(0, "rgba(6, 5, 14, 0.56)");
            g.addColorStop(0.55, "rgba(6, 5, 14, 0.22)");
            g.addColorStop(1, "rgba(6, 5, 14, 0)");
            ctx.fillStyle = g;
            ctx.fillRect(x, y + th, tw, 18);
          }

          if (northOpen) {
            ctx.fillStyle = "rgba(210, 220, 195, 0.22)";
            ctx.fillRect(x, y, tw, 3);
            ctx.fillStyle = "rgba(6, 5, 12, 0.45)";
            ctx.fillRect(x, y - 3, tw, 3);
          }

          if (eastOpen) {
            const sg = ctx.createLinearGradient(x + tw, 0, x + tw + 10, 0);
            sg.addColorStop(0, "rgba(6, 5, 14, 0.34)");
            sg.addColorStop(1, "rgba(6, 5, 14, 0)");
            ctx.fillStyle = sg;
            ctx.fillRect(x + tw, y, 10, th);
          }

          if (westOpen) {
            ctx.fillStyle = "rgba(180, 190, 210, 0.14)";
            ctx.fillRect(x, y, 2, th);
          }
        } else if (v === 2 && r > 0 && this.grid[r - 1][c] !== 1 && this.grid[r - 1][c] !== 2) {
          ctx.fillStyle = "#2b2a38";
          ctx.fillRect(x, y, tw, 9);
          ctx.fillStyle = "rgba(190, 210, 230, 0.22)";
          ctx.fillRect(x, y, tw, 2);
          ctx.fillStyle = "rgba(4, 8, 22, 0.48)";
          ctx.fillRect(x, y + 9, tw, 7);
        } else if (v === 8) {
          ctx.fillStyle = "rgba(5, 6, 18, 0.48)"; ctx.fillRect(x, y, tw, th);
        } else if (v === 9) {
          ctx.fillStyle = "rgba(190, 235, 255, 0.24)"; ctx.fillRect(x, y, tw, th);
          ctx.strokeStyle = "rgba(255, 255, 255, 0.22)"; ctx.lineWidth = 1;
          ctx.beginPath(); ctx.moveTo(x + 8, y + 10); ctx.lineTo(x + 26, y + 22); ctx.stroke();
        }
      }
    }

    this.worldProps = [];
    const occupied = new Set();
    const markOcc = (px, py) => occupied.add(Math.floor(px / tw) + "," + Math.floor(py / th));
    for (const ch of this.chests) markOcc(ch.x, ch.y);
    for (const w of this.warps) markOcc(w.x, w.y);
    for (const d of this.doors) markOcc(d.x, d.y);
    for (const sc of this.shortcuts) { if (sc.x) markOcc(sc.x, sc.y); }
    for (const k of this.keyItems) markOcc(k.x, k.y);
    markOcc(this.player.x, this.player.y);

    let seed = 1337;
    for (const ch of (civ + this.layoutId)) seed = (seed * 31 + ch.charCodeAt(0)) >>> 0;
    const rng = mulberry32(seed);

    for (let r = 1; r < this.rows - 1; r++) {
      for (let c = 1; c < this.cols - 1; c++) {
        if (occupied.has(c + "," + r)) continue;
        const v = this.grid[r][c];
        if (v === 1 && this.grid[r + 1][c] === 1 && r + 2 < this.rows && this.grid[r + 2][c] === 0 && rng() < 0.14) {
          const kind = rng() < 0.55 ? "sakura" : "pillar";
          this.worldProps.push({ kind, x: (c + 0.5) * tw, y: (r + 0.92) * th, light: false });
        } else if (v === 0 && this.grid[r - 1][c] === 1 && rng() < 0.16) {
          const leftOpen = this.grid[r][c - 1] === 0;
          const rightOpen = this.grid[r][c + 1] === 0;
          const southOpen = this.grid[r + 1][c] === 0;
          if ((leftOpen || rightOpen) && southOpen) {
            const roll = rng();
            const kind = roll < 0.48 ? "lantern" : (roll < 0.78 ? "pillar" : "sakura");
            this.worldProps.push({
              kind,
              x: (c + 0.5) * tw,
              y: r * th + 16,
              light: kind === "lantern",
            });
          }
        }
      }
    }
  }


  // 迷宮遊走敵人暫時改用我方史萊姆，染成深紅色。尺寸、像素顆粒與影子跟玩家同一套。
  crimsonSlimeSprite(source) {
    if (!source) return null;
    if (!this._crimsonCache) this._crimsonCache = new Map();
    const hit = this._crimsonCache.get(source);
    if (hit) return hit;
    const w = source.width || source.naturalWidth || 0;
    const h = source.height || source.naturalHeight || 0;
    if (!w || !h) return null;
    const c = document.createElement("canvas");
    c.width = w; c.height = h;
    const g = c.getContext("2d");
    g.imageSmoothingEnabled = false;
    g.drawImage(source, 0, 0);
    const img = g.getImageData(0, 0, w, h);
    const d = img.data;
    for (let i = 0; i < d.length; i += 4) {
      if (d[i + 3] === 0) continue;
      const lum = (0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2]) / 255;
      // 保留明暗層次，色相壓到深紅色。
      d[i] = Math.round(28 + lum * 168);
      d[i + 1] = Math.round(4 + lum * 28);
      d[i + 2] = Math.round(10 + lum * 36);
    }
    g.putImageData(img, 0, 0);
    c.dnaDrawScale = source.dnaDrawScale;
    c.dnaSilhouetteScale = source.dnaSilhouetteScale;
    c.dnaAnchorX = source.dnaAnchorX;
    c.dnaGroundY = source.dnaGroundY;
    this._crimsonCache.set(source, c);
    return c;
  }

  drawGroundShadow(ctx, x, y, rx, ry, alpha = 0.36) {
    ctx.save();
    ctx.fillStyle = "rgba(6, 4, 12, " + alpha + ")";
    ctx.beginPath();
    ctx.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  render() {
    if (this.mapDirty) this.rebuildMapCanvas();
    const ctx = this.ctx;
    const vw = this.canvas.width, vh = this.canvas.height;
    const civ = this.dungeon?.civKey || "japan";
    const pal = CIV_PALETTES[civ] || CIV_PALETTES.japan;
    const pack = this.obliquePacks.get(civ);
    const ready = (k) => pack?.[k] && pack[k].complete && pack[k].naturalWidth > 0;
    const camX = Math.round(this.camX), camY = Math.round(this.camY);
    const inView = (x, y, pad = 96) => x >= camX - pad && x <= camX + vw + pad && y >= camY - pad && y <= camY + vh + pad;

    ctx.imageSmoothingEnabled = false;
    ctx.fillStyle = "#0e0c14";
    ctx.fillRect(0, 0, vw, vh);

    ctx.save();
    ctx.translate(-camX, -camY);

    ctx.drawImage(this.mapCanvas, 0, 0);

    const cStart = Math.max(0, Math.floor(camX / this.tileW) - 1);
    const cEnd = Math.min(this.cols - 1, Math.ceil((camX + vw) / this.tileW) + 1);
    const rStart = Math.max(0, Math.floor(camY / this.tileH) - 1);
    const rEnd = Math.min(this.rows - 1, Math.ceil((camY + vh) / this.tileH) + 1);
    const hasBaseMap = this.hasReadyBaseMap();
    if (!hasBaseMap) {
      ctx.fillStyle = "rgba(180, 215, 255, 0.18)";
      for (let r = rStart; r <= rEnd; r++) {
        for (let c = cStart; c <= cEnd; c++) {
          if (this.grid[r][c] === 2 && !this.sluiceBridgeSet.has(c + "," + r)) {
            const sx = c * this.tileW + 10 + ((Math.sin(this.tick * 0.04 + r * 1.7 + c) * 0.5 + 0.5) * (this.tileW - 28));
            const sy = r * this.tileH + 16 + ((r * 13 + c * 7) % 24);
            ctx.fillRect(Math.round(sx), Math.round(sy), 12, 2);
          }
        }
      }
    }
    if (this.showCollisionOverlay) {
      for (let r = rStart; r <= rEnd; r++) {
        for (let c = cStart; c <= cEnd; c++) {
          const v = this.grid[r][c];
          if (v === 0) {
            ctx.fillStyle = "rgba(40, 235, 95, 0.28)";
            ctx.fillRect(c * this.tileW + 1, r * this.tileH + 1, this.tileW - 2, this.tileH - 2);
            ctx.strokeStyle = "rgba(70, 255, 120, 0.55)";
            ctx.lineWidth = 1;
            ctx.strokeRect(c * this.tileW + 1, r * this.tileH + 1, this.tileW - 2, this.tileH - 2);
          } else if (v === 2) {
            ctx.fillStyle = "rgba(45, 135, 255, 0.35)";
            ctx.fillRect(c * this.tileW + 1, r * this.tileH + 1, this.tileW - 2, this.tileH - 2);
          }
        }
      }
    }

    const drawList = [];

    for (const pr of this.worldProps) {
      if (!inView(pr.x, pr.y, 120)) continue;
      drawList.push({
        sortY: pr.y,
        draw: () => {
          if (pr.kind === "lantern" && ready("prop_lantern")) {
            this.drawGroundShadow(ctx, pr.x, pr.y + 2, 16, 6, 0.42);
            ctx.drawImage(pack.prop_lantern, Math.round(pr.x - 24), Math.round(pr.y - 60), 48, 63);
          } else if (pr.kind === "sakura" && ready("prop_sakura")) {
            this.drawGroundShadow(ctx, pr.x, pr.y + 4, 34, 11, 0.36);
            ctx.drawImage(pack.prop_sakura, Math.round(pr.x - 52), Math.round(pr.y - 98), 104, 104);
          } else if (pr.kind === "pillar" && ready("prop_pillar")) {
            this.drawGroundShadow(ctx, pr.x, pr.y + 2, 18, 7, 0.4);
            ctx.drawImage(pack.prop_pillar, Math.round(pr.x - 24), Math.round(pr.y - 70), 48, 72);
          } else if (this.tilesetImg && this.tilesetImg.complete) {
            this.drawGroundShadow(ctx, pr.x, pr.y + 2, 16, 6, 0.35);
            const tKey = pr.kind === "sakura" ? "tree" : pr.kind;
            this.drawTile(ctx, tKey, Math.round(pr.x - this.tileW / 2), Math.round(pr.y - this.tileH));
          }
        }
      });
    }

    for (const w of this.warps) {
      if (!inView(w.x, w.y)) continue;
      drawList.push({
        sortY: w.y + 4,
        draw: () => {
          const pulse = 0.65 + 0.35 * Math.sin(this.tick * 0.08);
          const col = WARP_COLORS[w.color] || pal.accent;
          ctx.save();
          ctx.strokeStyle = col; ctx.lineWidth = 2.5; ctx.globalAlpha = pulse;
          ctx.beginPath(); ctx.ellipse(w.x, w.y + 2, 22, 9, 0, 0, Math.PI * 2); ctx.stroke();
          ctx.restore();
          if (w.kind === "torii" && hasBaseMap) {
            ctx.save();
            ctx.fillStyle = col; ctx.globalAlpha = 0.16 + pulse * 0.14;
            ctx.beginPath(); ctx.ellipse(w.x, w.y + 2, 20, 8, 0, 0, Math.PI * 2); ctx.fill();
            ctx.restore();
          } else if (w.kind === "torii" && ready("prop_torii")) {
            this.drawGroundShadow(ctx, w.x, w.y + 6, 30, 9, 0.42);
            ctx.drawImage(pack.prop_torii, Math.round(w.x - 38), Math.round(w.y - 68), 76, 76);
          } else {
            ctx.save();
            ctx.fillStyle = col; ctx.globalAlpha = 0.25 + pulse * 0.2;
            ctx.beginPath(); ctx.ellipse(w.x, w.y, 18, 8, 0, 0, Math.PI * 2); ctx.fill();
            // 光環標示，不浮出文字
            ctx.restore();
          }
        }
      });
    }

    for (const sc of this.shortcuts) {
      const open = this.isShortcutOpen(sc);
      if (sc.kind === "push_rock" && !open && sc.x && inView(sc.x, sc.y)) {
        drawList.push({
          sortY: sc.y + 6,
          draw: () => {
            const boulderImg = this.facilitySprite("boulder");
            if (boulderImg) {
              this.drawFacilitySprite(ctx, boulderImg, sc.x, sc.y + 16);
              return;
            }
            this.drawGroundShadow(ctx, sc.x, sc.y + 8, 26, 9, 0.48);
            if (ready("prop_boulder")) {
              ctx.drawImage(pack.prop_boulder, Math.round(sc.x - 30), Math.round(sc.y - 48), 60, 60);
            } else {
              ctx.fillStyle = "#5a4f46"; ctx.beginPath(); ctx.arc(sc.x, sc.y - 4, 22, 0, Math.PI * 2); ctx.fill();
            }
          }
        });
      }
      if (open && sc.aPx && sc.bPx) {
        for (const nd of [sc.aPx, sc.bPx]) {
          if (!inView(nd.x, nd.y)) continue;
          drawList.push({
            sortY: nd.y,
            draw: () => {
              ctx.save();
              const spulse = 0.55 + 0.35 * Math.sin(this.tick * 0.08);
              ctx.fillStyle = "rgba(247, 217, 140, 0.22)";
              ctx.beginPath(); ctx.ellipse(nd.x, nd.y, 18, 8, 0, 0, Math.PI * 2); ctx.fill();
              ctx.strokeStyle = "#f7d98c"; ctx.lineWidth = 2; ctx.globalAlpha = spulse;
              ctx.beginPath(); ctx.ellipse(nd.x, nd.y, 20, 9, 0, 0, Math.PI * 2); ctx.stroke();
              ctx.restore();
            }
          });
        }
      }
    }

    for (const d of this.doors) {
      if (d.opened || !inView(d.x, d.y)) continue;
      drawList.push({
        sortY: d.y + 8,
        draw: () => {
          const doorSpriteName = this.dungeon?.civKey === "norse" ? "ice_wall"
            : this.dungeon?.civKey === "greece" ? "water_gate_closed"
            : this.dungeon?.civKey === "egypt" ? (this.facilitySprite(d.id) ? d.id : "door_i")
            : null;
          const doorImg = doorSpriteName ? this.facilitySprite(doorSpriteName) : null;
          if (doorImg) {
            this.drawFacilitySprite(ctx, doorImg, d.x, d.y + 18);
            return;
          }
          this.drawGroundShadow(ctx, d.x, d.y + 8, 28, 9, 0.45);
          if (ready("prop_arch")) {
            ctx.drawImage(pack.prop_arch, Math.round(d.x - 36), Math.round(d.y - 62), 72, 72);
          } else {
            ctx.fillStyle = "#5c3924"; ctx.fillRect(d.x - 24, d.y - 38, 48, 46);
            ctx.strokeStyle = "#e0b050"; ctx.lineWidth = 2; ctx.strokeRect(d.x - 24, d.y - 38, 48, 46);
          }
          ctx.fillStyle = "#ffe89a"; ctx.font = "bold 12px sans-serif"; ctx.textAlign = "center";
          ctx.fillText("🔒", d.x, d.y - 20);
        }
      });
    }

    for (const k of this.keyItems) {
      if (k.collected || !inView(k.x, k.y)) continue;
      drawList.push({
        sortY: k.y,
        draw: () => {
          const bob = Math.sin(this.tick * 0.1) * 3.5;
          const isFuda = String(k.id || "").startsWith("fuda_") || Boolean(k.name && k.name.includes("木札"));
          const fudaSprite = { fuda_i: "key_fuda_i", fuda_ro: "key_fuda_ro", fuda_ha: "key_fuda_ha" }[k.id];
          const keyImg = isFuda ? (fudaSprite ? this.facilitySprite(fudaSprite) : null) : this.facilitySprite("key");
          if (keyImg) {
            this.drawGroundShadow(ctx, k.x, k.y + 6, 12, 4.5, 0.36);
            this.drawFacilitySprite(ctx, keyImg, k.x, k.y + 8 + Math.round(bob / 2) * 2);
            return;
          }
          this.drawGroundShadow(ctx, k.x, k.y + 6, 12, 4.5, 0.36);
          ctx.save();
          ctx.fillStyle = "rgba(255, 224, 110, 0.25)";
          ctx.beginPath(); ctx.arc(k.x, k.y - 4 + bob, 16, 0, Math.PI * 2); ctx.fill();
          ctx.font = "18px sans-serif"; ctx.textAlign = "center"; ctx.fillText("🔑", k.x, k.y + 2 + bob);
          ctx.restore();
        }
      });
    }

    for (const st of (this.stairs || [])) {
      if (!inView(st.x, st.y)) continue;
      const stairImg = st.kind === "down" && !(st.drawnInMap && hasBaseMap) ? this.facilitySprite("stairs_down") : null;
      if (stairImg) {
        drawList.push({
          sortY: -Infinity,
          draw: () => {
            this.drawFacilitySprite(ctx, stairImg, st.x, st.y + 18);
          }
        });
        continue;
      }
      drawList.push({
        sortY: st.y,
        draw: () => {
          ctx.save();
          if (st.drawnInMap && hasBaseMap) {
            const pulse = 0.65 + 0.35 * Math.sin(this.tick * 0.08);
            ctx.strokeStyle = "#f2d070"; ctx.lineWidth = 2; ctx.globalAlpha = pulse;
            ctx.beginPath(); ctx.ellipse(st.x, st.y + 4, 22, 9, 0, 0, Math.PI * 2); ctx.stroke();
            ctx.globalAlpha = 0.95;
          } else {
            ctx.fillStyle = "rgba(26, 20, 32, 0.85)";
            ctx.fillRect(st.x - 22, st.y - 16, 44, 32);
            ctx.strokeStyle = "#e8c468"; ctx.lineWidth = 2;
            ctx.strokeRect(st.x - 22, st.y - 16, 44, 32);
            for (let i = 0; i < 4; i++) {
              ctx.fillStyle = i % 2 === 0 ? "#8a7a68" : "#695a4c";
              ctx.fillRect(st.x - 18, st.y - 12 + i * 7, 36, 5);
            }
          }
          // 樓梯柔光環提示
          ctx.restore();
        }
      });
    }

    for (const ch of this.chests) {
      if (!inView(ch.x, ch.y)) continue;
      drawList.push({
        sortY: ch.y + 6,
        draw: () => {
          const bob = ch.opened ? 0 : Math.sin(this.tick * 0.08 + ch.col) * 1.4;
          const chestImg = this.facilitySprite(this.chestFacilityName(ch));
          if (chestImg) {
            this.drawFacilitySprite(ctx, chestImg, ch.x, ch.y + 14);
            return;
          }
          this.drawGroundShadow(ctx, ch.x, ch.y + 8, 18, 6.5, 0.42);
          const cKey = ch.rare ? "prop_chest_rare" : "prop_chest";
          if (ready(cKey)) {
            ctx.save();
            if (ch.opened) ctx.globalAlpha = 0.48;
            ctx.drawImage(pack[cKey], Math.round(ch.x - 22), Math.round(ch.y - 30 + bob), 44, 44);
            ctx.restore();
          } else {
            ctx.fillStyle = ch.opened ? "#6f6254" : (ch.rare ? "#b82d26" : "#b88234");
            ctx.fillRect(ch.x - 15, ch.y - 14 + bob, 30, 22);
            ctx.strokeStyle = "#f4d37a"; ctx.lineWidth = 1.5;
            ctx.strokeRect(ch.x - 15, ch.y - 14 + bob, 30, 22);
          }
          // 寶箱靠近時以小「!」提示
        }
      });
    }

    for (const sp of (this.savePoints || [])) {
      if (!inView(sp.x, sp.y)) continue;
      drawList.push({
        sortY: sp.y + 6,
        draw: () => {
          const img = this.facilitySprite("save_shrine");
          let h = 44;
          if (img) {
            this.drawFacilitySprite(ctx, img, sp.x, sp.y + 14);
            h = img.naturalHeight - 14;
          } else {
            this.drawGroundShadow(ctx, sp.x, sp.y + 10, 20, 7, 0.4);
            ctx.save();
            ctx.fillStyle = "#80658f"; ctx.fillRect(sp.x - 12, sp.y - 30, 24, 40);
            ctx.fillStyle = "#ffdf8c"; ctx.fillRect(sp.x - 6, sp.y - 23, 12, 10);
            ctx.restore();
          }
          // 存檔點靠近時以小「!」提示
        }
      });
    }

    for (const p of this.patrols) {
      if (!p.alive || !inView(p.x, p.y)) continue;
      drawList.push({
        sortY: p.y + 8,
        draw: () => {
          const speedNow = Math.hypot(p.vx || 0, p.vy || 0);
          const isMoving = speedNow > 0.18 || p.aiState === "patrol" || p.aiState === "chase" || p.aiState === "flee";
          const bobPhase = this.tick * 0.12 + p.x;
          const hop = isMoving ? Math.abs(Math.sin(bobPhase)) * -5.5 : Math.sin(this.tick * 0.07) * -1.4;
          const squashX = isMoving ? (1 + Math.sin(bobPhase * 2) * 0.06) : 1;
          const squashY = isMoving ? (1 - Math.sin(bobPhase * 2) * 0.06) : 1;
          const shScale = 1 + hop * 0.035;
          const sizeMul = p.isBoss ? 1.16 : 1;
          this.drawGroundShadow(ctx, p.x, p.y + 12, 26 * shScale * sizeMul, 10 * shScale * sizeMul, 0.44);
          ctx.save();
          const faceLeft = Math.cos(p.facing || 0) < 0;
          const dir = p.dir || (Math.abs(Math.sin(p.facing || 0)) > Math.abs(Math.cos(p.facing || 0))
            ? ((p.facing || 0) > 0 ? "down" : "up")
            : (faceLeft ? "left" : "right"));
          const viewImg = dir === "down"
            ? (this.leadViews?.front || this.leadImg)
            : (dir === "up" ? (this.leadViews?.back || this.leadImg) : (this.leadViews?.side || this.leadImg));
          const dnaView = dir === "down" ? "front" : (dir === "up" ? "back" : "battle");
          const dnaFrame = this.partyLeadDna
            ? getDNAFrame(this.partyLeadDna, isMoving ? "move" : "idle", Math.floor(this.tick / 7), dnaView)
            : null;
          ctx.imageSmoothingEnabled = false;
          ctx.translate(p.x, p.y - 10 + hop);
          const flip = faceLeft ? -1 : 1;
          if (dnaFrame) {
            const tinted = this.crimsonSlimeSprite(dnaFrame) || dnaFrame;
            ctx.scale(flip * squashX * sizeMul, squashY * sizeMul);
            drawDNAAligned(ctx, tinted, 92);
          } else if (viewImg && viewImg.complete && viewImg.naturalWidth > 0) {
            const tinted = this.crimsonSlimeSprite(viewImg) || viewImg;
            ctx.scale(flip * squashX * sizeMul, squashY * sizeMul);
            ctx.drawImage(tinted, -46, -48, 92, 92);
          } else {
            ctx.fillStyle = "#7a0c1c";
            ctx.beginPath(); ctx.arc(0, 0, 26 * sizeMul, 0, Math.PI * 2); ctx.fill();
          }
          ctx.restore();
          ctx.save();
          ctx.textAlign = "center";
          const labelY = p.y - 52 * sizeMul + hop;
          if (p.isBoss) { ctx.fillStyle = "#ffe59c"; ctx.font = "bold 12px sans-serif"; ctx.fillText("👹 大將", p.x, labelY); }
          else if (p.aiState === "chase") { ctx.fillStyle = "#ff5b4a"; ctx.font = "bold 14px sans-serif"; ctx.fillText("！", p.x, labelY); }
          else if (p.aiState === "flee") { ctx.fillStyle = "#88e0ff"; ctx.font = "bold 12px sans-serif"; ctx.fillText("💦", p.x, labelY); }
          ctx.restore();
        }
      });
    }

    drawList.push({
      sortY: this.player.y + 8,
      draw: () => {
        const speedNow = Math.hypot(this.player.vx || 0, this.player.vy || 0);
        const isMoving = speedNow > 0.18;
        const hop = isMoving ? Math.abs(Math.sin(this.player.walkBob)) * -5.5 : Math.sin(this.tick * 0.07) * -1.4;
        const squashX = isMoving ? (1 + Math.sin(this.player.walkBob * 2) * 0.06) : 1;
        const squashY = isMoving ? (1 - Math.sin(this.player.walkBob * 2) * 0.06) : 1;
        const shScale = 1 + hop * 0.035;
        this.drawGroundShadow(ctx, this.player.x, this.player.y + 12, 26 * shScale, 10 * shScale, 0.44);

        ctx.save();
        if (this.hasteTimer > 0) {
          ctx.strokeStyle = "rgba(130, 235, 255, 0.7)"; ctx.lineWidth = 2;
          ctx.beginPath(); ctx.ellipse(this.player.x, this.player.y + 8, 22, 8, 0, 0, Math.PI * 2); ctx.stroke();
        }
        if (this.stealthTimer > 0) ctx.globalAlpha = 0.55;
        else if (this.encounterInvuln > 0 && Math.floor(this.tick / 5) % 2 === 0) ctx.globalAlpha = 0.72;
        const dir = this.player.dir || "right";
        const viewImg = dir === "down"
          ? (this.leadViews?.front || this.leadImg)
          : (dir === "up" ? (this.leadViews?.back || this.leadImg) : (this.leadViews?.side || this.leadImg));
        // 左右移動用戰鬥朝右的真側面（單眼、遠側五官不畫）；九尾的 side 稿仍是正面臉，不能當側面。
        const dnaView = dir === "down" ? "front" : (dir === "up" ? "back" : "battle");
        const dnaFrame = this.partyLeadDna
          ? getDNAFrame(this.partyLeadDna, isMoving ? "move" : "idle", Math.floor(this.tick / 7), dnaView)
          : null;
        ctx.imageSmoothingEnabled = false;
        ctx.translate(this.player.x, this.player.y - 10 + hop);
        if (dnaFrame) {
          ctx.scale(((this.player.flipX || dir === "left") ? -1 : 1) * squashX, squashY);
          drawDNAAligned(ctx, dnaFrame, 92);
        } else {
          ctx.scale((this.player.flipX ? -1 : 1) * squashX, squashY);
          if (viewImg && viewImg.complete && viewImg.naturalWidth > 0) {
            ctx.drawImage(viewImg, -46, -48, 92, 92);
          } else {
            ctx.fillStyle = "#6fd0f0"; ctx.beginPath(); ctx.arc(0, 0, 26, 0, Math.PI * 2); ctx.fill();
          }
        }
        ctx.restore();
      }
    });

    drawList.sort((a, b) => a.sortY - b.sortY);
    for (const item of drawList) item.draw();

    for (const s of this.sparkles) {
      if (!inView(s.x, s.y)) continue;
      ctx.fillStyle = s.color; ctx.globalAlpha = Math.max(0, Math.min(1, s.life / 24));
      ctx.beginPath(); ctx.arc(s.x, s.y, 3.2, 0, Math.PI * 2); ctx.fill();
    }
    ctx.globalAlpha = 1;

    const near = this.getNearestInteractable();
    if (near) {
      const bob = Math.round(Math.sin(this.tick * 0.14) * 3);
      const bx = Math.round(near.x), by = Math.round(near.y - 6 + bob);
      ctx.save();
      ctx.imageSmoothingEnabled = false;
      ctx.fillStyle = "rgba(20, 14, 10, 0.88)";
      ctx.fillRect(bx - 10, by - 14, 20, 20);
      ctx.fillStyle = "#f5d06a";
      ctx.fillRect(bx - 8, by - 12, 16, 16);
      ctx.fillStyle = "#2b1908";
      ctx.fillRect(bx - 2, by - 10, 4, 8);
      ctx.fillRect(bx - 2, by, 4, 3);
      ctx.restore();
    }

    ctx.restore();

    if (!this.fogCanvas.width || !this.fogCanvas.height) {
      this.fogCanvas.width = Math.max(48, Math.ceil(vw / 8));
      this.fogCanvas.height = Math.max(48, Math.ceil(vh / 8));
    }
    const fCtx = this.fogCtx;
    const fw = this.fogCanvas.width, fh = this.fogCanvas.height;
    const sx = fw / vw, sy = fh / vh;
    const pCol = this.player.x / this.tileW, pRow = this.player.y / this.tileH;
    const inDark = this.grid[Math.floor(pRow)]?.[Math.floor(pCol)] === 8;
    const liveSightPx = (inDark ? 3.5 : 5.0) * this.tileW;
    const pxScreen = this.player.x - camX, pyScreen = this.player.y - camY;

    fCtx.globalCompositeOperation = "source-over";
    fCtx.fillStyle = "rgba(8, 6, 14, 0.94)";
    fCtx.fillRect(0, 0, fw, fh);

    fCtx.globalCompositeOperation = "destination-out";
    for (let r = rStart; r <= rEnd; r++) {
      for (let c = cStart; c <= cEnd; c++) {
        if (!this.explored[r * this.cols + c]) continue;
        const cx = (c * this.tileW + this.tileW * 0.5 - camX) * sx;
        const cy = (r * this.tileH + this.tileH * 0.5 - camY) * sy;
        const rad = this.tileW * 0.85 * sx;
        const g = fCtx.createRadialGradient(cx, cy, rad * 0.25, cx, cy, rad);
        g.addColorStop(0, "rgba(0,0,0,0.56)");
        g.addColorStop(1, "rgba(0,0,0,0)");
        fCtx.fillStyle = g;
        fCtx.beginPath(); fCtx.arc(cx, cy, rad, 0, Math.PI * 2); fCtx.fill();
      }
    }

    const flicker = 1 + Math.sin(this.tick * 0.14) * 0.03 + Math.sin(this.tick * 0.29) * 0.015;
    const torchRad = liveSightPx * flicker * sx;
    const tg = fCtx.createRadialGradient(pxScreen * sx, pyScreen * sy, torchRad * 0.35, pxScreen * sx, pyScreen * sy, torchRad);
    tg.addColorStop(0, "rgba(0,0,0,1)");
    tg.addColorStop(0.7, "rgba(0,0,0,0.92)");
    tg.addColorStop(1, "rgba(0,0,0,0)");
    fCtx.fillStyle = tg;
    fCtx.beginPath(); fCtx.arc(pxScreen * sx, pyScreen * sy, torchRad, 0, Math.PI * 2); fCtx.fill();

    for (const pr of this.worldProps) {
      if (!pr.light || !inView(pr.x, pr.y)) continue;
      const lr = Math.floor(pr.y / this.tileH), lc = Math.floor(pr.x / this.tileW);
      if (!this.explored[lr * this.cols + lc]) continue;
      const lx = (pr.x - camX) * sx, ly = (pr.y - 28 - camY) * sy;
      const lrad = 105 * sx;
      const lg = fCtx.createRadialGradient(lx, ly, lrad * 0.15, lx, ly, lrad);
      lg.addColorStop(0, "rgba(0,0,0,0.85)");
      lg.addColorStop(1, "rgba(0,0,0,0)");
      fCtx.fillStyle = lg;
      fCtx.beginPath(); fCtx.arc(lx, ly, lrad, 0, Math.PI * 2); fCtx.fill();
    }

    ctx.save();
    ctx.imageSmoothingEnabled = true;
    ctx.drawImage(this.fogCanvas, 0, 0, vw, vh);

    ctx.globalCompositeOperation = "lighter";
    const warmR = liveSightPx * 0.78 * flicker;
    const warmGrad = ctx.createRadialGradient(pxScreen, pyScreen - 6, 8, pxScreen, pyScreen - 6, warmR);
    warmGrad.addColorStop(0, "rgba(255, 196, 110, 0.19)");
    warmGrad.addColorStop(0.5, "rgba(255, 148, 72, 0.08)");
    warmGrad.addColorStop(1, "rgba(255, 120, 40, 0)");
    ctx.fillStyle = warmGrad;
    ctx.fillRect(0, 0, vw, vh);

    for (const pr of this.worldProps) {
      if (!pr.light || !inView(pr.x, pr.y)) continue;
      const lr = Math.floor(pr.y / this.tileH), lc = Math.floor(pr.x / this.tileW);
      if (!this.explored[lr * this.cols + lc]) continue;
      const lx = pr.x - camX, ly = pr.y - 34 - camY;
      const lGlow = ctx.createRadialGradient(lx, ly, 4, lx, ly, 86 * flicker);
      lGlow.addColorStop(0, "rgba(255, 206, 110, 0.26)");
      lGlow.addColorStop(0.5, "rgba(255, 155, 65, 0.09)");
      lGlow.addColorStop(1, "rgba(255, 120, 40, 0)");
      ctx.fillStyle = lGlow;
      ctx.beginPath(); ctx.arc(lx, ly, 86 * flicker, 0, Math.PI * 2); ctx.fill();
    }
    ctx.restore();

    ctx.save();
    for (const pt of this.ambientParticles) {
      if (pt.kind === "firefly") {
        const a = 0.35 + 0.55 * Math.abs(Math.sin(pt.phase * 1.4));
        ctx.fillStyle = "rgba(255, 226, 130, " + a.toFixed(2) + ")";
        ctx.fillRect(Math.round(pt.x), Math.round(pt.y), Math.ceil(pt.size), Math.ceil(pt.size));
      } else {
        ctx.fillStyle = civ === "japan" ? "rgba(255, 186, 212, 0.68)" : (civ === "norse" ? "rgba(220, 240, 255, 0.65)" : "rgba(210, 225, 190, 0.45)");
        ctx.fillRect(Math.round(pt.x), Math.round(pt.y), Math.ceil(pt.size * 1.3), Math.ceil(pt.size * 0.85));
      }
    }
    ctx.restore();

    ctx.save();
    const pxOff = -(camX * 0.08) % 160;
    const topGrad = ctx.createLinearGradient(0, 0, 0, 34);
    topGrad.addColorStop(0, "rgba(8, 6, 14, 0.72)");
    topGrad.addColorStop(1, "rgba(8, 6, 14, 0)");
    ctx.fillStyle = topGrad;
    ctx.fillRect(0, 0, vw, 34);
    ctx.fillStyle = "rgba(10, 8, 18, 0.55)";
    for (let x = pxOff - 160; x < vw + 160; x += 160) {
      ctx.beginPath();
      ctx.moveTo(x, 0); ctx.lineTo(x + 36, 0); ctx.lineTo(x + 18, 18); ctx.closePath(); ctx.fill();
      ctx.beginPath();
      ctx.moveTo(x + 92, 0); ctx.lineTo(x + 118, 0); ctx.lineTo(x + 104, 13); ctx.closePath(); ctx.fill();
    }
    ctx.restore();

    const curRoom = this.getCurrentRoomName();
    const roomTag = curRoom ? (this.layoutTitle + "・" + curRoom) : ("佈局 " + this.layoutId + "・" + this.layoutTitle);
    ctx.save();
    ctx.font = "bold 13px sans-serif";
    const twTag = ctx.measureText(roomTag).width + 20;
    ctx.fillStyle = "rgba(18, 14, 16, 0.76)";
    ctx.beginPath(); ctx.roundRect(12, 10, twTag, 26, 6); ctx.fill();
    ctx.strokeStyle = "rgba(220, 185, 110, 0.6)"; ctx.lineWidth = 1; ctx.stroke();
    ctx.fillStyle = "#f9ead0"; ctx.textAlign = "left"; ctx.fillText(roomTag, 22, 27);
    ctx.restore();

    this.renderFireClockMinimap(ctx);

    if (this.joy.active) {
      const { ox, oy, cx, cy, r } = this.joy;
      const ddx = cx - ox, ddy = cy - oy, dist = Math.hypot(ddx, ddy) || 0;
      const travel = Math.min(1, dist / r) * r * 0.55;
      const nx = ox + (dist > 0.1 ? (ddx / dist) * travel : 0);
      const ny = oy + (dist > 0.1 ? (ddy / dist) * travel : 0);

      ctx.save();
      const baseGrad = ctx.createRadialGradient(ox, oy, r * 0.15, ox, oy, r);
      baseGrad.addColorStop(0, "rgba(60, 40, 20, 0.55)");
      baseGrad.addColorStop(0.62, "rgba(30, 20, 10, 0.45)");
      baseGrad.addColorStop(1, "rgba(20, 14, 8, 0.35)");
      ctx.fillStyle = baseGrad;
      ctx.beginPath(); ctx.arc(ox, oy, r, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = "rgba(214, 172, 84, 0.85)"; ctx.lineWidth = 2.2; ctx.stroke();
      ctx.strokeStyle = "rgba(92, 62, 28, 0.6)"; ctx.lineWidth = 3;
      ctx.beginPath(); ctx.arc(ox, oy, r - 4, 0, Math.PI * 2); ctx.stroke();

      ctx.fillStyle = "rgba(255, 224, 138, 0.6)";
      const tri = 5, off = r - 12;
      ctx.beginPath(); ctx.moveTo(ox, oy - off - tri); ctx.lineTo(ox - tri, oy - off + 2); ctx.lineTo(ox + tri, oy - off + 2); ctx.fill();
      ctx.beginPath(); ctx.moveTo(ox, oy + off + tri); ctx.lineTo(ox - tri, oy + off - 2); ctx.lineTo(ox + tri, oy + off - 2); ctx.fill();
      ctx.beginPath(); ctx.moveTo(ox - off - tri, oy); ctx.lineTo(ox - off + 2, oy - tri); ctx.lineTo(ox - off + 2, oy + tri); ctx.fill();
      ctx.beginPath(); ctx.moveTo(ox + off + tri, oy); ctx.lineTo(ox + off - 2, oy - tri); ctx.lineTo(ox + off - 2, oy + tri); ctx.fill();

      const nubR = Math.round(r * 0.38);
      ctx.fillStyle = "rgba(214, 172, 84, 0.65)";
      ctx.beginPath(); ctx.arc(nx, ny, nubR, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = "#ffe08a"; ctx.lineWidth = 2.2; ctx.stroke();
      ctx.restore();
    }

    if (this.banner && this.banner.timer > 0) {
      const a = Math.min(1, this.banner.timer / 24);
      ctx.save(); ctx.globalAlpha = a; ctx.font = "bold 15px sans-serif";
      const bw = Math.min(vw - 40, ctx.measureText(this.banner.text).width + 44);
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
