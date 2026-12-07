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
