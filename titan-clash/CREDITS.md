# Titan Clash credits

The six fighters, their costumes, the arenas, the effects and the game code are original to this project.

Third-party assets (all free to use, including commercially):

- **Body model and animations:** Quaternius, *Universal Animation Library* (standard), CC0 1.0. https://quaternius.com
  Taken from the GitHub copy at `J-Ponzo/gltf-universal-animation-library`.
- **Extra animations** (stance, kick, block, falls, dodges, throw, cast and more): Kay Lousberg, *KayKit Character Animations 1.1*, CC0 1.0. https://kaylousberg.com
  Taken from the copy in `NoLimitNexus/game-models` (`library/animations`).
- **3D engine:** three.js r170, MIT License, Copyright 2010-2024 three.js authors. Bundled in `vendor/three-bundle.js`.
- **Online matchmaking:** Trystero 0.27.0 (MIT, Dan Motzenbecker) with @noble/secp256k1 3.2.0 (MIT, Paul Miller), from npm. Bundled with esbuild in `vendor/trystero.js`. `npm audit` reported no known vulnerabilities in these packages.

`assets/fighter-glb.js` holds the fighter model as a base64 glTF binary, produced by `tools/bake.mjs` and then shrunk with glTF-Transform (`resample`, then `quantize` on joints and weights only). The script maps the KayKit animations onto the Quaternius skeleton and saves one model with the body and 39 animations. It was run with Node 22 and three.js 0.170.0. The paths to the two source folders are at the top of `tools/load.mjs`.

Checks done before use: both packs carry CC0 license text. Every model file parsed as valid glTF 2.0 with no external links and no extensions. Model files cannot contain runnable code. Only the model and animation files were used; no scripts from those repositories.

## Siege Rush models

- **Castles, towers, the catapult, rubble, fences, trees, hills, rocks, flags and camp props:** Kay Lousberg, *KayKit Medieval Hexagon Pack 1.0*, CC0 1.0. https://kaylousberg.com
  Taken from the official GitHub copy at `KayKit-Game-Assets/KayKit-Medieval-Hexagon-Pack-1.0`.
- **Knight, hooded rogue and barbarian, with their moves:** Kay Lousberg, *KayKit Adventurers Character Pack 1.0*, CC0 1.0.
  Taken from the official GitHub copy at `KayKit-Game-Assets/KayKit-Character-Pack-Adventures-1.0`.

`siege-rush/models/*.glb` are made by `tools/siege-models.mjs` with glTF-Transform 4.5.1 (MIT, Don McCurdy, from npm). It keeps only the pieces, props and moves the game uses and packs them smaller. The game recolours each character's texture for the blue and red sides when it loads. The ram, the hawks and the fire rain are still drawn by the game's own code.

Checks done before use: both packs carry CC0 license text. Every file used is glTF 2.0 model data or a PNG texture, with no external links. Model files cannot contain runnable code. No scripts from those repositories were run.
