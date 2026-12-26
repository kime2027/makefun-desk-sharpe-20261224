// The parchment map of Emberfall: a round minimap in the corner during play,
// and the full chart (M) with every landmark named and the route inked in.

import { WORLD, PALETTE as P, clamp } from './config.js';
import { ISLANDS, islandOutline, BRIDGES, ROADS, LANDMARKS } from './world.js';

function drawChart(ctx, G, x, y, w, h, detailed) {
  const sx = w / WORLD.w, sy = h / WORLD.h;
  const px = wx => x + wx * sx;
  const py = wy => y + wy * sy;

  // Sea parchment, deeper at the edges like an old chart.
  const sea = ctx.createRadialGradient(x + w / 2, y + h / 2, h * 0.2, x + w / 2, y + h / 2, w * 0.72);
  sea.addColorStop(0, '#2e8b96'); sea.addColorStop(0.6, '#1d5a74'); sea.addColorStop(1, '#123a52');
  ctx.fillStyle = sea;
  ctx.fillRect(x, y, w, h);
  // Depth contour rings inked around each island.
  for (const isle of ISLANDS) {
    for (const [scale, alpha] of [[1.14, 0.35], [1.3, 0.2]]) {
      const pts = islandOutline(isle, scale, 48);
      ctx.beginPath();
      pts.forEach((pt, i) => i === 0 ? ctx.moveTo(px(pt.x), py(pt.y)) : ctx.lineTo(px(pt.x), py(pt.y)));
      ctx.closePath();
      ctx.strokeStyle = `rgba(150,224,205,${alpha})`;
      ctx.lineWidth = detailed ? 2 : 1.2;
      ctx.stroke();
    }
  }

  // Islands.
  for (const isle of ISLANDS) {
    const pts = islandOutline(isle, 1.0, 48);
    ctx.beginPath();
    pts.forEach((p, i) => i === 0 ? ctx.moveTo(px(p.x), py(p.y)) : ctx.lineTo(px(p.x), py(p.y)));
    ctx.closePath();
    ctx.fillStyle = 'rgba(6,32,48,0.35)';
    ctx.save(); ctx.translate(3, 4); ctx.fill(); ctx.restore();
    ctx.fillStyle = P.sand; ctx.fill();
    const inner = islandOutline(isle, 0.93, 48);
    ctx.beginPath();
    inner.forEach((p, i) => i === 0 ? ctx.moveTo(px(p.x), py(p.y)) : ctx.lineTo(px(p.x), py(p.y)));
    ctx.closePath();
    const land = ctx.createRadialGradient(
      px(isle.cx - isle.rx * 0.3), py(isle.cy - isle.ry * 0.35), 8,
      px(isle.cx), py(isle.cy), Math.max(isle.rx * sx, isle.ry * sy));
    land.addColorStop(0, '#9ccb72'); land.addColorStop(0.6, '#79b45e'); land.addColorStop(1, '#55883f');
    ctx.fillStyle = land; ctx.fill();
    ctx.strokeStyle = 'rgba(74,110,52,0.55)'; ctx.lineWidth = detailed ? 2 : 1.2;
    ctx.stroke();
  }
  // Forest speckle and wave marks so the chart feels hand-inked.
  if (detailed) {
    ctx.fillStyle = 'rgba(46,107,79,0.5)';
    for (let i = 0; i < 240; i++) {
      const wx = ((i * 104729) % WORLD.w), wy = ((i * 7919) % WORLD.h);
      if (ISLANDS.some(isle => ((wx - isle.cx) / isle.rx) ** 2 + ((wy - isle.cy) / isle.ry) ** 2 < 0.72)) {
        ctx.beginPath(); ctx.arc(px(wx), py(wy), 3.2, 0, 6.29); ctx.fill();
      }
    }
    // Soft hill shading blobs.
    for (let i = 0; i < 26; i++) {
      const wx = ((i * 6151) % WORLD.w), wy = ((i * 12289) % WORLD.h);
      if (!ISLANDS.some(isle => ((wx - isle.cx) / isle.rx) ** 2 + ((wy - isle.cy) / isle.ry) ** 2 < 0.55)) continue;
      const g = ctx.createRadialGradient(px(wx), py(wy), 2, px(wx), py(wy), 34);
      g.addColorStop(0, 'rgba(255,250,210,0.20)');
      g.addColorStop(1, 'rgba(255,250,210,0)');
      ctx.fillStyle = g;
      ctx.beginPath(); ctx.arc(px(wx), py(wy), 34, 0, 6.29); ctx.fill();
    }
    // Ember shards still hiding, marked as faint gold diamonds.
    for (const shard of G.quests.shards) {
      if (shard.taken) continue;
      ctx.save();
      ctx.translate(px(shard.x), py(shard.y)); ctx.rotate(Math.PI / 4);
      ctx.fillStyle = `rgba(255,179,71,${0.65 + 0.3 * Math.sin(G.t * 3 + shard.x)})`;
      ctx.fillRect(-4.5, -4.5, 9, 9);
      ctx.restore();
    }
    ctx.strokeStyle = 'rgba(207,238,230,0.4)'; ctx.lineWidth = 2;
    for (let i = 0; i < 60; i++) {
      const wx = ((i * 15485863) % WORLD.w), wy = ((i * 32452843) % WORLD.h);
      ctx.beginPath(); ctx.arc(px(wx), py(wy), 7, Math.PI * 1.15, Math.PI * 1.7); ctx.stroke();
    }
  }
  // Bridges and roads.
  ctx.strokeStyle = P.woodDark; ctx.lineWidth = detailed ? 5 : 3; ctx.lineCap = 'round';
  for (const b of BRIDGES) {
    ctx.beginPath(); ctx.moveTo(px(b.ax), py(b.ay)); ctx.lineTo(px(b.bx), py(b.by)); ctx.stroke();
  }
  ctx.strokeStyle = 'rgba(255,243,218,0.9)'; ctx.lineWidth = detailed ? 4 : 2.4;
  for (const road of ROADS) {
    ctx.beginPath();
    road.forEach(([rx, ry], i) => i === 0 ? ctx.moveTo(px(rx), py(ry)) : ctx.lineTo(px(rx), py(ry)));
    ctx.stroke();
  }
  // Route to the quest target, inked in ember orange.
  if (G.questTarget) {
    ctx.strokeStyle = 'rgba(255,140,66,0.28)';
    ctx.lineWidth = detailed ? 10 : 7;
    ctx.setLineDash([8, 7]); ctx.lineDashOffset = -G.t * 40;
    ctx.beginPath();
    ctx.moveTo(px(G.player.x), py(G.player.y));
    ctx.lineTo(px(G.questTarget.x), py(G.questTarget.y));
    ctx.stroke();
    ctx.strokeStyle = '#ff8c42';
    ctx.lineWidth = detailed ? 4.5 : 3;
    ctx.setLineDash([8, 7]);
    ctx.lineDashOffset = -G.t * 40;
    ctx.beginPath();
    ctx.moveTo(px(G.player.x), py(G.player.y));
    ctx.lineTo(px(G.questTarget.x), py(G.questTarget.y));
    ctx.stroke();
    ctx.setLineDash([]);
    const tx = px(G.questTarget.x), ty = py(G.questTarget.y);
    ctx.fillStyle = '#ff8c42';
    ctx.beginPath(); ctx.arc(tx, ty, detailed ? 13 : 8, 0, 6.29); ctx.fill();
    ctx.strokeStyle = '#fff7e6'; ctx.lineWidth = 2.5; ctx.stroke();
    ctx.fillStyle = '#fff7e6';
    ctx.font = `bold ${detailed ? 16 : 11}px Georgia, serif`;
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText('★', tx, ty + 1);
  }
  // Fog of exploration: unexplored chart stays under soft cloud.
  drawFog(ctx, G, x, y, w, h, px, py, detailed);
  // Landmarks (only once the courier has been near).
  for (const lm of Object.values(LANDMARKS)) {
    if (!isExplored(G, lm.x, lm.y)) continue;
    const lx = px(lm.x), ly = py(lm.y);
    ctx.fillStyle = '#fff7e6';
    ctx.beginPath(); ctx.arc(lx, ly, detailed ? 10 : 5.5, 0, 6.29); ctx.fill();
    ctx.strokeStyle = '#7a5230'; ctx.lineWidth = 2; ctx.stroke();
    ctx.fillStyle = '#7a3b2a';
    ctx.font = `${detailed ? 13 : 9}px Georgia, serif`;
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText(lm.icon, lx, ly + 1);
    if (detailed) {
      ctx.font = '600 15px Georgia, serif';
      const tw = ctx.measureText(lm.name).width;
      const labelY = lm.name === 'Ember Farm' ? ly - 38 : ly + 14;
      ctx.fillStyle = 'rgba(24,36,46,0.66)';
      ctx.beginPath(); ctx.roundRect(lx - tw / 2 - 7, labelY, tw + 14, 22, 11); ctx.fill();
      ctx.fillStyle = '#fff7e6';
      ctx.fillText(lm.name, lx, labelY + 12);
    }
  }
  // Vehicles waiting where you left them.
  for (const [veh, glyph] of [[G.vehicles.bike, '🏍'], [G.vehicles.boat, '⛵']]) {
    if (G.player.mode === veh.kind) continue;
    ctx.font = `${detailed ? 17 : 12}px Georgia, serif`;
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText(glyph, px(veh.x), py(veh.y));
  }
  // The courier, with a facing wedge.
  const cx = px(G.player.x), cy = py(G.player.y);
  ctx.fillStyle = 'rgba(255,255,255,0.35)';
  ctx.beginPath();
  ctx.moveTo(cx, cy);
  ctx.arc(cx, cy, detailed ? 30 : 20, G.player.facing - 0.5, G.player.facing + 0.5);
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#ff8c42';
  ctx.beginPath(); ctx.arc(cx, cy, detailed ? 9 : 6.5, 0, 6.29); ctx.fill();
  ctx.strokeStyle = '#fff7e6'; ctx.lineWidth = 3; ctx.stroke();
  // North arrow / compass rose.
  ctx.fillStyle = '#fff7e6';
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  if (detailed) {
    const rx = x + w - 58, ry = y + 68;
    for (let i = 0; i < 8; i++) {
      const a = i * Math.PI / 4, long = i % 2 === 0;
      ctx.save(); ctx.translate(rx, ry); ctx.rotate(a);
      ctx.fillStyle = i === 0 ? '#ff8c42' : 'rgba(255,247,230,0.9)';
      ctx.beginPath();
      ctx.moveTo(0, long ? -30 : -17); ctx.lineTo(5, 0); ctx.lineTo(-5, 0);
      ctx.closePath(); ctx.fill();
      ctx.restore();
    }
    ctx.fillStyle = '#ffd98a';
    ctx.beginPath(); ctx.arc(rx, ry, 5, 0, 6.29); ctx.fill();
    ctx.font = 'bold 16px Georgia, serif';
    ctx.fillStyle = '#fff7e6';
    ctx.fillText('N', rx, ry - 42);
  } else {
    ctx.font = 'bold 13px Georgia, serif';
    ctx.fillText('N ↑', x + w - 24, y + 17);
  }
}

