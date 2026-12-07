# Research: look and feel, and personalisation

This report covers two questions: what would make Titan Clash *feel* closer to a modern 3D fighter on a phone, and how players could make it their own, including putting their own face on a fighter. Each section ends with what to build first.

## 1. Look and feel

### Hit feel (biggest gain, lowest cost)
Modern fighters sell every hit with a few frames of freeze, called hit-stop.
- Put hit-stop in the deterministic simulation, not the renderer, so both online players see the same freeze. Suggested values: light hits 7 frames, medium 10, heavy 13. Add 4 on a counter hit and 20 on a KO.
- Shake only the fighter who was hit, not the whole screen, during hit-stop.
- Flash the struck fighter's material white for 2–3 frames.

### Camera
- **Shake by "trauma".** Each hit adds trauma, which decays over time. Shake strength is trauma squared, so small hits barely move the camera and big ones feel violent.
- **Punch-in.** Zoom in 5–10% for about 0.2 s on launchers, wall splats and Rage Arts.
- **KO slow motion and replay.** The rollback engine already keeps snapshots of the game state, so the last 2 seconds can replay from another angle at no extra cost.
- **Rage Art cinematic.** Pause the simulation, move the camera along a short scripted path and add letterbox bars, then resume. Both players stay in sync because the simulation is paused.

### Effects
- **Swing trails.** A ribbon mesh that follows the hand or foot bone for the active frames of a move.
- **Sparks.** One instanced mesh for every spark particle; this is cheap on phones.
- **Shockwave ring.** Show one on heavy hits and wall splats.

### Post-processing on phones
Avoid three.js `EffectComposer` on phones. It turns off the built-in anti-aliasing (MSAA), and bloom costs a full-screen pass per frame on weak GPUs. Fake the effects inside the scene instead: emissive materials, additive sprites for glow and a vignette quad. If real bloom is needed later, the pmndrs `postprocessing` library merges effects into one pass.

### Sound
- Layer each hit from three short sounds (impact, body and swish) with small random pitch changes in WebAudio. The same three files then sound like many.
- An announcer ("Round one", "Fight", "K.O.") makes a big difference. Kenney's *Voiceover Pack: Fighter* is CC0, free for any use.

### Animation
The current animations come from one CC0 rig. Real martial-arts motion capture with a licence we can use:
- **ACCAD motion capture library** (Ohio State): CC BY 3.0, includes martial arts.
- **CMU Graphics Lab motion capture database**: free to use in games, including commercial ones.
- **100STYLE dataset**: CC BY 4.0, mostly locomotion styles (walks and runs).
- **Bandai Namco Research motion dataset**: CC BY-NC (non-commercial only). It can't go in a game that might ever earn money.
- **Mixamo**: its licence allows use inside a game but not redistributing the raw files. This repository is public, so don't commit Mixamo files to it.

### Build first
1. Hit-stop in the simulation, with a white flash on the fighter hit.
2. Trauma-based camera shake and punch-in.
3. Layered hit sounds and the CC0 announcer.
4. Swing trails and the shockwave ring.
5. KO replay from the rollback snapshots.

## 2. Personalisation

### Your face on a fighter

**Version 1: face plate (about a day of work)**
1. The player picks or takes a photo and uses the crop and zoom tool from Face Slice.
2. MediaPipe Face Landmarker finds the eyes, and the photo is rotated and scaled so the eyes are level and the same size every time.
3. An oval-masked texture goes on a slightly curved plane attached to the fighter's head bone, in front of the head mesh.
4. A small "toon" filter (posterise colours, darken edges) makes it fit the low-poly style instead of looking pasted on.

**Version 2: face wrapped onto the head**
- MediaPipe returns 468 face points that match a standard face mesh with fixed texture coordinates.
- Warp the photo into that layout and use the result as the texture on a matching head mesh. The face then turns and lights with the 3D head.

**Cost of MediaPipe**
- `@mediapipe/tasks-vision` 1.3.0 is Apache-2.0.
- About 156 KB of JavaScript, a 4.3 MB WASM file (gzipped) and a 3.76 MB model file.
- Host these files ourselves (no third-party CDN) and load them only when a player opens the face editor. Players who never use it download nothing extra.

**Privacy**
- Everything runs on the phone. No photo is uploaded.
- Store only the final 256 px face texture (WebP, about 20–40 KB) in IndexedDB, with a clear "Delete my face" button.
- **Online:** the face is sent only if both players turn on "Show faces". It travels over the existing reliable data channel in chunks of 16 KB or less, with a 64 KB cap. It is never stored on the other phone after the match.
- Only allow photos of yourself, or of people who agreed. Add a one-line notice in the editor.

**Avoid**
- **Ready Player Me:** its avatar APIs shut down on 31 January 2026.
- **AnimeGAN-style "cartoonise" models:** their licences are non-commercial.

### Other ideas, roughly by value per effort
| Idea | What it is | Effort |
|---|---|---|
| Colour palettes | 4–6 colour sets per fighter, picked on the select screen | Small |
| Name and title | Fighter shows your name and an earned title ("Wall Menace") | Small |
| Win quote | Short text you write, shown on the win screen | Small |
| Rivalry record | Wins and losses against each friend you play online, with a streak | Small |
| Emoji reactions | Tap an emoji between rounds; your friend sees it | Small |
| Voice taunt | Record a 2-second taunt (MediaRecorder) and play it on a win | Medium |
| Stats and titles | Track launchers, wall splats and perfects; unlock titles | Medium |
| Photo arena | Your photo as the far backdrop of an arena | Medium |
| Shareable KO clip | Record the KO replay to a short video to share on WhatsApp | Medium |
| Create-a-fighter | Choose body, head, outfit, colours and a move style | Large |

### Build first
1. Palettes, name and title, rivalry record. These are quick and make online play with friends more personal.
2. Face plate version 1, with the privacy rules above.
3. Shareable KO clip.
4. Face wrap version 2, if version 1 proves popular.

## Sources
- MediaPipe Face Landmarker: https://ai.google.dev/edge/mediapipe/solutions/vision/face_landmarker
- `@mediapipe/tasks-vision` on npm: https://www.npmjs.com/package/@mediapipe/tasks-vision
- pmndrs postprocessing: https://github.com/pmndrs/postprocessing
- Kenney Voiceover Pack: Fighter (CC0): https://kenney.nl/assets/voiceover-pack-fighter
- ACCAD motion capture: https://accad.osu.edu/research/motion-lab/mocap-system-and-data
- CMU motion capture database: http://mocap.cs.cmu.edu/
- 100STYLE dataset: https://www.ianxmason.com/100style/
- Bandai Namco Research motion dataset: https://github.com/BandaiNamcoResearchInc/Bandai-Namco-Research-Motiondataset
