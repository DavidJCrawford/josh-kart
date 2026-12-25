import type { AwardId } from '../storage';
import type { Kart } from './physics';
import { SPOTS } from './layout';
import { SITE } from './site';

/** The secret awards: an ice cream from the dairy, getting it home, a proper school drop-off, the playground, and going round in circles. */
export class Quests {
  iceCream: 'none' | 'carrying' | 'delivered' = 'none';
  private done = new Set<AwardId>();
  private spun = 0; private stopped = 0;
  constructor(private kart: Kart, private award: (id: AwardId) => void) {}
  reset() { this.iceCream = 'none'; this.done.clear(); this.spun = this.stopped = 0; }
  private give(id: AwardId) { if (!this.done.has(id)) { this.done.add(id); this.award(id); } }
  step(dt: number) {
    const k = this.kart, near = (p: { x: number; z: number }, r: number) => Math.hypot(k.x - p.x, k.z - p.z) < r;
    if (this.iceCream === 'none' && near(SPOTS.dairy, 8)) { this.iceCream = 'carrying'; this.give('icecream'); }
    if (near(SPOTS.playground, 24)) this.give('playground');
    // a proper drop-off means actually stopping
    this.stopped = near(SPOTS.dropOff, 16) && k.speed < 1 ? this.stopped + dt : 0;
    if (this.stopped > 0.5) this.give('dropoff');
    // twice round the roundabout without leaving it
    const [cx, cz, r] = SITE.roundabout, ax = k.px - cx, az = k.pz - cz, bx = k.x - cx, bz = k.z - cz;
    if (Math.hypot(bx, bz) < r + 11) this.spun += Math.atan2(ax * bz - az * bx, ax * bx + az * bz); else this.spun = 0;
    if (Math.abs(this.spun) > Math.PI * 4) this.give('dizzy');
  }
  /** crossing the finish line outside the house */
  home() { if (this.iceCream === 'carrying') { this.iceCream = 'delivered'; this.give('delivery'); } }
}
