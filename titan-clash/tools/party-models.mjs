// Builds the Party Spy models from KayKit packs (CC0, Kay Lousberg):
//   party-spy/models/guests/<Name>.glb  costume-party guests, one per file, each a body on KayKit's medium skeleton
//   party-spy/models/moves.glb          the moves every guest shares (skeleton and animation only, no mesh)
//   party-spy/models/props.glb          venue pieces: tables, food, jars, plants, rugs, shelves, the desk things
// Guests are simplified to about 5,000 triangles and get 512 px WebP textures; everything is meshopt-compressed.
// Run with Node 22 and glTF-Transform 4.5 (@gltf-transform/core, extensions, functions), meshoptimizer and sharp
// installed next to this script:
//   node tools/party-models.mjs
import { NodeIO, Document } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { mergeDocuments, prune, dedup, resample, weld, unpartition, simplify, textureCompress, meshopt } from '@gltf-transform/functions';
import { MeshoptSimplifier, MeshoptEncoder, MeshoptDecoder } from 'meshoptimizer';
import sharp from 'sharp';
import fs from 'fs';

const KK = '/home/user/georgeqle/assets-kaykit-3d-characters/assets/kaykit/';
const FURN = '/home/user/kaykit-game-assets/kaykit-furniture-bits-1.0/addons/kaykit_furniture_bits/Assets/gltf/';
const REST = '/home/user/kaykit-game-assets/kaykit-restaurant-bits-1.0/addons/kaykit_restaurant_bits/Assets/gltf/';
const OUT = new URL('../party-spy/models/', import.meta.url).pathname;
fs.mkdirSync(OUT + 'guests', { recursive: true });
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.encoder': MeshoptEncoder, 'meshopt.decoder': MeshoptDecoder });
await MeshoptSimplifier.ready; await MeshoptEncoder.ready; await MeshoptDecoder.ready;
// meshopt compression (EXT_meshopt_compression); the game decodes it with vendor/meshopt_decoder.js.
// One quantization volume for the whole model keeps a guest's body parts on one skin, so they still merge into one mesh.
const squeeze = (vol = 'scene') => meshopt({ encoder: MeshoptEncoder, level: 'medium', quantizationVolume: vol, quantizePosition: 14, quantizeTexcoord: 12, quantizeNormal: 8, quantizeWeight: 8 });

// the guests, and the host (the Driver, recoloured gold in the game). Paths are relative to KK.
const GUESTS = {
  Driver: 'mystery-monthly-series-4/2 - August 2023 - Driver/character/gltf/Driver.glb',
  Clown: 'mystery-monthly-series-4/11 - May 2024 - Clown/characters/Clown.glb',
  Ninja: 'mystery-monthly-series-4/8 - February 2024 - Ninja/character/Ninja.glb',
  Paladin: 'mystery-monthly-series-4/10 - April 2024 - Paladin/characters/gltf/Paladin.glb',
  MonsterCostume: 'mystery-monthly-series-4/3 - September 2023 - Monster Costume/character/gltf/Monster.glb',
  Werewolf: 'mystery-monthly-series-4/4 - October 2023 - Werewolf/characters/gltf/Werewolf_Man.glb',
  ActionFigure: 'mystery-monthly-series-4/6 - December 2023 - Action Figure/character/gltf/ActionFigure.glb',
  SpaceRanger: 'mystery-monthly-series-4/7 - January 2024 - Space Ranger/character/SpaceRanger.glb',
  Survivalist: 'mystery-monthly-series-4/9 - March 2024 - Survivalist/character/Survivalist.glb',
  Superhero: 'mystery-monthly-series-5/2 - August 2024 - Superhero/characters/Superhero.glb',
  Vampire: 'mystery-monthly-series-5/4 - October 2024 - Vampire/characters/Vampire.glb',
  Witch: 'mystery-monthly-series-5/5 - November 2024 - Witch/characters/Witch.glb',
  HelperA: 'mystery-monthly-series-5/6 - December 2024 - Helpers/characters/Helper_A.glb',
  HelperB: 'mystery-monthly-series-5/6 - December 2024 - Helpers/characters/Helper_B.glb',
  Caveman: 'mystery-monthly-series-5/8 - February 2025 - Caveman/characters/Caveman.glb',
  ProtagonistA: 'mystery-monthly-series-5/10 - April 2025 - Protagonists/characters/Protagonist_A.glb',
  ProtagonistB: 'mystery-monthly-series-5/10 - April 2025 - Protagonists/characters/Protagonist_B.glb',
  Hiker: 'mystery-monthly-series-5/11 - May 2025 - Hiker/characters/Hiker.glb',
  Tiefling: 'mystery-monthly-series-5/12 - June 2025 - Tiefling/characters/Tiefling.glb',
  Lorekeeper: 'mystery-monthly-series-6/1 - July 2025 - Lorekeeper/characters/Lorekeeper.glb',
  Cleric: 'mystery-monthly-series-6/3 - September 2025 - Cleric/characters/Cleric.glb',
  PlantWarrior: 'mystery-monthly-series-6/5 - November 2025 - Plant Warrior/characters/PlantWarrior.glb',
  ToySoldier: 'mystery-monthly-series-6/6 - December 2025 - Toy Soldier/characters/ToySoldier.glb',
  AvianSwordsman: 'mystery-monthly-series-6/9 - March 2026 - Avian Swordsman/characters/AvianSwordsman.glb',
  MagicalGirl: 'mystery-monthly-series-6/11 - May 2026 - Magical Girl/characters/MagicalGirl.glb',
  FarmerA: 'mystery-monthly-series-6/12 - June 2026 - Farmers/characters/Farmer_A.glb',
  FarmerB: 'mystery-monthly-series-6/12 - June 2026 - Farmers/characters/Farmer_B.glb',
  Knight: 'adventurers-2.0/Characters/gltf/Knight.glb',
  Mage: 'adventurers-2.0/Characters/gltf/Mage.glb',
  Barbarian: 'adventurers-2.0/Characters/gltf/Barbarian.glb',
  Ranger: 'adventurers-2.0/Characters/gltf/Ranger.glb',
  Engineer: 'adventurers-2.0/Characters/gltf/Engineer.glb'
};
const DROP = ['ActionFigure_Cigar']; // left out of the party
const TRIS = 4800;

