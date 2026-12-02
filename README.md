# Coral Coast Grand Prix

[![Coral Coast Grand Prix — make.fun bounty](https://make.fun/badge/best-racing-game-20261202-2000.svg)](https://make.fun/bounty/best-racing-game-20261202-2000)
[![Coral Coast Grand Prix — rank](https://make.fun/badge/best-racing-game-20261202-2000/satriax30-commits/makefun-racing-game/rank.svg)](https://make.fun/bounty/best-racing-game-20261202-2000)
[![Coral Coast Grand Prix — reward](https://make.fun/badge/best-racing-game-20261202-2000/satriax30-commits/makefun-racing-game/reward.svg)](https://make.fun/bounty/best-racing-game-20261202-2000)

A complete top-down 2D circuit racer that runs offline in a desktop browser
from its own files — vanilla JavaScript and canvas, no library, no network.

**The game.** One memorable coastal circuit — the Coral Coast Circuit — with
a long seaside straight, an east hairpin, an S-section across the top and a
tight west hairpin, drawn so the whole track reads from a single screenshot.
You start last in an eight-car field and fight for every place over 3 laps:
Mara Voss, Kito, Lena, Ravi, Sofia, Tom and Iris all drive the racing line
and rubber-band around you so the field stays close for the whole race —
but each one handles differently, so where you gain depends on who is ahead
of you. Brake early into a hairpin and you take time out of Kito and Tom,
who scrub speed in the corners; brake late and Mara, who brakes latest of
all, will still be ahead of you at the apex.

**Every rival drives differently.** Each of the seven AI drivers has
their own top speed, launch, cornering and grip:

| Driver | Strength |
| --- | --- |
| Mara Voss | Brakes latest — quickest through the hairpins |
| Kito | Fastest on the straight, slowest through the corners |
| Lena | Best launch off the line, balanced everywhere |
| Ravi | Grippiest through the S-section |
| Sofia | Smooth and consistent |
| Tom | Quick on the straight, slow away from the lights |
| Iris | Slowest outright — the car to beat off the line |

**What is in it.**

- Standing start with 3-2-1 countdown lights, then GO
- Lap counter, race position, race timer, best lap, speed in km/h
- Position tower with live gaps, minimap, boost pads around the lap
- Arcade physics: acceleration, braking, steering, off-track slowdown,
  drift with visible tyre marks and smoke, gentle bumper-car collisions
- Chequered start/finish line and a results screen with the final
  classification and finish times — cars still on track when the flag
  falls show — instead of a time
- Synthesised WebAudio sound: engine hum that follows speed, drift scrape,
  light beeps and a finish fanfare — no audio files
- Menu, pause (P), restart (R); keyboard (arrows / WASD) and mouse
- `?autopilot=1` lets the game drive itself (attract mode);
  `?shot=start|race|corner|finish` renders deterministic screenshot states

**How to play.**

```sh
node serve.ts        # serves game/ on http://localhost:8080
```

Open the page, press Enter, and drive: ↑ / W accelerate, ↓ / S brake,
← → / A D steer. Brake early for the hairpins, ride the cyan boost pads.

**Files.** Each source file has one clear job:

| File | Job |
| --- | --- |
| `game/src/config.js` | Tuning: track shape, physics, drivers, seeded PRNG |
| `game/src/track.js` | The circuit: Catmull-Rom centreline, progress, curvature |
| `game/src/car.js` | Player car physics, drift, tyre marks, smoke |
| `game/src/rivals.js` | AI rivals with distinct handling, rubber-banding, collisions |
| `game/src/input.js` | Keyboard, mouse clicks, autopilot driver |
| `game/src/render.js` | Canvas drawing: track, cars, HUD, menu, results |
| `game/src/audio.js` | WebAudio synth: engine, scrape, beeps, fanfare |
| `game/src/race.js` | Race state, laps, timing, positions, results |
| `game/src/shots.js` | Deterministic screenshot states |
| `game/src/main.js` | Wiring and the fixed-timestep game loop |

**Hand-in.** `main.ts` (Node 22, standard library only) copies `game/` and
`screenshots/` to `/output` and writes `/output/dossier.json` with the
vendored `buildDossier` from `vendor/makefun-game.ts`. It is deterministic:
both grader runs write byte-identical output.
