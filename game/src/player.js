// The courier on foot: walking, sprinting with stamina, swimming shallows
// are off-limits (the sea is for the boat), and a little scarf physics.

import { clamp, angleDelta } from './config.js';
import { isLand, isRoad, resolveCollisions } from './world.js';
import { moveAxes, sprintHeld } from './input.js';

export function createPlayer() {
  return {
    x: 1550, y: 1210,          // Emberwick Village green
    vx: 0, vy: 0,
    facing: -Math.PI / 2,      // looking north up the village street
    walkCycle: 0,
    stamina: 1,
    mode: 'foot',              // 'foot' | 'bike' | 'boat'
    stepTimer: 0,
    scarf: [],                 // trailing scarf points, simulated
  };
}

const WALK_SPEED = 215;
const SPRINT_SPEED = 345;

export function updatePlayerOnFoot(player, dt, events) {
  const axes = moveAxes();
  const wantSprint = sprintHeld() && axes.active && player.stamina > 0.02;
  const speed = wantSprint ? SPRINT_SPEED : WALK_SPEED;
  if (wantSprint) player.stamina = clamp(player.stamina - dt * 0.28, 0, 1);
  else player.stamina = clamp(player.stamina + dt * 0.16, 0, 1);

  const accel = axes.active ? 10 : 12;
  player.vx += (axes.x * speed - player.vx) * Math.min(1, accel * dt);
  player.vy += (axes.y * speed - player.vy) * Math.min(1, accel * dt);

  moveWithTerrain(player, dt, /* canSwim */ false);
  faceMovement(player, dt);

  const speedNow = Math.hypot(player.vx, player.vy);
  player.walkCycle += dt * speedNow * 0.055;
  player.stepTimer -= dt * speedNow;
  if (speedNow > 60 && player.stepTimer <= 0) {
    player.stepTimer = 95;
    events.push({ type: 'step', x: player.x, y: player.y, road: isRoad(player.x, player.y) });
  }
  updateScarf(player, dt);
}

// Shared movement: try full step, then slide along each axis, so shores and
// walls feel forgiving instead of sticky.
export function moveWithTerrain(body, dt, canSwim) {
  const nx = body.x + body.vx * dt;
  const ny = body.y + body.vy * dt;
  const ok = (x, y) => canSwim ? !isLand(x, y) || isDockWater(x, y) : isLand(x, y);
  if (ok(nx, ny)) { body.x = nx; body.y = ny; }
  else if (ok(nx, body.y)) { body.x = nx; body.vy *= 0.4; }
  else if (ok(body.x, ny)) { body.y = ny; body.vx *= 0.4; }
  else { body.vx *= 0.3; body.vy *= 0.3; }
  const fixed = resolveCollisions(body.x, body.y, 16);
  body.x = fixed.x; body.y = fixed.y;
}

// The boat may nose up to docks and bridges but not beach itself.
import { isOnBridge } from './world.js';
function isDockWater(x, y) { return isOnBridge(x, y); }

export function faceMovement(body, dt, rate = 14) {
  const speed = Math.hypot(body.vx, body.vy);
  if (speed > 24) {
    const target = Math.atan2(body.vy, body.vx);
    body.facing += angleDelta(body.facing, target) * Math.min(1, rate * dt);
  }
}

// A five-point verlet-ish scarf trailing behind the courier's neck.
export function updateScarf(player, dt) {
  const anchorX = player.x - Math.cos(player.facing) * 6;
  const anchorY = player.y - Math.sin(player.facing) * 6 - 14;
  if (player.scarf.length === 0)
    for (let i = 0; i < 6; i++) player.scarf.push({ x: anchorX, y: anchorY + i * 7 });
  let px = anchorX, py = anchorY;
  const wind = Math.sin(performance.now() * 0.004) * 14;
  for (const p of player.scarf) {
    const dx = p.x - px, dy = p.y - py;
    const d = Math.hypot(dx, dy) || 1;
    const seg = 8;
    p.x += (-player.vx * 0.35 + wind) * dt;
    p.y += (-player.vy * 0.35 + 26) * dt; // gentle gravity droop
    p.x = px + (dx / d) * seg;
    p.y = py + (dy / d) * seg;
    px = p.x; py = p.y;
  }
}
