// All world rendering: sea, islands, roads, landmarks, villagers, vehicles
// and the courier, lit by a full day-night cycle. Everything is drawn with
// canvas paths — the game ships no image files at all.

import { WORLD, PALETTE as P, clamp, lerp, dist, makeRng, mixColor } from './config.js';
import {
  ISLANDS, islandOutline, BRIDGES, DOCKS, ROADS, BUILDINGS, FIELDS, TREES,
  ROCKS, FLOWERS, GRASS_TUFTS, LAMPS, MOORED_BOATS, LANDMARKS,
} from './world.js';

// How dark it is (0 = noon, 1 = deep night) and how golden (dusk warmth).
export function daylight(timeOfDay) {
  const sun = Math.sin((timeOfDay - 0.25) * Math.PI * 2); // peaks at midday
  const darkness = clamp(0.5 - sun * 0.85, 0, 1);
  const golden = clamp(1 - Math.abs(sun) * 2.6, 0, 1) * (sun > -0.45 ? 1 : 0);
  return { sun, darkness, golden };
}

let LIGHT = { sun: 1, darkness: 0, golden: 0 };

export function drawScene(ctx, G, view) {
  const { camera } = G;
  const light = daylight(G.timeOfDay);
  LIGHT = light;
  ctx.save();
  ctx.translate(view.w / 2, view.h / 2);
  ctx.scale(camera.zoom, camera.zoom);
  ctx.translate(-camera.x, -camera.y);
  const vis = visibleRect(camera, view);

  drawSea(ctx, G, vis, light);
  for (const isle of ISLANDS) drawIsland(ctx, isle, G, light);
  drawFields(ctx, vis);
  drawRoads(ctx, vis);
  drawBridgesAndDocks(ctx, G);
  drawGroundDetail(ctx, vis);
  drawPickups(ctx, G, vis);
  drawRouteGuide(ctx, G);
  drawEntities(ctx, G, vis, light);
  drawParticles(ctx, G);
  drawBirds(ctx, G, vis, light);
  ctx.restore();

  drawLighting(ctx, G, view, light);
}

function visibleRect(camera, view) {
  const hw = view.w / 2 / camera.zoom + 140, hh = view.h / 2 / camera.zoom + 140;
  return { x0: camera.x - hw, y0: camera.y - hh, x1: camera.x + hw, y1: camera.y + hh };
}
const inView = (vis, x, y, pad = 0) => x > vis.x0 - pad && x < vis.x1 + pad && y > vis.y0 - pad && y < vis.y1 + pad;

// ---- Sea ---------------------------------------------------------------------
function drawSea(ctx, G, vis, light) {
  const grad = ctx.createLinearGradient(vis.x0, vis.y0, vis.x1, vis.y1);
  grad.addColorStop(0, mixColor(P.seaDeep, '#0a1e33', light.darkness * 0.7));
  grad.addColorStop(0.55, mixColor(P.seaMid, '#10304a', light.darkness * 0.7));
  grad.addColorStop(1, mixColor(P.seaShallow, '#17455e', light.darkness * 0.7));
  ctx.fillStyle = grad;
  ctx.fillRect(vis.x0, vis.y0, vis.x1 - vis.x0, vis.y1 - vis.y0);

  // Shallow halo and hand-charted depth contours around every island.
  for (const isle of ISLANDS) {
    traceOutline(ctx, islandOutline(isle, 1.09));
    ctx.fillStyle = `rgba(94,196,190,${0.20 - light.darkness * 0.1})`;
    ctx.fill();
    traceOutline(ctx, islandOutline(isle, 1.035));
    ctx.fillStyle = `rgba(150,224,205,${0.22 - light.darkness * 0.1})`;
    ctx.fill();
    for (const [scale, alpha] of [[1.16, 0.16], [1.27, 0.10], [1.42, 0.06]]) {
      traceOutline(ctx, islandOutline(isle, scale));
      ctx.strokeStyle = `rgba(150,224,205,${alpha * (1 - light.darkness * 0.5)})`;
      ctx.lineWidth = 2.2;
      ctx.stroke();
    }
    // Foam scallops breathing along the waterline.
    const shore = islandOutline(isle, 1.012, 90);
    ctx.strokeStyle = `rgba(240,255,250,${0.34 - light.darkness * 0.12})`;
    ctx.lineWidth = 3;
    ctx.lineCap = 'round';
    for (let i = 0; i < shore.length; i += 2) {
      const a = shore[i], b = shore[(i + 1) % shore.length];
      const pulse = 0.5 + 0.5 * Math.sin(G.t * 1.6 + i * 0.9 + isle.phase);
      if (pulse < 0.35 || !inView(vis, a.x, a.y, 40)) continue;
      ctx.globalAlpha = pulse;
      ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke();
    }
    ctx.globalAlpha = 1;
  }

  // Drifting wave arcs and sun glitter, on a deterministic lattice.
  const rng = makeRng(20261226);
  ctx.lineCap = 'round';
  for (let i = 0; i < 260; i++) {
    const x = rng() * WORLD.w, y = rng() * WORLD.h;
    const s = 0.6 + rng() * 1.1, phase = rng() * 6.28;
    if (!inView(vis, x, y, 60)) continue;
    const bob = Math.sin(G.t * 1.1 + phase) * 4;
    ctx.strokeStyle = `rgba(207,238,230,${0.10 + 0.08 * Math.sin(G.t * 1.6 + phase) ** 2})`;
    ctx.lineWidth = 2.4 * s;
    ctx.beginPath();
    ctx.arc(x, y + bob, 16 * s, Math.PI * 1.12, Math.PI * 1.72);
    ctx.stroke();
  }
  // Glitter path under the low sun (west) or the moon (east, silver).
  const glitter = Math.max(light.golden, light.darkness > 0.55 ? 0.55 : 0);
  if (glitter > 0.05) {
    const moonlit = light.darkness > 0.55;
    for (let i = 0; i < 150; i++) {
      const x = vis.x0 + ((i * 173.3 + Math.sin(G.t * 2 + i) * 30) % Math.max(1, vis.x1 - vis.x0));
      const y = vis.y0 + ((i * 291.7) % Math.max(1, vis.y1 - vis.y0));
      const tw = 0.5 + 0.5 * Math.sin(G.t * 3 + i * 2.4);
      ctx.fillStyle = moonlit
        ? `rgba(205,225,245,${0.13 * tw})`
        : `rgba(255,183,102,${0.20 * light.golden * tw})`;
      ctx.beginPath(); ctx.ellipse(x, y, 9 + 11 * tw, 2.4, 0, 0, 6.29); ctx.fill();
    }
  }
  drawDistantSails(ctx, G, vis, light);
}

// Tiny sails on the horizon, endlessly crossing the bay.
function drawDistantSails(ctx, G, vis, light) {
  for (let i = 0; i < 4; i++) {
    const dir = i % 2 ? -1 : 1;
    const span = WORLD.w + 600;
    const x = ((i * 1130 + G.t * 13 * dir) % span + span) % span - 300;
    const y = 240 + i * 560 + Math.sin(G.t * 0.8 + i * 2) * 8;
    if (!inView(vis, x, y, 90)) continue;
    ctx.save();
    ctx.translate(x, y); ctx.scale(dir, 1);
    ctx.globalAlpha = 0.85 - light.darkness * 0.35;
    ctx.fillStyle = 'rgba(240,255,250,0.35)';
    ctx.beginPath(); ctx.ellipse(-16, 12, 42, 6, 0, 0, 6.29); ctx.fill();
    ctx.fillStyle = '#8a5a3b';
    ctx.beginPath();
    ctx.moveTo(-30, 4); ctx.lineTo(30, 4); ctx.lineTo(18, 13); ctx.lineTo(-18, 13);
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = i % 2 ? '#fff3da' : '#ffe0c2';
    ctx.beginPath();
    ctx.moveTo(2, 2); ctx.lineTo(2, -52); ctx.quadraticCurveTo(30, -28, 26, 2);
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = 'rgba(255,243,218,0.8)';
    ctx.beginPath();
    ctx.moveTo(-3, 2); ctx.lineTo(-3, -40); ctx.quadraticCurveTo(-24, -20, -20, 2);
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#ff8c42';
    ctx.beginPath(); ctx.moveTo(2, -52); ctx.lineTo(18, -47); ctx.lineTo(2, -41); ctx.closePath(); ctx.fill();
    ctx.restore();
  }
  ctx.globalAlpha = 1;
}

// A loose flock of gulls circling the thermals (silhouettes at dusk).
function drawBirds(ctx, G, vis, light) {
  if (light.darkness > 0.75) return;
  ctx.strokeStyle = `rgba(34,48,60,${0.55 - light.darkness * 0.3})`;
  ctx.lineWidth = 2.6; ctx.lineCap = 'round';
  for (let flock = 0; flock < 2; flock++) {
    const cx = G.camera.x + Math.sin(G.t * 0.05 + flock * 2.6) * 780;
    const cy = G.camera.y - 330 + flock * 240 + Math.cos(G.t * 0.07 + flock) * 90;
    for (let i = 0; i < 7; i++) {
      const bx = cx + (i - 3) * 44 + Math.sin(G.t * 0.9 + i) * 7;
      const by = cy + Math.abs(i - 3) * 17 + Math.cos(G.t * 1.1 + i * 1.7) * 6;
      if (!inView(vis, bx, by, 40)) continue;
      const flap = Math.sin(G.t * 7 + i * 1.3 + flock) * 6;
      const s = 0.8 + (i % 3) * 0.16;
      ctx.beginPath();
      ctx.moveTo(bx - 13 * s, by + flap);
      ctx.quadraticCurveTo(bx - 5 * s, by - 5 * s, bx, by);
      ctx.quadraticCurveTo(bx + 5 * s, by - 5 * s, bx + 13 * s, by + flap);
      ctx.stroke();
    }
  }
}

function traceOutline(ctx, pts) {
  ctx.beginPath();
  pts.forEach((p, i) => i === 0 ? ctx.moveTo(p.x, p.y) : ctx.lineTo(p.x, p.y));
  ctx.closePath();
}

