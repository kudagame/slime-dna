// dungeonWalker.js — v0.4.0 和紙水墨 2D 迷宮探索引擎（淺中深層、捷徑石門、防穿牆碰撞、強弱追擊/逃跑 AI、雙向偷襲、時光之笛與熱狂火炬）
import { drawRandomLootItem, TIME_FLUTE_RESTORE_SEGMENTS } from "./gameSystems.js?v=0.5.1";

const CIV_PALETTES = Object.freeze({
  china:       { paper: "#efe3c6", wall: "#3c3127", wallTop: "#5c4a38", floor: "#e3d3b1", floorMid: "#d9c49d", floorDeep: "#cdb284", accent: "#c53a28", gold: "#c8962e", fog: "rgba(38,26,18,0.48)" },
  japan:       { paper: "#f2e7cf", wall: "#2e2832", wallTop: "#4d3e49", floor: "#e6d8be", floorMid: "#dac7a8", floorDeep: "#ccb291", accent: "#c93830", gold: "#c99a32", fog: "rgba(30,22,28,0.46)" },
  greece:      { paper: "#f0ead8", wall: "#38424d", wallTop: "#5b6a7a", floor: "#e2dcc7", floorMid: "#d5ceb6", floorDeep: "#c5bca0", accent: "#2f6b9e", gold: "#c69c3a", fog: "rgba(25,35,48,0.45)" },
  norse:       { paper: "#e5ebee", wall: "#27333d", wallTop: "#415566", floor: "#d5dfe5", floorMid: "#c4d2db", floorDeep: "#b1c2ce", accent: "#2a7b8f", gold: "#9db4c0", fog: "rgba(18,28,38,0.50)" },
  egypt:       { paper: "#f0dfba", wall: "#4a3822", wallTop: "#755a34", floor: "#e4cf9f", floorMid: "#d8be86", floorDeep: "#c9aa6a", accent: "#b84323", gold: "#d4a028", fog: "rgba(42,28,12,0.48)" },
  celtic:      { paper: "#e3ebe4", wall: "#24362c", wallTop: "#3d5948", floor: "#d2dfd4", floorMid: "#bfd2c3", floorDeep: "#aac2af", accent: "#2c7c66", gold: "#b8a86a", fog: "rgba(18,32,26,0.50)" },
  india:       { paper: "#f4e6d2", wall: "#46283a", wallTop: "#6b3f57", floor: "#e9d4b8", floorMid: "#dcc2a0", floorDeep: "#cdac84", accent: "#c7582a", gold: "#dfa432", fog: "rgba(42,20,34,0.46)" },
  mesoamerica: { paper: "#ece4cc", wall: "#2f3c2a", wallTop: "#4f6345", floor: "#dcd2b2", floorMid: "#cdc09b", floorDeep: "#bcad82", accent: "#258268", gold: "#d49b2a", fog: "rgba(24,34,20,0.48)" },
});

const ZONES = [
  { id: "shallow", label: "淺層・入口外圍", minCol: 0, maxCol: 4, tierBonus: 0, color: "#4f7c54" },
  { id: "mid",     label: "中層・妖氣迴廊", minCol: 5, maxCol: 10, tierBonus: 1, color: "#b7882c" },
  { id: "deep",    label: "深層・大將領域", minCol: 11, maxCol: 15, tierBonus: 2, color: "#b82c22" },
];

export class DungeonWalker {
  constructor(canvas, callbacks) {
    this.canvas = canvas;
    this.ctx = canvas.getContext("2d");
    this.callbacks = callbacks; // { onChestOpen, onEncounter, onTorchChange, onZoneChange, onShortcutUnlock, onToast }
    this.rafId = null;
    this.running = false;
    this.paused = false;
    this.tick = 0;

    this.keys = new Set();
    this.dpadDir = { dx: 0, dy: 0 };
    this.moveTarget = null;
    this.stepAccum = 0;

    this.dungeon = null;
    this.partyLeadStyle = "style2";
    this.partyPower = 1.5;
    this.shortcutUnlocked = false;
    this.shortcutCooldown = 0;
    this.currentZoneId = "shallow";

    this.leadImg = null;
    this.chestIcons = new Map();

    // 16 x 9 tile map (each tile 68x54 => 1088x486, crisp on large maximized canvas)
    this.cols = 16;
    this.rows = 9;
    this.tileW = 68;
    this.tileH = 54;
    this.canvas.width = this.cols * this.tileW;
    this.canvas.height = this.rows * this.tileH;

    this.grid = [];
    this.player = { x: 136, y: 243, r: 15, facing: 0, walkBob: 0 };
    this.chests = [];
    this.patrols = [];
    this.sparkles = [];
    this.banner = null;

    this.shortcutGateA = null; // 淺層入口側捷徑石門
    this.shortcutGateB = null; // 深層大將側捷徑石門
    this.shortcutLever = null; // 首次解鎖石門的秘鑰機關

    this.torchTotal = 8;
    this.torchLeft = 8;
    this.allRedFire = false;
    // v0.5.0 迷宮術計時器（60fps frames）
    this.hasteTimer = 0;
    this.freezeTimer = 0;
    this.stealthTimer = 0;
    this.sprintAccum = 0;
    // v0.5.0 鑰匙、木札、巨岩、傳送鳥居
    this.hasKey = false;
    this.hasPlaque = false;
    this.keyPickup = null;
    this.plaquePickup = null;
    this.teleportTorii = null;
    this.pushRock = null;
    this.lootOpts = {};
    this.feverWindow = [4, 5];

    this._onKeyDown = (e) => {
      if (!this.running || this.paused) return;
      const k = e.key.toLowerCase();
      if (["w", "a", "s", "d", "arrowup", "arrowdown", "arrowleft", "arrowright"].includes(k)) {
        e.preventDefault();
        this.keys.add(k);
        this.moveTarget = null;
      }
    };
    this._onKeyUp = (e) => {
      this.keys.delete(e.key.toLowerCase());
    };
    this._onPointerDown = (e) => {
      if (!this.running || this.paused) return;
      const rect = this.canvas.getBoundingClientRect();
      const sx = this.canvas.width / rect.width;
      const sy = this.canvas.height / rect.height;
      const x = (e.clientX - rect.left) * sx;
      const y = (e.clientY - rect.top) * sy;
      this.moveTarget = { x, y };
      this.spawnSparkle(x, y, "#d4a028", 6);
    };
  }

