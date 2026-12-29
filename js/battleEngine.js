// battleEngine.js — v0.2.0 俺屍2忠實回合制小隊戰鬥（v3原創無黑框魔物＋五大文明水墨戰場＋精簡銳利墨斬）
export class BattleEngine {
  constructor(canvas, gameData, onFinish) {
    this.canvas = canvas;
    this.ctx = canvas.getContext("2d");
    this.gameData = gameData;
    this.onFinish = onFinish;
    this.spriteCache = new Map();
    this.rafId = null;
    this.tick = 0;
    this.shakeMs = 0;
    this.hitStopFrames = 0;
    this.vfx = [];
    this.popups = [];
    this.petals = Array.from({ length: 22 }, () => ({
      x: Math.random() * 1120,
      y: Math.random() * 380,
      vx: -0.55 - Math.random() * 0.75,
      vy: 0.35 + Math.random() * 0.55,
      r: 2.5 + Math.random() * 3,
      rot: Math.random() * Math.PI * 2,
    }));
    this.state = null;
  }

  loadImage(src) {
    if (this.spriteCache.has(src)) return this.spriteCache.get(src);
    const img = new Image();
    img.src = src;
    this.spriteCache.set(src, img);
    return img;
  }

  getSlimeSheet(style, action) {
    const map = {
      idle: { path: "idle_breathe/idle_breathe_sheet_64.png", frames: 6 },
      attack: { path: "attack_lunge/attack_lunge_sheet_64.png", frames: 6 },
      skill: { path: "skill_cast/skill_cast_sheet_64.png", frames: 6 },
      hit: { path: "hit_recoil/hit_recoil_sheet_64.png", frames: 4 },
      victory: { path: "victory_hop/victory_hop_sheet_64.png", frames: 6 },
      dying: { path: "low_hp_dying/low_hp_dying_sheet_64.png", frames: 6 },
    };
    const info = map[action] || map.idle;
    const st = style === "style2" ? "style2" : "style1";
    const src = `assets/slime_v8_rig/${st}/actions/${info.path}`;
    return { img: this.loadImage(src), frames: info.frames, size: 64 };
  }

  getEnemySheet(enemyDef, action) {
    const animKey = action === "attack" ? "attack" : (action === "hit" ? "hit" : "idle_breathe");
    const anim = enemyDef.animations?.[animKey] || enemyDef.animations?.idle_breathe;
    const src = this.gameData.enemyBaseDir + anim.file;
    const size = anim?.size || enemyDef.size || (enemyDef.grid === "64x64" ? 64 : 48);
    return { img: this.loadImage(src), frames: anim.frames || 6, size };
  }

