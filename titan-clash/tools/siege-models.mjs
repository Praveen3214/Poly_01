// Builds the Siege Rush models from KayKit packs (CC0, Kay Lousberg) and one Quaternius model (CC0):
//   siege-rush/models/world.glb    keeps, towers, the catapult, rubble, a fence, trees, rocks, flags, props, and the
//                                  ram's log and barn-door roof
//   siege-rush/models/<name>.glb   knight, rogue (hooded) and barbarian, each with only the parts and moves the game uses
//   siege-rush/models/hawk.glb     Quaternius's eagle (Animal Pack Vol.2), simplified, with its flying move
// Textures become WebP and everything is meshopt-compressed (the game decodes it with vendor/meshopt_decoder.js).
// The eagle comes as FBX; it was turned into glTF first with three.js 0.170's FBXLoader and GLTFExporter, giving its
// four parts plain colours (the FBX's own were lost), and EAGLE below points at that file.
// Run with Node 22 and glTF-Transform 4.5 (@gltf-transform/core, extensions, functions), meshoptimizer and sharp
// installed next to this script:
//   node tools/siege-models.mjs
import { NodeIO, Document } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { mergeDocuments, prune, dedup, resample, weld, unpartition, simplify, textureCompress, meshopt } from '@gltf-transform/functions';
import { MeshoptSimplifier, MeshoptEncoder, MeshoptDecoder } from 'meshoptimizer';
import sharp from 'sharp';
import fs from 'fs';

const HEX = '/home/user/kaykit-game-assets/kaykit-medieval-hexagon-pack-1.0/addons/kaykit_medieval_hexagon_pack/Assets/gltf/';
const ADV = '/home/user/kaykit-game-assets/kaykit-character-pack-adventures-1.0/addons/kaykit_character_pack_adventures/Characters/gltf/';
const MM = '/home/user/georgeqle/assets-kaykit-3d-characters/assets/kaykit/';
const WOLF = MM + 'mystery-monthly-series-4/4 - October 2023 - Werewolf/assets/gltf/';
const MONS = MM + 'mystery-monthly-series-6/4 - October 2025 - Monstrosity/assets/gltf/';
const EAGLE = '/tmp/claude-0/s/076666383388/scratchpad/fbx/out/eagle.glb';
const OUT = new URL('../siege-rush/models/', import.meta.url).pathname;
fs.mkdirSync(OUT, { recursive: true });
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.encoder': MeshoptEncoder, 'meshopt.decoder': MeshoptDecoder });
await MeshoptSimplifier.ready; await MeshoptEncoder.ready; await MeshoptDecoder.ready;
// one quantization volume per character keeps its body parts on one skin, so they still merge into one mesh
const squeeze = (vol = 'scene') => meshopt({ encoder: MeshoptEncoder, level: 'medium', quantizationVolume: vol, quantizePosition: 14, quantizeTexcoord: 12, quantizeNormal: 8, quantizeWeight: 8 });
const webp = (q = 90) => textureCompress({ encoder: sharp, targetFormat: 'webp', resize: [512, 512], quality: q });

// world pieces: the name the game uses, and the source file
const WORLD = {
  keep_0: 'buildings/blue/building_castle_blue', keep_1: 'buildings/red/building_castle_red',
  tower_0: 'buildings/blue/building_tower_B_blue', tower_1: 'buildings/red/building_tower_B_red',
  cata_0: 'buildings/blue/building_tower_catapult_blue', cata_1: 'buildings/red/building_tower_catapult_red',
  flag_0: 'decoration/props/flag_blue', flag_1: 'decoration/props/flag_red',
  rubble: 'buildings/neutral/building_destroyed', fence: 'buildings/neutral/fence_wood_straight', shot: 'buildings/neutral/projectile_catapult',
  treeA: 'decoration/nature/tree_single_A', treeB: 'decoration/nature/tree_single_B', grove: 'decoration/nature/trees_A_large', grove2: 'decoration/nature/trees_B_medium',
  hill: 'decoration/nature/hills_A_trees', rock: 'decoration/nature/rock_single_A', rock2: 'decoration/nature/rock_single_C',
  ramLog: WOLF + 'log_A.gltf', ramRoof: MONS + 'Monstrosity_BarndoorShield_Large.gltf',
  tent: 'decoration/props/tent', barrel: 'decoration/props/barrel', rack: 'decoration/props/weaponrack', target: 'decoration/props/target', crate: 'decoration/props/crate_A_big'
};

async function world() {
  const doc = new Document(); doc.createBuffer(); const scene = doc.createScene('world');
  for (const [name, src] of Object.entries(WORLD)) {
    const part = await io.read(src.startsWith('/') ? src : HEX + src + '.gltf');
    const map = mergeDocuments(doc, part);
    const s = map.get(part.getRoot().listScenes()[0]);
    const holder = doc.createNode(name);
    for (const n of s.listChildren()) { s.removeChild(n); holder.addChild(n); }
    scene.addChild(holder); s.dispose();
  }
  // the catapult: only the turret and arm (the tower under it is not used)
  for (const k of ['0', '1']) { const h = scene.listChildren().find(n => n.getName() === 'cata_' + k); for (const n of h.listChildren()) if (n.getName().startsWith('building_tower_catapult')) { for (const c of n.listChildren()) { n.removeChild(c); h.addChild(c); } n.dispose(); } }
  doc.getRoot().setDefaultScene(scene);
  await doc.transform(unpartition(), dedup(), weld(), prune(), webp(), squeeze('mesh'));
  await io.write(OUT + 'world.glb', doc);
}

