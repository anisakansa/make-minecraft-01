// Skyfall Isles — the crumbling-isle countdown and ring clock.
// R4: the clock is unchanged (first ring 24 s, then 16 s shrinking to 10.5 s); the warning
// it raises is now drawn as a wall + thin line by game.js instead of a flat annulus.
// The twist's clock: the isle's outer ring crumbles on a countdown, then the next one in,
// all the way to the middle. Only the original isle is tagged with rings, so a bridge the
// player builds outward is the one thing that does not fall — but it never stops the decay.
// Key export: class CollapseClock — counts down, triggers ring drops and exposes the next
// ring. The warning window is the twist's tell: the doomed ring is painted red in the world
// and named on the HUD before it falls, so the player can plan a bridge around it.

import { COLLAPSE, ISLE } from './config.js';

export class CollapseClock {
  constructor(world) {
    this.world = world;
    this.reset();
  }

  reset() {
    this.ring = ISLE.ringCount;     // the next ring to go
    this.timer = COLLAPSE.firstDelay;
    this.interval = COLLAPSE.interval;
    this.warned = false;
    this.finished = false;
    this.dropped = 0;
    this.lastRingSize = 0;
  }

  get secondsLeft() {
    return Math.max(0, this.timer);
  }

  get warning() {
    return this.timer <= COLLAPSE.warnSeconds && !this.finished;
  }

  // Advance the clock and report what happened this frame.
  update(dt) {
    if (this.finished) return null;
    this.timer -= dt;

    if (!this.warned && this.timer <= COLLAPSE.warnSeconds) {
      this.warned = true;
      return { type: 'warn', ring: this.ring, seconds: this.timer };
    }

    if (this.timer <= 0) {
      const ring = this.ring;
      const removed = this.dropRing(ring);
      this.ring -= 1;
      this.dropped += 1;
      this.warned = false;
      this.interval = Math.max(COLLAPSE.minInterval, this.interval - 0.45);
      this.timer = this.interval;
      if (this.ring < 1) {
        this.finished = true;
        return { type: 'drop', ring, removed, last: true };
      }
      return { type: 'drop', ring, removed };
    }
    return null;
  }

  // Remove every isle block of this ring and return the list for debris sampling.
  dropRing(ring) {
    const blocks = this.world.blocksInRing(ring);
    for (const cell of blocks) this.world.clear(cell.x, cell.y, cell.z);
    this.lastRingSize = blocks.length;
    return blocks;
  }
}
