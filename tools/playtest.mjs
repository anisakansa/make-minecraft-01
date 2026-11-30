// Development playtest: drives the real game in headless Chromium with real key and mouse
// events and checks the loop end to end (title, walk, mine, place, collapse, win, lose,
// restart). Not part of the entry; it is how the build was verified.
// Main entry: the top-level await script that launches Chromium, drives the page and asserts each step.
import { chromium } from '/tmp/pw2/node_modules/playwright/index.mjs';

const browser = await chromium.launch({
  args: ['--enable-unsafe-swiftshader', '--no-sandbox', '--no-proxy-server', '--proxy-bypass-list=*'],
});
const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
const errors = [];
page.on('pageerror', (error) => errors.push(error.message));
page.on('console', (message) => {
  if (message.type() === 'error') errors.push(message.text());
});

await page.goto('http://127.0.0.1:8080/?seed=7', { waitUntil: 'domcontentloaded' });
await page.waitForFunction(() => Boolean(window.__skyfall));
await page.waitForTimeout(1500);
await page.evaluate(() => {
  window.__clickLog = [];
  document.getElementById('world').addEventListener('mousedown', (event) => {
    window.__clickLog.push(`down:${event.button}:${window.__skyfall.input.locked}`);
  });
});

const state = () => page.evaluate(() => {
  const g = window.__skyfall;
  return {
    mode: g.mode,
    pos: [Number(g.player.position.x.toFixed(2)), Number(g.player.position.y.toFixed(2)), Number(g.player.position.z.toFixed(2))],
    onGround: g.player.onGround,
    integrity: Number(g.world.integrity().toFixed(3)),
    ring: g.collapse.ring,
    countdown: Number(g.collapse.secondsLeft.toFixed(2)),
    placed: g.placed,
    crystals: g.collected,
    score: g.score(),
    inventory: { ...g.inventory },
    blocks: g.world.voxels.reduce((sum, v) => sum + (v ? 1 : 0), 0),
    rubble: g.crumbs.items.length,
    toast: document.getElementById('toast').textContent,
    endVisible: !document.getElementById('screen-end').classList.contains('hidden'),
    startVisible: !document.getElementById('screen-start').classList.contains('hidden'),
    endTitle: document.getElementById('end-title').textContent,
  };
});

const results = [];
const check = (name, condition, detail) => {
  results.push({ name, ok: Boolean(condition), detail });
};

const title = await page.evaluate(() => window.__skyfall.mode);
check('title screen first', title === 'title', title);

await page.click('#play-button');
await page.waitForTimeout(900);
let s = await state();
check('play starts', s.mode === 'playing', s.mode);
check('player on ground', s.onGround, String(s.onGround));
const startPos = s.pos;

// The twist and the crystals have to be visible objects, not just HUD numbers: the warning
// curtain, a beam per shard, a crystal that reads at distance and a held block in frame.
const visuals = await page.evaluate(() => {
  const g = window.__skyfall;
  return {
    curtain: Boolean(g.dangerGroup && g.dangerWall && g.dangerLine),
    beams: g.crystals.shards.every((shard) => Boolean(shard.beam)),
    crystalRadius: g.crystals.shards[0]?.core.geometry.parameters.radius ?? 0,
    heldScale: g.hand.mesh.scale.x,
  };
});
check('warning curtain + crystal beams exist', visuals.curtain && visuals.beams, JSON.stringify(visuals));
check('crystal and held block are larger than a token',
  visuals.crystalRadius >= 0.5 && visuals.heldScale >= 0.3, JSON.stringify(visuals));

// Walk forward with a real key press. Software WebGL is slow, so hold it long enough
// for the simulated clock to advance and measure against distance, not wall time.
await page.keyboard.down('KeyW');
await page.waitForTimeout(3600);
await page.keyboard.up('KeyW');
await page.waitForTimeout(400);
s = await state();
const moved = Math.hypot(s.pos[0] - startPos[0], s.pos[2] - startPos[2]);
check('walking moves the player', moved > 1.0, `${moved.toFixed(2)} blocks`);

// Aim down at the ground. Headless has no real pointer lock, so arm the flag the lock
// handler sets; the click itself is a real mousedown on the canvas.
await page.evaluate(() => {
  const g = window.__skyfall;
  g.player.pitch = -0.9;
  g.player.yaw = 0.9;
  g.refreshCamera();
  g.input.locked = true;
});
await page.waitForTimeout(700);
// Aim at fresh ground before building (the mined hole may leave nothing under the crosshair).
// Aiming straight down at your own feet is refused on purpose (the cell would trap the
// player), so sweep the yaw until the crosshair is on a face with a free cell in front.
await page.evaluate(() => {
  const g = window.__skyfall;
  g.player.pitch = -0.55;
  for (let i = 0; i < 12; i += 1) {
    g.player.yaw = 0.9 + (i * Math.PI) / 6;
    g.refreshCamera();
    g.updateTarget();
    if (g.target && !g.player.occupiesCell(g.target.place)) break;
  }
});
await page.waitForTimeout(400);

// Click through the canvas's own mousedown listener. Playwright's mouse API moves a
// pointer-locked cursor in jumps, and the game (correctly) reads those movements as look
// input, which spun the camera off the block before the click was consumed. A DOM event
// carries no movement, so the aim stays where the test put it; every other layer (input
// flag, raycast, world mutation) is the game's own.
const click = (button) => page.evaluate((b) => {
  const canvas = document.getElementById('world');
  canvas.dispatchEvent(new MouseEvent('mousedown', { button: b, bubbles: true }));
  canvas.dispatchEvent(new MouseEvent('mouseup', { button: b, bubbles: true }));
}, button);

