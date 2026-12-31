// keyboardNav.js — v0.4.0 電腦全鍵盤無滑鼠統一導覽與動態鍵帽提示條

export class KeyboardNavigator {
  constructor(hooks = {}) {
    this.hooks = hooks; // { onDungeonKey, onBattleKey, onInventoryTabSwitch, onEscape }
    this.focusedEl = null;
    this.hintBar = null;
    this._boundKeyDown = (e) => this.handleKeyDown(e);
  }

  init() {
    this.hintBar = document.getElementById("kb-hint-bar");
    window.addEventListener("keydown", this._boundKeyDown);
    this.updateHints();
  }

  getActiveModal() {
    const modals = Array.from(document.querySelectorAll(".modal:not(.hidden)"));
    return modals.length ? modals[modals.length - 1] : null;
  }

  getActiveScreen() {
    return document.querySelector(".screen.active");
  }

  getActiveContainer() {
    const cutscene = document.querySelector(".cutscene-overlay:not(.hidden), .fusion-mist-overlay:not(.hidden)");
    if (cutscene) return cutscene;
    const roulette = document.getElementById("roulette-overlay");
    if (roulette && !roulette.classList.contains("hidden")) return roulette;
    return this.getActiveModal() || this.getActiveScreen() || document.body;
  }

  getFocusables(container) {
    if (!container) return [];
    const selector = 'button:not([disabled]):not(.hidden), [data-kb-item="true"]:not(.hidden), input:not([disabled]):not([type="hidden"])';
    const list = Array.from(container.querySelectorAll(selector));
    return list.filter(el => {
      if (el.offsetParent === null) return false;
      const rect = el.getBoundingClientRect();
      return rect.width > 4 && rect.height > 4;
    });
  }

  setFocus(el) {
    if (this.focusedEl) this.focusedEl.classList.remove("kb-focus");
    this.focusedEl = el || null;
    if (this.focusedEl) {
      this.focusedEl.classList.add("kb-focus");
      try {
        this.focusedEl.scrollIntoView({ block: "nearest", inline: "nearest", behavior: "smooth" });
      } catch (_) {}
    }
  }

  focusFirstInActive() {
    const container = this.getActiveContainer();
    const list = this.getFocusables(container);
    if (list.length) this.setFocus(list[0]);
    this.updateHints();
  }

  moveFocus(dir) {
    const container = this.getActiveContainer();
    const list = this.getFocusables(container);
    if (!list.length) return;
    if (!this.focusedEl || !list.includes(this.focusedEl)) {
      this.setFocus(list[0]);
      return;
    }
    const idx = list.indexOf(this.focusedEl);
    if (dir === "next" || dir === "right" || dir === "down") {
      const step = (dir === "down" && list.length > 6) ? 1 : 1;
      this.setFocus(list[(idx + step) % list.length]);
    } else if (dir === "prev" || dir === "left" || dir === "up") {
      this.setFocus(list[(idx - 1 + list.length) % list.length]);
    }
  }

  updateHints() {
    if (!this.hintBar) return;
    const modal = this.getActiveModal();
    const screen = this.getActiveScreen();
    const sid = screen?.id || "";

    let items = [];
    if (modal) {
      if (modal.id === "modal-equip-ougi") {
        items = [
          ["↑↓ / WS", "選擇道具"],
          ["Q / E", "切換分類頁籤"],
          ["Tab", "切換目標族人"],
          ["Enter / Z", "裝備・使用・傳授"],
          ["Esc / X", "關閉行囊"],
        ];
        if (modal.querySelector("#equip-ougi-body .cg-book")) {
          items = [
            ["↑↓ / WS", "選擇道具"],
            ["Q / E", "切換分類頁籤"],
            ["Enter / Z", "確認選擇"],
            ["Esc / X", "關閉行囊"],
          ];
        }
      } else if (modal.id === "modal-victory") {
        items = [
          ["Enter / Space / Z", "繼續探索"],
          ["Esc", "關閉結算"],
        ];
      } else {
        items = [
          ["↑↓←→ / WASD", "移動焦點"],
          ["Enter / Z", "確認執行"],
          ["Esc / X", "關閉視窗"],
        ];
      }
    } else if (sid === "screen-dungeon") {
      items = [
        ["WASD / 方向鍵", "迷宮移動"],
        ["E / Enter", "開寶箱・走捷徑・迎戰"],
        ["1", "時光回溯之笛"],
        ["2", "熱狂火炬"],
        ["I", "開啟一族行囊"],
        ["Esc", "安全撤回屋敷"],
      ];
    } else if (sid === "screen-battle") {
      items = [
        ["↑↓←→ / WASD", "選擇進言或指令"],
        ["Q / E", "切換鎖定目標"],
        ["Enter / Space / Z", "確認"],
        ["Esc / X", "取消・返回"],
        ["1~8", "指令快捷鍵"],
        ["R", "否決進言（需確認）"],
      ];
    } else if (sid === "screen-hub") {
      items = [
        ["↑↓←→ / WASD", "選擇據點指令"],
        ["Enter / Z", "確認進入"],
        ["I", "開啟雙欄行囊"],
        ["T", "據點振興＆特注武具"],
      ];
    } else {
      items = [
        ["↑↓←→ / WASD", "移動焦點"],
        ["Enter / Space / Z", "確認"],
        ["Esc / X", "返回"],
      ];
    }

    this.hintBar.innerHTML = items
      .map(([k, label]) => `<span class="kb-hint-item"><kbd>${k}</kbd><span>${label}</span></span>`)
      .join("");
  }

