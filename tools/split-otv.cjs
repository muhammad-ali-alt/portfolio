// Takes the four wheels out of the vehicle model so they can spin (src/scripts/drive.ts): one solid mesh in, body and four wheels out.
// Nothing moves or changes color. Run once on a new export: node tools/split-otv.cjs <in.glb> <out.glb>
const { NodeIO } = require('@gltf-transform/core'), { ALL_EXTENSIONS } = require('@gltf-transform/extensions'), { reorder } = require('@gltf-transform/functions'), { MeshoptDecoder, MeshoptEncoder } = require('meshoptimizer');
const [from, to] = process.argv.slice(2);
// where the wheels are in the CAD, in millimeters: x forward, y to the left
const WHEELS = { 'Wheel front right': [3, 13, 17], 'Wheel front left': [3, 217, 17], 'Wheel rear right': [-142, 20, 24], 'Wheel rear left': [-142, 209, 24] };
(async () => {
  await MeshoptDecoder.ready; await MeshoptEncoder.ready;
  const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.decoder': MeshoptDecoder, 'meshopt.encoder': MeshoptEncoder });
  const doc = await io.read(from), node = doc.getRoot().listNodes()[0], prim = node.getMesh().listPrimitives()[0], pos = prim.getAttribute('POSITION'), index = prim.getIndices().getArray(), M = node.getWorldMatrix();
  if (doc.getRoot().listNodes().length !== 1) throw new Error('already split');
  // pieces: triangles that share a corner belong together
  const up = Int32Array.from({ length: pos.getCount() }, (_, i) => i), find = (i) => { while (up[i] !== i) i = up[i] = up[up[i]]; return i; }, first = new Map(), v = [];
  for (let i = 0; i < up.length; i++) { const k = pos.getElement(i, v).join(); if (first.has(k)) up[find(i)] = find(first.get(k)); else first.set(k, i); }
  for (let i = 0; i < index.length; i += 3) { up[find(index[i + 1])] = find(index[i]); up[find(index[i + 2])] = find(index[i]); }
  const room = new Map(), mm = (i) => { pos.getElement(i, v); return [0, 1, 2].map((r) => (M[r] * v[0] + M[4 + r] * v[1] + M[8 + r] * v[2] + M[12 + r]) * 1000); };
  for (const i of index) { const k = find(i), p = mm(i), b = room.get(k) ?? [[1e9, 1e9, 1e9], [-1e9, -1e9, -1e9]]; p.forEach((x, r) => { b[0][r] = Math.min(b[0][r], x); b[1][r] = Math.max(b[1][r], x); }); room.set(k, b); }
  const owner = (k) => { const [a, b] = room.get(k); return Object.keys(WHEELS).find((n) => { const [x, y, half] = WHEELS[n]; return a[0] > x - 35 && b[0] < x + 35 && a[1] > y - half && b[1] < y + half && a[2] < -50 && b[2] < -40; }) ?? 'Body'; };
  const groups = { Body: [] }; Object.keys(WHEELS).forEach((n) => (groups[n] = []));
  for (let i = 0; i < index.length; i += 3) groups[owner(find(index[i]))].push(index[i], index[i + 1], index[i + 2]);
  const scene = doc.getRoot().listScenes()[0], buffer = doc.getRoot().listBuffers()[0];
  for (const [name, list] of Object.entries(groups)) {
    const used = new Map(), small = list.map((i) => used.get(i) ?? (used.set(i, used.size), used.size - 1)), p = doc.createPrimitive().setMaterial(prim.getMaterial());
    p.setIndices(doc.createAccessor().setType('SCALAR').setArray(used.size > 65535 ? new Uint32Array(small) : new Uint16Array(small)).setBuffer(buffer));
    for (const s of prim.listSemantics()) {
      const a = prim.getAttribute(s), n = a.getElementSize(), old = a.getArray(), array = new old.constructor(used.size * n);
      for (const [i, j] of used) for (let c = 0; c < n; c++) array[j * n + c] = old[i * n + c];
      p.setAttribute(s, doc.createAccessor().setType(a.getType()).setNormalized(a.getNormalized()).setArray(array).setBuffer(buffer));
    }
    scene.addChild(doc.createNode(name).setMatrix(node.getMatrix()).setMesh(doc.createMesh(name).addPrimitive(p)));
    console.log(name, list.length / 3, 'triangles');
  }
  const mesh = node.getMesh(); [prim.getIndices(), ...prim.listAttributes()].forEach((a) => a.dispose()); prim.dispose(); mesh.dispose(); node.dispose();
  await doc.transform(reorder({ encoder: MeshoptEncoder, target: 'size' }));
  await io.write(to, doc);
})();
