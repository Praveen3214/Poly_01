# Titan Clash credits

The eight fighters, their costumes, the arenas, the effects and the game code are original to this project.

Third-party assets (all free to use, including commercially):

- **Fighter bodies:** Quaternius, *Universal Base Characters* (standard, the free tier: the male and female superhero bodies, with their eyes and brows), CC0 1.0. https://quaternius.com
  Taken from the GitHub copy at `aribornstein/Portal-Boxing` (`assets/source/quaternius/base`), which records the official itch.io archive's SHA-256 and carries Quaternius's CC0 license text (`License_Standard.txt`).
- **Hairstyles** (Sera's long hair; Bram's buzzed hair and beard): Quaternius, *Universal Base Characters* (standard), the *Hair_Long*, *Hair_Buzzed* and *Hair_Beard* models with their textures, CC0 1.0, from the same copy. The game tints them. `assets/hair.glb` is made by `tools/hair-models.mjs`. It removes the pack's skeleton, keeps each hairstyle in its body's rest space, and compresses the result like the bodies. If it does not load, those two fighters appear without hair.
- **Skeleton and animations:** Quaternius, *Universal Animation Library* (standard), CC0 1.0. https://quaternius.com
  Taken from the GitHub copy at `J-Ponzo/gltf-universal-animation-library`.
- **Extra animations** (stance, kick, block, falls, dodges, throw, cast and more): Kay Lousberg, *KayKit Character Animations 1.1*, CC0 1.0. https://kaylousberg.com
  Taken from the copy in `NoLimitNexus/game-models` (`library/animations`).
- **3D engine:** three.js r170, MIT License, Copyright 2010-2024 three.js authors. Bundled in `vendor/three-bundle.js`.
- **Online matchmaking:** Trystero 0.27.0 (MIT, Dan Motzenbecker) with @noble/secp256k1 3.2.0 (MIT, Paul Miller), from npm. Bundled with esbuild in `vendor/trystero.js`. `npm audit` reported no known vulnerabilities in these packages.

`assets/fighters.glb` holds the fighters: both bodies, the skeleton and 39 animations. `tools/bake.mjs` maps the KayKit animations onto the Quaternius skeleton and saves the skeleton with its animations (run with Node 22 and three.js 0.170.0; the paths to the two source folders are at the top of `tools/load.mjs`). `tools/fighter-bodies.mjs` then fits a copy of that skeleton to each body, moves the bodies' skin weights onto it by bone name, and compresses the file with glTF-Transform 4.5.1, meshoptimizer and sharp (WebP textures). The game paints each fighter's costume over the body's skin texture and builds the horns, masks, visors, wings and other extras in code.

Checks done before use: all three packs carry CC0 license text. Every model file parsed as valid glTF 2.0 with no external links and no extensions, and every texture is a real PNG. Model files cannot contain runnable code. Only the model, texture and animation files were used; no scripts from those repositories.

## Titan Clash arena props

- **Temple banners and candles; the dock's large barrels:** Kay Lousberg, *KayKit Dungeon Remastered 1.0*, CC0 1.0. https://kaylousberg.com
- **Stone lanterns; the magma pit's skulls, bones, ribcage, skull posts and melted candles:** Kay Lousberg, *KayKit Halloween Bits 1.0*, CC0 1.0.
- **Crates, barrels, sacks and pallets on the dock; the magma pit's rocks:** Kay Lousberg, *KayKit Medieval Hexagon Pack 1.0*, CC0 1.0.
  All from the official KayKit GitHub copies (`KayKit-Game-Assets`), the same ones listed under the other games.

`assets/arena.glb` is made by `tools/arena-models.mjs` with glTF-Transform 4.5.1, meshoptimizer and sharp, and decoded in the game with the meshoptimizer decoder listed under Party Spy models. If it does not load, the arenas keep their shapes built in code.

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

## Pipe Duel
Pipe Duel (`pipe-duel/`) is an original game. It uses no third-party assets: the board, pipes, tanks, valves and effects are drawn by the game's own code with three.js (listed above), and the sounds are made in the browser.

## Plumb Lines
Plumb Lines (`plumb-lines/`) is an original puzzle game in the path-joining genre. It uses no third-party art or sound: the board, pipes and taps are drawn by the game's own code on a 2D canvas, and the sounds are made in the browser. Every puzzle was made by `tools/plumb-levels.mjs`, which builds a random board and keeps it only if a solver finds exactly one solution. Fonts: Titan One and Nunito from Google Fonts (SIL Open Font License).

