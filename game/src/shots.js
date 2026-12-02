// Shots — deterministic screenshot states for ?shot=, so every screenshot
// is a real render of this game's code at a fixed, replayable moment.
//   ?shot=start  — the grid under the countdown lights (2 reds lit)
//   ?shot=race   — mid-race, lap 2, the pack bunched through the S-section
//   ?shot=corner — the player drifting the east hairpin, tyre marks behind
//   ?shot=finish — the chequered flag: the results screen after 3 laps
// Each state is built by stepping the fixed-timestep simulation with the
// seeded autopilot — no wall clock, no unseeded randomness.
import { CONFIG } from './config.js';
import { RaceState } from './race.js';

function stepRace(race, input, seconds, autopilot) {
  const steps = Math.round(seconds / CONFIG.fixedDt);
  for (let i = 0; i < steps; i++) {
    race.update(CONFIG.fixedDt, input, autopilot);
  }
}

export function applyShot(race, input, shot) {
  if (shot === 'start') {
    race.startCountdown();
    race.stateTime = CONFIG.lightIntervalSeconds * 1 + 0.4;
    race.lightsLit = 2;
    return 'start';
  }
  if (shot === 'race') {
    race.startCountdown();
    race.stateTime = CONFIG.lightIntervalSeconds * 3 + 0.2;
    race.startRace();
    stepRace(race, input, 21, true);
    return 'race';
  }
  if (shot === 'corner') {
    race.startCountdown();
    race.stateTime = CONFIG.lightIntervalSeconds * 3 + 0.2;
    race.startRace();
    // Step until the player reaches the east hairpin (lap progress ~0.33
    // past the start line), then keep the autopilot driving a few more
    // frames: it brakes late and drifts through the hairpin on its own,
    // leaving tyre marks and smoke behind the car. Progress is measured
    // from the line — the grid sits at a negative progress.
    const target = 0.30 * race.track.totalLength;
    let guard = 0;
    while (race.totalProgressOf(race.player) < target && guard < 60 * 45) {
      race.update(CONFIG.fixedDt, input, true);
      guard++;
    }
    for (let i = 0; i < 8; i++) race.update(CONFIG.fixedDt, input, true);
    return 'corner';
  }
  if (shot === 'finish') {
    race.startCountdown();
    race.stateTime = CONFIG.lightIntervalSeconds * 3 + 0.2;
    race.startRace();
    // Autopilot the whole race to the flag, then let the results settle.
    let guard = 0;
    while (race.state !== RaceState.FINISHED && guard < 60 * 240) {
      race.update(CONFIG.fixedDt, input, true);
      guard++;
    }
    return 'finish';
  }
  return null;
}
