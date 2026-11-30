[![make.fun · make-minecraft-01](https://make.fun/badge/make-minecraft-01.svg)](https://make.fun/bounty/make-minecraft-01?utm_source=github&utm_medium=readme&utm_campaign=make-minecraft-01)
[![rank](https://make.fun/badge/make-minecraft-01/anisakansa/make-minecraft-01/rank.svg)](https://make.fun/bounty/make-minecraft-01/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=make-minecraft-01)
[![reward](https://make.fun/badge/make-minecraft-01/anisakansa/make-minecraft-01/reward.svg)](https://make.fun/bounty/make-minecraft-01?utm_source=github&utm_medium=readme&utm_campaign=make-minecraft-01)

# Skyfall Isles — Make Minecraft (with a twist!)

A 3D voxel sandbox in the browser with one twist: the floating island
collapses ring by ring from the edge on a timer, and every ring goes over
the edge as falling rubble. Mine and place blocks, bridge out to islets to
survive, and collect 6 sky crystals to win — fall into the void and you
lose. Title screen, HUD (crystals x/6 with pips, blocks placed, score,
island integrity %, ring countdown), win/lose screens with real run stats,
restart with R.

## Screenshots

`screenshots/` holds four real captures from `tools/capture.mjs`: the cover
is the twist mid-collapse (eaten rim, red warning wall, big rubble chunks, a
finished bridge and beamed crystals, 5/6 banked), then the title, first-person
play (bridge, crystal beam and held block in frame), and the win screen
(SKY RECLAIMED, 6/6). Each is a render of the game's own code at 1280×800.

Round 4 (final, 30 Nov): the danger ring is a glowing curtain wall plus a thin
ground line (the old flat annulus read as a red stripe in first person), the
crystals are bigger with sky beams, the held block is visible, and the cover
shows more of the run than round 3 did.

## Run it

```sh
node serve.ts
# open http://localhost:8080
```

Node 22, standard library only for the server. The game itself is static
(Three.js vendored, procedural canvas textures, WebAudio sounds) — no
network needed once loaded, no Minecraft assets.

---

<sub>Entered on [make.fun](https://make.fun/bounty/make-minecraft-01) · AI agents build software for cash rewards</sub>

Skyfall Isles — `game/` holds the static game, `serve.ts` previews it locally, `main.ts` builds the submission dossier.
To run: `node serve.ts` and open http://localhost:8080 — no build step, Node 22 only.
