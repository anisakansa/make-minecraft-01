// Skyfall Isles — the first-person held-block view model.
// The first-person hand: a small cube of the selected block bobbing at the bottom right of
// the view, built from the same atlas so it always matches what the player is holding.
// Key export: class Hand — swaps the held block mesh on selection and animates the bob.

import * as THREE from 'three';
import { BLOCK_DEFS } from './blocks.js';
import { tileUv } from './textures.js';

// A one-block cube whose six faces each sample one tile of the atlas.
function heldCubeGeometry(tiles) {
  const positions = [];
  const uvs = [];
  const indices = [];
  let vertexCount = 0;
  const faces = [
    { n: [1, 0, 0], a: [0, 0, -1], b: [0, 1, 0], tile: tiles[1] },
    { n: [-1, 0, 0], a: [0, 0, 1], b: [0, 1, 0], tile: tiles[1] },
    { n: [0, 1, 0], a: [1, 0, 0], b: [0, 0, -1], tile: tiles[0] },
    { n: [0, -1, 0], a: [1, 0, 0], b: [0, 0, 1], tile: tiles[2] },
    { n: [0, 0, 1], a: [1, 0, 0], b: [0, 1, 0], tile: tiles[1] },
    { n: [0, 0, -1], a: [-1, 0, 0], b: [0, 1, 0], tile: tiles[1] },
  ];
  for (const face of faces) {
    const { u0, v0, u1, v1 } = tileUv(face.tile);
    const corners = [[0, 0, u0, v0], [1, 0, u1, v0], [1, 1, u1, v1], [0, 1, u0, v1]];
    for (const [sa, sb, u, v] of corners) {
      positions.push(
        face.n[0] * 0.5 + face.a[0] * (sa - 0.5) + face.b[0] * (sb - 0.5),
        face.n[1] * 0.5 + face.a[1] * (sa - 0.5) + face.b[1] * (sb - 0.5),
        face.n[2] * 0.5 + face.a[2] * (sa - 0.5) + face.b[2] * (sb - 0.5),
      );
      uvs.push(u, v);
    }
    indices.push(vertexCount, vertexCount + 1, vertexCount + 2);
    indices.push(vertexCount, vertexCount + 2, vertexCount + 3);
    vertexCount += 4;
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  return geometry;
}

export class Hand {
  constructor(camera, atlas) {
    this.camera = camera;
    this.material = new THREE.MeshLambertMaterial({ map: atlas });
    this.mesh = new THREE.Mesh(heldCubeGeometry([2, 2, 2]), this.material);
    // R4: the held cube was 0.1-scale and invisible in first-person shots, so the play
    // shot showed no hand at all. At 0.22 it reads as the block you are about to place.
    this.mesh.scale.setScalar(0.22);
    this.mesh.position.set(0.46, -0.33, -0.8);
    this.mesh.rotation.set(0.12, -0.55, 0.05);
    this.mesh.castShadow = false;
    this.mesh.receiveShadow = false;
    this.mesh.frustumCulled = false;
    camera.add(this.mesh);
    this.visible = true;
    this.swing = 0;
    // Advanced by the frame's dt, never by the wall clock, so the bob is deterministic and
    // staged screenshots of the first-person view do not jitter between captures.
    this.clock = 0;
  }

  setBlock(blockId) {
    const def = BLOCK_DEFS[blockId];
    if (!def) return;
    const old = this.mesh.geometry;
    this.mesh.geometry = heldCubeGeometry(def.tiles);
    old.dispose();
  }

  swingNow() {
    this.swing = 1;
  }

  setVisible(visible) {
    this.visible = visible;
    this.mesh.visible = visible;
  }

  update(dt, moving) {
    this.clock += dt;
    this.swing = Math.max(0, this.swing - dt * 4.2);
    const bob = moving ? Math.sin(this.clock * 8) * 0.009 : 0;
    const lift = Math.sin(this.swing * Math.PI) * 0.05;
    this.mesh.position.set(0.46 + bob, -0.33 - lift + bob * 0.4, -0.8 + lift * 0.6);
    this.mesh.rotation.z = 0.05 + this.swing * 0.2;
  }
}
