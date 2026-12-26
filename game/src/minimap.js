// The parchment map of Emberfall: a round minimap in the corner during play,
// and the full chart (M) with every landmark named and the route inked in.

import { WORLD, PALETTE as P, clamp } from './config.js';
import { ISLANDS, islandOutline, BRIDGES, ROADS, LANDMARKS } from './world.js';

function drawChart(ctx, G, x, y, w, h, detailed) {
  const sx = w / WORLD.w, sy = h / WORLD.h;
  const px = wx => x + wx * sx;
  const py = wy => y + wy * sy;

  // Sea parchment.
  const sea = ctx.createLinearGradient(x, y, x + w, y + h);
  sea.addColorStop(0, '#1d5a74'); sea.addColorStop(1, '#2e8b96');
  ctx.fillStyle = sea;
  ctx.fillRect(x, y, w, h);

  // Islands.
  for (const isle of ISLANDS) {
    const pts = islandOutline(isle, 1.0, 48);
    ctx.beginPath();
    pts.forEach((p, i) => i === 0 ? ctx.moveTo(px(p.x), py(p.y)) : ctx.lineTo(px(p.x), py(p.y)));
    ctx.closePath();
    ctx.fillStyle = P.sand; ctx.fill();
    const inner = islandOutline(isle, 0.93, 48);
    ctx.beginPath();
    inner.forEach((p, i) => i === 0 ? ctx.moveTo(px(p.x), py(p.y)) : ctx.lineTo(px(p.x), py(p.y)));
    ctx.closePath();
    ctx.fillStyle = '#79b45e'; ctx.fill();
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
  // Landmarks.
  for (const lm of Object.values(LANDMARKS)) {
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
  // North arrow.
  ctx.fillStyle = '#fff7e6';
  ctx.font = `bold ${detailed ? 17 : 13}px Georgia, serif`;
  ctx.textAlign = 'center';
  ctx.fillText('N ↑', x + w - (detailed ? 34 : 24), y + (detailed ? 24 : 17));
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
  ctx.fillStyle = '#e9d9b4';
  ctx.beginPath(); ctx.roundRect(x - 18, y - 52, w + 36, h + 92, 18); ctx.fill();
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
