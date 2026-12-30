
// 開放神獸與遺傳特徵的唯一資料來源：data/beast_availability.json
let config = { beasts: {} };
let traits = new Map();

export function initBeastAvailability(data) {
  config = data && data.beasts ? data : { beasts: {} };
  traits = new Map();
  for (const [beastId, b] of Object.entries(config.beasts)) {
    for (const t of b.traits || []) traits.set(t.id, { ...t, beastId, beastName: b.name });
  }
}

export function isBeastReleased(beastOrId) {
  const id = typeof beastOrId === "string" ? beastOrId : beastOrId?.id;
  const b = id && config.beasts[id];
  return Boolean(b && b.released === true && b.art && (b.traits || []).some(t => t.released === true));
}

export function releasedBeasts(list = []) { return list.filter(b => isBeastReleased(b)); }
export function getDNATrait(id) { return traits.get(id) || null; }

export function isTraitReleased(id) {
  const t = traits.get(id);
  return Boolean(t && t.released === true && isBeastReleased(t.beastId));
}

export function getReleasedTraits(beastOrId) {
  const id = typeof beastOrId === "string" ? beastOrId : beastOrId?.id;
  if (!isBeastReleased(id)) return [];
  return config.beasts[id].traits.filter(t => isTraitReleased(t.id)).map(t => traits.get(t.id));
}

export function getBeastArtId(id) { return config.beasts[id]?.art || null; }

const FACE = new Set(["eyes_face", "eye_style", "mouth_style"]);

function weighted(pool, rng = Math.random) {
  if (!pool.length) return null;
  const total = pool.reduce((s, p) => s + Math.max(0.01, p.weight), 0);
  let r = rng() * total;
  for (const p of pool) {
    r -= Math.max(0.01, p.weight);
    if (r <= 0) return p;
  }
  return pool[pool.length - 1];
}

export function tierForDepth(depth) {
  return depth >= 0.75 ? "strong" : depth >= 0.40 ? "medium" : "faint";
}

export function rollDNAVisual(parent, beastId, fusionCount = 0, rng = Math.random) {
  if (!isBeastReleased(beastId)) return null;
  const entry = config.beasts[beastId];
  const current = getReleasedTraits(beastId);
  const prev = parent ? (parent.dnaVisual || deriveLegacyDNA(parent)) : null;
  const sameCount = prev?.primary === beastId ? Math.max(1, prev.sameLineage || 1) : 0;

  // 第一次交神即可看到少量特徵；連續承接同一神獸，血脈逐漸加深。
  const depth = sameCount >= 1 || fusionCount >= 2 ? 0.95 : 0.60;
  const dominant = {};
  const blocked = new Set();
  let dual = null;

  if (entry.dual_spirit) {
    const ds = entry.dual_spirit;
    const r = rng();
    const key = r < ds.resonance_chance ? "resonance"
      : (r < ds.resonance_chance + (1 - ds.resonance_chance) / 2 ? "lineage_a" : "lineage_b");
    const form = ds[key];
    dual = { form: key, name: form.name };
    if (key !== "resonance") {
      const other = ds[key === "lineage_a" ? "lineage_b" : "lineage_a"];
      for (const id of [...other.traits, other.eye_style, other.mouth_style]) {
        if (!form.traits.includes(id) && id !== form.eye_style && id !== form.mouth_style) blocked.add(id);
      }
    }
    const limit = key === "resonance" ? 2 : 1;
    let count = 0;
    for (const id of form.traits) {
      const t = traits.get(id);
      if (count >= limit) break;
      if (t && isTraitReleased(id) && !dominant[t.slot]) {
        dominant[t.slot] = id;
        count++;
      }
    }
    if (isTraitReleased(form.eye_style)) dominant.eye_style = form.eye_style;
    if (isTraitReleased(form.mouth_style)) dominant.mouth_style = form.mouth_style;
  }

  const inheritedDominant = Object.values(prev?.dominant || {}).filter(isTraitReleased);
  const inheritedRecessive = (prev?.recessive || []).filter(isTraitReleased);
  const compatible = id => {
    const t = traits.get(id);
    if (!t || blocked.has(id)) return false;
    if (t.beastId === beastId) return true;
    return !dual && t.slot !== "texture";
  };
  const pool = current.filter(t => !blocked.has(t.id)).map(t => ({ id: t.id, weight: t.weight || 1 }));
  for (const id of inheritedDominant) {
    if (compatible(id)) pool.push({ id, weight: (traits.get(id).weight || 1) * (traits.get(id).beastId === beastId ? 0.5 : 0.25) });
  }
  for (const id of inheritedRecessive) {
    if (compatible(id)) pool.push({ id, weight: (traits.get(id).weight || 1) * 0.08 });
  }

  while (Object.keys(dominant).filter(s => !FACE.has(s)).length < 2) {
    const candidates = pool.filter(p => {
      const t = traits.get(p.id);
      return !FACE.has(t.slot) && !dominant[t.slot];
    });
    const pick = weighted(candidates, rng);
    if (!pick) break;
    dominant[traits.get(pick.id).slot] = pick.id;
  }

  for (const slot of ["eye_style", "mouth_style"]) {
    if (!dominant[slot]) {
      const candidates = (dual ? pool.filter(p => traits.get(p.id).beastId === beastId) : pool)
        .filter(p => traits.get(p.id).slot === slot);
      const pick = weighted(candidates, rng);
      if (pick) dominant[slot] = pick.id;
    }
  }

  const visible = new Set(Object.values(dominant));
  const recessive = [...new Set([...current.map(t => t.id), ...inheritedDominant, ...inheritedRecessive])]
    .filter(id => !visible.has(id) && isTraitReleased(id)).slice(0, 8);

  return {
    version: 1, primary: beastId, depth, tier: tierForDepth(depth),
    sameLineage: sameCount + 1, dominant, recessive,
    ...(dual ? { dual } : {}),
  };
}

function hashString(s) {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

export function deriveLegacyDNA(member) {
  const bid = member?.parents?.beastId;
  if (!isBeastReleased(bid)) return null;
  let h = hashString(String(member.id || member.name || bid));
  const rng = () => {
    h = (h + 0x6D2B79F5) >>> 0;
    let t = h;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  return rollDNAVisual(null, bid, 0, rng);
}

const displayCache = new WeakMap();

// 只產生顯示資料，不改寫存檔。既有族人保留已完成的外觀，即使該神獸之後暫停開放。
export function getMemberDNA(member) {
  if (!member || typeof member !== "object") return null;
  let d = member.dnaVisual;
  if (!d) {
    const bid = member.parents?.beastId;
    if (!isBeastReleased(bid)) return null;
    const key = String(member.id || "") + ":" + bid;
    const cached = displayCache.get(member);
    if (cached && cached.key === key) d = cached.d;
    else {
      d = deriveLegacyDNA(member);
      displayCache.set(member, { key, d });
    }
  }
  return d && config.beasts[d.primary]?.art ? d : null;
}

export function dnaTraitLabel(id) {
  const t = traits.get(id);
  return t ? (t.beastName + "・" + t.name) : "";
}

export function displayMemberTraits(member) {
  if (!member) return [];
  const d = getMemberDNA(member);
  if (!d) return member.traits || [];
  const labels = Object.values(d.dominant || {}).filter(isTraitReleased).map(dnaTraitLabel);
  if (d.dual?.name && isBeastReleased(d.primary)) labels.unshift(d.dual.name);
  return [...labels, ...(member.traits || []).filter(t => t === "靈族核紋" || t === "蠻族核紋")];
}
