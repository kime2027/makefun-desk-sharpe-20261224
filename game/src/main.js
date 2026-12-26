// Emberfall Isles — Courier of the Dusk.
// An open-world delivery adventure across five islands: ride the motorcycle,
// sail the bay, walk the shrine steps, and light the Duskfall Lighthouse
// before night swallows the archipelago.
//
// This module owns the game state and loop; world data, rendering, quests,
// vehicles, input and sound each live in their own module.

import { clamp, dist, lerp } from './config.js';
import { VILLAGERS, isLand } from './world.js';
import { attachInput, input, tapped, endInputFrame } from './input.js';
import { createPlayer, updatePlayerOnFoot, updateScarf } from './player.js';
import { createVehicles, updateVehicle, idleVehicle } from './vehicle.js';
import { createQuestState, questTarget, interactWithQuest, collectPickups } from './quests.js';
import { drawScene } from './render.js';
import { drawMinimap, drawBigMap } from './minimap.js';
import { drawHud, drawTitle, drawPause, drawComplete } from './hud.js';
import { ensureAudio, setEngine, sfx } from './audio.js';
import { applyShot, burstConfetti } from './shots.js';
import { createStoryState, queuePrologue, beginChapter, heartBeat } from './story.js';
import { createCombatState, playerSwing, playerDodge, updateCombat, checkAchievements } from './combat.js';
import { daylight } from './render.js';
import { createLetterState, openBottle, readCarving, MAILBOX, BLESSINGS } from './letters.js';
import { createBuildState, nearestNode, nodePrompt, gather, placeBuild, updateBuild, nearComfort, BUILDABLES } from './build.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const statusEl = document.getElementById('status');
const view = { w: 1280, h: 720 };

function resize() {
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  view.w = window.innerWidth; view.h = window.innerHeight;
  canvas.width = Math.round(view.w * dpr);
  canvas.height = Math.round(view.h * dpr);
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
}
window.addEventListener('resize', resize);
resize();
attachInput(canvas);

function freshState() {
  const G = {
    screen: 'title',           // title | playing | paused | complete
    t: 0,                      // world clock (animation)
    elapsed: 0,                // route timer
    timeOfDay: 0.66,           // late afternoon; dusk falls as you ride
    player: createPlayer(),
    vehicles: createVehicles(),
    quests: createQuestState(),
    story: createStoryState(),
    combat: createCombatState(),
    letters: createLetterState(),
    build: createBuildState(),
    explored: new Set(),
    warmth: 1,
    cutscene: null,
    villagers: VILLAGERS.map(v => ({ ...v, homeX: v.x, homeY: v.y, facing: Math.PI / 2 })),
    camera: { x: 1620, y: 1120, zoom: 0.62, targetZoom: 0.78 },
    particles: [], toasts: [],
    prompt: null, dialogue: null,
    questTarget: null,
    mapOpen: false,
    lampLit: false,
    aimAngle: -Math.PI / 2,
    waypoint: null,
    speedRatio: 0,
    finaleTimer: 0,
    shotMode: false,
    petalTimer: 0,
    fireworkTimer: 0,
    shardHintTimer: 0,
    chimeTimer: 9,
  };
  G.refreshQuestTarget = () => { G.questTarget = questTarget(G.quests); };
  G.refreshQuestTarget();
  return G;
}

let G = freshState();
const shotName = new URLSearchParams(location.search).get('shot');
if (shotName) applyShot(G, shotName);

function toast(text, color) {
  G.toasts.push({ text, color, life: 4, maxLife: 4 });
  if (G.toasts.length > 3) G.toasts.shift();
  statusEl.textContent = text;
}

// ---- Interaction ------------------------------------------------------------------
function nearestVehicle() {
  let best = null;
  for (const veh of Object.values(G.vehicles)) {
    const d = dist(G.player.x, G.player.y, veh.x, veh.y);
    if (d < 105 && (!best || d < best.d)) best = { veh, d };
  }
  return best;
}

function nearestVillager() {
  let best = null;
  for (const v of G.villagers) {
    const d = dist(G.player.x, G.player.y, v.x, v.y);
    if (d < 95 && (!best || d < best.d)) best = { v, d };
  }
  return best;
}

function findShoreSpot(x, y) {
  for (let r = 40; r <= 260; r += 22) {
    for (let i = 0; i < 16; i++) {
      const a = (i / 16) * Math.PI * 2;
      const sx = x + Math.cos(a) * r, sy = y + Math.sin(a) * r;
      if (isLand(sx, sy)) return { x: sx, y: sy };
    }
  }
  return null;
}

