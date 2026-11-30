// Skyfall Isles — staged screenshot scenes driven by the query string.
// Staged scenes for the entry's screenshots: ?shot=start|play|build|collapse|win&seed=N builds
// a deterministic slice of a run, then sets window.__shotReady once the stage has drawn.
// Key export: prepareShot(game, kind) — the staging entry the tools/capture.mjs harness drives.
//
// Every shot sets game.collected from the crystals it actually leaves standing (see
// setProgress), so the HUD tally always agrees with what the frame shows. The cover is the
// twist caught mid-collapse with the isle already eaten back, the warned rim's curtain wall
// glowing, a half-laid bridge running out over the void and the islet's crystals in sight.

import { BLOCK } from './blocks.js';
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

// A coherent run state: `keep` names the crystal shards still standing (visible on an islet)
// and the rest are banked. game.collected is derived from that, never assigned by hand.
function setProgress(game, { placed, elapsed, keep }) {
  const shards = game.crystals.shards;
  shards.forEach((shard, index) => {
    const visible = keep.includes(index);
    shard.collected = !visible;
    shard.holder.visible = visible;
  });
  game.collected = shards.length - keep.length;
  game.placed = placed;
  game.elapsed = elapsed;
  game.heldBlock = 'bridge';
  game.hud.select('bridge');
  game.hand.setBlock(3);
}

// The soft crystal beams have not advanced a frame in a frozen shot, so nudge them once to
// a deterministic pulse value and leave them there.
function settleCrystals(game, time) {
  game.crystals.update(0, time, { x: 0, y: -999, z: 0 });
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

// The cover: the twist caught mid-fall, at higher progress than the old entry. The isle's
// rim is eaten back five rings, the next ring is inside its warning window (so the glowing
// curtain wall stands up from the doomed lip), a bridge runs out but stops short, and the
// islet's crystals and their light beams sit just beyond the gap.
function shotCollapse(game) {
  game.startRun();
  const removed = dropRings(game, 5);
  game.collapse.ring = 8;
  game.collapse.timer = 2.0;
  game.collapse.warned = true;
  game.syncDanger(0);

  layBridge(game.world, { x: 47, y: 21, z: 44 }, { x: 61, y: 22, z: 47 }, { gapStart: 0.82, gapEnd: 1.0 });
  game.rebuildVoxels();

  // Four crystals banked, the near islet's pair still standing and glowing in frame.
  setProgress(game, { placed: 46, elapsed: 150, keep: [0, 1] });
  game.inventory.bridge = 30;
  game.inventory.stone = 16;

  // Rubble from the rings that just fell: a curtain of chunky debris from the eaten lip
  // down toward the void, held mid-air because a staged shot advances no simulation time.
  // Every fourth cell, scaled up, so it reads as falling blocks rather than confetti.
  game.crumbs.clear();
  const near = removed.filter((cell) => Math.hypot(cell.x - 40, cell.z - 40) <= 10.5);
  game.crumbs.cascade(near.filter((_, index) => index % 4 === 0), 9, { depth: 9, scale: 2.3 });

  // Wide enough to read the whole twist in one glance: the chewed isle and its glowing
  // warning wall on the left, the half-laid bridge and crystals on the right.
  game.hand.setVisible(false);
  game.stage.camera.position.set(65, 25, 61);
  game.stage.camera.lookAt(46, 17.5, 41);
  settleCrystals(game, 3.4);
  refreshHud(game);
  game.frozen = true;
}

// First person out on the bridge over the void, the islet's crystals ahead. This is a
// different vantage from the old first-person still: standing on the new span, not on the
// isle, and the held bridge block is now big enough to see in the corner.
function shotPlay(game) {
  game.startRun();
  dropRings(game, 5);
  game.collapse.ring = 8;
  game.collapse.timer = 7.4;
  game.collapse.warned = false;

  layBridge(game.world, { x: 47, y: 21, z: 44 }, { x: 61, y: 22, z: 47 }, { gapStart: 0.86, gapEnd: 1.0 });
  game.rebuildVoxels();

  setProgress(game, { placed: 38, elapsed: 140, keep: [0, 1, 2] });
  game.inventory.bridge = 24;
  game.inventory.stone = 11;

  standOn(game, 54, 45.4, yawToward({ x: 54, z: 45.4 }, { x: 62, z: 47.2 }), -0.07);
  game.hand.setVisible(true);
  settleCrystals(game, 2.1);
  refreshHud(game);
  game.frozen = true;
}

// A build in progress seen from over the void: the bridge stops at a gap, the islet and
// its crystals with their beams ahead, the eaten isle behind.
function shotBuild(game) {
  game.startRun();
  dropRings(game, 6);
  game.collapse.ring = 7;
  game.collapse.timer = 6.2;
  game.collapse.warned = false;

  layBridge(game.world, { x: 46, y: 21, z: 43 }, { x: 60, y: 22, z: 47 }, { gapStart: 0.72, gapEnd: 1.0 });
  game.rebuildVoxels();

  setProgress(game, { placed: 41, elapsed: 148, keep: [0, 1] });
  game.inventory.bridge = 8;
  game.inventory.stone = 5;

  game.hand.setVisible(false);
  game.stage.camera.position.set(67, 27, 57);
  game.stage.camera.lookAt(49, 18, 40);
  settleCrystals(game, 1.6);
  refreshHud(game);
  game.frozen = true;
}

// The fail state with the run's real numbers: the void loss the player can actually hit.
function shotLost(game) {
  game.startRun();
  dropRings(game, 8);
  setProgress(game, { placed: 34, elapsed: 121, keep: [0, 3, 5] });
  game.mode = 'lost';
  game.time = 0;
  game.hand.setVisible(false);
  game.hud.setVisible(false);
  game.selectionBox.visible = false;
  game.dangerGroup.visible = false;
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

// The win screen at six of six, with the run's real numbers from the world state.
function shotEnd(game) {
  game.startRun();
  dropRings(game, 9);
  setProgress(game, { placed: 46, elapsed: 168, keep: [] });
  game.mode = 'won';
  game.time = 0;
  game.hand.setVisible(false);
  game.hud.setVisible(false);
  game.selectionBox.visible = false;
  game.dangerGroup.visible = false;
  game.collected = CRYSTAL_TOTAL;
  game.overlays.showEnd({
    won: true,
    reason: 'Six crystals banked. The isle kept crumbling and it did not matter.',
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

export const SHOT_KINDS = ['collapse', 'play', 'build', 'win', 'start', 'lost'];
export const SHOT_ISLE = ISLE;
