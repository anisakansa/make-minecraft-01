// Skyfall Isles — visible-face voxel meshing into a BufferGeometry.
// Copy visible voxels into a single BufferGeometry: only faces touching air are emitted,
// each with an atlas tile, a directional shade and per-vertex ambient occlusion.
// Key export: buildVoxelGeometry(world) — the single BufferGeometry Game hands to the chunk mesh.
// Only faces that touch air are emitted, and a mined or collapsed block simply rebuilds the
// one geometry: the whole isle stays a single draw call. Ambient occlusion is baked per
// vertex, so the isle keeps its depth as rings fall away from the edge.

import * as THREE from 'three';
import { AIR, BLOCK_DEFS } from './blocks.js';
import { tileUv } from './textures.js';

// Each face: outward normal and the two in-plane axes. cross(a, b) equals the normal,
// so the quad's (0,0)->(1,0)->(1,1)->(0,1) order always winds outwards.
const FACES = [
  { n: [1, 0, 0], a: [0, 0, -1], b: [0, 1, 0], face: 'side', shade: 0.82 },
  { n: [-1, 0, 0], a: [0, 0, 1], b: [0, 1, 0], face: 'side', shade: 0.74 },
  { n: [0, 1, 0], a: [1, 0, 0], b: [0, 0, -1], face: 'top', shade: 1.0 },
  { n: [0, -1, 0], a: [1, 0, 0], b: [0, 0, 1], face: 'bottom', shade: 0.52 },
  { n: [0, 0, 1], a: [1, 0, 0], b: [0, 1, 0], face: 'side', shade: 0.86 },
  { n: [0, 0, -1], a: [-1, 0, 0], b: [0, 1, 0], face: 'side', shade: 0.78 },
];

const AO_LEVELS = [0.52, 0.68, 0.84, 1.0];

// Walk the whole grid and build one geometry for every solid block face.
export function buildVoxelGeometry(world) {
  const positions = [];
  const normals = [];
  const uvs = [];
  const colors = [];
  const indices = [];
  let vertexCount = 0;

  const solidAt = (x, y, z) => (world.solid(x, y, z) ? 1 : 0);

  for (let y = 0; y < world.height; y += 1) {
    for (let z = 0; z < world.depth; z += 1) {
      for (let x = 0; x < world.width; x += 1) {
        const id = world.get(x, y, z);
        if (id === AIR) continue;
        const def = BLOCK_DEFS[id];
        if (!def) continue;

        for (const face of FACES) {
          const nx = x + face.n[0];
          const ny = y + face.n[1];
          const nz = z + face.n[2];
          if (world.solid(nx, ny, nz)) continue;

          const tile = def.tiles[face.face === 'top' ? 0 : face.face === 'bottom' ? 2 : 1];
          const { u0, v0, u1, v1 } = tileUv(tile);

          // Quad corners in (a, b) space, counter-clockwise seen from outside.
          const corners = [
            [0, 0, u0, v0],
            [1, 0, u1, v0],
            [1, 1, u1, v1],
            [0, 1, u0, v1],
          ];

          for (const [sa, sb, u, v] of corners) {
            const cx = x + 0.5 + face.n[0] * 0.5 + face.a[0] * (sa - 0.5) + face.b[0] * (sb - 0.5);
            const cy = y + 0.5 + face.n[1] * 0.5 + face.a[1] * (sa - 0.5) + face.b[1] * (sb - 0.5);
            const cz = z + 0.5 + face.n[2] * 0.5 + face.a[2] * (sa - 0.5) + face.b[2] * (sb - 0.5);
            positions.push(cx, cy, cz);
            normals.push(face.n[0], face.n[1], face.n[2]);
            uvs.push(u, v);

            const ao = vertexAo(world, solidAt, x, y, z, face, sa, sb);
            let light = face.shade * AO_LEVELS[ao];
            if (def.glow) light = Math.min(1, light * 1.55 + 0.15);
            colors.push(light, light, light);
          }

          // Two triangles per quad: corners 0,1,2,3 in winding order.
          indices.push(vertexCount, vertexCount + 1, vertexCount + 2);
          indices.push(vertexCount, vertexCount + 2, vertexCount + 3);
          vertexCount += 4;
        }
      }
    }
  }

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geometry.setIndex(indices);
  geometry.computeBoundingSphere();
  return geometry;
}

// Classic voxel AO: a corner is darker when the blocks beside and behind it are solid.
function vertexAo(world, solidAt, x, y, z, face, sa, sb) {
  const na = sa === 1 ? 1 : -1;
  const nb = sb === 1 ? 1 : -1;
  const nx = x + face.n[0];
  const ny = y + face.n[1];
  const nz = z + face.n[2];
  const side1 = solidAt(nx + face.a[0] * na, ny + face.a[1] * na, nz + face.a[2] * na);
  const side2 = solidAt(nx + face.b[0] * nb, ny + face.b[1] * nb, nz + face.b[2] * nb);
  const corner = solidAt(
    nx + face.a[0] * na + face.b[0] * nb,
    ny + face.a[1] * na + face.b[1] * nb,
    nz + face.a[2] * na + face.b[2] * nb,
  );
  if (side1 && side2) return 0;
  return 3 - (side1 + side2 + corner);
}
