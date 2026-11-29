// Decode the arm GLB and write every part's world-space vertices (mm) to JSON.
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { MeshoptDecoder } from 'meshoptimizer';
import fs from 'fs';
await MeshoptDecoder.ready;
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.decoder': MeshoptDecoder });
const doc = await io.read('public/models/robotic-arm-assembly.glb');
const out = {};
for (const node of doc.getRoot().listNodes()) {
  const mesh = node.getMesh(); if (!mesh) continue;
  const M = node.getWorldMatrix();
  const pts = [];
  for (const prim of mesh.listPrimitives()) {
    const pos = prim.getAttribute('POSITION'); const idx = prim.getIndices();
    const v = [];
    for (let i = 0; i < pos.getCount(); i++) { const p = pos.getElement(i, []); const x = M[0]*p[0]+M[4]*p[1]+M[8]*p[2]+M[12], y = M[1]*p[0]+M[5]*p[1]+M[9]*p[2]+M[13], z = M[2]*p[0]+M[6]*p[1]+M[10]*p[2]+M[14]; v.push([x*1000, y*1000, z*1000]); }
    const tris = idx ? Array.from(idx.getArray()) : [...Array(pos.getCount()).keys()];
    out[node.getName()] = (out[node.getName()] || { v: [], t: [] });
    const off = out[node.getName()].v.length; out[node.getName()].v.push(...v); out[node.getName()].t.push(...tris.map(t => t + off));
  }
}
fs.writeFileSync(process.argv[2], JSON.stringify(out));
for (const [k, o] of Object.entries(out)) console.log(k, o.v.length, 'verts', o.t.length / 3, 'tris');
