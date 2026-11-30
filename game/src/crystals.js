// Skyfall Isles — the six collectible sky crystals and their pickup logic.
// The six sky crystals: one hovering shard cluster per islet, spinning over a crystal
// plinth. Touching one banks it, pays a bundle of blocks and pushes the score up.
// Key export: class CrystalField — builds the shard meshes, spins them and handles pickup.
// The pickup test is a squared radius of 4.4 (about 2.1 blocks), measured in playtest so a
// player who lands on the plinth banks the shard without having to nudge the camera.

import * as THREE from 'three';
import { ISLETS, CRYSTALS_PER_ISLET } from './config.js';

const OFFSETS = {
  1: [[0, 0]],
  2: [[-1.5, 0.4], [1.5, -0.4]],
};

export function crystalSpots() {
  const spots = [];
  ISLETS.forEach((islet, index) => {
    const count = CRYSTALS_PER_ISLET[index] ?? 0;
    const layout = OFFSETS[count] ?? OFFSETS[1];
    layout.forEach(([ox, oz], i) => {
      spots.push({
        x: islet.x + 0.5 + ox,
        y: islet.topY + 2.5 + (i === 1 ? 0.55 : 0),
        z: islet.z + 0.5 + oz,
        islet: index,
      });
    });
  });
  return spots;
}

export class CrystalField {
  constructor(scene) {
    this.group = new THREE.Group();
    scene.add(this.group);
    this.shards = [];

    const coreGeometry = new THREE.OctahedronGeometry(0.42, 0);
    const shellGeometry = new THREE.OctahedronGeometry(0.66, 0);
    const ringGeometry = new THREE.TorusGeometry(0.8, 0.04, 6, 24);
    // R4: a thin sky beam above each shard, so a crystal reads from across the void in
    // the cover shot instead of vanishing into a 0.3-block speck at twenty blocks.
    const beamGeometry = new THREE.CylinderGeometry(0.07, 0.24, 7, 8, 1, true);

    for (const spot of crystalSpots()) {
      const holder = new THREE.Group();
      holder.position.set(spot.x, spot.y, spot.z);

      const core = new THREE.Mesh(coreGeometry, new THREE.MeshStandardMaterial({
        color: 0xc7b6ff,
        emissive: 0x7a5cff,
        emissiveIntensity: 2.1,
        roughness: 0.18,
        metalness: 0.35,
      }));
      const shell = new THREE.Mesh(shellGeometry, new THREE.MeshBasicMaterial({
        color: 0x9d86ff,
        transparent: true,
        opacity: 0.16,
        depthWrite: false,
      }));
      const halo = new THREE.Mesh(ringGeometry, new THREE.MeshBasicMaterial({
        color: 0xd9ccff,
        transparent: true,
        opacity: 0.55,
        depthWrite: false,
      }));
      halo.rotation.x = Math.PI * 0.5;
      const beam = new THREE.Mesh(beamGeometry, new THREE.MeshBasicMaterial({
        color: 0xb79aff,
        transparent: true,
        opacity: 0.2,
        side: THREE.DoubleSide,
        depthWrite: false,
      }));
      beam.position.y = 3.4;
      holder.add(core, shell, halo, beam);
      this.group.add(holder);

      this.shards.push({ holder, core, shell, halo, beam, spot, collected: false, phase: spot.x * 0.6 + spot.z });
    }
  }

  reset() {
    for (const shard of this.shards) {
      shard.collected = false;
      shard.holder.visible = true;
    }
  }

  update(dt, time, playerPosition) {
    let picked = null;
    for (const shard of this.shards) {
      if (shard.collected) continue;
      const bob = Math.sin(time * 1.7 + shard.phase) * 0.16;
      shard.holder.position.y = shard.spot.y + bob;
      shard.core.rotation.y += dt * 1.4;
      shard.core.rotation.x += dt * 0.6;
      shard.shell.rotation.y -= dt * 0.8;
      shard.halo.rotation.z += dt * 1.1;
      shard.halo.scale.setScalar(1 + Math.sin(time * 2.4 + shard.phase) * 0.06);
      shard.beam.material.opacity = 0.16 + Math.sin(time * 2.4 + shard.phase) * 0.05;

      const dx = shard.holder.position.x - playerPosition.x;
      const dy = shard.holder.position.y - playerPosition.y;
      const dz = shard.holder.position.z - playerPosition.z;
      if (dx * dx + dy * dy + dz * dz < 4.4) {
        shard.collected = true;
        shard.holder.visible = false;
        picked = shard;
      }
    }
    return picked;
  }

  remaining() {
    return this.shards.filter((shard) => !shard.collected).length;
  }

  collectedCount() {
    return this.shards.length - this.remaining();
  }

  allCollected() {
    return this.remaining() === 0;
  }
}
