// The ship: position, heading, velocity, and the thrust/steer/brake physics.
// Pure numbers in, pure numbers out — no drawing, no world knowledge.
import { FUEL, SHIP } from './config.js';

export function createShip(x, y) {
  return {
    x, y,
    angle: -Math.PI / 2, // nose up
    vx: 0, vy: 0,
    radius: SHIP.radius,
    invulnerableUntil: 0,
    flame: 0, // 0..1 engine-flame strength, for the renderer
  };
}

/**
 * Advance the ship one step. `input` is { thrust, left, right, brake, waypoint }.
 * Returns the fuel burned this step (0 when the engines are idle).
 */
export function updateShip(ship, input, dt, fuelDrainMul, now) {
  let burned = FUEL.idleDrain * dt * fuelDrainMul;

  // Nav assist: with a mouse waypoint set, holding thrust steers toward it.
  let targetAngle = null;
  if (input.waypoint) {
    const dx = input.waypoint.x - ship.x;
    const dy = input.waypoint.y - ship.y;
    if (Math.hypot(dx, dy) > 40) targetAngle = Math.atan2(dy, dx);
  }

  if (input.left) ship.angle -= SHIP.turnSpeed * dt;
  if (input.right) ship.angle += SHIP.turnSpeed * dt;
  if (targetAngle !== null && input.thrust) {
    let diff = targetAngle - ship.angle;
    while (diff > Math.PI) diff -= Math.PI * 2;
    while (diff < -Math.PI) diff += Math.PI * 2;
    ship.angle += Math.max(-SHIP.turnSpeed * dt, Math.min(SHIP.turnSpeed * dt, diff));
  }

  if (input.thrust) {
    ship.vx += Math.cos(ship.angle) * SHIP.thrustAccel * dt;
    ship.vy += Math.sin(ship.angle) * SHIP.thrustAccel * dt;
    burned += FUEL.thrustDrain * dt * fuelDrainMul;
    ship.flame = Math.min(1, ship.flame + dt * 8);
  } else {
    ship.flame = Math.max(0, ship.flame - dt * 6);
  }
  if (input.brake) {
    const speed = Math.hypot(ship.vx, ship.vy);
    if (speed > 0) {
      const drop = Math.min(speed, SHIP.brake * dt);
      ship.vx -= (ship.vx / speed) * drop;
      ship.vy -= (ship.vy / speed) * drop;
    }
  }

  // Drag and the speed cap.
  const drag = Math.max(0, 1 - SHIP.drag * dt);
  ship.vx *= drag;
  ship.vy *= drag;
  const speed = Math.hypot(ship.vx, ship.vy);
  if (speed > SHIP.maxSpeed) {
    ship.vx = (ship.vx / speed) * SHIP.maxSpeed;
    ship.vy = (ship.vy / speed) * SHIP.maxSpeed;
  }

  ship.x += ship.vx * dt;
  ship.y += ship.vy * dt;
  return burned;
}

/** Bounce the ship off a rock: push it out and reflect the velocity. */
export function bounceOff(ship, rock) {
  const dx = ship.x - rock.x;
  const dy = ship.y - rock.y;
  const dist = Math.hypot(dx, dy) || 1;
  const overlap = ship.radius + rock.radius - dist;
  ship.x += (dx / dist) * overlap;
  ship.y += (dy / dist) * overlap;
  const nx = dx / dist;
  const ny = dy / dist;
  const dot = ship.vx * nx + ship.vy * ny;
  if (dot < 0) {
    ship.vx -= 1.6 * dot * nx;
    ship.vy -= 1.6 * dot * ny;
  }
  ship.vx += nx * 60;
  ship.vy += ny * 60;
}
