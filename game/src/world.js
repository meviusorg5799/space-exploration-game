// The world: sector generation, the step function, and every rule that turns
// flying into exploring — scanning, docking, warping, fuel, hull and the log.
import {
  ANOMALY_NAMES, DEPOT_NAMES, DERELICT_NAMES, EVENT_DOCK, EVENT_FLARE_START,
  EVENT_FLARE_WARN, EVENT_HIT, EVENT_OVER, EVENT_REFUEL, EVENT_REPAIR,
  EVENT_SCAN, EVENT_STRANDED, EVENT_WARP, EVENT_WIN, FUEL, HULL,
  PLANET_NAMES, RANGE, REWARD, SECTORS, STATION_NAMES, STAR_NAMES,
} from './config.js';
import { range, shuffled } from './random.js';
import { createShip, updateShip } from './ship.js';
import { asteroidHits, createAsteroids, createFlare, flareDamage, updateAsteroids, updateFlare } from './hazards.js';

const STRANDED_SECONDS = 10;

function distance(a, b) {
  return Math.hypot(a.x - b.x, a.y - b.y);
}

/** Lay out one sector's sites: planets, derelicts, anomalies, depots, a station, a star and a gate. */
function generateSector(rng, index) {
  const def = SECTORS[index];
  const { width, height } = def.world;
  const star = { x: width * 0.5, y: height * 0.42, radius: 64, name: STAR_NAMES[index] };
  const sites = [];
  const used = [{ x: star.x, y: star.y, r: 420 }];

  function spot(minGap) {
    for (let tries = 0; tries < 200; tries += 1) {
      const x = range(rng, 220, width - 220);
      const y = range(rng, 220, height - 220);
      if (used.every((u) => Math.hypot(x - u.x, y - u.y) > u.r + minGap)) {
        used.push({ x, y, r: minGap });
        return { x, y };
      }
    }
    return { x: range(rng, 300, width - 300), y: range(rng, 300, height - 300) };
  }

  const planetNames = shuffled(rng, PLANET_NAMES).slice(0, def.planets);
  const planetHues = [210, 28, 160, 340, 95, 265];
  for (let i = 0; i < def.planets; i += 1) {
    const p = spot(340);
    sites.push({
      kind: 'planet', name: planetNames[i], ...p, radius: range(rng, 52, 86),
      hue: planetHues[(index * 2 + i) % planetHues.length], ring: rng() < 0.45,
      discovered: false, surveyed: false,
    });
  }
  for (let i = 0; i < def.derelicts; i += 1) {
    const p = spot(300);
    sites.push({ kind: 'derelict', name: DERELICT_NAMES[(index + i) % DERELICT_NAMES.length], ...p, radius: 34, discovered: false, salvaged: false });
  }
  for (let i = 0; i < def.anomalies; i += 1) {
    const p = spot(300);
    sites.push({ kind: 'anomaly', name: ANOMALY_NAMES[(index * 2 + i) % ANOMALY_NAMES.length], ...p, radius: 40, discovered: false, phase: rng() * Math.PI * 2 });
  }
  for (let i = 0; i < def.depots; i += 1) {
    const p = spot(320);
    sites.push({ kind: 'depot', name: DEPOT_NAMES[(index + i) % DEPOT_NAMES.length], ...p, radius: 36, discovered: true });
  }
  const st = spot(320);
  sites.push({ kind: 'station', name: STATION_NAMES[index], ...st, radius: 44, discovered: true });

  // The warp gate waits at the far edge until every discoverable site is found.
  const gate = { kind: 'gate', name: 'Warp Gate', x: width - 260, y: height - 260, radius: 56, discovered: true, active: false };
  return { def, star, sites, gate };
}

export function createWorld(rng) {
  const world = {
    rng,
    sectorIndex: 0,
    ship: null,
    sites: [],
    gate: null,
    star: null,
    asteroids: [],
    flare: null,
    fuel: FUEL.max,
    hull: HULL.max,
    credits: 0,
    discovered: 0,
    totalDiscoverable: 0,
    log: [],
    time: 0,
    stranded: 0,
    over: false,
    won: false,
    flareWarning: false,
    score: 0,
    stars: [],
  };
  world.reset = function reset(sectorIndex = 0) {
    const def = SECTORS[sectorIndex];
    const sector = generateSector(world.rng, sectorIndex);
    world.sectorIndex = sectorIndex;
    world.def = def;
    world.star = sector.star;
    world.sites = sector.sites;
    world.gate = sector.gate;
    world.asteroids = createAsteroids(world.rng, def.asteroids, def.world);
    world.flare = createFlare(world.rng, def, sector.star);
    world.ship = createShip(240, def.world.height - 240);
    world.fuel = FUEL.max;
    world.hull = HULL.max;
    world.credits = sectorIndex === 0 ? 0 : world.credits;
    world.discovered = 0;
    world.totalDiscoverable = world.sites.filter((s) => s.kind === 'planet' || s.kind === 'derelict' || s.kind === 'anomaly').length;
    world.log = [];
    world.time = 0;
    world.stranded = 0;
    world.over = false;
    world.won = false;
    world.flareWarning = false;
    // A fresh starfield for this sector's sky.
    world.stars = [];
    for (let i = 0; i < 260; i += 1) {
      world.stars.push({
        x: world.rng() * def.world.width,
        y: world.rng() * def.world.height,
        size: range(world.rng, 0.6, 2.2),
        twinkle: range(world.rng, 0, Math.PI * 2),
        layer: world.rng() < 0.5 ? 0.3 : 0.7,
      });
    }
    world.addLog(`Entered ${def.name}. Chart ${world.totalDiscoverable} sites to open the warp gate.`);
  };
  world.addLog = function addLog(text) {
    world.log.unshift({ text, t: world.time });
    if (world.log.length > 7) world.log.length = 7;
  };
  world.reset(0);
  return world;
}

