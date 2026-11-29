// Run from the repo root: node tools/build-assembly.cjs [export.glb]
// Rebuilds the uncolored assembly (one node and one material per part) and the part
// positions file. Then run tools/paint-arm.mjs on it to color it.
// Rebuild the assembly: one named material per part, parts kept separate, meshopt compressed.
// Also writes each part's world position for the viewer's hotspots.
const { NodeIO, getBounds } = require('@gltf-transform/core');
const { ALL_EXTENSIONS, EXTMeshoptCompression } = require('@gltf-transform/extensions');
const { dedup, weld, prune, simplify, quantize, reorder } = require('@gltf-transform/functions');
const { MeshoptDecoder, MeshoptEncoder, MeshoptSimplifier } = require('meshoptimizer');
const fs = require('fs');
(async () => {
  await Promise.all([MeshoptDecoder.ready, MeshoptEncoder.ready, MeshoptSimplifier.ready]);
  const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.decoder': MeshoptDecoder, 'meshopt.encoder': MeshoptEncoder });
  const doc = await io.read(process.argv[2] || 'tools/source/solidworks-assembly-export.glb');
  const root = doc.getRoot();
  const mats = {};
  const parts = {};
  for (const node of root.listNodes()) {
    const mesh = node.getMesh(); if (!mesh) continue;
    const name = node.getName().replace(/-\d+$/, ''); // "grip-2" -> "grip"
    if (!mats[name]) {
      mats[name] = doc.createMaterial(name).setBaseColorFactor([0.62, 0.64, 0.67, 1]).setMetallicFactor(0.15).setRoughnessFactor(0.5);
    }
    // each node gets its own mesh copy so materials never collide between parts
    const own = mesh.clone(); node.setMesh(own);
    for (const prim of own.listPrimitives()) prim.setMaterial(mats[name]);
    const b = getBounds(node);
    const c = [0, 1, 2].map((k) => (b.min[k] + b.max[k]) / 2);
    (parts[name] ??= []).push({ node: node.getName(), center: c, min: b.min, max: b.max });
  }
  for (const m of root.listMaterials()) if (!Object.values(mats).includes(m)) m.dispose();
  for (const c of root.listCameras()) c.dispose();
  await doc.transform(dedup({ propertyTypes: ['Accessor'] }), weld(), simplify({ simplifier: MeshoptSimplifier, error: 0.0003 }), reorder({ encoder: MeshoptEncoder }), prune());
  doc.createExtension(EXTMeshoptCompression).setRequired(true).setEncoderOptions({ method: EXTMeshoptCompression.EncoderMethod.FILTER });
  await io.write('public/models/robotic-arm-assembly.glb', doc);
  const sb = getBounds(root.listScenes()[0]);
  fs.mkdirSync('/home/user/portfolio/src/data/model-parts', { recursive: true });
  fs.writeFileSync('src/data/model-parts/robotic-arm-assembly.json', JSON.stringify({ bounds: sb, parts }, null, 2));
  console.log(Object.entries(parts).map(([k, v]) => `${k}: ${v.length}x center ${v[0].center.map((x) => x.toFixed(3)).join(',')}`).join('\n'));
  console.log('scene bounds', sb.min.map((x) => x.toFixed(3)), sb.max.map((x) => x.toFixed(3)));
})();
