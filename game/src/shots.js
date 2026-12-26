// Deterministic screenshot scenes (?shot=cover|map|quest|night).
// Each one stages the real game state — same renderer, same HUD — at a
// fixed time of day with a fixed clock, so a frame can be captured exactly.

import { beginChapter } from './story.js';

export function applyShot(G, name) {
  G.shotMode = true;
  G.screen = 'playing';
  const p = G.player;

  const stage = ({ x, y, facing, mode, camX, camY, zoom, timeOfDay, t, questIndex, stage: questStage }) => {
    p.x = x; p.y = y; p.vx = 0; p.vy = 0; p.facing = facing; p.mode = mode;
    p.scarf = Array.from({ length: 6 }, (_, i) => ({ x: x - Math.cos(facing) * (12 + i * 10), y: y - 52 - Math.sin(facing) * (12 + i * 10) + i * 3 }));
    if (mode === 'bike') Object.assign(G.vehicles.bike, { x, y, vx: 0, vy: 0, facing });
    G.camera.x = camX; G.camera.y = camY; G.camera.zoom = zoom;
    G.timeOfDay = timeOfDay;
    G.t = t;
    G.quests.index = questIndex;
    G.quests.stage = questStage;
    G.aimAngle = facing;
    seedPetals(G, camX, camY);
  };

  if (name === 'cover') {
    // Golden hour above Port Saffron: the courier rides the shore road toward
    // the harbour, boats at anchor below, route inked to the delivery point.
    G.quests.coins = 64;
    G.quests.shards[8].taken = true; G.quests.shards[9].taken = true;
    stage({
      x: 1120, y: 1935, facing: 2.69, mode: 'bike',
      camX: 1075, camY: 1935, zoom: 0.86,
      timeOfDay: 0.748, t: 41.2, questIndex: 0, stage: 'deliver',
    });
    p.vx = -400; p.vy = 150; G.speedRatio = 0.72;
    for (let i = 0; i < 18; i++)
      G.particles.push({ kind: 'dust', x: p.x + 30 + i * 16, y: p.y - 12 - i * 6 + (i % 3) * 8, vx: 30, vy: 0, rot: 0, vr: 0, life: 0.78 - i * 0.033, maxLife: 0.8, size: 12 + i });
    G.toasts.push({ text: '✉  Saffron rolls aboard — ride for Port Saffron!', life: 3.4, maxLife: 4 });
    G.combat.level = 3; G.combat.xp = 26; G.combat.defeated = 7;
    G.build.resources = { wood: 6, stone: 4, flower: 5 };
    G.build.placed = [
      { id: 'campfire', x: 1010, y: 2010, phase: 1.2 },
      { id: 'arch', x: 1240, y: 1860, phase: 2.4 },
      { id: 'lantern', x: 940, y: 2070, phase: 0.6 },
    ];
    seedSeeds(G, 1075, 1935);
  } else if (name === 'map') {
    G.quests.coins = 118;
    G.quests.shards[0].taken = G.quests.shards[1].taken = G.quests.shards[8].taken = true;
    stage({
      x: 1550, y: 1210, facing: -0.6, mode: 'foot',
      camX: 1550, camY: 1150, zoom: 0.7,
      timeOfDay: 0.745, t: 88.5, questIndex: 2, stage: 'deliver',
    });
    G.mapOpen = true;
    // Fog of exploration: the courier has charted the west and centre;
    // the far east still sleeps under parchment cloud.
    seedExploration(G);
    G.combat.level = 4; G.build.resources = { wood: 8, stone: 5, flower: 6 };
  } else if (name === 'quest') {
    // The Watcher's Mailbox on Emberwick green: a drift letter for a hard
    // day, opened at golden hour, shades scattered, hearts in the air.
    G.quests.coins = 163;
    G.quests.delivered = 2;
    [0,1,4,8].forEach(i => G.quests.shards[i].taken = true);
    stage({
      x: 1585, y: 1135, facing: -0.5, mode: 'foot',
      camX: 1560, camY: 1080, zoom: 0.78,
      timeOfDay: 0.72, t: 23.7, questIndex: 2, stage: 'pickup',
    });
    burstConfetti(G, 1635, 1010, 90);
    for (const pt of G.particles) if (pt.kind === 'confetti') { pt.x += pt.vx * 0.38; pt.y += pt.vy * 0.38 + 60; pt.rot += pt.vr * 0.38; }
    G.combat.level = 4; G.combat.xp = 41; G.combat.defeated = 13; G.combat.hearts = 4;
    G.letters.collected = ['hardday', 'small', 'joy', 'sleep'];
    G.letters.sent = 2;
    G.letters.reading = {
      letter: {
        id: 'hardday', from: 'A stranger in a far harbour', place: 'a green bottle, Port Saffron shore',
        title: 'For a Hard Day',
        body: 'If today was heavy, put it down for a while. You do not have to carry it all at once, and you do not have to carry it alone. Tea first. Then one small thing. The rest can wait until morning.',
      },
      chars: 999, source: null,
    };
    // A drift bottle resting by the plaza fountain stones.
    G.letters.bottles[0].x = 1465; G.letters.bottles[0].y = 1195; G.letters.bottles[0].read = false;
    G.letters.bottles[1].x = 1725; G.letters.bottles[1].y = 1180; G.letters.bottles[1].read = false;
    stageMonsters(G, [
      { type: 'wolf', x: 1180, y: 900, facing: -0.4, state: 'chase', hp: 3 },
      { type: 'wisp', x: 1960, y: 900, facing: 0.6, state: 'chase', hp: 2 },
    ]);
    G.build.resources = { wood: 9, stone: 6, flower: 7 };
    G.build.placed = [
      { id: 'mailbox2', x: 1635, y: 1085, phase: 0.4 },
      { id: 'campfire', x: 1420, y: 1280, phase: 1.8 },
      { id: 'bench', x: 1760, y: 1240, phase: 0.9 },
      { id: 'arch', x: 1550, y: 980, phase: 2.1 },
    ];
    seedSeeds(G, 1560, 1080);
  } else if (name === 'night') {
    // Deep night at the Duskfall Lighthouse, lamp lit, beam sweeping the bay.
    G.quests.coins = 296;
    G.quests.delivered = 5;
    [0,1,4,5,8,9,10].forEach(i => G.quests.shards[i].taken = true);
    G.lampLit = true;
    stage({
      x: 566, y: 528, facing: -2.2, mode: 'foot',
      camX: 860, camY: 285, zoom: 0.70,
      timeOfDay: 0.93, t: 1.43, questIndex: 5, stage: 'deliver',
    });
    G.aimAngle = -2.2;
    G.toasts.push({ text: '✦  The Duskfall lamp burns — every sailor can find home.', life: 3.6, maxLife: 4, color: '#ffd98a' });
    G.combat.level = 6; G.combat.xp = 58; G.combat.defeated = 27;
    beginChapter(G.story, 5);
    if (G.story.card) G.story.card.life = 2.4;
    G.story.queue.length = 0;
  } else if (name === 'title') {
    stage({
      x: 1550, y: 1210, facing: -0.6, mode: 'foot',
      camX: 1620, camY: 1120, zoom: 0.58,
      timeOfDay: 0.73, t: 64.1, questIndex: 0, stage: 'pickup',
    });
    G.screen = 'title';
  }
  G.refreshQuestTarget();
}