## Depth Charge
Depth Charge (`depth-charge/`) is an original game in the old pencil-and-paper hidden-fleet genre, with its own rules (both players fire at the same time, sonar, one depth charge). It uses no third-party art or sound: the seas, subs and effects are drawn by the game's own code on a 2D canvas, and the sounds are made in the browser. Fonts: Black Ops One and Nunito from Google Fonts (SIL Open Font License).

## Light Trails
Light Trails (`light-trails/`) is an original game in the trail-wall arena genre. It uses no third-party art or sound: the sparklers, trails and lanterns are drawn by the game's own code on a 2D canvas, and the sounds are made in the browser. Fonts: Righteous and Nunito from Google Fonts (SIL Open Font License).

## Bridgeworks
Bridgeworks (`bridgeworks/`) is an original presentation of the classic hex connection game, whose rules are in the public domain. It uses no third-party art or sound: the river, pilings and banks are drawn by the game's own code on a 2D canvas, and the sounds are made in the browser. The computer opponent is the game's own code. Fonts: Alfa Slab One and Nunito from Google Fonts (SIL Open Font License).

## Blind Pilot
Blind Pilot (`blind-pilot/`) is an original game. It uses no third-party art or sound: the cave, craft, map and lights are drawn by the game's own code on a 2D canvas, the caves are generated by the game from a seed, and the sounds are made in the browser. The computer pilot and navigator are the game's own code. Fonts: Lilita One and Nunito from Google Fonts (SIL Open Font License).

## Gully Grand Prix
Gully Grand Prix (`gully-gp/`) is an original game set in an invented town. It uses no third-party models, textures or sound: the vehicles, streets and signs are built from simple shapes by the game's own code, the title picture is painted by the game's own code, and the sounds and music are generated in the browser. It draws with three.js (MIT licence), already used elsewhere in this collection. Fonts: Bangers, Baloo 2 and Nunito from Google Fonts (SIL Open Font License).

"Race near me" builds a track from roads and place names around the player, looked up at play time from OpenStreetMap through the public Overpass API. Map data © OpenStreetMap contributors, available under the Open Database Licence (https://www.openstreetmap.org/copyright). No map data is stored in this repository.

## Sabzi Slash
Sabzi Slash (`sabzi-slash/`) is an original game. It uses no third-party art or sound: the stall, vegetables and effects are drawn by the game's own code on a 2D canvas, and the sounds are made in the browser. Fonts: Chewy and Nunito from Google Fonts (SIL Open Font License).

## Buzz Off
Buzz Off (`buzz-off/`) is an original game. It uses no third-party art or sound: the room, the sleeper and the bugs are drawn by the game's own code on a 2D canvas, and the sounds are made in the browser. Fonts: Chewy and Nunito from Google Fonts (SIL Open Font License).

## Rooftop Rush
Rooftop Rush (`rooftop-rush/`) is an original game. It uses no third-party art or sound: the runner, rooftops, kites and skyline are drawn by the game's own code on a 2D canvas, the course is generated by the game from a seed, and the sounds are made in the browser. Fonts: Chewy and Nunito from Google Fonts (SIL Open Font License).

## Kanpur Kalesh
Kanpur Kalesh (`kanpur-kalesh/`) is an original game: its story, characters, jobs, dialogue, sounds and music are its own.

- **Map:** the roads, road and locality names, public landmark names, building outlines and heights, river, lakes, parks and railway of Kanpur come from open map data: © OpenStreetMap contributors and the Overture Maps Foundation (release 2026-12-16.0; ODbL and CDLA-Permissive-2.0). `kanpur-kalesh/tools/build_city.py` and `build_overview.py` turned that data into the files in `kanpur-kalesh/map/`. Building fronts, signs, shop names, traffic, street furniture and trees outside parks are generated.
- **Cars and street props:** five cars, streetlight, traffic light, bench, bush, water tower and `citybits_texture.png` are unchanged files from KayKit City Builder Bits 1.0 by Kay Lousberg (CC0), from the KayKit-Game-Assets repository on GitHub. Archive sha256 `0d1a41ef653751fcd718a57531c29d600be61eb71700cb7f062f75cdea0d7e0b`. The other vehicles (scooter, motorbike, auto, e-rickshaw, tempo, bus, cycle, tractor) are built by the game's code.
- **People:** `models/people.glb` is made by `tools/people.mjs` from this site's existing fighter models (credited under Titan Clash above).
- **Bimal Pan Palace** is a real shop, included at the request of the site's owner and placed from its street address; it is not affiliated with this game.
- **Fonts:** Shrikhand, Baloo 2 and Nunito from Google Fonts (SIL Open Font License).
