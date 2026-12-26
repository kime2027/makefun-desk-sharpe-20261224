// Screen-space interface: quest card, compass, purse, stamina, speedometer,
// interaction prompt, toasts, and the title / pause / completion screens.

import { clamp, dist, roundedRect } from './config.js';
import { currentQuest, questHeadline, shardsFound, QUEST_CHAIN } from './quests.js';
import { daylight, drawHeart } from './render.js';
import { xpForLevel } from './combat.js';
import { FINALE_LETTER } from './story.js';
import { BLESSINGS, LETTERS } from './letters.js';
import { BUILDABLES, canAfford, costText } from './build.js';

const INK = 'rgba(20,32,44,0.78)';
const PAPER = '#fff7e6';
const GOLD = '#ffd98a';

function panel(ctx, x, y, w, h, r = 16) {
  // Soft drop shadow, deep-ink gradient, gold hairline, top sheen.
  ctx.save();
  ctx.shadowColor = 'rgba(6,14,24,0.45)';
  ctx.shadowBlur = 16; ctx.shadowOffsetY = 5;
  const grad = ctx.createLinearGradient(x, y, x, y + h);
  grad.addColorStop(0, 'rgba(30,46,62,0.86)');
  grad.addColorStop(1, 'rgba(16,28,42,0.84)');
  ctx.fillStyle = grad;
  roundedRect(ctx, x, y, w, h, r); ctx.fill();
  ctx.restore();
  ctx.strokeStyle = 'rgba(255,217,138,0.5)'; ctx.lineWidth = 1.6;
  roundedRect(ctx, x, y, w, h, r); ctx.stroke();
  ctx.strokeStyle = 'rgba(255,255,255,0.14)'; ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(x + r, y + 1.5); ctx.lineTo(x + w - r, y + 1.5);
  ctx.stroke();
}

function wrapText(ctx, text, x, y, maxWidth, lineHeight) {
  const words = text.split(' ');
  let line = '', yy = y;
  for (const word of words) {
    const test = line ? line + ' ' + word : word;
    if (ctx.measureText(test).width > maxWidth && line) {
      ctx.fillText(line, x, yy); line = word; yy += lineHeight;
    } else line = test;
  }
  if (line) ctx.fillText(line, x, yy);
  return yy;
}

export function drawHud(ctx, G, view) {
  drawQuestCard(ctx, G);
  drawCompass(ctx, G, view);
  drawPurse(ctx, G, view);
  drawHeartsAndLevel(ctx, G, view);
  drawResources(ctx, G, view);
  drawStaminaAndSpeed(ctx, G, view);
  drawOffscreenArrow(ctx, G, view);
  if (G.prompt && !G.cutscene) drawPrompt(ctx, G, view);
  drawToasts(ctx, G, view);
  if (G.dialogue && !G.cutscene) drawDialogue(ctx, G, view);
  if (G.story && G.story.card) drawChapterCard(ctx, G, view);
  if (G.cutscene) drawCutscene(ctx, G, view);
  if (G.letters && G.letters.reading) drawLetter(ctx, G, view);
  if (G.letters && G.letters.writing) drawWriting(ctx, G, view);
  if (G.build && G.build.menuOpen) drawBuildMenu(ctx, G, view);
}

// Resources pouch, bottom-left above stamina.
function drawResources(ctx, G, view) {
  if (!G.build) return;
  const r = G.build.resources;
  const x = 22, y = view.h - 148;
  panel(ctx, x, y, 268, 42, 21);
  ctx.font = 'bold 17px Georgia, serif';
  ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
  ctx.fillStyle = PAPER;
  ctx.fillText(`🪵 ${r.wood}   🪨 ${r.stone}   🌸 ${r.flower}`, x + 20, y + 22);
  ctx.fillStyle = GOLD;
  ctx.font = 'bold 13px Georgia, serif';
  ctx.textAlign = 'right';
  ctx.fillText('G gather · B build', x + 252, y + 22);
}

