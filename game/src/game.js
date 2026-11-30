// Skyfall Isles — the top-level state machine tying world, player and HUD together.
// Skyfall Isles in one state machine: title, playing, paused, won, lost. It owns the world,
// the player, the collapse clock, the crystal field and the score, and feeds the HUD.
// Key export: class Game — begin/resume/pause/restart plus the per-frame update(dt).

import * as THREE from 'three';
import { Stage } from './stage.js';
import { VoxelWorld } from './world.js';
import { buildVoxelGeometry } from './mesher.js';
import { createBlockAtlas } from './textures.js';
import { Player } from './player.js';
import { Input } from './input.js';
import { SoundRack } from './audio.js';
import { Hud } from './hud.js';
import { Overlays } from './overlays.js';
import { Crumbs, flash } from './effects.js';
import { CrystalField } from './crystals.js';
import { CollapseClock } from './collapse.js';
import { Hand } from './hand.js';
import { raycastVoxel } from './raycast.js';
import {
  PLAYER, INVENTORY_START, BLOCKS_PER_CRYSTAL, SCORE, CRYSTAL_TOTAL, ISLE,
} from './config.js';
import { PLACEABLE, blockDef } from './blocks.js';

const LOOK_SENSITIVITY = 0.0023;
const HOTBAR_KEYS = ['Digit1', 'Digit2', 'Digit3', 'Digit4'];
const HOTBAR_BLOCKS = ['stone', 'bridge', 'wood', 'grass'];

export class Game {
  constructor(canvas, seed) {
    this.seed = String(seed ?? '1337');
    this.stage = new Stage(canvas);
    this.atlas = createBlockAtlas();
    this.blockMaterial = new THREE.MeshLambertMaterial({ map: this.atlas, vertexColors: true });

    this.sound = new SoundRack();
    this.input = new Input(canvas);
    this.hud = new Hud();
    this.crumbs = new Crumbs(this.stage.scene);
    this.crystals = new CrystalField(this.stage.scene);
    this.hand = new Hand(this.stage.camera, this.atlas);
    this.stage.scene.add(this.stage.camera);

    this.overlays = new Overlays({
      onPlay: () => this.begin(),
      onResume: () => this.resume(),
      onRestart: () => this.begin(),
    });
    this.overlays.setSeed(this.seed);

    this.mode = 'title';
    this.time = 0;
    this.elapsed = 0;
    this.frozen = false;
    this.shake = 0;
    this.placed = 0;
    this.collected = 0;
    this.inventory = this.freshInventory();
    this.heldBlock = 'bridge';
    this.target = null;

    this.stage.camera.rotation.order = 'YXZ';
    this.buildSelectionBox();
    this.buildDangerRing();
    this.warnBeat = 0;
    this.setupWorld();
    this.hand.setVisible(false);
    this.hud.select(this.heldBlock);

    this.input.onLockChange = (locked) => {
      if (!locked && this.mode === 'playing' && !this.frozen) this.pause();
    };
  }

  freshInventory() {
    const inventory = { stone: 0, bridge: 0, wood: 0, grass: 0, crystal: 0 };
    for (const entry of INVENTORY_START) inventory[entry.block] = entry.count;
    return inventory;
  }

  // A wireframe box that outlines the block the crosshair is on.
  buildSelectionBox() {
    const geometry = new THREE.EdgesGeometry(new THREE.BoxGeometry(1.004, 1.004, 1.004));
    this.selectionBox = new THREE.LineSegments(
      geometry,
      new THREE.LineBasicMaterial({ color: 0xffe7c2, transparent: true, opacity: 0.6 }),
    );
    this.selectionBox.visible = false;
    this.stage.scene.add(this.selectionBox);
  }

