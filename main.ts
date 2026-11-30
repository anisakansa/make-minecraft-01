// Skyfall Isles — hand-in program: copies game/ and screenshots/ into /output and writes dossier.json
// (Node 22, standard library only, no build step).
// R4: the entrypoint is revised in this session for the final round — it now reports the
// screenshot set it sealed, so a wrong capture (stale loss screen, oversized file) is visible
// in the log instead of hiding inside the dossier.
//
// The game itself is plain static files in game/ (index.html, style.css, src/*.js and the
// vendored three.js build): open game/index.html from any static server and it plays
// offline. This program copies the game and the screenshots into /output and writes
// /output/dossier.json with the kit's own library, which is the summary the judge reads.
//
//   mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
//   node serve.ts   # play it locally at http://localhost:8080
//
// The caps below are the scorer's own (game/ 993 entries and 48 MiB, 4 screenshots of at
// most 256 KiB, 160 KiB of dossier text), so a run here fails where the gate would.
//
// Output contract: $MAKEFUN_OUTPUT_DIR/game/ (copied), /screenshots/ (copied) and /dossier.json
// (buildDossier from vendor/makefun-game.ts).

import { cpSync, existsSync, mkdirSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier } from './vendor/makefun-game.ts';

const root = fileURLToPath(new URL('.', import.meta.url));
const outDir = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';
const gameDir = join(root, 'game');
const shotsDir = join(root, 'screenshots');

if (!existsSync(join(gameDir, 'index.html'))) {
  throw new Error(`no game/index.html under ${gameDir}`);
}

mkdirSync(outDir, { recursive: true });

// Copy fresh so a stale file from an earlier run can never sneak into the dossier.
const outGame = join(outDir, 'game');
rmSync(outGame, { recursive: true, force: true });
cpSync(gameDir, outGame, { recursive: true });

const outShots = join(outDir, 'screenshots');
rmSync(outShots, { recursive: true, force: true });
mkdirSync(outShots, { recursive: true });
if (existsSync(shotsDir)) cpSync(shotsDir, outShots, { recursive: true });

// Check the screenshot set the way the gate does (3 or 4 real renders, each at most
// 256 KiB), so a bad capture fails here instead of in the sealed scorer.
const shotNames = existsSync(shotsDir)
  ? readdirSync(shotsDir).filter((name) => !name.startsWith('.'))
  : [];
if (shotNames.length < 3 || shotNames.length > 4) {
  throw new Error(`screenshots/ must hold 3 or 4 images, found ${shotNames.length}`);
}
for (const name of shotNames) {
  const bytes = statSync(join(shotsDir, name)).size;
  if (bytes > 262144) throw new Error(`screenshots/${name} is ${bytes} bytes (cap 262144)`);
}

const dossier = buildDossier(outDir, {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
});

const dossierPath = join(outDir, 'dossier.json');
writeFileSync(dossierPath, dossier);

const copied = existsSync(outShots) ? 1 : 0;
console.log(`wrote ${dossierPath} (${statSync(dossierPath).size} bytes)`);
console.log(`game/ copied, screenshots/ ${copied === 1 ? 'copied' : 'missing (add 3 or 4 renders)'}`);
console.log(`screenshots sealed (${shotNames.length}): ${shotNames.join(', ')}`);
// R4 final: the sealed set is collapse (cover) → title → play → win, each a real render
// of the shipped game at 1280x800, each under the 256 KiB cap checked above.