function drawBuildMenu(ctx, G, view) {
  ctx.fillStyle = 'rgba(8,16,28,0.45)';
  ctx.fillRect(0, 0, view.w, view.h);
  const w = Math.min(700, view.w - 90), h = 430;
  const x = view.w / 2 - w / 2, y = view.h / 2 - h / 2;
  panel(ctx, x, y, w, h, 22);
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillStyle = GOLD;
  ctx.font = 'bold 15px Georgia, serif';
  ctx.fillText('🪵  GATHER · BUILD · LEAVE IT WARMER  🌸', view.w / 2, y + 34);
  ctx.fillStyle = PAPER;
  ctx.font = 'bold 28px Georgia, serif';
  ctx.fillText('Build a little comfort', view.w / 2, y + 68);
  const r = G.build.resources;
  ctx.font = '16.5px Georgia, serif';
  ctx.fillStyle = 'rgba(255,247,230,0.9)';
  ctx.fillText(`You carry  🪵 ${r.wood} wood · 🪨 ${r.stone} stone · 🌸 ${r.flower} flowers`, view.w / 2, y + 98);
  BUILDABLES.forEach((item, i) => {
    const by = y + 138 + i * 52;
    const selected = i === G.build.menuIndex;
    const afford = canAfford(G.build, item);
    if (selected) {
      ctx.fillStyle = afford ? 'rgba(255,140,66,0.92)' : 'rgba(120,110,110,0.85)';
      roundedRect(ctx, x + 30, by - 22, w - 60, 46, 16); ctx.fill();
    }
    ctx.textAlign = 'left';
    ctx.fillStyle = selected ? '#fff7e6' : afford ? PAPER : 'rgba(255,247,230,0.45)';
    ctx.font = `bold 19px Georgia, serif`;
    ctx.fillText(`${item.icon} ${item.name}`, x + 52, by - 6);
    ctx.font = '14.5px Georgia, serif';
    ctx.fillStyle = selected ? 'rgba(255,247,230,0.92)' : 'rgba(255,247,230,0.62)';
    ctx.fillText(item.desc, x + 52, by + 14);
    ctx.textAlign = 'right';
    ctx.font = 'bold 17px Georgia, serif';
    ctx.fillStyle = selected ? '#fff7e6' : afford ? GOLD : 'rgba(255,160,140,0.8)';
    ctx.fillText(costText(item), x + w - 52, by);
    ctx.textAlign = 'center';
  });
  ctx.fillStyle = 'rgba(255,247,230,0.8)';
  ctx.font = '14.5px Georgia, serif';
  ctx.fillText('W/S choose · E place in front of you · Esc close · gather with G near trees, rocks and flowers', view.w / 2, y + h - 22);
}

// A drift letter, opened like parchment.
function drawLetter(ctx, G, view) {
  const { letter, chars } = G.letters.reading;
  ctx.fillStyle = 'rgba(8,16,28,0.45)';
  ctx.fillRect(0, 0, view.w, view.h);
  const w = Math.min(680, view.w - 90), h = 330;
  const x = view.w / 2 - w / 2, y = view.h / 2 - h / 2;
  ctx.save();
  ctx.shadowColor = 'rgba(0,0,0,0.5)'; ctx.shadowBlur = 26; ctx.shadowOffsetY = 8;
  const grad = ctx.createLinearGradient(x, y, x, y + h);
  grad.addColorStop(0, '#fff8e8'); grad.addColorStop(1, '#f3e3c2');
  ctx.fillStyle = grad;
  roundedRect(ctx, x, y, w, h, 14); ctx.fill();
  ctx.restore();
  ctx.strokeStyle = 'rgba(180,140,80,0.65)'; ctx.lineWidth = 2;
  roundedRect(ctx, x + 10, y + 10, w - 20, h - 20, 10); ctx.stroke();
  // Wax seal.
  ctx.fillStyle = '#c65b3f';
  ctx.beginPath(); ctx.arc(x + w - 52, y + 52, 21, 0, 6.29); ctx.fill();
  ctx.fillStyle = '#ffe9a3';
  ctx.font = 'bold 19px Georgia, serif';
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillText('✉', x + w - 52, y + 53);
  ctx.textAlign = 'left';
  ctx.fillStyle = '#8a6d3b';
  ctx.font = 'bold 13px Georgia, serif';
  ctx.fillText(`✦ DRIFT LETTER · ${letter.place.toUpperCase()}`, x + 36, y + 42);
  ctx.fillStyle = '#3a2c1e';
  ctx.font = 'bold 30px Georgia, serif';
  ctx.fillText(letter.title, x + 36, y + 78);
  ctx.font = 'italic 20px Georgia, serif';
  ctx.fillStyle = '#4a3a28';
  const shown = letter.body.slice(0, Math.floor(chars));
  const endY = wrapText(ctx, shown, x + 36, y + 122, w - 72, 29);
  ctx.font = 'italic 17px Georgia, serif';
  ctx.fillStyle = '#8a6d3b';
  ctx.fillText(`— ${letter.from}`, x + 36, Math.min(endY + 38, y + h - 58));
  ctx.font = 'bold 14px Georgia, serif';
  ctx.textAlign = 'right';
  ctx.fillStyle = '#b84a32';
  const done = chars >= letter.body.length;
  ctx.globalAlpha = done ? 0.65 + 0.35 * Math.sin(G.t * 5) : 0.45;
  ctx.fillText(`album ${G.letters.collected.length}/${LETTERS.length} · E ▸`, x + w - 30, y + h - 30);
  ctx.globalAlpha = 1;
}