  startBattle({ party, dungeon, isBoss, shrineLevel, torchLeft }) {
    const allEnemies = this.gameData.enemies || [];
    const civKey = dungeon.civKey || "japan";
    const civBoss = allEnemies.find(e => e.civ === civKey && e.role === "boss")
      || allEnemies.find(e => e.role === "boss")
      || allEnemies[0];
    const civMinion = allEnemies.find(e => e.civ === civKey && e.role === "minion")
      || allEnemies.find(e => e.role === "minion")
      || civBoss;
    const altMinions = allEnemies.filter(e => e.role === "minion" && e !== civMinion);
    const secondMinion = altMinions.length ? altMinions[(dungeon.tier || 1) % altMinions.length] : civMinion;

    // 戰前戰利品轉盤（含熱火模式機率）
    const feverChance = 0.28 + (shrineLevel - 1) * 0.06;
    const isFever = Math.random() < feverChance;
    const mult = isFever ? 2 : 1;
    const baseGold = (85 + dungeon.tier * 45) * mult;
    const baseSoul = Math.round((68 + dungeon.tier * 36) * (1 + (shrineLevel - 1) * 0.15) * mult);
    const itemPool = ["回復丹（體力小補）", "櫻露香（健康回復）", "古卷殘頁（奉納+25）", "金箔護符（銀兩+40）"];
    const bonusItem = itemPool[Math.floor(Math.random() * itemPool.length)];

    const allies = party.slice(0, 4).map((m, idx) => {
      const pos = [
        { x: 265, y: 205 },
        { x: 185, y: 255 },
        { x: 310, y: 282 },
        { x: 225, y: 318 },
      ][idx];
      return {
        uid: m.id,
        member: m,
        name: m.name,
        hp: m.stats.hp ?? m.stats.maxHp,
        maxHp: m.stats.maxHp,
        mp: m.stats.mp ?? m.stats.maxMp,
        maxMp: m.stats.maxMp,
        atk: m.stats.atk,
        def: m.stats.def,
        mag: m.stats.mag,
        spd: m.stats.spd,
        row: m.row || "front",
        guarding: false,
        alive: true,
        x: pos.x,
        y: pos.y,
        action: "idle",
        actionTimer: 0,
      };
    });

    const hpScale = (1 + (dungeon.tier - 1) * 0.26) * (isFever ? 1.15 : 1);
    const atkScale = 1 + (dungeon.tier - 1) * 0.2;
    const enemySpecs = isBoss
      ? [
          { def: civBoss, isCaptain: true, x: 865, y: 228, hp: Math.round(135 * hpScale), atk: Math.round(24 * atkScale), spd: 32 },
          { def: civMinion, isCaptain: false, x: 750, y: 274, hp: Math.round(56 * hpScale), atk: Math.round(15 * atkScale), spd: 28 },
          { def: civMinion, isCaptain: false, x: 945, y: 298, hp: Math.round(56 * hpScale), atk: Math.round(15 * atkScale), spd: 26 },
        ]
      : [
          { def: civBoss, isCaptain: true, x: 865, y: 230, hp: Math.round(88 * hpScale), atk: Math.round(19 * atkScale), spd: 30 },
          { def: civMinion, isCaptain: false, x: 755, y: 276, hp: Math.round(48 * hpScale), atk: Math.round(14 * atkScale), spd: 27 },
          { def: secondMinion, isCaptain: false, x: 948, y: 296, hp: Math.round(48 * hpScale), atk: Math.round(14 * atkScale), spd: 25 },
        ];

    const enemies = enemySpecs.map((sp, idx) => ({
      uid: "e_" + idx,
      def: sp.def,
      name: sp.def.name,
      isCaptain: sp.isCaptain,
      hp: sp.hp,
      maxHp: sp.hp,
      atk: sp.atk,
      defStat: 8 + dungeon.tier * 2,
      spd: sp.spd,
      alive: true,
      x: sp.x,
      y: sp.y,
      action: "idle",
      actionTimer: 0,
    }));

    const queue = [
      ...allies.map(a => ({ side: "ally", uid: a.uid, spd: a.spd })),
      ...enemies.map(e => ({ side: "enemy", uid: e.uid, spd: e.spd })),
    ].sort((a, b) => b.spd - a.spd);

    this.state = {
      dungeon,
      civKey,
      isBoss,
      torchLeft: torchLeft ?? 6,
      isFever,
      rewards: { gold: baseGold, soulfire: baseSoul, bonusItem },
      allies,
      enemies,
      queue,
      turnIndex: 0,
      selectedEnemyUid: enemies[0].uid,
      phase: "roulette",
      finished: false,
      log: `遭遇 ${dungeon.name} 妖魔！擊破頭頂金冠的【大將】即刻全勝！`,
    };

    this.vfx = [];
    this.popups = [];
    this.renderRouletteUI();
    this.renderHUD();
    this.startLoop();
  }

  renderRouletteUI() {
    const ov = document.getElementById("roulette-overlay");
    const feverBanner = document.getElementById("roulette-fever-banner");
    const slotsEl = document.getElementById("roulette-slots");
    const r = this.state.rewards;

    ov.classList.remove("hidden");
    feverBanner.classList.toggle("hidden", !this.state.isFever);
    slotsEl.innerHTML = `
      <div class="roulette-slot"><span class="slot-seal">銀</span><span class="slot-val">+${r.gold} 兩</span></div>
      <div class="roulette-slot"><span class="slot-seal seal-soul">魂</span><span class="slot-val">+${r.soulfire} 奉納</span></div>
      <div class="roulette-slot"><span class="slot-seal seal-gold">寶</span><span class="slot-val">${r.bonusItem}</span></div>
    `;

    const pill = document.getElementById("battle-roulette-pill");
    pill.innerHTML = `
      <span class="roulette-badge">${this.state.isFever ? "熱火雙倍" : "轉盤鎖定"}</span>
      <span>銀兩 +${r.gold}・奉納 +${r.soulfire}・${r.bonusItem}</span>
    `;

    const startBtn = document.getElementById("btn-roulette-start");
    startBtn.onclick = () => {
      ov.classList.add("hidden");
      this.state.phase = "running";
      this.advanceTurn();
    };
  }

  getActiveActor() {
    if (!this.state) return null;
    const item = this.state.queue[this.state.turnIndex];
    if (!item) return null;
    if (item.side === "ally") return { side: "ally", unit: this.state.allies.find(a => a.uid === item.uid) };
    return { side: "enemy", unit: this.state.enemies.find(e => e.uid === item.uid) };
  }

  advanceTurn() {
    if (!this.state || this.state.finished) return;

    const captain = this.state.enemies.find(e => e.isCaptain);
    if (!captain || !captain.alive || this.state.enemies.every(e => !e.alive)) {
      this.finishBattle("victory");
      return;
    }
    if (this.state.allies.every(a => !a.alive)) {
      this.finishBattle("defeat");
      return;
    }

    let guard = 0;
    while (guard < this.state.queue.length + 2) {
      const actor = this.getActiveActor();
      if (actor && actor.unit && actor.unit.alive) break;
      this.state.turnIndex = (this.state.turnIndex + 1) % this.state.queue.length;
      guard++;
    }

    const active = this.getActiveActor();
    if (!active || !active.unit) return;

    if (active.side === "ally") {
      active.unit.guarding = false;
      this.state.phase = "player_input";
      const sel = this.state.enemies.find(e => e.uid === this.state.selectedEnemyUid && e.alive);
      if (!sel) {
        const firstAlive = this.state.enemies.find(e => e.alive);
        if (firstAlive) this.state.selectedEnemyUid = firstAlive.uid;
      }
      this.state.log = `輪到【${active.unit.name}】出招，請下達指令。`;
      this.renderHUD();
    } else {
      this.state.phase = "enemy_acting";
      this.renderHUD();
      setTimeout(() => this.runEnemyTurn(active.unit), 500);
    }
  }

