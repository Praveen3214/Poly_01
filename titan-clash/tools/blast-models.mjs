// Builds the Blast Maze models from KayKit packs (CC0, Kay Lousberg):
//   blast-maze/models/bot1.glb, bot2.glb   the two firework bots (Robot One and Robot Two), on KayKit's medium skeleton
//   blast-maze/models/moves.glb            the moves both bots share (skeleton and animation only, no mesh)
//   blast-maze/models/props.glb            the maze and the garden: wooden crates, barrels, wall blocks, stone lanterns,
//                                          pine trees, fences, lantern posts, benches, pumpkins
// Textures become 512 px WebP and everything is meshopt-compressed.
// Run with Node 22 and glTF-Transform 4.5 (@gltf-transform/core, extensions, functions), meshoptimizer and sharp
// installed next to this script:
//   node tools/blast-models.mjs
import { NodeIO, Document } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { mergeDocuments, prune, dedup, resample, weld, unpartition, simplify, textureCompress, meshopt } from '@gltf-transform/functions';
import { MeshoptSimplifier, MeshoptEncoder, MeshoptDecoder } from 'meshoptimizer';
import sharp from 'sharp';
import fs from 'fs';

const KK = '/home/user/georgeqle/assets-kaykit-3d-characters/assets/kaykit/';
const PACKS = '/home/user/kaykit-game-assets/';
const DUN = PACKS + 'kaykit-dungeon-remastered-1.0/addons/kaykit_dungeon_remastered/Assets/gltf/';
const HAL = PACKS + 'kaykit-halloween-bits-1.0/addons/kaykit_halloween_bits/Assets/gltf/';
const REST = PACKS + 'kaykit-restaurant-bits-1.0/addons/kaykit_restaurant_bits/Assets/gltf/';
const HEX = PACKS + 'kaykit-medieval-hexagon-pack-1.0/addons/kaykit_medieval_hexagon_pack/Assets/gltf/decoration/nature/';
const OUT = new URL('../blast-maze/models/', import.meta.url).pathname;
fs.mkdirSync(OUT, { recursive: true });
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.encoder': MeshoptEncoder, 'meshopt.decoder': MeshoptDecoder });
await MeshoptSimplifier.ready; await MeshoptEncoder.ready; await MeshoptDecoder.ready;
// one quantization volume per bot keeps its parts on one skin, so they still merge into one mesh in the game
const squeeze = (vol = 'scene') => meshopt({ encoder: MeshoptEncoder, level: 'medium', quantizationVolume: vol, quantizePosition: 14, quantizeTexcoord: 12, quantizeNormal: 8, quantizeWeight: 8 });

const BOTS = {
  bot1: 'mystery-monthly-series-4/12 - June 2024 - Robot/characters/Robot_One.glb',
  bot2: 'mystery-monthly-series-4/12 - June 2024 - Robot/characters/Robot_Two.glb'
};
const TRIS = 6000;
const tris = doc => doc.getRoot().listMeshes().reduce((n, m) => n + m.listPrimitives().reduce((k, p) => k + (p.getIndices() ? p.getIndices().getCount() : p.getAttribute('POSITION').getCount()) / 3, 0), 0);
async function bot(name, src) {
  const doc = await io.read(KK + src);
  for (const a of doc.getRoot().listAnimations()) a.dispose();
  const before = tris(doc);
  await doc.transform(weld());
  if (before > TRIS) await doc.transform(simplify({ simplifier: MeshoptSimplifier, ratio: TRIS / before, error: 0.01, lockBorder: true }));
  await doc.transform(textureCompress({ encoder: sharp, targetFormat: 'webp', resize: [512, 512], quality: 90 }), dedup(), prune({ keepLeaves: true }), squeeze());
  await io.write(OUT + name + '.glb', doc);
  return [before, tris(doc)];
}

