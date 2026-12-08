// Builds assets/fighters.glb: the Titan Clash fighters' bodies, skeleton and moves.
//   - The moves and skeleton come from the fighter model that tools/bake.mjs makes (Quaternius Universal Animation
//     Library skeleton, with its moves and KayKit moves mapped onto it). Pass that file as the first argument. (The
//     game used to load that model itself, base64-encoded, as assets/fighter-glb.js; git history still has it, and a
//     .js file like it is read too.)
//   - The bodies are the two from Quaternius's Universal Base Characters (standard, CC0): the male one for most
//     fighters and the female one for Kira. They come rigged for the same skeleton under other bone names, so each body
//     gets its own copy of the skeleton with the joints moved to fit it, and its skin weights renamed to match.
//     The female copy's bones are saved as "F-<name>"; the game drops the prefix after loading.
//   - Only the hips (and the root) keep position keys; the other bones' position keys would pull the joints back to
//     the old mannequin's proportions.
// Textures become WebP, everything is meshopt-compressed (the game decodes it with vendor/meshopt_decoder.js).
// Run with Node 22, three.js 0.170.0, glTF-Transform 4.5 (core, extensions, functions), meshoptimizer and sharp
// installed next to this script:
//   node tools/fighter-bodies.mjs fighter.glb
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { mergeDocuments, prune, dedup, unpartition, textureCompress, meshopt } from '@gltf-transform/functions';
import { MeshoptEncoder, MeshoptDecoder } from 'meshoptimizer';
import * as THREE from 'three';
import sharp from 'sharp';
import fs from 'fs';
import path from 'path';
import os from 'os';

const PACK = '/home/user/aribornstein/portal-boxing/assets/source/quaternius/base/Universal Base Characters[Standard]/Base Characters/';
const OUT = new URL('../assets/fighters.glb', import.meta.url).pathname;
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.encoder': MeshoptEncoder, 'meshopt.decoder': MeshoptDecoder });
await MeshoptEncoder.ready; await MeshoptDecoder.ready;

// the skeleton and moves
if (!process.argv[2]) throw Error('usage: node tools/fighter-bodies.mjs <fighter.glb from tools/bake.mjs>');
let src = fs.readFileSync(process.argv[2]);
if (process.argv[2].endsWith('.js')) src = Buffer.from(src.toString('utf8').match(/"([A-Za-z0-9+/=]+)"/)[1], 'base64');
const doc = await io.readBinary(new Uint8Array(src));
const root = doc.getRoot(), skin = root.listSkins()[0], joints = skin.listJoints();
const byName = new Map(joints.map(j => [j.getName(), j]));

// the bodies, with references to files the pack does not include taken out (and the eyes' and brows' normal maps,
// too small to matter), and the light skin used
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'tc-bodies-'));
async function body(file, light) {
  const j = JSON.parse(fs.readFileSync(PACK + 'Godot - UE/' + file + '.gltf', 'utf8'));
  for (const f of [j.buffers[0].uri, ...j.images.map(i => i.uri)]) if (fs.existsSync(PACK + 'Godot - UE/' + f)) fs.copyFileSync(PACK + 'Godot - UE/' + f, path.join(tmp, f));
  const missing = new Set(j.images.map((im, i) => fs.existsSync(path.join(tmp, im.uri)) ? -1 : i).filter(i => i >= 0));
  for (const m of j.materials) { if (m.normalTexture && (missing.has(j.textures[m.normalTexture.index].source) || !/Superhero/.test(m.name))) delete m.normalTexture; delete m.pbrMetallicRoughness.metallicRoughnessTexture; }
  // (an image no material uses any more is pointed at one that exists; it is pruned before saving)
  const some = j.images.find((im, i) => !missing.has(i)).uri; for (const i of missing) j.images[i].uri = some;
  const bodyMat = j.materials.find(m => /Superhero/.test(m.name)), img = j.images[j.textures[bodyMat.pbrMetallicRoughness.baseColorTexture.index].source];
  fs.copyFileSync(PACK + 'Textures/' + light, path.join(tmp, light)); img.uri = light;
  fs.writeFileSync(path.join(tmp, file + '.gltf'), JSON.stringify(j));
  return io.read(path.join(tmp, file + '.gltf'));
}

