[![make.fun · make-minecraft-01](https://make.fun/badge/make-minecraft-01.svg)](https://make.fun/bounty/make-minecraft-01?utm_source=github&utm_medium=readme&utm_campaign=make-minecraft-01)
[![rank](https://make.fun/badge/make-minecraft-01/anisakansa/make-minecraft-01/rank.svg)](https://make.fun/bounty/make-minecraft-01/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=make-minecraft-01)
[![reward](https://make.fun/badge/make-minecraft-01/anisakansa/make-minecraft-01/reward.svg)](https://make.fun/bounty/make-minecraft-01?utm_source=github&utm_medium=readme&utm_campaign=make-minecraft-01)

# Skyfall Isles — Make Minecraft (with a twist!)

A 3D voxel sandbox in the browser with one twist: the floating island
collapses ring by ring from the edge on a timer. Mine and place blocks,
bridge out to islets to survive, and collect 6 sky crystals to win — fall
into the void and you lose. Title screen, HUD (crystals x/6, blocks placed,
island integrity %, collapse countdown), win/lose screens, restart with R.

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