// Writing a blessing at the Watcher's Mailbox: choose, seal, send.
function drawWriting(ctx, G, view) {
  ctx.fillStyle = 'rgba(8,16,28,0.45)';
  ctx.fillRect(0, 0, view.w, view.h);
  const w = Math.min(720, view.w - 90), h = 372;
  const x = view.w / 2 - w / 2, y = view.h / 2 - h / 2;
  panel(ctx, x, y, w, h, 22);
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillStyle = GOLD;
  ctx.font = 'bold 15px Georgia, serif';
  ctx.fillText('✉  THE WATCHER’S MAILBOX  ✉', view.w / 2, y + 36);
  ctx.fillStyle = PAPER;
  ctx.font = 'bold 28px Georgia, serif';
  ctx.fillText('Write a blessing for a stranger', view.w / 2, y + 72);
  ctx.font = 'italic 16.5px Georgia, serif';
  ctx.fillStyle = 'rgba(255,247,230,0.88)';
  ctx.fillText('Choose with W/S or ↑/↓ — E seals it with wax and gives it to the tide.', view.w / 2, y + 102);
  BLESSINGS.forEach((text, i) => {
    const by = y + 140 + i * 42;
    const selected = i === G.letters.writeIndex;
    if (selected) {
      ctx.fillStyle = 'rgba(255,140,66,0.92)';
      roundedRect(ctx, x + 34, by - 18, w - 68, 37, 18); ctx.fill();
    }
    ctx.fillStyle = selected ? '#fff7e6' : 'rgba(255,247,230,0.82)';
    ctx.font = `${selected ? 'bold ' : ''}17.5px Georgia, serif`;
    ctx.fillText(`${selected ? '✦ ' : ''}${text}`, view.w / 2, by);
  });
  ctx.fillStyle = 'rgba(255,247,230,0.75)';
  ctx.font = '14.5px Georgia, serif';
  ctx.fillText(`letters collected ${G.letters.collected.length}/${LETTERS.length} · blessings sent ${G.letters.sent} · Esc to step away`, view.w / 2, y + h - 24);
}

// Hearts, level badge and XP bar under the quest card.
function drawHeartsAndLevel(ctx, G, view) {
  if (!G.combat) return;
  const c = G.combat;
  const x = 22, y = 168;
  panel(ctx, x, y, 372, 52, 16);
  for (let i = 0; i < c.maxHearts; i++) {
    const hx = x + 30 + i * 34, hy = y + 26;
    const filled = i < c.hearts;
    if (filled && c.invulnT > 0.6) ctx.globalAlpha = 0.55 + 0.45 * Math.sin(G.t * 18);
    drawHeart(ctx, hx, hy, 12.5, filled ? '#ff7d9c' : 'rgba(255,247,230,0.22)');
    ctx.globalAlpha = 1;
  }
  const lx = x + 372 - 118;
  ctx.fillStyle = GOLD;
  ctx.font = 'bold 15px Georgia, serif';
  ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
  ctx.fillText(`★ Lv.${c.level}`, lx, y + 17);
  ctx.fillStyle = 'rgba(255,255,255,0.18)';
  roundedRect(ctx, lx, y + 30, 96, 9, 4.5); ctx.fill();
  const ratio = clamp(c.xp / xpForLevel(c.level), 0, 1);
  const grad = ctx.createLinearGradient(lx, 0, lx + 96, 0);
  grad.addColorStop(0, '#ffb347'); grad.addColorStop(1, '#ff8fab');
  ctx.fillStyle = grad;
  if (ratio > 0.01) { roundedRect(ctx, lx, y + 30, 96 * ratio, 9, 4.5); ctx.fill(); }
  if (c.defeated > 0) {
    ctx.fillStyle = 'rgba(255,247,230,0.85)';
    ctx.font = '13px Georgia, serif';
    ctx.fillText(`shades scattered: ${c.defeated}`, x + 24, y + 66);
  }
  // Warmth: a small sun that dims on cold nights.
  if (typeof G.warmth === 'number') {
    const wx = x + 372 - 118, wy = y + 66;
    ctx.font = '13px Georgia, serif';
    ctx.fillStyle = G.warmth < 0.25 ? '#bfe0ff' : GOLD;
    ctx.textAlign = 'left';
    ctx.fillText(G.warmth < 0.25 ? '❄ cold — find a fire' : '☀ warm', wx, wy);
  }
}