// the pack's bone names, and the skeleton's (saved without the dots: DEF-spine001, DEF-upper_armL)
const NAME = n => NAME_(n).replace(/\./g, '');
const NAME_ = n => {
  if (n === 'root') return 'root';
  const m = n.match(/^(\w+?)_(\d\d)(?:_leaf)?_([lr])$/); // fingers: index_01_l ... index_04_leaf_l (the tip goes to the last joint)
  if (m) { const k = Math.min(3, +m[2]); return (m[1] === 'thumb' ? 'DEF-thumb.0' : 'DEF-f_' + m[1] + '.0') + k + '.' + m[3].toUpperCase(); }
  const s = n.match(/_([lr])$/), side = s ? '.' + s[1].toUpperCase() : '', b = n.replace(/(_leaf)?_[lr]$/, '');
  const T = { pelvis: 'DEF-hips', spine_01: 'DEF-spine.001', spine_02: 'DEF-spine.002', spine_03: 'DEF-spine.003', neck_01: 'DEF-neck', Head: 'DEF-head',
    clavicle: 'DEF-shoulder', upperarm: 'DEF-upper_arm', lowerarm: 'DEF-forearm', hand: 'DEF-hand', thigh: 'DEF-thigh', calf: 'DEF-shin', foot: 'DEF-foot', ball: 'DEF-toe' };
  if (!T[b]) throw Error('no match for bone ' + n);
  return T[b] + side;
};

const M4 = a => new THREE.Matrix4().fromArray(a);
const local = n => new THREE.Matrix4().compose(new THREE.Vector3(...n.getTranslation()), new THREE.Quaternion(...n.getRotation()), new THREE.Vector3(...n.getScale()));
const parentOf = n => n.getParentNode();

// fit a skeleton (the original joints, or a copy of them) to a body: each joint moves to where the body's own joint is
function fit(B, list) {
  const bskin = B.getRoot().listSkins()[0], ibm = bskin.getInverseBindMatrices().getArray(), want = new Map();
  bskin.listJoints().forEach((j, i) => { const n = j.getName(); if (/leaf/.test(n) || n === 'root') return; want.set(NAME(n), new THREE.Vector3().setFromMatrixPosition(M4(Array.from(ibm.slice(i * 16, i * 16 + 16))).invert())); });
  const world = new Map();
  const W = n => { if (world.has(n)) return world.get(n); const p = parentOf(n); const w = (p ? W(p) : new THREE.Matrix4()).clone().multiply(local(n)); world.set(n, w); return w; };
  // top down, so each parent has moved before its children
  const order = []; const visit = n => { order.push(n); n.listChildren().forEach(visit); }; visit(list[0]);
  const name = n => n.getName().replace(/^F-/, '');
  for (const n of order) {
    const p = want.get(name(n)); if (!p || !list.includes(n)) continue;
    const pw = parentOf(n) ? W(parentOf(n)) : new THREE.Matrix4();
    n.setTranslation(p.clone().applyMatrix4(pw.clone().invert()).toArray());
    world.clear();
  }
  // the bind matrices: every joint as it now stands
  const out = new Float32Array(list.length * 16); list.forEach((n, i) => out.set(W(n).clone().invert().toArray(), i * 16));
  return { ibm: out, want };
}

// a copy of the skeleton for the second body, under its own names
function copySkeleton(prefix) {
  const map = new Map();
  const copy = n => { const c = doc.createNode(prefix + n.getName()).setTranslation(n.getTranslation()).setRotation(n.getRotation()).setScale(n.getScale()); map.set(n, c); n.listChildren().forEach(k => { if (joints.includes(k)) c.addChild(copy(k)); }); return c; };
  const top = copy(joints[0]);
  return { top, list: joints.map(j => map.get(j)) };
}

const rig = root.listNodes().find(n => n.getName() === 'Rig'), scene = root.listScenes()[0];
// the old mannequin goes
for (const n of rig.listChildren()) if (!joints.includes(n)) { n.listChildren().forEach(c => c.dispose()); n.getMesh() && n.getMesh().dispose(); n.dispose(); }
rig.setName('Male');