  loadImg(src) {
    if (this.chestIcons.has(src)) return this.chestIcons.get(src);
    const img = new Image();
    img.src = src;
    this.chestIcons.set(src, img);
    return img;
  }

  isFever() {
    return this.feverWindow.includes(this.torchLeft);
  }

  getZoneForX(x) {
    const col = Math.max(0, Math.min(this.cols - 1, Math.floor(x / this.tileW)));
    return ZONES.find(z => col >= z.minCol && col <= z.maxCol) || ZONES[0];
  }

  start(dungeon, leadMember, opts = {}) {
    this.stop();
    this.dungeon = dungeon;
    this.partyLeadStyle = leadMember?.style === "style1" ? "style1" : "style2";
    this.partyPower = Math.max(1, Number(opts.partyPower) || 1.5);
    this.shortcutUnlocked = Boolean(opts.shortcutUnlocked);
    this.shortcutCooldown = 0;
    this.currentZoneId = "shallow";

    this.leadImg = this.loadImg(`assets/slime_v8_rig/${this.partyLeadStyle}/views/front_34/composed_256.png`);
    this.torchTotal = dungeon.torchMax || 8;
    this.torchLeft = this.torchTotal;
    this.allRedFire = Boolean(opts.allRedFire || dungeon.isHyakki);
    this.lootOpts = opts.lootOpts || {};
    this.hasteTimer = 0;
    this.freezeTimer = 0;
    this.stealthTimer = 0;
    this.sprintAccum = 0;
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

    this.buildMap(dungeon);
    this.running = true;
    this.paused = false;

    window.addEventListener("keydown", this._onKeyDown);
    window.addEventListener("keyup", this._onKeyUp);
    this.canvas.addEventListener("pointerdown", this._onPointerDown);

    this.callbacks.onTorchChange?.(this.torchLeft, this.torchTotal, this.isFever(), this.feverWindow);
    this.callbacks.onZoneChange?.(ZONES[0]);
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

  /**
   * 時光回溯之笛：恢復火把格數（上限 torchTotal）
   */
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
      this.showBanner(`詠唱【${spellName}】！移動速度大幅提升 12 秒！`, "#159a8c");
      return true;
    }
    if (effectType === "freeze") {
      this.freezeTimer = 480;
      this.spawnSparkle(this.player.x, this.player.y, "#4e67a8", 24);
      this.showBanner(`詠唱【${spellName}】！場上所有妖魔定住 8 秒！`, "#4e67a8");
      return true;
    }
    if (effectType === "stealth") {
      this.stealthTimer = 600;
      this.spawnSparkle(this.player.x, this.player.y, "#689f77", 24);
      this.showBanner(`詠唱【${spellName}】！隱匿氣息 10 秒，妖魔不會主動追擊！`, "#2d6a4f");
      return true;
    }
    if (effectType === "disarm") {
      let cnt = 0;
      for (const ch of this.chests) {
        if (ch.trapped && !ch.opened) { ch.trapped = false; cnt++; }
      }
      this.spawnSparkle(this.player.x, this.player.y, "#d49b2a", 24);
      this.showBanner(cnt > 0 ? `詠唱【${spellName}】！解除 ${cnt} 座寶箱陷阱！` : `詠唱【${spellName}】！確認周圍寶箱皆無陷阱！`, "#b7882c");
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
    this.showBanner(`時光回溯之笛響起！火把恢復 +${gained || amount} 格！`, "#2b6cb0");
    this.callbacks.onTorchChange?.(this.torchLeft, this.torchTotal, this.isFever(), this.feverWindow);
    return true;
  }

  /**
   * 熱狂火炬：立即點燃朱紅熱火 2 格！
   */
  igniteFever(segments = 2) {
    if (!this.running) return false;
    const set = new Set(this.feverWindow);
    for (let i = 0; i < segments; i++) {
      const seg = Math.max(1, this.torchLeft - i);
      set.add(seg);
    }
    this.feverWindow = Array.from(set).sort((a, b) => a - b);
    this.spawnSparkle(this.player.x, this.player.y, "#e04832", 26);
    this.showBanner("熱狂火炬點燃！朱紅熱火雙倍時段即刻爆發！", "#d63b2f");
    this.callbacks.onTorchChange?.(this.torchLeft, this.torchTotal, this.isFever(), this.feverWindow);
    return true;
  }