// Cinematic chapter title card, fading in and out.
function drawChapterCard(ctx, G, view) {
  const card = G.story.card;
  const a = clamp(Math.min(card.life, card.maxLife - card.life) / 0.7, 0, 1);
  ctx.save();
  ctx.globalAlpha = a;
  ctx.fillStyle = 'rgba(10,22,36,0.34)';
  ctx.fillRect(0, view.h * 0.30, view.w, 128);
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillStyle = GOLD;
  ctx.font = 'bold 17px Georgia, serif';
  ctx.fillText('✦  EMBERFALL ISLES  ✦', view.w / 2, view.h * 0.30 + 30);
  ctx.shadowColor = 'rgba(0,0,0,0.6)'; ctx.shadowBlur = 14;
  ctx.fillStyle = PAPER;
  ctx.font = 'bold 42px Georgia, serif';
  ctx.fillText(card.title, view.w / 2, view.h * 0.30 + 72);
  ctx.shadowBlur = 0;
  ctx.font = 'italic 20px Georgia, serif';
  ctx.fillStyle = '#ffd98a';
  ctx.fillText(card.sub, view.w / 2, view.h * 0.30 + 108);
  ctx.restore();
}

// Story cutscene dialogue: letterboxed, typewriter-ish, E / click to advance.
function drawCutscene(ctx, G, view) {
  const cs = G.cutscene;
  ctx.fillStyle = 'rgba(8,16,28,0.42)';
  ctx.fillRect(0, 0, view.w, 64);
  ctx.fillRect(0, view.h - 64, view.w, 64);
  const w = Math.min(860, view.w - 90);
  const x = view.w / 2 - w / 2, y = view.h - 196;
  panel(ctx, x, y, w, 118, 20);
  ctx.font = 'bold 15px Georgia, serif';
  const nameW = ctx.measureText(cs.name).width + 30;
  ctx.fillStyle = 'rgba(255,140,66,0.92)';
  roundedRect(ctx, x + 20, y + 14, nameW, 26, 13); ctx.fill();
  ctx.fillStyle = PAPER;
  ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
  ctx.fillText(cs.name, x + 35, y + 28);
  ctx.font = 'italic 21px Georgia, serif';
  const shown = cs.line.slice(0, Math.floor(cs.chars));
  wrapText(ctx, shown, x + 26, y + 64, w - 52, 27);
  ctx.fillStyle = GOLD;
  ctx.font = 'bold 14px Georgia, serif';
  ctx.textAlign = 'right';
  const done = cs.chars >= cs.line.length;
  ctx.globalAlpha = done ? 0.65 + 0.35 * Math.sin(G.t * 5) : 0.4;
  ctx.fillText(done ? 'E ▸' : '…', x + w - 24, y + 100);
  ctx.globalAlpha = 1;
}

