/** All sounds are synthesised (no audio files). */
export class Sfx {
  private ctx: AudioContext | null = null;
  private master!: GainNode;
  private engGain!: GainNode;
  private eng1!: OscillatorNode;
  private eng2!: OscillatorNode;
  private engFilter!: BiquadFilterNode;
  private g2!: GainNode;
  private shaper!: WaveShaperNode;
  private lfo!: OscillatorNode;
  private amDepth!: GainNode;
  private vibDepth!: GainNode;
  private skidGain!: GainNode;
  private noise!: AudioBuffer;
  muted = false;

  /** Must be called from a user gesture. */
  unlock() {
    if (this.ctx) { if (this.ctx.state === 'suspended') void this.ctx.resume(); return; }
    const ctx = new AudioContext();
    this.ctx = ctx;
    this.master = ctx.createGain();
    this.master.gain.value = this.muted ? 0 : 0.5;
    this.master.connect(ctx.destination);

    this.noise = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
    const d = this.noise.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;

    this.engFilter = ctx.createBiquadFilter();
    this.engFilter.type = 'lowpass';
    this.engFilter.frequency.value = 600;
    this.shaper = ctx.createWaveShaper();
    this.engGain = ctx.createGain();
    this.engGain.gain.value = 0;
    this.eng1 = ctx.createOscillator();
    this.eng2 = ctx.createOscillator();
    this.g2 = ctx.createGain();
    this.eng1.connect(this.shaper); this.eng2.connect(this.g2); this.g2.connect(this.shaper);
    this.shaper.connect(this.engFilter);
    this.engFilter.connect(this.engGain); this.engGain.connect(this.master);
    // one LFO: amplitude wobble (truck's lumpy growl) and pitch vibrato (electric's warble)
    this.lfo = ctx.createOscillator(); this.lfo.type = 'sine';
    this.amDepth = ctx.createGain(); this.amDepth.gain.value = 0;
    this.vibDepth = ctx.createGain(); this.vibDepth.gain.value = 0;
    this.lfo.connect(this.amDepth); this.amDepth.connect(this.engGain.gain);
    this.lfo.connect(this.vibDepth); this.vibDepth.connect(this.eng1.frequency);
    this.eng1.start(); this.eng2.start(); this.lfo.start();
    this.applyVoice();

    const skid = ctx.createBufferSource(); skid.buffer = this.noise; skid.loop = true;
    const bp = ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 1400; bp.Q.value = 1.2;
    this.skidGain = ctx.createGain(); this.skidGain.gain.value = 0;
    skid.connect(bp); bp.connect(this.skidGain); this.skidGain.connect(this.master);
    skid.start();
  }

  /** a small two-stroke: a buzzy saw with a square an octave down, lightly overdriven */
  private applyVoice() {
    this.eng1.type = 'sawtooth'; this.eng2.type = 'square'; this.g2.gain.value = 0.4;
    const n = 1024, c = new Float32Array(n);
    for (let i = 0; i < n; i++) { const x = (i / (n - 1)) * 2 - 1; c[i] = Math.tanh(x * 1.8) / Math.tanh(1.8); }
    this.shaper.curve = c;
  }

  setMuted(m: boolean) {
    this.muted = m;
    if (this.ctx) this.master.gain.setTargetAtTime(m ? 0 : 0.5, this.ctx.currentTime, 0.02);
  }

  /** speed 0..~35, throttle 0..1, slip 0..1, onDirt for gravel crunch */
  engine(on: boolean, speed: number, throttle: number, slip: number, boost: boolean) {
    if (!this.ctx) return;
    if (!on) this.amDepth.gain.setTargetAtTime(0, this.ctx.currentTime, 0.05);
    const t = this.ctx.currentTime;
    const sp = Math.abs(speed), k = 0.05;
    const f = 62 + sp * 7.4 + throttle * 8 + (boost ? 46 : 0);
    this.eng1.frequency.setTargetAtTime(f, t, k);
    this.eng2.frequency.setTargetAtTime(f * 0.5, t, k);
    this.engFilter.type = 'lowpass'; this.engFilter.Q.value = 1.4;
    this.engFilter.frequency.setTargetAtTime(460 + throttle * 900 + sp * 24, t, k);
    // putt-putt at rest, smoothing out as it revs
    this.lfo.frequency.setTargetAtTime(9 + sp * 1.2, t, k);
    this.vibDepth.gain.setTargetAtTime(0, t, k);
    const base = on ? 0.055 + throttle * 0.05 : 0;
    this.amDepth.gain.setTargetAtTime(base * 0.6 * Math.max(0, 1 - sp / 14), t, k);
    this.engGain.gain.setTargetAtTime(base, t, 0.08);
    this.skidGain.gain.setTargetAtTime(on ? Math.max(0, slip - 0.3) * 0.25 : 0, t, 0.05);
  }

  private tone(freq: number, dur: number, type: OscillatorType = 'square', vol = 0.18, when = 0) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime + when;
    const o = this.ctx.createOscillator(); o.type = type; o.frequency.value = freq;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(vol, t + 0.01);
    g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    o.connect(g); g.connect(this.master);
    o.start(t); o.stop(t + dur + 0.05);
  }

  beep(go = false) { this.tone(go ? 880 : 440, go ? 0.5 : 0.22, 'square', 0.16); }
  lap() { this.tone(660, 0.12, 'triangle', 0.2); this.tone(990, 0.2, 'triangle', 0.2, 0.1); }
  boost() { this.tone(300, 0.25, 'sawtooth', 0.08); this.tone(600, 0.2, 'sawtooth', 0.06, 0.05); }
  present() { [784, 988, 1175, 1568].forEach((f, i) => this.tone(f, 0.12, 'triangle', 0.16, i * 0.06)); }
  private sweep(from: number, to: number, dur: number, type: OscillatorType, vol: number, when = 0) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime + when, o = this.ctx.createOscillator(), g = this.ctx.createGain(); o.type = type;
    o.frequency.setValueAtTime(from, t); o.frequency.exponentialRampToValueAtTime(to, t + dur);
    g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    o.connect(g); g.connect(this.master); o.start(t); o.stop(t + dur + 0.05);
  }
  /** an energy ball leaving, bursting on a kart, and one coming for the player */
  shoot(vol = 1) { this.sweep(1500, 220, 0.32, 'sawtooth', 0.1 * vol); this.sweep(700, 2200, 0.16, 'sine', 0.14 * vol); }
  zap(vol = 1) { this.sweep(260, 38, 0.5, 'square', 0.2 * vol); this.sweep(2600, 300, 0.4, 'sawtooth', 0.08 * vol); this.bump(9 * vol); }
  warn() { for (const w of [0, 0.14, 0.28]) this.tone(1320, 0.08, 'square', 0.1, w); }
  ui() { this.tone(720, 0.06, 'triangle', 0.08); }
  fanfare() { [523, 659, 784, 1046, 784, 1046].forEach((f, i) => this.tone(f, i === 5 ? 0.6 : 0.16, 'square', 0.12, i * 0.13)); }

  /** an unimpressed commuter */
  toot() { this.tone(392, 0.16, 'square', 0.09); this.tone(494, 0.16, 'square', 0.07); this.tone(392, 0.3, 'square', 0.09, 0.22); }

  bump(strength: number) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    const s = this.ctx.createBufferSource(); s.buffer = this.noise;
    const lp = this.ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 300;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(Math.min(0.5, strength * 0.04), t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.25);
    s.connect(lp); lp.connect(g); g.connect(this.master);
    s.start(t); s.stop(t + 0.3);
  }
}