  /**
   * E / Enter 互動：優先走捷徑石門 / 解鎖機關 / 開附近寶箱 / 迎戰附近妖魔
   */
  interactNearest() {
    if (!this.running || this.paused) return false;
    // 1. 捷徑解鎖機關
    if (this.shortcutLever && !this.shortcutUnlocked && Math.hypot(this.player.x - this.shortcutLever.x, this.player.y - this.shortcutLever.y) < 58) {
      this.unlockShortcut();
      return true;
    }
    // 2. 走捷徑石門
    if (this.shortcutUnlocked && this.shortcutCooldown <= 0) {
      if (this.shortcutGateA && Math.hypot(this.player.x - this.shortcutGateA.x, this.player.y - this.shortcutGateA.y) < 56) {
        this.useShortcut(this.shortcutGateB, "穿過隱藏捷徑石門，直抵【深層・大將領域】！");
        return true;
      }
      if (this.shortcutGateB && Math.hypot(this.player.x - this.shortcutGateB.x, this.player.y - this.shortcutGateB.y) < 56) {
        this.useShortcut(this.shortcutGateA, "經捷徑石門返回【淺層・入口外圍】！");
        return true;
      }
    }
    // 2.5 推動巨岩／拾取鑰匙與木札／傳送鳥居
    if (this.pushRock && !this.pushRock.pushed && Math.hypot(this.player.x - this.pushRock.x, this.player.y - this.pushRock.y) < 58) {
      this.pushRock.pushed = true;
      this.spawnSparkle(this.pushRock.x, this.pushRock.y, "#9c7225", 22);
      this.showBanner("合力推開機關巨岩！暗格秘寶現身！", "#9c7225");
      return true;
    }
    if (this.teleportTorii && Math.hypot(this.player.x - this.teleportTorii.x, this.player.y - this.teleportTorii.y) < 56) {
      if (this.hasPlaque) {
        this.useShortcut({ x: this.tileW * 13.5, y: this.tileH * 3.5 }, "出示【古木札】穿過傳送鳥居，直抵鬼神祭壇！");
      } else {
        this.showBanner("此傳送鳥居需持有本層【古木札】方可啟動！", "#7a4a24");
      }
      return true;
    }
    // 3. 附近未開寶箱
    for (const ch of this.chests) {
      if (!ch.opened && Math.hypot(this.player.x - ch.x, this.player.y - ch.y) < 64) {
        this.openChest(ch);
        return true;
      }
    }
    // 4. 迎戰最近妖魔
    this.triggerNearestEncounter(false);
    return true;
  }

  unlockShortcut() {
    this.shortcutUnlocked = true;
    this.spawnSparkle(this.shortcutLever.x, this.shortcutLever.y, "#e0b34c", 28);
    this.showBanner("開啟隱藏捷徑石門！日後入迷宮可直接抄近路進深層！", "#b7882c");
    this.callbacks.onShortcutUnlock?.(this.dungeon?.id);
    this.callbacks.onToast?.("已永久開啟本迷宮【隱藏捷徑石門】，以後探索可直接由淺層瞬移深層！");
  }

  useShortcut(dest, msg) {
    this.player.x = dest.x;
    this.player.y = dest.y + 34;
    this.shortcutCooldown = 70;
    this.moveTarget = null;
    this.spawnSparkle(this.player.x, this.player.y, "#e0b34c", 24);
    this.showBanner(msg, "#c8962e");
    this.checkZoneUpdate();
  }

  openChest(ch) {
    if (ch.requiresKey && !this.hasKey) {
      this.showBanner("上鎖的【赤鍵秘寶箱】！請先於中層拾取【朱紅鑰匙】！", "#b82c22");
      return;
    }
    if (ch.behindRock && this.pushRock && !this.pushRock.pushed) {
      this.showBanner("前方被機關巨岩擋住！請先按 [E] 推開巨岩！", "#9c7225");
      return;
    }
    ch.opened = true;
    if (ch.trapped) {
      ch.trapped = false;
      this.callbacks.onTrapTriggered?.();
      this.showBanner(`觸發寶箱陷阱（全隊健康 -4）！仍取得【${ch.item.name}】！`, "#b82c22");
    } else {
      this.showBanner(`開啟${ch.requiresKey ? "赤鍵秘寶箱" : (ch.isKeyChest ? "秘鑰寶箱" : "寶箱")}！獲得【${ch.item.name}】`, "#b7882c");
    }
    this.spawnSparkle(ch.x, ch.y, "#d4a028", 18);
    this.callbacks.onChestOpen?.(ch.item);
  }

