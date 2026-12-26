// The Emberfall archipelago: islands, bridges, roads, landmarks, buildings,
// villagers and the deterministic scatter of trees, rocks and flowers.
// Terrain queries (isLand / isRoad / colliders) live here too.

import { WORLD, PALETTE, makeRng, dist, distToSegment } from './config.js';

// Five islands. Each is an ellipse whose coastline wobbles by a few sine
// harmonics (phase/radii), so shores look hand-drawn rather than stamped.
export const ISLANDS = [
  { id: 'main',      name: 'Emberwick Isle', cx: 1500, cy: 1280, rx: 1080, ry: 730, phase: 1.7 },
  { id: 'lighthouse',name: 'Lantern Rock',   cx: 470,  cy: 430,  rx: 440,  ry: 340, phase: 4.1 },
  { id: 'windmill',  name: 'Wheatwind Isle', cx: 3060, cy: 470,  rx: 540,  ry: 370, phase: 2.6 },
  { id: 'shrine',    name: 'Skyfall Isle',   cx: 3020, cy: 1860, rx: 570,  ry: 430, phase: 5.3 },
  { id: 'harbor',    name: 'Saffron Cay',    cx: 880,  cy: 2080, rx: 500,  ry: 300, phase: 0.9 },
];

// Coastline polygon for an island (also used for foam and the map).
export function islandOutline(isle, scale = 1, steps = 72) {
  const pts = [];
  for (let i = 0; i < steps; i++) {
    const a = (i / steps) * Math.PI * 2;
    const wobble = 1 + 0.045 * Math.sin(a * 3 + isle.phase)
                     + 0.03 * Math.sin(a * 5 + isle.phase * 2.1)
                     + 0.018 * Math.sin(a * 9 + isle.phase * 0.7);
    pts.push({
      x: isle.cx + Math.cos(a) * isle.rx * wobble * scale,
      y: isle.cy + Math.sin(a) * isle.ry * wobble * scale,
    });
  }
  return pts;
}

// Normalised ellipse distance: <1 is inside the island (before wobble).
function ellipseT(isle, x, y) {
  const dx = (x - isle.cx) / isle.rx, dy = (y - isle.cy) / isle.ry;
  return Math.sqrt(dx * dx + dy * dy);
}

// Wooden bridges stitching the archipelago together (walkable, rideable).
export const BRIDGES = [
  { ax: 760,  ay: 700,  bx: 1010, by: 880 },   // Lantern Rock -> Emberwick
  { ax: 2380, ay: 820,  bx: 2640, by: 700 },   // Emberwick -> Wheatwind
  { ax: 2400, ay: 1620, bx: 2620, by: 1760 },  // Emberwick -> Skyfall
  { ax: 1150, ay: 1900, bx: 1220, by: 1760 },  // Saffron Cay -> Emberwick
];
export const BRIDGE_HALF = 46;

// Docks reach into the sea at the harbour and the lighthouse landing.
export const DOCKS = [
  { ax: 700, ay: 2160, bx: 560, by: 2280 },
  { ax: 830, ay: 2190, bx: 800, by: 2330 },
  { ax: 640, ay: 620,  bx: 520, by: 760 },
];

// Roads: polylines the courier actually travels. Riding on one is faster.
export const ROADS = [
  // Harbour -> village -> windmill (the great east road)
  [[880, 2050], [1180, 1860], [1330, 1620], [1480, 1330], [1550, 1150], [1900, 1020], [2250, 900], [2510, 760], [2800, 610], [3030, 540]],
  // Village -> lighthouse
  [[1550, 1150], [1280, 1010], [1060, 910], [880, 790], [660, 640], [520, 520], [478, 452]],
  // Village -> shrine
  [[1550, 1150], [1850, 1330], [2180, 1520], [2510, 1690], [2820, 1790], [3010, 1830]],
  // Village loop past the market and farm
  [[1550, 1150], [1700, 1280], [1980, 1400], [2150, 1280], [2050, 1080], [1780, 1000], [1550, 1150]],
  // Saffron Cay shore road
  [[700, 2160], [880, 2050], [1080, 1980], [1200, 1870]],
];

export function isOnBridge(x, y) {
  return BRIDGES.some(b => distToSegment(x, y, b.ax, b.ay, b.bx, b.by) < BRIDGE_HALF)
      || DOCKS.some(b => distToSegment(x, y, b.ax, b.ay, b.bx, b.by) < 34);
}

