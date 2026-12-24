// How the vehicle moves over its page (drive.ts). It has two driven front wheels, so it turns around the middle of its front axle,
// and that point is where it "is". Meters and radians, x to the right, z toward the viewer, a counterclockwise from above, 0 is facing right.
export interface Pose { x: number; y: number; z: number; a: number }

export const HOLD = 0.105;  // from the front axle to the middle of the index, from the CAD
export const REACH = 0.203; // from the front axle to the tips of the index
export const PYLON = 0.043; // radius of the pylon, a close fit in the index
export const HALF = 0.102;  // from the middle of the vehicle to a front wheel
const ROOM = { x: 0.57, z: 0.27 }; // the pylon stays this close to the middle of the sheet, so the vehicle never drives off it

/** Speeds up, holds its speed, slows down. */
export function cruise(d: number, speed: number, push: number) {
  const top = Math.min(speed, Math.sqrt(d * push)), up = top / push, T = d ? d / top + up : 0;
  return { T, at: (t: number) => (t >= T ? d : t < up ? (push * t * t) / 2 : t < T - up ? top * (t - up / 2) : d - (push * (T - t) ** 2) / 2) };
}

/** Where it is after `s` meters of a path made of pieces: [meters, degrees it turns on the way]. */
export function along(from: Pose, pieces: [number, number][], s: number, out: Pose) {
  let { x, z, a } = from;
  for (const [len, deg] of pieces) {
    const d = Math.min(s, len), k = (deg * Math.PI) / 180 / len, b = a + k * d;
    if (k) { x += (Math.sin(b) - Math.sin(a)) / k; z += (Math.cos(b) - Math.cos(a)) / k; } else { x += Math.cos(a) * d; z -= Math.sin(a) * d; }
    a = b; s -= d;
    if (s <= 0) break;
  }
  out.x = x; out.y = 0; out.z = z; out.a = a;
  return out;
}

export interface Leg { turn: boolean; T: number; at: (t: number) => number }
export interface Plan { from: Pose; legs: Leg[]; T: number }
export function follow({ from, legs }: Plan, t: number, out: Pose) {
  out.x = from.x; out.y = 0; out.z = from.z; out.a = from.a;
  for (const leg of legs) {
    if (t <= 0) break;
    const d = leg.at(Math.min(t, leg.T));
    if (leg.turn) out.a += d; else { out.x += Math.cos(out.a) * d; out.z -= Math.sin(out.a) * d; }
    t -= leg.T;
  }
  return out;
}

const wait = (T: number): Leg => ({ turn: false, T, at: () => 0 });
/** Come to a stop from this speed, driving or turning. */
export function stop(from: Pose, speed: number, spin: number): Plan {
  const T = 0.18, brake = (v: number) => (t: number) => v * (t - (t * t) / (2 * T));
  return { from: { ...from }, legs: [Math.abs(spin) > 0.05 ? { turn: true, T, at: brake(spin) } : { turn: false, T, at: brake(speed) }], T };
}

/** The nearest spot to (x, z) where the pylon can stand: on the sheet, and clear of the vehicle while it turns. */
export function clear(x: number, z: number, car: Pose): [number, number] {
  x = Math.min(ROOM.x, Math.max(-ROOM.x, x)); z = Math.min(ROOM.z, Math.max(-ROOM.z, z));
  const far = REACH + PYLON + 0.012, dx = x - car.x, dz = z - car.z;
  if (Math.hypot(dx, dz) >= far) return [x, z];
  const to = Math.atan2(dz, dx);
  for (let i = 0; i < 24; i++) {
    const b = to + (i % 2 ? 1 : -1) * Math.ceil(i / 2) * 0.27, u = car.x + Math.cos(b) * far, w = car.z + Math.sin(b) * far;
    if (Math.abs(u) <= ROOM.x && Math.abs(w) <= ROOM.z) return [u, w];
  }
  return [x, z];
}

/** Stop, turn on the spot, drive straight until the index holds the pylon at (x, z). The real one did the same on the course: turn first, then drive. */
export function fetchIt(halt: Plan, x: number, z: number, speed: number): Plan {
  const at = follow(halt, halt.T, { x: 0, y: 0, z: 0, a: 0 }), dx = x - at.x, dz = z - at.z;
  let turn = Math.atan2(-dz, dx) - at.a;
  turn = Math.atan2(Math.sin(turn), Math.cos(turn)); // the short way around
  const spin = cruise(Math.abs(turn), 2.6, 9), go = cruise(Math.max(0, Math.hypot(dx, dz) - HOLD), speed, 1.1), way = Math.sign(turn);
  const legs = [...halt.legs, wait(0.4), { turn: true, T: spin.T, at: (t: number) => way * spin.at(t) }, wait(0.12), { turn: false, T: go.T, at: go.at }];
  return { from: halt.from, legs, T: legs.reduce((a, l) => a + l.T, 0) };
}
