// Coral Coast Circuit — the track itself: a closed Catmull-Rom loop, sampled
// into a dense centreline with cumulative lengths, so progress, lap timing,
// off-track checks and AI steering all reduce to "which sample am I near".
import { CONFIG } from './config.js';

function catmullRom(p0, p1, p2, p3, t) {
  const t2 = t * t;
  const t3 = t2 * t;
  const x =
    0.5 *
    (2 * p1[0] +
      (-p0[0] + p2[0]) * t +
      (2 * p0[0] - 5 * p1[0] + 4 * p2[0] - p3[0]) * t2 +
      (-p0[0] + 3 * p1[0] - 3 * p2[0] + p3[0]) * t3);
  const y =
    0.5 *
    (2 * p1[1] +
      (-p0[1] + p2[1]) * t +
      (2 * p0[1] - 5 * p1[1] + 4 * p2[1] - p3[1]) * t2 +
      (-p0[1] + 3 * p1[1] - 3 * p2[1] + p3[1]) * t3);
  return [x, y];
}

function buildCentreline() {
  const pts = CONFIG.trackControlPoints;
  const per = CONFIG.trackSamplesPerSegment;
  const raw = [];
  const n = pts.length;
  for (let i = 0; i < n; i++) {
    const p0 = pts[(i - 1 + n) % n];
    const p1 = pts[i];
    const p2 = pts[(i + 1) % n];
    const p3 = pts[(i + 2) % n];
    for (let k = 0; k < per; k++) {
      raw.push(catmullRom(p0, p1, p2, p3, k / per));
    }
  }
  // Rotate the samples so sample 0 sits exactly on the start/finish line:
  // the first control point is the start of the main straight.
  const start = pts[0];
  let best = 0;
  let bestDist = Infinity;
  for (let i = 0; i < raw.length; i++) {
    const dx = raw[i][0] - start[0];
    const dy = raw[i][1] - start[1];
    const d = dx * dx + dy * dy;
    if (d < bestDist) {
      bestDist = d;
      best = i;
    }
  }
  const samples = raw.slice(best).concat(raw.slice(0, best));
  const cumulative = [0];
  for (let i = 1; i <= samples.length; i++) {
    const a = samples[i - 1];
    const b = samples[i % samples.length];
    cumulative.push(cumulative[i - 1] + Math.hypot(b[0] - a[0], b[1] - a[1]));
  }
  return { samples, cumulative, totalLength: cumulative[samples.length] };
}

export class Track {
  constructor() {
    const { samples, cumulative, totalLength } = buildCentreline();
    this.samples = samples;
    this.cumulative = cumulative;
    this.totalLength = totalLength;
    this.count = samples.length;
    this.halfWidth = CONFIG.trackHalfWidth;
    // Boost pads: sample indices at the configured lap fractions.
    this.boostPads = CONFIG.boostPadFractions.map((f) => {
      const target = f * totalLength;
      let idx = 0;
      while (idx < this.count - 1 && cumulative[idx + 1] < target) idx++;
      return { sampleIndex: idx, x: samples[idx][0], y: samples[idx][1] };
    });
    // Start line: sample 0, facing along the straight.
    this.startX = samples[0][0];
    this.startY = samples[0][1];
    const next = samples[4];
    this.startAngle = Math.atan2(next[1] - samples[0][1], next[0] - samples[0][0]);
  }

  // Distance along the lap (0..totalLength) of a sample index.
  distanceAt(index) {
    return this.cumulative[((index % this.count) + this.count) % this.count];
  }

  // Centreline point + tangent angle at a lap distance.
  pointAt(distance) {
    const d = ((distance % this.totalLength) + this.totalLength) % this.totalLength;
    let lo = 0;
    let hi = this.count;
    while (lo < hi) {
      const mid = (lo + hi) >> 1;
      if (this.cumulative[mid] < d) lo = mid + 1;
      else hi = mid;
    }
    const i = Math.max(0, lo - 1);
    const j = (i + 1) % this.count;
    const segLen = this.cumulative[i + 1] - this.cumulative[i] || 1;
    const t = (d - this.cumulative[i]) / segLen;
    const a = this.samples[i];
    const b = this.samples[j];
    return {
      x: a[0] + (b[0] - a[0]) * t,
      y: a[1] + (b[1] - a[1]) * t,
      angle: Math.atan2(b[1] - a[1], b[0] - a[0]),
      index: i,
    };
  }

  // Nearest centreline sample to (x, y), searching a window around a hint
  // index (cars move little per frame, so the window is always enough).
  nearestSample(x, y, hintIndex) {
    const window = 48;
    let best = hintIndex;
    let bestDist = Infinity;
    for (let k = -window; k <= window; k++) {
      const i = ((hintIndex + k) % this.count + this.count) % this.count;
      const s = this.samples[i];
      const dx = s[0] - x;
      const dy = s[1] - y;
      const d = dx * dx + dy * dy;
      if (d < bestDist) {
        bestDist = d;
        best = i;
      }
    }
    return { index: best, distance: Math.sqrt(bestDist) };
  }

  // Full scan (used once at spawn); afterwards nearestSample with a hint.
  nearestSampleFull(x, y) {
    let best = 0;
    let bestDist = Infinity;
    for (let i = 0; i < this.count; i++) {
      const s = this.samples[i];
      const dx = s[0] - x;
      const dy = s[1] - y;
      const d = dx * dx + dy * dy;
      if (d < bestDist) {
        bestDist = d;
        best = i;
      }
    }
    return { index: best, distance: Math.sqrt(bestDist) };
  }

  // How sharply the track bends ahead of a sample: the angle change over
  // the next stretch. The AI brakes on this; the player feels it too.
  curvatureAhead(index, aheadSamples) {
    const a = this.samples[index];
    const b = this.samples[(index + aheadSamples) % this.count];
    const c = this.samples[(index + aheadSamples * 2) % this.count];
    const ang1 = Math.atan2(b[1] - a[1], b[0] - a[0]);
    const ang2 = Math.atan2(c[1] - b[1], c[0] - b[0]);
    let diff = ang2 - ang1;
    while (diff > Math.PI) diff -= Math.PI * 2;
    while (diff < -Math.PI) diff += Math.PI * 2;
    return Math.abs(diff);
  }

  isOffTrack(x, y, hintIndex) {
    return this.nearestSample(x, y, hintIndex).distance > this.halfWidth;
  }
}