function drawQuestCard(ctx, G) {
  const q = currentQuest(G.quests);
  const x = 22, y = 22, w = 372;
  const h = q ? 134 : 84;
  panel(ctx, x, y, w, h, 18);
  // Wax-seal quest icon.
  const seal = ctx.createRadialGradient(x + 30, y + 30, 3, x + 38, y + 38, 24);
  seal.addColorStop(0, '#ffb347'); seal.addColorStop(1, '#e06a2e');
  ctx.fillStyle = seal;
  ctx.beginPath(); ctx.arc(x + 38, y + 38, 22, 0, 6.29); ctx.fill();
  ctx.strokeStyle = PAPER; ctx.lineWidth = 2.5; ctx.stroke();
  ctx.strokeStyle = 'rgba(255,247,230,0.55)'; ctx.lineWidth = 1.2;
  ctx.beginPath(); ctx.arc(x + 38, y + 38, 17.5, 0, 6.29); ctx.stroke();
  // Delivery progress pips under the seal.
  for (let i = 0; i < QUEST_CHAIN.length; i++) {
    ctx.fillStyle = i < G.quests.delivered ? '#f4c542'
      : i === G.quests.index && q ? '#ff8c42' : 'rgba(255,247,230,0.28)';
    ctx.beginPath(); ctx.arc(x + w - 22 - (QUEST_CHAIN.length - 1 - i) * 15, y + 24, i === G.quests.index && q ? 5 : 4, 0, 6.29); ctx.fill();
  }
  ctx.fillStyle = PAPER;
  ctx.font = 'bold 24px Georgia, serif';
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillText(q ? '✉' : '✦', x + 38, y + 39);
  ctx.textAlign = 'left';
  ctx.fillStyle = GOLD;
  ctx.font = 'bold 13px Georgia, serif';
  ctx.fillText(q ? `DELIVERY ${G.quests.index + 1} OF ${QUEST_CHAIN.length}` : 'THE ISLES ARE YOURS', x + 72, y + 24);
  ctx.fillStyle = PAPER;
  ctx.font = 'bold 21px Georgia, serif';
  ctx.fillText(q ? q.title : 'Free Roam', x + 72, y + 48);
  ctx.font = '16px Georgia, serif';
  ctx.fillStyle = 'rgba(255,247,230,0.92)';
  const endY = wrapText(ctx, questHeadline(G.quests), x + 24, y + 80, w - 48, 20);
  if (q && G.questTarget) {
    const metres = Math.round(dist(G.player.x, G.player.y, G.questTarget.x, G.questTarget.y) / 4);
    ctx.fillStyle = GOLD;
    ctx.font = 'bold 15px Georgia, serif';
    ctx.fillText(`➤ ${G.questTarget.name} · ${metres} m · reward ${q.reward} coins`, x + 24, Math.max(endY + 22, y + h - 16));
  }
}

function drawCompass(ctx, G, view) {
  const cx = view.w / 2, y = 40;
  panel(ctx, cx - 150, y - 22, 300, 44, 22);
  const dirs = [['N', -Math.PI / 2], ['NE', -Math.PI / 4], ['E', 0], ['SE', Math.PI / 4],
                ['S', Math.PI / 2], ['SW', 3 * Math.PI / 4], ['W', Math.PI], ['NW', -3 * Math.PI / 4]];
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  for (const [label, ang] of dirs) {
    let rel = ang - G.player.facing;
    while (rel > Math.PI) rel -= Math.PI * 2;
    while (rel < -Math.PI) rel += Math.PI * 2;
    if (Math.abs(rel) > 1.25) continue;
    const x = cx + rel * 108;
    ctx.fillStyle = label === 'N' ? '#ff9d5c' : PAPER;
    ctx.font = `bold ${label.length === 1 ? 18 : 14}px Georgia, serif`;
    ctx.fillText(label, x, y);
  }
  ctx.fillStyle = GOLD;
  ctx.beginPath();
  ctx.moveTo(cx, y - 26); ctx.lineTo(cx - 7, y - 38); ctx.lineTo(cx + 7, y - 38);
  ctx.closePath(); ctx.fill();
  // Clock: sun / moon dial.
  const { darkness } = daylight(G.timeOfDay);
  ctx.font = '17px Georgia, serif';
  ctx.fillStyle = PAPER;
  ctx.fillText(darkness > 0.55 ? '☾ night' : darkness > 0.25 ? '☀ dusk' : '☀ day', cx + 196, y);
}

function drawPurse(ctx, G, view) {
  const x = view.w - 252, y = 240;
  panel(ctx, x, y, 230, 46, 23);
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#f4c542';
  ctx.beginPath(); ctx.arc(x + 30, y + 23, 12, 0, 6.29); ctx.fill();
  ctx.fillStyle = '#ffe9a3';
  ctx.beginPath(); ctx.arc(x + 26, y + 19, 4.5, 0, 6.29); ctx.fill();
  ctx.fillStyle = PAPER;
  ctx.font = 'bold 20px Georgia, serif';
  ctx.textAlign = 'left';
  ctx.fillText(String(G.quests.coins), x + 50, y + 24);
  ctx.fillStyle = '#ffb347';
  ctx.save();
  ctx.translate(x + 128, y + 23); ctx.rotate(0.2);
  ctx.beginPath();
  ctx.moveTo(0, -13); ctx.lineTo(8, 0); ctx.lineTo(0, 13); ctx.lineTo(-8, 0);
  ctx.closePath(); ctx.fill();
  ctx.restore();
  ctx.fillStyle = PAPER;
  ctx.fillText(`${shardsFound(G.quests)}/12`, x + 146, y + 24);
}

