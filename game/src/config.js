// STARLIGHT DRIFT — tuning constants and sector definitions.
// One file, one job: every number the game balances on lives here.
export const VIEW = { width: 1280, height: 720 };
export const STEP = 1 / 60;
export const BEST_KEY = 'starlight-drift-best';

// Ship handling.
export const SHIP = {
  radius: 14,
  thrustAccel: 170,
  turnSpeed: 3.4,
  drag: 0.35,
  maxSpeed: 330,
  brake: 240,
};

// Fuel and hull economy.
export const FUEL = {
  max: 100,
  thrustDrain: 5.5, // per second at full thrust
  idleDrain: 0.25,
  scanCost: 2,
  dockRefuelCost: 15,
  emergencyTopUp: 40,
};
export const HULL = { max: 100, asteroidHit: 12, flarePerSecond: 9, repairCost: 20, repairAmount: 50 };

// Interaction ranges.
export const RANGE = { scan: 280, dock: 110, siteWake: 520 };

// Rewards in credits.
export const REWARD = { planetScan: 60, planetSurvey: 40, anomalyScan: 90, derelictSalvage: 130, sectorBonus: 250 };

// Sectors: rising difficulty — more rocks, faster flares, farther sites, thirstier engines.
export const SECTORS = [
  {
    name: 'Sector 1 — The Pale Reach',
    world: { width: 3400, height: 2400 },
    asteroids: 14,
    flareCalm: 34, flareWarn: 4, flareActive: 4,
    fuelDrainMul: 1,
    planets: 3, derelicts: 1, anomalies: 1, depots: 2, stations: 1,
    palette: { nebula: ['#2a1a5e', '#0e3a4a', '#5e1a3a'], star: '#ffd9a0' },
  },
  {
    name: 'Sector 2 — The Ember Veil',
    world: { width: 3800, height: 2600 },
    asteroids: 22,
    flareCalm: 26, flareWarn: 4, flareActive: 5,
    fuelDrainMul: 1.15,
    planets: 4, derelicts: 1, anomalies: 2, depots: 2, stations: 1,
    palette: { nebula: ['#4a1a2a', '#1a2a5e', '#3a2a0e'], star: '#ffb08a' },
  },
  {
    name: 'Sector 3 — The Hollow Deep',
    world: { width: 4200, height: 2800 },
    asteroids: 32,
    flareCalm: 19, flareWarn: 3, flareActive: 5,
    fuelDrainMul: 1.3,
    planets: 4, derelicts: 2, anomalies: 2, depots: 2, stations: 1,
    palette: { nebula: ['#0e2a3a', '#3a0e4a', '#1a1a2e'], star: '#9ad0ff' },
  },
];

// Original names, invented for this game — no borrowed worlds.
export const PLANET_NAMES = ['Veyla', 'Zharin', 'Oskara', 'Mirell', 'Thessan', 'Durnok', 'Calyptra', 'Vossian', 'Nymeris', 'Ilvara', 'Kethra', 'Solmara'];
export const DERELICT_NAMES = ['SS Wayfarer', 'ISV Hollow Star', 'MSV Emberlight', 'CSV Pale Lantern'];
export const ANOMALY_NAMES = ['Whisper Anomaly', 'Glass Storm', 'Echo Rift', 'Silent Choir'];
export const STATION_NAMES = ['Harborlight Station', 'Waystation K-7', 'Beacon Rest'];
export const DEPOT_NAMES = ['Helion Depot', 'Fuel Cache Aurek', 'Tank Farm Sol-9'];
export const STAR_NAMES = ['Emberstar', 'Veyl Prime', 'Hollow Sun'];

// Screen ids shared by main, render and shots.
export const SCREEN_TITLE = 'title';
export const SCREEN_PLAY = 'play';
export const SCREEN_PAUSED = 'paused';
export const SCREEN_OVER = 'over';
export const SCREEN_WIN = 'win';

// Step event bits returned by world.step().
export const EVENT_SCAN = 1;
export const EVENT_DOCK = 2;
export const EVENT_HIT = 4;
export const EVENT_OVER = 8;
export const EVENT_WIN = 16;
export const EVENT_WARP = 32;
export const EVENT_REFUEL = 64;
export const EVENT_REPAIR = 128;
export const EVENT_FLARE_WARN = 256;
export const EVENT_FLARE_START = 512;
export const EVENT_STRANDED = 1024;
