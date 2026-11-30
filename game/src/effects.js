// Skyfall Isles — pooled particle crumbs and screen flashes.
// R4: the cascade is unchanged, but the cover shot now asks it for bigger chunks
// (scale 2.3, depth 5) so the falling ring reads as rubble, not confetti.
// Crumbs: a small pool of instanced cubes that fly out of broken blocks and falling rings,
// then drop into the void. Also owns the short screen flashes for hits and damage.
// Key exports: class Crumbs (the particle pool) and flash(kind) for the screen flashes.

import * as THREE from 'three';
import { BLOCK_DEFS } from './blocks.js';

const MAX_CRUMBS = 720;

const CRUMB_COLORS = {
  1: 0x5d8f45,
  2: 0x8a909c,
  3: 0x8a6039,
  4: 0xc79a60,
  5: 0xa596ff,
};

export class Crumbs {
  constructor(scene) {
    this.mesh = new THREE.InstancedMesh(
      new THREE.BoxGeometry(0.16, 0.16, 0.16),
      // instanceColor supplies each crumb's dirt/stone tint; vertexColors would ask for a
      // per-vertex color attribute the box does not have and render every crumb black.
      new THREE.MeshBasicMaterial({}),
      MAX_CRUMBS,
    );
    this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.mesh.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(MAX_CRUMBS * 3), 3);
    this.mesh.frustumCulled = false;
    this.mesh.count = 0;
    this.scene = scene;
    scene.add(this.mesh);

    this.items = [];
    this.dummy = new THREE.Object3D();
    this.color = new THREE.Color();
  }

  spawn(x, y, z, blockId, count, spread = 3.4, upward = 2.6) {
    const color = CRUMB_COLORS[blockId] ?? 0x999999;
    for (let i = 0; i < count; i += 1) {
      if (this.items.length >= MAX_CRUMBS) this.items.shift();
      const angle = (i / Math.max(1, count)) * Math.PI * 2 + x * 0.7 + z * 0.3;
      const radius = 0.35 + ((i * 37) % 100) / 100 * 0.5;
      this.items.push({
        x: x + 0.5 + Math.cos(angle) * radius,
        y: y + 0.5 + ((i * 53) % 100) / 100 * 0.5,
        z: z + 0.5 + Math.sin(angle) * radius,
        vx: Math.cos(angle) * spread * (0.4 + ((i * 17) % 100) / 160),
        vy: upward * (0.5 + ((i * 29) % 100) / 140),
        vz: Math.sin(angle) * spread * (0.4 + ((i * 11) % 100) / 160),
        life: 1,
        color,
        size: 0.7 + ((i * 13) % 100) / 140,
      });
    }
    this.writeMatrices();
  }

  // A block's worth of crumbs when a block is mined or a ring drops.
  burstAt(x, y, z, blockId, count = 7) {
    this.spawn(x, y, z, blockId, count, 3.0, 3.0);
  }

  // A whole ring going over the edge: three chunks per block, thrown down and outward so
  // the collapse reads as falling rubble rather than blocks blinking out. depth > 0 drops
  // the debris further below the rim, which a frozen staged shot uses to hold the mid-air
  // moment for the camera.
  cascade(cells, ring = 1, { depth = 0, scale = 1 } = {}) {
    const stride = Math.max(1, Math.ceil(cells.length / 300));
    for (let i = 0; i < cells.length; i += stride) {
      const cell = cells[i];
      // Mostly the isle's grey underside stone, with the occasional sod chunk and plank.
      const palette = [0x555b66, 0x464c56, 0x5f6672, 0x4a6f37];
      for (let k = 0; k < 3; k += 1) {
        if (this.items.length >= MAX_CRUMBS) this.items.shift();
        const drop = ((i * 7 + k * 31) % 100) / 100;
        this.items.push({
          x: cell.x + 0.15 + (((i * 37 + k * 61) % 100) / 100) * 0.8,
          y: cell.y + 0.2 + (((i * 13 + k * 29) % 100) / 100) * 0.7 - drop * depth,
          z: cell.z + 0.15 + (((i * 53 + k * 19) % 100) / 100) * 0.9,
          vx: (drop - 0.5) * 2.2,
          vy: -2.6 - ((i + k) % 5) * 0.8,
          vz: ((((i * 11 + k * 23) % 100) / 100) - 0.5) * 2.2,
          life: 1.1 + ((i * 11) % 45) / 100,
          color: palette[(i + k * 3) % palette.length],
          size: (1.05 + ((i * 17 + k * 7) % 70) / 100) * scale,
        });
      }
    }
    this.writeMatrices();
  }

  update(dt) {
    if (this.items.length === 0) return;
    for (const item of this.items) {
      item.vy -= 16 * dt;
      item.x += item.vx * dt;
      item.y += item.vy * dt;
      item.z += item.vz * dt;
      item.life -= dt * 0.55;
    }
    this.items = this.items.filter((item) => item.life > 0);
    this.writeMatrices();
  }

  writeMatrices() {
    const count = this.items.length;
    for (let i = 0; i < count; i += 1) {
      const item = this.items[i];
      this.dummy.position.set(item.x, item.y, item.z);
      this.dummy.rotation.set(item.life * 4 + item.x, item.life * 3 + item.z, item.life * 2);
      const scale = Math.max(0.001, item.size * item.life);
      this.dummy.scale.setScalar(scale);
      this.dummy.updateMatrix();
      this.mesh.setMatrixAt(i, this.dummy.matrix);
      this.color.setHex(item.color);
      this.mesh.instanceColor.setXYZ(i, this.color.r, this.color.g, this.color.b);
    }
    this.mesh.count = count;
    this.mesh.instanceMatrix.needsUpdate = true;
    this.mesh.instanceColor.needsUpdate = true;
  }

  clear() {
    this.items = [];
    this.writeMatrices();
  }
}

// Cheap full-screen tints for impacts (mining, damage, crystal pick-up).
export function flash(kind) {
  const el = document.getElementById('flash');
  if (!el) return;
  el.className = '';
  void el.offsetWidth;
  el.className = `flash-${kind}`;
}

export function crumbColorFor(blockId) {
  return BLOCK_DEFS[blockId]?.id ?? 'stone';
}
