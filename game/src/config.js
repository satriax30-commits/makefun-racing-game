// Coral Coast Grand Prix — central tuning for the whole game.
// One place holds every number a designer would want to tweak: track size,
// car physics, race length, rubber-banding and the HUD palette.
export const CONFIG = {
  canvasWidth: 1280,
  canvasHeight: 720,
  totalLaps: 3,
  rivalCount: 7,
  fixedDt: 1 / 60,

  // The track is a closed Catmull-Rom loop through these control points.
  // Shape: long coastal straight along the bottom, a hairpin at the east
  // end, an S-section across the top, a tight hairpin at the west end.
  trackControlPoints: [
    [180, 600], [500, 612], [850, 606], [1100, 588],
    [1185, 500], [1150, 378], [1020, 298], [880, 332],
    [760, 258], [620, 302], [480, 258], [330, 300],
    [200, 382], [150, 482],
  ],
  trackSamplesPerSegment: 100,
  trackHalfWidth: 34,
  kerbWidth: 10,

  // Player car physics (pixels and seconds). The whole circuit is visible
  // at once, so speeds are tuned for ~18 s laps: fast enough to feel
  // quick, slow enough that each corner is a real braking decision.
  playerTopSpeed: 290,
  playerAcceleration: 250,
  playerBraking: 480,
  playerReverseSpeed: 80,
  playerDrag: 0.35,
  offTrackTopSpeed: 110,
  offTrackDrag: 1.6,
  steerRate: 2.9,
  driftSpeedThreshold: 165,
  boostSpeed: 380,
  boostDuration: 0.9,

  // Rubber-banding: rivals ease off when far ahead of the player and push
  // harder when far behind, so the field stays close for a whole race.
  rubberBandAheadDistance: 420,
  rubberBandBehindDistance: 420,
  rubberBandMaxSlow: 0.88,
  rubberBandMaxPush: 1.10,

  // Boost pads sit at these fractions of the lap (0..1 along the loop).
  boostPadFractions: [0.16, 0.55, 0.86],

  // Countdown lights: three reds, then green.
  lightIntervalSeconds: 0.75,

  // Deterministic seed used when no ?seed= is given.
  defaultSeed: 20261202,
};

// The eight-car field. The player is index 0; rivals 1..7 carry the names
// below. Colours and body styles are all different so every car reads
// apart by silhouette and colour at a glance. Each rival also has their
// own handling numbers, used by rivals.js: topSpeed is their flat-out
// speed in px/s, accel multiplies their launch, corner multiplies the
// speed they carry through a bend (above 1.0 = brakes later, keeps more
// speed in the hairpins), and grip multiplies their steering response
// (above 1.0 = grippiest through the S-section). The numbers stay close
// together — rubber-banding keeps the field bunched — but they are far
// enough apart that lap times genuinely differ between drivers.
export const DRIVERS = [
  { name: 'YOU',        colour: '#ff6b35', dark: '#c24a1d', style: 'coupe',   topSpeed: 290, accel: 1.00, corner: 1.00, grip: 1.00 },
  { name: 'MARA VOSS', colour: '#19b8c4', dark: '#0f7d86', style: 'open',    topSpeed: 287, accel: 0.96, corner: 1.07, grip: 1.05 },
  { name: 'KITO',      colour: '#f2c230', dark: '#b98f14', style: 'hatch',   topSpeed: 292, accel: 0.92, corner: 0.93, grip: 0.97 },
  { name: 'LENA',      colour: '#8a5cf6', dark: '#5f36b8', style: 'coupe',   topSpeed: 284, accel: 1.00, corner: 1.00, grip: 1.00 },
  { name: 'RAVI',      colour: '#3ddc5a', dark: '#22a03a', style: 'tourer',  topSpeed: 283, accel: 0.95, corner: 1.05, grip: 1.10 },
  { name: 'SOFIA',     colour: '#ff4d8d', dark: '#c22a63', style: 'hatch',   topSpeed: 281, accel: 0.94, corner: 0.99, grip: 1.00 },
  { name: 'TOM',       colour: '#2f6df6', dark: '#1d47ab', style: 'open',    topSpeed: 286, accel: 0.88, corner: 0.97, grip: 0.95 },
  { name: 'IRIS',      colour: '#f5f1e8', dark: '#b9b2a2', style: 'tourer',  topSpeed: 278, accel: 0.91, corner: 0.95, grip: 0.93 },
];

// Seeded PRNG (mulberry32): every random choice in the game flows from
// one seed, so a screenshot state replays byte-identically.
export function mulberry32(seed) {
  let a = seed >>> 0;
  return function nextRandom() {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