function updatePrompt() {
  const p = G.player;
  G.prompt = null;
  if (p.mode === 'bike') G.prompt = 'Hop off the motorcycle';
  else if (p.mode === 'boat') G.prompt = findShoreSpot(p.x, p.y) ? 'Step ashore' : 'Sail closer to a dock to step ashore';
  else {
    const veh = nearestVehicle();
    const target = G.questTarget;
    const atTarget = target && dist(p.x, p.y, target.x, target.y) < 135;
    const bottle = G.letters.bottles.find(b => dist(p.x, p.y, b.x, b.y) < 78);
    const node = nearestNode(G.build, p);
    if (bottle) G.prompt = bottle.read ? 'Re-read the drift letter' : 'Open the drift bottle ✉';
    else if (node && !atTarget) G.prompt = nodePrompt(node);
    else if (dist(p.x, p.y, MAILBOX.x, MAILBOX.y) < 95) G.prompt = "Write a blessing at the Watcher's Mailbox";
    else if (G.lampLit && dist(p.x, p.y, 470, 400) < 150) G.prompt = 'Read the carving inside the lighthouse door';
    else if (atTarget) {
      G.prompt = G.quests.stage === 'pickup' && G.quests.index < 5
        ? 'Pick up the delivery' : G.quests.index === 5 ? 'Light the great lamp ✦' : 'Deliver the parcel';
    } else if (veh) G.prompt = veh.veh.kind === 'bike' ? 'Ride the motorcycle' : 'Board the sailboat';
    else {
      const near = nearestVillager();
      if (near) G.prompt = `Chat with ${near.v.name}`;
    }
  }
}

function interact() {
  const p = G.player;
  ensureAudio();
  if (p.mode !== 'foot') {
    if (p.mode === 'boat') {
      const shore = findShoreSpot(p.x, p.y);
      if (!shore) { toast('Too far from shore — sail to a dock first.'); return; }
      p.x = shore.x; p.y = shore.y;
      sfx.splash();
    }
    p.mode = 'foot'; p.vx = 0; p.vy = 0;
    sfx.ui();
    return;
  }
  // Drift bottles and the Watcher's Mailbox: small rituals, first.
  const bottle = G.letters.bottles.find(b => dist(p.x, p.y, b.x, b.y) < 78);
  if (bottle) {
    const letter = openBottle(G.letters, bottle);
    sfx.heart();
    burstConfetti(G, bottle.x, bottle.y - 30, 30);
    toast(`✉  A drift letter: “${letter.title}” — album ${G.letters.collected.length}/10`, '#bfe8dc');
    return;
  }
  if (dist(p.x, p.y, MAILBOX.x, MAILBOX.y) < 95) {
    G.letters.writing = true;
    sfx.ui();
    return;
  }
  if (G.lampLit && dist(p.x, p.y, 470, 400) < 150) {
    readCarving(G.letters);
    sfx.bell();
    toast('✦  Inside the lighthouse door, a carving catches the lamplight…', '#ffd98a');
    return;
  }
  // Quest next: delivering beats chatting.
  const questIndexBefore = G.quests.index;
  const event = interactWithQuest(G.quests, p);
  if (event) {
    G.refreshQuestTarget();
    if (event.type === 'pickup') beginChapter(G.story, questIndexBefore);
    if (event.type === 'pickup') {
      toast(`✉  ${event.message} Follow the golden route.`);
      sfx.pickup();
      burstConfetti(G, p.x, p.y - 30, 26);
    } else if (event.type === 'finale') {
      G.lampLit = true;
      G.finaleTimer = 4.6; G.fireworkTimer = 0.1;
      toast('✦  The Duskfall lamp is lit!', '#ffd98a');
      beginChapter(G.story, questIndexBefore);
      G.story.queue.push({ name: 'Wren the Keeper', line: event.message });
      const finaleHeart = heartBeat(G.story, questIndexBefore);
      if (finaleHeart) G.story.queue.push({ name: 'Emberfall', line: finaleHeart });
      sfx.bell(); sfx.fanfare();
      burstConfetti(G, 470, 180, 150);
      burstConfetti(G, p.x, p.y - 40, 80);
    } else {
      toast(`★  +${event.reward} coins — ${event.quest.title} delivered!`, '#ffd98a');
      const speaker = event.quest.to === 'harbor' ? 'Tomas the Fisher'
        : event.quest.to === 'windmill' ? 'Pavel the Miller'
        : event.quest.to === 'shrine' ? 'Suki the Shrinekeeper'
        : event.quest.to === 'observatory' ? 'Odo the Astronomer' : 'Wren the Keeper';
      G.story.queue.push({ name: speaker, line: event.message });
      const heart = heartBeat(G.story, questIndexBefore);
      if (heart) G.story.queue.push({ name: speaker, line: heart });
      // The next chapter opens as the road calls again.
      if (!G.quests.finished) beginChapter(G.story, G.quests.index);
      sfx.deliver();
      burstConfetti(G, p.x, p.y - 36, 90);
      G.particles.push({ kind: 'floatText', text: `+${event.reward} coins`, x: p.x, y: p.y - 96, vx: 0, vy: 0, rot: 0, vr: 0, life: 1.6, maxLife: 1.6, size: 20 });
    }
    return;
  }
  const veh = nearestVehicle();
  if (veh) {
    p.mode = veh.veh.kind;
    p.x = veh.veh.x; p.y = veh.veh.y; p.facing = veh.veh.facing;
    toast(veh.veh.kind === 'bike'
      ? '🏍  Motorcycle — roads are fastest, Shift boosts.'
      : '⛵  Sailboat — cut across the bays, Shift surges.');
    sfx.ui();
    if (veh.veh.kind === 'boat') sfx.splash();
    return;
  }
  const near = nearestVillager();
  if (near) {
    const pool = [near.v.line, ...(near.v.lines || [])];
    near.v.chatCount = (near.v.chatCount || 0) + 1;
    G.dialogue = { name: near.v.name, line: pool[(near.v.chatCount - 1) % pool.length], life: 6 };
    near.v.facing = Math.atan2(p.y - near.v.y, p.x - near.v.x);
    sfx.ui();
  }
}

