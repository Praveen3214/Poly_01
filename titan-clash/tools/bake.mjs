import * as THREE from 'three';import fs from 'fs';
import {GLTFExporter} from 'three/examples/jsm/exporters/GLTFExporter.js';
import {loadQ,loadK} from './load.mjs';
globalThis.FileReader=class{readAsArrayBuffer(b){b.arrayBuffer().then(r=>{this.result=r;this.onloadend&&this.onloadend()})}readAsDataURL(b){b.arrayBuffer().then(r=>{this.result='data:application/octet-stream;base64,'+Buffer.from(r).toString('base64');this.onloadend&&this.onloadend()})}};
const Q=await loadQ();const qs=Q.scene;qs.updateMatrixWorld(true);
const QB=n=>{const o=qs.getObjectByName(n);if(!o)throw Error('no '+n);return o};
const MAP=[['hips','DEF-hips','spine','DEF-spine001'],['spine','DEF-spine001','chest','DEF-spine003'],['chest','DEF-spine003','head','DEF-head'],['head','DEF-head'],
 ['upperarml','DEF-upper_armL','lowerarml','DEF-forearmL'],['lowerarml','DEF-forearmL','wristl','DEF-handL'],['wristl','DEF-handL'],
 ['upperarmr','DEF-upper_armR','lowerarmr','DEF-forearmR'],['lowerarmr','DEF-forearmR','wristr','DEF-handR'],['wristr','DEF-handR'],
 ['upperlegl','DEF-thighL','lowerlegl','DEF-shinL'],['lowerlegl','DEF-shinL','footl','DEF-footL'],['footl','DEF-footL','toesl','DEF-toeL'],['toesl','DEF-toeL'],
 ['upperlegr','DEF-thighR','lowerlegr','DEF-shinR'],['lowerlegr','DEF-shinR','footr','DEF-footR'],['footr','DEF-footR','toesr','DEF-toeR'],['toesr','DEF-toeR']];
// keep Q bind pose
const allQ=[];qs.traverse(o=>{if(o.isBone)allQ.push(o)});const bindLocal=new Map(allQ.map(b=>[b,b.quaternion.clone()]));const bindPos=new Map(allQ.map(b=>[b,b.position.clone()]));
const resetQ=()=>{for(const b of allQ){b.quaternion.copy(bindLocal.get(b));b.position.copy(bindPos.get(b))}qs.updateMatrixWorld(true)};
const wq=o=>o.getWorldQuaternion(new THREE.Quaternion()),wpos=o=>o.getWorldPosition(new THREE.Vector3());
// fist fingers from Punch_Enter end pose
const fingerTracks=(()=>{const clip=Q.animations.find(a=>a.name==='Punch_Enter');const out=[];for(const t of clip.tracks){if(/f_|thumb/.test(t.name)&&t.name.endsWith('.quaternion')){const n=t.values.length/4;out.push(new THREE.QuaternionKeyframeTrack(t.name,[0],Array.from(t.values.slice((n-1)*4,n*4))))}}return out})();
const files={};
async function retarget(file,name,outName){
  const K=files[file]||(files[file]=await loadK(file));const ks=K.scene;const mix=new THREE.AnimationMixer(ks);
  const KB=n=>{const o=ks.getObjectByName(n);if(!o)throw Error('no K '+n);return o};
  const pose=(clip,t)=>{mix.stopAllAction();const a=mix.clipAction(clip);a.reset().play();mix.setTime(t);ks.updateMatrixWorld(true)};
  pose(K.animations.find(a=>a.name==='T-Pose'),0);
  const S0=new Map(),hip0=wpos(KB('hips'));for(const m of MAP)S0.set(m[0],wq(KB(m[0])));
  // align Q rest to K T-pose directions
  resetQ();
  for(const m of MAP){if(!m[2])continue;const tb=QB(m[1]);const dT=wpos(QB(m[3])).sub(wpos(tb)).normalize();const dS=wpos(KB(m[2])).sub(wpos(KB(m[0]))).normalize();
    const sw=new THREE.Quaternion().setFromUnitVectors(dT,dS);const nw=sw.multiply(wq(tb));const pw=wq(tb.parent);tb.quaternion.copy(pw.invert().multiply(nw));qs.updateMatrixWorld(true)}
  const T0=new Map();for(const m of MAP)T0.set(m[0],wq(QB(m[1])));const alignedLocal=new Map(allQ.map(b=>[b,b.quaternion.clone()]));
  const qHip=QB('DEF-hips'),qHip0=wpos(qHip),scale=qHip0.y/hip0.y;
  const clip=K.animations.find(a=>a.name===name);if(!clip)throw Error('no clip '+name);
  const fps=30,n=Math.max(2,Math.round(clip.duration*fps)+1),times=[];const qv=new Map(MAP.map(m=>[m[1],[]])),hp=[];
  for(let i=0;i<n;i++){const t=Math.min(clip.duration,i/fps);times.push(t);pose(clip,t);
    for(const b of allQ)b.quaternion.copy(alignedLocal.get(b));
    const d=wpos(KB('hips')).sub(hip0).multiplyScalar(scale);qHip.position.copy(bindPos.get(qHip));qs.updateMatrixWorld(true);
    const target=qHip0.clone().add(d);qHip.position.copy(qHip.parent.worldToLocal(target));qs.updateMatrixWorld(true);hp.push(...qHip.position.toArray());
    for(const m of MAP){const tb=QB(m[1]);const QS=wq(KB(m[0]));const want=QS.multiply(S0.get(m[0]).clone().invert()).multiply(T0.get(m[0]));
      const pw=wq(tb.parent);tb.quaternion.copy(pw.invert().multiply(want));tb.updateMatrixWorld(true);qv.get(m[1]).push(...tb.quaternion.toArray())}}
  const tracks=[new THREE.VectorKeyframeTrack('DEF-hips.position',times,hp)];
  for(const m of MAP)tracks.push(new THREE.QuaternionKeyframeTrack(m[1]+'.quaternion',times,qv.get(m[1])));
  for(const ft of fingerTracks)tracks.push(ft.clone());
  resetQ();return new THREE.AnimationClip(outName,clip.duration,tracks)}
