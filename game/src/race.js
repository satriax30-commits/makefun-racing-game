// Race — the state machine and the timing: menu, countdown lights,
// racing, finished. Laps, positions, race time, best lap and the final
// classification all live here, driven only by lap distances.
//
// Progress is measured from the start line: a car's total progress is
// lineCrossings * lapLength + lapDistance - lapLength, so a car sitting
// 178 px behind the line on the grid reads -178, the line itself reads 0,
// and a completed lap reads exactly one lap length. The first crossing of
// the line starts lap 1; the (totalLaps + 1)-th crossing is the finish.
import { CONFIG, DRIVERS } from './config.js';
import { PlayerCar } from './car.js';
import { RivalCar, resolveCollisions } from './rivals.js';
import { mulberry32 } from './config.js';

export const RaceState = {
  MENU: 'menu',
  COUNTDOWN: 'countdown',
  RACING: 'racing',
  FINISHED: 'finished',
};

function formatTime(seconds) {
  if (!Number.isFinite(seconds)) return '--:--.--';
  const m = Math.floor(seconds / 60);
  const s = seconds - m * 60;
  return `${m}:${s.toFixed(2).padStart(5, '0')}`;
}

export class Race {
  constructor(track, seed) {
    this.track = track;
    this.seed = seed;
    this.random = mulberry32(seed);
    this.state = RaceState.MENU;
    this.stateTime = 0;
    this.raceTime = 0;
    this.lightsLit = 0;
    this.player = new PlayerCar(track, DRIVERS[0]);
    this.rivals = DRIVERS.slice(1).map((d) => new RivalCar(track, d, this.random));
    this.cars = [this.player, ...this.rivals];
    this.playerLap = 1;
    this.lapStartTime = 0;
    this.lastLapTime = null;
    this.bestLapTime = null;
    this.playerLapTimes = [];
    this.finishedCars = [];
    this.finishTimes = new Map();
    this.positions = [];
    this.announcement = '';
    this.announcementTimer = 0;
    this.placeOnGrid();
    this.updatePositions();
  }

  placeOnGrid() {
    // Player starts at the back (slot 7) for the comeback; rivals ahead.
    // The grid is staggered (see placeOnGrid in car.js / rivals.js), so
    // slot 7 sits strictly behind slot 6 and the player reads P8/8.
    const order = [7, 0, 1, 2, 3, 4, 5, 6];
    this.cars.forEach((car, i) => {
      car.placeOnGrid(order[i]);
      car.lineCrossings = 0;
      car._prevSample = car.sampleIndex;
    });
  }

  startCountdown() {
    this.state = RaceState.COUNTDOWN;
    this.stateTime = 0;
    this.lightsLit = 0;
    this.raceTime = 0;
    this.announcement = '';
  }

  startRace() {
    this.state = RaceState.RACING;
    this.stateTime = 0;
    this.lapStartTime = 0;
    this.announcement = 'GO!';
    this.announcementTimer = 1.2;
  }

  // Total progress of a car in pixels, counting completed laps.
  totalProgressOf(car) {
    return (
      car.lineCrossings * this.track.totalLength +
      car.lapDistance() -
      this.track.totalLength
    );
  }

  // Laps a car has fully completed (first line crossing starts lap 1).
  lapsCompletedBy(car) {
    return Math.max(0, car.lineCrossings - 1);
  }