// ---- Islands -------------------------------------------------------------------
function drawIsland(ctx, isle, G, light) {
  // Soft drop shadow into the sea, then sand, then grass.
  ctx.save();
  ctx.translate(16, 22);
  traceOutline(ctx, islandOutline(isle, 1.0));
  ctx.fillStyle = 'rgba(6,32,48,0.35)';
  ctx.fill();
  ctx.restore();

  traceOutline(ctx, islandOutline(isle, 1.0));
  const sand = ctx.createRadialGradient(isle.cx, isle.cy, 60, isle.cx, isle.cy, Math.max(isle.rx, isle.ry));
  sand.addColorStop(0, P.sand); sand.addColorStop(1, P.sandDark);
  ctx.fillStyle = sand; ctx.fill();

  // Animated foam line kissing the shore.
  ctx.strokeStyle = `rgba(240,255,250,${0.5 + 0.22 * Math.sin(G.t * 1.8 + isle.phase)})`;
  ctx.lineWidth = 5;
  traceOutline(ctx, islandOutline(isle, 1.008));
  ctx.stroke();

  // Warm cliff shade along the southern shore, beach speckle on the sand.
  ctx.save();
  traceOutline(ctx, islandOutline(isle, 1.0));
  ctx.clip();
  const cliff = ctx.createLinearGradient(isle.cx, isle.cy, isle.cx, isle.cy + isle.ry);
  cliff.addColorStop(0.55, 'rgba(160,110,60,0)');
  cliff.addColorStop(1, 'rgba(160,110,60,0.30)');
  ctx.fillStyle = cliff;
  ctx.fillRect(isle.cx - isle.rx, isle.cy - isle.ry, isle.rx * 2, isle.ry * 2);
  const srng = makeRng(isle.phase * 777 | 0);
  ctx.fillStyle = 'rgba(170,135,80,0.35)';
  for (let i = 0; i < 90; i++) {
    const a = srng() * 6.28, r = 0.94 + srng() * 0.05;
    ctx.beginPath();
    ctx.arc(isle.cx + Math.cos(a) * isle.rx * r, isle.cy + Math.sin(a) * isle.ry * r, 2.4, 0, 6.29);
    ctx.fill();
  }
  ctx.restore();

  traceOutline(ctx, islandOutline(isle, 0.935));
  const grass = ctx.createRadialGradient(isle.cx - isle.rx * 0.3, isle.cy - isle.ry * 0.35, 80, isle.cx, isle.cy, Math.max(isle.rx, isle.ry));
  grass.addColorStop(0, mixColor(P.grassLight, '#3d6b4a', light.darkness * 0.45));
  grass.addColorStop(0.6, mixColor(P.grass, '#33593e', light.darkness * 0.45));
  grass.addColorStop(1, mixColor(P.grassDark, '#27482f', light.darkness * 0.45));
  ctx.fillStyle = grass; ctx.fill();

  // Meadow patches for texture.
  const rng = makeRng(isle.phase * 1000 | 0);
  ctx.save();
  traceOutline(ctx, islandOutline(isle, 0.935));
  ctx.clip();
  for (let i = 0; i < 46; i++) {
    const a = rng() * 6.28, r = Math.sqrt(rng()) * 0.88;
    const x = isle.cx + Math.cos(a) * isle.rx * r;
    const y = isle.cy + Math.sin(a) * isle.ry * r;
    ctx.fillStyle = rng() < 0.5 ? 'rgba(168,207,116,0.20)' : 'rgba(62,120,62,0.18)';
    ctx.beginPath();
    ctx.ellipse(x, y, 60 + rng() * 130, 34 + rng() * 70, rng() * 3, 0, 6.29);
    ctx.fill();
  }
  ctx.restore();
}

function drawFields(ctx, vis) {
  for (const f of FIELDS) {
    if (!inView(vis, f.x, f.y, 320)) continue;
    ctx.save();
    ctx.translate(f.x, f.y); ctx.rotate(f.rot);
    ctx.fillStyle = f.crop;
    ctx.beginPath(); ctx.roundRect(-f.w / 2, -f.h / 2, f.w, f.h, 18); ctx.fill();
    ctx.save();
    ctx.beginPath(); ctx.roundRect(-f.w / 2, -f.h / 2, f.w, f.h, 18); ctx.clip();
    ctx.strokeStyle = 'rgba(122,82,48,0.35)'; ctx.lineWidth = 5;
    for (let x = -f.w / 2; x < f.w / 2; x += 26) {
      ctx.beginPath(); ctx.moveTo(x, -f.h / 2); ctx.lineTo(x + 14, f.h / 2); ctx.stroke();
    }
    ctx.restore();
    ctx.strokeStyle = 'rgba(111,74,42,0.55)'; ctx.lineWidth = 4;
    ctx.beginPath(); ctx.roundRect(-f.w / 2, -f.h / 2, f.w, f.h, 18); ctx.stroke();
    ctx.restore();
  }
}

// ---- Roads, bridges, docks ------------------------------------------------------
function drawRoads(ctx, vis) {
  ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  for (const road of ROADS) {
    const trace = () => {
      ctx.beginPath();
      road.forEach(([x, y], i) => i === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y));
    };
    trace(); ctx.strokeStyle = P.roadEdge; ctx.lineWidth = 62; ctx.stroke();
    trace(); ctx.strokeStyle = P.road; ctx.lineWidth = 50; ctx.stroke();
    // Worn wheel ruts.
    ctx.setLineDash([26, 34]);
    trace(); ctx.strokeStyle = 'rgba(160,128,80,0.5)'; ctx.lineWidth = 5; ctx.stroke();
    ctx.setLineDash([]);
  }
  // Village green plaza.
  const v = LANDMARKS.village;
  ctx.fillStyle = '#e9d5a8';
  ctx.beginPath(); ctx.ellipse(v.x, v.y, 130, 92, 0, 0, 6.29); ctx.fill();
  ctx.strokeStyle = 'rgba(160,128,80,0.6)'; ctx.lineWidth = 4;
  ctx.beginPath(); ctx.ellipse(v.x, v.y, 130, 92, 0, 0, 6.29); ctx.stroke();
  ctx.beginPath(); ctx.ellipse(v.x, v.y, 66, 46, 0, 0, 6.29); ctx.stroke();
}

function drawBridgesAndDocks(ctx, G) {
  for (const b of [...BRIDGES.map(b => ({ ...b, w: 92 })), ...DOCKS.map(b => ({ ...b, w: 64 }))]) {
    const len = dist(b.ax, b.ay, b.bx, b.by);
    const ang = Math.atan2(b.by - b.ay, b.bx - b.ax);
    ctx.save();
    ctx.translate(b.ax, b.ay); ctx.rotate(ang);
    ctx.fillStyle = 'rgba(6,32,48,0.30)';
    ctx.fillRect(6, -b.w / 2 + 12, len, b.w);
    ctx.fillStyle = P.wood;
    ctx.fillRect(0, -b.w / 2, len, b.w);
    ctx.strokeStyle = 'rgba(111,74,42,0.7)'; ctx.lineWidth = 3;
    for (let x = 8; x < len; x += 30) {
      ctx.beginPath(); ctx.moveTo(x, -b.w / 2); ctx.lineTo(x, b.w / 2); ctx.stroke();
    }
    // Rails with posts.
    ctx.fillStyle = P.woodDark;
    ctx.fillRect(0, -b.w / 2 - 4, len, 8);
    ctx.fillRect(0, b.w / 2 - 4, len, 8);
    for (let x = 14; x < len; x += 74) {
      ctx.beginPath(); ctx.arc(x, -b.w / 2, 7, 0, 6.29); ctx.fill();
      ctx.beginPath(); ctx.arc(x, b.w / 2, 7, 0, 6.29); ctx.fill();
    }
    ctx.restore();
  }
}

function drawGroundDetail(ctx, vis) {
  for (const f of FLOWERS) {
    if (!inView(vis, f.x, f.y, 20)) continue;
    ctx.fillStyle = f.c;
    for (let i = 0; i < 3; i++) {
      ctx.beginPath();
      ctx.arc(f.x + (i - 1) * 6 * f.s, f.y + (i % 2) * 5 * f.s, 3.1 * f.s, 0, 6.29);
      ctx.fill();
    }
  }
  ctx.strokeStyle = 'rgba(46,107,79,0.55)';
  ctx.lineWidth = 2;
  for (const g of GRASS_TUFTS) {
    if (!inView(vis, g.x, g.y, 20)) continue;
    ctx.beginPath();
    for (let i = -1; i <= 1; i++) {
      ctx.moveTo(g.x + i * 4, g.y);
      ctx.quadraticCurveTo(g.x + i * 6 + g.lean * 8, g.y - 8 * g.s, g.x + i * 8 + g.lean * 14, g.y - 13 * g.s);
    }
    ctx.stroke();
  }
  for (const lamp of LAMPS) {
    if (!inView(vis, lamp.x, lamp.y, 40)) continue;
    ctx.fillStyle = '#3a4652';
    ctx.fillRect(lamp.x - 2.5, lamp.y - 34, 5, 36);
    ctx.fillStyle = '#ffd98a';
    ctx.beginPath(); ctx.arc(lamp.x, lamp.y - 40, 7, 0, 6.29); ctx.fill();
    ctx.strokeStyle = '#3a4652'; ctx.lineWidth = 2.5;
    ctx.beginPath(); ctx.arc(lamp.x, lamp.y - 40, 9, 0, 6.29); ctx.stroke();
  }
}