function drawStaminaAndSpeed(ctx, G, view) {
  // Stamina (on foot) bottom-left, with the controls reminder.
  const x = 22, y = view.h - 96;
  panel(ctx, x, y, 268, 74, 16);
  ctx.fillStyle = PAPER;
  ctx.font = 'bold 13px Georgia, serif';
  ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
  ctx.fillText(G.player.mode === 'foot' ? 'STAMINA · SHIFT TO SPRINT' : G.player.mode === 'bike' ? 'MOTORCYCLE · SHIFT TO BOOST' : 'SAILBOAT · SHIFT TO SURGE', x + 16, y + 20);
  ctx.fillStyle = 'rgba(255,255,255,0.18)';
  roundedRect(ctx, x + 16, y + 34, 236, 12, 6); ctx.fill();
  const ratio = G.player.mode === 'foot' ? G.player.stamina : clamp(G.speedRatio, 0, 1);
  const grad = ctx.createLinearGradient(x + 16, 0, x + 252, 0);
  grad.addColorStop(0, '#79bd63'); grad.addColorStop(1, '#f4c542');
  ctx.fillStyle = grad;
  if (ratio > 0.01) { roundedRect(ctx, x + 16, y + 34, 236 * ratio, 12, 6); ctx.fill(); }
  ctx.fillStyle = 'rgba(255,247,230,0.85)';
  ctx.font = '13.5px Georgia, serif';
  ctx.fillText('WASD move · E interact · M map · wheel zoom', x + 16, y + 60);

  // Speedometer bottom-right.
  const sx = view.w - 150, sy = view.h - 96;
  panel(ctx, sx, sy, 128, 74, 16);
  const kmh = Math.round(Math.hypot(G.player.vx, G.player.vy) * 0.14);
  ctx.textAlign = 'center';
  ctx.fillStyle = PAPER;
  ctx.font = 'bold 34px Georgia, serif';
  ctx.fillText(String(kmh), sx + 64, sy + 30);
  ctx.fillStyle = GOLD;
  ctx.font = 'bold 12px Georgia, serif';
  ctx.fillText('KM/H', sx + 64, sy + 58);
}

// Edge arrow pointing at the quest target when it is off-screen.
function drawOffscreenArrow(ctx, G, view) {
  if (!G.questTarget) return;
  const { camera } = G;
  const sx = (G.questTarget.x - camera.x) * camera.zoom + view.w / 2;
  const sy = (G.questTarget.y - camera.y) * camera.zoom + view.h / 2;
  if (sx > 60 && sx < view.w - 60 && sy > 60 && sy < view.h - 60) return;
  const ang = Math.atan2(sy - view.h / 2, sx - view.w / 2);
  const ex = clamp(sx, 74, view.w - 74), ey = clamp(sy, 120, view.h - 190);
  ctx.save();
  ctx.translate(ex, ey); ctx.rotate(ang);
  ctx.fillStyle = '#ff8c42';
  ctx.beginPath();
  ctx.moveTo(30, 0); ctx.lineTo(-16, -19); ctx.lineTo(-6, 0); ctx.lineTo(-16, 19);
  ctx.closePath(); ctx.fill();
  ctx.strokeStyle = PAPER; ctx.lineWidth = 3; ctx.stroke();
  ctx.restore();
  const metres = Math.round(dist(G.player.x, G.player.y, G.questTarget.x, G.questTarget.y) / 4);
  ctx.fillStyle = INK;
  roundedRect(ctx, ex - 44, ey + 26, 88, 28, 14); ctx.fill();
  ctx.fillStyle = PAPER;
  ctx.font = 'bold 16px Georgia, serif';
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillText(`${metres} m`, ex, ey + 41);
}

function drawPrompt(ctx, G, view) {
  ctx.font = 'bold 19px Georgia, serif';
  const w = ctx.measureText(G.prompt).width + 64;
  const x = view.w / 2 - w / 2, y = view.h - 128;
  panel(ctx, x, y, w, 48, 24);
  ctx.fillStyle = '#ff8c42';
  ctx.beginPath(); ctx.arc(x + 30, y + 24, 16, 0, 6.29); ctx.fill();
  ctx.fillStyle = PAPER;
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillText('E', x + 30, y + 25);
  ctx.textAlign = 'left';
  ctx.fillText(G.prompt, x + 56, y + 25);
}