// ---- Particles ----------------------------------------------------------------------
function spawnAmbientPetals(dt) {
  G.petalTimer -= dt;
  if (G.petalTimer > 0) return;
  G.petalTimer = 0.16;
  // Cherry petals and dandelion seeds share the evening breeze.
  const seed = Math.random() < 0.42;
  G.particles.push({
    kind: seed ? 'seed' : 'petal',
    x: G.camera.x + (Math.random() - 0.5) * 1700,
    y: G.camera.y - 520 + Math.random() * 240,
    vx: -24 - Math.random() * 30, vy: seed ? 8 + Math.random() * 14 : 16 + Math.random() * 22,
    rot: Math.random() * 6.28, vr: (Math.random() - 0.5) * 2.6,
    life: 8, maxLife: 8, size: 5,
  });
}

// Finale fireworks over the lighthouse: a rising shell, then a coloured burst.
function launchFirework() {
  const colors = ['#ff8c42', '#f4c542', '#f2a7bb', '#7ec8d8', '#b7e39a', '#fff3da'];
  const cx = 470 + (Math.random() - 0.5) * 560;
  const cy = 40 + Math.random() * 170;
  const color = colors[Math.floor(Math.random() * colors.length)];
  for (let i = 0; i < 42; i++) {
    const a = (i / 42) * Math.PI * 2 + Math.random() * 0.15;
    const speed = 130 + Math.random() * 190;
    G.particles.push({
      kind: 'confetti', x: cx, y: cy,
      vx: Math.cos(a) * speed, vy: Math.sin(a) * speed,
      rot: Math.random() * 6.28, vr: (Math.random() - 0.5) * 8,
      life: 1.3 + Math.random() * 0.9, maxLife: 2.2, size: 6, color,
    });
  }
  G.particles.push({ kind: 'ring', x: cx, y: cy, vx: 0, vy: 0, rot: 0, vr: 0, life: 0.8, maxLife: 0.8, size: 240 });
  sfx.firework();
}

function updateParticles(dt) {
  for (const pt of G.particles) {
    pt.life -= dt;
    pt.x += pt.vx * dt; pt.y += pt.vy * dt;
    pt.rot += (pt.vr || 0) * dt;
    if (pt.kind === 'confetti') { pt.vy += 420 * dt; pt.vx *= Math.exp(-1.6 * dt); }
    if (pt.kind === 'spark') { pt.vy -= 30 * dt; }
    if (pt.kind === 'petal' || pt.kind === 'seed') { pt.x += Math.sin(G.t * 2.2 + pt.rot * 4) * 26 * dt; }
    if (pt.kind === 'shade' || pt.kind === 'heart') { pt.x += Math.sin(G.t * 3 + pt.y * 0.05) * 18 * dt; }
    if (pt.kind === 'floatText') { pt.y -= 44 * dt; }
  }
  G.particles = G.particles.filter(pt => pt.life > 0);
}

