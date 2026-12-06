import * as THREE from 'three';
import {GLTFLoader} from 'three/examples/jsm/loaders/GLTFLoader.js';
import fs from 'fs';
export const Q_DIR='/home/user/j-ponzo/gltf-universal-animation-library/glTF/';
export const K_DIR='/home/user/nolimitnexus/game-models/library/animations/';
export function toGLB(json,bin){const j=Buffer.from(JSON.stringify(json));const jp=Buffer.concat([j,Buffer.alloc((4-j.length%4)%4,0x20)]);const bp=Buffer.concat([bin,Buffer.alloc((4-bin.length%4)%4)]);
 const h=Buffer.alloc(12);h.writeUInt32LE(0x46546C67,0);h.writeUInt32LE(2,4);h.writeUInt32LE(12+8+jp.length+8+bp.length,8);
 const c=(b,t)=>{const x=Buffer.alloc(8);x.writeUInt32LE(b.length,0);x.writeUInt32LE(t,4);return Buffer.concat([x,b])};return Buffer.concat([h,c(jp,0x4E4F534A),c(bp,0x004E4942)])}
export function parse(buf){return new Promise((res,rej)=>new GLTFLoader().parse(buf.buffer.slice(buf.byteOffset,buf.byteOffset+buf.byteLength),'',res,rej))}
export async function loadQ(){const j=JSON.parse(fs.readFileSync(Q_DIR+'AnimationLibrary_Godot_Standard.gltf','utf8'));const bin=fs.readFileSync(Q_DIR+'AnimationLibrary_Godot_Standard.bin');
 if(j.buffers.length!==1||j.buffers[0].byteLength!==bin.length)throw Error('buffer size mismatch');delete j.buffers[0].uri;return parse(toGLB(j,bin))}
export async function loadK(name){return parse(fs.readFileSync(K_DIR+'Rig_Medium_'+name+'.glb'))}