  // A glowing line that traces the ring about to fall, so the warning has a place in the
  // world and not just a banner: it brightens and blinks faster as the countdown runs out.
  // R4: the old flat annulus alone read as a thick red stripe across the ground in first
  // person, so the warning is now a glowing curtain wall around the doomed ring plus a
  // thin line on the ground — a boundary you can see, not a smear.
  buildDangerRing() {
    const wallGeometry = new THREE.CylinderGeometry(1, 1, 1.15, 128, 1, true);
    this.dangerWall = new THREE.Mesh(
      wallGeometry,
      new THREE.MeshBasicMaterial({
        color: 0xff3b1f,
        transparent: true,
        opacity: 0,
        side: THREE.DoubleSide,
        depthWrite: false,
      }),
    );
    this.dangerWall.position.set(ISLE.centerX + 0.5, ISLE.surfaceY + 1.06, ISLE.centerZ + 0.5);
    this.dangerWall.visible = false;
    this.stage.scene.add(this.dangerWall);

    const geometry = new THREE.RingGeometry(0.985, 1, 128);
    geometry.rotateX(-Math.PI * 0.5);
    this.dangerRing = new THREE.Mesh(
      geometry,
      new THREE.MeshBasicMaterial({
        color: 0xff5a2a,
        transparent: true,
        opacity: 0,
        side: THREE.DoubleSide,
        depthWrite: false,
      }),
    );
    this.dangerRing.position.set(ISLE.centerX + 0.5, ISLE.surfaceY + 1.06, ISLE.centerZ + 0.5);
    this.dangerRing.visible = false;
    this.stage.scene.add(this.dangerRing);
  }

  // Highest block top on the doomed circle, so the glowing line lies on the ground.
  rimHeight(radius) {
    let top = ISLE.surfaceY;
    for (let i = 0; i < 48; i += 1) {
      const angle = (i / 48) * Math.PI * 2;
      const x = Math.round(ISLE.centerX + 0.5 + Math.cos(angle) * radius);
      const z = Math.round(ISLE.centerZ + 0.5 + Math.sin(angle) * radius);
      top = Math.max(top, this.world.surfaceY(x, z));
    }
    return top + 1.06;
  }

  // Blink the doomed rim, shake the camera a touch and crackle while the ring is warned.
  syncDanger(dt) {
    const warn = this.collapse.warning && !this.collapse.finished && this.collapse.ring > 0;
    if (!warn) {
      this.dangerRing.visible = false;
      this.dangerWall.visible = false;
      this.warnBeat = 0;
      return;
    }
    const radius = this.collapse.ring + 0.5;
    const rimY = this.rimHeight(radius);
    this.dangerRing.visible = true;
    this.dangerRing.scale.set(radius, 1, radius);
    const urgency = 1 - Math.min(1, this.collapse.secondsLeft / 5.5);
    const beat = 0.5 + 0.5 * Math.sin(this.time * (7 + urgency * 9));
    this.dangerRing.material.opacity = 0.55 + beat * 0.3;
    this.dangerRing.position.y = rimY + 0.03 + Math.sin(this.time * 8) * 0.04;
    // The curtain wall stands on the doomed rim and pulses with the same beat, so the
    // warned ring reads as a boundary from inside the isle and from the orbit camera.
    this.dangerWall.visible = true;
    this.dangerWall.scale.set(radius, 1, radius);
    this.dangerWall.material.opacity = 0.22 + beat * (0.16 + urgency * 0.12);
    this.dangerWall.position.y = rimY + 0.55 + Math.sin(this.time * 8) * 0.04;

    // A quiet tremor under everything, plus a crack from the rim on a slow beat.
    this.shake = Math.max(this.shake, 0.05 + urgency * 0.04);
    this.warnBeat -= dt;
    if (dt > 0 && this.warnBeat <= 0) {
      this.warnBeat = 0.95 - urgency * 0.4;
      this.sound.crack();
      flash('warn');
    }
  }

  // Rebuild the voxel world and everything tied to it (new run or new seed).
  setupWorld() {
    if (this.voxelMesh) {
      this.stage.scene.remove(this.voxelMesh);
      this.voxelMesh.geometry.dispose();
    }
    this.world = new VoxelWorld(this.seed);
    this.collapse = new CollapseClock(this.world);
    this.voxelMesh = new THREE.Mesh(buildVoxelGeometry(this.world), this.blockMaterial);
    this.voxelMesh.castShadow = true;
    this.voxelMesh.receiveShadow = true;
    this.stage.scene.add(this.voxelMesh);
    this.rebuildVoxels();
  }