// characters: keep the body, the listed props and the listed moves
const CHARS = {
  knight: { src: 'Knight', keep: ['Knight_Helmet', 'Knight_Cape', '1H_Sword', 'Round_Shield'], moves: ['Idle', 'Walking_A', '1H_Melee_Attack_Chop', 'Death_A', 'Cheer'] },
  rogue: { src: 'Rogue_Hooded', keep: ['Rogue_Cape', '2H_Crossbow'], moves: ['Idle', 'Walking_A', '2H_Ranged_Shoot', 'Death_A', 'Cheer'] },
  barbarian: { src: 'Barbarian', keep: ['Barbarian_Hat', 'Barbarian_Cape', '2H_Axe'], moves: ['Idle', 'Walking_A', '2H_Melee_Attack_Chop', 'Death_A', 'Cheer'] }
};
async function character(name, C) {
  const doc = await io.read(ADV + C.src + '.glb'), root = doc.getRoot();
  for (const n of root.listNodes()) if (n.getMesh() && !n.getSkin() && !C.keep.includes(n.getName())) { n.setMesh(null); }
  for (const a of root.listAnimations()) if (!C.moves.includes(a.getName())) { for (const sm of a.listSamplers()) { const i = sm.getInput(), o = sm.getOutput(); sm.dispose(); if (i && !i.listParents().some(p => p.propertyType === 'AnimationSampler')) i.dispose(); if (o && !o.listParents().some(p => p.propertyType === 'AnimationSampler')) o.dispose(); } for (const c of a.listChannels()) c.dispose(); a.dispose(); }
  for (const acc of root.listAccessors()) if (acc.listParents().every(p => p.propertyType === 'Root')) acc.dispose();
  await doc.transform(resample(), weld(), webp(88), dedup(), prune({ keepLeaves: true }), squeeze());
  await io.write(OUT + name + '.glb', doc);
}

// the hawk: the eagle with only its flying move, simplified to about 2,000 triangles. Its parts keep their names
// (Wings, Head, Beak, Claws) so the game can paint them.
async function hawk() {
  const doc = await io.read(EAGLE), root = doc.getRoot();
  for (const a of root.listAnimations()) { if (a.getName() === 'EagleArmature|Flying') a.setName('fly'); else a.dispose(); }
  const tris = () => root.listMeshes().reduce((n, m) => n + m.listPrimitives().reduce((k, p) => k + (p.getIndices() ? p.getIndices().getCount() : p.getAttribute('POSITION').getCount()) / 3, 0), 0);
  // the export splits every face's corners (flat normals); without normals and texture coordinates (it has no texture)
  // they join up again and the mesh can be simplified. The game works out smooth normals when it loads.
  for (const m of root.listMeshes()) for (const p of m.listPrimitives()) for (const k of ['NORMAL', 'TEXCOORD_0']) if (p.getAttribute(k)) p.setAttribute(k, null);
  // the export keeps the FBX's 58 face groups as separate pieces over one vertex list; make one piece per colour
  await doc.transform(dedup());
  for (const m of root.listMeshes()) {
    const by = new Map(); for (const p of m.listPrimitives()) { const k = p.getMaterial(); if (!by.has(k)) by.set(k, []); by.get(k).push(p); }
    for (const list of by.values()) {
      const first = list[0], pos = first.getAttribute('POSITION'); if (!list.every(p => p.getAttribute('POSITION') === pos && p.getIndices())) throw new Error('eagle pieces do not share vertices');
      const idx = new Uint32Array(list.reduce((n, p) => n + p.getIndices().getCount(), 0)); let k = 0;
      for (const p of list) { idx.set(p.getIndices().getArray(), k); k += p.getIndices().getCount(); }
      first.setIndices(doc.createAccessor().setType('SCALAR').setArray(idx).setBuffer(root.listBuffers()[0]));
      for (const p of list.slice(1)) { m.removePrimitive(p); p.dispose(); }
    }
  }
  await doc.transform(prune({ keepLeaves: true }), weld());
  const before = tris();
  await doc.transform(simplify({ simplifier: MeshoptSimplifier, ratio: 2000 / before, error: 0.02 }), resample(), dedup(), prune({ keepLeaves: true }), squeeze());
  await io.write(OUT + 'hawk.glb', doc);
  console.log('hawk', before, '->', tris(), 'tris');
}

await world();
for (const [n, C] of Object.entries(CHARS)) await character(n, C);
await hawk();
for (const f of fs.readdirSync(OUT)) console.log(f, (fs.statSync(OUT + f).size / 1024).toFixed(0) + ' KB');
