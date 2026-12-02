// Main — wires the game together: creates the track, the race, the
// renderer and the audio, runs the fixed-timestep loop, and handles the
// menu / pause / restart keys. ?shot= states render one deterministic
// frame and stop, for screenshots.
import { CONFIG } from './config.js';
import { Track } from './track.js';
import { Race, RaceState } from './race.js';
import { Input } from './input.js';
import { Renderer } from './render.js';
import { RaceAudio } from './audio.js';
import { applyShot } from './shots.js';

const params = new URLSearchParams(window.location.search);
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const seed = Number.isFinite(seedParam) ? seedParam : CONFIG.defaultSeed;
const shot = params.get('shot');
// ?autopilot=1 lets the game drive itself in live mode (attract/demo
// play): the same seeded autopilot the screenshot states use.
const autopilotLive = params.get('autopilot') === '1';

const canvas = document.getElementById('game');
canvas.width = CONFIG.canvasWidth;
canvas.height = CONFIG.canvasHeight;

const track = new Track();
const race = new Race(track, seed);
const input = new Input(canvas);
const renderer = new Renderer(canvas, track);
const audio = new RaceAudio();

input.onFirstGesture = () => {
  audio.start();
  audio.resume();
};

// Debug handle for automated play-tests (read-only state inspection).
window.__race = race;
window.__track = track;

// Countdown beeps and the finish fanfare, wired through the race hooks.
race.onLight = () => audio.lightBeep();
race.onGo = () => audio.goBeep();
race.onPlayerFinish = () => audio.finishFanfare();
race.onFinished = () => audio.setDrift(false);

let paused = false;

function step(dt) {
  if (race.state === RaceState.MENU) {
    if (input.wasPressed('enter') || input.clickedAnywhere()) {
      audio.start();
      audio.resume();
      race.startCountdown();
    }
    return;
  }
  if (input.wasPressed('p') || input.wasPressed('escape')) {
    paused = !paused;
  }
  if (input.wasPressed('r')) {
    paused = false;
    restartRace();
    return;
  }
  if (paused) return;
  if (race.state === RaceState.FINISHED) {
    if (input.wasPressed('enter') || input.clickedAnywhere()) restartRace();
    return;
  }
  race.update(dt, input, autopilotLive);
  audio.setEngine(race.player.speedKmh(), race.state === RaceState.RACING);
  audio.setDrift(race.player.drifting && race.state === RaceState.RACING);
}

function restartRace() {
  const fresh = new Race(track, seed);
  fresh.onLight = race.onLight;
  fresh.onGo = race.onGo;
  fresh.onPlayerFinish = race.onPlayerFinish;
  fresh.onFinished = race.onFinished;
  // Swap the live race object in place so the renderer keeps its reference.
  Object.keys(race).forEach((k) => delete race[k]);
  Object.assign(race, fresh);
  race.startCountdown();
}

let lastTime = performance.now();
let accumulator = 0;

function frame(now) {
  const elapsed = Math.min(0.1, (now - lastTime) / 1000);
  lastTime = now;
  accumulator += elapsed;
  while (accumulator >= CONFIG.fixedDt) {
    step(CONFIG.fixedDt);
    accumulator -= CONFIG.fixedDt;
  }
  renderer.drawScene(race);
  if (paused && race.state === RaceState.RACING) {
    const ctx = canvas.getContext('2d');
    ctx.save();
    ctx.fillStyle = 'rgba(8, 14, 18, 0.55)';
    ctx.fillRect(0, 0, CONFIG.canvasWidth, CONFIG.canvasHeight);
    ctx.fillStyle = '#f5f1e8';
    ctx.font = 'bold 48px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('PAUSED', CONFIG.canvasWidth / 2, CONFIG.canvasHeight / 2);
    ctx.font = '20px system-ui, sans-serif';
    ctx.fillText('P to resume · R to restart', CONFIG.canvasWidth / 2, CONFIG.canvasHeight / 2 + 44);
    ctx.restore();
  }
  requestAnimationFrame(frame);
}

if (shot) {
  // Screenshot mode: build the state deterministically, draw one frame,
  // and stop. The page signals readiness for the screenshot tool.
  const applied = applyShot(race, input, shot);
  renderer.drawScene(race);
  document.title = `Coral Coast GP — shot ${applied ?? shot}`;
  window.__shotReady = true;
} else {
  requestAnimationFrame(frame);
}