// ---- Pickups and guidance ---------------------------------------------------------
function drawPickups(ctx, G, vis) {
  for (const coin of G.quests.roadCoins) {
    if (coin.taken || !inView(vis, coin.x, coin.y, 30)) continue;
    const bob = Math.sin(G.t * 3 + coin.phase) * 3;
    const squash = Math.abs(Math.cos(G.t * 2.6 + coin.phase)) * 0.55 + 0.45;
    ctx.fillStyle = 'rgba(0,0,0,0.18)';
    ctx.beginPath(); ctx.ellipse(coin.x, coin.y + 10, 9, 3.5, 0, 0, 6.29); ctx.fill();
    ctx.fillStyle = P.gold;
    ctx.beginPath(); ctx.ellipse(coin.x, coin.y + bob - 6, 10 * squash, 10, 0, 0, 6.29); ctx.fill();
    ctx.fillStyle = '#ffe9a3';
    ctx.beginPath(); ctx.ellipse(coin.x - 2, coin.y + bob - 9, 4 * squash, 4.5, 0, 0, 6.29); ctx.fill();
  }
  for (const shard of G.quests.shards) {
    if (shard.taken || !inView(vis, shard.x, shard.y, 60)) continue;
    const bob = Math.sin(G.t * 2.2 + shard.x) * 5;
    const glow = ctx.createRadialGradient(shard.x, shard.y + bob, 2, shard.x, shard.y + bob, 42);
    glow.addColorStop(0, 'rgba(255,170,80,0.55)');
    glow.addColorStop(1, 'rgba(255,140,66,0)');
    ctx.fillStyle = glow;
    ctx.beginPath(); ctx.arc(shard.x, shard.y + bob, 42, 0, 6.29); ctx.fill();
    ctx.save();
    ctx.translate(shard.x, shard.y + bob);
    ctx.rotate(Math.sin(G.t * 1.8 + shard.y) * 0.35);
    ctx.fillStyle = '#ffb347';
    ctx.beginPath();
    ctx.moveTo(0, -20); ctx.lineTo(11, 0); ctx.lineTo(0, 20); ctx.lineTo(-11, 0);
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#ffe3b3';
    ctx.beginPath();
    ctx.moveTo(0, -20); ctx.lineTo(11, 0); ctx.lineTo(0, 4); ctx.lineTo(-11, 0);
    ctx.closePath(); ctx.fill();
    ctx.restore();
    // A faint pillar of light so shards whisper from afar, sparkles orbiting.
    const pillar = ctx.createLinearGradient(shard.x, shard.y - 190, shard.x, shard.y);
    pillar.addColorStop(0, 'rgba(255,180,90,0)');
    pillar.addColorStop(1, `rgba(255,180,90,${0.16 + 0.07 * Math.sin(G.t * 2.6 + shard.x)})`);
    ctx.fillStyle = pillar;
    ctx.beginPath();
    ctx.moveTo(shard.x - 7, shard.y); ctx.lineTo(shard.x - 20, shard.y - 190);
    ctx.lineTo(shard.x + 20, shard.y - 190); ctx.lineTo(shard.x + 7, shard.y);
    ctx.closePath(); ctx.fill();
    for (let i = 0; i < 3; i++) {
      const a = G.t * 2.4 + i * 2.09 + shard.x;
      ctx.fillStyle = 'rgba(255,226,150,0.9)';
      ctx.beginPath();
      ctx.arc(shard.x + Math.cos(a) * 26, shard.y + bob + Math.sin(a) * 12, 2.6, 0, 6.29);
      ctx.fill();
    }
  }
}

// Dotted route + light beacon + bouncing marker at the quest target.
function drawRouteGuide(ctx, G) {
  const target = G.questTarget;
  if (!target) return;
  const p = G.player;
  const d = dist(p.x, p.y, target.x, target.y);
  if (d > 150) {
    ctx.save();
    ctx.lineCap = 'round';
    const mx0 = (p.x + target.x) / 2, my0 = (p.y + target.y) / 2 - Math.min(240, d * 0.16);
    ctx.strokeStyle = 'rgba(255,160,70,0.22)';
    ctx.lineWidth = 13;
    ctx.setLineDash([2, 26]); ctx.lineDashOffset = -G.t * 90;
    ctx.beginPath(); ctx.moveTo(p.x, p.y);
    ctx.quadraticCurveTo(mx0, my0, target.x, target.y); ctx.stroke();
    ctx.strokeStyle = 'rgba(255,226,150,0.95)';
    ctx.lineWidth = 5;
    ctx.setLineDash([2, 26]);
    ctx.lineDashOffset = -G.t * 90;
    ctx.beginPath();
    ctx.moveTo(p.x, p.y);
    const mx = (p.x + target.x) / 2, my = (p.y + target.y) / 2 - Math.min(240, d * 0.16);
    ctx.quadraticCurveTo(mx, my, target.x, target.y);
    ctx.stroke();
    ctx.restore();
  }
  // Beacon column of light.
  const grad = ctx.createLinearGradient(target.x, target.y - 340, target.x, target.y);
  grad.addColorStop(0, 'rgba(255,200,90,0)');
  grad.addColorStop(1, 'rgba(255,200,90,0.34)');
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.moveTo(target.x - 15, target.y);
  ctx.lineTo(target.x - 44, target.y - 340);
  ctx.lineTo(target.x + 44, target.y - 340);
  ctx.lineTo(target.x + 15, target.y);
  ctx.closePath(); ctx.fill();
  ctx.strokeStyle = `rgba(255,214,120,${0.65 + 0.3 * Math.sin(G.t * 4)})`;
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.ellipse(target.x, target.y, 52 + 8 * Math.sin(G.t * 4), 24 + 4 * Math.sin(G.t * 4), 0, 0, 6.29);
  ctx.stroke();
  // Bouncing exclamation marker.
  const bobY = target.y - 128 + Math.sin(G.t * 3.2) * 9;
  ctx.fillStyle = '#ff8c42';
  ctx.beginPath(); ctx.arc(target.x, bobY, 21, 0, 6.29); ctx.fill();
  ctx.strokeStyle = '#fff7e6'; ctx.lineWidth = 4; ctx.stroke();
  ctx.fillStyle = '#fff7e6';
  ctx.font = 'bold 30px Georgia, serif';
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillText(G.quests.stage === 'pickup' ? '!' : '★', target.x, bobY + 1);
}

// ---- Entities, depth-sorted ---------------------------------------------------------
function drawEntities(ctx, G, vis, light) {
  const drawables = [];
  for (const boat of MOORED_BOATS) drawables.push({ y: boat.y, draw: () => drawBoat(ctx, boat.x, boat.y, boat.rot, boat.hull, boat.sail, G.t, false) });
  if (G.player.mode !== 'boat') {
    const b = G.vehicles.boat;
    drawables.push({ y: b.y, draw: () => drawBoat(ctx, b.x, b.y, b.facing, '#c65b3f', '#fff3da', G.t, true) });
  }
  for (const rock of ROCKS) if (inView(vis, rock.x, rock.y, 60)) drawables.push({ y: rock.y, draw: () => drawRock(ctx, rock) });
  for (const tree of TREES) if (inView(vis, tree.x, tree.y, 90)) drawables.push({ y: tree.y, draw: () => drawTree(ctx, tree, G.t) });
  for (const b of BUILDINGS) if (inView(vis, b.x, b.y, 220)) drawables.push({ y: b.y + b.h * 0.4, draw: () => drawBuilding(ctx, b, G, light) });
  drawables.push({ y: 470, draw: () => drawLighthouse(ctx, G, light) });
  drawables.push({ y: 560, draw: () => drawWindmill(ctx, G, light) });
  drawables.push({ y: 1860, draw: () => drawShrine(ctx, G, light) });
  for (const v of G.villagers) drawables.push({ y: v.y + 24, draw: () => drawVillager(ctx, v, G) });
  if (G.player.mode !== 'bike') {
    const b = G.vehicles.bike;
    drawables.push({ y: b.y, draw: () => drawMotorcycle(ctx, b.x, b.y, b.facing, false) });
  }
  drawables.push({ y: G.player.y + 46, draw: () => drawPlayer(ctx, G) });
  drawables.sort((a, b) => a.y - b.y);
  for (const d of drawables) d.draw();
}

function shadow(ctx, x, y, rx, ry, alpha = 0.22) {
  // Shadows stretch long and eastward as the sun drops.
  const stretch = 1 + LIGHT.golden * 1.5;
  ctx.fillStyle = `rgba(24,38,44,${alpha * (1 - LIGHT.darkness * 0.55)})`;
  ctx.beginPath();
  ctx.ellipse(x + rx * 0.35 * stretch, y + ry * 0.55, rx * stretch, ry, 0.12 * LIGHT.golden, 0, 6.29);
  ctx.fill();
}

function drawTree(ctx, tree, t) {
  const s = tree.s;
  shadow(ctx, tree.x, tree.y, 30 * s, 11 * s);
  ctx.fillStyle = P.woodDark;
  ctx.fillRect(tree.x - 4 * s, tree.y - 16 * s, 8 * s, 18 * s);
  const sway = Math.sin(t * 1.3 + tree.seed * 7) * 2.2 * s;
  if (tree.kind === 'pine') {
    const tiers = [[46, 6], [36, -34], [25, -70]];
    tiers.forEach(([w, dy], i) => {
      ctx.fillStyle = i === 2 ? P.pine : mixColor(P.pineDark, P.pine, i * 0.4);
      ctx.beginPath();
      ctx.moveTo(tree.x + sway * (i + 1) * 0.5, tree.y + (dy - 52) * s);
      ctx.lineTo(tree.x + w * s, tree.y + dy * s);
      ctx.lineTo(tree.x - w * s, tree.y + dy * s);
      ctx.closePath(); ctx.fill();
      // Sunlit western edge of each tier.
      ctx.strokeStyle = `rgba(190,230,170,${0.25 + LIGHT.golden * 0.35})`;
      ctx.lineWidth = 2.6 * s; ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(tree.x + sway * (i + 1) * 0.5, tree.y + (dy - 52) * s);
      ctx.lineTo(tree.x - w * s, tree.y + dy * s);
      ctx.stroke();
    });
  } else {
    const dark = tree.kind === 'blossom' ? P.blossomDark : P.leaf;
    const lightC = tree.kind === 'blossom' ? P.blossom : P.leafLight;
    const blobs = [[0, -58, 40], [-30, -38, 30], [30, -38, 30], [-14, -76, 30], [16, -74, 28]];
    for (const [dx, dy, r] of blobs) {
      ctx.fillStyle = dark;
      ctx.beginPath(); ctx.arc(tree.x + dx * s + sway, tree.y + dy * s, r * s, 0, 6.29); ctx.fill();
    }
    for (const [dx, dy, r] of blobs) {
      ctx.fillStyle = lightC;
      ctx.beginPath(); ctx.arc(tree.x + (dx - 7) * s + sway, tree.y + (dy - 8) * s, r * 0.68 * s, 0, 6.29); ctx.fill();
    }
    // Golden rim light on the sunward (north-west) edge of the canopy.
    if (LIGHT.golden > 0.05 || LIGHT.darkness < 0.3) {
      ctx.strokeStyle = `rgba(255,214,140,${0.16 + LIGHT.golden * 0.4})`;
      ctx.lineWidth = 3.4 * s; ctx.lineCap = 'round';
      for (const [dx, dy, r] of blobs.slice(0, 3)) {
        ctx.beginPath();
        ctx.arc(tree.x + dx * s + sway, tree.y + dy * s, r * s - 2, Math.PI * 0.95, Math.PI * 1.55);
        ctx.stroke();
      }
    }
    if (tree.kind === 'leaf') { // ember-fruit dots
      ctx.fillStyle = 'rgba(255,157,92,0.9)';
      const rng = makeRng(tree.seed * 313 | 0);
      for (let i = 0; i < 6; i++) {
        ctx.beginPath();
        ctx.arc(tree.x + (rng() - 0.5) * 74 * s + sway, tree.y - (30 + rng() * 58) * s, 3 * s, 0, 6.29);
        ctx.fill();
      }
    }
    if (tree.kind === 'blossom') {
      ctx.fillStyle = 'rgba(255,240,245,0.9)';
      const rng = makeRng(tree.seed * 100 | 0);
      for (let i = 0; i < 9; i++) {
        ctx.beginPath();
        ctx.arc(tree.x + (rng() - 0.5) * 76 * s + sway, tree.y - (34 + rng() * 58) * s, 3.4 * s, 0, 6.29);
        ctx.fill();
      }
    }
  }
}

