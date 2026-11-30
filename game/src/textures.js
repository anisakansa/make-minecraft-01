// Skyfall Isles — procedural canvas atlas painting for block art.
// R4: atlas unchanged; the bigger held block and crystal beams sample these same tiles.
// Procedural block art: every tile is painted at load time into a canvas atlas, so the
// game ships no image files at all. Sixteen-pixel tiles keep the chunky voxel read.
// Key export: createBlockAtlas() — plus tileUv(tileIndex) for mapping a tile to atlas UVs.
// Sod, stone, timber, bridge planks and crystal glass are painted once into a 64 px atlas;
// every face and the held-block model sample that one canvas texture.

import * as THREE from 'three';
import { createRng } from './rng.js';

export const TILE = 16;
export const TILES_PER_ROW = 4;
export const ATLAS_PIXELS = TILE * TILES_PER_ROW;

function paintTile(ctx, index, painter, rng) {
  const ox = (index % TILES_PER_ROW) * TILE;
  const oy = Math.floor(index / TILES_PER_ROW) * TILE;
  ctx.save();
  ctx.translate(ox, oy);
  ctx.beginPath();
  ctx.rect(0, 0, TILE, TILE);
  ctx.clip();
  painter(ctx, rng);
  ctx.restore();
}

function speckle(ctx, rng, colors, count) {
  for (let i = 0; i < count; i += 1) {
    ctx.fillStyle = colors[rng.int(0, colors.length - 1)];
    ctx.fillRect(rng.int(0, TILE - 1), rng.int(0, TILE - 1), rng.int(1, 2), rng.int(1, 2));
  }
}

function paintSod(ctx, rng) {
  ctx.fillStyle = '#4d7c3a';
  ctx.fillRect(0, 0, TILE, TILE);
  speckle(ctx, rng, ['#5d9046', '#436d32', '#6ba050', '#3b602c'], 46);
}

function paintSodSide(ctx, rng) {
  ctx.fillStyle = '#6b5033';
  ctx.fillRect(0, 0, TILE, TILE);
  speckle(ctx, rng, ['#7a5c3c', '#5b4429', '#8a6a47'], 34);
  // A ragged mossy lip along the top edge.
  ctx.fillStyle = '#4d7c3a';
  ctx.fillRect(0, 0, TILE, 4);
  for (let x = 0; x < TILE; x += 1) {
    const depth = 3 + rng.int(0, 2);
    ctx.fillStyle = rng.chance(0.5) ? '#4d7c3a' : '#436d32';
    ctx.fillRect(x, 3, 1, depth);
  }
}

function paintStone(ctx, rng) {
  ctx.fillStyle = '#767c88';
  ctx.fillRect(0, 0, TILE, TILE);
  speckle(ctx, rng, ['#868c98', '#666c78', '#939aa6', '#5c626d'], 52);
  ctx.strokeStyle = '#565c66';
  ctx.lineWidth = 1;
  for (let i = 0; i < 3; i += 1) {
    const y = rng.int(3, TILE - 3);
    ctx.beginPath();
    ctx.moveTo(rng.int(0, 4), y);
    ctx.lineTo(rng.int(TILE - 6, TILE), y + rng.int(-2, 2));
    ctx.stroke();
  }
}

function paintWood(ctx, rng) {
  ctx.fillStyle = '#7a5230';
  ctx.fillRect(0, 0, TILE, TILE);
  for (let y = 0; y < TILE; y += 4) {
    ctx.fillStyle = y % 8 === 0 ? '#8a6039' : '#6d492b';
    ctx.fillRect(0, y, TILE, 3);
    ctx.fillStyle = '#553719';
    ctx.fillRect(0, y + 3, TILE, 1);
  }
  speckle(ctx, rng, ['#8f6540', '#5f3f24'], 18);
}

function paintBridge(ctx, rng) {
  ctx.fillStyle = '#b98d55';
  ctx.fillRect(0, 0, TILE, TILE);
  for (let x = 0; x < TILE; x += 4) {
    ctx.fillStyle = x % 8 === 0 ? '#c79a60' : '#a87d49';
    ctx.fillRect(x, 0, 3, TILE);
    ctx.fillStyle = '#7d5a36';
    ctx.fillRect(x + 3, 0, 1, TILE);
  }
  // Rope binding across the planks.
  ctx.strokeStyle = '#e0c08a';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(1, 2);
  ctx.lineTo(TILE - 2, 3);
  ctx.moveTo(1, TILE - 3);
  ctx.lineTo(TILE - 2, TILE - 2);
  ctx.stroke();
  speckle(ctx, rng, ['#d3ab72', '#93703f'], 12);
}

function paintCrystal(ctx, rng) {
  ctx.fillStyle = '#2b2350';
  ctx.fillRect(0, 0, TILE, TILE);
  const facets = [
    ['#8f7cff', 2, 2, 7, 7],
    ['#b6a8ff', 9, 1, 6, 9],
    ['#6b58e0', 5, 8, 8, 7],
    ['#d9d1ff', 10, 10, 4, 4],
  ];
  for (const [color, x, y, w, h] of facets) {
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.moveTo(x, y + h * 0.4);
    ctx.lineTo(x + w * 0.5, y);
    ctx.lineTo(x + w, y + h * 0.5);
    ctx.lineTo(x + w * 0.4, y + h);
    ctx.closePath();
    ctx.fill();
  }
  ctx.fillStyle = 'rgba(255,255,255,0.85)';
  ctx.fillRect(3, 3, 2, 2);
  speckle(ctx, rng, ['#a99bff', '#7d6bf0'], 10);
}

const PAINTERS = [
  paintSod,
  paintSodSide,
  paintStone,
  paintWood,
  paintBridge,
  paintCrystal,
];

// Paint the atlas once and wrap it in a texture with softened sampling.
export function createBlockAtlas() {
  const canvas = document.createElement('canvas');
  canvas.width = ATLAS_PIXELS;
  canvas.height = ATLAS_PIXELS;
  const ctx = canvas.getContext('2d');
  ctx.imageSmoothingEnabled = false;
  const rng = createRng('skyfall-atlas');
  PAINTERS.forEach((painter, index) => paintTile(ctx, index, painter, rng));

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.magFilter = THREE.NearestFilter;
  texture.minFilter = THREE.LinearFilter;
  texture.generateMipmaps = false;
  texture.wrapS = THREE.ClampToEdgeWrapping;
  texture.wrapT = THREE.ClampToEdgeWrapping;
  return texture;
}

// UV box of one atlas tile, inset half a pixel so linear filtering never bleeds
// into the neighbouring tile.
export function tileUv(tileIndex) {
  const pad = 0.5 / ATLAS_PIXELS;
  const col = tileIndex % TILES_PER_ROW;
  const row = Math.floor(tileIndex / TILES_PER_ROW);
  const u0 = (col * TILE) / ATLAS_PIXELS + pad;
  const v0 = 1 - ((row + 1) * TILE) / ATLAS_PIXELS + pad;
  const u1 = ((col + 1) * TILE) / ATLAS_PIXELS - pad;
  const v1 = 1 - (row * TILE) / ATLAS_PIXELS - pad;
  return { u0, v0, u1, v1 };
}