export function drawMinimap(ctx, G, view) {
  const r = 92;
  const cx = view.w - r - 22, cy = r + 22;
  ctx.save();
  ctx.beginPath(); ctx.arc(cx, cy, r, 0, 6.29); ctx.clip();
  drawChart(ctx, G, cx - r, cy - r, r * 2, r * 2, false);
  ctx.restore();
  ctx.strokeStyle = 'rgba(255,247,230,0.9)'; ctx.lineWidth = 4;
  ctx.beginPath(); ctx.arc(cx, cy, r, 0, 6.29); ctx.stroke();
  ctx.strokeStyle = 'rgba(122,82,48,0.85)'; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.arc(cx, cy, r + 4, 0, 6.29); ctx.stroke();
  ctx.strokeStyle = 'rgba(244,197,66,0.75)'; ctx.lineWidth = 1.6;
  ctx.beginPath(); ctx.arc(cx, cy, r - 5, 0, 6.29); ctx.stroke();
  // Cardinal ticks.
  ctx.strokeStyle = 'rgba(255,247,230,0.9)'; ctx.lineWidth = 2.4; ctx.lineCap = 'round';
  for (let i = 0; i < 4; i++) {
    const a = i * Math.PI / 2 - Math.PI / 2;
    ctx.beginPath();
    ctx.moveTo(cx + Math.cos(a) * (r - 9), cy + Math.sin(a) * (r - 9));
    ctx.lineTo(cx + Math.cos(a) * (r - 2), cy + Math.sin(a) * (r - 2));
    ctx.stroke();
  }
  ctx.fillStyle = 'rgba(24,36,46,0.66)';
  ctx.beginPath(); ctx.roundRect(cx - 52, cy + r - 12, 104, 24, 12); ctx.fill();
  ctx.fillStyle = '#fff7e6';
  ctx.font = '600 13px Georgia, serif';
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillText('EMBERFALL · M', cx, cy + r);
}