  // The world changed by one block: swap in a fresh geometry.
  rebuildVoxels() {
    const old = this.voxelMesh.geometry;
    this.voxelMesh.geometry = buildVoxelGeometry(this.world);
    old.dispose();
  }

  spawnPoint() {
    const x = ISLE.centerX;
    const z = ISLE.centerZ;
    const top = this.world.surfaceY(x, z);
    return { x: x + 0.5, y: top + 1.02, z: z + 0.5 };
  }

  startRun() {
    this.setupWorld();
    this.crystals.reset();
    this.crumbs.clear();
    this.inventory = this.freshInventory();
    this.placed = 0;
    this.collected = 0;
    this.elapsed = 0;
    this.shake = 0;
    this.target = null;
    this.warnBeat = 0;
    this.dangerRing.visible = false;
    this.dangerWall.visible = false;
    this.heldBlock = 'bridge';
    this.player = new Player(this.world, this.spawnPoint());
    this.player.yaw = -1.91;
    this.player.pitch = -0.12;
    this.hud.select(this.heldBlock);
    this.hand.setBlock(3);
    this.hand.setVisible(true);
    this.hud.setVisible(true);
    this.overlays.hideStart();
    this.overlays.hideEnd();
    this.overlays.hidePause();
    this.mode = 'playing';
    this.frozen = false;
    this.hud.showToast('Bridge out before the edge reaches you', 'good');
    this.refreshCamera();
    this.hud.update(this.hudState());
  }

  begin() {
    this.sound.unlock();
    this.startRun();
    this.input.requestLock();
  }

  resume() {
    this.sound.unlock();
    this.overlays.hidePause();
    this.mode = 'playing';
    this.input.requestLock();
  }

  pause() {
    if (this.mode !== 'playing') return;
    this.mode = 'paused';
    this.overlays.showPause();
  }

  restart() {
    this.sound.unlock();
    this.startRun();
    this.input.requestLock();
  }

  score() {
    return this.collected * SCORE.crystal + this.placed * SCORE.placedBlock
      + Math.floor(this.elapsed) * SCORE.survivedSecond;
  }

  hudState() {
    return {
      crystals: this.collected,
      crystalTotal: CRYSTAL_TOTAL,
      integrity: this.world.integrity(),
      countdown: this.collapse.secondsLeft,
      warning: this.collapse.warning,
      ring: Math.max(0, this.collapse.ring),
      ringTotal: ISLE.ringCount,
      collapseFinished: this.collapse.finished,
      placed: this.placed,
      score: this.score(),
      inventory: this.inventory,
    };
  }

  // --- frame update ---------------------------------------------------------

  update(dt) {
    this.time += dt;
    this.stage.followCamera(dt);

    if (this.mode === 'title') {
      this.updateTitleCamera();
      this.crystals.update(dt, this.time, { x: 0, y: -999, z: 0 });
      this.hand.setVisible(false);
      this.crumbs.update(dt);
      return;
    }

    if (this.mode === 'playing' && !this.frozen) {
      this.updatePlaying(dt);
    } else if (this.mode === 'won' || this.mode === 'lost' || this.mode === 'paused') {
      this.updateEndCamera(dt);
      this.crystals.update(dt, this.time, { x: 0, y: -999, z: 0 });
      // R restarts from any screen (the end screens and the pause card both say so).
      if (this.input.tapped('KeyR') && !this.frozen) {
        this.input.endFrame();
        this.startRun();
        this.input.requestLock();
        return;
      }
      this.input.endFrame();
    }

    this.crumbs.update(dt);
    this.hud.tick(dt);
  }

