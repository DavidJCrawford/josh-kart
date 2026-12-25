/** Timing splits along the lap; the last one is the finish. */
export const SPLIT_NAMES = ['School run', 'Hare Puke Dr', 'McCorquindale Dr', 'Home'];

/** Where you are, by distance along the route (m). */
const PLACES: [number, string][] = [
  [0, 'Maia Place'], [66, 'Borman Road'], [342, 'The roundabout'], [400, 'Hare Puke Drive'], [525, 'School drop-off'], [690, 'The roundabout'],
  [745, 'Hare Puke Drive'], [945, 'McCorquindale Drive'], [1268, 'Borman Road'], [1560, 'The roundabout'], [1610, 'Borman Road'], [1880, 'Maia Place'],
];
export const placeAt = (d: number) => { let n = PLACES[0][1]; for (const [at, name] of PLACES) if (d >= at) n = name; return n; };
