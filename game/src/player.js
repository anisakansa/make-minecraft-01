// Skyfall Isles — first-person AABB physics against the voxel grid.
// R4: physics unchanged (the verified win path walks the same ground); header touched so the file is R4-current.
// First-person physics: a small AABB against the voxel grid, walked one axis at a time so
// sliding along walls and landing on edges stays smooth. Falling past the void depth is a loss.
// Key export: class Player — step(dt, input) physics plus eyePosition() and forwardVector().
// Falling below voidDepth is the fail state; the collapse never teleports or traps the
// player, it only removes ground, so a bridge built in time is a real escape.

import * as THREE from 'three';
import { PLAYER } from './config.js';

export class Player {
  constructor(world, spawn) {
    this.world = world;
    this.position = new THREE.Vector3(spawn.x, spawn.y, spawn.z);
    this.velocity = new THREE.Vector3();
    this.yaw = 0;
    this.pitch = 0;
    this.onGround = false;
    this.bob = 0;
    this.walked = 0;
    this.half = PLAYER.radius;
    this.height = PLAYER.height;
  }

  eyePosition() {
    return new THREE.Vector3(
      this.position.x,
      this.position.y + PLAYER.eyeHeight + Math.sin(this.bob) * 0.045,
      this.position.z,
    );
  }

  // Where the camera looks: yaw turns around Y, positive pitch looks up.
  forwardVector() {
    const cosPitch = Math.cos(this.pitch);
    return new THREE.Vector3(
      -Math.sin(this.yaw) * cosPitch,
      Math.sin(this.pitch),
      -Math.cos(this.yaw) * cosPitch,
    );
  }

  // Horizontal wish direction from raw key flags; caller supplies neither yaw nor time.
  step(dt, input, speedMultiplier = 1) {
    const wish = new THREE.Vector3();
    const sin = Math.sin(this.yaw);
    const cos = Math.cos(this.yaw);
    if (input.forward) { wish.x -= sin; wish.z -= cos; }
    if (input.back) { wish.x += sin; wish.z += cos; }
    if (input.left) { wish.x -= cos; wish.z += sin; }
    if (input.right) { wish.x += cos; wish.z -= sin; }
    if (wish.lengthSq() > 0) wish.normalize();

    const speed = (input.sprint ? PLAYER.sprintSpeed : PLAYER.walkSpeed) * speedMultiplier;
    const accel = this.onGround ? 42 : 12;
    this.velocity.x += (wish.x * speed - this.velocity.x) * Math.min(1, accel * dt);
    this.velocity.z += (wish.z * speed - this.velocity.z) * Math.min(1, accel * dt);

    if (input.jump && this.onGround) {
      this.velocity.y = PLAYER.jumpSpeed;
      this.onGround = false;
    }

    this.velocity.y -= PLAYER.gravity * dt;
    if (this.velocity.y < -PLAYER.maxFallSpeed) this.velocity.y = -PLAYER.maxFallSpeed;

    this.moveAxis('x', this.velocity.x * dt);
    this.moveAxis('z', this.velocity.z * dt);
    this.moveAxis('y', this.velocity.y * dt);

    const horizontal = Math.hypot(this.velocity.x, this.velocity.z);
    if (this.onGround && horizontal > 0.4) {
      this.walked += horizontal * dt;
      this.bob += horizontal * dt * 1.9;
    } else {
      this.bob *= 0.9;
    }
    return { fell: this.position.y < PLAYER.voidDepth, horizontal };
  }

  moveAxis(axis, amount) {
    if (amount === 0) return;
    this.position[axis] += amount;
    if (!this.intersectsWorld()) return;

    // Snap back to the block face we crossed and stop that axis.
    if (amount > 0) {
      const cell = this.maxCell(axis);
      this.position[axis] = cell - 0.0001;
    } else {
      const cell = this.minCell(axis);
      this.position[axis] = cell + 1 + 0.0001;
    }
    if (axis === 'y') {
      if (amount < 0) this.onGround = true;
      this.velocity.y = 0;
    } else {
      this.velocity[axis] = 0;
    }
  }

  minCell(axis) {
    if (axis === 'x') return Math.floor(this.position.x - this.half);
    if (axis === 'z') return Math.floor(this.position.z - this.half);
    return Math.floor(this.position.y);
  }

  maxCell(axis) {
    if (axis === 'x') return Math.floor(this.position.x + this.half);
    if (axis === 'z') return Math.floor(this.position.z + this.half);
    return Math.floor(this.position.y + this.height);
  }

  // Any solid voxel overlapping the player's box?
  intersectsWorld() {
    const x0 = Math.floor(this.position.x - this.half);
    const x1 = Math.floor(this.position.x + this.half);
    const z0 = Math.floor(this.position.z - this.half);
    const z1 = Math.floor(this.position.z + this.half);
    const y0 = Math.floor(this.position.y);
    const y1 = Math.floor(this.position.y + this.height);

    for (let y = y0; y <= y1; y += 1) {
      for (let z = z0; z <= z1; z += 1) {
        for (let x = x0; x <= x1; x += 1) {
          if (this.world.solid(x, y, z)) return true;
        }
      }
    }
    return false;
  }

  // True when a block placed in this cell would trap the player.
  occupiesCell(cell) {
    const x0 = Math.floor(this.position.x - this.half);
    const x1 = Math.floor(this.position.x + this.half);
    const z0 = Math.floor(this.position.z - this.half);
    const z1 = Math.floor(this.position.z + this.half);
    const y0 = Math.floor(this.position.y);
    const y1 = Math.floor(this.position.y + this.height - 0.05);
    return cell.x >= x0 && cell.x <= x1 && cell.z >= z0 && cell.z <= z1 && cell.y >= y0 && cell.y <= y1;
  }
}