  updatePlaying(dt) {
    this.handleKeys();

    const look = this.input.takeLook();
    this.player.yaw -= look.x * LOOK_SENSITIVITY;
    this.player.pitch -= look.y * LOOK_SENSITIVITY;
    this.player.pitch = Math.max(-1.45, Math.min(1.45, this.player.pitch));

    const movement = this.input.movement();
    const result = this.player.step(dt, movement);
    this.elapsed += dt;

    this.refreshCamera();
    this.updateTarget();
    if (this.input.takeMine()) this.mineBlock();
    if (this.input.takePlace()) this.placeBlock();

    this.hand.update(dt, result.horizontal > 0.6);
    this.shake = Math.max(0, this.shake - dt * 1.6);

    const event = this.collapse.update(dt);
    if (event) this.handleCollapse(event);
    this.syncDanger(dt);

    const picked = this.crystals.update(dt, this.time, {
      x: this.player.position.x,
      y: this.player.position.y + 0.9,
      z: this.player.position.z,
    });
    if (picked) this.collectCrystal(picked);

    if (this.crystals.collectedCount() >= CRYSTAL_TOTAL) {
      this.endRun(true, 'Six crystals banked. The isle kept crumbling and it did not matter.');
      return;
    }
    if (result.fell) {
      this.endRun(false, 'You stepped off the edge and the sky took you.');
      return;
    }
    if (this.collapse.finished) {
      this.endRun(false, 'The last ring fell. The isle is gone, and the crystals were never yours.');
      return;
    }

    this.hud.update(this.hudState());
    this.input.endFrame();
  }

  handleKeys() {
    HOTBAR_KEYS.forEach((code, index) => {
      if (this.input.tapped(code)) this.selectBlock(HOTBAR_BLOCKS[index]);
    });
    if (this.input.tapped('KeyM')) {
      const muted = this.sound.toggleMute();
      this.hud.showToast(muted ? 'Sound off' : 'Sound on');
    }
    if (this.input.tapped('KeyR')) {
      this.startRun();
      this.input.requestLock();
    }
  }

  selectBlock(id) {
    if (!PLACEABLE[id]) return;
    this.heldBlock = id;
    this.hud.select(id);
    this.hand.setBlock(PLACEABLE[id]);
  }

  refreshCamera() {
    const eye = this.player.eyePosition();
    const shake = this.shake;
    this.stage.camera.position.set(
      eye.x + Math.sin(this.time * 61) * shake * 0.13,
      eye.y + Math.sin(this.time * 47) * shake * 0.16,
      eye.z + Math.cos(this.time * 53) * shake * 0.13,
    );
    this.stage.camera.rotation.y = this.player.yaw;
    this.stage.camera.rotation.x = this.player.pitch;
    this.stage.camera.rotation.z = Math.sin(this.time * 2.1) * 0.004;

    const dir = this.player.forwardVector();
    this.stage.sun.position.set(
      this.player.position.x + dir.x * 30 + 26,
      this.player.position.y + 52,
      this.player.position.z + dir.z * 30 + 18,
    );
  }

  updateTarget() {
    const eye = this.player.eyePosition();
    const direction = this.player.forwardVector();
    this.target = raycastVoxel(this.world, eye, direction, PLAYER.reach);
    if (this.target) {
      this.selectionBox.visible = true;
      this.selectionBox.position.set(
        this.target.block.x + 0.5,
        this.target.block.y + 0.5,
        this.target.block.z + 0.5,
      );
    } else {
      this.selectionBox.visible = false;
    }
  }

  mineBlock() {
    if (!this.target) return;
    const { x, y, z } = this.target.block;
    const id = this.world.get(x, y, z);
    const def = blockDef(id);
    if (!def) return;
    this.world.clear(x, y, z);
    this.inventory[def.drop] = (this.inventory[def.drop] ?? 0) + 1;
    this.crumbs.burstAt(x, y, z, id, 8);
    this.sound.mine(def.id);
    flash('mine');
    this.hand.swingNow();
    this.rebuildVoxels();
    this.updateTarget();
  }

