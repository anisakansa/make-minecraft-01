// Skyfall Isles — block kinds, atlas tiles and break drops.
// R4: block set unchanged (stone, bridge, timber, sod); header touched so the file is R4-current.
// The handful of block kinds in Skyfall Isles. Each one names an atlas tile for its top,
// side and bottom face, whether it is solid, and what breaking it hands back. Bridge is the
// fast, cheap block the player spends on reach; the isle's stone is the slower fallback.
// Key exports: BLOCK/BLOCK_DEFS with the blockDef(id) and isSolid(id) lookups.

export const AIR = 0;

export const BLOCK = {
  GRASS: 1,
  STONE: 2,
  WOOD: 3,
  BRIDGE: 4,
  CRYSTAL: 5,
};

// Tile indices match the order textures.js paints into the atlas.
export const BLOCK_DEFS = {
  [BLOCK.GRASS]: { id: 'grass', label: 'Sod', tiles: [0, 1, 1], solid: true, drop: 'grass' },
  [BLOCK.STONE]: { id: 'stone', label: 'Stone', tiles: [2, 2, 2], solid: true, drop: 'stone' },
  [BLOCK.WOOD]: { id: 'wood', label: 'Timber', tiles: [3, 3, 3], solid: true, drop: 'wood' },
  [BLOCK.BRIDGE]: { id: 'bridge', label: 'Bridge', tiles: [4, 4, 4], solid: true, drop: 'bridge' },
  [BLOCK.CRYSTAL]: { id: 'crystal', label: 'Crystal', tiles: [5, 5, 5], solid: true, drop: 'crystal', glow: true },
};

// Which hotbar slot places which block id (the four tiles the player can hold).
export const PLACEABLE = {
  stone: BLOCK.STONE,
  bridge: BLOCK.BRIDGE,
  wood: BLOCK.WOOD,
  grass: BLOCK.GRASS,
};

export function blockDef(id) {
  return BLOCK_DEFS[id] ?? null;
}

export function isSolid(id) {
  return id !== AIR;
}