function handleCombatEvents(events) {
  for (const e of events) {
    if (e.type === 'swing') sfx.swing();
    else if (e.type === 'hit') {
      sfx.hit();
      for (let i = 0; i < 10; i++)
        G.particles.push({ kind: 'spark', x: e.x, y: e.y - 18, vx: (Math.random() - 0.5) * 260, vy: -Math.random() * 200, rot: 0, vr: 0, life: 0.55, maxLife: 0.55, size: 3.6 });
      G.particles.push({ kind: 'floatText', text: `-${e.dmg}`, x: e.x, y: e.y - 58, vx: 0, vy: 0, rot: 0, vr: 0, life: 0.8, maxLife: 0.8, size: 20 });
    } else if (e.type === 'defeated') {
      sfx.scatter();
      // The shade dissolves into violet fireflies and drifting hearts.
      for (let i = 0; i < 26; i++)
        G.particles.push({ kind: 'shade', x: e.x + (Math.random() - 0.5) * 44, y: e.y - 16 + (Math.random() - 0.5) * 30, vx: (Math.random() - 0.5) * 90, vy: -40 - Math.random() * 90, rot: 0, vr: 0, life: 1.5 + Math.random(), maxLife: 2.4, size: 4.2 });
      for (let i = 0; i < 3; i++)
        G.particles.push({ kind: 'heart', x: e.x + (i - 1) * 22, y: e.y - 34, vx: (i - 1) * 18, vy: -52, rot: 0, vr: 0, life: 1.3, maxLife: 1.3, size: 8 });
      G.particles.push({ kind: 'floatText', text: `+${e.xp} XP`, x: e.x, y: e.y - 84, vx: 0, vy: 0, rot: 0, vr: 0, life: 1.2, maxLife: 1.2, size: 20 });
      toast(`✦  ${e.monster.type === 'brute' ? 'Reef Brute' : 'Shadow-thing'} scattered into fireflies!`, '#d8c8ff');
    } else if (e.type === 'levelup') {
      sfx.levelup();
      toast(`★  Level ${e.level}! The lantern burns brighter${e.level >= 3 ? ' — swings hit harder' : ''}.`, '#ffd98a');
      burstConfetti(G, G.player.x, G.player.y - 40, 70);
    } else if (e.type === 'playerHurt') {
      sfx.hurt();
      G.camera.shake = 9;
      toast(`♥  Ouch! ${e.hearts} hearts left — dodge with K, or ride away.`, '#ffb3c2');
    } else if (e.type === 'playerDown') {
      toast('✦  The isles carry you home… hearts restored at the village green.', '#ffd98a');
      G.player.x = 1550; G.player.y = 1210; G.player.vx = 0; G.player.vy = 0;
      burstConfetti(G, G.player.x, G.player.y - 40, 60);
    } else if (e.type === 'heartPickup') {
      sfx.heart();
      G.particles.push({ kind: 'heart', x: e.x, y: e.y - 20, vx: 0, vy: -60, rot: 0, vr: 0, life: 1, maxLife: 1, size: 11 });
    } else if (e.type === 'coinPickup') {
      G.quests.coins += e.amount;
      sfx.coin();
      G.particles.push({ kind: 'floatText', text: `+${e.amount}`, x: e.x, y: e.y - 26, vx: 0, vy: 0, rot: 0, vr: 0, life: 0.9, maxLife: 0.9, size: 20 });
    } else if (e.type === 'regen') {
      sfx.heart();
    }
  }
  for (const a of checkAchievements(G)) {
    toast(`${a.icon}  Achievement — ${a.title}: ${a.desc}`, '#ffd98a');
    sfx.levelup();
  }
}

function handleWorldEvents(events) {
  for (const e of events) {
    if (e.type === 'step') sfx.step();
    else if (e.type === 'bump') { sfx.bump(); G.camera.shake = 7; }
    else if (e.type === 'dust' || e.type === 'wake') {
      G.particles.push({ kind: e.type, x: e.x, y: e.y, vx: (Math.random() - 0.5) * 24, vy: (Math.random() - 0.5) * 24, rot: 0, vr: 0, life: 0.8, maxLife: 0.8, size: 13 });
    }
  }
}

