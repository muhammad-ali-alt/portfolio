// What the four vehicles do on the blueprint once they are built: the car does a burnout, the drone lifts off, the jet lights its afterburners, the rocket launches.
// Everything here is measured in vehicle lengths, in the vehicle's own space: x is where its nose points, y is up. The rocket stands on its tail, so for the rocket x is up.
import * as T from 'three';
import { clamp, mix, ease } from './arm-model';
import { CAR } from './toys';

/** Seconds after the click: it wakes up, it leaves, it is gone. */
export const WAKE = 1.68, LEAVE = 2.14, GONE = 2.92;
const part = (t: number, from: number, to: number) => ease(clamp((t - from) / (to - from)));
const rand = (n: number) => { const s = Math.sin(n * 127.1 + 311.7) * 43758.5453; return s - Math.floor(s); };

/** Four puffs of smoke in one picture, made once: how thick it is, and its small light and dark folds. */
function cloud() {
  const N = 96, data = new Uint8Array(N * 2 * N * 2 * 4), hash = (x: number, y: number) => rand(x * 1.7 + y * 57.3);
  const noise = (x: number, y: number) => { const i = Math.floor(x), j = Math.floor(y), u = ease(x - i), v = ease(y - j); return mix(mix(hash(i, j), hash(i + 1, j), u), mix(hash(i, j + 1), hash(i + 1, j + 1), u), v); };
  const billow = (x: number, y: number) => { let sum = 0, a = 0.5; for (let o = 0; o < 3; o++) { sum += a * Math.abs(2 * noise(x, y) - 1); x = x * 2.03 + 7.1; y = y * 2.03 + 3.7; a *= 0.42; } return sum; };
  for (let k = 0; k < 4; k++) for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
    const x = (i / (N - 1)) * 2 - 1, y = (j / (N - 1)) * 2 - 1, r = Math.hypot(x, y), at = [x * 2.3 + k * 9.3 + 20, y * 2.3 + k * 5.1 + 20], n = billow(at[0], at[1]);
    const o = ((j + (k >> 1) * N) * N * 2 + i + (k & 1) * N) * 4;
    data[o] = 255 * ease(clamp((1 - r) * 1.5)) * clamp(0.42 + n * 1.3); data[o + 1] = 255 * clamp(0.5 + (n - billow(at[0] - 0.2, at[1] + 0.26)) * 1.1); data[o + 3] = 255;
  }
  const map = new T.DataTexture(data, N * 2, N * 2); map.magFilter = map.minFilter = T.LinearFilter; map.needsUpdate = true;
  return map;
}
const PUFFS = 150, FIRES = 8;
const glass = { transparent: true, depthWrite: false, blending: T.CustomBlending, blendSrc: T.OneFactor, blendDst: T.OneMinusSrcAlphaFactor, side: T.DoubleSide } as const; // the shaders give color already multiplied by how clear it is
const card = () => { const g = new T.InstancedBufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]); return g; };
const list = (g: T.BufferGeometry, name: string, count: number, size: number) => { const a = new T.InstancedBufferAttribute(new Float32Array(count * size), size); g.setAttribute(name, a); return a; };