export function drawBigMap(ctx, G, view) {
  ctx.fillStyle = 'rgba(10,22,36,0.62)';
  ctx.fillRect(0, 0, view.w, view.h);
  const w = Math.min(view.w * 0.86, (view.h * 0.84) * (WORLD.w / WORLD.h));
  const h = w * (WORLD.h / WORLD.w);
  const x = (view.w - w) / 2, y = (view.h - h) / 2 + 16;
  // Parchment frame.
  const parch = ctx.createRadialGradient(view.w / 2, view.h / 2, h * 0.3, view.w / 2, view.h / 2, w * 0.75);
  parch.addColorStop(0, '#f2e3bc'); parch.addColorStop(0.8, '#e9d9b4'); parch.addColorStop(1, '#cbb27e');
  ctx.fillStyle = parch;
  ctx.beginPath(); ctx.roundRect(x - 18, y - 52, w + 36, h + 92, 18); ctx.fill();
  ctx.save();
  ctx.beginPath(); ctx.roundRect(x - 18, y - 52, w + 36, h + 92, 18); ctx.clip();
  ctx.fillStyle = 'rgba(150,115,64,0.16)';
  for (let i = 0; i < 260; i++) {
    const fx = x - 18 + ((i * 104729) % (w + 36)), fy = y - 52 + ((i * 7919) % (h + 92));
    ctx.beginPath(); ctx.arc(fx, fy, 1.6, 0, 6.29); ctx.fill();
  }
  ctx.restore();
  ctx.strokeStyle = '#9a6b40'; ctx.lineWidth = 3;
  ctx.beginPath(); ctx.roundRect(x - 18, y - 52, w + 36, h + 92, 18); ctx.stroke();
  ctx.fillStyle = '#5a3d28';
  ctx.font = 'bold 27px Georgia, serif';
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillText('✦  The Emberfall Archipelago  ✦', view.w / 2, y - 28);
  ctx.save();
  ctx.beginPath(); ctx.roundRect(x, y, w, h, 10); ctx.clip();
  drawChart(ctx, G, x, y, w, h, true);
  ctx.restore();
  ctx.strokeStyle = '#7a5230'; ctx.lineWidth = 2.5;
  ctx.beginPath(); ctx.roundRect(x, y, w, h, 10); ctx.stroke();
  ctx.fillStyle = '#5a3d28';
  ctx.font = '16px Georgia, serif';
  const legend = G.questTarget
    ? `★  ${G.questTarget.name}   ·   orange dot: you   ·   dashed line: your route   ·   M / Esc to close`
    : 'Orange dot: you   ·   M / Esc to close';
  ctx.fillText(legend, view.w / 2, y + h + 24);
}