function drawDialogue(ctx, G, view) {
  const w = Math.min(640, view.w - 80);
  const x = view.w / 2 - w / 2, y = view.h - 216;
  panel(ctx, x, y, w, 78, 18);
  ctx.fillStyle = 'rgba(255,217,138,0.20)';
  ctx.font = 'bold 64px Georgia, serif';
  ctx.textAlign = 'right'; ctx.textBaseline = 'middle';
  ctx.fillText('”', x + w - 16, y + 34);
  ctx.font = 'bold 15px Georgia, serif';
  const nameW = ctx.measureText(G.dialogue.name).width + 26;
  ctx.fillStyle = 'rgba(255,140,66,0.9)';
  roundedRect(ctx, x + 18, y + 10, nameW, 24, 12); ctx.fill();
  ctx.fillStyle = PAPER;
  ctx.textAlign = 'left';
  ctx.fillText(G.dialogue.name, x + 31, y + 23);
  ctx.fillStyle = PAPER;
  ctx.font = 'italic 18px Georgia, serif';
  wrapText(ctx, `“${G.dialogue.line}”`, x + 24, y + 50, w - 48, 22);
}

function drawToasts(ctx, G, view) {
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  G.toasts.forEach((toast, i) => {
    const a = clamp(toast.life / 0.6, 0, 1) * clamp((toast.maxLife - toast.life) / 0.25 + 0.2, 0, 1);
    ctx.font = 'bold 21px Georgia, serif';
    const w = ctx.measureText(toast.text).width + 52;
    const x = view.w / 2 - w / 2, y = 158 + i * 54;
    ctx.globalAlpha = a;
    panel(ctx, x, y, w, 44, 22);
    ctx.fillStyle = '#f4c542';
    ctx.beginPath(); ctx.arc(x + 20, y + 22, 4, 0, 6.29); ctx.fill();
    ctx.beginPath(); ctx.arc(x + w - 20, y + 22, 4, 0, 6.29); ctx.fill();
    ctx.fillStyle = toast.color || PAPER;
    ctx.fillText(toast.text, view.w / 2, y + 23);
    ctx.globalAlpha = 1;
  });
}

