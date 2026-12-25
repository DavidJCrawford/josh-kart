import type { Controls } from './physics';

export type UiAction = 'up' | 'down' | 'left' | 'right' | 'confirm' | 'back';
export type GameAction = 'pause' | 'reset' | 'restart' | 'mute' | 'item';

/** Keyboard + standard-mapping gamepad, unified. */
export class Input {
  private keys = new Set<string>();
  private padPrev: boolean[] = [];
  private uiListeners: ((a: UiAction) => void)[] = [];
  private gameListeners: ((a: GameAction) => void)[] = [];
  /** true when the last input came from a gamepad (for UI hints) */
  usingPad = false;
  throttleHeld = false;
  /** on-screen touch controls write here (see ui/touch.ts) */
  touch = { throttle: 0, brake: 0, steer: 0, drift: false };

  constructor() {
    addEventListener('keydown', e => {
      const typing = (e.target as HTMLElement)?.tagName === 'INPUT';
      if (!typing && ['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space', 'Backspace'].includes(e.code)) e.preventDefault();
      this.usingPad = false;
      if (e.repeat) return;
      this.keys.add(e.code);
      if (typing) return;
      const g: Record<string, GameAction> = { Escape: 'pause', KeyP: 'pause', KeyR: 'reset', Backspace: 'restart', KeyM: 'mute', KeyE: 'item', Enter: 'item' };
      if (g[e.code]) this.gameListeners.forEach(l => l(g[e.code]));
    });
    addEventListener('keyup', e => this.keys.delete(e.code));
    addEventListener('blur', () => this.keys.clear());
  }

  onUi(l: (a: UiAction) => void) { this.uiListeners.push(l); }
  onGame(l: (a: GameAction) => void) { this.gameListeners.push(l); }
  /** Fire a game action from an on-screen button. */
  emitGame(a: GameAction) { this.gameListeners.forEach(l => l(a)); }

  private k(...codes: string[]) { return codes.some(c => this.keys.has(c)); }

  private pad(): Gamepad | null {
    const pads = navigator.getGamepads?.() ?? [];
    for (const p of pads) if (p && p.connected) return p;
    return null;
  }

  /** Call once per frame: polls the gamepad for edge-triggered buttons. */
  poll() {
    const p = this.pad();
    if (!p) return;
    const b = (i: number) => !!p.buttons[i]?.pressed;
    const ax = p.axes[0] ?? 0, ay = p.axes[1] ?? 0;
    const now = [
      b(0), b(1), b(2), b(3), b(9), b(8), // A B X Y Start Select
      b(12) || ay < -0.6, b(13) || ay > 0.6, b(14) || ax < -0.6, b(15) || ax > 0.6, // dpad/stick
      b(4), // LB
    ];
    const edge = (i: number) => now[i] && !this.padPrev[i];
    if (now.some(Boolean)) this.usingPad = true;
    const ui = (a: UiAction) => this.uiListeners.forEach(l => l(a));
    const game = (a: GameAction) => this.gameListeners.forEach(l => l(a));
    if (edge(0)) ui('confirm');
    if (edge(1)) ui('back');
    if (edge(6)) ui('up');
    if (edge(7)) ui('down');
    if (edge(8)) ui('left');
    if (edge(9)) ui('right');
    if (edge(3)) game('reset');
    if (edge(4)) game('pause');
    if (edge(5)) game('restart');
    if (edge(10)) game('item');
    this.padPrev = now;
  }

  controls(out: Controls): Controls {
    let throttle = this.k('ArrowUp', 'KeyW') ? 1 : 0;
    let brake = this.k('ArrowDown', 'KeyS') ? 1 : 0;
    let steer = (this.k('ArrowRight', 'KeyD') ? 1 : 0) - (this.k('ArrowLeft', 'KeyA') ? 1 : 0);
    let drift = this.k('Space', 'ShiftLeft', 'ShiftRight');
    const p = this.pad();
    if (p) {
      const rt = p.buttons[7]?.value ?? 0, lt = p.buttons[6]?.value ?? 0;
      throttle = Math.max(throttle, rt, p.buttons[0]?.pressed ? 1 : 0);
      brake = Math.max(brake, lt, p.buttons[1]?.pressed ? 1 : 0);
      let ax = p.axes[0] ?? 0;
      ax = Math.abs(ax) < 0.15 ? 0 : (ax - Math.sign(ax) * 0.15) / 0.85;
      const dpad = (p.buttons[15]?.pressed ? 1 : 0) - (p.buttons[14]?.pressed ? 1 : 0);
      if (Math.abs(ax) > Math.abs(steer)) steer = ax;
      if (dpad) steer = dpad;
      drift = drift || !!p.buttons[5]?.pressed || !!p.buttons[2]?.pressed;
    }
    const t = this.touch;
    throttle = Math.max(throttle, t.throttle); brake = Math.max(brake, t.brake);
    if (t.steer) steer = t.steer;
    drift = drift || t.drift;
    out.throttle = throttle; out.brake = brake; out.steer = Math.max(-1, Math.min(1, steer)); out.drift = drift;
    this.throttleHeld = throttle > 0.2;
    return out;
  }
}