function drawRock(ctx, rock) {
  shadow(ctx, rock.x, rock.y, 22 * rock.s, 8 * rock.s);
  ctx.fillStyle = P.stone;
  ctx.beginPath();
  ctx.moveTo(rock.x - 24 * rock.s, rock.y);
  ctx.lineTo(rock.x - 12 * rock.s, rock.y - 22 * rock.s);
  ctx.lineTo(rock.x + 8 * rock.s, rock.y - 28 * rock.s);
  ctx.lineTo(rock.x + 24 * rock.s, rock.y - 8 * rock.s);
  ctx.lineTo(rock.x + 18 * rock.s, rock.y + 2 * rock.s);
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.35)';
  ctx.beginPath();
  ctx.moveTo(rock.x - 12 * rock.s, rock.y - 22 * rock.s);
  ctx.lineTo(rock.x + 8 * rock.s, rock.y - 28 * rock.s);
  ctx.lineTo(rock.x + 2 * rock.s, rock.y - 10 * rock.s);
  ctx.closePath(); ctx.fill();
}

function drawBuilding(ctx, b, G, light) {
  const { x, y, w, h } = b;
  shadow(ctx, x, y + h * 0.42, w * 0.62, h * 0.24, 0.26);
  if (b.kind === 'tower') return drawTower(ctx, b, light);
  if (b.kind === 'stall') return drawStall(ctx, b, G);
  const wallH = h * 0.62;
  // Walls with timber framing.
  ctx.fillStyle = b.kind === 'barn' || b.kind === 'warehouse' ? '#e8d3ae' : P.cream;
  ctx.beginPath(); ctx.roundRect(x - w / 2, y - wallH, w, wallH + h * 0.34, 6); ctx.fill();
  ctx.strokeStyle = 'rgba(122,82,48,0.55)'; ctx.lineWidth = 4;
  ctx.strokeRect(x - w / 2 + 3, y - wallH + 3, w - 6, wallH + h * 0.34 - 6);
  ctx.beginPath();
  ctx.moveTo(x - w / 2, y - wallH * 0.35); ctx.lineTo(x + w / 2, y - wallH * 0.35);
  ctx.moveTo(x, y - wallH); ctx.lineTo(x, y + h * 0.34);
  ctx.stroke();
  // Roof: two slabs meeting at a ridge, overhanging the walls.
  const roofTop = y - wallH - h * 0.52;
  ctx.fillStyle = mixColor(b.roof, '#000000', 0.16);
  ctx.beginPath();
  ctx.moveTo(x - w * 0.62, y - wallH + 8);
  ctx.lineTo(x - w * 0.16, roofTop);
  ctx.lineTo(x + w * 0.62, y - wallH + 8);
  ctx.lineTo(x + w * 0.44, y - wallH + 26);
  ctx.lineTo(x - w * 0.44, y - wallH + 26);
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = b.roof;
  ctx.beginPath();
  ctx.moveTo(x - w * 0.62, y - wallH + 8);
  ctx.lineTo(x - w * 0.16, roofTop);
  ctx.lineTo(x + w * 0.30, roofTop + h * 0.10);
  ctx.lineTo(x + w * 0.16, y - wallH + 22);
  ctx.lineTo(x - w * 0.44, y - wallH + 22);
  ctx.closePath(); ctx.fill();
  // Roof tile lines.
  ctx.strokeStyle = 'rgba(0,0,0,0.16)'; ctx.lineWidth = 3;
  for (let i = 1; i < 4; i++) {
    const t = i / 4;
    ctx.beginPath();
    ctx.moveTo(lerp(x - w * 0.62, x - w * 0.16, t), lerp(y - wallH + 8, roofTop, t));
    ctx.lineTo(lerp(x - w * 0.44, x + w * 0.30, t), lerp(y - wallH + 22, roofTop + h * 0.10, t));
    ctx.stroke();
  }
  // Chimney with drifting smoke.
  if (b.kind === 'house' || b.kind === 'inn') {
    const cx = x + w * 0.30, cy = roofTop + h * 0.16;
    ctx.fillStyle = P.stoneDark;
    ctx.fillRect(cx - 8, cy - 26, 16, 30);
    for (let i = 0; i < 4; i++) {
      const ph = (G.t * 0.24 + i * 0.25 + (x % 7) * 0.13) % 1;
      ctx.fillStyle = `rgba(250,248,244,${0.34 * (1 - ph)})`;
      ctx.beginPath();
      ctx.arc(cx + ph * 34, cy - 34 - ph * 52, 7 + ph * 13, 0, 6.29);
      ctx.fill();
    }
  }
  // Door and warm windows.
  ctx.fillStyle = P.woodDark;
  ctx.beginPath(); ctx.roundRect(x - 13, y + h * 0.34 - 44, 26, 44, 10); ctx.fill();
  ctx.fillStyle = P.gold;
  ctx.beginPath(); ctx.arc(x + 7, y + h * 0.34 - 22, 3, 0, 6.29); ctx.fill();
  const lit = light.darkness > 0.18;
  if (lit) { // warm light spilling from the windows onto the ground
    for (const wx of [x - w * 0.32, x + w * 0.32]) {
      const pool = ctx.createRadialGradient(wx, y + h * 0.4, 4, wx, y + h * 0.4, w * 0.55);
      pool.addColorStop(0, `rgba(255,205,120,${0.22 * light.darkness + 0.05})`);
      pool.addColorStop(1, 'rgba(255,205,120,0)');
      ctx.fillStyle = pool;
      ctx.beginPath(); ctx.ellipse(wx, y + h * 0.4, w * 0.55, h * 0.3, 0, 0, 6.29); ctx.fill();
    }
  }
  for (const wx of [x - w * 0.32, x + w * 0.32]) {
    ctx.fillStyle = lit ? '#ffd98a' : '#bfe0ea';
    ctx.beginPath(); ctx.roundRect(wx - 12, y - wallH * 0.55, 24, 28, 4); ctx.fill();
    ctx.strokeStyle = P.timber; ctx.lineWidth = 3; ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(wx, y - wallH * 0.55); ctx.lineTo(wx, y - wallH * 0.55 + 28);
    ctx.moveTo(wx - 12, y - wallH * 0.55 + 14); ctx.lineTo(wx + 12, y - wallH * 0.55 + 14);
    ctx.stroke();
    // Flower box under the sill.
    ctx.fillStyle = P.woodDark;
    ctx.fillRect(wx - 14, y - wallH * 0.55 + 29, 28, 7);
    for (let i = 0; i < 4; i++) {
      ctx.fillStyle = ['#f2a7bb', '#ff9d76', '#f6e27a', '#e07f9d'][(i + (x | 0)) % 4];
      ctx.beginPath(); ctx.arc(wx - 10 + i * 7, y - wallH * 0.55 + 28, 3.4, 0, 6.29); ctx.fill();
    }
  }
  // Ridge highlight and a lantern swinging by the door.
  ctx.strokeStyle = `rgba(255,240,210,${0.35 + light.golden * 0.4})`;
  ctx.lineWidth = 3.5; ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(x - w * 0.16, roofTop); ctx.lineTo(x + w * 0.30, roofTop + h * 0.10);
  ctx.stroke();
  const dlx = x + 24, dly = y + h * 0.34 - 40 + Math.sin(G.t * 2.2 + x) * 2;
  ctx.strokeStyle = P.woodDark; ctx.lineWidth = 2.5;
  ctx.beginPath(); ctx.moveTo(x + 14, y + h * 0.34 - 52); ctx.lineTo(dlx, dly - 9); ctx.stroke();
  ctx.fillStyle = lit ? '#ffd98a' : '#e8dcc0';
  ctx.beginPath(); ctx.roundRect(dlx - 6, dly - 8, 12, 16, 4); ctx.fill();
  ctx.strokeStyle = '#8a6d3b'; ctx.stroke();
  if (b.kind === 'inn') { // hanging sign
    ctx.strokeStyle = P.woodDark; ctx.lineWidth = 4;
    ctx.beginPath(); ctx.moveTo(x + w / 2, y - wallH + 16); ctx.lineTo(x + w / 2 + 30, y - wallH + 16); ctx.stroke();
    ctx.fillStyle = '#7a4a6d';
    ctx.beginPath(); ctx.roundRect(x + w / 2 + 8, y - wallH + 18, 40, 34, 6); ctx.fill();
    ctx.fillStyle = '#ffd98a'; ctx.font = 'bold 20px Georgia, serif';
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText('☾', x + w / 2 + 28, y - wallH + 36);
  }
}

function drawTower(ctx, b, light) {
  const { x, y } = b;
  ctx.fillStyle = '#d9d2c2';
  ctx.beginPath();
  ctx.moveTo(x - 38, y + 36); ctx.lineTo(x - 28, y - 110); ctx.lineTo(x + 28, y - 110); ctx.lineTo(x + 38, y + 36);
  ctx.closePath(); ctx.fill();
  ctx.strokeStyle = 'rgba(110,120,127,0.6)'; ctx.lineWidth = 3;
  for (let i = 0; i < 4; i++) {
    const yy = y - 80 + i * 34;
    ctx.beginPath(); ctx.moveTo(x - 34 + i * 2, yy); ctx.lineTo(x + 34 - i * 2, yy); ctx.stroke();
  }
  ctx.fillStyle = light.darkness > 0.18 ? '#ffd98a' : '#bfe0ea';
  ctx.beginPath(); ctx.roundRect(x - 11, y - 88, 22, 30, 9); ctx.fill();
  ctx.strokeStyle = P.timber; ctx.stroke();
  // Conical plum roof + telescope.
  ctx.fillStyle = b.roof;
  ctx.beginPath();
  ctx.moveTo(x - 48, y - 106); ctx.lineTo(x, y - 176); ctx.lineTo(x + 48, y - 106);
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = P.gold;
  ctx.beginPath(); ctx.arc(x, y - 180, 7, 0, 6.29); ctx.fill();
  ctx.strokeStyle = '#8a6d3b'; ctx.lineWidth = 9; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(x + 18, y - 118); ctx.lineTo(x + 62, y - 148); ctx.stroke();
  ctx.fillStyle = P.woodDark;
  ctx.beginPath(); ctx.roundRect(x - 12, y - 6, 24, 42, 9); ctx.fill();
}

