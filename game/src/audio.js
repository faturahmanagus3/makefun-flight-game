// Compact WebAudio: engine hum follows throttle, plus chime / jingle / thud. All guarded.
export class GameAudio {
  constructor() { this.ctx = null; this.osc = null; this.gain = null; }
  ensure() {
    if (this.ctx) { if (this.ctx.state === 'suspended') this.ctx.resume().catch(() => {}); return; }
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      this.ctx = new AC();
      this.osc = this.ctx.createOscillator(); this.gain = this.ctx.createGain();
      this.osc.type = 'sawtooth'; this.osc.frequency.value = 55; this.gain.gain.value = 0;
      const filter = this.ctx.createBiquadFilter(); filter.type = 'lowpass'; filter.frequency.value = 420;
      this.osc.connect(filter); filter.connect(this.gain); this.gain.connect(this.ctx.destination);
      this.osc.start();
    } catch { this.ctx = null; }
  }
  setEngine(throttle, airborne) {
    if (!this.ctx || !this.osc) return;
    try {
      const t = this.ctx.currentTime;
      this.osc.frequency.setTargetAtTime(48 + throttle * 95 + (airborne ? 12 : 0), t, 0.08);
      this.gain.gain.setTargetAtTime(0.015 + throttle * 0.05, t, 0.1);
    } catch {}
  }
  tone(freq, dur, delay = 0, type = 'sine', vol = 0.12) {
    if (!this.ctx) return;
    try {
      const t0 = this.ctx.currentTime + delay;
      const o = this.ctx.createOscillator(), g = this.ctx.createGain();
      o.type = type; o.frequency.value = freq;
      g.gain.setValueAtTime(vol, t0); g.gain.exponentialRampToValueAtTime(0.001, t0 + dur);
      o.connect(g); g.connect(this.ctx.destination); o.start(t0); o.stop(t0 + dur + 0.02);
    } catch {}
  }
  ring() { this.tone(880, 0.18); this.tone(1318, 0.28, 0.09); }
  success() { [523, 659, 784, 1046].forEach((f, i) => this.tone(f, 0.3, i * 0.12, 'triangle', 0.14)); }
  crash() { this.tone(82, 0.5, 0, 'square', 0.2); this.tone(48, 0.7, 0.05, 'sine', 0.22); }
  mute() { if (this.gain) try { this.gain.gain.value = 0; } catch {} }
}