  buildMap(dungeon) {
    // 16 x 9 固定保證完全連通且分為 淺層(0..4) / 中層(5..10) / 深層(11..15) 的和風迷宮
    const templates = [
      [
        "1111111111111111",
        "1000010000100001",
        "1011010110101101",
        "1000000000000001",
        "1011011011011001",
        "1000010000001001",
        "1011010111011001",
        "1000000000000001",
        "1111111111111111",
      ],
      [
        "1111111111111111",
        "1000000100000001",
        "1011100101110101",
        "1000000000000001",
        "1110110110110101",
        "1000000000000001",
        "1011011101101101",
        "1000000000000001",
        "1111111111111111",
      ],
    ];
    const tpl = templates[(dungeon.tier || 1) % templates.length];
    this.grid = tpl.map(row => row.split("").map(Number));

    const cx = (col) => col * this.tileW + this.tileW * 0.5;
    const cy = (row) => row * this.tileH + this.tileH * 0.5;

    // 玩家起點（淺層入口）
    this.player.x = cx(1);
    this.player.y = cy(4);
    if (!this.canWalk(this.player.x, this.player.y, this.player.r)) {
      this.player.x = cx(1);
      this.player.y = cy(3);
    }

    // 隱藏捷徑石門（淺層 col=2,row=1 ↔ 深層 col=13,row=1）＋ 首次解鎖機關（中深層交界 col=10,row=7）
    this.shortcutGateA = { x: cx(2), y: cy(1) };
    this.shortcutGateB = { x: cx(13), y: cy(1) };
    this.shortcutLever = { x: cx(10), y: cy(7) };

    // 3 個寶箱（淺層普通箱 / 中層秘鑰箱 / 深層高階箱）
    const baseTier = dungeon.tier || 1;
    this.keyPickup = { x: cx(6), y: cy(7), collected: false };
    this.plaquePickup = { x: cx(9), y: cy(3), collected: false };
    this.teleportTorii = { x: cx(4), y: cy(5) };
    this.pushRock = { x: cx(8), y: cy(2), pushed: false };

    this.chests = [
      { id: "ch1", x: cx(3),  y: cy(7), opened: false, isKeyChest: false, trapped: true,  requiresKey: false, behindRock: false, item: drawRandomLootItem(baseTier, true, { ...this.lootOpts, allowScroll: true }) },
      { id: "ch2", x: cx(8),  y: cy(1), opened: false, isKeyChest: true,  trapped: false, requiresKey: false, behindRock: true,  item: drawRandomLootItem(Math.min(5, baseTier + 1), false, { ...this.lootOpts, greenSlot: true }) },
      { id: "ch3", x: cx(13), y: cy(7), opened: false, isKeyChest: true,  trapped: false, requiresKey: true,  behindRock: false, item: drawRandomLootItem(Math.min(5, baseTier + 2), false, { ...this.lootOpts, greenSlot: true }) },
    ];

    // 巡邏妖魔：每個路徑點都在可走通道上，並且每步移動嚴格檢查 canWalk 防穿牆！
    // powerLevel 用於原作強弱追擊 / 驚慌逃跑 AI
    this.patrols = [
      {
        id: "pat_shallow",
        name: "淺層偵察妖",
        isBoss: false,
        zone: "shallow",
        powerLevel: Math.max(0.8, baseTier * 0.85), // 玩家升級後容易壓制並觸發其逃跑
        alive: true,
        r: 13,
        x: cx(4), y: cy(3),
        baseSpeed: 1.05,
        facing: Math.PI,
        aiState: "patrol", // "patrol" | "chase" | "flee"
        waypoints: [{ x: cx(4), y: cy(3) }, { x: cx(4), y: cy(7) }, { x: cx(1), y: cy(7) }, { x: cx(1), y: cy(3) }],
        wpIdx: 1,
      },
      {
        id: "pat_mid_1",
        name: "中層巡邏鬼",
        isBoss: false,
        zone: "mid",
        powerLevel: baseTier * 1.4 + 0.8,
        alive: true,
        r: 13,
        x: cx(7), y: cy(3),
        baseSpeed: 1.15,
        facing: 0,
        aiState: "patrol",
        waypoints: [{ x: cx(6), y: cy(3) }, { x: cx(10), y: cy(3) }, { x: cx(10), y: cy(5) }, { x: cx(6), y: cy(5) }],
        wpIdx: 1,
      },
      {
        id: "pat_mid_2",
        name: "迴廊重裝鬼",
        isBoss: false,
        zone: "mid",
        powerLevel: baseTier * 1.65 + 1.0,
        alive: true,
        r: 14,
        x: cx(8), y: cy(7),
        baseSpeed: 1.1,
        facing: Math.PI,
        aiState: "patrol",
        waypoints: [{ x: cx(6), y: cy(7) }, { x: cx(11), y: cy(7) }],
        wpIdx: 1,
      },
      {
        id: "pat_boss",
        name: dungeon.bossName || "迷宮大將",
        isBoss: true,
        zone: "deep",
        powerLevel: baseTier * 2.2 + 2.5,
        alive: true,
        r: 15,
        x: cx(14), y: cy(4),
        baseSpeed: 0.95,
        facing: Math.PI,
        aiState: "patrol",
        waypoints: [{ x: cx(14), y: cy(2) }, { x: cx(14), y: cy(6) }],
        wpIdx: 1,
      },
    ];
  }

  canWalk(x, y, r = 13) {
    const pts = [
      [x - r, y - r], [x + r, y - r],
      [x - r, y + r], [x + r, y + r],
    ];
    for (const [px, py] of pts) {
      const c = Math.floor(px / this.tileW);
      const row = Math.floor(py / this.tileH);
      if (row < 0 || row >= this.rows || c < 0 || c >= this.cols) return false;
      if (this.grid[row][c] === 1) return false;
    }
    return true;
  }

  /**
   * 嚴格防穿牆滑動移動（玩家與所有怪物共用！）
   */
  moveEntityWithCollision(ent, vx, vy) {
    const r = ent.r || 13;
    let moved = 0;
    if (Math.abs(vx) > 0.001 && this.canWalk(ent.x + vx, ent.y, r)) {
      ent.x += vx;
      moved += Math.abs(vx);
    }
    if (Math.abs(vy) > 0.001 && this.canWalk(ent.x, ent.y + vy, r)) {
      ent.y += vy;
      moved += Math.abs(vy);
    }
    return moved;
  }

  spawnSparkle(x, y, color, count = 10) {
    for (let i = 0; i < count; i++) {
      const a = Math.random() * Math.PI * 2;
      const sp = 0.8 + Math.random() * 2.2;
      this.sparkles.push({ x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, life: 28 + Math.random() * 16, maxLife: 44, color });
    }
  }

  showBanner(text, color = "#c53a28") {
    this.banner = { text, color, timer: 95 };
  }

  consumeTorch(amount = 1, opts = {}) {
    const wasFever = this.isFever();
    this.torchLeft = Math.max(0, this.torchLeft - amount);
    const nowFever = this.isFever();
    if (!wasFever && nowFever) {
      this.showBanner("朱紅熱火雙倍時段開始！掉寶與奉納點 2 倍！", "#d63b2f");
      this.callbacks.onToast?.("火把燃起朱紅熱火！現在遇敵戰利品與奉納點全面雙倍！");
    }
    this.callbacks.onTorchChange?.(this.torchLeft, this.torchTotal, nowFever, this.feverWindow, opts);
  }