function drawStall(ctx, b, G) {
  const { x, y, w } = b;
  ctx.fillStyle = P.wood;
  ctx.fillRect(x - w / 2, y - 8, w, 34);
  ctx.fillStyle = '#e8d3ae';
  ctx.fillRect(x - w / 2, y - 16, w, 12);
  // Striped awning.
  for (let i = 0; i < 6; i++) {
    ctx.fillStyle = i % 2 ? '#fff3da' : b.roof;
    ctx.beginPath();
    ctx.moveTo(x - w * 0.62 + i * w * 0.207, y - 30);
    ctx.lineTo(x - w * 0.50 + i * w * 0.207, y - 72);
    ctx.lineTo(x - w * 0.50 + (i + 1) * w * 0.207, y - 72);
    ctx.lineTo(x - w * 0.62 + (i + 1) * w * 0.207, y - 30);
    ctx.closePath(); ctx.fill();
  }
  ctx.strokeStyle = P.woodDark; ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.moveTo(x - w * 0.56, y - 30); ctx.lineTo(x - w * 0.56, y + 26);
  ctx.moveTo(x + w * 0.56, y - 30); ctx.lineTo(x + w * 0.56, y + 26);
  ctx.stroke();
  // Goods: glowing lanterns / fruit piles.
  const goods = ['#ff8c42', '#f4c542', '#e07f9d', '#79bd63'];
  goods.forEach((c, i) => {
    ctx.fillStyle = c;
    ctx.beginPath(); ctx.arc(x - w * 0.32 + i * w * 0.21, y - 22, 9, 0, 6.29); ctx.fill();
  });
}

function drawLighthouse(ctx, G, light) {
  const { x, y } = LANDMARKS.lighthouse;
  shadow(ctx, x, y + 30, 74, 24, 0.3);
  // Rocky plinth.
  ctx.fillStyle = P.stone;
  ctx.beginPath(); ctx.ellipse(x, y + 34, 86, 34, 0, 0, 6.29); ctx.fill();
  ctx.fillStyle = P.stoneDark;
  ctx.beginPath(); ctx.ellipse(x - 30, y + 40, 40, 18, 0.2, 0, 6.29); ctx.fill();
  // Tapered striped tower.
  const topY = y - 268, baseHalf = 46, topHalf = 27;
  const stripes = ['#f6ead2', '#c65b3f', '#f6ead2', '#c65b3f', '#f6ead2'];
  stripes.forEach((c, i) => {
    const t0 = i / stripes.length, t1 = (i + 1) / stripes.length;
    const y0 = lerp(y + 30, topY, t0), y1 = lerp(y + 30, topY, t1);
    const h0 = lerp(baseHalf, topHalf, t0), h1 = lerp(baseHalf, topHalf, t1);
    ctx.fillStyle = c;
    ctx.beginPath();
    ctx.moveTo(x - h0, y0); ctx.lineTo(x - h1, y1); ctx.lineTo(x + h1, y1); ctx.lineTo(x + h0, y0);
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = 'rgba(0,0,0,0.10)';
    ctx.beginPath();
    ctx.moveTo(x + h0 * 0.35, y0); ctx.lineTo(x + h1 * 0.35, y1); ctx.lineTo(x + h1, y1); ctx.lineTo(x + h0, y0);
    ctx.closePath(); ctx.fill();
  });
  // Door + windows up the tower.
  ctx.fillStyle = P.woodDark;
  ctx.beginPath(); ctx.roundRect(x - 12, y - 12, 24, 42, 10); ctx.fill();
  for (const wy of [y - 90, y - 160, y - 224]) {
    ctx.fillStyle = light.darkness > 0.18 ? '#ffd98a' : '#bfe0ea';
    ctx.beginPath(); ctx.roundRect(x - 8, wy, 16, 22, 7); ctx.fill();
    ctx.strokeStyle = P.timber; ctx.lineWidth = 2.5; ctx.stroke();
  }
  // Gallery, lamp room, cap.
  ctx.fillStyle = '#3a4652';
  ctx.beginPath(); ctx.roundRect(x - 42, topY - 14, 84, 16, 5); ctx.fill();
  ctx.strokeStyle = '#3a4652'; ctx.lineWidth = 3;
  for (let i = -3; i <= 3; i++) {
    ctx.beginPath(); ctx.moveTo(x + i * 12, topY - 14); ctx.lineTo(x + i * 12, topY - 34); ctx.stroke();
  }
  ctx.beginPath(); ctx.moveTo(x - 42, topY - 34); ctx.lineTo(x + 42, topY - 34); ctx.stroke();
  const lampOn = G.lampLit || light.darkness > 0.42;
  ctx.fillStyle = lampOn ? '#ffe9a3' : '#bfe0ea';
  ctx.beginPath(); ctx.roundRect(x - 24, topY - 78, 48, 46, 6); ctx.fill();
  ctx.strokeStyle = '#3a4652'; ctx.lineWidth = 4; ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(x, topY - 78); ctx.lineTo(x, topY - 32);
  ctx.moveTo(x - 24, topY - 55); ctx.lineTo(x + 24, topY - 55);
  ctx.stroke();
  ctx.fillStyle = '#c65b3f';
  ctx.beginPath();
  ctx.moveTo(x - 36, topY - 76); ctx.lineTo(x, topY - 122); ctx.lineTo(x + 36, topY - 76);
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = P.gold;
  ctx.beginPath(); ctx.arc(x, topY - 126, 7, 0, 6.29); ctx.fill();
  G._lampPos = { x, y: topY - 55, on: lampOn };
}

function drawWindmill(ctx, G, light) {
  const { x, y } = LANDMARKS.windmill;
  shadow(ctx, x, y + 40, 84, 26, 0.28);
  // Tapered stone tower.
  const grad = ctx.createLinearGradient(x - 60, y, x + 60, y);
  grad.addColorStop(0, '#e3d7bd'); grad.addColorStop(1, '#c4b28d');
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.moveTo(x - 58, y + 44); ctx.lineTo(x - 34, y - 168); ctx.lineTo(x + 34, y - 168); ctx.lineTo(x + 58, y + 44);
  ctx.closePath(); ctx.fill();
  ctx.strokeStyle = 'rgba(122,82,48,0.4)'; ctx.lineWidth = 3;
  for (let i = 0; i < 5; i++) {
    const yy = y - 130 + i * 40, hw = lerp(38, 54, i / 4);
    ctx.beginPath(); ctx.moveTo(x - hw, yy); ctx.lineTo(x + hw, yy); ctx.stroke();
  }
  ctx.fillStyle = P.woodDark;
  ctx.beginPath(); ctx.roundRect(x - 14, y - 2, 28, 46, 11); ctx.fill();
  ctx.fillStyle = light.darkness > 0.18 ? '#ffd98a' : '#bfe0ea';
  ctx.beginPath(); ctx.roundRect(x - 10, y - 120, 20, 26, 8); ctx.fill();
  ctx.strokeStyle = P.timber; ctx.stroke();
  // Cap and four lattice sails, turning in the sea wind.
  ctx.fillStyle = '#8a5a3b';
  ctx.beginPath();
  ctx.moveTo(x - 46, y - 164); ctx.lineTo(x, y - 224); ctx.lineTo(x + 46, y - 164);
  ctx.closePath(); ctx.fill();
  const hubX = x, hubY = y - 176;
  const rot = G.t * 0.55;
  for (let i = 0; i < 4; i++) {
    ctx.save();
    ctx.translate(hubX, hubY); ctx.rotate(rot + i * Math.PI / 2);
    ctx.fillStyle = 'rgba(255,243,218,0.92)';
    ctx.beginPath();
    ctx.moveTo(0, 0); ctx.lineTo(16, -34); ctx.lineTo(34, -138); ctx.lineTo(6, -146);
    ctx.closePath(); ctx.fill();
    ctx.strokeStyle = 'rgba(122,82,48,0.75)'; ctx.lineWidth = 3.5;
    ctx.stroke();
    ctx.beginPath();
    for (let j = 1; j < 4; j++) {
      const t = j / 4;
      ctx.moveTo(lerp(0, 6, t), lerp(0, -146, t));
      ctx.lineTo(lerp(16, 34, t), lerp(-34, -138, t));
    }
    ctx.stroke();
    ctx.restore();
  }
  ctx.fillStyle = P.woodDark;
  ctx.beginPath(); ctx.arc(hubX, hubY, 13, 0, 6.29); ctx.fill();
  ctx.fillStyle = P.gold;
  ctx.beginPath(); ctx.arc(hubX, hubY, 6, 0, 6.29); ctx.fill();
  // Hay bales at its feet.
  for (const [hx, hy] of [[x - 110, y + 60], [x + 120, y + 48], [x + 84, y + 88]]) {
    ctx.fillStyle = '#e8c85a';
    ctx.beginPath(); ctx.arc(hx, hy, 24, 0, 6.29); ctx.fill();
    ctx.strokeStyle = 'rgba(160,120,40,0.7)'; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.arc(hx, hy, 15, 0, 6.29); ctx.stroke();
    ctx.beginPath(); ctx.arc(hx, hy, 7, 0, 6.29); ctx.stroke();
  }
}

