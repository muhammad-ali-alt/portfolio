// The blueprint the 3D scenes stand on and the camera above it, shared by the Work page (work-mat.ts), the project pages and the CAD library (part.ts).
import * as T from 'three';

export const RAD = Math.PI / 180, UP = new T.Vector3(0, 1, 0);
/** pol: degrees down from straight above, x and y: how far the picture is shifted on the screen, in pixels. */
export interface View { pol: number; look: T.Vector3; dist: number; x: number; y: number }
export interface Box { x: number; y: number; w: number; h: number }

const v = new T.Vector3();
export class Eye {
  W = 1; H = 1;
  constructor(public cam: T.PerspectiveCamera) {}
  size(w: number, h: number) { this.W = w; this.H = h; this.cam.aspect = w / h; this.cam.updateProjectionMatrix(); }
  shoot(az: number, o: View, roll = 0) {
    const { cam, W, H } = this;
    v.set(Math.sin(o.pol * RAD) * Math.sin(az * RAD), Math.cos(o.pol * RAD), Math.sin(o.pol * RAD) * Math.cos(az * RAD));
    cam.position.copy(o.look).addScaledVector(v, o.dist);
    cam.lookAt(o.look);
    if (roll) cam.rotateZ(roll);
    cam.setViewOffset(W, H, -o.x, -o.y, W, H);
    cam.updateMatrixWorld(true);
  }
  /** Where a point lands on the screen, in pixels. */
  see(p: T.Vector3) { v.copy(p).project(this.cam); return [(v.x + 1) * 0.5 * this.W, (1 - v.y) * 0.5 * this.H]; }
  /** The camera distance and shift that fit these points into a box on the screen. */
  fit(points: T.Vector3[], az: number, pol: number, look: T.Vector3, box: Box): View {
    const view = { pol, look, dist: 1, x: 0, y: 0 };
    let near = 0.3, far = 14, b = [0, 0, 0, 0];
    for (let i = 0; i < 24; i++) {
      view.dist = (near + far) / 2;
      this.shoot(az, view);
      const s = points.map((p) => this.see(p));
      b = [Math.min(...s.map((p) => p[0])), Math.max(...s.map((p) => p[0])), Math.min(...s.map((p) => p[1])), Math.max(...s.map((p) => p[1]))];
      if (b[1] - b[0] > box.w || b[3] - b[2] > box.h) near = view.dist; else far = view.dist;
    }
    view.x = box.x + box.w / 2 - (b[0] + b[1]) / 2; view.y = box.y + box.h / 2 - (b[2] + b[3]) / 2;
    return view;
  }
}

export interface Pencil { c: CanvasRenderingContext2D; k: number; X: (u: number) => number; Y: (v: number) => number; css: (x: T.Color, a?: number) => string; NIGHT: T.Color; CHALK: T.Color }
/** A sheet of blueprint paper on the ground, with its grid, the shadow under it and the shadows that fall on it. `write` adds the words. */
export function blueprint(flat: T.Object3D, renderer: T.WebGLRenderer, pen: (name: string) => T.Color) {
  const NIGHT = pen('--night'), CHALK = pen('--chalk');
  const paper = document.createElement('canvas'), dim = document.createElement('canvas');
  const paperMap = new T.CanvasTexture(paper), dimMap = new T.CanvasTexture(dim);
  paperMap.colorSpace = T.SRGBColorSpace; paperMap.anisotropy = renderer.capabilities.getMaxAnisotropy();
  const floor = (material: T.Material, y: number, order: number) => {
    const m = new T.Mesh(new T.PlaneGeometry(1, 1), material);
    m.rotation.x = -Math.PI / 2; m.position.y = y; m.renderOrder = order; m.raycast = () => {};
    flat.add(m);
    return m;
  };
  const under = floor(new T.MeshBasicMaterial({ map: dimMap, transparent: true, depthWrite: false, toneMapped: false }), -0.003, -3);
  const sheet = floor(new T.MeshBasicMaterial({ map: paperMap, toneMapped: false }), -0.001, -2);
  const cast = floor(new T.ShadowMaterial({ color: 0x030b1c, opacity: 0.5 }), 0, -1);
  cast.receiveShadow = true;
  const css = (x: T.Color, a = 1) => { const [r, g, b] = x.clone().convertLinearToSRGB().toArray().map((n) => Math.round(n * 255)); return `rgba(${r},${g},${b},${a})`; };

  return (w: number, d: number, pixels: number, write: (p: Pencil) => void) => {
    const k = pixels / Math.max(w, d), c = paper.getContext('2d')!;
    paper.width = Math.round(w * k); paper.height = Math.round(d * k);
    const X = (u: number) => (u + w / 2) * k, Y = (n: number) => (d / 2 - n) * k;
    c.fillStyle = css(NIGHT); c.fillRect(0, 0, paper.width, paper.height);
    // 10 mm grid, heavier every 50 mm, counted from the middle
    for (const [vertical, half] of [[true, w / 2], [false, d / 2]] as const) for (let n = -Math.floor(half * 100); n <= half * 100; n++) {
      c.fillStyle = css(CHALK, n % 5 ? 0.1 : 0.24);
      if (vertical) c.fillRect(X(n / 100) - 1, 0, 2, paper.height); else c.fillRect(0, Y(n / 100) - 1, paper.width, 2);
    }
    write({ c, k, X, Y, css, NIGHT, CHALK });
    paperMap.dispose(); paperMap.needsUpdate = true;
    // a soft dark edge, so the paper lies on the page
    const edge = Math.min(0.05, Math.max(w, d) / 6);
    const e = dim.getContext('2d')!; dim.width = 512; dim.height = Math.round((512 * (d + 2 * edge)) / (w + 2 * edge));
    const mx = (edge * 512) / (w + 2 * edge);
    e.shadowColor = 'rgba(28,20,12,.55)'; e.shadowBlur = mx * 0.7; e.shadowOffsetY = mx * 0.25; e.fillStyle = '#1c140c'; e.fillRect(mx, mx, 512 - 2 * mx, dim.height - 2 * mx);
    dimMap.dispose(); dimMap.needsUpdate = true;
    sheet.scale.set(w, d, 1); cast.scale.set(w, d, 1); sheet.position.y = -edge / 50; under.position.y = -edge * 0.06; // a small sheet is as thin as a big one
    under.scale.set(w + 2 * edge, d + 2 * edge, 1);
  };
}