  playerCommand(cmd) {
    if (!this.state || this.state.phase !== "player_input" || this.state.finished) return;
    const active = this.getActiveActor();
    if (!active || active.side !== "ally") return;
    const ally = active.unit;

    if (cmd === "flee") {
      this.state.log = "小隊施展煙遁撤回迷宮入口。";
      this.renderHUD();
      setTimeout(() => this.finishBattle("flee"), 420);
      return;
    }

    if (cmd === "guard") {
      ally.guarding = true;
      this.state.log = `${ally.name} 凝核架勢防禦，本輪所受傷害減半。`;
      this.spawnPopup(ally.x, ally.y - 36, "防禦", "#3b6e8c");
      this.finishStep();
      return;
    }

    const target = this.state.enemies.find(e => e.uid === this.state.selectedEnemyUid && e.alive)
      || this.state.enemies.find(e => e.alive);
    if (!target) return;

    if (cmd === "skill") {
      if (ally.mp < 6) {
        this.state.log = `${ally.name} 技力不足（需 6 MP）。`;
        this.renderHUD();
        return;
      }
      ally.mp -= 6;
      ally.action = "skill";
      ally.actionTimer = 26;
      const aliveEnemies = this.state.enemies.filter(e => e.alive);
      aliveEnemies.forEach(en => {
        const dmg = Math.max(10, Math.round(ally.mag * 0.92 - en.defStat * 0.35 + Math.random() * 7));
        this.applyDamageToEnemy(en, dmg, "ink_magic");
      });
      this.state.log = `${ally.name} 詠唱靈術，墨濤席捲敵陣！`;
      this.finishStep();
      return;
    }

    if (cmd === "ougi") {
      if (ally.mp < 12) {
        this.state.log = `${ally.name} 技力不足（需 12 MP）。`;
        this.renderHUD();
        return;
      }
      ally.mp -= 12;
      ally.action = "attack";
      ally.actionTimer = 30;
      const dmg = Math.max(22, Math.round((ally.atk * 1.48 + ally.mag * 0.55) - target.defStat * 0.4 + Math.random() * 9));
      this.applyDamageToEnemy(target, dmg, "ink_ougi");
      this.state.log = `${ally.name} 綻放家傳奧義【血脈一閃】，斬出 ${dmg} 傷害！`;
      this.finishStep();
      return;
    }

    // 一般進攻（精簡銳利水墨斬擊）
    ally.action = "attack";
    ally.actionTimer = 24;
    const rowBonus = ally.row === "front" ? 1.12 : 0.9;
    const dmg = Math.max(8, Math.round(ally.atk * rowBonus - target.defStat * 0.45 + Math.random() * 6));
    this.applyDamageToEnemy(target, dmg, "ink_slash");
    this.state.log = `${ally.name} 揮出銳墨一閃，對 ${target.isCaptain ? "【大將】" : ""}${target.name} 造成 ${dmg} 傷害！`;
    this.finishStep();
  }

  applyDamageToEnemy(enemy, dmg, vfxType) {
    enemy.hp = Math.max(0, enemy.hp - dmg);
    enemy.action = "hit";
    enemy.actionTimer = 18;
    if (enemy.hp <= 0) enemy.alive = false;
    this.hitStopFrames = vfxType === "ink_ougi" ? 3 : 2;
    this.shakeMs = vfxType === "ink_ougi" ? 140 : 85;
    this.spawnInkSlash(enemy.x, enemy.y, vfxType);
    this.spawnPopup(enemy.x, enemy.y - 44, `-${dmg}`, vfxType === "ink_ougi" ? "#b82c22" : "#231b15");
  }

  runEnemyTurn(enemy) {
    if (!this.state || this.state.finished || !enemy.alive) {
      this.finishStep();
      return;
    }
    const aliveAllies = this.state.allies.filter(a => a.alive);
    if (!aliveAllies.length) {
      this.finishBattle("defeat");
      return;
    }
    const front = aliveAllies.filter(a => a.row === "front");
    const pool = front.length && Math.random() < 0.72 ? front : aliveAllies;
    const target = pool[Math.floor(Math.random() * pool.length)];

    enemy.action = "attack";
    enemy.actionTimer = 24;
    let dmg = Math.max(4, Math.round(enemy.atk - target.def * 0.42 + Math.random() * 5));
    if (target.guarding) dmg = Math.max(2, Math.round(dmg * 0.48));
    target.hp = Math.max(0, target.hp - dmg);
    target.action = "hit";
    target.actionTimer = 18;
    if (target.hp <= 0) target.alive = false;
    this.shakeMs = 75;
    this.spawnInkSlash(target.x, target.y, "enemy_hit");
    this.spawnPopup(target.x, target.y - 36, `-${dmg}`, "#b82c22");
    this.state.log = `${enemy.name} 襲擊 ${target.name}，造成 ${dmg} 傷害！`;
    this.finishStep();
  }

