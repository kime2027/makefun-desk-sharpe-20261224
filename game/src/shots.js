// Deterministic screenshot scenes (?shot=cover|map|quest|night).
// Each one stages the real game state — same renderer, same HUD — at a
// fixed time of day with a fixed clock, so a frame can be captured exactly.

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
  } else if (name === 'map') {
    G.quests.coins = 118;
    G.quests.shards[0].taken = G.quests.shards[1].taken = G.quests.shards[8].taken = true;
    stage({
      x: 1550, y: 1210, facing: -0.6, mode: 'foot',
      camX: 1550, camY: 1150, zoom: 0.7,
      timeOfDay: 0.745, t: 88.5, questIndex: 2, stage: 'deliver',
    });
    G.mapOpen = true;
  } else if (name === 'quest') {
    // The moment of delivery at the Wheatwind Mill: confetti, thanks, reward.
    G.quests.coins = 163;
    G.quests.delivered = 2;
    [0,1,4,8].forEach(i => G.quests.shards[i].taken = true);
    stage({
      x: 2962, y: 596, facing: -0.5, mode: 'foot',
      camX: 2820, camY: 545, zoom: 0.76,
      timeOfDay: 0.70, t: 23.7, questIndex: 2, stage: 'pickup',
    });
    burstConfetti(G, 2985, 545, 130);
    for (const pt of G.particles) if (pt.kind === 'confetti') { pt.x += pt.vx * 0.38; pt.y += pt.vy * 0.38 + 60; pt.rot += pt.vr * 0.38; }
    G.toasts.push({ text: '★  +45 coins — Salt for the Miller delivered!', life: 3.6, maxLife: 4, color: '#ffd98a' });
    G.dialogue = { name: 'Pavel the Miller', line: 'Sea salt for the harvest loaf. The sails thank you too.', life: 6 };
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