  placeBlock() {
    if (!this.target) return;
    const blockId = PLACEABLE[this.heldBlock];
    if (!blockId) return;
    const cell = this.target.place;
    if ((this.inventory[this.heldBlock] ?? 0) <= 0) {
      this.sound.deny();
      this.hud.showToast(`No ${this.heldBlock} left — mine some ground`, 'warn');
      return;
    }
    if (!this.world.inside(cell.x, cell.y, cell.z) || this.world.solid(cell.x, cell.y, cell.z)) {
      this.sound.deny();
      return;
    }
    if (this.player.occupiesCell(cell)) {
      this.sound.deny();
      return;
    }
    this.world.set(cell.x, cell.y, cell.z, blockId, 0);
    this.inventory[this.heldBlock] -= 1;
    this.placed += 1;
    this.sound.place();
    flash('place');
    this.hand.swingNow();
    this.crumbs.spawn(cell.x, cell.y, cell.z, blockId, 3, 1.6, 1.1);
    this.rebuildVoxels();
    this.updateTarget();
  }

  collectCrystal(shard) {
    this.collected += 1;
    this.inventory.bridge += BLOCKS_PER_CRYSTAL;
    this.sound.collect();
    flash('collect');
    this.hud.pulseCrystals();
    this.crumbs.spawn(
      Math.floor(shard.spot.x), Math.floor(shard.spot.y), Math.floor(shard.spot.z), 5, 24, 5.5, 4.2,
    );
    this.hud.showToast(`Crystal ${this.collected}/${CRYSTAL_TOTAL} — +${BLOCKS_PER_CRYSTAL} bridge blocks`, 'good');
  }

  handleCollapse(event) {
    if (event.type === 'warn') {
      this.sound.warn();
      this.hud.showToast(`Ring ${event.ring} gives way in ${Math.ceil(event.seconds)}s`, 'warn');
      return;
    }
    this.sound.collapse();
    this.shake = 1.4;
    flash('collapse');
    this.dangerRing.visible = false;
    this.dangerWall.visible = false;
    // Every block of the ring goes over the edge as rubble, so the twist is visible in play
    // and in the cover screenshot: hundreds of chunks, not a geometry swap.
    this.crumbs.cascade(event.removed, event.ring);
    this.rebuildVoxels();
    this.hud.showToast(
      event.last
        ? 'The last ring fell — the isle is spent'
        : `Ring ${event.ring} fell (${event.removed.length} blocks) · next in ${Math.ceil(this.collapse.interval)}s`,
      'warn',
    );
  }

  endRun(won, reason) {
    this.mode = won ? 'won' : 'lost';
    this.input.exitLock();
    this.hand.setVisible(false);
    this.selectionBox.visible = false;
    this.dangerRing.visible = false;
    this.dangerWall.visible = false;
    this.overlays.showEnd({
      won,
      reason,
      crystals: this.collected,
      crystalTotal: CRYSTAL_TOTAL,
      placed: this.placed,
      elapsed: this.elapsed,
      integrity: this.world.integrity(),
      score: this.score(),
    });
    if (won) this.sound.win();
    else {
      this.sound.lose();
      flash('hit');
    }
    this.hud.setVisible(false);
  }

  updateTitleCamera() {
    const angle = 1.05 + this.time * 0.06;
    const radius = 38;
    this.stage.camera.position.set(
      ISLE.centerX + Math.cos(angle) * radius,
      26,
      ISLE.centerZ + Math.sin(angle) * radius,
    );
    this.stage.camera.lookAt(ISLE.centerX, 17, ISLE.centerZ);
    this.selectionBox.visible = false;
  }

  updateEndCamera(dt) {
    const angle = 0.9 + this.time * 0.04;
    const radius = 26;
    this.stage.camera.position.set(
      ISLE.centerX + Math.cos(angle) * radius,
      32,
      ISLE.centerZ + Math.sin(angle) * radius,
    );
    this.stage.camera.lookAt(ISLE.centerX, 15, ISLE.centerZ);
    this.shake = Math.max(0, this.shake - dt);
  }
}