  update(dt, input, autopilot) {
    this.stateTime += dt;
    if (this.announcementTimer > 0) this.announcementTimer -= dt;

    if (this.state === RaceState.COUNTDOWN) {
      const lit = Math.min(3, Math.floor(this.stateTime / CONFIG.lightIntervalSeconds) + 1);
      if (lit !== this.lightsLit) {
        this.lightsLit = lit;
        this.onLight(lit);
      }
      if (this.stateTime >= CONFIG.lightIntervalSeconds * 3 + 0.15) {
        this.startRace();
        this.onGo();
      }
      return;
    }

    if (this.state !== RaceState.RACING) return;

    this.raceTime += dt;

    // Player: real input, or the autopilot for screenshot states.
    const playerInput = autopilot ? input.autopilotFor(this.player, this.track) : input;
    this.player.update(playerInput, dt);

    const playerTotal = this.totalProgressOf(this.player);
    for (const rival of this.rivals) {
      rival.update(dt, this.player.lapDistance(), playerTotal);
    }
    resolveCollisions(this.cars);

    // Line crossings: the player's lap distance wraps past the start line.
    this.checkLapCrossing(this.player, true);
    for (const rival of this.rivals) this.checkLapCrossing(rival, false);

    this.updatePositions();

    // Finish: the player completes the final lap.
    if (this.lapsCompletedBy(this.player) >= CONFIG.totalLaps && !this.finishTimes.has(this.player)) {
      this.finishTimes.set(this.player, this.raceTime);
      this.finishedCars.push(this.player);
      this.onPlayerFinish();
    }
    // Rivals keep racing until they finish, then coast to the results.
    for (const rival of this.rivals) {
      if (this.lapsCompletedBy(rival) >= CONFIG.totalLaps && !this.finishTimes.has(rival)) {
        this.finishTimes.set(rival, this.raceTime);
        this.finishedCars.push(rival);
      }
    }
    if (this.finishTimes.has(this.player) && this.finishedCars.length >= 4) {
      this.state = RaceState.FINISHED;
      this.stateTime = 0;
      this.onFinished();
    }
  }

  checkLapCrossing(car, isPlayer) {
    if (car._prevSample === undefined) {
      car._prevSample = car.sampleIndex;
      return;
    }
    const prev = car._prevSample;
    const now = car.sampleIndex;
    const count = this.track.count;
    car._prevSample = now;
    // Forward wrap: sample index jumps from the end of the loop to the start.
    if (!(prev > count * 0.75 && now < count * 0.25)) return;
    car.lineCrossings++;
    if (!isPlayer) return;
    const lapsDone = this.lapsCompletedBy(this.player);
    if (car.lineCrossings === 1) {
      // First crossing only starts lap 1: the clock for the lap starts here.
      this.lapStartTime = this.raceTime;
      return;
    }
    const lapTime = this.raceTime - this.lapStartTime;
    this.lapStartTime = this.raceTime;
    this.playerLapTimes.push(lapTime);
    this.lastLapTime = lapTime;
    if (this.bestLapTime === null || lapTime < this.bestLapTime) {
      this.bestLapTime = lapTime;
    }
    this.playerLap = Math.min(CONFIG.totalLaps, lapsDone + 1);
    if (lapsDone >= CONFIG.totalLaps) {
      // Finished: the announcement comes from the finish branch.
    } else if (lapsDone === CONFIG.totalLaps - 1) {
      this.announcement = 'FINAL LAP';
      this.announcementTimer = 2.0;
    } else {
      this.announcement = `LAP ${lapsDone + 1}`;
      this.announcementTimer = 1.4;
    }
  }

  updatePositions() {
    const ranked = [...this.cars].sort(
      (a, b) => this.totalProgressOf(b) - this.totalProgressOf(a),
    );
    this.positions = ranked.map((car, i) => ({
      position: i + 1,
      driver: car.driver,
      car,
      gapSeconds: 0,
    }));
    // Gaps in seconds behind the leader, from lap-distance differences.
    const leaderProgress = this.totalProgressOf(ranked[0]);
    const leaderSpeed = Math.max(60, ranked[0].speed);
    for (let i = 1; i < ranked.length; i++) {
      const gapPx = leaderProgress - this.totalProgressOf(ranked[i]);
      this.positions[i].gapSeconds = gapPx / leaderSpeed;
    }
  }

  playerPosition() {
    const entry = this.positions.find((p) => p.car === this.player);
    return entry ? entry.position : 8;
  }

  finalClassification() {
    const order = [...this.cars].sort((a, b) => {
      const fa = this.finishTimes.get(a);
      const fb = this.finishTimes.get(b);
      if (fa !== undefined && fb !== undefined) return fa - fb;
      if (fa !== undefined) return -1;
      if (fb !== undefined) return 1;
      return this.totalProgressOf(b) - this.totalProgressOf(a);
    });
    return order.map((car, i) => ({
      position: i + 1,
      driver: car.driver,
      time: this.finishTimes.get(car) ?? null,
      bestLap: car === this.player ? this.bestLapTime : null,
    }));
  }

  // Hooks the main loop wires to audio; no-ops until then.
  onLight() {}
  onGo() {}
  onPlayerFinish() {}
  onFinished() {}
}

export { formatTime };
