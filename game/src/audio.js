// Tiny WebAudio synth: no audio files, every sound is an oscillator envelope.
export class SoundBank {
  constructor() { this.ctx = null; this.muted = false; }
  wake() {
    if (!this.ctx) {
      try { this.ctx = new (window.AudioContext || window.webkitAudioContext)(); } catch { this.ctx = null; }
    }
    if (this.ctx && this.ctx.state === 'suspended') this.ctx.resume();
  }
  tone(freq, seconds, type = 'sine', gain = 0.08, slideTo = null, delay = 0) {
    if (!this.ctx || this.muted) return;
    const t0 = this.ctx.currentTime + delay;
    const osc = this.ctx.createOscillator();
    const amp = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t0);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, t0 + seconds);
    amp.gain.setValueAtTime(gain, t0);
    amp.gain.exponentialRampToValueAtTime(0.0001, t0 + seconds);
    osc.connect(amp).connect(this.ctx.destination);
    osc.start(t0);
    osc.stop(t0 + seconds + 0.02);
  }
  step() { this.tone(190 + Math.random() * 40, 0.05, 'triangle', 0.025); }
  bump() { this.tone(90, 0.09, 'square', 0.04, 60); }
  shard() { this.tone(880, 0.16, 'sine', 0.09); this.tone(1318, 0.22, 'sine', 0.08, null, 0.07); }
  flask() { this.tone(520, 0.14, 'sine', 0.07, 780); }
  gate() { [392, 523, 659, 784].forEach((f, i) => this.tone(f, 0.3, 'triangle', 0.09, null, i * 0.09)); }
  caught() { this.tone(320, 0.5, 'sawtooth', 0.08, 70); }
  clear() { [523, 659, 784, 1046].forEach((f, i) => this.tone(f, 0.34, 'triangle', 0.1, null, i * 0.11)); }
  dark() { this.tone(220, 0.9, 'sine', 0.09, 55); }
  compass() { this.tone(1174, 0.25, 'sine', 0.06, 1568); }
  chalk() { this.tone(1400, 0.05, 'square', 0.02, 900); }
}
