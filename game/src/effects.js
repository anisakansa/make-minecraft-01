// Skyfall Isles — pooled particle crumbs and screen flashes.
// Crumbs: a small pool of instanced cubes that fly out of broken blocks and falling rings,
// then drop into the void. Also owns the short screen flashes for hits and damage.
// Key exports: class Crumbs (the particle pool) and flash(kind) for the screen flashes.

import * as THREE from 'three';
import { BLOCK_DEFS } from './blocks.js';

const MAX_CRUMBS = 320;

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
      new THREE.MeshBasicMaterial({ vertexColors: true }),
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
