// Player car — arcade physics with a drift that reads: hard steering at
// speed breaks the rear loose, the car slides, and the rear wheels leave
// tyre marks and smoke on the asphalt until grip comes back.
import { CONFIG } from './config.js';

export class PlayerCar {
  constructor(track, driver) {
    this.track = track;
    this.driver = driver;
    this.x = 0;
    this.y = 0;
    this.angle = 0;
    this.speed = 0;
    this.slip = 0;
    this.drifting = false;
    this.boostTimer = 0;
    this.sampleIndex = 0;
    this.offTrack = false;
    this.lineCrossings = 0;
    this.tyreMarks = [];
    this.smoke = [];
    this.distanceTravelled = 0;
  }

  placeOnGrid(slot, totalSlots) {
    // Grid slots sit behind the start line, two columns, player at the back.
    // The grid is staggered like a real one: the second car in each row
    // sits 22 px further back than its row-mate, so every slot has its own
    // place on the road — slot 7 is genuinely last, not tied with slot 6.
    const row = Math.floor(slot / 2);
    const col = slot % 2 === 0 ? -1 : 1;
    const back = 46 + row * 44 + (slot % 2) * 22;
    const p = this.track.pointAt(this.track.totalLength - back);
    const nx = -Math.sin(p.angle);
    const ny = Math.cos(p.angle);
    this.x = p.x + nx * col * 15;
    this.y = p.y + ny * col * 15;
    this.angle = p.angle;
    this.speed = 0;
    this.slip = 0;
    this.sampleIndex = p.index;
    this.distanceTravelled = 0;
  }

  resetToTrack() {
    const p = this.track.pointAt(this.track.distanceAt(this.sampleIndex));
    this.x = p.x;
    this.y = p.y;
    this.angle = p.angle;
    this.speed = 0;
    this.slip = 0;
  }

  update(input, dt) {
    const cfg = CONFIG;
    const throttle = input.up ? 1 : 0;
    const braking = input.down ? 1 : 0;
    // Steering: keys are binary, but the autopilot drives with a smooth
    // analogue value, the same proportional steering the rivals use.
    const steer = input.steerAnalog !== undefined
      ? input.steerAnalog
      : (input.left ? -1 : 0) + (input.right ? 1 : 0);

    if (this.boostTimer > 0) this.boostTimer -= dt;

    // Longitudinal: accelerate, brake, reverse, drag.
    if (throttle) this.speed += cfg.playerAcceleration * dt;
    if (braking) {
      if (this.speed > 20) this.speed -= cfg.playerBraking * dt;
      else this.speed -= cfg.playerAcceleration * 0.55 * dt;
    }
    this.speed -= this.speed * cfg.playerDrag * dt;
    if (!throttle && !braking) this.speed -= this.speed * 0.55 * dt;
    if (this.speed < -cfg.playerReverseSpeed) this.speed = -cfg.playerReverseSpeed;

    // Off-track: gravel and grass cap the speed hard.
    const near = this.track.nearestSample(this.x, this.y, this.sampleIndex);
    this.sampleIndex = near.index;
    this.offTrack = near.distance > cfg.trackHalfWidth;
    // Lost far off the circuit: put the car back on the asphalt with a
    // speed penalty, so a missed corner never strands the race.
    if (near.distance > 200) {
      this.resetToTrack();
      this.speed *= 0.4;
      this.offTrack = false;
      return;
    }
    const topSpeed = this.boostTimer > 0
      ? cfg.boostSpeed
      : this.offTrack
        ? cfg.offTrackTopSpeed
        : cfg.playerTopSpeed;
    if (this.offTrack) this.speed -= this.speed * cfg.offTrackDrag * dt;
    if (this.speed > topSpeed) this.speed = topSpeed;

    // Steering: sharper at low speed, and reversed when reversing.
    const speedFactor = Math.min(1, Math.abs(this.speed) / 210);
    const direction = this.speed >= 0 ? 1 : -1;
    this.angle += steer * cfg.steerRate * speedFactor * direction * dt;

    // Drift: hard steering at speed breaks traction. Slip is the lateral
    // velocity; grip pulls it back to zero unless the drift holds.
    const wantDrift = steer !== 0 && Math.abs(this.speed) > cfg.driftSpeedThreshold;
    this.drifting = wantDrift;
    const grip = wantDrift ? 2.2 : 9.0;
    const targetSlip = wantDrift ? steer * 95 : 0;
    this.slip += (targetSlip - this.slip) * Math.min(1, grip * dt);

    // Integrate: forward speed along the nose plus the lateral slide.
    const fx = Math.cos(this.angle);
    const fy = Math.sin(this.angle);
    const px = -fy;
    const py = fx;
    const vx = fx * this.speed + px * this.slip;
    const vy = fy * this.speed + py * this.slip;
    this.x += vx * dt;
    this.y += vy * dt;
    this.distanceTravelled += Math.abs(this.speed) * dt;

    // Boost pads: crossing one fires a short burst of extra top speed.
    for (const pad of this.track.boostPads) {
      const dx = this.x - pad.x;
      const dy = this.y - pad.y;
      if (dx * dx + dy * dy < 42 * 42 && this.boostTimer <= 0) {
        this.boostTimer = cfg.boostDuration;
        this.speed = Math.max(this.speed, cfg.playerTopSpeed * 0.92);
      }
    }

    this.leaveTyreMarks(dt);
    this.updateSmoke(dt);
  }

  leaveTyreMarks(dt) {
    if (!this.drifting || Math.abs(this.speed) < 150) return;
    const fx = Math.cos(this.angle);
    const fy = Math.sin(this.angle);
    const px = -fy;
    const py = fx;
    for (const side of [-1, 1]) {
      const wx = this.x - fx * 13 + px * side * 8;
      const wy = this.y - fy * 13 + py * side * 8;
      this.tyreMarks.push({ x: wx, y: wy, life: 1 });
      if (this.tyreMarks.length > 420) this.tyreMarks.shift();
    }
    // Smoke puffs from the rear wheels while drifting.
    this.smoke.push({
      x: this.x - fx * 14,
      y: this.y - fy * 14,
      vx: -fx * 20,
      vy: -fy * 20,
      life: 1,
      size: 7,
    });
    if (this.smoke.length > 60) this.smoke.shift();
  }

  updateSmoke(dt) {
    for (const mark of this.tyreMarks) mark.life -= dt * 0.12;
    this.tyreMarks = this.tyreMarks.filter((m) => m.life > 0);
    for (const puff of this.smoke) {
      puff.x += puff.vx * dt;
      puff.y += puff.vy * dt;
      puff.life -= dt * 1.4;
      puff.size += 14 * dt;
    }
    this.smoke = this.smoke.filter((p) => p.life > 0);
  }

  // Progress along the lap in pixels (0..totalLength), for positions.
  lapDistance() {
    return this.track.distanceAt(this.sampleIndex);
  }

  speedKmh() {
    return Math.round(Math.abs(this.speed) * 0.95);
  }
}
