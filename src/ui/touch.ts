/**
 * On-screen touch controls for phones and tablets: a left/right d-pad under the left thumb
 * (slide between the halves) and Gas, Brake and Drift buttons under the right thumb. Only built on touch-first devices, so the keyboard
 * Chromebook layout is untouched.
 */
import type { Input } from '../game/input';

/** Touch-first device: the main pointer is a finger. `?touch` / `?notouch` override for testing. */
export function isTouchDevice(params: URLSearchParams) {
  if (params.has('notouch')) return false;
  if (params.has('touch')) return true;
  return matchMedia('(pointer: coarse)').matches && !matchMedia('(pointer: fine)').matches;
}

type Role = 'pad' | 'gas' | 'brake' | 'drift';

export class TouchControls {
  readonly el: HTMLElement;
  private pad: HTMLElement;
  private dirs: Record<'left' | 'right', HTMLElement>;
  /** active pointers: which control each finger is on (and, for the d-pad, where) */
  private fingers = new Map<number, { role: Role; x: number; y: number }>();
  private shown = false;

  constructor(private input: Input) {
    document.documentElement.classList.add('touch');
    const tpl = document.createElement('template');
    tpl.innerHTML = `
      <div class="touchpad" hidden>
        <div class="dpad" data-role="pad">
          <i class="dir left">◀</i><i class="dir right">▶</i>
        </div>
        <div class="tmenu">
          <button class="tsmall" data-act="reset" tabindex="-1">Back on track</button>
          <button class="tsmall" data-act="pause" tabindex="-1" aria-label="Pause">❚❚</button>
        </div>
        <div class="pedals">
          <button class="tbtn item" data-act="item" tabindex="-1" hidden></button>
          <button class="tbtn drift" data-role="drift" tabindex="-1">Drift</button>
          <button class="tbtn brake" data-role="brake" tabindex="-1">Brake</button>
          <button class="tbtn gas" data-role="gas" tabindex="-1">Gas</button>
        </div>
      </div>`;
    this.el = tpl.content.firstElementChild as HTMLElement;
    this.pad = this.el.querySelector('.dpad')!;
    const q = (c: string) => this.el.querySelector<HTMLElement>(`.dir.${c}`)!;
    this.dirs = { left: q('left'), right: q('right') };
    lockPageZoom();
    // Stop Safari/Chrome treating holds, double taps and swipes on the controls as page
    // gestures (zoom, text magnifier, scrolling). Pointer events still arrive.
    for (const type of ['touchstart', 'touchmove', 'touchend', 'touchcancel'] as const) {
      this.el.addEventListener(type, e => { if (e.cancelable) e.preventDefault(); }, { passive: false });
    }

    const roleAt = (t: EventTarget | null) => (t as HTMLElement | null)?.closest<HTMLElement>('[data-role]')?.dataset.role as Role | undefined;
    this.el.addEventListener('pointerdown', e => {
      const role = roleAt(e.target);
      if (!role) return;
      e.preventDefault();
      try { (e.target as HTMLElement).setPointerCapture(e.pointerId); } catch { /* pointer already gone */ }
      this.fingers.set(e.pointerId, { role, x: e.clientX, y: e.clientY });
      navigator.vibrate?.(8);
      this.apply();
    });
    this.el.addEventListener('pointermove', e => {
      const f = this.fingers.get(e.pointerId);
      if (!f) return;
      f.x = e.clientX; f.y = e.clientY;
      if (f.role === 'pad') this.apply();
    });
    const up = (e: PointerEvent) => { if (this.fingers.delete(e.pointerId)) this.apply(); };
    this.el.addEventListener('pointerup', up);
    this.el.addEventListener('pointercancel', up);
    this.el.addEventListener('contextmenu', e => e.preventDefault());
    for (const b of this.el.querySelectorAll<HTMLElement>('[data-act]')) {
      // pointerup, not click: the touchstart handler above suppresses clicks
      b.addEventListener('pointerup', () => this.input.emitGame(b.dataset.act as 'reset' | 'pause' | 'item'));
    }
    document.body.append(this.el);
  }

