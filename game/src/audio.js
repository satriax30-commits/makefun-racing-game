// Audio — every sound is synthesised in code with WebAudio: no audio
// files, no network. Engine hum follows speed, drifting scrapes, the
// start lights beep, and the finish plays a short fanfare.
export class RaceAudio {
  constructor() {
    this.ctx = null;
    this.engineOsc = null;
    this.engineOsc2 = null;
    this.engineGain = null;
    this.noiseGain = null;
    this.muted = false;
    this.started = false;
  }

  // Created on the first key press or click: browsers require a gesture.
  start() {
    if (this.started) return;
    this.started = true;
    try {
      const Ctx = window.AudioContext || window.webkitAudioContext;
      this.ctx = new Ctx();
      this.engineGain = this.ctx.createGain();
      this.engineGain.gain.value = 0;
      this.engineGain.connect(this.ctx.destination);
      this.engineOsc = this.ctx.createOscillator();
      this.engineOsc.type = 'sawtooth';
      this.engineOsc.frequency.value = 55;
      this.engineOsc.connect(this.engineGain);
      this.engineOsc.start();
      this.engineOsc2 = this.ctx.createOscillator();
      this.engineOsc2.type = 'square';
      this.engineOsc2.frequency.value = 28;
      const gain2 = this.ctx.createGain();
      gain2.gain.value = 0.5;
      this.engineOsc2.connect(gain2);
      gain2.connect(this.engineGain);
      this.engineOsc2.start();
      // Looping noise buffer for the drift scrape.
      const len = this.ctx.sampleRate * 1;
      const buffer = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
      const data = buffer.getChannelData(0);
      let seed = 1234567;
      for (let i = 0; i < len; i++) {
        seed = (seed * 1103515245 + 12345) & 0x7fffffff;
        data[i] = (seed / 0x7fffffff) * 2 - 1;
      }
      const noise = this.ctx.createBufferSource();
      noise.buffer = buffer;
      noise.loop = true;
      const filter = this.ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.value = 900;
      filter.Q.value = 0.8;
      this.noiseGain = this.ctx.createGain();
      this.noiseGain.gain.value = 0;
      noise.connect(filter);
      filter.connect(this.noiseGain);
      this.noiseGain.connect(this.ctx.destination);
      noise.start();
    } catch (err) {
      this.ctx = null;
    }
  }

  resume() {
    if (this.ctx && this.ctx.state === 'suspended') this.ctx.resume();
  }

  // Engine pitch and volume follow speed; called every frame while racing.
  setEngine(speedKmh, racing) {
    if (!this.ctx || this.muted) return;
    const t = this.ctx.currentTime;
    const rpm = 55 + speedKmh * 0.55;
    this.engineOsc.frequency.setTargetAtTime(rpm, t, 0.05);
    this.engineOsc2.frequency.setTargetAtTime(rpm * 0.5 + 3, t, 0.05);
    this.engineGain.gain.setTargetAtTime(racing ? 0.05 + speedKmh * 0.00012 : 0.0, t, 0.1);
  }

  setDrift(drifting) {
    if (!this.ctx || this.muted) return;
    this.noiseGain.gain.setTargetAtTime(drifting ? 0.09 : 0.0, this.ctx.currentTime, 0.06);
  }

  beep(frequency, durationSeconds, volume) {
    if (!this.ctx || this.muted) return;
    const t = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.value = frequency;
    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(volume, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + durationSeconds);
    osc.connect(gain);
    gain.connect(this.ctx.destination);
    osc.start(t);
    osc.stop(t + durationSeconds + 0.02);
  }

  lightBeep() {
    this.beep(880, 0.16, 0.22);
  }

  goBeep() {
    this.beep(1320, 0.5, 0.28);
  }

  finishFanfare() {
    if (!this.ctx || this.muted) return;
    const notes = [523, 659, 784, 1047];
    notes.forEach((freq, i) => {
      setTimeout(() => this.beep(freq, 0.35, 0.22), i * 140);
    });
  }
}
