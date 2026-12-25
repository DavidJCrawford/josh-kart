import type * as THREE from 'three';

/** Picks a render resolution that keeps the game at full speed: Retina when it can, a little softer when it can't. */
export class Resolution {
  ratio: number;
  private max: number; private min: number; private ms: number[] = []; private good = 0;
  constructor(private r: THREE.WebGLRenderer, touch: boolean) {
    this.max = Math.min(devicePixelRatio || 1, touch ? 1.6 : 2); this.min = Math.min(this.max, touch ? 0.9 : 1);
    this.ratio = Math.min(this.max, touch ? 1.3 : 1.75); r.setPixelRatio(this.ratio);
  }
  frame(ms: number) {
    if (ms > 200 || ms <= 0) return; // tab was hidden
    this.ms.push(ms); const n = this.ms.length;
    // judge a calm stretch over 90 frames, but step in after half a second when it is clearly struggling
    // (the typical frame decides, so one hitch while something loads doesn't count)
    const struggling = n >= 18 && n < 90 && n % 6 === 0 && [...this.ms].sort((a, b) => a - b)[n >> 1] > 24;
    if (n < 90 && !struggling) return;
    const s = this.ms.sort((a, b) => a - b), mid = s[n >> 1], slow = s[Math.floor(n * 0.85)]; this.ms = [];
    if (struggling || mid > 19 || slow > 26) { this.set(this.ratio * 0.86); this.good = -4; }
    else if (slow < 17.6 && ++this.good >= 4) { this.set(this.ratio * 1.1); this.good = 0; }
  }
  private set(v: number) { v = Math.max(this.min, Math.min(this.max, v)); if (Math.abs(v - this.ratio) < 0.02) return; this.ratio = v; this.r.setPixelRatio(v); }
}
