// How a real thing falls: gravity, a crooked landing, bounce, friction, and rocking until it stands still.
// The whole fall is worked out once, before anything moves, and then only played back, so it costs nothing per frame.
import * as T from 'three';

const G = 9.81, STEP = 1 / 480, KEEP = 4, GRIP = 0.45, REAR = Math.cos(0.28); // KEEP: every 4th step is saved, 120 a second
export interface Fall { time: number; pose(t: number, at: T.Vector3, turn: T.Quaternion): void }

/** `points`: the outside of a model in meters, standing on 0 with its middle over 0. `heart`: its center of mass. `lift`: how high it is let go.
 *  `tilt`: how crooked it hangs, in radians around x and z. `bounce`: 0 is clay, 1 is a rubber ball. */
export function drop(points: T.Vector3[], heart: T.Vector3, lift: number, tilt: [number, number], bounce: number): Fall {
  // shortcut: it turns as easily as a solid box of its size, use the real inertia if a project ever turns wrong
  const size = new T.Box3().setFromPoints(points).getSize(new T.Vector3());
  const inert = new T.Vector3(12 / (size.y ** 2 + size.z ** 2), 12 / (size.x ** 2 + size.z ** 2), 12 / (size.x ** 2 + size.y ** 2)); // for 1 kg, one over
  // wheels and feet a hair above the mat count as touching it
  // and only what is low enough to touch the mat before it leans past REAR matters
  const body = points.filter((p) => p.y < 0.004 + 0.6 * Math.hypot(p.x, p.z)).map((p) => p.clone().setY(p.y < 0.004 ? 0 : p.y).sub(heart));
  const x = heart.clone().setY(heart.y + lift), q = new T.Quaternion().setFromEuler(new T.Euler(tilt[0], 0, tilt[1])), v = new T.Vector3(), w = new T.Vector3();
  const back = new T.Quaternion(), a = new T.Vector3(), dq = new T.Quaternion();
  const heavy = (r: T.Vector3) => r.applyQuaternion(back).multiply(inert).applyQuaternion(q); // the turn a push of this moment gives
  const speed = (r: T.Vector3) => a.crossVectors(w, r).add(v);
  const push = (r: T.Vector3, j: T.Vector3) => { v.add(j); w.add(heavy(new T.Vector3().crossVectors(r, j))); };
  const ease = (r: T.Vector3, n: T.Vector3) => 1 / (1 + heavy(new T.Vector3().crossVectors(r, n)).cross(r).dot(n)); // how much push changes the speed at r along n by 1
  const UP = new T.Vector3(0, 1, 0), at: T.Vector3[] = [], turn: T.Quaternion[] = [];
  const reach = Math.max(...body.map((p) => p.length()));
  let calm = 0, met = false, upright = 1;
  for (let i = 0; i < 2.5 / STEP && calm < 0.1 / STEP && upright > REAR; i++) {
    if (i % KEEP === 0) { turn.push(q.clone()); at.push(heart.clone().applyQuaternion(q).negate().add(x)); }
    v.y -= G * STEP; back.copy(q).conjugate();
    const touch = x.y + v.y * STEP > reach ? [] : body.flatMap((p) => {
      const r = p.clone().applyQuaternion(q), y = x.y + r.y, down = speed(r).y;
      if (y + down * STEP >= 0) return [];
      return [{ r, goal: down < -0.2 ? -down * bounce : y > 0 ? -y / STEP : Math.min(0.2, -y * 30), mass: ease(r, UP), up: 0, side: new T.Vector3() }];
    });
    for (let n = 0; n < 14; n++) for (const c of touch) {
      const up = Math.max(0, c.up + (c.goal - speed(c.r).y) * c.mass);
      push(c.r, new T.Vector3(0, up - c.up, 0)); c.up = up;
      // friction: stops the sliding, but never harder than its grip on the paper
      const slip = speed(c.r).clone().setY(0), fast = slip.length();
      if (fast > 1e-6) { const s = c.side.clone().addScaledVector(slip, -ease(c.r, slip.clone().divideScalar(fast))).clampLength(0, GRIP * c.up); push(c.r, s.clone().sub(c.side)); c.side.copy(s); }
    }
    met ||= touch.length > 0;
    if (met) { w.multiplyScalar(1 - 1.5 * STEP); upright = Math.min(upright, a.copy(UP).applyQuaternion(q).y); }
    x.addScaledVector(v, STEP);
    const turned = w.length() * STEP;
    if (turned > 1e-9) q.premultiply(dq.setFromAxisAngle(a.copy(w).normalize(), turned)).normalize();
    calm = met && v.length() < 0.02 && w.length() < 0.12 ? calm + 1 : 0;
  }
  // it reared up too far or never came to rest flat: hold it straighter, make it softer, and let go again
  if ((!calm || a.copy(UP).applyQuaternion(turn.at(-1)!).y < 0.9998) && bounce > 0.01) return drop(points, heart, lift, [tilt[0] * 0.75, tilt[1] * 0.75], bounce * 0.92);
  // a mat is the same everywhere, so the whole fall can be moved and turned until it ends exactly on its drawing
  const home = turn.at(-1)!.clone().conjugate(), end = at.at(-1)!.clone();
  at.forEach((p) => p.sub(end).applyQuaternion(home)); turn.forEach((t) => t.premultiply(home));
  const last = at.length - 1, time = (last * KEEP) * STEP;
  return { time, pose(t, to, way) {
    const k = Math.min(last, Math.max(0, t / (KEEP * STEP))), i = Math.min(last - 1, Math.floor(k));
    to.lerpVectors(at[i], at[i + 1], k - i); way.slerpQuaternions(turn[i], turn[i + 1], k - i);
  } };
}
