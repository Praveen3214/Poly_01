# Titan Clash online play

Two phones play over the internet with rollback netcode (`net.js`).

- **Matchmaking:** one player creates a room and shares the 6-character code or invite link. The phones find each other through public Nostr relays (via Trystero), then connect directly with WebRTC. Fight data never goes through a game server.
- **Lag hiding:** each phone runs the fight immediately with a 2-frame input delay (3 or 4 frames on very slow connections). It predicts the friend's input and rewinds up to 10 frames when the real input differs. Inputs use an unreliable, unordered data channel, and each packet repeats any unacknowledged inputs. The two phones also keep their frame counts in step, and compare a checksum of the fight every second.
- **Relay (TURN):** some mobile networks block direct connections. `api/turn.js` gives out short-lived Cloudflare TURN credentials so those phones can still connect through a relay. The HUD shows "Relay" or "Direct" next to the ping.

## Hosting on Vercel

1. Import the GitHub repository in Vercel and set **Root Directory** to `titan-clash`. No build step is needed.
2. Optional, for mobile data: in Cloudflare, open Realtime, then TURN, and create a TURN key. In Vercel, under Project Settings, then Environment Variables, add `CF_TURN_KEY_ID` and `CF_TURN_KEY_API_TOKEN` with the key's values, then redeploy. Without them, play still works when a direct connection is possible (usually on Wi-Fi).

Online play does not work inside the Claude artifact viewer, which blocks WebRTC. Use the hosted site.

## Party Spy
Party Spy (`party-spy/`) uses the same `/api/turn` relay and the same two Vercel environment variables. Nothing extra to set up. It keeps its own rooms (`party-spy-v1`), so Titan Clash and Party Spy codes never meet.

## Blast Maze, Siege Rush, Pipe Duel, Plumb Lines, Depth Charge, Light Trails, Bridgeworks, Blind Pilot, Gully Grand Prix, Sabzi Slash, Buzz Off and Rooftop Rush
All thirteen use the same relay and keys, with their own rooms (`blast-maze-v1`, `siege-rush-v1`, `pipe-duel-v1`, `plumb-lines-v1`, `depth-charge-v1`, `light-trails-v1`, `bridgeworks-v1`, `blind-pilot-v1`, `gully-gp-v1`, `sabzi-slash-v1`, `buzz-off-v1`, `rooftop-rush-v1`, `kanpur-kalesh-v1`). They share `common/duel.js`, which wraps the rollback engine from `net.js`: each game supplies a deterministic `step(S, [in0, in1])` with integer maths only, so both phones compute the same thing.

In a Plumb Lines race each phone solves the puzzle on its own; only the progress and the solved moment go through the rollback engine, so both phones agree on who finished first.

Bridgeworks is turn-based but runs on the same engine: a move is an input that the phone holds until the board shows it, so a lost packet can never drop a move, and both clocks count in game ticks.

Blind Pilot is the one co-operative game. Both phones run the same cave from the same seed; the pilot's phone simply does not draw what the lamp and the navigator's lights have not reached. As with Depth Charge, that keeps the cave dark between friends, not against someone who opens the browser's developer tools. The navigator's taps and gate holds are inputs that the phone keeps sending until the game shows them applied, so a lost packet cannot drop a light.

Gully Grand Prix runs the whole race inside the shared engine: both players, the six computer drivers, the traffic and every item. Each phone only draws it from its own driver's seat. When the host picks "Your area", the track built from the host's local map travels in the start message; the other phone checks it before use, and if it is rejected both race a Mirchipur course. The player's rounded location goes only to the map server, never to the relay or the friend; the friend receives the track's shape and place names.

In Depth Charge each phone sends its own sub layout through its inputs once the player is ready. Both phones then hold both layouts, because the shared simulation needs them to agree on every hit. The game never draws the other player's subs before they are sunk, but the layout is in the page's memory, so this is secrecy between friends, not protection against someone who opens the browser's developer tools.

Kanpur Kalesh (`kanpur-kalesh-v1`, protocol 2) puts both players in the same town. The street map is fixed data shipped with the game and is not part of the synced state; only the players, vehicles and nearby townsfolk are. Online play has four modes (roam together, a checkpoint race, chor-sipahi tag and most fares) and leaves out the story jobs, shops and slow motion.