// moves: name in the game -> [file, clip]
const MOVES = {
  idle: ['General', 'Idle_A'], run: ['MovementBasic', 'Running_A'], walk: ['MovementBasic', 'Walking_A'], place: ['General', 'PickUp'],
  die: ['General', 'Death_A'], hit: ['General', 'Hit_A'], cheer: ['Simulation', 'Cheering'], spawn: ['General', 'Spawn_Ground']
};
async function moves() {
  const AN = KK + 'character-animations-1.1/Animations/gltf/Rig_Medium/Rig_Medium_';
  const doc = new Document(); const buf = doc.createBuffer(); const scene = doc.createScene('rig');
  let names = null; const files = {};
  for (const [game, [file, clip]] of Object.entries(MOVES)) {
    const src = files[file] = files[file] || await io.read(AN + file + '.glb');
    if (!names) { // the skeleton, copied once from the first file
      names = new Map();
      const copy = (n, parent) => { const c = doc.createNode(n.getName()).setTranslation(n.getTranslation()).setRotation(n.getRotation()).setScale(n.getScale()); names.set(n.getName(), c); parent.addChild(c); for (const k of n.listChildren()) copy(k, c); };
      for (const n of src.getRoot().listScenes()[0].listChildren()) if (!n.getMesh()) copy(n, scene);
    }
    const a = src.getRoot().listAnimations().find(x => x.getName() === clip); if (!a) throw new Error('no clip ' + clip);
    const out = doc.createAnimation(game), acc = new Map();
    const cp = s => { if (!acc.has(s)) acc.set(s, doc.createAccessor().setType(s.getType()).setArray(s.getArray().slice()).setBuffer(buf)); return acc.get(s); };
    for (const ch of a.listChannels()) {
      const t = names.get(ch.getTargetNode().getName()); if (!t) continue;
      const sm = ch.getSampler(), s2 = doc.createAnimationSampler().setInput(cp(sm.getInput())).setOutput(cp(sm.getOutput())).setInterpolation(sm.getInterpolation());
      out.addSampler(s2).addChannel(doc.createAnimationChannel().setTargetNode(t).setTargetPath(ch.getTargetPath()).setSampler(s2));
    }
  }
  doc.getRoot().setDefaultScene(scene);
  await doc.transform(resample({ tolerance: 2e-4 }), dedup(), prune({ keepLeaves: true }), squeeze('mesh'));
  await io.write(OUT + 'moves.glb', doc);
}

// maze and garden pieces: the name the game uses -> source file
const PROPS = {
  crate: REST + 'crate.gltf', lid: REST + 'crate_lid.gltf', carrots: REST + 'crate_carrots.gltf', barrel: DUN + 'barrel_large.gltf.glb', block: DUN + 'wall_half.gltf.glb', shrine: HAL + 'shrine.gltf',
  pineO: HAL + 'tree_pine_orange_large.gltf', pineO2: HAL + 'tree_pine_orange_medium.gltf', pineY: HAL + 'tree_pine_yellow_medium.gltf', pineY2: HAL + 'tree_pine_yellow_large.gltf',
  trees: HEX + 'trees_B_medium.gltf', tree: HEX + 'tree_single_A.gltf',
  fence: HAL + 'fence.gltf', fencePost: HAL + 'fence_pillar.gltf', postLantern: HAL + 'post_lantern.gltf', lantern: HAL + 'lantern_standing.gltf',
  bench: HAL + 'bench.gltf', pumpkin: HAL + 'pumpkin_orange.gltf', pumpkinY: HAL + 'pumpkin_yellow_small.gltf', arch: HAL + 'arch.gltf', path: HAL + 'path_A.gltf'
};
async function props() {
  const doc = new Document(); doc.createBuffer(); const scene = doc.createScene('props');
  for (const [name, src] of Object.entries(PROPS)) {
    const part = await io.read(src);
    const map = mergeDocuments(doc, part), s = map.get(part.getRoot().listScenes()[0]), holder = doc.createNode(name);
    for (const n of s.listChildren()) { s.removeChild(n); holder.addChild(n); }
    scene.addChild(holder); s.dispose();
  }
  doc.getRoot().setDefaultScene(scene);
  await doc.transform(unpartition(), dedup(), weld(), prune(), textureCompress({ encoder: sharp, targetFormat: 'webp', resize: [512, 512], quality: 90 }), squeeze('mesh'));
  await io.write(OUT + 'props.glb', doc);
  console.log('props tris', tris(doc), 'textures', doc.getRoot().listTextures().length, 'materials', doc.getRoot().listMaterials().map(m => m.getName()).join(' '));
}

for (const [n, src] of Object.entries(BOTS)) { const [a, b] = await bot(n, src); console.log(n, a, '->', b, 'tris', (fs.statSync(OUT + n + '.glb').size / 1024).toFixed(0) + ' KB'); }
await moves(); await props();
for (const f of ['moves.glb', 'props.glb']) console.log(f, (fs.statSync(OUT + f).size / 1024).toFixed(0) + ' KB');