const beforePlace = await state();
const aim = await page.evaluate(() => {
  const g = window.__skyfall;
  // Headless has no real pointer lock: arm the same flag the lock handler would set.
  g.input.locked = true;
  return { held: g.heldBlock, bag: g.inventory[g.heldBlock], trapped: g.target ? g.player.occupiesCell(g.target.place) : null };
});
await click(2);
await page.waitForTimeout(900);
s = await state();
const clickDebug = await page.evaluate(() => ({
  clicks: window.__clickLog ?? [],
  locked: window.__skyfall.input.locked,
  lockedElement: document.pointerLockElement ? document.pointerLockElement.id : null,
  toast: document.getElementById('toast').textContent,
  inventory: { ...window.__skyfall.inventory },
}));
check('placing adds a block', s.placed === beforePlace.placed + 1 && s.blocks === beforePlace.blocks + 1,
  `placed ${s.placed}, blocks ${s.blocks}, aim ${JSON.stringify(aim)}, debug ${JSON.stringify(clickDebug)}`);

// Now mine what is under the crosshair with a left click.
const beforeMine = await state();
await click(0);
await page.waitForTimeout(700);
s = await state();
const minedBlocks = beforeMine.blocks - s.blocks;
const gained = Object.values(s.inventory).reduce((a, b) => a + b, 0) - Object.values(beforeMine.inventory).reduce((a, b) => a + b, 0);
check('mining removes a block', minedBlocks >= 1, `${minedBlocks} blocks`);
check('mined block enters the bag', gained >= 1, `+${gained}`);

// Hotbar switch via number key.
await page.keyboard.press('Digit1');
await page.waitForTimeout(200);
const held = await page.evaluate(() => window.__skyfall.heldBlock);
check('hotbar key selects stone', held === 'stone', held);

// Force the next ring to fall and confirm the world shrinks.
const beforeCollapse = await state();
await page.evaluate(() => {
  const g = window.__skyfall;
  g.collapse.timer = 0.02;
  g.collapse.warned = true;
});
await page.waitForTimeout(700);
s = await state();
check('ring collapse removes isle blocks', s.integrity < beforeCollapse.integrity && s.ring === beforeCollapse.ring - 1,
  `integrity ${beforeCollapse.integrity} -> ${s.integrity}, ring ${s.ring}`);
check('collapse throws visible rubble', s.rubble >= 40, `${s.rubble} crumbs, toast "${s.toast}"`);

// A warned ring raises the curtain wall itself, then the clock is pushed back out of the way.
const curtain = await page.evaluate(() => {
  const g = window.__skyfall;
  g.collapse.timer = 2.0;
  g.collapse.warned = true;
  g.syncDanger(0);
  const out = { visible: g.dangerGroup.visible, intensity: g.dangerWall.material.uniforms.uIntensity.value };
  g.collapse.timer = 999;
  return out;
});
check('warning raises the curtain wall', curtain.visible && curtain.intensity > 0.3, JSON.stringify(curtain));

// Win by actually walking the player into each shard's pickup radius (no faked flags):
// the crystal field, the collect handler and the win check all have to agree.
for (let i = 0; i < 6; i += 1) {
  const spot = await page.evaluate(() => {
    const g = window.__skyfall;
    const shard = g.crystals.shards.find((s) => !s.collected);
    if (!shard || g.mode !== 'playing') return null;
    g.player.position.set(shard.holder.position.x, shard.holder.position.y - 0.9, shard.holder.position.z);
    g.player.velocity.set(0, 0, 0);
    return [shard.holder.position.x, shard.holder.position.y, shard.holder.position.z];
  });
  if (!spot) break;
  await page.waitForTimeout(450);
}
await page.waitForTimeout(600);
s = await state();
check('six crystals wins', s.mode === 'won' && s.endVisible && s.crystals === 6,
  `${s.mode}, ${s.crystals} crystals, end ${s.endVisible}, title ${s.endTitle}`);
check('win screen is SKY RECLAIMED', s.endTitle === 'SKY RECLAIMED', s.endTitle);

// Restart with R.
await page.keyboard.press('KeyR');
await page.waitForTimeout(900);
s = await state();
check('R restarts a fresh run', s.mode === 'playing' && s.integrity > 0.99 && s.placed === 0, `${s.mode}, integrity ${s.integrity}`);

// Fall into the void.
await page.evaluate(() => {
  const g = window.__skyfall;
  g.player.position.y = -30;
});
await page.waitForTimeout(600);
s = await state();
check('falling into the void loses', s.mode === 'lost' && s.endTitle === 'LOST TO THE VOID', `${s.mode} / ${s.endTitle}`);

// Restart from the end screen button.
await page.click('#again-button');
await page.waitForTimeout(900);
s = await state();
check('end-screen button restarts', s.mode === 'playing' && !s.endVisible, s.mode);

for (const result of results) {
  console.log(`${result.ok ? 'PASS' : 'FAIL'}  ${result.name}  (${result.detail})`);
}
console.log('page errors:', errors.length ? errors : 'none');
await browser.close();
process.exitCode = results.every((r) => r.ok) && errors.length === 0 ? 0 : 1;