  finishStep() {
    this.state.phase = "animating";
    this.renderHUD();
    this.state.turnIndex = (this.state.turnIndex + 1) % this.state.queue.length;
    setTimeout(() => this.advanceTurn(), 540);
  }

  finishBattle(result) {
    if (!this.state || this.state.finished) return;
    this.state.finished = true;
    this.state.phase = "done";

    for (const a of this.state.allies) {
      a.member.stats.hp = Math.max(1, a.hp);
      a.member.stats.mp = Math.max(0, a.mp);
      if (result === "victory" && a.alive) {
        a.action = "victory";
        a.actionTimer = 90;
      }
    }

    if (result === "victory") {
      this.state.log = `大將擊破！奪得轉盤戰利品：銀兩 +${this.state.rewards.gold}、奉納 +${this.state.rewards.soulfire}！`;
    } else if (result === "defeat") {
      this.state.log = "小隊力竭退回據點屋敷……";
    }
    this.renderHUD();

    setTimeout(() => {
      this.stopLoop();
      this.onFinish({
        result,
        rewards: result === "victory" ? this.state.rewards : null,
        isBoss: this.state.isBoss,
      });
    }, 900);
  }

  // ── 精簡銳利水墨斬擊（緊湊集中於目標周圍 ~95–120px，俐落一閃） ──
  spawnInkSlash(x, y, style) {
    const isOugi = style === "ink_ougi";
    const isMagic = style === "ink_magic";
    const count = isOugi ? 10 : 7;
    const droplets = [];
    for (let i = 0; i < count; i++) {
      const ang = -Math.PI * 0.78 + Math.random() * Math.PI * 0.95;
      const dist = 28 + Math.random() * (isOugi ? 42 : 30);
      droplets.push({
        dx: Math.cos(ang) * dist,
        dy: Math.sin(ang) * dist,
        r: 1.5 + Math.random() * 2.4,
        color: i % 3 === 0 ? (isMagic ? "#4b8ec9" : "#b82c22") : "#1a1412",
      });
    }
    const petals = [];
    const pCount = isOugi ? 5 : 3;
    for (let i = 0; i < pCount; i++) {
      const ang = Math.random() * Math.PI * 2;
      const dist = 22 + Math.random() * 34;
      petals.push({
        dx: Math.cos(ang) * dist,
        dy: Math.sin(ang) * dist - 6,
        rot: Math.random() * Math.PI,
      });
    }
    this.vfx.push({
      x,
      y,
      style,
      age: 0,
      maxAge: isOugi ? 20 : 16,
      angle: style === "enemy_hit" ? 0.55 : -0.62,
      span: isOugi ? 58 : 46, // 總跨距約 92–116px，俐落集中不蓋滿戰場
      droplets,
      petals,
    });
  }

  spawnPopup(x, y, text, color) {
    this.popups.push({ x, y, text, color, age: 0, maxAge: 34 });
  }