/** Find the nearest site of any kind within `range` of the ship. */
function nearestSite(world, rangeLimit, kinds) {
  let best = null;
  let bestDist = Infinity;
  const all = [...world.sites, world.gate];
  for (const site of all) {
    if (kinds && !kinds.includes(site.kind)) continue;
    const d = distance(world.ship, site) - site.radius;
    if (d < rangeLimit && d < bestDist) {
      best = site;
      bestDist = d;
    }
  }
  return best;
}

/** The scan pulse: discover every unscanned site inside scan range. */
function scan(world) {
  if (world.fuel < FUEL.scanCost) return 0;
  world.fuel -= FUEL.scanCost;
  let found = 0;
  for (const site of world.sites) {
    if (site.discovered || site.kind === 'depot' || site.kind === 'station') continue;
    if (distance(world.ship, site) - site.radius < RANGE.scan) {
      site.discovered = true;
      world.discovered += 1;
      found += 1;
      const reward = site.kind === 'anomaly' ? REWARD.anomalyScan : REWARD.planetScan;
      world.credits += reward;
      world.addLog(`Scanned ${site.name} — +${reward} cr. (${world.discovered}/${world.totalDiscoverable})`);
    }
  }
  if (found === 0 && (world.log.length === 0 || world.log[0].text !== 'Scan pulse: nothing new in range.')) {
    world.addLog('Scan pulse: nothing new in range.');
  }
  if (world.discovered === world.totalDiscoverable && !world.gate.active) {
    world.gate.active = true;
    world.addLog('All sites charted — the warp gate is open. Dock at the gate!');
  }
  return found;
}

/** Dock with the nearest site in range and do its job. Returns an event bit. */
function dock(world) {
  const site = nearestSite(world, RANGE.dock);
  if (!site) return 0;
  const ship = world.ship;
  if (site.kind === 'planet') {
    if (site.discovered && !site.surveyed) {
      site.surveyed = true;
      world.credits += REWARD.planetSurvey;
      world.addLog(`Surveyed ${site.name} up close — +${REWARD.planetSurvey} cr.`);
      return EVENT_DOCK;
    }
    world.addLog(`${site.name} is uncharted — scan it first (Space).`);
    return 0;
  }
  if (site.kind === 'derelict') {
    if (site.discovered && !site.salvaged) {
      site.salvaged = true;
      world.credits += REWARD.derelictSalvage;
      world.addLog(`Salvaged ${site.name} — +${REWARD.derelictSalvage} cr.`);
      return EVENT_DOCK;
    }
    world.addLog(`${site.name} is uncharted — scan it first (Space).`);
    return 0;
  }
  if (site.kind === 'anomaly') {
    world.addLog(`${site.name} hums beyond reach — scan it from a distance.`);
    return 0;
  }
  if (site.kind === 'depot') {
    if (world.fuel >= FUEL.max - 1) {
      world.addLog(`${site.name}: tanks already full.`);
      return 0;
    }
    if (world.credits >= FUEL.dockRefuelCost) {
      world.credits -= FUEL.dockRefuelCost;
      world.fuel = FUEL.max;
      world.stranded = 0;
      world.addLog(`Refuelled at ${site.name} — ${FUEL.dockRefuelCost} cr. Tanks full.`);
    } else {
      world.fuel = Math.min(FUEL.max, world.fuel + FUEL.emergencyTopUp);
      world.stranded = 0;
      world.addLog(`Emergency top-up at ${site.name} — +${FUEL.emergencyTopUp} fuel, on the house.`);
    }
    return EVENT_REFUEL;
  }
  if (site.kind === 'station') {
    if (world.hull >= HULL.max - 1) {
      world.addLog(`${site.name}: hull already at 100%.`);
      return 0;
    }
    if (world.credits >= HULL.repairCost) {
      world.credits -= HULL.repairCost;
      world.hull = Math.min(HULL.max, world.hull + HULL.repairAmount);
      world.addLog(`Repairs at ${site.name} — ${HULL.repairCost} cr. Hull ${Math.round(world.hull)}%.`);
    } else {
      world.hull = Math.min(HULL.max, world.hull + 20);
      world.addLog(`Patch job at ${site.name} — +20 hull, free of charge.`);
    }
    return EVENT_REPAIR;
  }
  if (site.kind === 'gate') {
    if (!world.gate.active) {
      world.addLog(`Warp gate is dormant — chart ${world.totalDiscoverable - world.discovered} more site(s) first.`);
      return 0;
    }
    if (world.sectorIndex >= SECTORS.length - 1) {
      world.won = true;
      world.credits += REWARD.sectorBonus;
      world.addLog(`Final gate crossed — mission complete! +${REWARD.sectorBonus} cr.`);
      return EVENT_WARP | EVENT_WIN;
    }
    world.credits += REWARD.sectorBonus;
    world.addLog(`Warped out of ${world.def.name} — +${REWARD.sectorBonus} cr.`);
    const keptCredits = world.credits;
    const keptLog = world.log;
    world.reset(world.sectorIndex + 1);
    world.credits = keptCredits;
    world.log = keptLog;
    return EVENT_WARP;
  }
  return 0;
}

