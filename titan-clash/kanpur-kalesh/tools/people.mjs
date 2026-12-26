// Kanpur Kalesh: a lighter copy of the fighters' bodies for street crowds (same CC0 sources), keeping the skeleton and animations.
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { simplify, weld, prune, dedup, meshopt, textureCompress } from '@gltf-transform/functions';
import { MeshoptSimplifier, MeshoptDecoder, MeshoptEncoder } from 'meshoptimizer';
const [src, out, ratio] = process.argv.slice(2);
await MeshoptDecoder.ready; await MeshoptEncoder.ready; await MeshoptSimplifier.ready;
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.decoder': MeshoptDecoder, 'meshopt.encoder': MeshoptEncoder });
const doc = await io.read(src);
const keep = new Set(['Idle_Loop', 'Walk_Loop', 'K_Run', 'K_FallA', 'K_GetUp', 'Jump_Loop', 'Dance_Loop', 'Push_Loop', 'Hit_Chest', 'K_Taunt']);
for (const a of doc.getRoot().listAnimations()) if (!keep.has(a.getName())) a.dispose();
// the body is coloured by region in the game, so its pictures are not needed
for (const m of doc.getRoot().listMaterials()) if (/_Body$/.test(m.getName())) { m.setBaseColorTexture(null); m.setNormalTexture(null); }
const tri = () => doc.getRoot().listMeshes().map(m => m.getName() + ':' + m.listPrimitives().reduce((s, p) => s + (p.getIndices() ? p.getIndices().getCount() : p.getAttribute('POSITION').getCount()) / 3, 0));
console.log('before', tri().join(' '));
await doc.transform(weld(), simplify({ simplifier: MeshoptSimplifier, ratio: +ratio, error: 0.02, lockBorder: false }), prune(), dedup(), meshopt({ encoder: MeshoptEncoder, level: 'medium' }));
console.log('after', tri().join(' '));
await io.write(out, doc);
