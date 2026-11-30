// Skyfall Isles — DDA voxel raycast for targeting and placement.
// Voxel raycast by DDA: cast a short ray from the eye and report the first solid block,
// the face normal that was hit and the empty cell in front of it (where a block goes).
// Key export: raycastVoxel(world, origin, direction, maxDistance) → { block, normal, place, distance } | null.
// The place cell is the empty neighbour across the hit face, which is exactly where a
// bridge block must go to extend a walkway over the void. The DDA walk is bounded, so a ray
// that never meets a solid block returns null instead of looping.

import { AIR } from './blocks.js';

export function raycastVoxel(world, origin, direction, maxDistance) {
  const dir = direction.clone().normalize();
  let x = Math.floor(origin.x);
  let y = Math.floor(origin.y);
  let z = Math.floor(origin.z);

  const stepX = dir.x > 0 ? 1 : -1;
  const stepY = dir.y > 0 ? 1 : -1;
  const stepZ = dir.z > 0 ? 1 : -1;

  const deltaX = dir.x === 0 ? Infinity : Math.abs(1 / dir.x);
  const deltaY = dir.y === 0 ? Infinity : Math.abs(1 / dir.y);
  const deltaZ = dir.z === 0 ? Infinity : Math.abs(1 / dir.z);

  const boundX = dir.x > 0 ? x + 1 - origin.x : origin.x - x;
  const boundY = dir.y > 0 ? y + 1 - origin.y : origin.y - y;
  const boundZ = dir.z > 0 ? z + 1 - origin.z : origin.z - z;

  let tMaxX = dir.x === 0 ? Infinity : boundX * deltaX;
  let tMaxY = dir.y === 0 ? Infinity : boundY * deltaY;
  let tMaxZ = dir.z === 0 ? Infinity : boundZ * deltaZ;
  let distance = 0;
  let normal = { x: 0, y: 0, z: 0 };

  for (let guard = 0; guard < 128; guard += 1) {
    if (world.get(x, y, z) !== AIR) {
      return {
        block: { x, y, z },
        normal,
        place: { x: x + normal.x, y: y + normal.y, z: z + normal.z },
        distance,
      };
    }
    if (tMaxX < tMaxY && tMaxX < tMaxZ) {
      x += stepX;
      distance = tMaxX;
      tMaxX += deltaX;
      normal = { x: -stepX, y: 0, z: 0 };
    } else if (tMaxY < tMaxZ) {
      y += stepY;
      distance = tMaxY;
      tMaxY += deltaY;
      normal = { x: 0, y: -stepY, z: 0 };
    } else {
      z += stepZ;
      distance = tMaxZ;
      tMaxZ += deltaZ;
      normal = { x: 0, y: 0, z: -stepZ };
    }
    if (distance > maxDistance) break;
  }
  return null;
}