function drawShrine(ctx, G, light) {
  const { x, y } = LANDMARKS.shrine;
  shadow(ctx, x, y + 52, 130, 30, 0.26);
  // Stone terrace and steps.
  ctx.fillStyle = '#b9bfae';
  ctx.beginPath(); ctx.ellipse(x, y + 44, 150, 52, 0, 0, 6.29); ctx.fill();
  ctx.fillStyle = '#a3ab97';
  ctx.beginPath(); ctx.ellipse(x, y + 36, 122, 42, 0, 0, 6.29); ctx.fill();
  for (let i = 0; i < 3; i++) {
    ctx.fillStyle = i % 2 ? '#98a18c' : '#aeb69f';
    ctx.fillRect(x - 44 + i * 6, y + 58 + i * 13, 88 - i * 12, 12);
  }
  // Twin pillars and the great curved lintel.
  for (const px of [x - 78, x + 78]) {
    const grad = ctx.createLinearGradient(px - 16, y, px + 16, y);
    grad.addColorStop(0, '#b34a38'); grad.addColorStop(1, '#8f3828');
    ctx.fillStyle = grad;
    ctx.beginPath(); ctx.roundRect(px - 16, y - 168, 32, 212, 8); ctx.fill();
    ctx.fillStyle = '#6e787f';
    ctx.fillRect(px - 22, y + 36, 44, 14);
  }
  ctx.fillStyle = '#a8432f';
  ctx.beginPath();
  ctx.moveTo(x - 138, y - 196);
  ctx.quadraticCurveTo(x, y - 238, x + 138, y - 196);
  ctx.lineTo(x + 138, y - 168);
  ctx.quadraticCurveTo(x, y - 206, x - 138, y - 168);
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#8f3828';
  ctx.fillRect(x - 104, y - 150, 208, 20);
  ctx.fillRect(x - 10, y - 196, 20, 66);
  // Hanging bell and lanterns.
  const sway = Math.sin(G.t * 1.4) * 4;
  ctx.strokeStyle = P.woodDark; ctx.lineWidth = 4;
  ctx.beginPath(); ctx.moveTo(x, y - 130); ctx.lineTo(x + sway, y - 96); ctx.stroke();
  ctx.fillStyle = '#c9a24d';
  ctx.beginPath();
  ctx.moveTo(x + sway - 22, y - 62);
  ctx.quadraticCurveTo(x + sway - 18, y - 98, x + sway, y - 100);
  ctx.quadraticCurveTo(x + sway + 18, y - 98, x + sway + 22, y - 62);
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#a8823a';
  ctx.fillRect(x + sway - 24, y - 64, 48, 7);
  for (const lx of [x - 78, x + 78]) {
    const ly = y - 128 + Math.sin(G.t * 2 + lx) * 3;
    ctx.strokeStyle = P.woodDark; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.moveTo(lx, y - 150); ctx.lineTo(lx, ly - 14); ctx.stroke();
    ctx.fillStyle = '#ff9d5c';
    ctx.beginPath(); ctx.ellipse(lx, ly, 15, 19, 0, 0, 6.29); ctx.fill();
    ctx.strokeStyle = 'rgba(143,56,40,0.8)'; ctx.lineWidth = 2;
    for (const off of [-8, 0, 8]) {
      ctx.beginPath(); ctx.ellipse(lx + off * 0.4, ly, Math.max(3, 15 - Math.abs(off)), 19, 0, 0, 6.29); ctx.stroke();
    }
  }
  // Stone lanterns flanking the steps.
  for (const lx of [x - 128, x + 128]) {
    ctx.fillStyle = P.stoneDark;
    ctx.fillRect(lx - 6, y + 6, 12, 44);
    ctx.fillStyle = light.darkness > 0.18 ? '#ffd98a' : '#d9d2c2';
    ctx.beginPath(); ctx.roundRect(lx - 14, y - 22, 28, 28, 4); ctx.fill();
    ctx.fillStyle = P.stone;
    ctx.beginPath();
    ctx.moveTo(lx - 22, y - 22); ctx.lineTo(lx, y - 42); ctx.lineTo(lx + 22, y - 22);
    ctx.closePath(); ctx.fill();
  }
}

// ---- People and vehicles -----------------------------------------------------------
function drawPerson(ctx, x, y, facing, coat, hat, walkCycle, moving, scale = 1, seated = false) {
  shadow(ctx, x, y + 4, 17 * scale, 7 * scale);
  const bob = moving ? Math.abs(Math.sin(walkCycle)) * 3.4 : Math.sin(walkCycle * 0.4) * 0.8;
  const legSwing = moving ? Math.sin(walkCycle) * 9 : 0;
  ctx.strokeStyle = '#3c4a57'; ctx.lineWidth = 7 * scale; ctx.lineCap = 'round';
  ctx.beginPath();
  if (seated) { // bent knees either side of the tank / thwart
    ctx.moveTo(x - 6 * scale, y - 14 * scale - bob);
    ctx.lineTo(x - 17 * scale, y - 4 * scale - bob);
    ctx.lineTo(x - 15 * scale, y + 6 * scale);
    ctx.moveTo(x + 6 * scale, y - 14 * scale - bob);
    ctx.lineTo(x + 17 * scale, y - 4 * scale - bob);
    ctx.lineTo(x + 15 * scale, y + 6 * scale);
  } else {
    ctx.moveTo(x - 5 * scale, y - 12 * scale - bob);
    ctx.lineTo(x - 5 * scale + legSwing * scale, y + 2 * scale);
    ctx.moveTo(x + 5 * scale, y - 12 * scale - bob);
    ctx.lineTo(x + 5 * scale - legSwing * scale, y + 2 * scale);
  }
  ctx.stroke();
  // Coat body.
  ctx.fillStyle = coat;
  ctx.beginPath();
  ctx.moveTo(x - 13 * scale, y - 8 * scale - bob);
  ctx.quadraticCurveTo(x - 14 * scale, y - 34 * scale - bob, x, y - 36 * scale - bob);
  ctx.quadraticCurveTo(x + 14 * scale, y - 34 * scale - bob, x + 13 * scale, y - 8 * scale - bob);
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.35)';
  ctx.fillRect(x - 2 * scale, y - 34 * scale - bob, 4 * scale, 24 * scale);
  // Arms swing opposite the legs.
  ctx.strokeStyle = coat; ctx.lineWidth = 6.5 * scale;
  ctx.beginPath();
  ctx.moveTo(x - 11 * scale, y - 30 * scale - bob);
  ctx.lineTo(x - 15 * scale - legSwing * 0.7 * scale, y - 12 * scale - bob);
  ctx.moveTo(x + 11 * scale, y - 30 * scale - bob);
  ctx.lineTo(x + 15 * scale + legSwing * 0.7 * scale, y - 12 * scale - bob);
  ctx.stroke();
  // Head, hair, hat.
  ctx.fillStyle = '#f2c49b';
  ctx.beginPath(); ctx.arc(x, y - 45 * scale - bob, 11 * scale, 0, 6.29); ctx.fill();
  ctx.fillStyle = '#5a3d28';
  ctx.beginPath(); ctx.arc(x, y - 49 * scale - bob, 11 * scale, Math.PI, 6.29); ctx.fill();
  if (hat) {
    ctx.fillStyle = hat;
    ctx.beginPath(); ctx.ellipse(x, y - 52 * scale - bob, 15 * scale, 5 * scale, 0, 0, 6.29); ctx.fill();
    ctx.beginPath(); ctx.arc(x, y - 53 * scale - bob, 9.5 * scale, Math.PI, 6.29); ctx.fill();
  }
  // Eyes look toward facing (only when roughly facing the camera).
  const lookX = Math.cos(facing) * 3.4 * scale;
  const lookY = Math.sin(facing) * 1.6 * scale;
  if (Math.sin(facing) > -0.55) {
    ctx.fillStyle = '#22303c';
    ctx.beginPath(); ctx.arc(x - 4 * scale + lookX, y - 44 * scale - bob + lookY, 1.7 * scale, 0, 6.29); ctx.fill();
    ctx.beginPath(); ctx.arc(x + 4 * scale + lookX, y - 44 * scale - bob + lookY, 1.7 * scale, 0, 6.29); ctx.fill();
  }
  return bob;
}

function drawVillager(ctx, v, G) {
  drawPerson(ctx, v.x, v.y, v.facing, v.coat, v.hat, G.t * 2 + v.x, false, 1.3);
  // Name plate when the courier is near.
  if (dist(G.player.x, G.player.y, v.x, v.y) < 300) {
    ctx.font = '600 15px Georgia, serif';
    const w = ctx.measureText(v.name).width + 18;
    ctx.fillStyle = 'rgba(24,36,46,0.72)';
    ctx.beginPath(); ctx.roundRect(v.x - w / 2, v.y - 92, w, 24, 12); ctx.fill();
    ctx.fillStyle = '#fff7e6';
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText(v.name, v.x, v.y - 79);
  }
}

function drawMotorcycle(ctx, x, y, facing, withRider) {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(1.62, 1.95);
  shadow(ctx, 0, 10, 46, 14, 0.30);
  ctx.rotate(facing);
  // Wheels poking out fore and aft.
  for (const wx of [-36, 38]) {
    ctx.fillStyle = '#26313b';
    ctx.beginPath(); ctx.ellipse(wx, 0, 16, 9, 0, 0, 6.29); ctx.fill();
    ctx.fillStyle = '#c8d2d8';
    ctx.beginPath(); ctx.ellipse(wx, 0, 6.5, 3.8, 0, 0, 6.29); ctx.fill();
  }
  // Courier-red bodywork: a fat teardrop fairing, readable from above.
  ctx.fillStyle = '#b34a38';
  ctx.beginPath();
  ctx.moveTo(-34, -13);
  ctx.quadraticCurveTo(6, -19, 34, -8);
  ctx.quadraticCurveTo(46, 0, 34, 8);
  ctx.quadraticCurveTo(6, 19, -34, 13);
  ctx.quadraticCurveTo(-44, 0, -34, -13);
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#d96a4a';
  ctx.beginPath();
  ctx.moveTo(-30, -10);
  ctx.quadraticCurveTo(4, -15, 30, -6);
  ctx.quadraticCurveTo(38, 0, 30, 5);
  ctx.quadraticCurveTo(2, 12, -30, 8);
  ctx.quadraticCurveTo(-38, 0, -30, -10);
  ctx.closePath(); ctx.fill();
  // Cream racing stripe and tank cap.
  ctx.fillStyle = '#fff3da';
  ctx.beginPath(); ctx.ellipse(10, 0, 20, 4.6, 0, 0, 6.29); ctx.fill();
  ctx.fillStyle = '#8a6d3b';
  ctx.beginPath(); ctx.arc(16, 0, 4.4, 0, 6.29); ctx.fill();
  // Leather seat.
  ctx.fillStyle = '#5a3d28';
  ctx.beginPath(); ctx.roundRect(-30, -9, 26, 18, 8); ctx.fill();
  // Parcel crate strapped behind the seat.
  ctx.fillStyle = '#d9a45b';
  ctx.beginPath(); ctx.roundRect(-58, -15, 27, 30, 5); ctx.fill();
  ctx.strokeStyle = '#9a6b40'; ctx.lineWidth = 3;
  ctx.strokeRect(-58, -15, 27, 30);
  ctx.beginPath();
  ctx.moveTo(-58, 0); ctx.lineTo(-31, 0);
  ctx.moveTo(-44.5, -15); ctx.lineTo(-44.5, 15);
  ctx.stroke();
  ctx.fillStyle = '#fff7e6';
  ctx.fillRect(-52, -9, 15, 8);
  // Handlebar and glowing headlamp.
  ctx.strokeStyle = '#3a4652'; ctx.lineWidth = 5.5; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(30, -15); ctx.lineTo(30, 15); ctx.stroke();
  ctx.fillStyle = '#ffe9a3';
  ctx.beginPath(); ctx.arc(44, 0, 7.5, 0, 6.29); ctx.fill();
  ctx.strokeStyle = '#8a6d3b'; ctx.lineWidth = 2.5; ctx.stroke();
  ctx.restore();
}

