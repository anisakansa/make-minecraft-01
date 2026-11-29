// Skyfall Isles — staged screenshot scenes driven by the query string.
// Staged scenes for the entry's screenshots: ?shot=start|play|build|end&seed=N builds a
// deterministic slice of a run, then sets window.__shotReady once the stage has drawn.
// Key export: prepareShot(game, kind) — the staging entry the tools/capture.mjs harness drives.

import { BLOCK, PLACEABLE } from './blocks.js';
import { ISLE, CRYSTAL_TOTAL } from './config.js';
import { formatClock } from './overlays.js';

// Deck of bridge blocks from one block coordinate to another, optionally with a gap.
function layBridge(world, from, to, { gapStart = 1, gapEnd = 1 } = {}) {
  const steps = Math.max(1, Math.ceil(Math.hypot(to.x - from.x, to.z - from.z) * 2));
  for (let i = 0; i <= steps; i += 1) {
    const t = i / steps;
    if (t > gapStart && t < gapEnd) continue;
    const x = Math.round(from.x + (to.x - from.x) * t);
    const z = Math.round(from.z + (to.z - from.z) * t);
    const y = Math.round(from.y + (to.y - from.y) * t);
    if (!world.solid(x, y, z)) world.set(x, y, z, BLOCK.BRIDGE, 0);
    // Hand-set blocks look laid, not extruded: a couple sit a step higher near the isle.
    if (t < 0.34 && !world.solid(x, y + 1, z) && i % 3 === 0) world.set(x, y - 1, z, BLOCK.STONE, 0);
  }
}

// Simulate earlier collapses so the isle's rim is already eaten back. Returns every block
// that went over the edge, so a staged shot can hang the rubble in the air.
function dropRings(game, count) {
  const removed = [];
  for (let i = 0; i < count; i += 1) {
    const ring = game.collapse.ring;
    if (ring < 2) break;
    removed.push(...game.collapse.dropRing(ring));
    game.collapse.ring -= 1;
    game.collapse.dropped += 1;
  }
  game.rebuildVoxels();
  return removed;
}

function yawToward(from, to) {
  const dx = to.x - from.x;
  const dz = to.z - from.z;
  return Math.atan2(-dx, -dz);
}

function standOn(game, x, z, yaw, pitch = -0.05) {
  const surface = game.world.surfaceY(Math.floor(x), Math.floor(z));
  let height = surface >= 0 ? surface + 1.02 : 24;
  game.player.position.set(x, height, z);
  game.player.velocity.set(0, 0, 0);
  // Nudge up out of any neighbouring block so the staged camera never sits inside geometry.
  for (let i = 0; i < 8 && game.player.intersectsWorld(); i += 1) {
    height += 1;
    game.player.position.y = height;
  }
  game.player.yaw = yaw;
  game.player.pitch = pitch;
  game.refreshCamera();
}

function refreshHud(game) {
  game.hud.update(game.hudState());
  // Staged stills should not carry the opening tip across the frame.
  game.hud.toast.className = '';
  game.hud.toastTimer = 0;
}

function shotStart(game) {
  game.mode = 'title';
  game.time = 0;
  game.overlays.showStart();
  game.hud.setVisible(false);
  game.hand.setVisible(false);
  game.updateTitleCamera();
  game.frozen = true;
}

// The twist at work: the rim is gone, a bridge runs out to the first islet and the
// countdown is inside its warning window.
function shotPlay(game) {
  game.startRun();
  dropRings(game, 5);
  game.collapse.ring = 8;
  game.collapse.timer = 4.1;
  game.collapse.warned = true;
  // Frozen shots skip updatePlaying, so put the rim warning hoop in place here.
  game.syncDanger(0);

  layBridge(game.world, { x: 47, y: 21, z: 44 }, { x: 60, y: 22, z: 47 });
  game.rebuildVoxels();

  game.collected = 2;
  game.placed = 21;
  game.elapsed = 96;
  game.inventory.bridge = 27;
  game.inventory.stone = 12;
  game.heldBlock = 'bridge';
  game.hud.select('bridge');
  game.hand.setBlock(3);

  // First person inside the chewed isle, looking out along the bridge: the warned rim (the
  // glowing line) crosses the ground ahead, the islet and its crystals beyond.
  standOn(game, 44.9, 41.6, yawToward({ x: 44.9, z: 41.6 }, { x: 62, z: 46 }), -0.2);
  refreshHud(game);
  game.frozen = true;
}