  renderHUD() {
    if (!this.state) return;

    // 1. 行動軌（木札排隊）
    const strip = document.getElementById("battle-turn-strip");
    const active = this.getActiveActor();
    strip.innerHTML = `<span class="strip-label">行動順</span>` + this.state.queue.map(q => {
      const u = q.side === "ally"
        ? this.state.allies.find(a => a.uid === q.uid)
        : this.state.enemies.find(e => e.uid === q.uid);
      if (!u || !u.alive) return "";
      const isCur = active && active.unit && active.unit.uid === u.uid;
      return `<span class="turn-chip ${q.side === "enemy" ? "chip-enemy" : "chip-ally"} ${isCur ? "chip-active" : ""}">${u.name}</span>`;
    }).join("");

    // 火把顯示
    const torchPill = document.getElementById("battle-torch-pill");
    if (torchPill) {
      const left = Math.max(0, this.state.torchLeft || 0);
      torchPill.innerHTML = `<span class="torch-mini-label">火把</span>` +
        Array.from({ length: 8 }, (_, i) => `<i class="torch-pip ${i < left ? "lit" : ""}"></i>`).join("");
    }

    // 2. 底部《俺屍2》經典橫向小隊列
    const partyEl = document.getElementById("battle-party-cards");
    partyEl.innerHTML = this.state.allies.map(a => {
      const isCur = active && active.side === "ally" && active.unit?.uid === a.uid;
      const hpPct = Math.round((a.hp / a.maxHp) * 100);
      const mpPct = Math.round((a.mp / a.maxMp) * 100);
      const remain = Math.max(0, (a.member.lifespanMonths || 20) - (a.member.ageMonths || 1));
      const imgSrc = `assets/slime_v8_rig/${a.member.style}/views/front_34/composed_256.png`;
      return `
        <div class="bp-card ${isCur ? "bp-active" : ""} ${!a.alive ? "bp-dead" : ""}">
          <div class="bp-avatar-box">
            <img src="${imgSrc}" alt="${a.name}" class="pixel-img" />
            <span class="bp-gen-tag">${a.member.generation}代</span>
          </div>
          <div class="bp-info">
            <div class="bp-head">
              <strong>${a.name}</strong>
              <span class="bp-row-tag">${a.row === "front" ? "前陣" : "後陣"}</span>
            </div>
            <div class="bp-bar-row">
              <span class="bp-bar-k">體</span>
              <div class="bp-bar"><i style="width:${hpPct}%;background:#b82c22"></i></div>
              <span class="bp-bar-n">${a.hp}</span>
            </div>
            <div class="bp-bar-row">
              <span class="bp-bar-k">技</span>
              <div class="bp-bar"><i style="width:${mpPct}%;background:#2b5c8a"></i></div>
              <span class="bp-bar-n">${a.mp}</span>
            </div>
            <div class="bp-life-note">殘壽 ${remain} 月</div>
          </div>
        </div>
      `;
    }).join("");

    // 3. 敵人鎖定木札
    const targetRow = document.getElementById("battle-target-row");
    targetRow.innerHTML = this.state.enemies.filter(e => e.alive).map(e => `
      <button class="target-btn ${this.state.selectedEnemyUid === e.uid ? "selected" : ""}" data-euid="${e.uid}">
        ${e.isCaptain ? '<span class="cap-stamp">大將</span>' : ""} ${e.name} (${e.hp}/${e.maxHp})
      </button>
    `).join("");
    targetRow.querySelectorAll(".target-btn").forEach(btn => {
      btn.onclick = () => {
        this.state.selectedEnemyUid = btn.dataset.euid;
        this.renderHUD();
      };
    });

    // 4. 戰報與指令開關
    document.getElementById("battle-log-line").textContent = this.state.log;
    const canAct = this.state.phase === "player_input" && !this.state.finished;
    ["cmd-attack", "cmd-skill", "cmd-guard", "cmd-ougi", "cmd-flee"].forEach(id => {
      const b = document.getElementById(id);
      if (b) b.disabled = !canAct;
    });
  }

  startLoop() {
    this.stopLoop();
    const loop = () => {
      if (this.hitStopFrames > 0) {
        this.hitStopFrames--;
      } else {
        this.tick++;
      }
      this.renderCanvas();
      this.rafId = requestAnimationFrame(loop);
    };
    this.rafId = requestAnimationFrame(loop);
  }

  stopLoop() {
    if (this.rafId) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
  }

  // ── 五大文明水墨＆琳派金箔戰場背景 ──
  drawCulturalBackdrop(ctx, W, H, civKey) {
    const themes = {
      china: {
        skyTop: "#1f2e33", skyMid: "#436062", skyBot: "#d9cdb2",
        groundTop: "#dfd1b4", groundBot: "#c7b28e",
        sun: "#f2d896", sunGlow: "rgba(242,216,150,0.22)",
        mountain: "#2e4648", accent: "#c89b3c",
      },
      japan: {
        skyTop: "#231d29", skyMid: "#4b3847", skyBot: "#e3cdb0",
        groundTop: "#e6d5b8", groundBot: "#ccb58e",
        sun: "#f5df9c", sunGlow: "rgba(245,223,156,0.26)",
        mountain: "#352836", accent: "#b82c22",
      },
      greece: {
        skyTop: "#244363", skyMid: "#4d7da3", skyBot: "#e8dfc7",
        groundTop: "#e8dec6", groundBot: "#cfc0a1",
        sun: "#fff0b8", sunGlow: "rgba(255,240,184,0.28)",
        mountain: "#395c7a", accent: "#d4a64a",
      },
      norse: {
        skyTop: "#152236", skyMid: "#2c4966", skyBot: "#cfd9de",
        groundTop: "#d7dfe3", groundBot: "#b3c0c9",
        sun: "#bfefff", sunGlow: "rgba(155,232,255,0.22)",
        mountain: "#22384f", accent: "#6eb6d9",
      },
      egypt: {
        skyTop: "#1a2342", skyMid: "#443c5e", skyBot: "#e0c28e",
        groundTop: "#e2c796", groundBot: "#c4a068",
        sun: "#ffd86b", sunGlow: "rgba(255,216,107,0.3)",
        mountain: "#3b324a", accent: "#c89b3c",
      },
    };
    const th = themes[civKey] || themes.japan;

    // 天空水墨漸層
    const sky = ctx.createLinearGradient(0, 0, 0, H * 0.44);
    sky.addColorStop(0, th.skyTop);
    sky.addColorStop(0.65, th.skyMid);
    sky.addColorStop(1, th.skyBot);
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, W, H * 0.45);

