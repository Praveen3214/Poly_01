// Builds assets/hair.glb: hairstyles for Titan Clash's human fighters, from Quaternius's Universal Base Characters
// (standard, CC0), the same pack the fighters' bodies come from.
//   long    Hair_Long, made for the female body (Sera)
//   buzzed  Hair_Buzzed, made for the male body (Bram)
//   beard   Hair_Beard, made for the male body (Bram)
// The pack rigs each hairstyle to the head bone of its own skeleton; here the skeleton goes and only the mesh stays,
// in the body's rest space. The game hangs it from its own head bone. Each style's node keeps, in extras.eyes, the
// centres of the left and right eye of the body it was made for, so the game can line it up with the eyes it has.
// Textures become 512 px WebP and everything is meshopt-compressed (the game decodes it with vendor/meshopt_decoder.js).
// Run with Node 22 and glTF-Transform 4.5 (@gltf-transform/core, extensions, functions), meshoptimizer and sharp
// installed next to this script:
//   node tools/hair-models.mjs
import { NodeIO, Document } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { mergeDocuments, prune, dedup, unpartition, textureCompress, meshopt } from '@gltf-transform/functions';
import { MeshoptEncoder, MeshoptDecoder } from 'meshoptimizer';
import sharp from 'sharp';
import fs from 'fs';

const PACK = '/home/user/aribornstein/portal-boxing/assets/source/quaternius/base/Universal Base Characters[Standard]/';
const HAIR = PACK + 'Hairstyles/Rigged to Head Bone/glTF (Godot -Unreal)/';
const BODY = PACK + 'Base Characters/Godot - UE/';
const OUT = new URL('../assets/hair.glb', import.meta.url).pathname;
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.encoder': MeshoptEncoder, 'meshopt.decoder': MeshoptDecoder });
await MeshoptEncoder.ready; await MeshoptDecoder.ready;

// the name the game uses -> [source file, body it was made for]
const STYLES = { long: ['Hair_Long', 'Female'], buzzed: ['Hair_Buzzed', 'Male'], beard: ['Hair_Beard', 'Male'] };

// the centres of a body's eyes (left = +x, right = -x), read straight from the body's file (only the positions are read)
function eyes(body) {
  const j = JSON.parse(fs.readFileSync(BODY + 'Superhero_' + body + '_FullBody.gltf', 'utf8')), bin = fs.readFileSync(BODY + j.buffers[0].uri);
  const mat = j.materials.findIndex(m => /Eyes/.test(m.name)), out = [[0, 0, 0], [0, 0, 0]], n = [0, 0];
  for (const node of j.nodes) {
    if (node.mesh == null) continue;
    if (node.translation || node.rotation || node.scale || node.matrix) throw Error('a moved mesh node: ' + node.name);
    for (const p of j.meshes[node.mesh].primitives) {
      if (p.material !== mat) continue;
      const a = j.accessors[p.attributes.POSITION], v = j.bufferViews[a.bufferView];
      if (a.componentType !== 5126 || a.type !== 'VEC3') throw Error('unexpected eye positions');
      const f = new Float32Array(bin.buffer.slice(bin.byteOffset + (v.byteOffset || 0) + (a.byteOffset || 0)), 0, a.count * 3), st = (v.byteStride || 12) / 4;
      for (let i = 0; i < a.count; i++) { const s = f[i * st] > 0 ? 0 : 1; for (let k = 0; k < 3; k++) out[s][k] += f[i * st + k]; n[s]++; }
    }
  }
  if (!n[0] || !n[1]) throw Error('no eyes in ' + body);
  return out.map((e, s) => e.map(x => +(x / n[s]).toFixed(5)));
}

const doc = new Document(); doc.createBuffer(); const scene = doc.createScene('hair');
for (const [name, [file, body]] of Object.entries(STYLES)) {
  const part = await io.read(HAIR + file + '.gltf');
  const map = mergeDocuments(doc, part);
  const src = part.getRoot().listNodes().filter(n => n.getMesh());
  if (src.length !== 1) throw Error(file + ': expected one mesh');
  const n0 = src[0]; if (n0.getTranslation().some(x => x) || n0.getScale().some(x => x !== 1)) throw Error(file + ': moved mesh node');
  const mesh = map.get(n0.getMesh()).setName(name);
  for (const p of mesh.listPrimitives()) { for (const a of ['JOINTS_0', 'WEIGHTS_0']) p.setAttribute(a, null); p.getMaterial().setName('Hair_' + name); }
  scene.addChild(doc.createNode(name).setMesh(mesh).setExtras({ eyes: eyes(body), body }));
  for (const s of part.getRoot().listScenes()) map.get(s).dispose();
}
// the pack's skeletons and skins
for (const s of doc.getRoot().listSkins()) s.dispose();
doc.getRoot().setDefaultScene(scene);
await doc.transform(unpartition(), prune(), dedup(), textureCompress({ encoder: sharp, targetFormat: 'webp', resize: [512, 512], quality: 88 }),
  meshopt({ encoder: MeshoptEncoder, level: 'medium', quantizationVolume: 'mesh', quantizePosition: 14, quantizeTexcoord: 12, quantizeNormal: 8 }));
await io.write(OUT, doc);
const tris = doc.getRoot().listMeshes().reduce((n, m) => n + m.listPrimitives().reduce((k, p) => k + p.getIndices().getCount() / 3, 0), 0);
console.log('wrote', OUT, (fs.statSync(OUT).size / 1024).toFixed(0) + ' KB;', tris, 'triangles;', doc.getRoot().listTextures().length, 'textures;',
  scene.listChildren().map(n => n.getName() + ' ' + JSON.stringify(n.getExtras().eyes)).join('; '));