// ---- Full screens -------------------------------------------------------------------
export function drawTitle(ctx, G, view) {
  const grad = ctx.createLinearGradient(0, 0, 0, view.h);
  grad.addColorStop(0, 'rgba(16,28,52,0.30)');
  grad.addColorStop(0.6, 'rgba(16,28,52,0.10)');
  grad.addColorStop(1, 'rgba(16,28,52,0.55)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, view.w, view.h);
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillStyle = GOLD;
  ctx.font = 'bold 19px Georgia, serif';
  ctx.fillText('✦  AN OPEN-WORLD COURIER ADVENTURE  ✦', view.w / 2, view.h * 0.16);
  ctx.shadowColor = 'rgba(0,0,0,0.55)'; ctx.shadowBlur = 18; ctx.shadowOffsetY = 4;
  ctx.fillStyle = PAPER;
  ctx.font = 'bold 84px Georgia, serif';
  ctx.fillText('EMBERFALL ISLES', view.w / 2, view.h * 0.16 + 66);
  ctx.font = 'italic 30px Georgia, serif';
  ctx.fillStyle = '#ffd98a';
  ctx.fillText('— Courier of the Dusk —', view.w / 2, view.h * 0.16 + 122);
  ctx.strokeStyle = 'rgba(255,217,138,0.75)'; ctx.lineWidth = 1.6;
  for (const dir of [-1, 1]) {
    ctx.beginPath();
    ctx.moveTo(view.w / 2 + dir * 196, view.h * 0.16 + 140);
    ctx.lineTo(view.w / 2 + dir * 330, view.h * 0.16 + 140);
    ctx.stroke();
  }
  ctx.shadowBlur = 0; ctx.shadowOffsetY = 0;
  ctx.font = '19px Georgia, serif';
  ctx.fillStyle = 'rgba(255,247,230,0.95)';
  ctx.fillText('Ten years ago the lamp went dark and the mail boat never came home.', view.w / 2, view.h * 0.16 + 168);
  ctx.fillText('Tonight, ride your mother’s route. Six deliveries, shadow-things to scatter,', view.w / 2, view.h * 0.16 + 196);
  ctx.fillText('and one great lamp waiting for its light.', view.w / 2, view.h * 0.16 + 224);
  // Start button.
  const bw = 340, bh = 62, bx = view.w / 2 - bw / 2, by = view.h * 0.72;
  const pulse = 1 + Math.sin(G.t * 3) * 0.015;
  ctx.save();
  ctx.translate(view.w / 2, by + bh / 2); ctx.scale(pulse, pulse); ctx.translate(-view.w / 2, -(by + bh / 2));
  ctx.fillStyle = '#ff8c42';
  roundedRect(ctx, bx, by, bw, bh, 31); ctx.fill();
  ctx.strokeStyle = PAPER; ctx.lineWidth = 3;
  roundedRect(ctx, bx, by, bw, bh, 31); ctx.stroke();
  ctx.fillStyle = PAPER;
  ctx.font = 'bold 25px Georgia, serif';
  ctx.fillText('▶  Start the Route', view.w / 2, by + bh / 2 + 1);
  ctx.restore();
  ctx.font = '16.5px Georgia, serif';
  ctx.fillStyle = 'rgba(255,247,230,0.9)';
  ctx.fillText('WASD — move      Shift — sprint & boost      E — talk, deliver, ride', view.w / 2, by + bh + 42);
  ctx.fillText('J / Space — swing lantern      K — dodge roll      M — map      P — pause      Wheel — zoom', view.w / 2, by + bh + 70);
  G._startButton = { x: bx, y: by, w: bw, h: bh };
}

export function drawPause(ctx, G, view) {
  ctx.fillStyle = 'rgba(10,22,36,0.58)';
  ctx.fillRect(0, 0, view.w, view.h);
  const w = 460, h = 330, x = view.w / 2 - w / 2, y = view.h / 2 - h / 2;
  panel(ctx, x, y, w, h, 22);
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillStyle = PAPER;
  ctx.font = 'bold 40px Georgia, serif';
  ctx.fillText('Paused', view.w / 2, y + 58);
  ctx.font = '18px Georgia, serif';
  ctx.fillStyle = 'rgba(255,247,230,0.92)';
  const lines = [
    `Deliveries made: ${G.quests.delivered} of ${QUEST_CHAIN.length}`,
    `Coins: ${G.quests.coins}    Ember shards: ${shardsFound(G.quests)} of 12`,
    G.combat ? `Level ${G.combat.level} · shades scattered: ${G.combat.defeated} · achievements: ${G.combat.achievements.length}` : '',
    'WASD move · Shift sprint/boost · E interact',
    'J/Space swing lantern · K dodge · M map · wheel zooms',
    '',
    'Press P or Esc to keep riding.',
  ];
  lines.forEach((line, i) => ctx.fillText(line, view.w / 2, y + 118 + i * 30));
}

export function drawComplete(ctx, G, view) {
  ctx.fillStyle = 'rgba(10,22,36,0.42)';
  ctx.fillRect(0, 0, view.w, view.h);
  const w = 620, h = 380, x = view.w / 2 - w / 2, y = view.h / 2 - h / 2;
  panel(ctx, x, y, w, h, 24);
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillStyle = GOLD;
  ctx.font = 'bold 17px Georgia, serif';
  ctx.fillText('✦  THE LAMP IS LIT  ✦', view.w / 2, y + 52);
  ctx.fillStyle = PAPER;
  ctx.font = 'bold 46px Georgia, serif';
  ctx.fillText('Route Complete!', view.w / 2, y + 102);
  // Star rating: shards and a swift route earn the third star.
  const stars = 1 + (shardsFound(G.quests) >= 6 ? 1 : 0) + (shardsFound(G.quests) >= 12 || G.elapsed < 420 ? 1 : 0);
  ctx.font = '34px Georgia, serif';
  for (let i = 0; i < 3; i++) {
    ctx.fillStyle = i < stars ? '#f4c542' : 'rgba(255,247,230,0.25)';
    ctx.fillText('★', view.w / 2 + (i - 1) * 46, y + 138);
  }
  ctx.font = '19px Georgia, serif';
  ctx.fillStyle = 'rgba(255,247,230,0.94)';
  const mins = Math.floor(G.elapsed / 60), secs = Math.floor(G.elapsed % 60);
  const lines = [
    'Every parcel delivered, and the Duskfall Lighthouse',
    'burns over Emberfall once more.',
    '',
    `Time on the route: ${mins}:${String(secs).padStart(2, '0')}    Coins: ${G.quests.coins}    Shards: ${shardsFound(G.quests)}/12`,
    G.combat ? `Level ${G.combat.level} · shades scattered: ${G.combat.defeated} · achievements: ${G.combat.achievements.length}` : '',
    '',
    'Press Enter to keep exploring the isles,',
    'or R to ride the route again from dawn.',
  ];
  lines.forEach((line, i) => ctx.fillText(line, view.w / 2, y + 176 + i * 27));
  // Wren's letter, beneath the panel, in her own hand.
  ctx.font = 'italic 19px Georgia, serif';
  ctx.fillStyle = 'rgba(255,240,214,0.96)';
  FINALE_LETTER.forEach((line, i) => ctx.fillText(line, view.w / 2, y + h + 34 + i * 26));
}