function seedPetals(G, cx, cy) {
  let s = 987654321;
  const rng = () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };
  for (let i = 0; i < 42; i++) {
    G.particles.push({
      kind: 'petal',
      x: cx + (rng() - 0.5) * 1500, y: cy + (rng() - 0.5) * 900,
      vx: -18 - rng() * 26, vy: 12 + rng() * 20,
      rot: rng() * 6.28, vr: (rng() - 0.5) * 2.4,
      life: 3 + rng() * 5, maxLife: 8, size: 5,
    });
  }
}

export function burstConfetti(G, x, y, count = 90) {
  const colors = ['#ff8c42', '#f4c542', '#f2a7bb', '#79bd63', '#7ec8d8', '#fff3da'];
  let s = (x * 31 + y * 17) | 0;
  const rng = () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };
  for (let i = 0; i < count; i++) {
    const ang = rng() * Math.PI * 2, speed = 90 + rng() * 330;
    G.particles.push({
      kind: 'confetti', x, y,
      vx: Math.cos(ang) * speed, vy: Math.sin(ang) * speed - 190,
      rot: rng() * 6.28, vr: (rng() - 0.5) * 12,
      life: 1.1 + rng() * 1.5, maxLife: 2.6, size: 6,
      color: colors[i % colors.length],
    });
  }
  G.particles.push({ kind: 'ring', x, y, vx: 0, vy: 0, rot: 0, vr: 0, life: 0.9, maxLife: 0.9, size: 190 });
}

// Place specific shadow-things for a screenshot (others stay out of frame).
function stageMonsters(G, specs) {
  G.combat.monsters.forEach((m, i) => {
    if (i < specs.length) Object.assign(m, specs[i], { dead: false, hurtT: 0, vx: 0, vy: 0, maxHp: specs[i].hp + 1 });
    else { m.x = 200; m.y = 2300; }
  });
}

function seedSeeds(G, cx, cy) {
  let s = 135792468;
  const rng = () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };
  for (let i = 0; i < 34; i++) {
    G.particles.push({
      kind: 'seed',
      x: cx + (rng() - 0.5) * 1400, y: cy + (rng() - 0.5) * 760,
      vx: -20 - rng() * 24, vy: 8 + rng() * 12,
      rot: rng() * 6.28, vr: (rng() - 0.5) * 2,
      life: 4 + rng() * 4, maxLife: 8, size: 5,
    });
  }
}

// Chart a believable explored route for the fog-map screenshot.
function seedExploration(G) {
  const CELL = 120;
  const reveal = (x, y, r) => {
    for (let cx = Math.floor((x - r) / CELL); cx <= Math.floor((x + r) / CELL); cx++)
      for (let cy = Math.floor((y - r) / CELL); cy <= Math.floor((y + r) / CELL); cy++) {
        const wx = cx * CELL + CELL / 2, wy = cy * CELL + CELL / 2;
        if (Math.hypot(wx - x, wy - y) < r) G.explored.add(`${cx},${cy}`);
      }
  };
  // Village, harbour road, lighthouse road, market loop — travelled.
  const route = [
    [1550, 1150], [1480, 1330], [1330, 1620], [1180, 1860], [880, 2050],
    [1280, 1010], [1060, 910], [880, 790], [660, 640], [520, 520],
    [1700, 1280], [1980, 1400], [2150, 1280], [1900, 1020], [1150, 760],
  ];
  for (const [x, y] of route) reveal(x, y, 330);
}
