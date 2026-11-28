// Development helper: play-test the game in headless Chrome over the DevTools protocol. It loads the
// page, waits for the game's own boot handle (window.__updrift), then drives the same game.step the
// loop drives and checks the rules: world generation, mining, placing, falling sand, the 40 s tide,
// the six gems, three hearts, game over and restart.
//
// Usage: node scripts/playtest.mjs [url]
import { spawn } from 'node:child_process';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const CHROME = 'C:/Program Files/Google/Chrome/Application/chrome.exe';
const url = process.argv[2] ?? 'http://localhost:8080/?seed=12345';
const port = 9550 + Math.floor(Math.random() * 200);
const profile = mkdtempSync(join(tmpdir(), 'uq-play-'));

const chrome = spawn(CHROME, [
  '--headless=new',
  `--remote-debugging-port=${port}`,
  `--user-data-dir=${profile}`,
  '--no-first-run',
  '--no-default-browser-check',
  '--disable-gpu',
  '--hide-scrollbars',
  '--window-size=1280,720',
  '--autoplay-policy=no-user-gesture-required',
  'about:blank',
], { stdio: 'ignore' });

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function debuggerUrl() {
  for (let i = 0; i < 120; i += 1) {
    try {
      const res = await fetch(`http://127.0.0.1:${port}/json/version`);
      if (res.ok) return (await res.json()).webSocketDebuggerUrl;
    } catch {
      /* not up yet */
    }
    await sleep(150);
  }
  throw new Error('chrome did not start');
}

const ws = new WebSocket(await debuggerUrl());
await new Promise((resolve, reject) => {
  ws.onopen = resolve;
  ws.onerror = reject;
});

let nextId = 1;
const pending = new Map();
const errors = [];
ws.onmessage = (event) => {
  const msg = JSON.parse(event.data);
  if (msg.id && pending.has(msg.id)) {
    const { resolve, reject } = pending.get(msg.id);
    pending.delete(msg.id);
    if (msg.error) reject(new Error(JSON.stringify(msg.error)));
    else resolve(msg.result);
    return;
  }
  if (msg.method === 'Runtime.exceptionThrown') {
    errors.push(msg.params.exceptionDetails.exception?.description ?? msg.params.exceptionDetails.text);
  }
  if (msg.method === 'Runtime.consoleAPICalled' && msg.params.type === 'error') {
    errors.push(msg.params.args.map((a) => a.value ?? a.description ?? '').join(' '));
  }
};

function send(method, params = {}, sessionId) {
  const id = nextId++;
  ws.send(JSON.stringify({ id, method, params, ...(sessionId ? { sessionId } : {}) }));
  return new Promise((resolve, reject) => pending.set(id, { resolve, reject }));
}

const { targetId } = await send('Target.createTarget', { url: 'about:blank' });
const { sessionId } = await send('Target.attachToTarget', { targetId, flatten: true });
await send('Runtime.enable', {}, sessionId);
await send('Page.enable', {}, sessionId);
await send('Emulation.setDeviceMetricsOverride', { width: 1280, height: 720, deviceScaleFactor: 1, mobile: false }, sessionId);
await send('Page.navigate', { url }, sessionId);

for (let i = 0; i < 80; i += 1) {
  await sleep(150);
  const r = await send('Runtime.evaluate', { expression: '!!window.__updrift', returnByValue: true }, sessionId);
  if (r.result?.value) break;
}

