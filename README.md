[![make.fun · best-flight-game-20261126-0057](https://make.fun/badge/best-flight-game-20261126-0057.svg)](https://make.fun/bounty/best-flight-game-20261126-0057?utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261126-0057)
[![make.fun rank](https://make.fun/badge/best-flight-game-20261126-0057/juseng111/best-flight-game-20261126-0057/rank.svg)](https://make.fun/bounty/best-flight-game-20261126-0057/leaderboard)
[![make.fun reward](https://make.fun/badge/best-flight-game-20261126-0057/juseng111/best-flight-game-20261126-0057/reward.svg)](https://make.fun/bounty/best-flight-game-20261126-0057)

# SkyCourier — Island Courier Run

A complete 3D flight game that plays offline in a desktop browser from its own files. You are the courier pilot of a little island airfield: fly the mail over a procedurally built island valley, through glowing target rings, and put the plane down gently on the runway to refuel and score.

## How to play

Serve `game/` with any static server — `node serve.ts` serves it on http://localhost:8080 — then open it in desktop Chrome. No network, no build step, no install.

**Controls**

| Input | Does |
| --- | --- |
| `W` / `S` or `↑` / `↓` | Pitch up / down |
| `A` / `D` or `←` / `→` | Bank left / right (banked turns pull the heading around) |
| `Shift` / `Ctrl` (or `=` / `-`) | Throttle up / down |
| Mouse | Hold off-centre to steer gently; drag to look around |
| `P` | Pause · `M` sound on/off · `R` fly again · `Enter` start |

**The sorties, back to back**

1. **Ring Run** — fly through 5 rings in order across the valley, climbing as you go.
2. **River Run** — 3 low rings following the river west to the lake.
3. **Final Approach** — land on the runway: slow, level, on the strip. A good landing pays 500 points, refuels the plane and starts the next round, harder than the last.

**Fuel and damage.** Fuel burns with the throttle — a full-throttle climb drinks it, a gentle cruise sips it. Out of fuel the engine quits and you glide: make the runway or put her down in a field. Hit the ground hard, or ditch in the water, and you lose one of three hull points and 250 points; the ground crew tows you back to the strip. Three strikes and the courier is grounded for the day.

**The HUD** shows altitude, speed in knots, heading with a scrolling compass tape, throttle and fuel gauges, score, hull, the current mission and the distance to the next ring — plus an artificial horizon that rolls and pitches with the plane. Engine hum, wind and ring chimes are synthesised live with WebAudio; there are no audio files.

## The island

The terrain is a seeded heightfield: mountains with snow on the high peaks, grassy valleys, a river winding down to a lake in the west, 700 low-poly pines, a sea around the shore, and the airfield itself — a marked runway with edge lights, a windsock and a hangar with a lit door. The aircraft is built from primitives (tapered fuselage, swept wings, spinning propeller, lit canopy, navigation lights) and the sky is a gradient dome with a low sun and drifting clouds, all in one warm late-afternoon palette.

## Files

- `game/index.html` — page shell, HUD and overlays
- `game/src/main.js` — bootstrap, game loop, chase camera, states, photo mode (`?shot=`)
- `game/src/noise.js` — seeded value noise and the island height field
- `game/src/terrain.js` — sky, ground, sea, lake, river, trees, airfield, rings
- `game/src/aircraft.js` — the low-poly courier plane
- `game/src/physics.js` — arcade flight model (throttle, stall, banked turns, take-off and touchdown)
- `game/src/input.js` — keyboard stick and throttle, mouse steer and look
- `game/src/hud.js` — instruments: HUD readouts, compass tape, attitude indicator
- `game/src/audio.js` — WebAudio synthesis (engine, wind, chimes)
- `game/src/missions.js` — the three sorties, rings, fuel, scoring, landings and crashes
- `game/vendor/three.module.min.js` — Three.js r160, vendored
- `main.ts` — the hand-in program: copies `game/` and `screenshots/` to `/output` and writes `dossier.json`
- `vendor/makefun-game.ts` — the make.fun dossier library, unchanged from the kit

## License

MIT — see `LICENSE`.
