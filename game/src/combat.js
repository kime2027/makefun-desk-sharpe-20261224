// Guardian combat: the shadow-things that gathered while the lamp was dark.
// They are not evil — they are the dark, given claws — and the courier
// scatters them with lantern-light. Defeated shades dissolve into fireflies
// and drop hearts, coins and occasionally an ember shard's glow.
//
// Controls: J / Space swings the lantern (on foot), K / L dodge-rolls.
// Night makes shades bolder and more numerous; the lit lamp calms them.

import { clamp, dist, makeRng } from './config.js';
import { isLand, roadDistance } from './world.js';

export const MONSTER_TYPES = {
  crab:  { name: 'Shadow Crab',  hp: 3, speed: 78,  dmg: 1, radius: 26, xp: 8,  aggro: 300 },
  wolf:  { name: 'Dusk Wolf',    hp: 4, speed: 138, dmg: 1, radius: 24, xp: 12, aggro: 380 },
  wisp:  { name: 'Gloom Wisp',   hp: 2, speed: 105, dmg: 1, radius: 20, xp: 10, aggro: 340 },
  brute: { name: 'Reef Brute',   hp: 9, speed: 62,  dmg: 2, radius: 40, xp: 30, aggro: 320 },
};

// Wild places away from towns and roads where shades gather.
const SPAWN_ZONES = [
  { x: 2050, y: 880,  type: 'wolf',  n: 3 },   // pinewood east of village
  { x: 1050, y: 1500, type: 'wolf',  n: 3 },   // south meadow woods
  { x: 700,  y: 1900, type: 'crab',  n: 4 },   // Saffron Cay shore
  { x: 3250, y: 850,  type: 'crab',  n: 3 },   // Wheatwind beach
  { x: 2750, y: 2050, type: 'wisp',  n: 4 },   // Skyfall marsh
  { x: 1750, y: 700,  type: 'wisp',  n: 3 },   // north fields at dusk
  { x: 620,  y: 780,  type: 'brute', n: 1 },   // lighthouse landing rocks
  { x: 2450, y: 1250, type: 'wolf',  n: 3 },   // east road wilds
  { x: 900,  y: 1050, type: 'crab',  n: 3 },   // west shore
  { x: 3100, y: 1450, type: 'wisp',  n: 3 },   // shrine approach
];

export function createCombatState() {
  const rng = makeRng(20261227);
  const monsters = [];
  for (const zone of SPAWN_ZONES) {
    for (let i = 0; i < zone.n; i++) {
      let x = zone.x, y = zone.y;
      for (let tries = 0; tries < 24; tries++) {
        const a = rng() * Math.PI * 2, r = 40 + rng() * 190;
        const cx = zone.x + Math.cos(a) * r, cy = zone.y + Math.sin(a) * r;
        if (isLand(cx, cy) && roadDistance(cx, cy) > 70) { x = cx; y = cy; break; }
      }
      const base = MONSTER_TYPES[zone.type];
      monsters.push({
        type: zone.type, x, y, homeX: x, homeY: y,
        vx: 0, vy: 0, facing: rng() * 6.28,
        hp: base.hp, maxHp: base.hp,
        state: 'wander', wanderT: rng() * 3, attackT: 0, hurtT: 0, dead: false,
        phase: rng() * 6.28, respawnT: 0,
      });
    }
  }
  return {
    monsters,
    hearts: 5, maxHearts: 5,
    xp: 0, level: 1,
    swingT: 0, swingCd: 0, dodgeT: 0, dodgeCd: 0, invulnT: 0,
    defeated: 0,
    drops: [],            // {kind:'heart'|'coin', x,y, life}
    achievements: [],
  };
}

export const xpForLevel = level => 40 + (level - 1) * 35;