// ---- Update ----------------------------------------------------------------------------
function update(dt) {
  G.t += dt;
  const p = G.player;

  if (G.screen === 'title') {
    // Slow cinematic pan over the village at golden hour.
    G.camera.x = 1620 + Math.sin(G.t * 0.07) * 260;
    G.camera.y = 1120 + Math.cos(G.t * 0.05) * 130;
    G.camera.zoom = lerp(G.camera.zoom, 0.58, dt);
    G.timeOfDay = 0.72 + Math.sin(G.t * 0.03) * 0.012;
    updateVillagers(dt);
    spawnAmbientPetals(dt);
    updateParticles(dt);
    if (tapped('Enter') || tapped('Space') || (input.mouse.clicked && insideStartButton())) startRoute();
    return;
  }
  if (G.screen === 'paused') {
    if (tapped('KeyP') || tapped('Escape') || tapped('Enter')) { G.screen = 'playing'; sfx.ui(); }
    return;
  }
  if (G.screen === 'complete') {
    G.fireworkTimer -= dt;
    if (G.fireworkTimer <= 0) { G.fireworkTimer = 0.9; launchFirework(); }
    updateParticles(dt);
    spawnAmbientPetals(dt);
    if (tapped('Enter')) { G.screen = 'playing'; toast('Free roam — the isles are yours, courier.'); }
    if (tapped('KeyR')) restart();
    return;
  }

  // Playing.
  G.elapsed += dt;
  G.timeOfDay = (G.timeOfDay + dt / 300) % 1; // a full day every five minutes
  if (tapped('KeyP') || tapped('Escape')) {
    if (G.mapOpen) G.mapOpen = false;
    else { G.screen = 'paused'; setEngine(false, 0); }
    sfx.ui();
    return;
  }
  if (tapped('KeyM')) { G.mapOpen = !G.mapOpen; sfx.ui(); }
  if (tapped('KeyR') && G.quests.finished) restart();
  if (G.mapOpen) { updateParticles(dt); return; }

  // Build menu.
  if (G.build.menuOpen) {
    spawnAmbientPetals(dt);
    updateParticles(dt);
    if (tapped('KeyW') || tapped('ArrowUp')) { G.build.menuIndex = (G.build.menuIndex + BUILDABLES.length - 1) % BUILDABLES.length; sfx.ui(); }
    if (tapped('KeyS') || tapped('ArrowDown')) { G.build.menuIndex = (G.build.menuIndex + 1) % BUILDABLES.length; sfx.ui(); }
    if (tapped('Escape') || tapped('KeyB') || tapped('KeyP')) { G.build.menuOpen = false; sfx.ui(); return; }
    if (tapped('KeyE') || tapped('Enter')) {
      const result = placeBuild(G.build, p);
      if (result.ok) {
        G.build.menuOpen = false;
        sfx.deliver();
        burstConfetti(G, result.placed.x, result.placed.y - 40, 60);
        toast(`${result.item.icon}  ${result.item.name} placed — the isles feel warmer already.`, '#ffd98a');
        if (G.build.placed.length === 1) toast('✦  Achievement — First Comfort Built', '#ffd98a');
      } else {
        toast(`🪵  ${result.reason}`);
        sfx.bump();
      }
    }
    return;
  }

  // Reading a drift letter / writing a blessing: quiet, unhurried screens.
  if (G.letters.reading) {
    G.letters.reading.chars += dt * 52;
    spawnAmbientPetals(dt);
    updateParticles(dt);
    if (tapped('KeyE') || tapped('Space') || tapped('Enter') || tapped('Escape') || input.mouse.clicked) {
      if (G.letters.reading.chars < G.letters.reading.letter.body.length && !tapped('Escape'))
        G.letters.reading.chars = G.letters.reading.letter.body.length;
      else G.letters.reading = null;
      sfx.ui();
    }
    return;
  }
  if (G.letters.writing) {
    spawnAmbientPetals(dt);
    updateParticles(dt);
    if (tapped('KeyW') || tapped('ArrowUp')) { G.letters.writeIndex = (G.letters.writeIndex + BLESSINGS.length - 1) % BLESSINGS.length; sfx.ui(); }
    if (tapped('KeyS') || tapped('ArrowDown')) { G.letters.writeIndex = (G.letters.writeIndex + 1) % BLESSINGS.length; sfx.ui(); }
    if (tapped('Escape') || tapped('KeyP')) { G.letters.writing = false; sfx.ui(); return; }
    if (tapped('KeyE') || tapped('Enter')) {
      G.letters.writing = false;
      G.letters.sent += 1;
      sfx.deliver();
      burstConfetti(G, MAILBOX.x, MAILBOX.y - 70, 80);
      for (let i = 0; i < 5; i++)
        G.particles.push({ kind: 'heart', x: MAILBOX.x + (i - 2) * 26, y: MAILBOX.y - 80, vx: (i - 2) * 22, vy: -70, rot: 0, vr: 0, life: 1.6, maxLife: 1.6, size: 10 });
      toast('✉  Sealed with wax and given to the tide. Somewhere, a stranger will smile.', '#ffd98a');
      if (G.letters.sent === 1) toast('✦  Achievement — First Blessing Sent', '#ffd98a');
    }
    return;
  }

  // Story cutscenes: the world holds its breath while lines play.
  if (G.story.card) { G.story.card.life -= dt; if (G.story.card.life <= 0) G.story.card = null; }
  if (!G.cutscene && G.story.queue.length && G.finaleTimer <= 0) {
    const next = G.story.queue.shift();
    G.cutscene = { ...next, chars: 0 };
    sfx.story();
  }
  if (G.cutscene) {
    G.cutscene.chars += dt * 46;
    updateVillagers(dt);
    spawnAmbientPetals(dt);
    updateParticles(dt);
    if (tapped('KeyE') || tapped('Space') || tapped('Enter') || input.mouse.clicked) {
      if (G.cutscene.chars < G.cutscene.line.length) G.cutscene.chars = G.cutscene.line.length;
      else G.cutscene = null;
      sfx.ui();
    }
    return;
  }

  if (tapped('KeyE')) interact();
  // Guardian combat: swing the lantern, dodge-roll through danger.
  if (tapped('KeyJ') || tapped('Space') || tapped('KeyF')) handleCombatEvents(playerSwing(G.combat, p));
  if (tapped('KeyK') || tapped('KeyL')) { if (playerDodge(G.combat, p)) sfx.dodge(); }
  // Gather & build: G gathers, B opens the build menu.
  if (tapped('KeyG') && p.mode === 'foot') {
    const ev = gather(G.build, nearestNode(G.build, p));
    if (ev) {
      sfx.pickup();
      const icons = { wood: '🪵 +1 wood', stone: '🪨 +1 stone', flower: '🌸 +1 flowers' };
      G.particles.push({ kind: 'floatText', text: icons[ev.kind], x: ev.x, y: ev.y - 52, vx: 0, vy: 0, rot: 0, vr: 0, life: 1, maxLife: 1, size: 20 });
      for (let i = 0; i < 8; i++)
        G.particles.push({ kind: 'petal', x: ev.x + (Math.random() - 0.5) * 40, y: ev.y - 20, vx: (Math.random() - 0.5) * 90, vy: -40 - Math.random() * 60, rot: Math.random() * 6, vr: 3, life: 0.9, maxLife: 0.9, size: 5 });
      if (G.build.gathered === 1) toast('🪵  Gathered! Press B to build a campfire, lantern or flower arch.');
    }
  }
  if (tapped('KeyB') && p.mode === 'foot') { G.build.menuOpen = true; sfx.ui(); }
  ensureAudioOnFirstInput();

  const events = [];
  if (p.mode === 'foot') updatePlayerOnFoot(p, dt, events);
  else updateVehicle(G.vehicles[p.mode], p, dt, events);
  for (const veh of Object.values(G.vehicles)) if (veh.kind !== p.mode) idleVehicle(veh, G.t);
  handleWorldEvents(events);
  G.speedRatio = clamp(Math.hypot(p.vx, p.vy) / 620, 0, 1);
  setEngine(p.mode !== 'foot', G.speedRatio);

  // Pickups.
  for (const e of collectPickups(G.quests, p.x, p.y, p.mode === 'foot' ? 20 : 30)) {
    if (e.type === 'coin') {
      sfx.coin();
      G.particles.push({ kind: 'floatText', text: '+2', x: e.x, y: e.y - 26, vx: 0, vy: 0, rot: 0, vr: 0, life: 0.9, maxLife: 0.9, size: 20 });
    } else {
      sfx.shard();
      toast(e.left > 0 ? `✦  Ember shard found! ${e.left} still hidden in Emberfall.` : '✦  All twelve ember shards found!', '#ffd98a');
      burstConfetti(G, e.x, e.y, 36);
    }
  }

  // An ember shard whispers when one is near: sparkles and a soft ping.
  G.shardHintTimer -= dt;
  const nearShard = G.quests.shards.find(sh => !sh.taken && dist(p.x, p.y, sh.x, sh.y) < 300);
  if (nearShard && G.shardHintTimer <= 0) {
    G.shardHintTimer = 2.6;
    sfx.hint();
    for (let i = 0; i < 8; i++)
      G.particles.push({ kind: 'spark', x: nearShard.x + (Math.random() - 0.5) * 70, y: nearShard.y + (Math.random() - 0.5) * 50, vx: 0, vy: -26, rot: 0, vr: 0, life: 0.9, maxLife: 0.9, size: 3.4 });
  }
  // Occasional wind-chime from some porch, day or dusk.
  G.chimeTimer -= dt;
  if (G.chimeTimer <= 0) { G.chimeTimer = 11 + Math.random() * 14; sfx.chime(); }
  if (G.waypoint && dist(p.x, p.y, G.waypoint.x, G.waypoint.y) < 60) {
    G.waypoint = null;
    toast('✦  Waypoint reached.');
    sfx.pickup();
  }

  // Shadow-things prowl the wilds; night makes them bold.
  handleCombatEvents(updateCombat(G.combat, p, dt, daylight(G.timeOfDay).darkness, G.lampLit, G.t));
  updateBuild(G.build, dt);
  // Resting by a campfire or bench mends hearts and warmth.
  if (nearComfort(G.build, p)) {
    G.comfortT = (G.comfortT || 0) + dt;
    if (G.comfortT > 5 && G.combat.hearts < G.combat.maxHearts) {
      G.comfortT = 0; G.combat.hearts += 1; sfx.heart();
      G.particles.push({ kind: 'heart', x: p.x, y: p.y - 56, vx: 0, vy: -46, rot: 0, vr: 0, life: 1.2, maxLife: 1.2, size: 11 });
    }
  }
  // Fog of exploration: the chart fills in where the courier has been.
  revealExploration(p.x, p.y);
  // Light survival: warmth fades on cold nights, returns by fire and day.
  updateWarmth(dt);

  updateVillagers(dt);
  updatePrompt();
  if (G.dialogue) { G.dialogue.life -= dt; if (G.dialogue.life <= 0) G.dialogue = null; }
  for (const t of G.toasts) t.life -= dt;
  G.toasts = G.toasts.filter(t => t.life > 0);
  spawnAmbientPetals(dt);
  updateParticles(dt);

  // Mouse: aim the lantern; click drops a waypoint pin.
  const mouseWorld = screenToWorld(input.mouse.x, input.mouse.y);
  G.aimAngle = Math.atan2(mouseWorld.y - p.y, mouseWorld.x - p.x);
  if (input.mouse.clicked) {
    G.waypoint = { x: mouseWorld.x, y: mouseWorld.y };
    sfx.ui();
  }
  if (input.mouse.wheel) G.camera.targetZoom = clamp(G.camera.targetZoom - input.mouse.wheel * 0.09, 0.34, 1.45);
  if (tapped('Equal') || tapped('NumpadAdd')) G.camera.targetZoom = clamp(G.camera.targetZoom + 0.14, 0.34, 1.45);
  if (tapped('Minus') || tapped('NumpadSubtract')) G.camera.targetZoom = clamp(G.camera.targetZoom - 0.14, 0.34, 1.45);

  // Camera: smooth follow with velocity lookahead; eases out at speed.
  const speedZoom = G.camera.targetZoom * (1 - G.speedRatio * 0.16);
  G.camera.zoom = lerp(G.camera.zoom, speedZoom, Math.min(1, dt * 3));
  const lookX = p.x + p.vx * 0.32, lookY = p.y + p.vy * 0.32;
  const follow = Math.min(1, dt * 4.2);
  G.camera.x = lerp(G.camera.x, lookX, follow);
  G.camera.y = lerp(G.camera.y, lookY, follow);
  G.camera.x = clamp(G.camera.x, 320, 3280);
  G.camera.y = clamp(G.camera.y, 260, 2140);

  if (G.finaleTimer > 0) {
    G.finaleTimer -= dt;
    G.timeOfDay = lerp(G.timeOfDay, 0.93, dt * 0.5); // night falls for the finale
    G.fireworkTimer -= dt;
    if (G.fireworkTimer <= 0) { G.fireworkTimer = 0.42; launchFirework(); }
    // Slow cinematic pull-back so the beam and fireworks fill the frame.
    G.camera.x = lerp(G.camera.x, 620, dt * 0.8);
    G.camera.y = lerp(G.camera.y, 430, dt * 0.8);
    G.camera.zoom = lerp(G.camera.zoom, 0.58, dt * 0.8);
    if (G.finaleTimer <= 0) { G.screen = 'complete'; setEngine(false, 0); }
  }
}

