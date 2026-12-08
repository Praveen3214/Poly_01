// Builds assets/arena.glb: the model props for Titan Clash's three arenas, from KayKit packs (CC0, Kay Lousberg).
//   temple  stone lanterns, red banners, candles and a candle shrine
//   harbor  crates, long crates, barrels, sacks and pallets on the dock
//   magma   rocks, skulls, bones, a ribcage, skull posts and candles
// Textures become 512 px WebP and everything is meshopt-compressed (the game decodes it with vendor/meshopt_decoder.js).
// Run with Node 22 and glTF-Transform 4.5 (@gltf-transform/core, extensions, functions), meshoptimizer and sharp
// installed next to this script:
//   node tools/arena-models.mjs
import { NodeIO, Document } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { mergeDocuments, prune, dedup, weld, unpartition, textureCompress, meshopt } from '@gltf-transform/functions';
import { MeshoptEncoder, MeshoptDecoder } from 'meshoptimizer';
import sharp from 'sharp';
import fs from 'fs';

const PACKS = '/home/user/kaykit-game-assets/';
const DUN = PACKS + 'kaykit-dungeon-remastered-1.0/addons/kaykit_dungeon_remastered/Assets/gltf/';
const HAL = PACKS + 'kaykit-halloween-bits-1.0/addons/kaykit_halloween_bits/Assets/gltf/';
const HEX = PACKS + 'kaykit-medieval-hexagon-pack-1.0/addons/kaykit_medieval_hexagon_pack/Assets/gltf/decoration/';
const OUT = new URL('../assets/arena.glb', import.meta.url).pathname;
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.encoder': MeshoptEncoder, 'meshopt.decoder': MeshoptDecoder });
await MeshoptEncoder.ready; await MeshoptDecoder.ready;

// the name the game uses -> source file
const PROPS = {
  // temple
  lantern: HAL + 'lantern_standing.gltf', banner: DUN + 'banner_patternB_red.gltf.glb', bannerThin: DUN + 'banner_thin_red.gltf.glb',
  candles: DUN + 'candle_triple.gltf.glb', shrine: HAL + 'shrine_candles.gltf',
  // harbor
  crateA: HEX + 'props/crate_A_big.gltf', crateB: HEX + 'props/crate_B_big.gltf', crateS: HEX + 'props/crate_A_small.gltf', crateLong: HEX + 'props/crate_long_A.gltf',
  barrel: HEX + 'props/barrel.gltf', keg: DUN + 'barrel_large.gltf.glb', sack: HEX + 'props/sack.gltf', pallet: HEX + 'props/pallet.gltf',
  // magma
  rockA: HEX + 'nature/rock_single_A.gltf', rockB: HEX + 'nature/rock_single_B.gltf', rockC: HEX + 'nature/rock_single_C.gltf', rockD: HEX + 'nature/rock_single_D.gltf', rockE: HEX + 'nature/rock_single_E.gltf',
  skull: HAL + 'skull.gltf', skullCandle: HAL + 'skull_candle.gltf', bones: HAL + 'bone_A.gltf', bones2: HAL + 'bone_B.gltf', ribcage: HAL + 'ribcage.gltf', postSkull: HAL + 'post_skull.gltf', candleMelted: HAL + 'candle_melted.gltf'
};
const doc = new Document(); doc.createBuffer(); const scene = doc.createScene('arena');
for (const [name, src] of Object.entries(PROPS)) {
  const part = await io.read(src);
  const map = mergeDocuments(doc, part), s = map.get(part.getRoot().listScenes()[0]), holder = doc.createNode(name);
  for (const n of s.listChildren()) { s.removeChild(n); holder.addChild(n); }
  scene.addChild(holder); s.dispose();
}
doc.getRoot().setDefaultScene(scene);
await doc.transform(unpartition(), dedup(), weld(), prune(), textureCompress({ encoder: sharp, targetFormat: 'webp', resize: [512, 512], quality: 90 }),
  meshopt({ encoder: MeshoptEncoder, level: 'medium', quantizationVolume: 'mesh', quantizePosition: 14, quantizeTexcoord: 12, quantizeNormal: 8 }));
await io.write(OUT, doc);
const tris = doc.getRoot().listMeshes().reduce((n, m) => n + m.listPrimitives().reduce((k, p) => k + p.getIndices().getCount() / 3, 0), 0);
console.log('wrote', OUT, (fs.statSync(OUT).size / 1024).toFixed(0) + ' KB;', tris, 'triangles;', doc.getRoot().listTextures().length, 'textures; materials', doc.getRoot().listMaterials().map(m => m.getName()).join(' '));
