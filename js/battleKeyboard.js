// Battle controls: arrows select commands; Q/E change targets.
const $ = id => document.getElementById(id);
const open = el => !!el && !el.classList.contains("hidden");
const visible = el => !!el && !el.disabled && el.getClientRects().length > 0 &&
  getComputedStyle(el).visibility !== "hidden" && !el.closest(".hidden");

export function initBattleKeyboard({ getBattle, nav, isStory }) {
  let context = null;
  let index = 0;
  let keyboardUsed = false;
  let lastBattle = null;

  const setFocus = el => {
    document.querySelectorAll(".kb-focus").forEach(n => n.classList.remove("kb-focus"));
    if (nav) nav.focusedEl = el || null;
    if (el && keyboardUsed) {
      el.classList.add("kb-focus");
      el.scrollIntoView({ block: "nearest", inline: "nearest", behavior: "auto" });
    }
  };

  function current() {
    const b = getBattle();
    const s = b?.state;
    if (!b || !s) return null;
    if (open($("modal-class-unlock")) || open($("modal-class-guide"))) return null;
    const confirm = $("modal-confirm");
    if (open(confirm) && confirm.dataset.battleReject === "true") {
      return { key: "confirm", items: [$("btn-confirm-cancel"), $("btn-confirm-ok")], kind: "confirm" };
    }
    const victory = $("modal-victory");
    if (open(victory)) {
      const close = $("btn-victory-close");
      const items = [close, ...Array.from(victory.querySelectorAll("button")).filter(x => x !== close && visible(x))].filter(visible);
      return { key: "victory", items, kind: "victory" };
    }
    if (nav?.getActiveModal()) return null;
    if (!$("screen-battle")?.classList.contains("active")) return null;
    if (open($("boss-stage-overlay"))) return { key: "boss", items: [$("btn-boss-stage-next")], kind: "boss" };
    if (open($("roulette-overlay"))) return { key: "roulette", items: [$("btn-roulette-start")], kind: "roulette" };
    const actor = b.getActiveActor();
    if (s.phase !== "active" || s.busy || !actor || actor.side !== "ally") {
      return { key: "waiting", items: [], kind: "waiting" };
    }
    if (lastBattle !== s) { lastBattle = s; context = null; }
    const turn = s.round + ":" + s.turnIdx + ":" + actor.ref.uid;
    if (open($("battle-shingen-box"))) {
      return { key: turn + ":suggest", items: Array.from($("battle-shingen-box").querySelectorAll(".shingen-plaque")).filter(visible), kind: "suggest" };
    }
    const sub = Array.from(document.querySelectorAll("#battle-manual-box .battle-combo-bar:not(.hidden)")).find(visible);
    if (sub) {
      return { key: turn + ":" + sub.id, items: Array.from(sub.querySelectorAll("button:not(.battle-sub-close)")).filter(visible), kind: "sub", sub };
    }
    const ids = ["cmd-attack", "cmd-combo", "cmd-ougi", "cmd-skill", "cmd-item", "cmd-swap", "cmd-guard", "cmd-flee"];
    return { key: turn + ":manual", items: ids.map($).filter(visible), kind: "manual" };
  }

  function sync(c) {
    if (!c) return;
    if (context !== c.key) { context = c.key; index = 0; }
    if (index >= c.items.length) index = 0;
  }

  function refresh() {
    const c = current();
    if (!c) return;
    sync(c);
    document.querySelectorAll("#screen-battle .kb-focus, #modal-confirm .kb-focus, #modal-victory .kb-focus").forEach(n => n.classList.remove("kb-focus"));
    const el = c.items[index] || null;
    if (keyboardUsed && el) el.classList.add("kb-focus");
    if (nav) nav.focusedEl = keyboardUsed ? el : nav.focusedEl;
  }

  function move(c, k) {
    const n = c.items.length;
    if (!n) return;
    const backwards = ["arrowleft", "arrowup", "a", "w"].includes(k);
    if (c.kind === "manual" && ["arrowup", "arrowdown", "w", "s"].includes(k)) {
      const delta = (k === "arrowup" || k === "w") ? -4 : 4;
      if (c.items[index + delta]) index += delta;
    } else {
      index = (index + (backwards ? -1 : 1) + n) % n;
    }
    setFocus(c.items[index]);
  }

  window.addEventListener("pointerdown", () => {
    if (!keyboardUsed) return;
    keyboardUsed = false;
    document.querySelectorAll("#screen-battle .kb-focus, #modal-confirm .kb-focus").forEach(n => n.classList.remove("kb-focus"));
  }, true);

  window.addEventListener("keydown", e => {
    if (!e.key || e.ctrlKey || e.metaKey || e.altKey || e.isComposing) return;
    const tag = (e.target?.tagName || "").toLowerCase();
    if (["input", "textarea", "select"].includes(tag) || e.target?.isContentEditable) return;
    if (isStory?.()) return;
    if (document.querySelector(".cutscene-overlay:not(.hidden), .fusion-mist-overlay:not(.hidden)")) return;
    const c = current();
    if (!c) return;
    const k = e.key.toLowerCase();
    const confirmKey = k === "enter" || k === " " || k === "spacebar" || k === "z";
    const cancel = k === "escape" || k === "x" || k === "backspace";
    const direction = ["arrowleft", "arrowright", "arrowup", "arrowdown", "w", "a", "s", "d"].includes(k);
    const b = getBattle();
    const s = b?.state;

    if (k === "o" && c.kind !== "confirm" && c.kind !== "victory") {
      e.preventDefault(); e.stopImmediatePropagation();
      if (!e.repeat) $("btn-help-open")?.click();
      return;
    }

    const known = confirmKey || cancel || direction || /^[1-8]$/.test(k) ||
      ["q", "e", "r", "c", "tab"].includes(k);
    if (!known) return;
    e.preventDefault();
    e.stopImmediatePropagation();
    const firstKeyboard = !keyboardUsed;
    keyboardUsed = true;
    if (e.target instanceof HTMLElement && e.target !== document.body) e.target.blur();
    sync(c);

    const action = () => { refresh(); };
    if (direction || k === "tab") {
      let dir = k;
      if (k === "tab") dir = e.shiftKey ? "arrowleft" : "arrowright";
      move(c, dir);
      return;
    }
    if (e.repeat) { refresh(); return; }

    if (c.kind === "confirm") {
      if (cancel) $("btn-confirm-cancel")?.click();
      else if (confirmKey) {
        // Enter and Space can only keep the clan member's suggestion.
        if (index === 0) $("btn-confirm-cancel")?.click();
        else if (k === "z") $("btn-confirm-ok")?.click();
      }
      action(); return;
    }
    if (c.kind === "victory") {
      if (cancel) $("btn-victory-close")?.click();
      else if (confirmKey) c.items[index]?.click();
      action(); return;
    }
    if (c.kind === "boss" || c.kind === "roulette") {
      if (confirmKey) c.items[0]?.click();
      action(); return;
    }
    if (c.kind === "waiting") { action(); return; }

    if (k === "q" || k === "e") {
      b.cycleTarget(k === "q" ? -1 : 1);
      action(); return;
    }
    if (c.kind === "suggest") {
      if (/^[1-3]$/.test(k)) {
        $("battle-shingen-box")?.querySelector('.shingen-plaque[data-sidx="' + (Number(k) - 1) + '"]')?.click();
      } else if (k === "r" || k === "4") {
        $("btn-reject-shingen")?.click();
      } else if (confirmKey) {
        const chosen = c.items[index];
        if (chosen?.classList.contains("shingen-plaque")) chosen.click();
      }
      // Cancel leaves the suggestion untouched; rejecting requires a deliberate choice.
      action(); return;
    }
    if (cancel) {
      if (c.kind === "sub") {
        const back = { "battle-combo-bar": "cmd-combo", "battle-spell-bar": "cmd-skill", "battle-item-bar": "cmd-item", "battle-swap-bar": "cmd-swap" }[c.sub.id];
        b.closeSubmenus();
        const next = current();
        context = next?.key || null;
        index = Math.max(0, next?.items.findIndex(x => x.id === back) ?? 0);
      } else {
        index = 0;
      }
      action(); return;
    }
    if (k === "c") {
      const pills = Array.from(document.querySelectorAll("#battle-ougi-info .ougi-switch-pill"));
      if (pills.length > 1) {
        const i = pills.findIndex(p => p.classList.contains("active"));
        pills[(i + 1) % pills.length].click();
      }
      action(); return;
    }
    if (confirmKey) {
      if (firstKeyboard && !c.items[index]) { action(); return; }
      c.items[index]?.click();
      action(); return;
    }
    if (/^[1-8]$/.test(k)) {
      if (c.kind === "sub") {
        c.items[Number(k) - 1]?.click();
      } else {
        const ids = ["cmd-attack", "cmd-combo", "cmd-ougi", "cmd-skill", "cmd-guard", "cmd-flee", "cmd-item", "cmd-swap"];
        const btn = $(ids[Number(k) - 1]);
        if (visible(btn)) btn.click();
      }
      action(); return;
    }
    action();
  }, true);

  // Prevent native keyup activation on a previously clicked button.
  window.addEventListener("keyup", e => {
    if ((e.key === " " || e.key === "Enter") && keyboardUsed && current()) e.preventDefault();
  }, true);

  return { refresh };
}