// One lantern swing: an arc in front of the courier. Returns hit events.
export function playerSwing(combat, player) {
  if (combat.swingCd > 0 || player.mode !== 'foot') return [];
  combat.swingT = 0.28;
  combat.swingCd = 0.42;
  const events = [{ type: 'swing', x: player.x, y: player.y, facing: player.facing }];
  const reach = 118;
  for (const m of combat.monsters) {
    if (m.dead) continue;
    const d = dist(player.x, player.y, m.x, m.y);
    if (d > reach + MONSTER_TYPES[m.type].radius) continue;
    const ang = Math.atan2(m.y - player.y, m.x - player.x);
    let diff = Math.abs(ang - player.facing);
    if (diff > Math.PI) diff = Math.PI * 2 - diff;
    if (diff > 1.25 && d > 46) continue;
    const dmg = combat.level >= 3 ? 2 : 1;
    m.hp -= dmg;
    m.hurtT = 0.32;
    m.state = 'chase';
    m.vx += Math.cos(ang) * 340;
    m.vy += Math.sin(ang) * 340;
    events.push({ type: 'hit', monster: m, x: m.x, y: m.y, dmg });
    if (m.hp <= 0) {
      m.dead = true;
      m.respawnT = 75;
      combat.defeated += 1;
      combat.xp += MONSTER_TYPES[m.type].xp;
      events.push({ type: 'defeated', monster: m, x: m.x, y: m.y, xp: MONSTER_TYPES[m.type].xp });
      // Drops: a heart when hurt, coins often, a feast of light always.
      const roll = Math.random();
      if (combat.hearts < combat.maxHearts && roll < 0.55)
        combat.drops.push({ kind: 'heart', x: m.x, y: m.y, life: 26, phase: Math.random() * 6 });
      else if (roll < 0.9)
        combat.drops.push({ kind: 'coin', x: m.x + 14, y: m.y, life: 26, phase: Math.random() * 6 });
      while (combat.xp >= xpForLevel(combat.level)) {
        combat.xp -= xpForLevel(combat.level);
        combat.level += 1;
        combat.maxHearts = Math.min(8, combat.maxHearts + (combat.level % 2 === 0 ? 1 : 0));
        combat.hearts = combat.maxHearts;
        events.push({ type: 'levelup', level: combat.level, x: player.x, y: player.y });
      }
    }
  }
  return events;
}

export function playerDodge(combat, player) {
  if (combat.dodgeCd > 0 || player.mode !== 'foot') return false;
  combat.dodgeT = 0.34;
  combat.dodgeCd = 0.85;
  combat.invulnT = Math.max(combat.invulnT, 0.42);
  const sp = Math.hypot(player.vx, player.vy);
  const a = sp > 30 ? Math.atan2(player.vy, player.vx) : player.facing;
  player.vx = Math.cos(a) * 560;
  player.vy = Math.sin(a) * 560;
  return true;
}

// Monster AI + contact damage + drops. `darkness` 0..1, `lampLit` calms all.
export function updateCombat(combat, player, dt, darkness, lampLit, t) {
  const events = [];
  combat.swingT = Math.max(0, combat.swingT - dt);
  combat.swingCd = Math.max(0, combat.swingCd - dt);
  combat.dodgeT = Math.max(0, combat.dodgeT - dt);
  combat.dodgeCd = Math.max(0, combat.dodgeCd - dt);
  combat.invulnT = Math.max(0, combat.invulnT - dt);
  // Slow heart regen in daylight / lamplight: the isles are kind.
  if ((darkness < 0.35 || lampLit) && combat.hearts < combat.maxHearts) {
    combat.regenT = (combat.regenT || 0) + dt;
    if (combat.regenT > 14) { combat.regenT = 0; combat.hearts += 1; events.push({ type: 'regen' }); }
  }

  const boldness = lampLit ? 0.45 : 0.75 + darkness * 0.65;
  for (const m of combat.monsters) {
    if (m.dead) {
      m.respawnT -= dt;
      if (m.respawnT <= 0 && !lampLit) {
        m.dead = false; m.hp = m.maxHp; m.x = m.homeX; m.y = m.homeY; m.state = 'wander';
      }
      continue;
    }
    m.hurtT = Math.max(0, m.hurtT - dt);
    m.attackT = Math.max(0, m.attackT - dt);
    const base = MONSTER_TYPES[m.type];
    const d = dist(m.x, m.y, player.x, player.y);
    const playerVulnerable = player.mode === 'foot';

    if (m.state === 'wander') {
      m.wanderT -= dt;
      if (m.wanderT <= 0) {
        m.wanderT = 1.6 + Math.random() * 2.6;
        m.facing = Math.random() * Math.PI * 2;
      }
      // Drift home if strayed far.
      if (dist(m.x, m.y, m.homeX, m.homeY) > 330)
        m.facing = Math.atan2(m.homeY - m.y, m.homeX - m.x);
      m.vx += (Math.cos(m.facing) * base.speed * 0.32 - m.vx) * Math.min(1, dt * 2.2);
      m.vy += (Math.sin(m.facing) * base.speed * 0.32 - m.vy) * Math.min(1, dt * 2.2);
      if (playerVulnerable && d < base.aggro * boldness) m.state = 'chase';
    } else { // chase
      const ang = Math.atan2(player.y - m.y, player.x - m.x);
      m.facing = ang;
      const speed = base.speed * (0.85 + darkness * 0.4) * (lampLit ? 0.7 : 1);
      // Wisps weave; wolves lunge; crabs sidestep; brutes lumber.
      let weave = 0;
      if (m.type === 'wisp') weave = Math.sin(t * 3.4 + m.phase) * 0.85;
      if (m.type === 'crab') weave = Math.sin(t * 2.2 + m.phase) * 0.55;
      const lunge = m.type === 'wolf' && d > 90 && d < 210 && m.attackT <= 0 ? 1.9 : 1;
      if (lunge > 1) m.attackT = 1.15;
      m.vx += (Math.cos(ang + weave * 0.4) * speed * lunge - m.vx) * Math.min(1, dt * 3.2);
      m.vy += (Math.sin(ang + weave * 0.4) * speed * lunge - m.vy) * Math.min(1, dt * 3.2);
      if (d > base.aggro * 1.9 || !playerVulnerable) m.state = 'wander';
      // Contact hit.
      if (playerVulnerable && d < base.radius + 24 && combat.invulnT <= 0 && combat.dodgeT <= 0) {
        combat.hearts -= base.dmg;
        combat.invulnT = 1.1;
        player.vx += Math.cos(ang) * 380;
        player.vy += Math.sin(ang) * 380;
        events.push({ type: 'playerHurt', dmg: base.dmg, monster: m, hearts: combat.hearts });
        if (combat.hearts <= 0) {
          combat.hearts = combat.maxHearts;
          events.push({ type: 'playerDown' });
        }
      }
    }
    const nx = m.x + m.vx * dt, ny = m.y + m.vy * dt;
    if (isLand(nx, ny)) { m.x = nx; m.y = ny; }
    else { m.vx *= -0.4; m.vy *= -0.4; m.facing += 2.2; }
  }

  // Drops bob and wait to be gathered.
  for (const drop of combat.drops) {
    drop.life -= dt;
    if (dist(drop.x, drop.y, player.x, player.y) < 52) {
      drop.life = 0;
      if (drop.kind === 'heart') {
        combat.hearts = Math.min(combat.maxHearts, combat.hearts + 1);
        events.push({ type: 'heartPickup', x: drop.x, y: drop.y });
      } else {
        events.push({ type: 'coinPickup', x: drop.x, y: drop.y, amount: 6 });
      }
    }
  }
  combat.drops = combat.drops.filter(d => d.life > 0);
  return events;
}