/** `soft` is a round shadow, `props` spin and turn into a blur at full speed. */
export function makeMoves(soft: T.Texture, props: T.Object3D[]) {
  const stage = new T.Group(); stage.matrixAutoUpdate = false;
  const time = { value: 0 }, up = { value: new T.Vector3(0, 1, 0) };

  // ── smoke ─────────────────────────────────────────────────
  const g = card(), from = list(g, 'from', PUFFS, 3), going = list(g, 'going', PUFFS, 3), life = list(g, 'life', PUFFS, 4); // life: born, how long it lives, how big it gets, how much fire is in it (below 0: how thin it is)
  const thick = { value: 1 };
  const smoke = new T.Mesh(g, new T.ShaderMaterial({
    ...glass, uniforms: { uT: time, uUp: up, uMap: { value: cloud() }, uThick: thick },
    vertexShader: `attribute vec3 from, going; attribute vec4 life; uniform float uT; uniform vec3 uUp; varying vec2 vUv; varying vec3 vAt; varying float vHeat;
      void main() {
        float age = uT - life.x, u = age / life.y, id = fract(life.x * 97.13 + life.z * 31.7), turn = id * 6.28 + (id - 0.5) * 1.6 * age;
        if (u <= 0.0 || u >= 1.0) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); return; }
        vec3 p = from + going * (1.0 - exp(-3.0 * age)) / 3.0 + uUp * 0.05 * age;
        vec4 mv = modelViewMatrix * vec4(p, 1.0);
        mv.xy += mat2(cos(turn), sin(turn), -sin(turn), cos(turn)) * position.xy * life.z * (0.34 + 0.66 * (1.0 - exp(-3.2 * u))) * length(modelViewMatrix[0].xyz);
        gl_Position = projectionMatrix * mv;
        vec2 cell = vec2(step(0.5, id), step(0.5, fract(id * 7.0)));
        vUv = (position.xy * 0.48 + 0.5 + cell) * 0.5; vAt = vec3(sin(turn) * position.x + cos(turn) * position.y, u, 1.0 + min(0.0, life.w)); vHeat = max(0.0, life.w) * exp(-7.0 * age);
      }`,
    fragmentShader: `uniform sampler2D uMap; uniform float uThick; varying vec2 vUv; varying vec3 vAt; varying float vHeat;
      void main() {
        vec4 s = texture2D(uMap, vUv); float u = vAt.y, thin = 0.02 + 0.26 * u;
        float a = smoothstep(thin, thin + 0.6, s.r) * min(1.0, u * 14.0) * pow(1.0 - u, 1.3) * uThick * vAt.z;
        vec3 tint = mix(vec3(0.52, 0.58, 0.68), vec3(0.97, 0.97, 0.96), clamp(0.5 + 0.3 * vAt.x + (s.g - 0.5) * 1.1, 0.0, 1.0));
        tint = mix(tint, vec3(1.0, 0.68, 0.32), clamp(vHeat, 0.0, 0.9));
        gl_FragColor = vec4(tint * a, a);
      }`,
  }));

  // ── fire ──────────────────────────────────────────────────
  const f = card(), spot = list(f, 'spot', FIRES, 3), jet = list(f, 'jet', FIRES, 4); // jet: length, half its width, how bright, what kind: 0 afterburner, 1 solid rocket, 2 hydrogen engine, 3 glow around it, 4 the green flash, 5 the trail behind it
  const fire = new T.Mesh(f, new T.ShaderMaterial({
    ...glass, uniforms: { uT: time },
    vertexShader: `attribute vec3 spot; attribute vec4 jet; varying vec2 vAt; varying vec2 vKind;
      void main() {
        if (jet.z <= 0.0) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); return; }
        vec4 p = modelViewMatrix * vec4(spot, 1.0); float size = length(modelViewMatrix[0].xyz);
        if (jet.w > 2.5 && jet.w < 4.5) { p.xy += position.xy * jet.y * size; vAt = position.xy; }
        else {
          vec3 along = (modelViewMatrix * vec4(-1.0, 0.0, 0.0, 0.0)).xyz, over = normalize(cross(along, p.xyz)); float u = position.x * 0.5 + 0.5;
          p.xyz += along * u * jet.x + over * position.y * jet.y * size * (1.0 + (jet.w > 4.5 ? 1.2 : jet.w > 0.5 && jet.w < 1.5 ? 1.3 : 0.25) * u); vAt = vec2(u, position.y);
        }
        vKind = jet.zw; gl_Position = projectionMatrix * p;
      }`,
    fragmentShader: `uniform float uT; varying vec2 vAt; varying vec2 vKind;
      float hash(vec2 p) { return fract(sin(dot(p, vec2(41.3, 289.1))) * 9758.5); }
      float noise(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y); }
      void main() {
        float u = vAt.x, v = abs(vAt.y), bright = vKind.x, a; vec3 c;
        if (vKind.y > 4.5) { // u is 0 behind the flame and 1 where it started
          float n = noise(vec2(u * 14.0, vAt.y * 1.6 + uT)) * 0.6 + noise(vec2(u * 37.0, vAt.y * 3.5)) * 0.4;
          a = smoothstep(1.0, 0.1, v + n * 0.5) * smoothstep(0.0, 0.12, u) * pow(1.0 - u, 0.7); c = vec3(0.86, 0.91, 0.98);
        } else if (vKind.y > 3.5) { a = pow(max(0.0, 1.0 - length(vAt)), 2.0); c = mix(vec3(0.2, 1.0, 0.45), vec3(0.95, 1.0, 0.9), a); }
        else if (vKind.y > 2.5) { a = pow(max(0.0, 1.0 - length(vAt)), 2.4) * 0.6; c = vec3(1.0, 0.62, 0.28); }
        else if (vKind.y > 0.5 && vKind.y < 1.5) {
          float n = noise(vec2(u * 7.0 - uT * 26.0, vAt.y * 2.5)) * 0.6 + noise(vec2(u * 17.0 - uT * 44.0, vAt.y * 6.0)) * 0.4;
          a = smoothstep(0.0, 0.45, 1.0 - v - n * (0.15 + 0.75 * u)) * smoothstep(1.0, 0.55, u + n * 0.25);
          c = mix(vec3(1.0, 0.98, 0.9), vec3(1.0, 0.56, 0.16), clamp(v * 0.75 + u * 0.75 + n * 0.3 - 0.25, 0.0, 1.0));
        } else {
          float cell = u * (vKind.y > 1.5 ? 4.0 : 6.5), d = abs(fract(cell) - 0.5) * 2.0, flick = 0.9 + 0.1 * noise(vec2(uT * 60.0, 1.0));
          float body = exp(-v * v * mix(3.5, 9.0, u)) * pow(1.0 - u, 0.8) * smoothstep(1.0, 0.8, v), diamond = exp(-(d * d * 3.2 + v * v * mix(9.0, 26.0, u))) * pow(1.0 - u, 0.9);
          vec3 tail = vKind.y > 1.5 ? vec3(0.62, 0.78, 1.0) : mix(vec3(0.66, 0.62, 1.0), vec3(1.0, 0.5, 0.2), smoothstep(0.0, 0.4, u));
          a = clamp(body * (vKind.y > 1.5 ? 0.45 : 0.62) + diamond * 0.95, 0.0, 1.0) * flick; c = mix(tail, vec3(1.0, 0.95, 0.86), clamp(diamond * 1.5, 0.0, 1.0));
        }
        a *= bright; gl_FragColor = vec4(c * a, a);
      }`,
  }));

  // ── on the paper: the shadow under it, and the rubber its back tires leave ─
  const shade = new T.Mesh(new T.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), new T.MeshBasicMaterial({ map: soft, color: 0x7080b0, transparent: true, depthWrite: false, toneMapped: false }));
  const streak = new T.ShaderMaterial({
    ...glass, uniforms: { uLong: { value: 0 }, uClear: { value: 0 } },
    vertexShader: 'varying vec2 vAt; uniform float uLong; void main() { vAt = vec2(uv.x * uLong, uv.y); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: `uniform float uLong, uClear; varying vec2 vAt;
      void main() {
        float v = abs(vAt.y * 2.0 - 1.0), grain = fract(sin(floor(vAt.y * 13.0) * 91.7) * 437.5), rough = fract(sin(dot(floor(vAt * vec2(240.0, 13.0)), vec2(12.9, 78.2))) * 4375.8);
        float a = smoothstep(1.0, 0.72, v) * (0.5 + 0.3 * grain + 0.2 * rough) * mix(0.35, 0.8, exp(-vAt.x * 2.2)) * smoothstep(0.0, 0.03, vAt.x) * uClear;
        gl_FragColor = vec4(vec3(0.02, 0.03, 0.06) * a, a);
      }`,
  });
  const rubber = [1, -1].map((s) => { const m = new T.Mesh(new T.PlaneGeometry(1, 0.34 * CAR).rotateX(-Math.PI / 2).translate(0.5, 0, 0), streak); m.position.set(0, -0.5 * CAR + 0.0006, s * 0.8 * CAR); return m; });
  shade.renderOrder = -3; for (const m of rubber) m.renderOrder = -2; smoke.renderOrder = 5; fire.renderOrder = 4;
  for (const m of [smoke, fire, shade, ...rubber]) { m.frustumCulled = false; stage.add(m); }

  // ── props at full speed are a blur ────────────────────────
  const haze = new T.ShaderMaterial({
    ...glass, uniforms: { uClear: { value: 0 }, uTurn: { value: 0 } },
    vertexShader: 'varying vec2 vAt; void main() { vAt = uv * 2.0 - 1.0; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: `uniform float uClear, uTurn; varying vec2 vAt;
      void main() { float r = length(vAt), sweep = pow(0.5 + 0.5 * cos(3.0 * (atan(vAt.y, vAt.x) - uTurn)), 2.0), a = smoothstep(1.0, 0.95, r) * smoothstep(0.08, 0.2, r) * (0.2 + 0.26 * sweep + 0.25 * smoothstep(0.88, 0.96, r)) * uClear; gl_FragColor = vec4(vec3(0.95, 0.5, 0.24) * a, a); }`,
  });
  for (const b of props) { const m = new T.Mesh(new T.CircleGeometry(0.213, 40).rotateX(-Math.PI / 2), haze); m.position.copy(b.position); m.position.y += 0.004; m.renderOrder = 3; b.parent!.add(m); }

  // ── the moves ─────────────────────────────────────────────
  const at = new T.Matrix4(), tilt = new T.Matrix4(), e = new T.Euler(), p = new T.Vector3();
  let far = 1, next = 0, due = 0, rear = 0;
  /** How far it has gone since it left. Pushed as hard the whole way, like a real launch. */
  const gone = (t: number, power = 2) => far * Math.max(0, (t - LEAVE) / (GONE - LEAVE)) ** power;
  /** Where the vehicle is at a moment, in its own space at rest. */
  function place(kind: string, t: number, to: T.Matrix4) {
    const wake = part(t, WAKE, WAKE + 0.2), off = clamp((t - LEAVE) / 0.18), d = gone(t);
    if (kind === 'car') { // held on the brakes it shakes and steps out a little, then it sits back on its rear tires and goes
      const hold = wake * (1 - off), x = -1.85 * CAR, y = -0.5 * CAR;
      to.makeTranslation(d + 0.012 * wake, 0.0012 * hold * Math.sin(t * 97), 0);
      return to.multiply(tilt.makeRotationFromEuler(e.set(0, 0.022 * hold * Math.sin((t - WAKE) * 13), 0.014 * off + 0.004 * hold)).setPosition(p.set(x, y, 0).applyEuler(e).negate().add(tail.set(x, y, 0))));
    }
    if (kind === 'drone') { // up off the paper first, then nose down and away
      const lift = part(t, WAKE + 0.12, LEAVE + 0.15), nose = part(t, LEAVE - 0.08, LEAVE + 0.3), sway = lift * (1 - off);
      to.makeTranslation(d, 0.13 * lift + 0.22 * d * d, 0.006 * sway * Math.sin(t * 9));
      return to.multiply(tilt.makeRotationFromEuler(e.set(0.05 * sway * Math.sin(t * 9) - 0.16 * nose, 0, -0.42 * nose + 0.03 * sway * Math.sin(t * 12))));
    }
    if (kind === 'jet') return to.makeTranslation(d + 0.02 * wake, 0.0006 * wake * Math.sin(t * 88), 0).multiply(tilt.makeRotationX(0.1 * part(t, LEAVE, GONE)));
    return to.makeTranslation(gone(t, 2.3), 0.0005 * wake * Math.sin(t * 91), 0);
  }
  const tail = new T.Vector3();
  function puff(t: number, x: number, y: number, z: number, vx: number, vy: number, vz: number, long: number, size: number, heat = 0) {
    const i = next++ % PUFFS;
    from.setXYZ(i, x, y, z); going.setXYZ(i, vx, vy, vz); life.setXYZW(i, t, long, size, heat);
    from.needsUpdate = going.needsUpdate = life.needsUpdate = true;
  }
  const flame = (i: number, x: number, y: number, z: number, long: number, wide: number, bright: number, kind: number) => { spot.setXYZ(i, ...p.set(x, y, z).applyMatrix4(at).toArray()); jet.setXYZW(i, long, wide, bright, kind); };

  /** Moves the vehicle and everything around it to a moment. `to` gets where it is, `painted` is how much color it has. */
  function play(t: { kind: string; wheels: T.Object3D[] }, run: number, dt: number, painted: number, to: T.Matrix4) {
    const { kind } = t, wake = part(run, WAKE, WAKE + 0.2), s = run - LEAVE;
    time.value = run; to.copy(place(kind, run, at));
    shade.visible = kind === 'car' || kind === 'drone'; rubber[0].visible = rubber[1].visible = kind === 'car' && run > WAKE; fire.visible = kind === 'jet' || kind === 'rocket';
    up.value.set(kind === 'rocket' ? 1 : 0, kind === 'rocket' ? 0 : 1, 0);

    if (kind === 'car') {
      const d = gone(run), spin = 46 * wake;
      rear += dt * Math.max(spin * (1 - 0.4 * clamp(s / 0.5)), s > 0 ? Math.min(60, (2 * d) / Math.max(0.05, s) / (0.36 * CAR)) : 0);
      t.wheels[0].rotation.z = -d / (0.36 * CAR); t.wheels[1].rotation.z = -rear;
      shade.position.set(d - 0.01, -0.5 * CAR + 0.0003, 0); shade.scale.set(1.12, 1, 0.56); (shade.material as T.MeshBasicMaterial).opacity = painted;
      const x0 = -1.9 * CAR, long = Math.max(0.001, d + 0.012 * wake + 0.02);
      streak.uniforms.uLong.value = long; streak.uniforms.uClear.value = wake;
      for (const m of rubber) { m.position.x = x0 - 0.01; m.scale.x = long; }
      thick.value = 0.6;
      for (due ||= WAKE + 0.03; due < Math.min(run, LEAVE + 0.42); due += 0.0095) { // off the back of both tires, thrown back and up, thinner once it grips
        const n = next, side = n % 2 ? 1 : -1, r = [rand(n), rand(n + 0.3), rand(n + 0.7)], x = gone(due) + 0.012 - (1.98 + 0.2 * r[0]) * CAR, grip = clamp((due - LEAVE) / 0.42);
        puff(due, x, (-0.46 + 0.2 * r[1]) * CAR, side * (0.84 + 0.16 * r[2]) * CAR, -0.35 - 0.6 * r[1], 0.05 + 0.26 * r[0], side * (0.05 + 0.22 * r[2]), 0.75 + 0.55 * r[2], 0.12 + 0.1 * r[0], -0.92 * grip);
      }
    } else if (kind === 'drone') {
      const speed = part(run, WAKE - 0.22, WAKE + 0.2), lift = part(run, WAKE + 0.12, LEAVE + 0.15);
      props.forEach((b, i) => { b.rotation.y += dt * 44 * speed * (i % 3 ? 1 : -1); b.visible = speed < 0.8; });
      haze.uniforms.uClear.value = clamp((speed - 0.25) / 0.5); haze.uniforms.uTurn.value += dt * 19 * speed;
      shade.position.set(gone(run), -0.1005, 0.03 + 0.1 * lift); shade.scale.set(mix(0.9, 1.15, lift), 1, mix(0.8, 1, lift)); (shade.material as T.MeshBasicMaterial).opacity = painted * mix(0.95, 0.5, lift);
    } else if (kind === 'jet') {
      const lit = part(run, WAKE + 0.08, WAKE + 0.34), flash = part(run, WAKE - 0.03, WAKE + 0.05) * (1 - part(run, WAKE + 0.07, WAKE + 0.24));
      [1, -1].forEach((side, i) => {
        flame(i, -0.402, 0.007, side * 0.13, mix(0.05, 0.42, lit) * (1 + 0.03 * Math.sin(run * 71 + i)), 0.03, lit, 0);
        flame(2 + i, -0.43, 0.007, side * 0.13, 0, 0.13, lit * 0.8, 3); flame(4 + i, -0.42, 0.007, side * 0.13, 0, 0.075, flash, 4);
        flame(6 + i, -0.74, 0.007, side * 0.13, gone(run) + 0.02, 0.024, 0.34 * clamp(s / 0.12), 5);
      });
    } else {
      const lit = part(run, WAKE + 0.04, WAKE + 0.16), core = part(run, WAKE - 0.1, WAKE + 0.06), high = gone(run, 2.3), PAD = -0.545;
      [1, -1].forEach((side, i) => { // the fire cannot be longer than the way down to the ground
        flame(i, -0.496, side * 0.0638, 0, Math.min(0.46, 0.06 + high) * (1 + 0.04 * Math.sin(run * 83 + i * 2)), 0.02, lit, 1);
        flame(2 + i, -0.49, side * 0.018, 0.018, Math.min(0.13, 0.05 + high), 0.013, core, 2);
        flame(4 + i, -0.53, side * 0.0638, 0, 0, 0.2, lit * 0.75, 3);
      });
      thick.value = 0.8;
      for (due ||= WAKE + 0.05; due < Math.min(run, GONE); due += Math.min(0.0135, 0.02 / Math.max(0.1, (2.3 * gone(due, 1.3)) / (GONE - LEAVE)))) {
        const n = next, side = n % 2 ? 1 : -1, r = [rand(n), rand(n + 0.3), rand(n + 0.7)], above = gone(due, 2.3);
        if (above < 0.3 && n % 3) puff(due, PAD + 0.03 * r[0], side * (0.05 + 0.05 * r[1]), 0.05 * r[2], 0.03 + 0.16 * r[0], side * (0.35 + 1.15 * r[1]), 0.25 * (r[2] - 0.3), 1.1 + 0.5 * r[2], 0.13 + 0.11 * r[0], 1); // hits the ground and rolls out to both sides
        else puff(due, Math.max(PAD, above - 0.55 - 0.18 * clamp(above * 1.5)), side * 0.062, 0, -0.3 * r[0], side * 0.06 * r[1], 0.05 * (r[2] - 0.5), 1.1 + 0.4 * r[1], 0.075 + 0.05 * r[0], 1.1); // the trail
      }
    }
    if (fire.visible) spot.needsUpdate = jet.needsUpdate = true;
  }
  /** Before a click. `lengths` is how far the vehicle has to go to be off the screen. */
  function reset(lengths: number) { far = lengths; next = due = rear = 0; for (let i = 0; i < PUFFS; i++) life.setX(i, -99); for (let i = 0; i < FIRES; i++) jet.setZ(i, 0); life.needsUpdate = jet.needsUpdate = true; haze.uniforms.uClear.value = 0; }
  return { stage, play, reset };
}
