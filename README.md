# Ridgeline Run

[![make.fun bounty](https://make.fun/badge/best-flight-game-20261126-0057.svg)](https://make.fun/bounty/best-flight-game-20261126-0057?utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261126-0057)
[![rank](https://make.fun/badge/best-flight-game-20261126-0057/jinglue25/best-flight-game-20261126-0057/rank.svg)](https://make.fun/bounty/best-flight-game-20261126-0057/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261126-0057)
[![reward](https://make.fun/badge/best-flight-game-20261126-0057/jinglue25/best-flight-game-20261126-0057/reward.svg)](https://make.fun/bounty/best-flight-game-20261126-0057?utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261126-0057)

Ridgeline Run is an original chase-view flight game over a seeded alpine valley. Take off from Alder Field, thread eight glowing rings in order, and land gently at North Pass. Its mountains, river, trees, buildings, aircraft, and illuminated instruments are drawn on a 2D canvas using a custom 3D perspective renderer and depth-sorted polygons. Space or a click starts the flight; W/S raises/lowers throttle, Left/Right or A/D banks and turns, Up pitches the nose down, and Down pitches it up. Mouse position also steers: left/right banks, below center raises the nose, and above center lowers it. R restarts. No libraries, external assets, or network requests are used by the game.

## Run it

Serve `game/` with any static HTTP server, for example:

```sh
python3 -m http.server 8080 --directory game
```

Open `http://localhost:8080`. Use a desktop browser and keyboard or mouse. At takeoff, let the airspeed build past 76 kt, then hold Down briefly to climb. Follow the highlighted ring; crossings award points and a time bonus. On final, use S to slow below 109 kt, stay above stall speed (60 kt), align with the runway, level the wings, and descend gently. Gear deploys automatically near the ground and after the final ring. The HUD shows altitude in feet MSL, speed in knots, heading, throttle, fuel, ring progress, attitude, and airframe condition. Stalls drop the nose; hard landings damage the airframe, while severe impacts end the flight.

## Fixed screenshot scenes

These URLs render fixed scenes with no physics drift or input required. The render loop continues, but flight state stays frozen. A numeric seed reproduces the same scenery:

- `http://localhost:8080/?shot=start&seed=42` — lined up on Alder Field's runway with the engine idling and valley ahead.
- `http://localhost:8080/?shot=play&seed=42` — airborne, slightly banked, with the next ring ahead and flight instruments active.
- `http://localhost:8080/?shot=end&seed=42` — aligned on short final to North Pass, gear down, all eight rings complete.

## Build the make.fun entry

The supplied kit's `vendor/makefun-game.ts` must be copied into place separately; it is intentionally not included here. With that helper available, run `MAKEFUN_OUTPUT_DIR=./out node main.ts` on Node 22 with TypeScript support. The entry point copies `game/` and any supplied `screenshots/` into the output directory and writes `dossier.json` with the kit's exact size limits. The default output directory is `/output`.