function updateVillagers(dt) {
  for (const v of G.villagers) {
    const near = dist(G.player.x, G.player.y, v.x, v.y) < 170;
    if (near) {
      v.facing = Math.atan2(G.player.y - v.y, G.player.x - v.x);
    } else {
      // Gentle pottering around their home spot.
      const a = G.t * 0.16 + v.homeX * 0.01;
      v.x = v.homeX + Math.cos(a) * 34;
      v.y = v.homeY + Math.sin(a * 1.3) * 22;
      v.facing = a + Math.PI / 2;
    }
  }
}

let audioArmed = false;
function ensureAudioOnFirstInput() {
  if (audioArmed) return;
  if (input.keys.size > 0 || input.mouse.down) { ensureAudio(); audioArmed = true; }
}

function insideStartButton() {
  const b = G._startButton;
  return b && input.mouse.x >= b.x && input.mouse.x <= b.x + b.w
      && input.mouse.y >= b.y && input.mouse.y <= b.y + b.h;
}

function startRoute() {
  ensureAudio(); audioArmed = true;
  G.screen = 'playing';
  G.camera.targetZoom = 0.8;
  queuePrologue(G.story);
  beginChapter(G.story, 0);
  toast('✉  Mira the Baker is waiting in Emberwick Village.');
  sfx.pickup();
}

