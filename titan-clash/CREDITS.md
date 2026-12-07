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

- **The ram's log and its barn-door roof:** Kay Lousberg, *KayKit Mystery Monthly Series 4* (Werewolf) and *Series 6* (Monstrosity), from *The Complete KayKit Collection v6*, CC0 1.0, taken from the GitHub copy at `GeorgeQLe/assets-kaykit-3d-characters`. The game adds the wheels and the side's flag.
- **The hawks:** the Eagle from Quaternius's *Animal Pack Vol.2* (July 2017), CC0 1.0. https://quaternius.com
  Taken from the GitHub copy at `beep2bleep/FreeAssetsByKenneyNLandQuaternius`, which carries Quaternius's CC0 license text. It came as FBX and was turned into glTF with three.js 0.170's FBXLoader and GLTFExporter (MIT, from npm, used only for that step), then simplified; the game paints its wings in the side's colour.

`siege-rush/models/*.glb` are made by `tools/siege-models.mjs` with glTF-Transform 4.5.1 (MIT, Don McCurdy, from npm), meshoptimizer and sharp. It keeps only the pieces, props and moves the game uses, and compresses them (decoded with the meshoptimizer decoder listed under Party Spy models). The game recolours each character's texture for the blue and red sides when it loads. The fire rain is a burning catapult stone; arrows and the catapult's wheeled frame are still drawn by the game's own code.

Checks done before use: both packs carry CC0 license text. Every file used is glTF 2.0 model data or a PNG texture, with no external links. Model files cannot contain runnable code. No scripts from those repositories were run.

## Blast Maze models

- **The two firework bots** (Robot One and Robot Two; their trim, eyes and plating repainted amber and teal in the game): Kay Lousberg, *KayKit Mystery Monthly Series 4*, from *The Complete KayKit Collection v6*, CC0 1.0. https://kaylousberg.com
  Taken from the GitHub copy at `GeorgeQLe/assets-kaykit-3d-characters`, which carries Kay Lousberg's CC0 license text for the collection.
- **Bot moves** (idle, run, walk, pick up, death, hit, cheer, spawn): Kay Lousberg, *KayKit Character Animations 1.1*, CC0 1.0, from the same copy.
- **Barrels and the wall blocks:** Kay Lousberg, *KayKit Dungeon Remastered 1.0*, CC0 1.0. **Wooden crates and the carrot crates:** *KayKit Restaurant Bits 1.0*, CC0 1.0.
- **Stone lanterns, the fence and arch, lantern posts, autumn pines, benches, pumpkins and the stone path:** Kay Lousberg, *KayKit Halloween Bits 1.0*, CC0 1.0. **Leafy trees:** *KayKit Medieval Hexagon Pack 1.0*, CC0 1.0.
  Taken from the official GitHub copies under `KayKit-Game-Assets`.
- Built by `tools/blast-models.mjs`; decompressed with the meshoptimizer decoder listed under Party Spy models.

## Party Spy models

- **Party guests and the host** (31 costumed characters plus the Driver, recoloured gold, as the host): Kay Lousberg, *KayKit Mystery Monthly Series 4, 5 and 6* and *KayKit Adventurers 2.0*, from *The Complete KayKit Collection v6*, CC0 1.0. https://kaylousberg.com
  Taken from the GitHub copy at `GeorgeQLe/assets-kaykit-3d-characters`, which carries Kay Lousberg's CC0 license text for the collection. The collection is sold on itch.io and Patreon; buying it there supports the artist.
- **Guest moves** (idle, walk, cheer, wave, use, interact, pick up, lockpick, hold): Kay Lousberg, *KayKit Character Animations 1.1*, CC0 1.0, from the same copy.
- **Tables, food, jars, cacti, rugs, shelves, the gift tables and the desk things:** Kay Lousberg, *KayKit Restaurant Bits 1.0* and *KayKit Furniture Bits 1.0*, CC0 1.0.
  Taken from the official GitHub copies at `KayKit-Game-Assets/KayKit-Restaurant-Bits-1.0` and `KayKit-Game-Assets/KayKit-Furniture-Bits-1.0`.
- **Model decompression:** meshoptimizer 1.2.0 decoder, MIT License, Copyright 2016-2026 Arseny Kapoulkine. `vendor/meshopt_decoder.js` is `meshopt_decoder.cjs` from the npm package, unchanged; the package's sha512 matched the npm registry.

`party-spy/models/` is made by `tools/party-models.mjs` with glTF-Transform 4.5.1, meshoptimizer 1.2.0 and sharp 0.35 (Apache-2.0), all from npm. It simplifies each guest to about 5,000 triangles, turns the textures into 512 px WebP, keeps only the moves and pieces the game uses, and compresses everything with meshopt. The cigar on the action figure is left out. The stage, DJ booth, cake, flower arch, gift boxes, dance floor, walls and lights are still drawn by the game's own code.

Checks done before use: every pack carries CC0 license text. All 261 model files were parsed and checked: valid glTF 2.0, no external links or URLs, only PNG textures, no unexpected extensions. Model files cannot contain runnable code. No scripts from those repositories were run.
