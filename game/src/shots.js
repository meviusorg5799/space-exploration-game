// Screenshot scenes behind ?shot=title|play|end. Each one plays the real rules
// forward from a fresh world with a deterministic autopilot, so the frame is what
// a short game really looks like and the same seed always gives the same frame.
import { EVENT_OVER, EVENT_WIN, SCREEN_OVER, SCREEN_PLAY, SCREEN_TITLE, SCREEN_WIN, STEP } from './config.js';
import { nearestUndiscovered, stepWorld } from './world.js';

const SAMPLE = STEP;

/** Angle difference wrapped to [-PI, PI]. */
function angleDiff(a, b) {
  let d = b - a;
  while (d > Math.PI) d -= Math.PI * 2;
  while (d < -Math.PI) d += Math.PI * 2;
  return d;
}

/**
 * The autopilot's input for one step: steer toward `target`, thrust when roughly
 * aligned, brake when close and fast, scan when a site is in range, dock when
 * close enough to work a site. It also veers off a rock dead ahead.
 */
function pilotInput(world, target) {
  const ship = world.ship;
  const input = { thrust: false, left: false, right: false, brake: false, scan: false, dock: false, waypoint: null };
  if (!target) return input;
  const dx = target.x - ship.x;
  const dy = target.y - ship.y;
  const dist = Math.hypot(dx, dy);
  const want = Math.atan2(dy, dx);
  let diff = angleDiff(ship.angle, want);

  // Dodge: a rock close ahead pushes the nose to one side.
  for (const rock of world.asteroids) {
    const rdx = rock.x - ship.x;
    const rdy = rock.y - ship.y;
    const rd = Math.hypot(rdx, rdy);
    if (rd < 150 && Math.abs(angleDiff(ship.angle, Math.atan2(rdy, rdx))) < 0.6) {
      diff = angleDiff(ship.angle, want + (Math.sin(rock.seed * 9) >= 0 ? 1.2 : -1.2));
      break;
    }
  }

  if (diff > 0.08) input.right = true;
  else if (diff < -0.08) input.left = true;
  const speed = Math.hypot(ship.vx, ship.vy);
  if (Math.abs(diff) < 0.7) input.thrust = true;
  if (dist < 220 && speed > 140) input.brake = true;
  // Coast the last stretch: stop thrusting only when nearly on top of the site,
  // so the ship actually arrives instead of stalling just out of dock range.
  if (dist < 90) input.thrust = false;

  // Work the site when close: scan first, then dock.
  const gap = dist - (target.radius ?? 30);
  if (gap < 280 && target.kind !== 'depot' && target.kind !== 'station' && target.kind !== 'gate') input.scan = true;
  if (gap < 110) input.dock = true;
  return input;
}

/** The autopilot's target: a depot when thirsty, else the nearest uncharted site, else the gate. */
function pilotTarget(world) {
  if (world.fuel < 30) {
    let best = null;
    let bestDist = Infinity;
    for (const site of world.sites) {
      if (site.kind !== 'depot') continue;
      const d = Math.hypot(site.x - world.ship.x, site.y - world.ship.y);
      if (d < bestDist) {
        best = site;
        bestDist = d;
      }
    }
    if (best) return best;
  }
  const site = nearestUndiscovered(world);
  if (site) return site;
  // Everything charted: work any unsurveyed planet or unsalvaged derelict, else the gate.
  for (const s of world.sites) {
    if ((s.kind === 'planet' && s.discovered && !s.surveyed) || (s.kind === 'derelict' && s.discovered && !s.salvaged)) return s;
  }
  return world.gate;
}

/** Run the autopilot for up to `seconds`, stopping early on `stopWhen`. */
function runPilot(world, seconds, stopWhen) {
  const steps = Math.floor(seconds / SAMPLE);
  for (let i = 0; i < steps; i += 1) {
    const target = pilotTarget(world);
    const events = stepWorld(world, SAMPLE, pilotInput(world, target), false);
    if (events & (EVENT_OVER | EVENT_WIN)) return events;
    if (stopWhen && stopWhen(world)) return 0;
  }
  return 0;
}

/**
 * Set `world` to the named scene and return the screen to draw over it.
 * - title: the ship drifts under the title card.
 * - play: the autopilot charts sites until at least three are logged, so the
 *   frame shows ship, planet, HUD figures and a full log.
 * - end: the autopilot plays sector 3's endgame for real — it scans every site
 *   (teleporting between them, the way a staged scene must), then flies to the
 *   open gate and warps home, so the frame is the true mission-complete screen.
 */
export function stageShot(name, world) {
  world.reset(0);
  if (name !== 'play' && name !== 'end') {
    for (let i = 0; i < 5 / STEP; i += 1) stepWorld(world, STEP, { thrust: false, left: false, right: false, brake: false, scan: false, dock: false, waypoint: null }, true);
    return { screen: SCREEN_TITLE, best: 0 };
  }
  if (name === 'play') {
    runPilot(world, 150, (w) => w.discovered >= 3 && w.credits > 0);
    return { screen: SCREEN_PLAY, best: 0 };
  }
  // End scene: sector 3, every site scanned by the real scan rule.
  world.reset(2);
  const ship = world.ship;
  for (const site of world.sites) {
    if (site.discovered || site.kind === 'depot' || site.kind === 'station') continue;
    ship.x = site.x - site.radius - 120;
    ship.y = site.y;
    ship.vx = 0;
    ship.vy = 0;
    stepWorld(world, STEP, { thrust: false, left: false, right: false, brake: false, scan: true, dock: false, waypoint: null }, false);
  }
  // Survey the planets and salvage the derelicts for real, by docking at each.
  for (const site of world.sites) {
    if (site.kind === 'planet' && site.discovered && !site.surveyed) {
      ship.x = site.x - site.radius - 60;
      ship.y = site.y;
      ship.vx = 0;
      ship.vy = 0;
      stepWorld(world, STEP, { thrust: false, left: false, right: false, brake: false, scan: false, dock: true, waypoint: null }, false);
    }
    if (site.kind === 'derelict' && site.discovered && !site.salvaged) {
      ship.x = site.x - site.radius - 60;
      ship.y = site.y;
      ship.vx = 0;
      ship.vy = 0;
      stepWorld(world, STEP, { thrust: false, left: false, right: false, brake: false, scan: false, dock: true, waypoint: null }, false);
    }
  }
  // The gate sits at the far corner, a long haul from the last scan: stage the
  // ship a short hop away with full tanks, so the scene is the arrival itself.
  ship.x = world.gate.x - 520;
  ship.y = world.gate.y - 120;
  ship.vx = 0;
  ship.vy = 0;
  world.fuel = 100;
  world.stranded = 0;
  runPilot(world, 90, (w) => w.won || w.over);
  const over = world.over && !world.won;
  if (world.won) {
    // The staged run teleports between sites, so its clock reads a few seconds:
    // stage the mission clock at a plausible full-run time for the frame.
    world.time = 8 * 60 + 37;
  }
  return { screen: world.won ? SCREEN_WIN : over ? SCREEN_OVER : SCREEN_PLAY, best: world.score };
}
