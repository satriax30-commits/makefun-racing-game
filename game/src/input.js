// Input — keyboard (arrows / WASD) plus mouse clicks on canvas buttons.
// The game never reads the network and never needs a pointer lock: menus
// are plain click zones on the canvas, racing is pure keyboard.
import { CONFIG } from './config.js';

export class Input {
  constructor(canvas) {
    this.canvas = canvas;
    this.up = false;
    this.down = false;
    this.left = false;
    this.right = false;
    this.pressedKeys = new Set();
    this.clickQueue = [];
    this.onFirstGesture = null;
    this.anyKey = false;

    window.addEventListener('keydown', (event) => {
      if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', ' '].includes(event.key)) {
        event.preventDefault();
      }
      this.pressedKeys.add(event.key.toLowerCase());
      this.anyKey = true;
      this.updateHeld();
      this.noteGesture();
    });
    window.addEventListener('keyup', (event) => {
      this.pressedKeys.delete(event.key.toLowerCase());
      this.updateHeld();
    });
    canvas.addEventListener('mousedown', (event) => {
      const rect = canvas.getBoundingClientRect();
      const scaleX = canvas.width / rect.width;
      const scaleY = canvas.height / rect.height;
      this.clickQueue.push({
        x: (event.clientX - rect.left) * scaleX,
        y: (event.clientY - rect.top) * scaleY,
      });
      this.noteGesture();
    });
    window.addEventListener('blur', () => {
      this.pressedKeys.clear();
      this.updateHeld();
    });
  }

  noteGesture() {
    if (this.onFirstGesture) {
      const cb = this.onFirstGesture;
      this.onFirstGesture = null;
      cb();
    }
  }

  updateHeld() {
    const k = this.pressedKeys;
    this.up = k.has('arrowup') || k.has('w');
    this.down = k.has('arrowdown') || k.has('s');
    this.left = k.has('arrowleft') || k.has('a');
    this.right = k.has('arrowright') || k.has('d');
  }

  // One-shot key: true once per physical press.
  wasPressed(key) {
    const lower = key.toLowerCase();
    if (this.pressedKeys.has(lower)) {
      this.pressedKeys.delete(lower);
      this.updateHeld();
      return true;
    }
    return false;
  }

  // One-shot click inside a rectangle; consumed on first match.
  clickedIn(x, y, w, h) {
    for (let i = 0; i < this.clickQueue.length; i++) {
      const c = this.clickQueue[i];
      if (c.x >= x && c.x <= x + w && c.y >= y && c.y <= y + h) {
        this.clickQueue.splice(i, 1);
        return true;
      }
    }
    return false;
  }

  // Any click anywhere (used for "click to start").
  clickedAnywhere() {
    if (this.clickQueue.length > 0) {
      this.clickQueue.length = 0;
      return true;
    }
    return false;
  }

  // Autopilot input for deterministic screenshot states: the player car is
  // driven by the same racing-line logic as the rivals, including braking
  // for the bend ahead, so it fights mid-pack instead of trailing.
  autopilotFor(player, track) {
    const lookahead = 55 + Math.abs(player.speed) * 0.16;
    const target = track.pointAt(player.lapDistance() + lookahead);
    const desired = Math.atan2(target.y - player.y, target.x - player.x);
    let diff = desired - player.angle;
    while (diff > Math.PI) diff -= Math.PI * 2;
    while (diff < -Math.PI) diff += Math.PI * 2;
    const bend = track.curvatureAhead(player.sampleIndex, 26);
    const bendSpeed = Math.max(110, CONFIG.playerTopSpeed - bend * 330);
    const tooFast = Math.abs(player.speed) > bendSpeed;
    return {
      up: !tooFast,
      down: tooFast,
      left: false,
      right: false,
      steerAnalog: Math.max(-1, Math.min(1, diff * 2.4)),
    };
  }
}