// Lightweight achievements, checked by the main loop.
export const ACHIEVEMENTS = [
  { id: 'firstShade', icon: '✦', title: 'First Light', desc: 'Scatter your first shadow-thing', test: G => G.combat.defeated >= 1 },
  { id: 'guardian', icon: '🛡', title: 'Guardian of the Roads', desc: 'Scatter 10 shadow-things', test: G => G.combat.defeated >= 10 },
  { id: 'nightWatch', icon: '☾', title: 'Night Watch', desc: 'Scatter 25 shadow-things', test: G => G.combat.defeated >= 25 },
  { id: 'level3', icon: '★', title: 'Lantern-Bearer', desc: 'Reach level 3 — swings hit harder', test: G => G.combat.level >= 3 },
  { id: 'shards6', icon: '◆', title: 'Ember Seeker', desc: 'Find 6 ember shards', test: G => G.quests.shards.filter(s => s.taken).length >= 6 },
  { id: 'shards12', icon: '✧', title: 'Heart of Emberfall', desc: 'Find all 12 ember shards', test: G => G.quests.shards.every(s => s.taken) },
  { id: 'deliver3', icon: '✉', title: 'Half the Route', desc: 'Make 3 deliveries', test: G => G.quests.delivered >= 3 },
  { id: 'rich', icon: '●', title: 'Well-Tipped Courier', desc: 'Hold 300 coins', test: G => G.quests.coins >= 300 },
  { id: 'letters5', icon: '✉', title: 'Keeper of Kind Words', desc: 'Collect 5 drift letters', test: G => G.letters && G.letters.collected.length >= 5 },
  { id: 'letters10', icon: '✦', title: 'The Whole Album', desc: 'Collect all 10 drift letters', test: G => G.letters && G.letters.collected.length >= 10 },
  { id: 'gather20', icon: '🪵', title: 'Forager of Emberfall', desc: 'Gather 20 resources', test: G => G.build && G.build.gathered >= 20 },
  { id: 'build5', icon: '🔥', title: 'Leave It Warmer', desc: 'Build 5 comforts around the isles', test: G => G.build && G.build.placed.length >= 5 },
  { id: 'explore50', icon: '✧', title: 'Chartmaker', desc: 'Explore half the archipelago', test: G => G.explored && G.explored.size >= 270 },
];

export function checkAchievements(G) {
  const fresh = [];
  for (const a of ACHIEVEMENTS) {
    if (!G.combat.achievements.includes(a.id) && a.test(G)) {
      G.combat.achievements.push(a.id);
      fresh.push(a);
    }
  }
  return fresh;
}

export { clamp };