function restart() {
  const keepShot = G.shotMode;
  G = freshState();
  G.shotMode = keepShot;
  G.screen = 'playing';
  queuePrologue(G.story);
  beginChapter(G.story, 0);
  toast('✉  A new dawn, a new route. Mira is waiting.');
}

function screenToWorld(sx, sy) {
  return {
    x: (sx - view.w / 2) / G.camera.zoom + G.camera.x,
    y: (sy - view.h / 2) / G.camera.zoom + G.camera.y,
  };
}


// ---- Exploration fog & warmth (light survival) --------------------------------
export const FOG_CELL = 120;
export function fogKey(x, y) { return `${Math.floor(x / FOG_CELL)},${Math.floor(y / FOG_CELL)}`; }
function revealExploration(x, y) {
  const r = 300;
  for (let cx = Math.floor((x - r) / FOG_CELL); cx <= Math.floor((x + r) / FOG_CELL); cx++)
    for (let cy = Math.floor((y - r) / FOG_CELL); cy <= Math.floor((y + r) / FOG_CELL); cy++) {
      const wx = cx * FOG_CELL + FOG_CELL / 2, wy = cy * FOG_CELL + FOG_CELL / 2;
      if (Math.hypot(wx - x, wy - y) < r) G.explored.add(`${cx},${cy}`);
    }
}
function updateWarmth(dt) {
  const darkness = daylight(G.timeOfDay).darkness;
  const byFire = nearComfort(G.build, G.player);
  if (byFire || darkness < 0.3 || G.lampLit) G.warmth = clamp(G.warmth + dt * 0.05, 0, 1);
  else G.warmth = clamp(G.warmth - dt * 0.008 * darkness, 0, 1);
  if (G.warmth <= 0.02 && !G._coldWarned) {
    G._coldWarned = true;
    toast('❄  The night is cold — build a campfire (B) or rest by a lantern-lit bench.', '#bfe0ff');
  }
  if (G.warmth > 0.4) G._coldWarned = false;
  // Cold slows the courier a little; it never kills. Emberfall is kind.
  if (G.warmth < 0.15 && G.player.mode === 'foot') { G.player.vx *= 0.985; G.player.vy *= 0.985; }
}