// ---- Fog of exploration ---------------------------------------------------------
const FOG_CELL = 120;
export function isExplored(G, wx, wy) {
  if (!G.explored || G.explored.size === 0) return true;
  return G.explored.has(`${Math.floor(wx / FOG_CELL)},${Math.floor(wy / FOG_CELL)}`);
}
export function explorationPercent(G) {
  if (!G.explored) return 100;
  const total = Math.ceil(WORLD.w / FOG_CELL) * Math.ceil(WORLD.h / FOG_CELL);
  return Math.min(100, Math.round((G.explored.size / total) * 100));
}
function drawFog(ctx, G, x, y, w, h, px, py, detailed) {
  if (!G.explored || G.explored.size === 0) return;
  const cw = FOG_CELL * (w / WORLD.w), ch = FOG_CELL * (h / WORLD.h);
  for (let cx = 0; cx < Math.ceil(WORLD.w / FOG_CELL); cx++) {
    for (let cy = 0; cy < Math.ceil(WORLD.h / FOG_CELL); cy++) {
      if (G.explored.has(`${cx},${cy}`)) continue;
      const fx = x + cx * cw, fy = y + cy * ch;
      // Parchment cloud: layered soft ellipses, deterministic per cell.
      const seed = Math.sin(cx * 127.1 + cy * 311.7) * 43758.5;
      const jx = (seed - Math.floor(seed)) * cw * 0.5;
      ctx.fillStyle = detailed ? 'rgba(232,220,196,0.97)' : 'rgba(220,208,184,0.95)';
      ctx.fillRect(fx - 1, fy - 1, cw + 2, ch + 2);
      ctx.fillStyle = 'rgba(246,238,218,0.55)';
      ctx.beginPath();
      ctx.ellipse(fx + cw * 0.35 + jx * 0.4, fy + ch * 0.42, cw * 0.52, ch * 0.4, 0, 0, 6.29);
      ctx.ellipse(fx + cw * 0.72, fy + ch * 0.66, cw * 0.44, ch * 0.34, 0, 0, 6.29);
      ctx.fill();
      if (detailed && (cx * 7 + cy * 13) % 11 === 0) {
        ctx.fillStyle = 'rgba(150,128,92,0.55)';
        ctx.font = 'italic 15px Georgia, serif';
        ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        ctx.fillText('?', fx + cw / 2, fy + ch / 2);
      }
    }
  }
}