  handleKeyDown(e) {
    const tag = (e.target?.tagName || "").toLowerCase();
    const isInput = tag === "input" || tag === "textarea" || tag === "select";
    if (isInput) {
      if (e.key === "Escape") {
        e.target.blur();
      } else if (e.key === "Enter" && e.target.id === "input-clan-name") {
        document.getElementById("btn-confirm-clan")?.click();
      }
      return;
    }

    const k = e.key.toLowerCase();
    const modal = this.getActiveModal();
    const screen = this.getActiveScreen();
    const sid = screen?.id || "";

    // 過場動畫點擊略過
    const cutscene = document.querySelector(".cutscene-overlay:not(.hidden), .fusion-mist-overlay:not(.hidden)");
    if (cutscene && (k === "enter" || k === " " || k === "z" || k === "escape")) {
      e.preventDefault();
      cutscene.click();
      return;
    }

    // 戰前轉盤覆蓋層
    const roulette = document.getElementById("roulette-overlay");
    if (roulette && !roulette.classList.contains("hidden")) {
      if (k === "enter" || k === " " || k === "z") {
        e.preventDefault();
        document.getElementById("btn-roulette-start")?.click();
      }
      return;
    }

    // 神殿交神模式（無彈窗時讓方向鍵與 Q/E 交給神獸縮圖格與文化分頁處理）
    if (sid === "screen-fusion" && !modal) {
      if (["arrowup", "arrowdown", "arrowleft", "arrowright", "q", "e", "[", "]"].includes(k)) return;
    }
    // 迷宮探索模式（無彈窗時讓 WASD/方向鍵交給 DungeonWalker，並處理快捷鍵）
    if (sid === "screen-dungeon" && !modal) {
      if (["w", "a", "s", "d", "arrowup", "arrowdown", "arrowleft", "arrowright"].includes(k)) {
        return; // 留給 DungeonWalker 移動
      }
      if (this.hooks.onDungeonKey?.(k, e)) {
        e.preventDefault();
        return;
      }
    }

    // 戰鬥畫面快捷鍵（無彈窗時）
    if (sid === "screen-battle" && !modal) {
      if (this.hooks.onBattleKey?.(k, e)) {
        e.preventDefault();
        return;
      }
    }

    // 屋敷快捷鍵（無彈窗時）
    if (sid === "screen-hub" && !modal) {
      if (k === "m") { document.getElementById("btn-dungeon-spell")?.click(); e.preventDefault(); return; }
      if (k === "i") { e.preventDefault(); document.getElementById("btn-open-equip")?.click(); return; }
      if (k === "t") { e.preventDefault(); document.getElementById("btn-act-town")?.click(); return; }
    }

    // 雙欄行囊分頁與目標族人切換
    if (modal && modal.id === "modal-equip-ougi") {
      if (k === "q" || k === "e") {
        e.preventDefault();
        this.hooks.onInventoryTabSwitch?.(k === "e" ? 1 : -1);
        return;
      }
      if (k === "tab") {
        e.preventDefault();
        this.hooks.onInventoryMemberSwitch?.(e.shiftKey ? -1 : 1);
        return;
      }
    }

    // 通用返回 / 關閉 Modal
    if (k === "escape" || k === "x") {
      e.preventDefault();
      if (modal) {
        const closeBtn = modal.querySelector('[id$="-close"], .btn-modal-close');
        if (closeBtn) closeBtn.click();
        else modal.classList.add("hidden");
        this.updateHints();
        return;
      }
      this.hooks.onEscape?.(sid);
      return;
    }

    // 通用方向移動焦點
    if (k === "arrowdown" || k === "s") { e.preventDefault(); this.moveFocus("down"); return; }
    if (k === "arrowup" || k === "w") { e.preventDefault(); this.moveFocus("up"); return; }
    if (k === "arrowright" || k === "d") { e.preventDefault(); this.moveFocus("right"); return; }
    if (k === "arrowleft" || k === "a") { e.preventDefault(); this.moveFocus("left"); return; }

    // 通用確認觸發
    if (k === "enter" || k === " " || k === "z") {
      e.preventDefault();
      if (sid === "screen-prologue" && !modal && document.getElementById("prologue-create-view")?.classList.contains("hidden")) {
        document.getElementById("btn-prologue-next")?.click();
        return;
      }
      if (this.focusedEl && document.body.contains(this.focusedEl) && !this.focusedEl.disabled &&
          this.getActiveContainer().contains(this.focusedEl) && this.focusedEl.getClientRects().length > 0 &&
          !this.focusedEl.closest(".hidden")) {
        this.focusedEl.click();
      } else {
        this.focusFirstInActive();
        if (this.focusedEl) this.focusedEl.click();
      }
    }
  }
}