export function isLand(x, y) {
  if (x < 30 || y < 30 || x > WORLD.w - 30 || y > WORLD.h - 30) return false;
  if (ISLANDS.some(isle => ellipseT(isle, x, y) < 0.985)) return true;
  return isOnBridge(x, y);
}

export function isDeepLand(x, y) { // safely away from the shore (for scatter)
  return ISLANDS.some(isle => ellipseT(isle, x, y) < 0.9);
}

export function roadDistance(x, y) {
  let best = Infinity;
  for (const road of ROADS)
    for (let i = 0; i + 1 < road.length; i++)
      best = Math.min(best, distToSegment(x, y, road[i][0], road[i][1], road[i + 1][0], road[i + 1][1]));
  return best;
}
export const isRoad = (x, y) => roadDistance(x, y) < 42;

// ---- Landmarks: the places quests send you between -------------------------
export const LANDMARKS = {
  village:    { x: 1550, y: 1150, name: 'Emberwick Village', icon: '⌂' },
  harbor:     { x: 880,  y: 2050, name: 'Port Saffron',      icon: '⚓' },
  lighthouse: { x: 470,  y: 400,  name: 'Duskfall Lighthouse', icon: '✦' },
  windmill:   { x: 3070, y: 500,  name: 'Wheatwind Mill',    icon: '❀' },
  shrine:     { x: 3030, y: 1810, name: 'Skyfall Shrine',    icon: '✧' },
  market:     { x: 1980, y: 1400, name: 'Lantern Market',    icon: '✿' },
  farm:       { x: 2150, y: 1280, name: 'Ember Farm',        icon: '♣' },
  observatory:{ x: 1150, y: 760,  name: 'Starwatch Tower',   icon: '☾' },
};

// ---- Buildings --------------------------------------------------------------
const H = (x, y, w, h, roof, kind = 'house') => ({ x, y, w, h, roof, kind });
export const BUILDINGS = [
  // Emberwick Village
  H(1400, 1060, 120, 92, PALETTE.roofRed), H(1620, 1040, 110, 88, PALETTE.roofBlue),
  H(1360, 1240, 104, 84, PALETTE.roofTeal), H(1680, 1240, 124, 94, PALETTE.roofRed),
  H(1500, 950, 96, 78, PALETTE.roofPlum), H(1760, 1120, 100, 82, PALETTE.roofTeal),
  H(1280, 1130, 92, 76, PALETTE.roofBlue), H(1560, 1330, 108, 86, PALETTE.roofRed, 'inn'),
  // Port Saffron
  H(800, 1970, 116, 90, PALETTE.roofBlue, 'warehouse'), H(980, 1990, 104, 84, PALETTE.roofRed),
  H(900, 2140, 96, 78, PALETTE.roofTeal), H(1080, 2080, 88, 72, PALETTE.roofPlum),
  // Wheatwind farmsteads
  H(2920, 640, 104, 84, PALETTE.roofRed, 'barn'), H(3220, 620, 96, 78, PALETTE.roofTeal),
  H(3180, 340, 88, 72, PALETTE.roofBlue),
  // Skyfall hamlet
  H(2900, 1960, 98, 80, PALETTE.roofPlum), H(3180, 1960, 92, 76, PALETTE.roofRed),
  H(3260, 1740, 86, 70, PALETTE.roofTeal),
  // Lantern Rock keeper's cottage
  H(610, 500, 92, 76, PALETTE.roofRed),
  // Starwatch Tower (round, drawn specially)
  H(1150, 740, 84, 84, PALETTE.roofPlum, 'tower'),
  // Lantern Market stalls
  H(1920, 1330, 84, 64, PALETTE.roofRed, 'stall'), H(2050, 1340, 84, 64, PALETTE.roofTeal, 'stall'),
  H(1985, 1480, 84, 64, PALETTE.roofPlum, 'stall'),
  // Ember Farm barn
  H(2220, 1200, 118, 90, PALETTE.roofRed, 'barn'),
];

// Crop fields: striped rectangles, rotated.
export const FIELDS = [
  { x: 2080, y: 1420, w: 300, h: 170, rot: 0.32, crop: '#e8c85a' },
  { x: 2980, y: 760,  w: 330, h: 190, rot: -0.18, crop: '#e8c85a' },
  { x: 3300, y: 500,  w: 240, h: 160, rot: 0.22, crop: '#b7d977' },
  { x: 1150, y: 1520, w: 280, h: 170, rot: -0.28, crop: '#b7d977' },
  { x: 1850, y: 820,  w: 300, h: 180, rot: 0.14, crop: '#e8c85a' },
];