  markPatrolDefeated(patrolId) {
    const p = this.patrols.find(x => x.id === patrolId);
    if (p) p.alive = false;
  }

  checkZoneUpdate() {
    const z = this.getZoneForX(this.player.x);
    if (z.id !== this.currentZoneId) {
      this.currentZoneId = z.id;
      this.showBanner(`踏入【${z.label}】`, z.color);
      this.callbacks.onZoneChange?.(z);
    }
  }

  triggerNearestEncounter(preferBoss = false) {
    if (!this.running || this.paused) return;
    const pool = this.patrols.filter(p => p.alive);
    if (!pool.length) return;
    let target = preferBoss ? pool.find(p => p.isBoss) : null;
    if (!target) {
      target = pool.sort((a, b) => Math.hypot(a.x - this.player.x, a.y - this.player.y) - Math.hypot(b.x - this.player.x, b.y - this.player.y))[0];
    }
    if (target) {
      const z = this.getZoneForX(target.x);
      this.paused = true;
      this.callbacks.onEncounter?.({
        patrolId: target.id,
        isBoss: target.isBoss,
        ambushType: "none",
        isAmbush: false,
        zone: z,
        isFever: this.isFever(),
        torchLeft: this.torchLeft,
      });
    }
  }

  update() {
    this.tick++;
    if (this.shortcutCooldown > 0) this.shortcutCooldown--;
    if (this.banner && this.banner.timer > 0) this.banner.timer--;
    this.sparkles = this.sparkles.filter(s => {
      s.x += s.vx;
      s.y += s.vy;
      s.life--;
      return s.life > 0;
    });
    if (this.paused) return;

    // 1. 玩家移動（嚴格防穿牆）
    let dx = this.dpadDir.dx;
    let dy = this.dpadDir.dy;
    if (this.keys.has("w") || this.keys.has("arrowup")) dy -= 1;
    if (this.keys.has("s") || this.keys.has("arrowdown")) dy += 1;
    if (this.keys.has("a") || this.keys.has("arrowleft")) dx -= 1;
    if (this.keys.has("d") || this.keys.has("arrowright")) dx += 1;

    if (dx === 0 && dy === 0 && this.moveTarget) {
      const tx = this.moveTarget.x - this.player.x;
      const ty = this.moveTarget.y - this.player.y;
      const dist = Math.hypot(tx, ty);
      if (dist > 6) {
        dx = tx / dist;
        dy = ty / dist;
      } else {
        this.moveTarget = null;
      }
    }

    if (this.hasteTimer > 0) this.hasteTimer--;
    if (this.freezeTimer > 0) this.freezeTimer--;
    if (this.stealthTimer > 0) this.stealthTimer--;

    const isSprinting = this.keys.has("Shift");
    const hasteMult = this.hasteTimer > 0 ? 1.50 : 1.0;
    const sprintMult = isSprinting ? 1.38 : 1.0;
    const speed = 2.85 * hasteMult * sprintMult;
    if (dx !== 0 || dy !== 0) {
      const len = Math.hypot(dx, dy) || 1;
      const vx = (dx / len) * speed;
      const vy = (dy / len) * speed;
      const moved = this.moveEntityWithCollision(this.player, vx, vy);
      if (moved > 0.1) {
        this.player.facing = Math.atan2(vy, vx);
        this.player.walkBob += isSprinting ? 0.36 : 0.25;
        this.stepAccum += moved;
        if (isSprinting) {
          this.sprintAccum += moved;
          if (this.sprintAccum >= 220) {
            this.sprintAccum = 0;
            this.callbacks.onSprintDrain?.();
          }
        }
        this.checkZoneUpdate();
        if (this.stepAccum >= 310) {
          this.stepAccum = 0;
          this.consumeTorch(1, { inEncounter: false });
          if (!this.running || this.paused || this.torchLeft <= 0) return;
        }
      } else {
        this.moveTarget = null;
      }
    }

    // 1.5 自動拾取鑰匙與木札
    if (this.keyPickup && !this.keyPickup.collected && Math.hypot(this.player.x - this.keyPickup.x, this.player.y - this.keyPickup.y) < 30) {
      this.keyPickup.collected = true;
      this.hasKey = true;
      this.spawnSparkle(this.keyPickup.x, this.keyPickup.y, "#e04832", 20);
      this.showBanner("取得【朱紅鑰匙】！可開啟深層赤鍵秘寶箱！", "#c53a28");
    }
    if (this.plaquePickup && !this.plaquePickup.collected && Math.hypot(this.player.x - this.plaquePickup.x, this.player.y - this.plaquePickup.y) < 30) {
      this.plaquePickup.collected = true;
      this.hasPlaque = true;
      this.spawnSparkle(this.plaquePickup.x, this.plaquePickup.y, "#c8962e", 20);
      this.showBanner("取得【古木札】！可啟動傳送鳥居直抵深層！", "#b7882c");
    }

    // 2. 捷徑機關與石門自動觸發
    if (this.shortcutLever && !this.shortcutUnlocked && Math.hypot(this.player.x - this.shortcutLever.x, this.player.y - this.shortcutLever.y) < 30) {
      this.unlockShortcut();
    }
    if (this.shortcutUnlocked && this.shortcutCooldown <= 0) {
      if (this.shortcutGateA && Math.hypot(this.player.x - this.shortcutGateA.x, this.player.y - this.shortcutGateA.y) < 26) {
        this.useShortcut(this.shortcutGateB, "穿過隱藏捷徑石門，直抵【深層・大將領域】！");
      } else if (this.shortcutGateB && Math.hypot(this.player.x - this.shortcutGateB.x, this.player.y - this.shortcutGateB.y) < 26) {
        this.useShortcut(this.shortcutGateA, "經捷徑石門返回【淺層・入口外圍】！");
      }
    }

    // 3. 寶箱拾取
    for (const ch of this.chests) {
      if (ch.opened) continue;
      if (Math.hypot(this.player.x - ch.x, this.player.y - ch.y) < 32) {
        this.openChest(ch);
      }
    }

    // 4. 怪物防穿牆移動 ＋ 原作強弱追擊／驚慌逃跑 AI ＋ 雙向偷襲判定
    for (const p of this.patrols) {
      if (!p.alive) continue;
      const toPlayerX = this.player.x - p.x;
      const toPlayerY = this.player.y - p.y;
      const pDist = Math.hypot(toPlayerX, toPlayerY);

      // 眠霧術定住敵人
      if (this.freezeTimer > 0) {
        p.aiState = "frozen";
        continue;
      }
      const visionDist = p.isBoss ? 175 : 195;
      let targetVx = 0;
      let targetVy = 0;

      // v0.5.0：關閉未查證的「弱怪逃跑」，僅保留視野內主動追擊（陽炎術期間不追擊）
      if (this.stealthTimer <= 0 && pDist < visionDist && pDist > 4) {
        p.aiState = "chase";
        const chaseSpd = p.baseSpeed * (p.isBoss ? 1.3 : 1.42);
        targetVx = (toPlayerX / pDist) * chaseSpd;
        targetVy = (toPlayerY / pDist) * chaseSpd;
      } else {
        // 一般巡邏
        p.aiState = "patrol";
        const wp = p.waypoints[p.wpIdx];
        const tx = wp.x - p.x;
        const ty = wp.y - p.y;
        const dist = Math.hypot(tx, ty);
        if (dist < 6) {
          p.wpIdx = (p.wpIdx + 1) % p.waypoints.length;
        } else {
          targetVx = (tx / dist) * p.baseSpeed;
          targetVy = (ty / dist) * p.baseSpeed;
        }
      }

      // 嚴格防穿牆碰撞！若主軸被牆擋住，嘗試垂直滑行繞角，絕不穿牆
      let moved = this.moveEntityWithCollision(p, targetVx, targetVy);
      if (moved < 0.08 && p.aiState !== "patrol") {
        // 沿著走廊垂直軸試探繞路
        const altSpd = p.baseSpeed * 1.1;
        if (Math.abs(targetVx) >= Math.abs(targetVy)) {
          const tryY = toPlayerY >= 0 ? altSpd : -altSpd;
          moved = this.moveEntityWithCollision(p, 0, tryY);
        } else {
          const tryX = toPlayerX >= 0 ? altSpd : -altSpd;
          moved = this.moveEntityWithCollision(p, tryX, 0);
        }
      } else if (moved < 0.08 && p.aiState === "patrol") {
        p.wpIdx = (p.wpIdx + 1) % p.waypoints.length;
      }

      if (moved > 0.05) {
        p.facing = Math.atan2(targetVy, targetVx);
      }

      // 遭遇判定（雙向偷襲：我方背後撞怪 = 我方先制偷襲；追擊怪背後撞玩家 = 敵方奇襲）
      const newDist = Math.hypot(this.player.x - p.x, this.player.y - p.y);
      if (newDist < 29 && this.torchLeft > 0) {
        const enemyToPlayerAngle = Math.atan2(this.player.y - p.y, this.player.x - p.x);
        const enemyDot = Math.cos(p.facing) * Math.cos(enemyToPlayerAngle) + Math.sin(p.facing) * Math.sin(enemyToPlayerAngle);

        const playerToEnemyAngle = Math.atan2(p.y - this.player.y, p.x - this.player.x);
        const playerDot = Math.cos(this.player.facing) * Math.cos(playerToEnemyAngle) + Math.sin(this.player.facing) * Math.sin(playerToEnemyAngle);

        let ambushType = "none";
        if (enemyDot < -0.25) {
          ambushType = "player";
        } else if (p.aiState === "chase" && playerDot < -0.25) {
          ambushType = "enemy";
        }

        const z = this.getZoneForX(p.x);
        this.paused = true;
        this.consumeTorch(1, { inEncounter: true });
        if (ambushType === "player") {
          this.showBanner("背後偷襲成功・我方先制奇襲！", "#c53a28");
        } else if (ambushType === "enemy") {
          this.showBanner("遭妖魔自背後奇襲・敵方先動！", "#7a1c1c");
        }
        this.callbacks.onEncounter?.({
          patrolId: p.id,
          isBoss: p.isBoss,
          ambushType,
          isAmbush: ambushType === "player",
          zone: z,
          isFever: this.isFever(),
          torchLeft: this.torchLeft,
        });
        break;
      }
    }
  }