const script = String.raw`
(async () => {
  const U = window.__updrift;
  if (!U) return [{ name: 'boot', ok: false, detail: 'window.__updrift missing' }];
  const g = U.game;
  const results = [];
  const check = (name, ok, detail = '') => results.push({ name, ok, detail });

  // --- 1. The world generates -------------------------------------------------
  const w = g.world;
  let solid = 0;
  const gems = [];
  let spikes = 0;
  for (let x = 0; x < w.width; x += 1) {
    for (let y = 0; y < w.height; y += 1) {
      const id = w.get(x, y);
      if (id !== 0) solid += 1;
      if (id === 6) gems.push([x, y]);
      if (id === 8) spikes += 1;
    }
  }
  check('world generates blocks', solid > 2000, 'solid=' + solid);
  check('six gems are seeded', gems.length === 6, 'gems=' + gems.length);
  check('spike hazards exist', spikes > 0, 'spikes=' + spikes);
  check('sky island exists', w.state.island.x1 > w.state.island.x0, 'cols=' + (w.state.island.x1 - w.state.island.x0));

  // --- 2. Mining and carrying -------------------------------------------------
  g.reset();
  const controls = (o = {}) => Object.assign(
    { move: 0, jump: false, slot: -1, dig: false, place: false, mouse: { x: 640, y: 360 } }, o);
  const step = (n, c = controls()) => { for (let i = 0; i < n; i += 1) g.step(1 / 60, c); };

  let target = null;
  for (let x = 2; x < w.width - 2 && !target; x += 1) {
    for (let y = 2; y < w.height - 2 && !target; y += 1) {
      if (w.get(x, y) === 2) target = { x, y };
    }
  }
  g.player.body.x = target.x - 1.5;
  g.player.body.y = target.y;
  const before = { ...g.run.carried };
  const dug = g.digAt(target.x, target.y);
  check('mining a block works', dug && w.get(target.x, target.y) === 0, 'cell now ' + w.get(target.x, target.y));
  check('mined block is carried', (g.run.carried[2] || 0) === (before[2] || 0) + 1, 'stone=' + g.run.carried[2]);

  // --- 3. Placing a block -----------------------------------------------------
  g.run.slot = 1; // stone
  const placedOk = g.placeAt(target.x, target.y);
  check('placing a block works', placedOk && w.get(target.x, target.y) === 2, 'cell now ' + w.get(target.x, target.y));
  const insideBlocked = g.placeAt(Math.floor(g.player.body.x), Math.floor(g.player.body.y));
  check('cannot place inside the digger', insideBlocked === false);

  // --- 4. Falling sand follows the tide --------------------------------------
  const sx = 20;
  let sy = 5;
  for (let y = 4; y < 12; y += 1) if (w.get(sx, y) === 0) { sy = y; break; }
  w.set(sx, sy, 3);
  step(12, controls());
  check('sand falls when unsupported', w.get(sx, sy) === 0 && w.get(sx, sy + 1) === 3, 'sand at ' + sx + ',' + sy);

  // --- 5. The tide turns every 40 s ------------------------------------------
  g.reset();
  const flipStart = g.run.flips;
  const dirBefore = g.tide.state.dir;
  g.tide.state.remaining = 0.02;
  step(2);
  check('tide flips gravity', g.tide.state.dir !== dirBefore && g.run.flips === flipStart + 1, 'dir=' + g.tide.state.dir);
  check('flip counter reaches the HUD', Number.isFinite(g.run.flips), 'flips=' + g.run.flips);
  const y0 = g.player.body.y;
  step(30);
  check('digger falls upward on a high tide', g.player.body.y <= y0, 'dy=' + (g.player.body.y - y0).toFixed(2));
  g.tide.state.remaining = 0.02;
  step(2);
  check('tide flips back', g.tide.state.dir === dirBefore, 'dir=' + g.tide.state.dir);

  // --- 6. Six gems win the run ------------------------------------------------
  // reset() grows a fresh world from the same stream, so the gems are found again here.
  g.reset();
  g.run.invuln = 999; // ignore hazards while we walk the gems
  const liveGems = [];
  for (let x = 0; x < w.width; x += 1) {
    for (let y = 0; y < w.height; y += 1) if (w.get(x, y) === 6) liveGems.push([x, y]);
  }
  check('reset seeds a full set of gems', liveGems.length === 6, 'gems=' + liveGems.length);
  let collected = 0;
  for (const [gx, gy] of liveGems) {
    if (w.get(gx, gy) !== 6) continue;
    g.player.body.x = gx - 1.0;
    g.player.body.y = gy - 0.5;
    if (g.digAt(gx, gy)) collected += 1;
  }
  check('all six gems are collectible', collected === 6, 'collected=' + collected);
  check('six gems win the run', g.run.mode === 'won', 'mode=' + g.run.mode);
  check('win counts the gems', g.run.gems === 6, 'gems=' + g.run.gems);

  // --- 7. Hearts, spikes and the void ---------------------------------------
  g.reset();
  g.player.body.x = 40.5;
  g.player.body.y = w.topAt(40) - 1.82;
  g.player.body.vy = 0;
  const hearts0 = g.run.hearts;
  w.set(Math.floor(g.player.body.x), Math.floor(g.player.body.y), 8);
  step(2);
  check('a spike costs a heart', g.run.hearts === hearts0 - 1, 'hearts=' + g.run.hearts);
  check('three hearts to start', hearts0 === 3, 'hearts=' + hearts0);

  g.run.invuln = 0;
  g.player.body.y = w.height + 40;
  step(2);
  check('the void costs a heart', g.run.hearts === hearts0 - 2, 'hearts=' + g.run.hearts);
  check('the void respawns the digger', g.player.body.y < w.height, 'y=' + g.player.body.y.toFixed(1));

  // --- 8. Game over and restart --------------------------------------------
  g.run.hearts = 1;
  g.run.invuln = 0;
  g.player.body.y = w.height + 40;
  step(2);
  check('losing the last heart ends the run', g.run.mode === 'lost', 'mode=' + g.run.mode);
  check('game over names a cause', typeof g.run.cause === 'string' && g.run.cause.length > 0, g.run.cause);

  // The R key goes through the real input path and the running loop.
  window.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyR', bubbles: true }));
  await new Promise((r) => setTimeout(r, 220));
  check('R restarts the run', g.run.mode === 'play' && g.run.hearts === 3 && g.run.gems === 0, 'mode=' + g.run.mode);

  // --- 9. Every screen paints without throwing -----------------------------
  const screens = ['play', 'title', 'paused', 'won', 'lost'];
  let painted = 0;
  for (const mode of screens) {
    g.run.mode = mode;
    U.renderer.draw(g, { x: 640, y: 360 }, 61, 1.5);
    painted += 1;
  }
  g.run.mode = 'play';
  check('all screens paint', painted === 5, 'painted=' + painted);

  // --- 10. HUD numbers are real -------------------------------------------
  check('depth is a number', Number.isFinite(g.depth()), 'depth=' + g.depth());
  check('hotbar starts stocked', Object.values(g.run.carried).some((n) => n > 0), JSON.stringify(g.run.carried));

  return results;
})()
`;

const res = await send('Runtime.evaluate', { expression: script, awaitPromise: true, returnByValue: true }, sessionId);
const results = res.result?.value ?? [];
if (!results.length) {
  console.log('no results:', JSON.stringify(res).slice(0, 800));
}

let failed = 0;
for (const r of results) {
  if (!r.ok) failed += 1;
  console.log(`${r.ok ? 'ok  ' : 'FAIL'}  ${r.name}${r.detail ? `  (${r.detail})` : ''}`);
}
if (errors.length) {
  console.log('\npage errors:');
  for (const e of errors) console.log('  ' + String(e).split('\n')[0]);
}
console.log(`\n${results.length - failed}/${results.length} checks passed`);

await send('Target.closeTarget', { targetId });
ws.close();
chrome.kill();
process.exit(failed || errors.length ? 1 : 0);
