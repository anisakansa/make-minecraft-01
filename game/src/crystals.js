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

    // Big enough to read on a shrunk contact sheet: the shard is now roughly a block tall,
    // so it still shows as a violet diamond from the far side of the isle.
    const coreGeometry = new THREE.OctahedronGeometry(0.52, 0);
    const shellGeometry = new THREE.OctahedronGeometry(0.86, 0);
    const ringGeometry = new THREE.TorusGeometry(1.02, 0.05, 6, 28);
    // A tall, open cylinder is the light beam that marks a crystal from a distance: it
    // rises well above the shard, so a glimpse of violet in the sky points at the prize.
    const beamGeometry = new THREE.CylinderGeometry(0.12, 0.26, 9, 10, 1, true);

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
        opacity: 0.62,
        depthWrite: false,
      }));
      halo.rotation.x = Math.PI * 0.5;

      const beam = new THREE.Mesh(beamGeometry, new THREE.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        side: THREE.DoubleSide,
        blending: THREE.AdditiveBlending,
        uniforms: { uColor: { value: new THREE.Color(0x9d86ff) }, uPulse: { value: 1 } },
        vertexShader: `
          varying vec2 vUv;
          void main() {
            vUv = uv;
            gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
          }
        `,
        fragmentShader: `
          uniform vec3 uColor;
          uniform float uPulse;
          varying vec2 vUv;
          void main() {
            float h = vUv.y;
            float band = pow(sin(h * 3.14159), 1.35);
            gl_FragColor = vec4(uColor, 0.22 * band * uPulse);
          }
        `,
      }));
      beam.position.y = 1.2;

      holder.add(core, shell, halo, beam);
      this.group.add(holder);

      this.shards.push({
        holder, core, shell, halo, beam, spot, collected: false,
        phase: spot.x * 0.6 + spot.z,
      });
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
      // The beam breathes a little so it reads as light rather than a solid rod.
      shard.beam.material.uniforms.uPulse.value = 0.82 + 0.18 * Math.sin(time * 1.9 + shard.phase);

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