  render() {
    const ctx = this.ctx;
    const W = this.canvas.width;
    const H = this.canvas.height;
    const pal = CIV_PALETTES[this.dungeon?.civKey] || CIV_PALETTES.japan;

    ctx.save();
    ctx.fillStyle = pal.paper;
    ctx.fillRect(0, 0, W, H);

    // 1. 繪製淺／中／深三層漸進地板與和風石牆
    for (let r = 0; r < this.rows; r++) {
      for (let c = 0; c < this.cols; c++) {
        const x = c * this.tileW;
        const y = r * this.tileH;
        if (this.grid[r][c] === 1) {
          ctx.fillStyle = pal.wall;
          ctx.fillRect(x, y, this.tileW, this.tileH);
          ctx.fillStyle = pal.wallTop;
          ctx.fillRect(x + 2, y + 2, this.tileW - 4, this.tileH - 12);
          ctx.strokeStyle = "rgba(0,0,0,0.22)";
          ctx.strokeRect(x + 0.5, y + 0.5, this.tileW - 1, this.tileH - 1);
        } else {
          const floorColor = c >= 11 ? pal.floorDeep : (c >= 5 ? pal.floorMid : pal.floor);
          ctx.fillStyle = floorColor;
          ctx.fillRect(x, y, this.tileW, this.tileH);
          ctx.strokeStyle = "rgba(120,96,60,0.13)";
          ctx.strokeRect(x + 0.5, y + 0.5, this.tileW - 1, this.tileH - 1);
        }
      }
    }

    // 2. 淺／中／深層區分界淡墨線與印記
    ctx.save();
    ctx.setLineDash([6, 6]);
    ctx.strokeStyle = "rgba(180, 120, 42, 0.42)";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(5 * this.tileW, this.tileH); ctx.lineTo(5 * this.tileW, H - this.tileH);
    ctx.moveTo(11 * this.tileW, this.tileH); ctx.lineTo(11 * this.tileW, H - this.tileH);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.font = "bold 12px serif";
    ctx.textAlign = "center";
    ctx.fillStyle = "rgba(62, 46, 30, 0.58)";
    ctx.fillText("【淺層・入口外圍】", 2.5 * this.tileW, this.tileH - 16);
    ctx.fillText("【中層・妖氣迴廊】", 8 * this.tileW, this.tileH - 16);
    ctx.fillStyle = "rgba(196, 56, 40, 0.85)";
    ctx.fillText("【深層・大將領域】", 13.5 * this.tileW, this.tileH - 16);
    ctx.restore();

    // 3. 隱藏捷徑石門與秘鑰機關
    const drawGate = (g, label) => {
      if (!g) return;
      ctx.save();
      ctx.fillStyle = this.shortcutUnlocked ? "#c8962e" : "#6c6258";
      ctx.strokeStyle = "#241914";
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(g.x, g.y, 17, Math.PI, 0);
      ctx.lineTo(g.x + 17, g.y + 15);
      ctx.lineTo(g.x - 17, g.y + 15);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      if (this.shortcutUnlocked) {
        const pulse = 0.55 + Math.sin(this.tick * 0.12) * 0.35;
        ctx.fillStyle = `rgba(255, 224, 130, ${pulse})`;
        ctx.beginPath();
        ctx.arc(g.x, g.y + 2, 9, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.fillStyle = this.shortcutUnlocked ? "#fff3d0" : "#e0d6c6";
      ctx.font = "bold 10px serif";
      ctx.textAlign = "center";
      ctx.fillText(this.shortcutUnlocked ? label : "封鎖石門", g.x, g.y + 28);
      ctx.restore();
    };
    drawGate(this.shortcutGateA, "捷徑→深層");
    drawGate(this.shortcutGateB, "捷徑→淺層");

    if (this.shortcutLever && !this.shortcutUnlocked) {
      const lv = this.shortcutLever;
      const glow = 14 + Math.sin(this.tick * 0.14) * 3;
      ctx.save();
      ctx.fillStyle = "rgba(224, 179, 76, 0.32)";
      ctx.beginPath(); ctx.arc(lv.x, lv.y, glow, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = "#c8962e";
      ctx.strokeStyle = "#241914";
      ctx.lineWidth = 2;
      ctx.fillRect(lv.x - 10, lv.y - 10, 20, 20);
      ctx.strokeRect(lv.x - 10, lv.y - 10, 20, 20);
      ctx.fillStyle = "#241914";
      ctx.font = "bold 11px serif";
      ctx.textAlign = "center";
      ctx.fillText("鑰", lv.x, lv.y + 4);
      ctx.fillStyle = "#7a4e10";
      ctx.font = "bold 10px serif";
      ctx.fillText("捷徑機關", lv.x, lv.y + 24);
      ctx.restore();
    }

    // 4. 寶箱
    for (const ch of this.chests) {
      ctx.save();
      if (!ch.opened) {
        ctx.fillStyle = ch.isKeyChest ? "#b82c22" : "#8b5a2b";
        ctx.fillRect(ch.x - 14, ch.y - 10, 28, 20);
        ctx.strokeStyle = "#e0b34c";
        ctx.lineWidth = 2.2;
        ctx.strokeRect(ch.x - 14, ch.y - 10, 28, 20);
        ctx.fillStyle = "#ffe082";
        ctx.fillRect(ch.x - 4, ch.y - 2, 8, 6);
        const icon = this.loadImg(ch.item.icon);
        if (icon.complete && icon.naturalWidth > 0) {
          ctx.drawImage(icon, ch.x - 9, ch.y - 30 + Math.sin(this.tick * 0.1) * 2.5, 18, 18);
        }
      } else {
        ctx.fillStyle = "rgba(110,90,65,0.45)";
        ctx.fillRect(ch.x - 12, ch.y - 6, 24, 14);
      }
      ctx.restore();
    }

    // 5. 巡邏妖魔（含視野扇形、強弱追擊「！」／逃跑「逃💦」標記）
    for (const p of this.patrols) {
      if (!p.alive) continue;
      ctx.save();
      // 視野扇形
      ctx.fillStyle = p.aiState === "chase"
        ? "rgba(214, 59, 47, 0.24)"
        : (p.aiState === "flee" ? "rgba(43, 108, 176, 0.16)" : "rgba(184, 44, 34, 0.12)");
      ctx.beginPath();
      ctx.moveTo(p.x, p.y);
      ctx.arc(p.x, p.y, p.isBoss ? 72 : 58, p.facing - 0.55, p.facing + 0.55);
      ctx.closePath();
      ctx.fill();

      // 鬼火身軀
      const bob = Math.sin(this.tick * 0.14 + p.x) * 2.2;
      ctx.fillStyle = "rgba(20, 14, 12, 0.28)";
      ctx.beginPath(); ctx.ellipse(p.x, p.y + 14, p.isBoss ? 18 : 13, 6, 0, 0, Math.PI * 2); ctx.fill();

      ctx.fillStyle = p.isBoss ? "#8b1d1d" : (p.aiState === "flee" ? "#2e5e8a" : "#3a2830");
      ctx.beginPath(); ctx.arc(p.x, p.y + bob, p.isBoss ? 18 : 13, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = p.isBoss ? "#e0b34c" : (p.aiState === "chase" ? "#ff6b52" : "#c53a28");
      ctx.lineWidth = p.isBoss ? 2.6 : 1.8;
      ctx.stroke();

      ctx.fillStyle = "#fff3d6";
      ctx.font = p.isBoss ? "bold 13px serif" : "bold 11px serif";
      ctx.textAlign = "center";
      ctx.fillText(p.isBoss ? "大將" : "妖", p.x, p.y + 4 + bob);

      // 原作追擊「！」 / 驚慌逃跑「逃💦」浮標
      if (p.aiState === "chase") {
        ctx.fillStyle = "#d63b2f";
        ctx.beginPath(); ctx.roundRect(p.x - 13, p.y - 36 + bob, 26, 20, 5); ctx.fill();
        ctx.strokeStyle = "#fff3d6"; ctx.lineWidth = 1.5; ctx.stroke();
        ctx.fillStyle = "#fff";
        ctx.font = "bold 14px sans-serif";
        ctx.fillText("！", p.x, p.y - 21 + bob);
      } else if (p.aiState === "flee") {
        ctx.fillStyle = "#2b6cb0";
        ctx.beginPath(); ctx.roundRect(p.x - 18, p.y - 36 + bob, 36, 20, 5); ctx.fill();
        ctx.strokeStyle = "#dbeeff"; ctx.lineWidth = 1.5; ctx.stroke();
        ctx.fillStyle = "#fff";
        ctx.font = "bold 11px sans-serif";
        ctx.fillText("逃💦", p.x, p.y - 22 + bob);
      }
      ctx.restore();
    }

    // 6. 玩家領隊史萊姆＋火把溫暖光暈
    const px = this.player.x;
    const py = this.player.y;
    const torchRad = (this.isFever() ? 188 : 152) + Math.sin(this.tick * 0.16) * 6;
    const glow = ctx.createRadialGradient(px, py, 12, px, py, torchRad);
    if (this.isFever()) {
      glow.addColorStop(0, "rgba(255, 110, 64, 0.34)");
      glow.addColorStop(0.55, "rgba(214, 59, 47, 0.14)");
      glow.addColorStop(1, "rgba(214, 59, 47, 0)");
    } else {
      glow.addColorStop(0, "rgba(255, 224, 140, 0.30)");
      glow.addColorStop(0.6, "rgba(224, 179, 76, 0.10)");
      glow.addColorStop(1, "rgba(224, 179, 76, 0)");
    }
    ctx.fillStyle = glow;
    ctx.beginPath(); ctx.arc(px, py, torchRad, 0, Math.PI * 2); ctx.fill();

    // 玩家接地影與立繪
    ctx.fillStyle = "rgba(25, 18, 12, 0.32)";
    ctx.beginPath(); ctx.ellipse(px, py + 14, 16, 6, 0, 0, Math.PI * 2); ctx.fill();

    const pbob = Math.sin(this.player.walkBob) * 2.8;
    if (this.leadImg && this.leadImg.complete && this.leadImg.naturalWidth > 0) {
      ctx.save();
      ctx.imageSmoothingEnabled = false;
      ctx.translate(px, py - 4 + pbob);
      if (Math.cos(this.player.facing) > 0.1) ctx.scale(-1, 1);
      ctx.drawImage(this.leadImg, -22, -22, 44, 44);
      ctx.restore();
    } else {
      ctx.fillStyle = "#6ec6ff";
      ctx.beginPath(); ctx.arc(px, py + pbob, 15, 0, Math.PI * 2); ctx.fill();
    }

    // 7. 粒子火花
    for (const s of this.sparkles) {
      ctx.fillStyle = s.color;
      ctx.globalAlpha = Math.max(0, s.life / s.maxLife);
      ctx.beginPath(); ctx.arc(s.x, s.y, 3, 0, Math.PI * 2); ctx.fill();
    }
    ctx.globalAlpha = 1;

    // 8. 橫幅通知
    if (this.banner && this.banner.timer > 0) {
      ctx.save();
      ctx.globalAlpha = Math.min(1, this.banner.timer / 20);
      ctx.fillStyle = "rgba(24, 16, 12, 0.88)";
      ctx.fillRect(W / 2 - 260, 14, 520, 38);
      ctx.strokeStyle = this.banner.color;
      ctx.lineWidth = 2;
      ctx.strokeRect(W / 2 - 260, 14, 520, 38);
      ctx.fillStyle = "#fff5dc";
      ctx.font = "bold 16px serif";
      ctx.textAlign = "center";
      ctx.fillText(this.banner.text, W / 2, 39);
      ctx.restore();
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
