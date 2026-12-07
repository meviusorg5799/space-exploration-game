// Boot and the one loop: input is read every frame, the world advances in fixed
// 1/60 s steps (several in a slow frame, none in a fast one), and the renderer
// paints what is there. Screens: title, play, paused, mission complete, ship lost.
//
// ?seed=N fixes the sector layout. ?shot=title|play|end (with &seed=N) stages that
// scene instead of running the loop, paints it twice and sets window.__shotReady.
import { BEST_KEY, EVENT_DOCK, EVENT_FLARE_WARN, EVENT_HIT, EVENT_OVER, EVENT_REFUEL, EVENT_REPAIR, EVENT_SCAN, EVENT_WARP, EVENT_WIN, STEP } from './config.js';
import { createRandom } from './random.js';
import { createWorld, stepWorld } from './world.js';
import { ACTION_CONFIRM, ACTION_PAUSE, createInput } from './input.js';
import { createAudio } from './audio.js';
import { createRenderer, SCREEN_OVER, SCREEN_PAUSED, SCREEN_PLAY, SCREEN_TITLE, SCREEN_WIN } from './render.js';
import { stageShot } from './shots.js';

const MAX_FRAME = 0.25;

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const seed = Number.isInteger(seedParam) ? seedParam : Math.floor(Math.random() * 4294967296);

const canvas = document.getElementById('game');
const status = document.getElementById('status');
const world = createWorld(createRandom(seed));
const renderer = createRenderer(canvas);
const audio = createAudio();

function readBest() {
  try {
    return Number.parseInt(window.localStorage.getItem(BEST_KEY) ?? '0', 10) || 0;
  } catch {
    return 0;
  }
}

function saveBest(value) {
  try {
    window.localStorage.setItem(BEST_KEY, String(value));
  } catch {
    // Storage can be off (private windows): the best score then lasts this visit only.
  }
}

function runShot(name) {
  const scene = stageShot(name, world);
  let painted = 0;
  function paint() {
    renderer.draw(scene.screen, world, scene.best, null);
    painted += 1;
    if (painted < 2) requestAnimationFrame(paint);
    else window.__shotReady = true;
  }
  requestAnimationFrame(paint);
}

function runGame() {
  const input = createInput(canvas, (sx, sy) => renderer.screenToWorld(sx, sy, world));
  let screen = SCREEN_TITLE;
  let best = readBest();
  let accumulator = 0;
  let last = performance.now();
  let lastInput = { thrust: false, left: false, right: false, brake: false, scan: false, dock: false, waypoint: null };

  function announce(message) {
    status.textContent = message;
  }

  function startGame() {
    world.reset(0);
    accumulator = 0;
    screen = SCREEN_PLAY;
    audio.unlock();
    announce('Playing. Chart every site in the sector to open the warp gate.');
  }

  function endGame(won) {
    screen = won ? SCREEN_WIN : SCREEN_OVER;
    if (world.score > best) {
      best = world.score;
      saveBest(best);
    }
    if (won) audio.win();
    else audio.lose();
    announce(won ? `Mission complete. Score ${world.score}.` : `Ship lost. Score ${world.score}. Best ${best}.`);
  }

  function handleEvents(events) {
    if (events & EVENT_SCAN) {
      audio.scan();
      renderer.pulse(world.ship.x, world.ship.y);
    }
    if (events & EVENT_DOCK) audio.dock();
    if (events & (EVENT_REFUEL | EVENT_REPAIR)) audio.pickup();
    if (events & EVENT_HIT) {
      audio.hit();
      renderer.flash();
    }
    if (events & EVENT_FLARE_WARN) audio.alarm();
    if (events & EVENT_WARP) audio.warp();
    if (events & EVENT_WIN) endGame(true);
    else if (events & EVENT_OVER) endGame(false);
  }

  function handleActions() {
    const actions = input.takeActions();
    if (actions & ACTION_CONFIRM && (screen === SCREEN_TITLE || screen === SCREEN_OVER || screen === SCREEN_WIN)) startGame();
    else if (actions & ACTION_PAUSE && screen === SCREEN_PLAY) {
      screen = SCREEN_PAUSED;
      announce('Paused.');
    } else if (actions & (ACTION_PAUSE | ACTION_CONFIRM) && screen === SCREEN_PAUSED) {
      screen = SCREEN_PLAY;
      announce('Playing.');
    }
  }

  function step() {
    if (screen === SCREEN_TITLE) {
      stepWorld(world, STEP, { thrust: false, left: false, right: false, brake: false, scan: false, dock: false, waypoint: null }, true);
      return;
    }
    const frame = input.read();
    lastInput = frame;
    audio.setThrust(frame.thrust && screen === SCREEN_PLAY);
    const events = stepWorld(world, STEP, frame, false);
    handleEvents(events);
  }

  function frame(now) {
    requestAnimationFrame(frame);
    accumulator += Math.min((now - last) / 1000, MAX_FRAME);
    last = now;
    handleActions();
    if (screen === SCREEN_TITLE || screen === SCREEN_PLAY) {
      while (accumulator >= STEP && (screen === SCREEN_TITLE || screen === SCREEN_PLAY)) {
        step();
        accumulator -= STEP;
      }
    } else {
      accumulator = 0;
    }
    renderer.draw(screen, world, best, screen === SCREEN_PLAY ? lastInput.waypoint : null);
  }

  // Clicking the title / end screens launches (or relaunches) the game.
  canvas.addEventListener('mousedown', () => {
    if (screen === SCREEN_TITLE || screen === SCREEN_OVER || screen === SCREEN_WIN) startGame();
  });

  // Leaving the tab pauses a running game rather than letting it fly unseen.
  document.addEventListener('visibilitychange', () => {
    if (document.hidden && screen === SCREEN_PLAY) {
      screen = SCREEN_PAUSED;
      announce('Paused.');
    }
  });

  // A handle for headless play-tests: read-only snapshots of the live state.
  window.__drift = {
    screen: () => screen,
    state: () => ({
      sector: world.sectorIndex + 1,
      fuel: world.fuel,
      hull: world.hull,
      credits: world.credits,
      discovered: world.discovered,
      total: world.totalDiscoverable,
      score: world.score,
      over: world.over,
      won: world.won,
      log: world.log.map((e) => e.text),
      ship: { x: world.ship.x, y: world.ship.y },
    }),
  };

  announce('Starlight Drift. Press Space or click to launch.');
  requestAnimationFrame(frame);
}

if (shot) runShot(shot);
else runGame();