function drawBoat(ctx, x, y, facing, hull, sail, t, isPlayerBoat) {
  const bob = Math.sin(t * 1.7 + x * 0.01) * 3;
  ctx.save();
  ctx.translate(x, y + bob);
  ctx.fillStyle = 'rgba(240,255,250,0.28)';
  ctx.beginPath(); ctx.ellipse(0, 10, 62, 20, facing, 0, 6.29); ctx.fill();
  ctx.rotate(facing);
  // Hull.
  ctx.fillStyle = hull;
  ctx.beginPath();
  ctx.moveTo(-52, -17); ctx.lineTo(34, -17);
  ctx.quadraticCurveTo(64, -8, 70, 0);
  ctx.quadraticCurveTo(64, 8, 34, 17);
  ctx.lineTo(-52, 17);
  ctx.quadraticCurveTo(-62, 0, -52, -17);
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#e8d3ae';
  ctx.beginPath();
  ctx.moveTo(-46, -11); ctx.lineTo(30, -11);
  ctx.quadraticCurveTo(54, -5, 60, 0);
  ctx.quadraticCurveTo(54, 5, 30, 11);
  ctx.lineTo(-46, 11);
  ctx.quadraticCurveTo(-54, 0, -46, -11);
  ctx.closePath(); ctx.fill();
  ctx.strokeStyle = 'rgba(111,74,42,0.6)'; ctx.lineWidth = 3;
  for (const px of [-30, -8, 14]) {
    ctx.beginPath(); ctx.moveTo(px, -11); ctx.lineTo(px, 11); ctx.stroke();
  }
  // Mast and billowing sail (drawn upright for charm).
  ctx.strokeStyle = P.woodDark; ctx.lineWidth = 5; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(2, 0); ctx.lineTo(2, -86); ctx.stroke();
  const billow = Math.sin(t * 2.1 + y * 0.01) * 5;
  ctx.fillStyle = sail;
  ctx.beginPath();
  ctx.moveTo(4, -84);
  ctx.quadraticCurveTo(44 + billow, -52, 40, -12);
  ctx.lineTo(4, -12);
  ctx.closePath(); ctx.fill();
  ctx.strokeStyle = 'rgba(160,128,80,0.55)'; ctx.lineWidth = 2.5; ctx.stroke();
  ctx.fillStyle = '#ff8c42';
  ctx.beginPath();
  ctx.moveTo(2, -86); ctx.lineTo(26, -79); ctx.lineTo(2, -71);
  ctx.closePath(); ctx.fill();
  // Lantern at the stern.
  ctx.fillStyle = '#ffd98a';
  ctx.beginPath(); ctx.arc(-48, -8, 6, 0, 6.29); ctx.fill();
  ctx.restore();
  if (isPlayerBoat) { /* label drawn by HUD prompt when near */ }
}

function drawPlayer(ctx, G) {
  const p = G.player;
  // Wind streaks when the courier is flying.
  const spd = Math.hypot(p.vx, p.vy);
  if (spd > 300) {
    ctx.strokeStyle = `rgba(255,247,230,${Math.min(0.5, (spd - 300) / 700)})`;
    ctx.lineWidth = 3; ctx.lineCap = 'round';
    const ux = p.vx / spd, uy = p.vy / spd;
    for (let i = 0; i < 5; i++) {
      const off = (i - 2) * 17 + Math.sin(G.t * 23 + i * 2.4) * 5;
      const sx = p.x - ux * 46 - uy * off, sy = p.y - 26 - uy * 46 + ux * off;
      ctx.beginPath(); ctx.moveTo(sx, sy);
      ctx.lineTo(sx - ux * (44 + i * 9), sy - uy * (44 + i * 9)); ctx.stroke();
    }
  }
  ctx.strokeStyle = `rgba(255,196,100,${0.55 + 0.25 * Math.sin(G.t * 4)})`;
  ctx.lineWidth = 3.5;
  ctx.beginPath();
  ctx.ellipse(p.x, p.y + 8, 34 + 3 * Math.sin(G.t * 4), 15 + 1.5 * Math.sin(G.t * 4), 0, 0, 6.29);
  ctx.stroke();
  if (p.mode === 'bike') drawMotorcycle(ctx, p.x, p.y, p.facing, true);
  if (p.mode === 'boat') drawBoat(ctx, p.x, p.y, p.facing, '#c65b3f', '#fff3da', G.t, true);
  const riding = p.mode !== 'foot';
  const speed = Math.hypot(p.vx, p.vy);
  const yOff = p.mode === 'bike' ? -22 : p.mode === 'boat' ? -10 : 0;
  // Satchel with the parcel, behind the courier.
  const bob = drawPerson(ctx, p.x, p.y + yOff, p.facing, '#2f7d78', '#f4c542',
    p.walkCycle, !riding && speed > 30, riding ? 1.3 : 1.42, riding);
  ctx.fillStyle = '#d9a45b';
  ctx.beginPath();
  ctx.roundRect(p.x - 24, p.y + yOff - 34 - bob, 17, 20, 4);
  ctx.fill();
  ctx.strokeStyle = '#9a6b40'; ctx.lineWidth = 2.5; ctx.stroke();
  ctx.fillStyle = '#fff7e6';
  ctx.fillRect(p.x - 21, p.y + yOff - 30 - bob, 11, 7);
  // The famous orange scarf.
  ctx.strokeStyle = '#ff8c42'; ctx.lineWidth = 8; ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  ctx.beginPath();
  ctx.moveTo(p.x, p.y + yOff - 38 - bob);
  for (const s of p.scarf) ctx.lineTo(s.x, s.y + yOff);
  ctx.stroke();
  ctx.strokeStyle = '#ffb347'; ctx.lineWidth = 3.5;
  ctx.beginPath();
  ctx.moveTo(p.x, p.y + yOff - 39 - bob);
  for (const s of p.scarf) ctx.lineTo(s.x, s.y + yOff - 1);
  ctx.stroke();
  // Lantern in hand, glowing toward the mouse aim.
  const lx = p.x + Math.cos(G.aimAngle) * 26;
  const ly = p.y + yOff - 22 + Math.sin(G.aimAngle) * 12;
  ctx.strokeStyle = '#5a3d28'; ctx.lineWidth = 3;
  ctx.beginPath(); ctx.moveTo(p.x + 12, p.y + yOff - 26 - bob); ctx.lineTo(lx, ly - 8); ctx.stroke();
  ctx.fillStyle = '#ffd98a';
  ctx.beginPath(); ctx.roundRect(lx - 7, ly - 9, 14, 18, 5); ctx.fill();
  ctx.strokeStyle = '#8a6d3b'; ctx.lineWidth = 2.5; ctx.stroke();
  G._lanternPos = { x: lx, y: ly };
}

// ---- Particles ---------------------------------------------------------------------
function drawParticles(ctx, G) {
  for (const pt of G.particles) {
    const a = clamp(pt.life / pt.maxLife, 0, 1);
    if (pt.kind === 'petal') {
      ctx.save();
      ctx.translate(pt.x, pt.y); ctx.rotate(pt.rot);
      ctx.fillStyle = `rgba(246,183,200,${0.85 * a})`;
      ctx.beginPath(); ctx.ellipse(0, 0, 6, 3.6, 0, 0, 6.29); ctx.fill();
      ctx.restore();
    } else if (pt.kind === 'spark') {
      ctx.fillStyle = `rgba(255,205,110,${a})`;
      ctx.beginPath(); ctx.arc(pt.x, pt.y, pt.size * a + 0.6, 0, 6.29); ctx.fill();
    } else if (pt.kind === 'confetti') {
      ctx.save();
      ctx.translate(pt.x, pt.y); ctx.rotate(pt.rot);
      ctx.globalAlpha = a;
      ctx.fillStyle = pt.color;
      ctx.fillRect(-5, -3, 10, 6);
      ctx.restore();
      ctx.globalAlpha = 1;
    } else if (pt.kind === 'dust' || pt.kind === 'wake') {
      ctx.fillStyle = pt.kind === 'dust'
        ? `rgba(227,205,156,${0.4 * a})` : `rgba(240,255,250,${0.5 * a})`;
      ctx.beginPath();
      ctx.ellipse(pt.x, pt.y, pt.size * (1.6 - a), pt.size * 0.55 * (1.6 - a), 0, 0, 6.29);
      ctx.fill();
    } else if (pt.kind === 'ring') {
      ctx.strokeStyle = `rgba(255,214,120,${0.8 * a})`;
      ctx.lineWidth = 4 * a + 1;
      ctx.beginPath();
      ctx.ellipse(pt.x, pt.y, pt.size * (1 - a) + 12, (pt.size * (1 - a) + 12) * 0.45, 0, 0, 6.29);
      ctx.stroke();
    } else if (pt.kind === 'floatText') {
      ctx.font = 'bold 24px Georgia, serif';
      ctx.textAlign = 'center';
      ctx.fillStyle = `rgba(24,36,46,${0.55 * a})`;
      ctx.fillText(pt.text, pt.x + 2, pt.y + 2);
      ctx.fillStyle = `rgba(255,226,150,${a})`;
      ctx.fillText(pt.text, pt.x, pt.y);
    }
  }
  // Fireflies appear as the light fades.
  const { darkness } = daylight(G.timeOfDay);
  if (darkness > 0.25) {
    for (let i = 0; i < 46; i++) {
      const fx = G.camera.x + Math.sin(i * 37.7 + G.t * 0.31) * 720;
      const fy = G.camera.y + Math.cos(i * 53.3 + G.t * 0.23) * 430 + Math.sin(G.t * 1.7 + i) * 16;
      const tw = 0.5 + 0.5 * Math.sin(G.t * 2.6 + i * 2.1);
      const halo = ctx.createRadialGradient(fx, fy, 0.5, fx, fy, 13);
      halo.addColorStop(0, `rgba(255,232,150,${0.5 * darkness * tw})`);
      halo.addColorStop(1, 'rgba(255,232,150,0)');
      ctx.fillStyle = halo;
      ctx.beginPath(); ctx.arc(fx, fy, 13, 0, 6.29); ctx.fill();
      ctx.fillStyle = `rgba(255,244,190,${0.9 * darkness * tw})`;
      ctx.beginPath(); ctx.arc(fx, fy, 2.6, 0, 6.29); ctx.fill();
    }
  }
  // Drifting cloud shadows.
  ctx.fillStyle = 'rgba(24,52,66,0.10)';
  for (let i = 0; i < 5; i++) {
    const cx = ((i * 911 + G.t * 26) % (WORLD.w + 900)) - 450;
    const cy = 300 + i * 460 + Math.sin(G.t * 0.1 + i) * 60;
    ctx.beginPath(); ctx.ellipse(cx, cy, 340, 120, 0.3, 0, 6.29); ctx.fill();
    ctx.beginPath(); ctx.ellipse(cx + 190, cy + 40, 220, 86, 0.3, 0, 6.29); ctx.fill();
  }
}

