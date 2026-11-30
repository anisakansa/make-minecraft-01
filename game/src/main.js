// Skyfall Isles — boot entry: seed and query parsing, then the frame loop.
// Boot: read the seed and optional staged-shot query, build the game, then run the frame
// loop. A ?shot=... page advances no simulation and raises window.__shotReady after a few
// frames, so a headless browser can capture the scene deterministically.
// Main entry: the frame(now) loop kicked off by requestAnimationFrame after new Game(canvas, seed).
// A staged shot passes dt 0 to Game.update, so the collapse clock, crystal bob and particles
// all stay exactly where prepareShot placed them while the capture harness reads pixels.
// Frames still render, so the curtain-wall and crystal-beam shaders settle at that same pose.

import { Game } from './game.js';
import { prepareShot } from './shots.js';

const params = new URLSearchParams(window.location.search);
const seed = params.get('seed') ?? '1337';
const shot = params.get('shot');

const canvas = document.getElementById('world');
const game = new Game(canvas, seed);
window.__skyfall = game;

if (shot) {
  game.frozen = true;
  prepareShot(game, shot);
}

let last = performance.now();
let frames = 0;
let ready = false;

function frame(now) {
  const delta = Math.min(0.05, Math.max(0, (now - last) / 1000));
  last = now;

  // Staged shots hold their pose: dt 0 keeps every clock exactly where the scene set it.
  game.update(shot ? 0 : delta);
  game.stage.render();

  frames += 1;
  if (shot && !ready && frames >= 4) {
    ready = true;
    window.__shotReady = true;
  }
  requestAnimationFrame(frame);
}

requestAnimationFrame(frame);

// A small handle for the capture script and for curious players in the console.
window.__skyfallInfo = { seed, shot, modes: ['title', 'playing', 'paused', 'won', 'lost'] };
