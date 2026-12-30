// dungeonWalker.js — v0.3.0 五大文明和紙水墨 2D 迷宮實地走圖引擎
import { drawRandomLootItem } from "./gameSystems.js";

const CIV_PALETTES = Object.freeze({
  china:  { paper: "#efe3c6", wall: "#3c3127", wallTop: "#5c4a38", floor: "#e3d3b1", accent: "#c53a28", gold: "#c8962e", fog: "rgba(38,26,18,0.52)" },
  japan:  { paper: "#f2e7cf", wall: "#2e2832", wallTop: "#4d3e49", floor: "#e6d8be", accent: "#c93830", gold: "#c99a32", fog: "rgba(30,22,28,0.50)" },
  greece: { paper: "#f0ead8", wall: "#38424d", wallTop: "#5b6a7a", floor: "#e2dcc7", accent: "#2f6b9e", gold: "#c69c3a", fog: "rgba(25,35,48,0.48)" },
  norse:  { paper: "#e5ebee", wall: "#27333d", wallTop: "#415566", floor: "#d5dfe5", accent: "#2a7b8f", gold: "#9db4c0", fog: "rgba(18,28,38,0.54)" },
  egypt:       { paper: "#f0dfba", wall: "#4a3822", wallTop: "#755a34", floor: "#e4cf9f", accent: "#b84323", gold: "#d4a028", fog: "rgba(42,28,12,0.52)" },
  celtic:      { paper: "#e3ebe4", wall: "#24362c", wallTop: "#3d5948", floor: "#d2dfd4", accent: "#2c7c66", gold: "#b8a86a", fog: "rgba(18,32,26,0.54)" },
  india:       { paper: "#f4e6d2", wall: "#46283a", wallTop: "#6b3f57", floor: "#e9d4b8", accent: "#c7582a", gold: "#dfa432", fog: "rgba(42,20,34,0.50)" },
  mesoamerica: { paper: "#ece4cc", wall: "#2f3c2a", wallTop: "#4f6345", floor: "#dcd2b2", accent: "#258268", gold: "#d49b2a", fog: "rgba(24,34,20,0.52)" },
});