// Boats moored at Port Saffron and the lighthouse landing (scenery).
export const MOORED_BOATS = [
  { x: 520, y: 2310, rot: 0.7, hull: '#c65b3f', sail: '#fff3da' },
  { x: 760, y: 2350, rot: -0.4, hull: '#3f6d8e', sail: '#ffe9c9' },
  { x: 640, y: 2240, rot: 1.9, hull: '#2f7d78', sail: '#fff3da' },
  { x: 470, y: 800,  rot: 2.4, hull: '#7a4a6d', sail: '#ffe9c9' },
  { x: 2680, y: 560, rot: 0.3, hull: '#c65b3f', sail: '#fff3da' },
];

// Villagers: name, home, coat colour, and a line for when you chat (E).
export const VILLAGERS = [
  { id: 'mira',  name: 'Mira the Baker',    x: 1470, y: 1160, coat: '#e07f9d', hat: '#fff3da',
    line: 'Warm rolls, courier! The road east smells of wheat by noon.',
    lines: ['Mind the gulls at Port Saffron — they steal hats, not rolls. Mostly.', 'Twelve ember shards hide around the isles — pieces of the old lamp, they say. Bring them home, courier.', 'Your mother loved my saffron rolls. I bake them at dusk, just in case the road remembers her.'] },
  { id: 'tomas', name: 'Tomas the Fisher',  x: 880,  y: 2110, coat: '#3f6d8e', hat: '#f4c542',
    line: 'Tide is kind today. Your boat is fuelled and waiting, friend.',
    lines: ['Sail the bays to cut corners the roads cannot.', 'Something glitters under the lighthouse rocks at low tide.', 'Shadow crabs nest on my shore since the dark came. Swing your lantern at them, J — they scatter like startled gulls.'] },
  { id: 'wren',  name: 'Wren the Keeper',   x: 540,  y: 470,  coat: '#c65b3f', hat: '#22303c',
    line: 'When the lamp burns, every sailor in Emberfall finds home.',
    lines: ['Forty years I have kept this light. Tonight, you carry it.', 'Watch the beam sweep the water — that is Emberfall breathing.', 'I kept her scarf folded for ten years. It looks better flying behind you, child.'] },
  { id: 'pavel', name: 'Pavel the Miller',  x: 3000, y: 580,  coat: '#7a9a4d', hat: '#e8dcc0',
    line: 'Wind is up! The sails sing and the flour flies.',
    lines: ['The east field ripens first. Best view on Wheatwind Isle.', 'A shard glows somewhere in my wheat. Help yourself, courier.', 'Dusk wolves prowl my pinewood now. Dodge with K when they lunge, and mind your hearts.'] },
  { id: 'suki',  name: 'Suki the Shrinekeeper', x: 2960, y: 1870, coat: '#7a4a6d', hat: '#f2a7bb',
    line: 'Ring the bell at dusk and make a wish, courier.',
    lines: ['Petals fall here even in winter. The shrine remembers spring.', 'Suki\'s wish? That the lamp burns again before the comet passes.', 'Gloom wisps drift in my marsh. They were shrine lanterns once, before the dark taught them to bite.'] },
  { id: 'odo',   name: 'Odo the Astronomer', x: 1210, y: 800, coat: '#35507a', hat: '#22303c',
    line: 'Tonight the Ember Comet crosses the lighthouse beam.',
    lines: ['My telescope saw a shard fall near the observatory rocks.', 'Stars are just lanterns somebody hung too high, courier.', 'I charted every dusk your mother was gone. Tonight the chart finally ends.'] },
  { id: 'fenn',  name: 'Fenn the Farmer',   x: 2100, y: 1330, coat: '#b5793a', hat: '#e8c85a',
    line: 'Mind the hay bales on the east road, they roll when bored.',
    lines: ['Coins spill from every cart on these roads. Pick them up!', 'Boost on the straights, courier. The bends bite.'] },
  { id: 'lulu',  name: 'Lulu the Lantern-seller', x: 1980, y: 1420, coat: '#2f7d78', hat: '#ff8c42',
    line: 'A lantern for the night road? Yours already glows, courier.',
    lines: ['Market nights are the prettiest. Come back after dark.', 'Follow the golden dots — they always know the way.'] },
];