  /** The energy ball button only shows while there is one to use. */
  item(n: number) { const b = this.el.querySelector<HTMLElement>('.tbtn.item')!; if (b.dataset.n === String(n)) return; b.dataset.n = String(n); b.hidden = !n; b.innerHTML = '<i class="orb"></i>'.repeat(n); }

  /** Show while racing; hidden on menus (fingers are released). */
  visible(on: boolean) {
    if (on === this.shown) return;
    this.shown = on;
    this.el.hidden = !on;
    if (!on) { this.fingers.clear(); this.apply(); }
  }

  /** Work out the controls from every finger that is down. */
  private apply() {
    let throttle = 0, brake = 0, steer = 0, drift = false;
    const lit = { left: false, right: false };
    for (const f of this.fingers.values()) {
      if (f.role === 'gas') throttle = 1;
      else if (f.role === 'brake') brake = 1;
      else if (f.role === 'drift') drift = true;
      else {
        // d-pad: left or right half (small dead zone in the middle); the thumb can slide across
        const r = this.pad.getBoundingClientRect();
        const dx = f.x - (r.left + r.width / 2);
        if (Math.abs(dx) < r.width * 0.06) continue;
        if (dx > 0) { steer = 1; lit.right = true; } else { steer = -1; lit.left = true; }
      }
    }
    Object.assign(this.input.touch, { throttle, brake, steer, drift });
    for (const k of Object.keys(lit) as (keyof typeof lit)[]) this.dirs[k].classList.toggle('on', lit[k]);
    for (const [role, on] of [['gas', throttle], ['brake', brake], ['drift', drift]] as const) {
      this.el.querySelector(`.tbtn.${role}`)!.classList.toggle('on', !!on);
    }
  }
}

/**
 * Touch devices: no page zoom. iPhone Safari zooms on double taps and pinches and can stay
 * zoomed after the keyboard closes, which pushes the controls off screen.
 */
function lockPageZoom() {
  const meta = document.querySelector<HTMLMetaElement>('meta[name=viewport]');
  if (meta) meta.content = 'width=device-width, initial-scale=1, maximum-scale=1, user-scalable=no, viewport-fit=cover';
  for (const type of ['gesturestart', 'gesturechange', 'gestureend', 'dblclick']) {
    document.addEventListener(type, e => e.preventDefault(), { passive: false });
  }
  // no pinch or page scrolling anywhere, except inside scrollable menu panels
  document.addEventListener('touchmove', e => {
    if (e.cancelable && (e.touches.length > 1 || !(e.target as HTMLElement).closest?.('.panel, .screen.scrim'))) e.preventDefault();
  }, { passive: false });
  // if the page did get zoomed or scrolled (e.g. by the on-screen keyboard), put it back
  const settle = () => { if (scrollX || scrollY) scrollTo(0, 0); };
  visualViewport?.addEventListener('resize', settle);
  document.addEventListener('focusout', () => setTimeout(settle, 50));
}

/** Ask to turn the phone sideways while it is upright. */
export function rotatePrompt() {
  // tablets (iPad, Galaxy Tab) have a short side of 600 px or more; phones are under 500
  const device = Math.min(screen.width, screen.height) >= 600 ? 'tablet' : 'phone';
  const el = document.createElement('div');
  el.className = 'rotate';
  el.innerHTML = `<div class="rotate-card"><div class="rotate-phone" aria-hidden="true"></div><h2>Turn your ${device} sideways</h2><p>Flagstaff Racers is played in landscape.</p></div>`;
  document.body.append(el);
}

/** Try for full screen in landscape (Android browsers; quietly does nothing elsewhere). */
export async function goFullscreenLandscape() {
  try {
    if (!document.fullscreenElement && document.documentElement.requestFullscreen) await document.documentElement.requestFullscreen({ navigationUI: 'hide' });
    await (screen.orientation as ScreenOrientation & { lock?: (o: string) => Promise<void> }).lock?.('landscape');
  } catch { /* not supported (e.g. iPhone Safari): the rotate prompt covers it */ }
}