async function dress(tag, file, light, list, holder) {
  const B = await body(file, light);
  const { ibm, want } = fit(B, list);
  const bjoints = B.getRoot().listSkins()[0].listJoints().map(j => j.getName());
  const remap = bjoints.map(n => list.findIndex(j => j.getName().replace(/^F-/, '') === NAME(n)));
  if (remap.some(i => i < 0)) throw Error('unmapped bone');
  // name the parts so the game can find them: <tag>_Body, <tag>_Eyes, <tag>_Brows
  for (const n of B.getRoot().listNodes()) if (n.getMesh()) {
    const mesh = n.getMesh(), mat = mesh.listPrimitives()[0].getMaterial().getName();
    const part = /Superhero/.test(mat) ? 'Body' : /Eyes/.test(mat) ? 'Eyes' : 'Brows';
    mesh.setName(tag + '_' + part); n.setName(tag + '_' + part); mesh.listPrimitives()[0].getMaterial().setName(tag + '_' + part);
  }
  const map = mergeDocuments(doc, B);
  const s = doc.createSkin(tag + '_Skin').setSkeleton(list[0]).setInverseBindMatrices(doc.createAccessor().setType('MAT4').setArray(ibm).setBuffer(root.listBuffers()[0]));
  list.forEach(j => s.addJoint(j));
  for (const n of B.getRoot().listNodes()) if (n.getMesh()) {
    const mesh = map.get(n.getMesh());
    for (const p of mesh.listPrimitives()) {
      const J = p.getAttribute('JOINTS_0'), a = J.getArray(), out = new Uint8Array(a.length);
      for (let i = 0; i < a.length; i++) out[i] = remap[a[i]];
      p.setAttribute('JOINTS_0', doc.createAccessor().setType('VEC4').setArray(out).setBuffer(root.listBuffers()[0]));
    }
    holder.addChild(doc.createNode(n.getName()).setMesh(mesh).setSkin(s));
  }
  // the pack's own skeleton, scene and skin are not needed
  for (const sc of B.getRoot().listScenes()) map.get(sc).dispose();
  for (const n of B.getRoot().listNodes()) { const m = map.get(n); if (m && !m.isDisposed()) m.dispose(); }
  for (const k of B.getRoot().listSkins()) map.get(k).dispose();
  return want;
}

const hips = joints.find(j => j.getName() === 'DEF-hips'), hip0 = hips.getTranslation()[2];
const wantM = await dress('M', 'Superhero_Male_FullBody', 'T_Superhero_Male_Ligh.png', joints, rig);
const female = doc.createNode('Female'), F = copySkeleton('F-'); female.addChild(F.top); scene.addChild(female);
await dress('F', 'Superhero_Female_FullBody', 'T_Superhero_Female_Light_BaseColor.png', F.list, female);

// moves: keep the hips' and root's position keys only, and scale the hips' height to the male body
const hip1 = hips.getTranslation()[2];
for (const a of root.listAnimations()) for (const c of a.listChannels()) {
  const n = c.getTargetNode(), path_ = c.getTargetPath();
  if (path_ === 'translation' && n !== hips && n.getName() !== 'root') { const s = c.getSampler(); c.dispose(); if (!s.listParents().some(p => p.propertyType === 'AnimationChannel')) s.dispose(); continue; }
  if (path_ === 'translation' && n === hips) { const out = c.getSampler().getOutput(), v = out.getArray().slice(); for (let i = 2; i < v.length; i += 3) v[i] *= hip1 / hip0; c.getSampler().setOutput(doc.createAccessor().setType('VEC3').setArray(v).setBuffer(root.listBuffers()[0])); }
}
console.log('hips', hip0.toFixed(3), '->', hip1.toFixed(3));

await doc.transform(
  unpartition(), prune(), dedup(),
  textureCompress({ encoder: sharp, targetFormat: 'webp', slots: /baseColor/, pattern: /Superhero/, resize: [1024, 1024], quality: 86 }),
  textureCompress({ encoder: sharp, targetFormat: 'webp', slots: /normal/, resize: [512, 512], quality: 88 }),
  textureCompress({ encoder: sharp, targetFormat: 'webp', pattern: /Eye|Hair/, resize: [256, 256], quality: 88 }),
  meshopt({ encoder: MeshoptEncoder, level: 'medium', quantizationVolume: 'scene', quantizePosition: 14, quantizeTexcoord: 12, quantizeNormal: 8, quantizeWeight: 8 }),
);
await io.write(OUT, doc);
fs.rmSync(tmp, { recursive: true });
console.log('wrote', OUT, fs.statSync(OUT).size, 'bytes;', root.listAnimations().length, 'moves;', root.listTextures().map(t => t.getName() || t.getURI() + ' ' + t.getImage().length).join(', '));
