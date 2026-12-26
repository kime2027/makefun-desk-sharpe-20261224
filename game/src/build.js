// Free-roam gathering & gentle building: a small, cosy sandbox layered on
// the archipelago. Chop fallen branches for wood, tap rocks for stone,
// gather flowers — then place campfires, lantern posts, flower arches and
// benches wherever the view is kindest. No blocks, no bulldozers: the
// courier leaves the isles a little warmer than they found them.
//
// Controls: G gathers the nearest node, B opens the build menu,
// W/S chooses, E places it in front of the courier, Esc closes.

import { dist, makeRng } from './config.js';
import { TREES, ROCKS, FLOWERS, isLand, roadDistance } from './world.js';

export const BUILDABLES = [
  { id: 'campfire', icon: '🔥', name: 'Campfire', cost: { wood: 3, stone: 2 },
    desc: 'A warm circle of light. Shades keep their distance.' },
  { id: 'lantern', icon: '🏮', name: 'Lantern Post', cost: { wood: 2, flower: 1 },
    desc: 'A paper lantern on a pine post, lit at dusk.' },
  { id: 'arch', icon: '🌸', name: 'Flower Arch', cost: { wood: 4, flower: 3 },
    desc: 'Blossom branches bent into a garden archway.' },
  { id: 'bench', icon: '🪑', name: 'Lookout Bench', cost: { wood: 3, stone: 1 },
    desc: 'Sit a while. Hearts mend faster beside a good view.' },
  { id: 'mailbox2', icon: '✉', name: "Mailbox Garden", cost: { flower: 5, stone: 2 },
    desc: 'A flower ring for the Watcher’s Mailbox — blessings bloom.' },
];

export function createBuildState() {
  const rng = makeRng(5550123);
  // Gather nodes: a friendly subset of the scenery, regrowing over time.
  const nodes = [];
  for (const t of TREES) if (rng() < 0.30) nodes.push({ kind: 'wood', x: t.x, y: t.y, amount: 3, max: 3, regrowT: 0, phase: rng() * 6 });
  for (const r of ROCKS) if (rng() < 0.55) nodes.push({ kind: 'stone', x: r.x, y: r.y, amount: 3, max: 3, regrowT: 0, phase: rng() * 6 });
  for (const f of FLOWERS) if (rng() < 0.045) nodes.push({ kind: 'flower', x: f.x, y: f.y, amount: 2, max: 2, regrowT: 0, phase: rng() * 6 });
  return {
    resources: { wood: 0, stone: 0, flower: 0 },
    gathered: 0,
    nodes,
    placed: [],           // {id, x, y, phase}
    menuOpen: false,
    menuIndex: 0,
    gatherCd: 0,
  };
}

export function nearestNode(state, player, range = 92) {
  let best = null;
  for (const n of state.nodes) {
    if (n.amount <= 0) continue;
    const d = dist(player.x, player.y, n.x, n.y);
    if (d < range && (!best || d < best.d)) best = { node: n, d };
  }
  return best ? best.node : null;
}

const NODE_LABEL = { wood: '🪵 Gather wood (G)', stone: '🪨 Gather stone (G)', flower: '🌸 Gather flowers (G)' };
export const nodePrompt = node => NODE_LABEL[node.kind];

// Gather one unit; returns an event for particles/sound.
export function gather(state, node) {
  if (!node || node.amount <= 0 || state.gatherCd > 0) return null;
  state.gatherCd = 0.38;
  node.amount -= 1;
  if (node.amount <= 0) node.regrowT = 55;
  state.resources[node.kind] += 1;
  state.gathered += 1;
  return { type: 'gather', kind: node.kind, x: node.x, y: node.y, left: node.amount };
}

export function canAfford(state, item) {
  return Object.entries(item.cost).every(([k, v]) => state.resources[k] >= v);
}

export function costText(item) {
  const icons = { wood: '🪵', stone: '🪨', flower: '🌸' };
  return Object.entries(item.cost).map(([k, v]) => `${icons[k]}×${v}`).join(' ');
}

// Place the selected buildable in front of the courier.
export function placeBuild(state, player) {
  const item = BUILDABLES[state.menuIndex];
  if (!canAfford(state, item)) return { ok: false, item, reason: 'Not enough materials yet — gather with G.' };
  const x = player.x + Math.cos(player.facing) * 74;
  const y = player.y + Math.sin(player.facing) * 54 + 18;
  if (!isLand(x, y)) return { ok: false, item, reason: 'Too close to the water — find a dry, kind spot.' };
  if (roadDistance(x, y) < 34) return { ok: false, item, reason: 'Not on the road, courier — carts come through here.' };
  for (const [k, v] of Object.entries(item.cost)) state.resources[k] -= v;
  const placed = { id: item.id, x, y, phase: Math.random() * 6.28 };
  state.placed.push(placed);
  return { ok: true, item, placed };
}

export function updateBuild(state, dt) {
  state.gatherCd = Math.max(0, state.gatherCd - dt);
  for (const n of state.nodes) {
    if (n.amount < n.max) {
      n.regrowT -= dt;
      if (n.regrowT <= 0) { n.amount = Math.min(n.max, n.amount + 1); n.regrowT = 40; }
    }
  }
}

// Campfires and benches are safe, healing places.
export function nearComfort(state, player) {
  return state.placed.some(b =>
    (b.id === 'campfire' || b.id === 'bench' || b.id === 'mailbox2')
    && dist(player.x, player.y, b.x, b.y) < 150);
}