const KEEP_Q=['Idle_Loop','Walk_Loop','Punch_Jab','Punch_Cross','Punch_Enter','Hit_Chest','Hit_Head','Death01','Jump_Start','Jump_Loop','Jump_Land','Crouch_Idle_Loop','Roll','Spell_Simple_Shoot','Push_Loop','Dance_Loop','Sword_Attack'];
const K_LIST=[['CombatMelee','Melee_Unarmed_Idle','Stance'],['CombatMelee','Melee_Unarmed_Attack_Kick','Kick'],['CombatMelee','Melee_Unarmed_Attack_Punch_A','PunchA'],
 ['CombatMelee','Melee_Block','Block'],['CombatMelee','Melee_Blocking','Blocking'],['CombatMelee','Melee_Block_Hit','BlockHit'],['CombatMelee','Melee_2H_Attack_Spin','Spin'],
 ['General','Hit_A','HitA'],['General','Hit_B','HitB'],['General','Death_A','FallA'],['General','Death_B','FallB'],['Special','Skeletons_Awaken_Floor','GetUp'],['General','Throw','ThrowK'],
 ['MovementAdvanced','Dodge_Backward','DodgeBack'],['MovementAdvanced','Dodge_Forward','DodgeFwd'],['MovementAdvanced','Walking_Backwards','WalkBack'],['MovementAdvanced','Crouching','CrouchK'],
 ['MovementBasic','Jump_Full_Short','JumpK'],['MovementBasic','Running_A','Run'],['Special','Skeletons_Taunt','Taunt'],['CombatRanged','Ranged_Magic_Shoot','Cast'],['CombatRanged','Ranged_Magic_Summon','Summon']];
const clips=Q.animations.filter(a=>KEEP_Q.includes(a.name));
for(const [f,n,o] of K_LIST){clips.push(await retarget(f,n,'K_'+o));process.stdout.write('.')}
resetQ();
const ex=new GLTFExporter();const glb=await ex.parseAsync(qs,{binary:true,animations:clips,onlyVisible:false});
fs.writeFileSync('fighter.glb',Buffer.from(glb));console.log('\nwrote',Buffer.from(glb).length,'clips',clips.length);
