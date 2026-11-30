// Skyfall Isles — voxel grid storage and deterministic world generation.
// The voxel world: fixed-size grid storage plus the deterministic generation of one
// floating isle (tagged by collapse ring) and the islets around it that never crumble.
// Key export: class VoxelWorld — get/set/clear/solid storage plus generate() and integrity().
// Isle blocks carry a collapse ring (1 = centre, 13 = rim); islet blocks and anything the
// player places carry ring 0, which is why a bridge can outlive the ground it left.
// integrity() is isleBlocksLeft / isleBlocksStart, so the HUD reads 100% until a ring falls.

import { WORLD, ISLE, ISLETS } from './config.js';
import { AIR, BLOCK } from './blocks.js';
import { createRng, valueNoise2D } from './rng.js';

export class VoxelWorld {
  constructor(seed) {
    this.seed = String(seed);
    this.width = WORLD.width;
    this.height = WORLD.height;
    this.depth = WORLD.depth;
    this.voxels = new Uint8Array(this.width * this.height * this.depth);
    // Collapse ring of an isle block (1..ringCount), 0 for islets and player blocks.
    this.rings = new Uint8Array(this.width * this.height * this.depth);
    this.ringTotals = new Array(ISLE.ringCount + 1).fill(0);
    this.isleBlocksLeft = 0;
    this.isleBlocksStart = 1;
    this.generate();
  }

  index(x, y, z) {
    return (y * this.depth + z) * this.width + x;
  }

  inside(x, y, z) {
    return x >= 0 && y >= 0 && z >= 0 && x < this.width && y < this.height && z < this.depth;
  }

  get(x, y, z) {
    if (!this.inside(x, y, z)) return AIR;
    return this.voxels[this.index(x, y, z)];
  }

  set(x, y, z, id, ring = 0) {
    if (!this.inside(x, y, z)) return false;
    const i = this.index(x, y, z);
    const previous = this.voxels[i];
    if (ring === 0 && previous !== AIR && this.rings[i] > 0) this.isleBlocksLeft -= 1;
    if (ring > 0 && previous === AIR) {
      this.ringTotals[ring] += 1;
      this.isleBlocksLeft += 1;
    }
    this.voxels[i] = id;
    this.rings[i] = id === AIR ? 0 : ring;
    return previous !== id;
  }

  clear(x, y, z) {
    return this.set(x, y, z, AIR, 0);
  }

  solid(x, y, z) {
    return this.get(x, y, z) !== AIR;
  }

  ringAt(x, y, z) {
    if (!this.inside(x, y, z)) return 0;
    return this.rings[this.index(x, y, z)];
  }

  // Highest solid block at a column, used for spawns and crystal placement.
  surfaceY(x, z) {
    for (let y = this.height - 1; y >= 0; y -= 1) {
      if (this.solid(x, y, z)) return y;
    }
    return -1;
  }

  // Fraction of the original isle still standing, for the HUD's integrity readout.
  integrity() {
    return Math.max(0, Math.min(1, this.isleBlocksLeft / this.isleBlocksStart));
  }

  // Every isle block of one ring, newest collapse target first.
  blocksInRing(ring) {
    const found = [];
    for (let y = 0; y < this.height; y += 1) {
      for (let z = 0; z < this.depth; z += 1) {
        for (let x = 0; x < this.width; x += 1) {
          const i = this.index(x, y, z);
          if (this.voxels[i] !== AIR && this.rings[i] === ring) found.push({ x, y, z });
        }
      }
    }
    return found;
  }

  generate() {
    const rng = createRng(`${this.seed}:world`);
    this.generateIsle(rng);
    ISLETS.forEach((islet, i) => this.generateIslet(islet, i, rng));
    this.carveScars(rng);
    this.isleBlocksStart = Math.max(1, this.isleBlocksLeft);
  }

  // --- the crumbling isle -------------------------------------------------