// ---- Lighting overlay (screen space) -------------------------------------------------
function drawLighting(ctx, G, view, light) {
  const { camera } = G;
  const toScreen = (x, y) => ({
    x: (x - camera.x) * camera.zoom + view.w / 2,
    y: (y - camera.y) * camera.zoom + view.h / 2,
  });

  // Golden-hour wash from the west, with soft god-ray shafts.
  if (light.golden > 0.03) {
    const sunGlow = ctx.createRadialGradient(view.w * 0.06, -40, 10, view.w * 0.06, -40, view.w * 0.62);
    sunGlow.addColorStop(0, `rgba(255,196,110,${0.42 * light.golden})`);
    sunGlow.addColorStop(1, 'rgba(255,196,110,0)');
    ctx.fillStyle = sunGlow;
    ctx.fillRect(0, 0, view.w, view.h);
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    for (let i = 0; i < 4; i++) {
      const rx = view.w * (0.08 + i * 0.17) + Math.sin(G.t * 0.16 + i) * 26;
      const ray = ctx.createLinearGradient(rx, 0, rx + view.w * 0.34, view.h);
      ray.addColorStop(0, `rgba(255,205,130,${0.10 * light.golden})`);
      ray.addColorStop(1, 'rgba(255,205,130,0)');
      ctx.fillStyle = ray;
      ctx.beginPath();
      ctx.moveTo(rx, -20); ctx.lineTo(rx + 74, -20);
      ctx.lineTo(rx + view.w * 0.34 + 150, view.h + 20); ctx.lineTo(rx + view.w * 0.34, view.h + 20);
      ctx.closePath(); ctx.fill();
    }
    ctx.restore();
    const grad = ctx.createLinearGradient(0, 0, view.w, view.h * 0.7);
    grad.addColorStop(0, `rgba(255,150,70,${0.20 * light.golden})`);
    grad.addColorStop(0.55, `rgba(255,180,100,${0.07 * light.golden})`);
    grad.addColorStop(1, 'rgba(90,60,140,0.05)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, view.w, view.h);
  }
  // Night fall, with stars pricking through.
  if (light.darkness > 0.03) {
    ctx.fillStyle = `rgba(13,26,54,${0.52 * light.darkness})`;
    ctx.fillRect(0, 0, view.w, view.h);
    if (light.darkness > 0.35) {
      for (let i = 0; i < 150; i++) {
        const sx = ((i * 613.7) % view.w), sy = ((i * 389.3) % (view.h * 0.92));
        const tw = 0.45 + 0.55 * Math.sin(G.t * 1.8 + i * 2.7) ** 2;
        ctx.fillStyle = `rgba(255,248,220,${0.8 * light.darkness * tw})`;
        ctx.beginPath(); ctx.arc(sx, sy, i % 9 === 0 ? 2.1 : 1.25, 0, 6.29); ctx.fill();
        if (i % 23 === 0) { // four-point sparkle on the brightest stars
          ctx.strokeStyle = `rgba(255,248,220,${0.55 * light.darkness * tw})`;
          ctx.lineWidth = 1.4;
          const r = 7 * tw + 3;
          ctx.beginPath();
          ctx.moveTo(sx - r, sy); ctx.lineTo(sx + r, sy);
          ctx.moveTo(sx, sy - r); ctx.lineTo(sx, sy + r);
          ctx.stroke();
        }
      }
      // A crescent moon with a halo in the north-east sky.
      const mx = view.w * 0.745, my = view.h * 0.145;
      const halo = ctx.createRadialGradient(mx, my, 8, mx, my, 96);
      halo.addColorStop(0, `rgba(255,244,205,${0.30 * light.darkness})`);
      halo.addColorStop(1, 'rgba(255,244,205,0)');
      ctx.fillStyle = halo;
      ctx.beginPath(); ctx.arc(mx, my, 96, 0, 6.29); ctx.fill();
      ctx.fillStyle = `rgba(255,244,205,${0.95 * light.darkness})`;
      ctx.beginPath();
      ctx.arc(mx, my, 25, Math.PI * 0.32, Math.PI * 1.68);
      ctx.arc(mx + 13, my - 3, 20.5, Math.PI * 1.62, Math.PI * 0.38, true);
      ctx.closePath(); ctx.fill();
      // A shooting star every so often, for wish-makers.
      const cycle = G.t % 17;
      if (cycle < 1.1) {
        const k = cycle / 1.1;
        const sx = view.w * (0.78 - k * 0.34), sy = view.h * (0.08 + k * 0.20);
        const tail = ctx.createLinearGradient(sx, sy, sx + 130, sy - 76);
        tail.addColorStop(0, `rgba(255,250,225,${0.9 * Math.sin(k * Math.PI) * light.darkness})`);
        tail.addColorStop(1, 'rgba(255,250,225,0)');
        ctx.strokeStyle = tail; ctx.lineWidth = 2.6; ctx.lineCap = 'round';
        ctx.beginPath(); ctx.moveTo(sx, sy); ctx.lineTo(sx + 130, sy - 76); ctx.stroke();
      }
    }
  }

  // Additive glows: lamps, lanterns, lighthouse beam.
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  const glowAt = (x, y, r, color, alpha) => {
    const s = toScreen(x, y);
    if (s.x < -r || s.y < -r || s.x > view.w + r || s.y > view.h + r) return;
    const g = ctx.createRadialGradient(s.x, s.y, 2, s.x, s.y, r * camera.zoom);
    g.addColorStop(0, color.replace('A', String(alpha)));
    g.addColorStop(1, color.replace('A', '0'));
    ctx.fillStyle = g;
    ctx.beginPath(); ctx.arc(s.x, s.y, r * camera.zoom, 0, 6.29); ctx.fill();
  };
  const lampAlpha = 0.12 + light.darkness * 0.5 + light.golden * 0.18;
  for (const lamp of LAMPS) {
    glowAt(lamp.x, lamp.y - 40, 88, 'rgba(255,196,100,A)', lampAlpha);
    // Shimmering reflection streak beneath each lamp.
    const s = toScreen(lamp.x, lamp.y + 26);
    if (s.x > -60 && s.x < view.w + 60 && s.y > 0 && s.y < view.h + 60) {
      ctx.fillStyle = `rgba(255,205,130,${0.10 * lampAlpha * (0.7 + 0.3 * Math.sin(G.t * 3 + lamp.x))})`;
      ctx.beginPath();
      ctx.ellipse(s.x, s.y, 26 * camera.zoom, 7 * camera.zoom, 0, 0, 6.29);
      ctx.fill();
    }
  }
  // The courier's light cone: motorcycle headlamp, or lantern toward the aim.
  const coneAlpha = light.darkness * 0.27 + light.golden * 0.08;
  if (coneAlpha > 0.03 && G.screen !== 'title') {
    const p = G.player;
    const ang = p.mode === 'bike' ? p.facing : G.aimAngle;
    const len = (p.mode === 'bike' ? 430 : 300) * camera.zoom;
    const spread = p.mode === 'bike' ? 0.30 : 0.42;
    const s = toScreen(p.x, p.y - 24);
    const ex = s.x + Math.cos(ang) * len, ey = s.y + Math.sin(ang) * len * 0.82;
    const grad = ctx.createLinearGradient(s.x, s.y, ex, ey);
    grad.addColorStop(0, `rgba(255,226,160,${coneAlpha})`);
    grad.addColorStop(1, 'rgba(255,226,160,0)');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.moveTo(s.x, s.y);
    ctx.lineTo(s.x + Math.cos(ang - spread) * len, s.y + Math.sin(ang - spread) * len * 0.82);
    ctx.quadraticCurveTo(ex, ey, s.x + Math.cos(ang + spread) * len, s.y + Math.sin(ang + spread) * len * 0.82);
    ctx.closePath(); ctx.fill();
  }
  if (G._lanternPos) glowAt(G._lanternPos.x, G._lanternPos.y, 150, 'rgba(255,205,120,A)', 0.16 + light.darkness * 0.42);
  for (const shard of G.quests.shards) if (!shard.taken) glowAt(shard.x, shard.y, 60, 'rgba(255,160,70,A)', 0.28);

  // The great rotating beam.
  if (G._lampPos && G._lampPos.on) {
    const s = toScreen(G._lampPos.x, G._lampPos.y);
    const ang = G.t * 0.42;
    for (const dir of [ang, ang + Math.PI]) {
      const len = 980 * camera.zoom;
      const ex = s.x + Math.cos(dir) * len, ey = s.y + Math.sin(dir) * len * 0.62;
      const grad = ctx.createLinearGradient(s.x, s.y, ex, ey);
      grad.addColorStop(0, `rgba(255,236,170,${0.5 * (0.35 + light.darkness)})`);
      grad.addColorStop(1, 'rgba(255,236,170,0)');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.moveTo(s.x, s.y);
      ctx.lineTo(ex - Math.sin(dir) * 90 * camera.zoom, ey + Math.cos(dir) * 56 * camera.zoom);
      ctx.lineTo(ex + Math.sin(dir) * 90 * camera.zoom, ey - Math.cos(dir) * 56 * camera.zoom);
      ctx.closePath(); ctx.fill();
    }
    glowAt(G._lampPos.x, G._lampPos.y, 130, 'rgba(255,240,190,A)', 0.55);
  }
  ctx.restore();

  // Vignette to seat the scene.
  const vig = ctx.createRadialGradient(view.w / 2, view.h / 2, Math.min(view.w, view.h) * 0.52, view.w / 2, view.h / 2, Math.max(view.w, view.h) * 0.78);
  vig.addColorStop(0, 'rgba(10,20,34,0)');
  vig.addColorStop(1, 'rgba(10,20,34,0.36)');
  ctx.fillStyle = vig;
  ctx.fillRect(0, 0, view.w, view.h);
}
