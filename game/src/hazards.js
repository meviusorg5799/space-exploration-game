// Hazards: drifting asteroid fields and the star's solar flares.
// Asteroids drift and wrap inside the sector; flares run on a calm → warning →
// active cycle and scorch anything close to the star while active.
import { HULL } from './config.js';
import { range } from './random.js';
import { bounceOff } from './ship.js';

export function createAsteroids(rng, count, world) {
  const rocks = [];
  for (let i = 0; i < count; i += 1) {
    const angle = rng() * Math.PI * 2;
    rocks.push({
      x: range(rng, 200, world.width - 200),
      y: range(rng, 200, world.height - 200),
      radius: range(rng, 14, 42),
      vx: Math.cos(angle) * range(rng, 6, 22),
      vy: Math.sin(angle) * range(rng, 6, 22),
      spin: range(rng, -0.6, 0.6),
      rot: rng() * Math.PI * 2,
      seed: rng(),
      ore: rng() < 0.3, // glinting ore veins — the renderer draws them
    });
  }
  return rocks;
}

export function updateAsteroids(rocks, dt, world) {
  for (const rock of rocks) {
    rock.x += rock.vx * dt;
    rock.y += rock.vy * dt;
    rock.rot += rock.spin * dt;
    if (rock.x < -60) rock.x += world.width + 120;
    if (rock.x > world.width + 60) rock.x -= world.width + 120;
    if (rock.y < -60) rock.y += world.height + 120;
    if (rock.y > world.height + 60) rock.y -= world.height + 120;
  }
}

/**
 * Check the ship against every rock. Returns the number of fresh hits this step
 * (0 or 1 — the brief invulnerability window stops a single rock chewing the hull).
 */
export function asteroidHits(ship, rocks, now) {
  if (now < ship.invulnerableUntil) return 0;
  for (const rock of rocks) {
    const dx = ship.x - rock.x;
    const dy = ship.y - rock.y;
    const r = ship.radius + rock.radius - 4;
    if (dx * dx + dy * dy < r * r) {
      bounceOff(ship, rock);
      ship.invulnerableUntil = now + 1.2;
      return 1;
    }
  }
  return 0;
}

export function createFlare(rng, sector, star) {
  return {
    star,
    phase: 'calm', // calm | warning | active
    timer: range(rng, 8, sector.flareCalm),
    calm: sector.flareCalm,
    warn: sector.flareWarn,
    active: sector.flareActive,
    radius: 520,
  };
}

/**
 * Advance the flare cycle. Returns 'warn' on the step the warning starts,
 * 'start' on the step the flare ignites, else null.
 */
export function updateFlare(flare, dt) {
  flare.timer -= dt;
  if (flare.timer > 0) return null;
  if (flare.phase === 'calm') {
    flare.phase = 'warning';
    flare.timer = flare.warn;
    return 'warn';
  }
  if (flare.phase === 'warning') {
    flare.phase = 'active';
    flare.timer = flare.active;
    return 'start';
  }
  flare.phase = 'calm';
  flare.timer = flare.calm;
  return null;
}

/** Hull damage per second while the ship sits inside an active flare. */
export function flareDamage(flare, ship, dt) {
  if (flare.phase !== 'active') return 0;
  const dx = ship.x - flare.star.x;
  const dy = ship.y - flare.star.y;
  if (dx * dx + dy * dy < flare.radius * flare.radius) return HULL.flarePerSecond * dt;
  return 0;
}