// A build in progress: the bridge stops at a gap, the islet and its crystals ahead.
function shotBuild(game) {
  game.startRun();
  dropRings(game, 7);
  game.collapse.ring = 6;
  game.collapse.timer = 8.6;
  game.syncDanger(0);

  layBridge(game.world, { x: 46, y: 21, z: 43 }, { x: 60, y: 22, z: 47 }, { gapStart: 0.74, gapEnd: 1.0 });
  game.rebuildVoxels();

  game.collected = 4;
  game.placed = 33;
  game.elapsed = 141;
  game.inventory.bridge = 9;
  game.inventory.stone = 4;
  game.heldBlock = 'bridge';
  game.hud.select('bridge');
  game.hand.setBlock(3);

  // A wide look from over the void: the eaten isle, the bridge and the islet in one frame.
  game.hand.setVisible(false);
  game.stage.camera.position.set(67, 27, 57);
  game.stage.camera.lookAt(49, 18, 40);
  game.frozen = true;
  refreshHud(game);
}

// The cover: the twist caught mid-fall. Rings are already gone, the next ring is inside its
// warning window, a half-laid bridge runs out over the void and the dropped rubble hangs
// below the eaten rim. The camera is first person, so the held bridge block is in frame.
function shotCollapse(game) {
  game.startRun();
  const removed = dropRings(game, 5);
  game.collapse.ring = 8;
  game.collapse.timer = 2.4;
  game.collapse.warned = true;
  game.syncDanger(0);

  // A bridge that stops short of the islet: the run is still being built.
  layBridge(game.world, { x: 46, y: 21, z: 43 }, { x: 60, y: 22, z: 47 }, { gapStart: 0.84, gapEnd: 1.0 });
  game.rebuildVoxels();

  game.collected = 3;
  game.placed = 26;
  game.elapsed = 112;
  game.inventory.bridge = 17;
  game.inventory.stone = 9;
  game.heldBlock = 'bridge';
  game.hud.select('bridge');
  game.hand.setBlock(3);

  // Rubble from the rings that just fell: a curtain of chunks from the eaten lip down
  // toward the void, held mid-air because a staged shot advances no simulation time.
  game.crumbs.clear();
  const near = removed.filter((cell) => Math.hypot(cell.x - 40, cell.z - 40) <= 10.2);
  game.crumbs.cascade(near, 9, { depth: 8, scale: 1.5 });

  // Wide enough to read the whole twist in one glance: the chewed isle and its red warning
  // ring on the left, the half-laid bridge and crystals on the right, the fall between.
  game.hand.setVisible(false);
  game.stage.camera.position.set(64.5, 27.5, 62);
  game.stage.camera.lookAt(44.5, 16.5, 41);
  refreshHud(game);
  game.frozen = true;
}

// The fail state with the run's real numbers: the void loss the player can actually hit.
function shotLost(game) {
  game.startRun();
  dropRings(game, 8);
  game.collected = 3;
  game.placed = 29;
  game.elapsed = 102;
  game.mode = 'lost';
  game.time = 0;
  game.hand.setVisible(false);
  game.hud.setVisible(false);
  game.selectionBox.visible = false;
  game.dangerRing.visible = false;
  game.overlays.showEnd({
    won: false,
    reason: 'You stepped off the bridge and the sky took you.',
    crystals: game.collected,
    crystalTotal: CRYSTAL_TOTAL,
    placed: game.placed,
    elapsed: game.elapsed,
    integrity: game.world.integrity(),
    score: game.score(),
  });
  game.updateEndCamera(0);
  game.frozen = true;
}

// The win screen, with the run's real numbers filled in.
function shotEnd(game) {
  game.startRun();
  dropRings(game, 9);
  game.collected = CRYSTAL_TOTAL;
  game.placed = 38;
  game.elapsed = 173;
  game.world.isleBlocksLeft = 0;
  game.mode = 'won';
  game.time = 0;
  game.hand.setVisible(false);
  game.hud.setVisible(false);
  game.overlays.showEnd({
    won: true,
    reason: 'Six crystals banked. The isle kept crumbling and it did not matter.',
    crystals: game.collected,
    crystalTotal: CRYSTAL_TOTAL,
    placed: game.placed,
    elapsed: game.elapsed,
    integrity: 0.12,
    score: game.score(),
  });
  game.frozen = true;
}

export function prepareShot(game, kind) {
  switch (kind) {
    case 'start':
      shotStart(game);
      break;
    case 'play':
      shotPlay(game);
      break;
    case 'build':
      shotBuild(game);
      break;
    case 'collapse':
      shotCollapse(game);
      break;
    case 'lost':
      shotLost(game);
      break;
    case 'end':
    case 'win':
      shotEnd(game);
      break;
    default:
      shotStart(game);
  }
  document.title = `Skyfall Isles — ${kind}`;
  return { kind, clock: formatClock(game.elapsed) };
}

export const SHOT_KINDS = ['collapse', 'start', 'play', 'lost', 'build', 'end'];
export const SHOT_SELECTABLE = PLACEABLE;
export const SHOT_ISLE = ISLE;