// Ember shards: twelve glowing collectibles tucked around the archipelago.
export const SHARD_SPOTS = [
  [470, 250], [900, 700], [1750, 760], [2400, 1050], [3300, 300], [3450, 700],
  [3350, 2050], [2700, 2050], [1500, 1750], [650, 1950], [1050, 2250], [2050, 1650],
];

// ---- Deterministic scatter ---------------------------------------------------
function scatter(seed, count, accept) {
  const rng = makeRng(seed);
  const out = [];
  let guard = count * 40;
  while (out.length < count && guard-- > 0) {
    const x = 60 + rng() * (WORLD.w - 120);
    const y = 60 + rng() * (WORLD.h - 120);
    const item = accept(x, y, rng);
    if (item) out.push(item);
  }
  return out;
}

const clearOfTown = (x, y, pad) =>
  BUILDINGS.every(b => dist(x, y, b.x, b.y) > pad + Math.max(b.w, b.h) * 0.6) &&
  Object.values(LANDMARKS).every(l => dist(x, y, l.x, l.y) > pad + 60);

export const TREES = scatter(1337, 340, (x, y, rng) => {
  if (!isDeepLand(x, y) || roadDistance(x, y) < 78 || !clearOfTown(x, y, 30)) return null;
  if (FIELDS.some(f => dist(x, y, f.x, f.y) < Math.max(f.w, f.h) * 0.62)) return null;
  const kind = rng() < 0.34 ? 'pine' : rng() < 0.22 ? 'blossom' : 'leaf';
  return { x, y, kind, s: 0.75 + rng() * 0.7, seed: rng() * 10 };
});

export const ROCKS = scatter(4242, 90, (x, y, rng) => {
  if (!isLand(x, y) || roadDistance(x, y) < 60 || !clearOfTown(x, y, 10)) return null;
  return { x, y, s: 0.5 + rng() * 1.1, seed: rng() * 10 };
});

export const FLOWERS = scatter(777, 1150, (x, y, rng) => {
  if (!isDeepLand(x, y) || roadDistance(x, y) < 46) return null;
  const hues = ['#f6e27a', '#f2a7bb', '#ffffff', '#ff9d76', '#c3a6e8'];
  return { x, y, c: hues[Math.floor(rng() * hues.length)], s: 0.7 + rng() * 0.8 };
});

export const GRASS_TUFTS = scatter(9001, 700, (x, y, rng) => {
  if (!isDeepLand(x, y)) return null;
  return { x, y, s: 0.7 + rng() * 0.9, lean: rng() * 0.6 - 0.3 };
});

// Lamp posts along the roads, lit at dusk.
export const LAMPS = (() => {
  const lamps = [];
  for (const road of ROADS) {
    let carry = 140;
    for (let i = 0; i + 1 < road.length; i++) {
      const [ax, ay] = road[i], [bx, by] = road[i + 1];
      const seg = dist(ax, ay, bx, by);
      for (let d = carry; d < seg; d += 300) {
        const t = d / seg;
        const nx = -(by - ay) / seg, ny = (bx - ax) / seg;
        const side = lamps.length % 2 ? 1 : -1;
        lamps.push({ x: ax + (bx - ax) * t + nx * 52 * side, y: ay + (by - ay) * t + ny * 52 * side });
      }
      carry = (carry + seg) % 300;
    }
  }
  return lamps.filter(l => isLand(l.x, l.y));
})();

// Round colliders for buildings, trees and landmarks (radius in world px).
export const COLLIDERS = [
  ...BUILDINGS.map(b => ({ x: b.x, y: b.y, r: Math.max(b.w, b.h) * 0.42 })),
  ...TREES.map(t => ({ x: t.x, y: t.y, r: 13 * t.s })),
  { x: 470, y: 400, r: 52 },   // lighthouse
  { x: 3070, y: 500, r: 58 },  // windmill
  { x: 3030, y: 1810, r: 46 }, // shrine arch
];

// Push a circle at (x,y) out of every collider; returns corrected position.
export function resolveCollisions(x, y, radius) {
  for (const c of COLLIDERS) {
    const dx = x - c.x, dy = y - c.y;
    const d = Math.hypot(dx, dy), min = c.r + radius;
    if (d > 0.01 && d < min) { x = c.x + (dx / d) * min; y = c.y + (dy / d) * min; }
  }
  return { x, y };
}