export class DungeonWalker {
  constructor(canvas, callbacks) {
    this.canvas = canvas;
    this.ctx = canvas.getContext("2d");
    this.callbacks = callbacks; // { onChestOpen, onEncounter, onTorchChange, onToast }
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
    this.leadImg = null;
    this.chestIcons = new Map();

    // 16 x 9 tile map (each tile 60x48 => 960x432)
    this.cols = 16;
    this.rows = 9;
    this.tileW = 60;
    this.tileH = 48;
    this.grid = [];
    this.player = { x: 120, y: 216, r: 15, facing: 0, walkBob: 0 };
    this.chests = [];
    this.patrols = [];
    this.sparkles = [];
    this.banner = null;

    this.torchTotal = 8;
    this.torchLeft = 8;
    this.feverWindow = [4, 5]; // torchLeft === 5 or 4 => 熱火雙倍時段！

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

  start(dungeon, leadMember) {
    this.stop();
    this.dungeon = dungeon;
    this.partyLeadStyle = leadMember?.style === "style1" ? "style1" : "style2";
    this.leadImg = this.loadImg(`assets/slime_v8_rig/${this.partyLeadStyle}/views/front_34/composed_256.png`);
    this.torchTotal = dungeon.torchMax || 8;
    this.torchLeft = this.torchTotal;
    // 熱火時段設於中段（第 4～5 格火把）
    this.feverWindow = [Math.max(2, Math.floor(this.torchTotal / 2)), Math.max(3, Math.floor(this.torchTotal / 2) + 1)];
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

    this.callbacks.onTorchChange?.(this.torchLeft, this.torchTotal, this.isFever());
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

  buildMap(dungeon) {
    // 1 = wall, 0 = walkable floor
    const layout = [
      "1111111111111111",
      "1000010000010001",
      "1011010111010101",
      "1000000000000001",
      "1010110101101101",
      "1000000000000001",
      "1011010111010101",
      "1000010000010001",
      "1111111111111111",
    ];
    this.grid = layout.map(r => r.split("").map(Number));

    // Player starts at left entrance room
    this.player = {
      x: 1.5 * this.tileW,
      y: 4.5 * this.tileH,
      r: 14,
      facing: 0,
      walkBob: 0,
    };

    // 4 treasure chests placed in scenic alcoves
    const chestSpots = [
      { c: 4, r: 1 },
      { c: 8, r: 1 },
      { c: 4, r: 7 },
      { c: 12, r: 7 },
    ];
    this.chests = chestSpots.map((pt, i) => {
      const item = drawRandomLootItem(dungeon.tier || 1, i % 2 === 1);
      this.loadImg(item.icon);
      return {
        id: `chest_${i}`,
        x: (pt.c + 0.5) * this.tileW,
        y: (pt.r + 0.5) * this.tileH,
        opened: false,
        item,
      };
    });

    // 4 patrolling enemy squads (3 regular + 1 Boss Captain at right chamber)
    this.patrols = [
      {
        id: "patrol_1",
        name: "巡邏先鋒隊",
        isBoss: false,
        alive: true,
        x: 6.5 * this.tileW,
        y: 3.5 * this.tileH,
        waypoints: [
          { x: 5.5 * this.tileW, y: 3.5 * this.tileH },
          { x: 10.5 * this.tileW, y: 3.5 * this.tileH },
        ],
        wpIdx: 1,
        speed: 0.72,
        facing: 0,
      },
      {
        id: "patrol_2",
        name: "暗影哨戒隊",
        isBoss: false,
        alive: true,
        x: 9.5 * this.tileW,
        y: 5.5 * this.tileH,
        waypoints: [
          { x: 5.5 * this.tileW, y: 5.5 * this.tileH },
          { x: 11.5 * this.tileW, y: 5.5 * this.tileH },
        ],
        wpIdx: 0,
        speed: 0.68,
        facing: Math.PI,
      },
      {
        id: "patrol_3",
        name: "古殿守衛隊",
        isBoss: false,
        alive: true,
        x: 12.5 * this.tileW,
        y: 2.5 * this.tileH,
        waypoints: [
          { x: 12.5 * this.tileW, y: 1.5 * this.tileH },
          { x: 12.5 * this.tileW, y: 5.5 * this.tileH },
        ],
        wpIdx: 1,
        speed: 0.62,
        facing: Math.PI / 2,
      },
      {
        id: "patrol_boss",
        name: "迷宮大將軍團",
        isBoss: true,
        alive: true,
        x: 14.3 * this.tileW,
        y: 4.5 * this.tileH,
        waypoints: [
          { x: 14.3 * this.tileW, y: 3.5 * this.tileH },
          { x: 14.3 * this.tileW, y: 5.5 * this.tileH },
        ],
        wpIdx: 1,
        speed: 0.48,
        facing: Math.PI,
      },
    ];
  }

  canWalk(x, y, r = 12) {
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

  spawnSparkle(x, y, color, count = 10) {
    for (let i = 0; i < count; i++) {
      const a = Math.random() * Math.PI * 2;
      const sp = 0.8 + Math.random() * 2.2;
      this.sparkles.push({ x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, life: 28 + Math.random() * 16, maxLife: 44, color });
    }
  }

  showBanner(text, color = "#c53a28") {
    this.banner = { text, color, timer: 85 };
  }

  consumeTorch(amount = 1) {
    const wasFever = this.isFever();
    this.torchLeft = Math.max(0, this.torchLeft - amount);
    const nowFever = this.isFever();
    if (!wasFever && nowFever) {
      this.showBanner("熱火雙倍時段開始！掉寶與奉納點 2 倍！", "#d63b2f");
      this.callbacks.onToast?.("火把燃起朱紅熱火！現在遇敵戰利品與奉納點全面雙倍！");
    }
    this.callbacks.onTorchChange?.(this.torchLeft, this.torchTotal, nowFever);
  }

  markPatrolDefeated(patrolId) {
    const p = this.patrols.find(x => x.id === patrolId);
    if (p) p.alive = false;
  }

  /**
   * 外部或點擊直接觸發附近巡邏隊或大將交戰（輔助快速操作）
   */
  triggerNearestEncounter(preferBoss = false) {
    const pool = this.patrols.filter(p => p.alive);
    if (!pool.length) return;
    let target = preferBoss ? pool.find(p => p.isBoss) : null;
    if (!target) {
      target = pool.sort((a, b) => Math.hypot(a.x - this.player.x, a.y - this.player.y) - Math.hypot(b.x - this.player.x, b.y - this.player.y))[0];
    }
    if (target) {
      this.paused = true;
      this.callbacks.onEncounter?.({
        patrolId: target.id,
        isBoss: target.isBoss,
        isAmbush: false,
        isFever: this.isFever(),
        torchLeft: this.torchLeft,
      });
    }
  }

  update() {
    this.tick++;
    if (this.banner && this.banner.timer > 0) this.banner.timer--;
    this.sparkles = this.sparkles.filter(s => {
      s.x += s.vx;
      s.y += s.vy;
      s.life--;
      return s.life > 0;
    });
    if (this.paused) return;

    // 1. Player movement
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

    const speed = 2.65;
    if (dx !== 0 || dy !== 0) {
      const len = Math.hypot(dx, dy) || 1;
      const vx = (dx / len) * speed;
      const vy = (dy / len) * speed;
      let moved = 0;
      if (this.canWalk(this.player.x + vx, this.player.y, this.player.r)) {
        this.player.x += vx;
        moved += Math.abs(vx);
      }
      if (this.canWalk(this.player.x, this.player.y + vy, this.player.r)) {
        this.player.y += vy;
        moved += Math.abs(vy);
      }
      if (moved > 0.1) {
        this.player.facing = Math.atan2(vy, vx);
        this.player.walkBob += 0.25;
        this.stepAccum += moved;
        if (this.stepAccum >= 260) {
          this.stepAccum = 0;
          this.consumeTorch(1);
        }
      } else {
        this.moveTarget = null;
      }
    }

    // 2. Chest pickup check
    for (const ch of this.chests) {
      if (ch.opened) continue;
      if (Math.hypot(this.player.x - ch.x, this.player.y - ch.y) < 30) {
        ch.opened = true;
        this.spawnSparkle(ch.x, ch.y, "#d4a028", 18);
        this.showBanner(`開啟寶箱！獲得【${ch.item.name}】`, "#b7882c");
        this.callbacks.onChestOpen?.(ch.item);
      }
    }

    // 3. Enemy patrol & back-ambush check
    for (const p of this.patrols) {
      if (!p.alive) continue;
      const wp = p.waypoints[p.wpIdx];
      const tx = wp.x - p.x;
      const ty = wp.y - p.y;
      const dist = Math.hypot(tx, ty);
      if (dist < 4) {
        p.wpIdx = (p.wpIdx + 1) % p.waypoints.length;
      } else {
        p.x += (tx / dist) * p.speed;
        p.y += (ty / dist) * p.speed;
        p.facing = Math.atan2(ty, tx);
      }

      // Collision with player
      const pDist = Math.hypot(this.player.x - p.x, this.player.y - p.y);
      if (pDist < 28) {
        // Vector from enemy to player
        const toPlayerAngle = Math.atan2(this.player.y - p.y, this.player.x - p.x);
        // Dot product with enemy facing vector: negative => player is behind enemy!
        const dot = Math.cos(p.facing) * Math.cos(toPlayerAngle) + Math.sin(p.facing) * Math.sin(toPlayerAngle);
        const isAmbush = dot < -0.25;
        this.paused = true;
        this.consumeTorch(1);
        if (isAmbush) {
          this.showBanner("背後偷襲成功・奇襲先制！", "#c53a28");
        }
        this.callbacks.onEncounter?.({
          patrolId: p.id,
          isBoss: p.isBoss,
          isAmbush,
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

    ctx.clearRect(0, 0, W, H);

    // 1. Washi paper base
    ctx.fillStyle = pal.paper;
    ctx.fillRect(0, 0, W, H);

    // Subtle ink tile grid & walls
    for (let r = 0; r < this.rows; r++) {
      for (let c = 0; c < this.cols; c++) {
        const x = c * this.tileW;
        const y = r * this.tileH;
        if (this.grid[r][c] === 1) {
          ctx.fillStyle = pal.wall;
          ctx.fillRect(x, y, this.tileW, this.tileH);
          ctx.fillStyle = pal.wallTop;
          ctx.fillRect(x + 2, y + 2, this.tileW - 4, this.tileH - 10);
          ctx.strokeStyle = "rgba(255,235,190,0.12)";
          ctx.strokeRect(x + 2.5, y + 2.5, this.tileW - 5, this.tileH - 11);
        } else {
          ctx.fillStyle = (r + c) % 2 === 0 ? pal.floor : pal.paper;
          ctx.fillRect(x, y, this.tileW, this.tileH);
          ctx.strokeStyle = "rgba(92,72,48,0.13)";
          ctx.strokeRect(x + 0.5, y + 0.5, this.tileW - 1, this.tileH - 1);
        }
      }
    }

    // 2. Move target indicator
    if (this.moveTarget && !this.paused) {
      const pulse = 8 + Math.sin(this.tick * 0.2) * 3;
      ctx.save();
      ctx.strokeStyle = pal.gold;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(this.moveTarget.x, this.moveTarget.y, pulse, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    // 3. Treasure chests
    for (const ch of this.chests) {
      ctx.save();
      ctx.translate(ch.x, ch.y);
      if (ch.opened) {
        ctx.fillStyle = "rgba(110,88,60,0.35)";
        ctx.fillRect(-13, -8, 26, 16);
        ctx.fillStyle = "#7a6650";
        ctx.font = "11px serif";
        ctx.textAlign = "center";
        ctx.fillText("已開啟", 0, 18);
      } else {
        // Golden glow
        const g = ctx.createRadialGradient(0, 0, 2, 0, 0, 22);
        g.addColorStop(0, "rgba(232,188,68,0.45)");
        g.addColorStop(1, "rgba(232,188,68,0)");
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(0, 0, 22, 0, Math.PI * 2);
        ctx.fill();

        // Lacquer chest box
        ctx.fillStyle = "#6c271c";
        ctx.fillRect(-14, -10, 28, 20);
        ctx.strokeStyle = "#e0b34c";
        ctx.lineWidth = 2;
        ctx.strokeRect(-14, -10, 28, 20);
        ctx.fillStyle = "#e0b34c";
        ctx.fillRect(-14, -2, 28, 3);
        ctx.fillRect(-3, -4, 6, 7);
        ctx.fillStyle = "#3a2416";
        ctx.font = "bold 11px serif";
        ctx.textAlign = "center";
        ctx.fillText("寶箱", 0, 22);
      }
      ctx.restore();
    }

    // 4. Patrolling enemy squads with facing vision cone
    for (const p of this.patrols) {
      if (!p.alive) continue;
      ctx.save();
      ctx.translate(p.x, p.y);

      // Facing vision cone (shows front so player can sneak behind!)
      ctx.fillStyle = p.isBoss ? "rgba(205,45,35,0.20)" : "rgba(180,68,42,0.16)";
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.arc(0, 0, 44, p.facing - 0.55, p.facing + 0.55);
      ctx.closePath();
      ctx.fill();

      // Shadow
      ctx.fillStyle = "rgba(0,0,0,0.22)";
      ctx.beginPath();
      ctx.ellipse(0, 12, p.isBoss ? 18 : 13, 6, 0, 0, Math.PI * 2);
      ctx.fill();

      // Enemy token
      const bob = Math.sin(this.tick * 0.14 + p.x) * 2.5;
      ctx.fillStyle = p.isBoss ? "#9e1c1c" : "#3a2b36";
      ctx.beginPath();
      ctx.arc(0, bob, p.isBoss ? 17 : 13, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = p.isBoss ? "#f5c555" : "#d96a48";
      ctx.lineWidth = p.isBoss ? 3 : 2;
      ctx.stroke();

      // Eyes pointing toward facing direction
      const ex = Math.cos(p.facing) * 6;
      const ey = Math.sin(p.facing) * 6 + bob;
      ctx.fillStyle = "#ffe57f";
      ctx.beginPath();
      ctx.arc(ex - 2, ey - 2, 2.3, 0, Math.PI * 2);
      ctx.arc(ex + 2, ey + 2, 2.3, 0, Math.PI * 2);
      ctx.fill();

      // Label
      ctx.fillStyle = p.isBoss ? "#9e1c1c" : "#2e221a";
      ctx.font = p.isBoss ? "bold 12px serif" : "11px serif";
      ctx.textAlign = "center";
      ctx.fillText(p.isBoss ? "【大將】" : "妖魔隊", 0, -21 + bob);
      ctx.restore();
    }

    // 5. Player Slime Party Lead
    ctx.save();
    ctx.translate(this.player.x, this.player.y);
    const bob = Math.sin(this.player.walkBob) * 3;
    ctx.fillStyle = "rgba(0,0,0,0.25)";
    ctx.beginPath();
    ctx.ellipse(0, 14, 15, 6, 0, 0, Math.PI * 2);
    ctx.fill();
    if (this.leadImg && this.leadImg.complete && this.leadImg.naturalWidth > 0) {
      ctx.imageSmoothingEnabled = false;
      ctx.drawImage(this.leadImg, -22, -24 + bob, 44, 44);
    } else {
      ctx.fillStyle = "#5db8ff";
      ctx.beginPath();
      ctx.arc(0, bob, 14, 0, Math.PI * 2);
      ctx.fill();
    }
    // Torch flame orbiting hand
    const fx = Math.cos(this.player.facing + 0.5) * 18;
    const fy = Math.sin(this.player.facing + 0.5) * 14 - 4 + bob;
    const isFev = this.isFever();
    const flR = 6 + Math.sin(this.tick * 0.35) * 1.8;
    ctx.fillStyle = isFev ? "#ff2e1f" : "#ff9d2e";
    ctx.beginPath();
    ctx.arc(fx, fy, flR, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "#fff4b8";
    ctx.beginPath();
    ctx.arc(fx, fy, flR * 0.45, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    // 6. Torchlight vignette overlay (brighter around player, crimson tint in Fever)
    const torchRadius = 170 + (this.torchLeft / Math.max(1, this.torchTotal)) * 120;
    const grad = ctx.createRadialGradient(this.player.x, this.player.y, 45, this.player.x, this.player.y, torchRadius);
    grad.addColorStop(0, this.isFever() ? "rgba(255,80,45,0.12)" : "rgba(255,215,120,0.06)");
    grad.addColorStop(0.65, "rgba(24,18,14,0.18)");
    grad.addColorStop(1, pal.fog);
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, W, H);

    // 7. Sparkles
    for (const s of this.sparkles) {
      ctx.fillStyle = s.color;
      ctx.globalAlpha = Math.max(0, s.life / s.maxLife);
      ctx.fillRect(s.x - 2, s.y - 2, 4, 4);
    }
    ctx.globalAlpha = 1;

    // 8. Top-right mini hint
    ctx.fillStyle = "rgba(32,22,16,0.72)";
    ctx.fillRect(10, 10, 295, 26);
    ctx.fillStyle = "#f7ead0";
    ctx.font = "12px serif";
    ctx.fillText("點擊地圖 / WASD 移動・從妖魔背後撞上可發動【奇襲先制】", 18, 27);

    // 9. Banner
    if (this.banner && this.banner.timer > 0) {
      ctx.save();
      ctx.globalAlpha = Math.min(1, this.banner.timer / 20);
      ctx.fillStyle = "rgba(24,16,12,0.86)";
      ctx.fillRect(W / 2 - 220, H / 2 - 30, 440, 56);
      ctx.strokeStyle = "#e0b34c";
      ctx.lineWidth = 2;
      ctx.strokeRect(W / 2 - 220, H / 2 - 30, 440, 56);
      ctx.fillStyle = "#fff3d4";
      ctx.font = "bold 20px serif";
      ctx.textAlign = "center";
      ctx.fillText(this.banner.text, W / 2, H / 2 + 6);
      ctx.restore();
    }
  }

  loop() {
    if (!this.running) return;
    this.update();
    this.render();
    this.rafId = requestAnimationFrame(() => this.loop());
  }
}