  generateIsle(rng) {
    const { centerX: cx, centerZ: cz, radius: R, surfaceY: top, ringCount } = ISLE;
    const noiseSeed = `${this.seed}:isle`;

    for (let z = 0; z < this.depth; z += 1) {
      for (let x = 0; x < this.width; x += 1) {
        const dx = x - cx;
        const dz = z - cz;
        const dist = Math.hypot(dx, dz);
        const edge = R + (valueNoise2D(noiseSeed, x, z, 4.5) - 0.5) * 2.6;
        if (dist > edge) continue;

        // Rounded underside: thick in the middle, thin at the rim.
        const bowl = Math.sqrt(Math.max(0, 1 - (dist / edge) ** 2));
        const depth = 2 + Math.round(bowl * 5);
        const ring = Math.max(1, Math.min(ringCount, Math.ceil(dist)));

        // Two low hills give the isle some relief, so bridges have heights to deal with.
        let height = 0;
        const hill1 = 1 - Math.min(1, Math.hypot(dx - 3.5, dz + 2.5) / 5.5);
        const hill2 = 1 - Math.min(1, Math.hypot(dx + 4.5, dz - 4) / 4.5);
        if (hill1 > 0.55) height += 1;
        if (hill1 > 0.85) height += 1;
        if (hill2 > 0.6) height += 1;

        const surface = top + height;
        for (let y = surface; y >= surface - depth; y -= 1) {
          const id = y === surface ? BLOCK.GRASS : BLOCK.STONE;
          this.set(x, y, z, id, ring);
        }
        // A skirt of grass just below the lip so the rim reads green from the side.
        if (this.get(x, surface - depth, z) === BLOCK.STONE && rng.chance(0.12)) {
          this.set(x, surface - depth, z, BLOCK.GRASS, ring);
        }
      }
    }

    // A few crooked timber poles for landmarks and hand-mined material.
    const poleSpots = [
      { x: cx - 4, z: cz + 4 },
      { x: cx - 6, z: cz - 3 },
      { x: cx + 2, z: cz - 7 },
    ];
    for (const spot of poleSpots) {
      const base = this.surfaceY(spot.x, spot.z);
      if (base < 0) continue;
      const tall = rng.int(2, 4);
      for (let i = 1; i <= tall; i += 1) this.set(spot.x, base + i, spot.z, BLOCK.WOOD, 0);
    }
  }

  // --- islets: the only ground that survives -------------------------------

  generateIslet(islet, order, rng) {
    const noiseSeed = `${this.seed}:islet:${order}`;
    for (let z = 0; z < this.depth; z += 1) {
      for (let x = 0; x < this.width; x += 1) {
        const dx = x - islet.x;
        const dz = z - islet.z;
        const dist = Math.hypot(dx, dz);
        const edge = islet.radius + (valueNoise2D(noiseSeed, x, z, 2.5) - 0.5) * 1.4;
        if (dist > edge) continue;
        const bowl = Math.sqrt(Math.max(0, 1 - (dist / edge) ** 2));
        const depth = 1 + Math.round(bowl * 3.2);
        const surface = islet.topY;
        for (let y = surface; y >= surface - depth; y -= 1) {
          this.set(x, y, z, y === surface ? BLOCK.GRASS : BLOCK.STONE, 0);
        }
      }
    }
    // A stone plinth in the middle of every islet: the crystals hover just above it.
    this.set(islet.x, islet.topY + 1, islet.z, BLOCK.STONE, 0);
  }

  // Cracks and missing chunks near the rim: the isle looks already half-lost.
  carveScars(rng) {
    const { centerX: cx, centerZ: cz, radius: R } = ISLE;
    for (let i = 0; i < 26; i += 1) {
      const angle = rng.range(0, Math.PI * 2);
      const dist = rng.range(R * 0.55, R + 1);
      const px = Math.round(cx + Math.cos(angle) * dist);
      const pz = Math.round(cz + Math.sin(angle) * dist);
      const top = this.surfaceY(px, pz);
      if (top < 0) continue;
      const holes = rng.int(1, 3);
      for (let h = 0; h < holes; h += 1) {
        const x = px + rng.int(-1, 1);
        const z = pz + rng.int(-1, 1);
        this.clear(x, top - rng.int(0, 1), z);
      }
    }
  }
}