// ---- Render -------------------------------------------------------------------------------
function render() {
  drawScene(ctx, G, view);
  if (G.waypoint && G.screen === 'playing') drawWaypoint();
  if (G.screen === 'title') {
    drawTitle(ctx, G, view);
  } else {
    if (G.mapOpen) drawBigMap(ctx, G, view);
    else { drawHud(ctx, G, view); drawMinimap(ctx, G, view); }
    if (G.screen === 'paused') drawPause(ctx, G, view);
    if (G.screen === 'complete') drawComplete(ctx, G, view);
  }
}

function drawWaypoint() {
  const sx = (G.waypoint.x - G.camera.x) * G.camera.zoom + view.w / 2;
  const sy = (G.waypoint.y - G.camera.y) * G.camera.zoom + view.h / 2;
  const bob = Math.sin(G.t * 4) * 5;
  ctx.fillStyle = '#7ec8d8';
  ctx.beginPath();
  ctx.moveTo(sx, sy + bob);
  ctx.lineTo(sx - 11, sy - 26 + bob);
  ctx.lineTo(sx + 11, sy - 26 + bob);
  ctx.closePath(); ctx.fill();
  ctx.strokeStyle = '#fff7e6'; ctx.lineWidth = 2.5; ctx.stroke();
  const metres = Math.round(dist(G.player.x, G.player.y, G.waypoint.x, G.waypoint.y) / 4);
  ctx.font = 'bold 14px Georgia, serif';
  ctx.textAlign = 'center';
  ctx.fillStyle = 'rgba(20,32,44,0.78)';
  const w = ctx.measureText(`${metres} m`).width + 20;
  ctx.beginPath(); ctx.roundRect(sx - w / 2, sy + 8 + bob, w, 24, 12); ctx.fill();
  ctx.fillStyle = '#fff7e6';
  ctx.fillText(`${metres} m`, sx, sy + 24 + bob);
}

// ---- Loop -----------------------------------------------------------------------------------
let last = performance.now();
function frame(now) {
  requestAnimationFrame(frame);
  const dt = clamp((now - last) / 1000, 0, 0.05);
  last = now;
  if (!G.shotMode) update(dt);
  else { // screenshot scenes render one exact, frozen frame
    updateScarf(G.player, 0.016);
    updatePrompt();
  }
  render();
  endInputFrame();
}
requestAnimationFrame(frame);
