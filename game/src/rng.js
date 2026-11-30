// Skyfall Isles — seeded deterministic randomness for world and textures.
// R4: RNG unchanged — same seed, same isles; header touched so the file is R4-current.
// Deterministic randomness: the whole world and every texture is built from the seed
// carried in the URL, so the same seed always produces the same isles. No Math.random,
// no clock, so screenshots and replays stay reproducible.
// Key export: createRng(seedText) — with hashSeed(), mulberry32() and valueNoise2D() underneath.
// The seed is the only input, so the same URL always produces the same isle, islets and
// scars, which is what makes a staged screenshot reproducible.

export function hashSeed(text) {
  let h = 2166136261 >>> 0;
  for (let i = 0; i < text.length; i += 1) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

export function mulberry32(seed) {
  let a = seed >>> 0;
  return function next() {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// A seeded RNG object with the few helpers world generation needs.
export function createRng(seedText) {
  const next = mulberry32(hashSeed(String(seedText)));
  return {
    next,
    range(min, max) {
      return min + next() * (max - min);
    },
    int(min, max) {
      return Math.floor(min + next() * (max - min + 1));
    },
    pick(list) {
      return list[Math.floor(next() * list.length) % list.length];
    },
    chance(p) {
      return next() < p;
    },
  };
}

// Smooth 2D value noise, used to make the isle's edge ragged instead of a perfect circle.
export function valueNoise2D(seedText, x, z, scale) {
  const hash = (ix, iz) => {
    let h = hashSeed(`${seedText}:${ix}:${iz}`);
    h = Math.imul(h ^ (h >>> 15), 2246822507);
    h = Math.imul(h ^ (h >>> 13), 3266489909);
    return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
  };
  const fx = x / scale;
  const fz = z / scale;
  const ix = Math.floor(fx);
  const iz = Math.floor(fz);
  const tx = fx - ix;
  const tz = fz - iz;
  const sx = tx * tx * (3 - 2 * tx);
  const sz = tz * tz * (3 - 2 * tz);
  const a = hash(ix, iz);
  const b = hash(ix + 1, iz);
  const c = hash(ix, iz + 1);
  const d = hash(ix + 1, iz + 1);
  return (a + (b - a) * sx) * (1 - sz) + (c + (d - c) * sx) * sz;
}