const tris = doc => doc.getRoot().listMeshes().reduce((n, m) => n + m.listPrimitives().reduce((k, p) => k + (p.getIndices() ? p.getIndices().getCount() : p.getAttribute('POSITION').getCount()) / 3, 0), 0);
async function guest(name, src) {
  const doc = await io.read(KK + src), root = doc.getRoot();
  for (const n of root.listNodes()) if (DROP.includes(n.getName())) n.setMesh(null);
  for (const a of root.listAnimations()) a.dispose();
  const before = tris(doc);
  await doc.transform(weld());
  if (before > TRIS) await doc.transform(simplify({ simplifier: MeshoptSimplifier, ratio: TRIS / before, error: 0.01, lockBorder: true }));
  await doc.transform(
    textureCompress({ encoder: sharp, targetFormat: 'webp', resize: [512, 512], quality: 88 }),
    dedup(), prune({ keepLeaves: true }), squeeze());
  await io.write(OUT + 'guests/' + name + '.glb', doc);
  return [before, tris(doc)];
}

// moves: name in the game -> [file, clip]
const MOVES = {
  idle: ['General', 'Idle_A'], idle2: ['General', 'Idle_B'], reach: ['General', 'Interact'], bend: ['General', 'PickUp'], use: ['General', 'Use_Item'],
  walk: ['MovementBasic', 'Walking_A'], walk2: ['MovementBasic', 'Walking_B'], walk3: ['MovementBasic', 'Walking_C'],
  cheer: ['Simulation', 'Cheering'], wave: ['Simulation', 'Waving'], write: ['Tools', 'Lockpicking'], hold: ['Tools', 'Holding_A']
};
async function moves() {
  const AN = KK + 'character-animations-1.1/Animations/gltf/Rig_Medium/Rig_Medium_';
  const doc = new Document(); const buf = doc.createBuffer(); const scene = doc.createScene('rig');
  let names = null; const files = {};
  for (const [game, [file, clip]] of Object.entries(MOVES)) {
    const src = files[file] = files[file] || await io.read(AN + file + '.glb');
    // the skeleton, copied once from the first file
    if (!names) {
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

// venue pieces: the name the game uses -> source file
const PROPS = {
  table: REST + 'table_round_A_decorated',
  counter: REST + 'kitchentable_A_large',
  burger: REST + 'food_burger', dinner: REST + 'food_dinner', stew: REST + 'food_stew', pot: REST + 'stew_pot', plate: REST + 'plate',
  jarA: REST + 'jar_A_large', jarB: REST + 'jar_B_large', jarC: REST + 'jar_C_large', jarD: REST + 'jar_D_large', ketchup: REST + 'ketchup', mustard: REST + 'mustard',
  cactusA: FURN + 'cactus_medium_A', cactusB: FURN + 'cactus_medium_B', lampTable: FURN + 'lamp_table',
  rug: FURN + 'rug_oval_A', frameStand: FURN + 'pictureframe_standing_A',
  books: FURN + 'book_set', desk: FURN + 'table_medium_long', shelf: FURN + 'shelf_B_large_decorated'
};
async function props() {
  const doc = new Document(); doc.createBuffer(); const scene = doc.createScene('props');
  for (const [name, src] of Object.entries(PROPS)) {
    const part = await io.read(src + '.gltf');
    const map = mergeDocuments(doc, part), s = map.get(part.getRoot().listScenes()[0]), holder = doc.createNode(name);
    for (const n of s.listChildren()) { s.removeChild(n); holder.addChild(n); }
    scene.addChild(holder); s.dispose();
  }
  doc.getRoot().setDefaultScene(scene);
  await doc.transform(unpartition(), dedup(), weld(), prune(), textureCompress({ encoder: sharp, targetFormat: 'webp', resize: [512, 512], quality: 90 }), squeeze('mesh'));
  await io.write(OUT + 'props.glb', doc);
}

for (const [n, src] of Object.entries(GUESTS)) { const [a, b] = await guest(n, src); console.log(n.padEnd(15), a, '->', b, 'tris', (fs.statSync(OUT + 'guests/' + n + '.glb').size / 1024).toFixed(0) + ' KB'); }
await moves(); await props();
for (const f of ['moves.glb', 'props.glb']) console.log(f, (fs.statSync(OUT + f).size / 1024).toFixed(0) + ' KB');
let total = 0; for (const f of fs.readdirSync(OUT + 'guests')) total += fs.statSync(OUT + 'guests/' + f).size; console.log('guests total', (total / 1024).toFixed(0) + ' KB');
