/** The three karts. Stats are 1-5 for the picker; the handling follows from them (see physics.ts). */
export type VehicleId = 'bolt' | 'zippy' | 'stomper';
export interface Vehicle {
  id: VehicleId; name: string; blurb: string; speed: number; accel: number; grip: number;
  /** how sharply it steers, how much it shoves others about, top speed on grass and gravel, and how fast drifts charge */
  turn: number; mass: number; offroad: number; charge: number;
}
export const VEHICLES: Vehicle[] = [
  { id: 'bolt', name: 'Bolt', blurb: 'Fastest flat out. Takes a while to get going.', speed: 5, accel: 3, grip: 4, turn: 0.97, mass: 1, offroad: 0.92, charge: 1 },
  { id: 'zippy', name: 'Zippy', blurb: 'Zooms off the line and darts round corners. Easy to shove.', speed: 3, accel: 5, grip: 5, turn: 1.07, mass: 0.75, offroad: 1, charge: 1 },
  { id: 'stomper', name: 'Stomper', blurb: 'Big, heavy and slidey. Barely slows down on grass.', speed: 4, accel: 4, grip: 3, turn: 1, mass: 1.6, offroad: 1.5, charge: 1.35 },
];
export const vehicleById = (id: string) => VEHICLES.find(v => v.id === id) ?? VEHICLES[0];
