// Shared constants, palette and small math helpers for Emberfall Isles.

export const WORLD = { w: 3600, h: 2400 };

export const PALETTE = {
  seaDeep: '#123a52', seaMid: '#1b5a74', seaShallow: '#2e8b96', foam: '#cfeee6',
  sand: '#ecd9a4', sandDark: '#dec184',
  grass: '#6fae56', grassLight: '#8cc46a', grassDark: '#4e8a44', meadow: '#a8cf74',
  pine: '#2e6b4f', pineDark: '#1f4f3a', leaf: '#4d9a52', leafLight: '#79bd63',
  blossom: '#f2a7bb', blossomDark: '#e07f9d',
  cream: '#f6ead2', timber: '#7a5230', roofRed: '#c65b3f', roofBlue: '#3f6d8e',
  roofTeal: '#2f7d78', roofPlum: '#7a4a6d', stone: '#9aa3a8', stoneDark: '#6e787f',
  road: '#e3cd9c', roadEdge: '#cbb37e', wood: '#9a6b40', woodDark: '#6f4a2a',
  gold: '#f4c542', ember: '#ff8c42', ink: '#22303c', paper: '#fff7e6',
};

export const clamp = (v, lo, hi) => v < lo ? lo : v > hi ? hi : v;
export const lerp = (a, b, t) => a + (b - a) * t;
export const dist = (ax, ay, bx, by) => Math.hypot(bx - ax, by - ay);
export const angleTo = (ax, ay, bx, by) => Math.atan2(by - ay, bx - ax);

// Shortest signed turn from angle a to angle b, in [-PI, PI].
export function angleDelta(a, b) {
  let d = (b - a) % (Math.PI * 2);
  if (d > Math.PI) d -= Math.PI * 2;
  if (d < -Math.PI) d += Math.PI * 2;
  return d;
}

// Deterministic seeded RNG so the archipelago scatters identically every visit.
export function makeRng(seed) {
  let s = seed >>> 0 || 1;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

// Distance from point (px,py) to segment (ax,ay)-(bx,by).
export function distToSegment(px, py, ax, ay, bx, by) {
  const dx = bx - ax, dy = by - ay;
  const len2 = dx * dx + dy * dy || 1;
  const t = clamp(((px - ax) * dx + (py - ay) * dy) / len2, 0, 1);
  return Math.hypot(px - (ax + dx * t), py - (ay + dy * t));
}

export function roundedRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

// Mix two #rrggbb colours; t in [0,1].
export function mixColor(a, b, t) {
  const pa = [1, 3, 5].map(i => parseInt(a.substr(i, 2), 16));
  const pb = [1, 3, 5].map(i => parseInt(b.substr(i, 2), 16));
  const c = pa.map((v, i) => Math.round(lerp(v, pb[i], t)));
  return `rgb(${c[0]},${c[1]},${c[2]})`;
}
