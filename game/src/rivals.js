// Rival cars — seven AI drivers who follow the racing line, brake for
// corners, and rubber-band around the player so the field stays close for
// a whole race. Each driver uses their own handling numbers from
// config.js (topSpeed, accel, corner, grip), so they genuinely drive
// differently: Kito is fastest on the straight but gives it back in the
// corners, Mara brakes latest into the hairpins, Ravi is grippiest
// through the S-section. Collisions are gentle bumps: cars push apart,
// nobody spins.
import { CONFIG } from './config.js';

function wrapAngle(a) {
  while (a > Math.PI) a -= Math.PI * 2;
  while (a < -Math.PI) a += Math.PI * 2;
  return a;
}

export class RivalCar {
  constructor(track, driver, random) {
    this.track = track;
    this.driver = driver;
    // Each rival picks its own line through the corners: a fixed lateral
    // offset from the centreline, drawn from the seeded PRNG.
    this.lateralOffset = (random() - 0.5) * 30;
    this.x = 0;
    this.y = 0;
    this.angle = 0;
    this.speed = 0;
    this.sampleIndex = 0;
    this.distanceTravelled = 0;
    this.lineCrossings = 0;
    this.boostTimer = 0;
  }

  placeOnGrid(slot) {
    // Staggered like a real grid: the second car in each row sits 22 px
    // further back than its row-mate, so every slot has its own place on
    // the road — slot 7 is genuinely last, not tied with slot 6.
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
    this.sampleIndex = p.index;
    this.distanceTravelled = 0;
  }

  // One AI step: steer at a lookahead point on the racing line, brake for
  // the bend ahead, and rubber-band against the player's progress. The
  // driver's own handling numbers set the pace: topSpeed caps the
  // straight, corner scales the speed carried through the bend ahead
  // (Mara's 1.07 keeps more speed in the hairpins than Kito's 0.93),
  // accel scales the launch, grip scales the steering response.
  update(dt, playerLapDistance, playerTotalProgress) {
    const cfg = CONFIG;
    const d = this.driver;
    const myProgress = this.totalProgress();
    const gap = playerTotalProgress - myProgress;

    // Rubber-band: ease off when far ahead, push when far behind.
    let band = 1;
    if (gap < -cfg.rubberBandAheadDistance) band = cfg.rubberBandMaxSlow;
    else if (gap < 0) band = 1 - (1 - cfg.rubberBandMaxSlow) * (-gap / cfg.rubberBandAheadDistance);
    else if (gap > cfg.rubberBandBehindDistance) band = cfg.rubberBandMaxPush;
    else if (gap > 0) band = 1 + (cfg.rubberBandMaxPush - 1) * (gap / cfg.rubberBandBehindDistance);

    // Target speed: this driver's straight-line top speed, cut down by
    // the bend ahead according to their own cornering number.
    const bend = this.track.curvatureAhead(this.sampleIndex, 26);
    const cornerTop = Math.max(110, (cfg.playerTopSpeed - bend * 330) * d.corner);
    const targetSpeed = Math.min(d.topSpeed * band, cornerTop);

    // Steer toward a lookahead point on the racing line.
    const lookahead = 55 + Math.abs(this.speed) * 0.16;
    const target = this.track.pointAt(this.lapDistance() + lookahead);
    const nx = -Math.sin(target.angle);
    const ny = Math.cos(target.angle);
    const tx = target.x + nx * this.lateralOffset;
    const ty = target.y + ny * this.lateralOffset;
    const desired = Math.atan2(ty - this.y, tx - this.x);
    const steer = Math.max(-1, Math.min(1, wrapAngle(desired - this.angle) * 2.4));
    const speedFactor = Math.min(1, Math.abs(this.speed) / 200);
    this.angle += steer * 3.1 * d.grip * speedFactor * dt;

    if (this.speed < targetSpeed) this.speed += cfg.playerAcceleration * 0.92 * d.accel * dt;
    else this.speed -= cfg.playerBraking * 0.8 * dt;
    this.speed -= this.speed * cfg.playerDrag * dt;
    if (this.speed < 0) this.speed = 0;

    const fx = Math.cos(this.angle);
    const fy = Math.sin(this.angle);
    this.x += fx * this.speed * dt;
    this.y += fy * this.speed * dt;
    this.distanceTravelled += this.speed * dt;

    const near = this.track.nearestSample(this.x, this.y, this.sampleIndex);
    this.sampleIndex = near.index;

    // Rivals use the same boost pads as the player.
    for (const pad of this.track.boostPads) {
      const dx = this.x - pad.x;
      const dy = this.y - pad.y;
      if (dx * dx + dy * dy < 42 * 42 && this.boostTimer <= 0) {
        this.boostTimer = cfg.boostDuration;
        this.speed = Math.max(this.speed, cfg.playerTopSpeed * 0.9);
      }
    }
    if (this.boostTimer > 0) this.boostTimer -= dt;
  }

  lapDistance() {
    return this.track.distanceAt(this.sampleIndex);
  }

  // Total race progress in pixels (line crossings counted by the race).
  totalProgress() {
    return (
      this.lineCrossings * this.track.totalLength +
      this.lapDistance() -
      this.track.totalLength
    );
  }

  speedKmh() {
    return Math.round(Math.abs(this.speed) * 0.95);
  }
}

// Gentle bumper-car collisions: overlapping cars push apart along the line
// between them and trade a little speed. No spins, no frustration.
export function resolveCollisions(cars) {
  for (let i = 0; i < cars.length; i++) {
    for (let j = i + 1; j < cars.length; j++) {
      const a = cars[i];
      const b = cars[j];
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const dist = Math.hypot(dx, dy);
      const minDist = 30;
      if (dist > 0.01 && dist < minDist) {
        const push = (minDist - dist) / 2;
        const nx = dx / dist;
        const ny = dy / dist;
        a.x -= nx * push;
        a.y -= ny * push;
        b.x += nx * push;
        b.y += ny * push;
        const avg = (a.speed + b.speed) / 2;
        a.speed = avg * 0.985;
        b.speed = avg * 0.985;
      }
    }
  }
}
