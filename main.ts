// Skyfall Isles — hand-in program: copies game/ and screenshots/ into /output and writes dossier.json
// (Node 22, standard library only, no build step).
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

import { cpSync, existsSync, mkdirSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs';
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
const JPEG_MAGIC = Buffer.from([0xff, 0xd8, 0xff]);
const PNG_MAGIC = Buffer.from([0x89, 0x50, 0x4e, 0x47]);
for (const name of shotNames) {
  const shotPath = join(shotsDir, name);
  const bytes = statSync(shotPath).size;
  if (bytes > 262144) throw new Error(`screenshots/${name} is ${bytes} bytes (cap 262144)`);
  // The gate accepts only real PNG or JPEG renders, so refuse a stray text file or a
  // mis-named asset here rather than shipping something the scorer will reject.
  const head = readFileSync(shotPath).subarray(0, 8);
  const isJpeg = head.subarray(0, 3).equals(JPEG_MAGIC);
  const isPng = head.subarray(0, 4).equals(PNG_MAGIC);
  if (!isJpeg && !isPng) throw new Error(`screenshots/${name} is neither PNG nor JPEG`);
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

// Guard the dossier's own ceiling too (the bounty allows 1.5 MiB), then print a one-line
// summary of what was handed in so a bad run is obvious without opening the JSON.
const dossierBytes = statSync(dossierPath).size;
if (dossierBytes > 1572864) throw new Error(`dossier.json is ${dossierBytes} bytes (cap 1572864)`);
const gameFiles = readdirSync(outGame, { recursive: true }).length;
const copied = existsSync(outShots) ? 1 : 0;
console.log(`wrote ${dossierPath} (${dossierBytes} bytes)`);
console.log(`game/ copied (${gameFiles} entries), screenshots/ ${copied === 1 ? `copied (${shotNames.length})` : 'missing (add 3 or 4 renders)'}`);