/**
 * Advance the world one fixed step. `input` is the struct from input.read()
 * (or a staged autopilot struct in screenshot mode); `ambient` runs the sky
 * without spending fuel or taking damage (title screen). Returns event bits.
 */
export function stepWorld(world, dt, input, ambient = false) {
  if (world.over || world.won) return 0;
  world.time += dt;
  let events = 0;
  const ship = world.ship;
  const def = world.def;

  updateAsteroids(world.asteroids, dt, def.world);
  const flareEvent = updateFlare(world.flare, dt);
  if (flareEvent === 'warn') {
    world.flareWarning = true;
    world.addLog(`Solar flare warning — ${world.star.name} is flaring! Keep clear.`);
    events |= EVENT_FLARE_WARN;
  } else if (flareEvent === 'start') {
    events |= EVENT_FLARE_START;
  } else if (world.flare.phase === 'calm') {
    world.flareWarning = false;
  }

  if (ambient) {
    // Title screen: the ship drifts gently so the sky feels alive.
    ship.x += Math.sin(world.time * 0.1) * 4 * dt;
    ship.y += Math.cos(world.time * 0.07) * 3 * dt;
    return 0;
  }

  const burned = updateShip(ship, input, dt, def.fuelDrainMul, world.time);
  world.fuel = Math.max(0, world.fuel - burned);

  // Keep the ship inside the sector.
  ship.x = Math.max(40, Math.min(def.world.width - 40, ship.x));
  ship.y = Math.max(40, Math.min(def.world.height - 40, ship.y));

  if (input.scan) {
    if (scan(world) > 0) events |= EVENT_SCAN;
  }
  if (input.dock) events |= dock(world);

  if (asteroidHits(ship, world.asteroids, world.time) > 0) {
    world.hull -= HULL.asteroidHit;
    world.addLog(`Asteroid strike! Hull ${Math.max(0, Math.round(world.hull))}%.`);
    events |= EVENT_HIT;
  }
  const burn = flareDamage(world.flare, ship, dt);
  if (burn > 0) {
    world.hull -= burn;
    if (Math.floor(world.time * 2) !== Math.floor((world.time - dt) * 2)) {
      world.addLog(`Caught in the flare — hull ${Math.max(0, Math.round(world.hull))}%.`);
    }
    events |= EVENT_HIT;
  }

  // Out of fuel: drift, and the rescue clock starts.
  if (world.fuel <= 0) {
    world.stranded += dt;
    if (world.stranded > STRANDED_SECONDS - 3 && world.stranded - dt <= STRANDED_SECONDS - 3) {
      world.addLog('OUT OF FUEL — rescue beacon sent. 3 seconds of drift left!');
      events |= EVENT_STRANDED;
    }
    if (world.stranded >= STRANDED_SECONDS) {
      world.over = true;
      world.addLog('Ship lost — out of fuel, adrift in the dark.');
      return events | EVENT_OVER;
    }
  } else {
    world.stranded = 0;
  }

  if (world.hull <= 0) {
    world.hull = 0;
    world.over = true;
    world.addLog('Ship lost — hull breached.');
    return events | EVENT_OVER;
  }

  world.score = world.credits + world.discovered * 100 + world.sectorIndex * 400;
  return events;
}

/** The nearest undiscovered site — the autopilot's and the HUD's target. */
export function nearestUndiscovered(world) {
  let best = null;
  let bestDist = Infinity;
  for (const site of world.sites) {
    if (site.discovered || site.kind === 'depot' || site.kind === 'station') continue;
    const d = distance(world.ship, site);
    if (d < bestDist) {
      best = site;
      bestDist = d;
    }
  }
  return best;
}
