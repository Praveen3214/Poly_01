// Builds the Siege Rush models from two KayKit packs (CC0, Kay Lousberg):
//   siege-rush/models/world.glb    keeps, towers, the catapult, rubble, a fence, trees, rocks, flags and props
//   siege-rush/models/<name>.glb   knight, rogue (hooded) and barbarian, each with only the parts and moves the game uses
// Character positions stay as floats so the body parts share one skin and can be drawn as one mesh.
// Run with Node 22 and glTF-Transform 4.5 (@gltf-transform/core, functions) installed next to this script:
//   node tools/siege-models.mjs
import { NodeIO, Document } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { mergeDocuments, prune, dedup, quantize, resample, weld, unpartition } from '@gltf-transform/functions';
import fs from 'fs';

const HEX = '/home/user/kaykit-game-assets/kaykit-medieval-hexagon-pack-1.0/addons/kaykit_medieval_hexagon_pack/Assets/gltf/';
const ADV = '/home/user/kaykit-game-assets/kaykit-character-pack-adventures-1.0/addons/kaykit_character_pack_adventures/Characters/gltf/';
const OUT = new URL('../siege-rush/models/', import.meta.url).pathname;
fs.mkdirSync(OUT, { recursive: true });
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS);

// world pieces: the name the game uses, and the source file
const WORLD = {
  keep_0: 'buildings/blue/building_castle_blue', keep_1: 'buildings/red/building_castle_red',
  tower_0: 'buildings/blue/building_tower_B_blue', tower_1: 'buildings/red/building_tower_B_red',
  cata_0: 'buildings/blue/building_tower_catapult_blue', cata_1: 'buildings/red/building_tower_catapult_red',
  flag_0: 'decoration/props/flag_blue', flag_1: 'decoration/props/flag_red',
  rubble: 'buildings/neutral/building_destroyed', fence: 'buildings/neutral/fence_wood_straight', shot: 'buildings/neutral/projectile_catapult',
  treeA: 'decoration/nature/tree_single_A', treeB: 'decoration/nature/tree_single_B', grove: 'decoration/nature/trees_A_large', grove2: 'decoration/nature/trees_B_medium',
  hill: 'decoration/nature/hills_A_trees', rock: 'decoration/nature/rock_single_A', rock2: 'decoration/nature/rock_single_C',
  tent: 'decoration/props/tent', barrel: 'decoration/props/barrel', rack: 'decoration/props/weaponrack', target: 'decoration/props/target', crate: 'decoration/props/crate_A_big'
};

async function world() {
  const doc = new Document(); doc.createBuffer(); const scene = doc.createScene('world');
  for (const [name, src] of Object.entries(WORLD)) {
    const part = await io.read(HEX + src + '.gltf');
    const map = mergeDocuments(doc, part);
    const s = map.get(part.getRoot().listScenes()[0]);
    const holder = doc.createNode(name);
    for (const n of s.listChildren()) { s.removeChild(n); holder.addChild(n); }
    scene.addChild(holder); s.dispose();
  }
  // the catapult: only the turret and arm (the tower under it is not used)
  for (const k of ['0', '1']) { const h = scene.listChildren().find(n => n.getName() === 'cata_' + k); for (const n of h.listChildren()) if (n.getName().startsWith('building_tower_catapult')) { for (const c of n.listChildren()) { n.removeChild(c); h.addChild(c); } n.dispose(); } }
  doc.getRoot().setDefaultScene(scene);
  await doc.transform(unpartition(), dedup(), weld(), prune(), quantize({ quantizePosition: 14, quantizeTexcoord: 12, quantizeNormal: 8 }));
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
  await doc.transform(resample(), dedup(), prune({ keepLeaves: true }), quantize({ pattern: /^(NORMAL|TEXCOORD|JOINTS|WEIGHTS)/, quantizeTexcoord: 12, quantizeNormal: 8, quantizeWeight: 8 }));
  await io.write(OUT + name + '.glb', doc);
}

await world();
for (const [n, C] of Object.entries(CHARS)) await character(n, C);
for (const f of fs.readdirSync(OUT)) console.log(f, (fs.statSync(OUT + f).size / 1024).toFixed(0) + ' KB');
