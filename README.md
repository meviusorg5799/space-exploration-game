[![make.fun](https://make.fun/badge/best-space-exploration-game-20261204-1200.svg)](https://make.fun/bounty/best-space-exploration-game-20261204-1200)
[![rank](https://make.fun/badge/best-space-exploration-game-20261204-1200/meviusorg5799/space-exploration-game/rank.svg)](https://make.fun/bounty/best-space-exploration-game-20261204-1200)
[![reward](https://make.fun/badge/best-space-exploration-game-20261204-1200/meviusorg5799/space-exploration-game/reward.svg)](https://make.fun/bounty/best-space-exploration-game-20261204-1200)

# STARLIGHT DRIFT

A space exploration game for the [make.fun bounty "Make the best space exploration game"](https://make.fun/bounty/best-space-exploration-game-20261204-1200).

Pilot a survey ship across three sectors of deep space. Scan uncharted planets, salvage derelict ships, investigate anomalies, and reach the warp gate — while fuel, hull, asteroid fields and solar flares all try to end your run.

## How to play

- **W / ↑** thrust · **A / D** steer · **S / ↓** brake
- **Space / E** scan pulse — chart every site in range
- **F** dock — survey a planet, salvage a derelict, refuel at a depot, repair at a station, enter the warp gate
- **Click** set a nav waypoint (thrust steers toward it)
- **P / Esc** pause

Chart every site in a sector to open its warp gate. Dock at the gate to jump to the next sector. Clear all three sectors to complete the mission. Running out of fuel strands you; losing your hull loses the ship.

## Run it

Static files, no build step, no network:

```sh
node serve.ts
# open http://localhost:8080
```

Screenshots are staged from the real game with `?shot=title|play|end&seed=1`.

## Structure

- `game/src/config.js` — tuning, sectors, names
- `game/src/random.js` — seeded RNG
- `game/src/input.js` — keyboard + mouse
- `game/src/ship.js` — ship physics
- `game/src/hazards.js` — asteroids and solar flares
- `game/src/world.js` — sector generation and the rules (scan, dock, warp)
- `game/src/render.js` — all canvas art, HUD and screens
- `game/src/audio.js` — synthesized WebAudio sounds
- `game/src/shots.js` — deterministic screenshot scenes
- `game/src/main.js` — boot and the game loop

All art is drawn by the game's own canvas code and all sounds are synthesized in the browser. Original names throughout.
