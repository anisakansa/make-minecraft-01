// Capture harness (development only, not part of the entry): loads each staged shot in a
// real headless Chromium with WebGL, fails on console/page errors and saves JPEGs.
// Main entry: the top-level await script that loops ?shot=<kind> targets and writes screenshots/<kind>.jpg.
import { chromium } from '/tmp/pw2/node_modules/playwright/index.mjs';
import { writeFileSync } from 'node:fs';

const shots = process.argv.slice(2);
const targets = shots.length ? shots : ['collapse', 'play', 'build', 'win'];
// File names sort the way the set must read: the mid-collapse cover first, then first-person
// play, the bridge build, and the six-of-six win. The dossier orders screenshots by name, and
// the first is the cover.
const SHOT_FILES = {
  collapse: '01-collapse.jpg',
  play: '02-play.jpg',
  build: '03-build.jpg',
  win: '04-win.jpg',
  start: 'title.jpg',
  lost: 'lost.jpg',
};
const browser = await chromium.launch({
  args: ['--enable-unsafe-swiftshader', '--no-sandbox', '--no-proxy-server', '--proxy-bypass-list=*'],
});
const page = await browser.newPage({ viewport: { width: 1280, height: 800 }, deviceScaleFactor: 1 });
const problems = [];
page.on('console', (message) => {
  if (message.type() !== 'error' && message.type() !== 'warning') return;
  // Headless software WebGL logs a driver perf note on every readback (the screenshot
  // itself); that is the harness reading pixels, not the game misbehaving.
  if (/GL Driver Message.*ReadPixels/.test(message.text())) return;
  problems.push(`console.${message.type()}: ${message.text()}`);
});
page.on('pageerror', (error) => problems.push(`pageerror: ${error.message}`));

for (const shot of targets) {
  const url = `http://127.0.0.1:8080/?shot=${shot}&seed=7`;
  await page.goto(url, { waitUntil: 'domcontentloaded' });
  try {
    await page.waitForFunction(() => window.__shotReady === true, { timeout: 20000 });
  } catch {
    problems.push(`${shot}: __shotReady never set`);
  }
  await page.waitForTimeout(500);
  const info = await page.evaluate(() => {
    const g = window.__skyfall;
    const gl = document.querySelector('#world').getContext('webgl2') || document.querySelector('#world').getContext('webgl');
    return {
      mode: g?.mode,
      camera: g ? [g.stage.camera.position.x.toFixed(1), g.stage.camera.position.y.toFixed(1), g.stage.camera.position.z.toFixed(1)] : null,
      crystals: g?.collected,
      collided: g ? g.player?.intersectsWorld() : null,
      drawCalls: g?.stage.renderer.info.render.calls,
      triangles: g?.stage.renderer.info.render.triangles,
      glLost: gl ? gl.isContextLost() : 'no-context',
    };
  });
  const quality = shot === 'start' ? 88 : 84;
  const file = SHOT_FILES[shot] ?? `${shot}.jpg`;
  await page.screenshot({ path: `screenshots/${file}`, type: 'jpeg', quality, timeout: 90000 });
  writeFileSync(`/tmp/shot-${shot}.json`, JSON.stringify(info, null, 2));
  console.log(shot, JSON.stringify(info));
}
await browser.close();
if (problems.length) {
  console.log('PROBLEMS:');
  for (const problem of problems) console.log(' -', problem);
  process.exitCode = 1;
} else {
  console.log('no console or page errors');
}
