// Two ways to cross Emberfall faster than feet: the courier's motorcycle
// (roads are quickest, grass is slower, the sea is a wall) and a little
// sailboat at Port Saffron for cutting across the bays.

import { clamp, angleDelta } from './config.js';
import { isLand, isRoad, resolveCollisions } from './world.js';
import { moveAxes, sprintHeld } from './input.js';
import { updateScarf } from './player.js';

export function createVehicles() {
  return {
    bike: { kind: 'bike', x: 1610, y: 1215, vx: 0, vy: 0, facing: 0.4, speed: 0 },
    boat: { kind: 'boat', x: 560, y: 2290, vx: 0, vy: 0, facing: -0.6, speed: 0 },
  };
}

const SPECS = {
  bike: { accel: 620, maxRoad: 560, maxOffroad: 330, boost: 720, turn: 3.4, drag: 0.55, radius: 20 },
  boat: { accel: 380, maxRoad: 430, maxOffroad: 430, boost: 540, turn: 2.1, drag: 0.35, radius: 26 },
};

// Arcade vehicle physics: throttle toward the held direction, velocity
// bleeds sideways (drift), terrain decides the top speed.
export function updateVehicle(vehicle, player, dt, events) {
  const spec = SPECS[vehicle.kind];
  const axes = moveAxes();
  const onRoad = vehicle.kind === 'bike' && isRoad(vehicle.x, vehicle.y);
  let top = onRoad ? spec.maxRoad : spec.maxOffroad;
  if (sprintHeld() && axes.active) top = spec.boost; // Shift = boost

  if (axes.active) {
    const want = Math.atan2(axes.y, axes.x);
    vehicle.facing += clamp(angleDelta(vehicle.facing, want), -spec.turn * dt, spec.turn * dt);
    vehicle.vx += Math.cos(vehicle.facing) * spec.accel * dt;
    vehicle.vy += Math.sin(vehicle.facing) * spec.accel * dt;
  }
  // Split velocity into forward / lateral; lateral decays fast (grip).
  const fx = Math.cos(vehicle.facing), fy = Math.sin(vehicle.facing);
  let fwd = vehicle.vx * fx + vehicle.vy * fy;
  let lat = -vehicle.vx * fy + vehicle.vy * fx;
  lat *= Math.exp(-6 * dt);
  fwd *= Math.exp(-spec.drag * dt * (axes.active ? 0.25 : 1.6));
  fwd = clamp(fwd, -top * 0.35, top);
  vehicle.vx = fx * fwd - fy * lat;
  vehicle.vy = fy * fwd + fx * lat;
  vehicle.speed = Math.hypot(vehicle.vx, vehicle.vy);

  const nx = vehicle.x + vehicle.vx * dt;
  const ny = vehicle.y + vehicle.vy * dt;
  const ok = (x, y) => vehicle.kind === 'bike' ? isLand(x, y) : !isLand(x, y);
  if (ok(nx, ny)) { vehicle.x = nx; vehicle.y = ny; }
  else if (ok(nx, vehicle.y)) { vehicle.x = nx; vehicle.vy *= 0.3; thud(vehicle, events); }
  else if (ok(vehicle.x, ny)) { vehicle.y = ny; vehicle.vx *= 0.3; thud(vehicle, events); }
  else { vehicle.vx *= 0.25; vehicle.vy *= 0.25; thud(vehicle, events); }

  if (vehicle.kind === 'bike') {
    const fixed = resolveCollisions(vehicle.x, vehicle.y, spec.radius);
    vehicle.x = fixed.x; vehicle.y = fixed.y;
  }

  // The rider sits on the vehicle.
  player.x = vehicle.x; player.y = vehicle.y;
  player.vx = vehicle.vx; player.vy = vehicle.vy;
  player.facing = vehicle.facing;
  player.stamina = clamp(player.stamina + dt * 0.2, 0, 1);
  updateScarf(player, dt);

  if (vehicle.speed > 90 && Math.random() < dt * 22)
    events.push({ type: vehicle.kind === 'boat' ? 'wake' : 'dust', x: vehicle.x - fx * 26, y: vehicle.y - fy * 26, road: onRoad });
}

function thud(vehicle, events) {
  if (vehicle.speed > 160) events.push({ type: 'bump', x: vehicle.x, y: vehicle.y });
}

// Parked vehicles wait where you left them; the boat drifts gently at anchor.
export function idleVehicle(vehicle, t) {
  if (vehicle.kind === 'boat') vehicle.facing += Math.sin(t * 0.4) * 0.0006;
}