    // 琳派金箔雲霞（水平扁雲帶）
    ctx.fillStyle = "rgba(200, 155, 60, 0.16)";
    ctx.beginPath(); ctx.ellipse(260, 56, 170, 18, 0, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.ellipse(790, 46, 210, 20, 0, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.ellipse(540, 92, 145, 13, 0, 0, Math.PI * 2); ctx.fill();

    // 滿月／日輪
    const sunX = civKey === "greece" ? 560 : 760;
    const sunY = 76;
    const g = ctx.createRadialGradient(sunX, sunY, 10, sunX, sunY, 96);
    g.addColorStop(0, th.sun);
    g.addColorStop(0.45, th.sunGlow);
    g.addColorStop(1, "rgba(0,0,0,0)");
    ctx.fillStyle = g;
    ctx.fillRect(sunX - 110, 0, 220, 180);
    ctx.fillStyle = th.sun;
    ctx.beginPath(); ctx.arc(sunX, sunY, 26, 0, Math.PI * 2); ctx.fill();

    // 遠山墨影
    ctx.fillStyle = th.mountain;
    ctx.globalAlpha = 0.65;
    ctx.beginPath();
    ctx.moveTo(0, H * 0.44);
    ctx.quadraticCurveTo(180, 92, 370, H * 0.44);
    ctx.quadraticCurveTo(560, 74, 780, H * 0.44);
    ctx.quadraticCurveTo(960, 102, W, H * 0.44);
    ctx.closePath();
    ctx.fill();
    ctx.globalAlpha = 1;

    // 文化代表建築剪影
    if (civKey === "japan") {
      // 朱紅鳥居＋垂櫻
      ctx.fillStyle = "rgba(184, 44, 34, 0.72)";
      ctx.fillRect(468, 104, 10, 66);
      ctx.fillRect(536, 104, 10, 66);
      ctx.fillRect(452, 98, 110, 9);
      ctx.fillRect(462, 118, 90, 6);
    } else if (civKey === "china") {
      // 飛簷亭閣剪影
      ctx.fillStyle = "rgba(32, 48, 48, 0.75)";
      ctx.beginPath();
      ctx.moveTo(455, 118); ctx.lineTo(510, 94); ctx.lineTo(565, 118); ctx.closePath(); ctx.fill();
      ctx.fillRect(474, 118, 8, 52); ctx.fillRect(538, 118, 8, 52);
    } else if (civKey === "greece") {
      // 大理石神殿立柱
      ctx.fillStyle = "rgba(235, 226, 206, 0.55)";
      for (let i = 0; i < 4; i++) ctx.fillRect(445 + i * 32, 106, 11, 64);
      ctx.fillRect(435, 98, 128, 9);
    } else if (civKey === "norse") {
      // 盧恩巨石陣
      ctx.fillStyle = "rgba(34, 56, 79, 0.85)";
      ctx.beginPath();
      ctx.moveTo(488, 170); ctx.lineTo(498, 94); ctx.lineTo(526, 100); ctx.lineTo(534, 170); ctx.closePath(); ctx.fill();
      ctx.strokeStyle = "rgba(155, 232, 255, 0.75)";
      ctx.lineWidth = 2;
      ctx.beginPath(); ctx.moveTo(511, 112); ctx.lineTo(511, 148); ctx.moveTo(511, 124); ctx.lineTo(522, 117); ctx.stroke();
    } else if (civKey === "egypt") {
      // 雙金字塔剪影
      ctx.fillStyle = "rgba(74, 58, 54, 0.72)";
      ctx.beginPath(); ctx.moveTo(390, 170); ctx.lineTo(475, 92); ctx.lineTo(560, 170); ctx.closePath(); ctx.fill();
      ctx.beginPath(); ctx.moveTo(510, 170); ctx.lineTo(585, 112); ctx.lineTo(660, 170); ctx.closePath(); ctx.fill();
    }

    // 和紙戰場地面
    const ground = ctx.createLinearGradient(0, H * 0.43, 0, H);
    ground.addColorStop(0, th.groundTop);
    ground.addColorStop(1, th.groundBot);
    ctx.fillStyle = ground;
    ctx.fillRect(0, H * 0.43, W, H * 0.57);

    // 淡金同心圓戰陣紋（致敬《俺屍2》戰場紋飾）
    ctx.strokeStyle = "rgba(168, 126, 52, 0.32)";
    ctx.lineWidth = 1.6;
    ctx.beginPath(); ctx.ellipse(W * 0.5, H * 0.72, 390, 92, 0, 0, Math.PI * 2); ctx.stroke();
    ctx.beginPath(); ctx.ellipse(W * 0.5, H * 0.72, 210, 50, 0, 0, Math.PI * 2); ctx.stroke();

    // 頂部兩側微垂墨櫻枝條（保留繪卷氛圍）
    ctx.fillStyle = "#2b1f1c";
    ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(135, 34); ctx.lineTo(125, 42); ctx.lineTo(0, 18); ctx.closePath(); ctx.fill();
    ctx.beginPath(); ctx.moveTo(W, 0); ctx.lineTo(W - 135, 34); ctx.lineTo(W - 125, 42); ctx.lineTo(W, 18); ctx.closePath(); ctx.fill();
  }

  renderCanvas() {
    const ctx = this.ctx;
    const W = this.canvas.width;
    const H = this.canvas.height;
    ctx.save();
    ctx.imageSmoothingEnabled = false;

    if (this.shakeMs > 0) {
      this.shakeMs = Math.max(0, this.shakeMs - 16);
      ctx.translate((Math.random() - 0.5) * 7, (Math.random() - 0.5) * 5);
    }

    const civKey = this.state?.civKey || "japan";
    this.drawCulturalBackdrop(ctx, W, H, civKey);

    if (this.state) {
      // 1. 敵方魔物（v3 原創無黑框像素色塊，全數朝左）
      for (const e of this.state.enemies) {
        if (!e.alive) continue;
        if (e.actionTimer > 0) {
          e.actionTimer--;
          if (e.actionTimer === 0) e.action = "idle";
        }
        const sheet = this.getEnemySheet(e.def, e.action);
        const frame = Math.floor(this.tick / 7) % sheet.frames;
        // 整數倍放大（2x）：64->128，48->96，像素邊緣如刀削般清晰
        const drawSize = sheet.size * 2;
        const bobY = Math.sin(this.tick * 0.08 + e.x) * 1.5;

        // 目標鎖定朱紅陣圈
        if (this.state.selectedEnemyUid === e.uid) {
          ctx.strokeStyle = "#b82c22";
          ctx.lineWidth = 2.5;
          ctx.beginPath();
          ctx.ellipse(e.x, e.y + drawSize * 0.38, drawSize * 0.36, 13, 0, 0, Math.PI * 2);
          ctx.stroke();
        }

        if (sheet.img.complete && sheet.img.naturalWidth > 0) {
          ctx.drawImage(
            sheet.img,
            frame * sheet.size, 0, sheet.size, sheet.size,
            Math.round(e.x - drawSize / 2),
            Math.round(e.y - drawSize / 2 + bobY),
            drawSize,
            drawSize
          );
        }

        // 大將朱金印與墨線血條
        const barW = e.isCaptain ? 92 : 68;
        const bx = Math.round(e.x - barW / 2);
        const by = Math.round(e.y - drawSize / 2 - 12);
        if (e.isCaptain) {
          ctx.fillStyle = "#b82c22";
          ctx.fillRect(e.x - 24, by - 20, 48, 16);
          ctx.strokeStyle = "#e8bc54";
          ctx.lineWidth = 1.2;
          ctx.strokeRect(e.x - 24, by - 20, 48, 16);
          ctx.fillStyle = "#f9f1df";
          ctx.font = "bold 11px 'Noto Serif CJK TC', serif";
          ctx.textAlign = "center";
          ctx.fillText("大將", e.x, by - 8);
        }
        ctx.fillStyle = "rgba(35, 27, 21, 0.8)";
        ctx.fillRect(bx, by, barW, 7);
        ctx.fillStyle = e.isCaptain ? "#c83228" : "#b86b35";
        ctx.fillRect(bx + 1, by + 1, Math.round((barW - 2) * (e.hp / e.maxHp)), 5);
      }

      // 2. 我方史萊姆小隊（v8 雙風格，左側朝右）
      for (const a of this.state.allies) {
        if (!a.alive) continue;
        if (a.actionTimer > 0) {
          a.actionTimer--;
          if (a.actionTimer === 0) a.action = "idle";
        }
        const act = a.hp < a.maxHp * 0.25 && a.action === "idle" ? "dying" : a.action;
        const sheet = this.getSlimeSheet(a.member.style, act);
        const frame = Math.floor(this.tick / 7) % sheet.frames;
        const drawSize = 96;

        // 血脈 DNA 淡色靈紋
        ctx.fillStyle = a.member.colors?.body || "#6EC6FF";
        ctx.globalAlpha = 0.25;
        ctx.beginPath();
        ctx.ellipse(a.x, a.y + 32, 34, 10, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.globalAlpha = 1;

        if (sheet.img.complete && sheet.img.naturalWidth > 0) {
          ctx.drawImage(
            sheet.img,
            frame * 64, 0, 64, 64,
            Math.round(a.x - drawSize / 2),
            Math.round(a.y - drawSize / 2),
            drawSize,
            drawSize
          );
        }

        // 名字木札
        ctx.fillStyle = "rgba(35, 27, 21, 0.82)";
        ctx.fillRect(a.x - 30, a.y + 38, 60, 16);
        ctx.strokeStyle = "rgba(200, 155, 60, 0.65)";
        ctx.lineWidth = 1;
        ctx.strokeRect(a.x - 30, a.y + 38, 60, 16);
        ctx.fillStyle = "#f5ece0";
        ctx.font = "bold 11px 'Noto Serif CJK TC', serif";
        ctx.textAlign = "center";
        ctx.fillText(a.name, a.x, a.y + 50);
      }
    }

    // 3. 精簡銳利水墨斬擊（收束集中、筆鋒如刀）
    for (let i = this.vfx.length - 1; i >= 0; i--) {
      const fx = this.vfx[i];
      fx.age++;
      const t = fx.age / fx.maxAge;
      const ease = 1 - Math.pow(1 - Math.min(1, t * 1.45), 3);
      const alpha = t < 0.25 ? 1 : Math.max(0, 1 - (t - 0.25) / 0.75);

      ctx.save();
      ctx.translate(fx.x, fx.y);
      ctx.rotate(fx.angle);
      ctx.globalAlpha = alpha;

      const s = fx.span * (0.75 + 0.35 * ease);
      const thick = (fx.style === "ink_ougi" ? 13 : 9.5) * (1 - t * 0.55);

      // 主濃墨月牙刀鋒（漸細尖尾）
      ctx.fillStyle = "#161114";
      ctx.beginPath();
      ctx.moveTo(-s, 14);
      ctx.quadraticCurveTo(0, -18 - thick, s, 8);
      ctx.quadraticCurveTo(4, -18 + thick * 0.7, -s, 14);
      ctx.closePath();
      ctx.fill();

      // 內側乾筆飛白絲紋（銳利宣紙白）
      ctx.strokeStyle = "rgba(248, 240, 224, 0.9)";
      ctx.lineWidth = 2.0 * (1 - t * 0.5);
      ctx.beginPath();
      ctx.moveTo(-s * 0.76, 8);
      ctx.quadraticCurveTo(0, -14 - thick * 0.2, s * 0.78, 4);
      ctx.stroke();

      // 朱紅／金箔銳邊殘光
      ctx.strokeStyle = fx.style === "ink_magic" ? "#4b9ee0" : (fx.style === "ink_ougi" ? "#e0b34c" : "#c83228");
      ctx.lineWidth = 2.2 * (1 - t * 0.6);
      ctx.beginPath();
      ctx.moveTo(-s * 0.85, 11);
      ctx.quadraticCurveTo(2, -16 - thick * 0.65, s * 0.92, 6);
      ctx.stroke();

      // 命中瞬間極短留白星芒
      if (fx.age <= 3) {
        ctx.fillStyle = "rgba(255, 250, 235, 0.92)";
        ctx.beginPath();
        ctx.moveTo(-16, 0); ctx.lineTo(0, -4); ctx.lineTo(16, 0); ctx.lineTo(0, 4);
        ctx.closePath(); ctx.fill();
      }
      ctx.restore();

      // 緊湊墨滴與幾片落櫻
      ctx.save();
      ctx.globalAlpha = alpha;
      for (const d of fx.droplets) {
        ctx.fillStyle = d.color;
        ctx.beginPath();
        ctx.arc(fx.x + d.dx * ease, fx.y + d.dy * ease, d.r * (1 - t * 0.55), 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.fillStyle = "#d95b6a";
      for (const p of fx.petals) {
        ctx.save();
        ctx.translate(fx.x + p.dx * ease, fx.y + p.dy * ease + t * 8);
        ctx.rotate(p.rot + t * 2);
        ctx.beginPath();
        ctx.ellipse(0, 0, 3.6, 1.8, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }
      ctx.restore();

      if (fx.age >= fx.maxAge) this.vfx.splice(i, 1);
    }

    // 4. 飄落枯櫻瓣／雪花
    ctx.fillStyle = civKey === "norse" ? "rgba(235, 248, 255, 0.78)" : "rgba(232, 167, 180, 0.68)";
    for (const p of this.petals) {
      p.x += p.vx;
      p.y += p.vy;
      p.rot += 0.025;
      if (p.x < -10) p.x = W + 10;
      if (p.y > H + 10) p.y = -10;
      ctx.save();
      ctx.translate(p.x, p.y);
      ctx.rotate(p.rot);
      ctx.beginPath();
      ctx.ellipse(0, 0, p.r, p.r * 0.48, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    // 5. 傷害數字（毛筆明朝感）
    for (let i = this.popups.length - 1; i >= 0; i--) {
      const pop = this.popups[i];
      pop.age++;
      pop.y -= 0.75;
      ctx.save();
      ctx.globalAlpha = Math.max(0, 1 - pop.age / pop.maxAge);
      ctx.font = "900 22px 'Noto Serif CJK TC', serif";
      ctx.textAlign = "center";
      ctx.lineWidth = 4;
      ctx.strokeStyle = "#f5ecd8";
      ctx.strokeText(pop.text, pop.x, pop.y);
      ctx.fillStyle = pop.color;
      ctx.fillText(pop.text, pop.x, pop.y);
      ctx.restore();
      if (pop.age >= pop.maxAge) this.popups.splice(i, 1);
    }

    ctx.restore();
  }
}
