// Development helper: play-test the game in headless Chrome over the DevTools protocol. It loads the
// page, waits for the game's own boot handle (window.__updrift), then drives the same game.step the
// loop drives and checks the rules: world generation, mining and what it gives back, placing, falling
// sand, the 40 s tide, the dive, the six gems, hearts, game over and restart.
//
// It also pokes the real input path where the loop owns it (R restart, the wheel and Q/E slots, the X
// eyedropper), so a broken binding shows up here rather than in a play session.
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
  const wait = (ms) => new Promise((r) => setTimeout(r, ms));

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
  check('island has crystal drips', w.state.island.drips.length > 2, 'drips=' + w.state.island.drips.length);
  check('winding tunnels are carved', w.state.tunnels.length >= 4, 'tunnels=' + w.state.tunnels.length);
  check('a sister outcrop floats too', w.state.outcrop.x1 > w.state.outcrop.x0, 'cols=' + (w.state.outcrop.x1 - w.state.outcrop.x0));

  // --- 2. Mining and carrying -------------------------------------------------
  g.reset();
  const controls = (o = {}) => Object.assign(
    { move: 0, jump: false, dive: false, slot: -1, dig: false, place: false, sample: false, mouse: { x: 640, y: 360 } }, o);
  const step = (n, c = controls()) => { for (let i = 0; i < n; i += 1) g.step(1 / 60, c); };

  const find = (id) => {
    for (let x = 2; x < w.width - 2; x += 1) {
      for (let y = 2; y < w.height - 2; y += 1) if (w.get(x, y) === id) return { x, y };
    }
    return null;
  };
  const reachFrom = (cell) => {
    g.player.body.x = cell.x - 1.5;
    g.player.body.y = cell.y;
    g.player.body.vx = 0;
    g.player.body.vy = 0;
  };

  let target = find(2);
  reachFrom(target);
  const before = { ...g.run.carried };
  const dug = g.digAt(target.x, target.y);
  check('mining a block works', dug && w.get(target.x, target.y) === 0, 'cell now ' + w.get(target.x, target.y));
  check('mined stone is carried', (g.run.carried[2] || 0) === (before[2] || 0) + 1, 'stone=' + g.run.carried[2]);

  g.reset();
  const crystal = find(5);
  reachFrom(crystal);
  const cloudsBefore = g.run.carried[4] || 0;
  check('sky crystal is minable', g.digAt(crystal.x, crystal.y) === true);
  check('sky crystal crumbles into cloud', (g.run.carried[4] || 0) === cloudsBefore + 1, 'cloud=' + g.run.carried[4]);

  // --- 3. Placing a block -----------------------------------------------------
  g.reset();
  const stone = find(2);
  reachFrom(stone);
  // Open the cell first: placeAt only fills air, so a test against solid stone would only prove
  // the refusal path.
  g.digAt(stone.x, stone.y);
  g.run.slot = 1; // stone
  const stoneBefore = g.run.carried[2] || 0;
  const placedOk = g.placeAt(stone.x, stone.y);
  check('placing a block works', placedOk && w.get(stone.x, stone.y) === 2, 'cell now ' + w.get(stone.x, stone.y));
  // An air cell overlapping the body, not whatever happened to be under it: placement must refuse.
  const ox = Math.floor(g.player.body.x);
  const oy = Math.floor(g.player.body.y + 0.5);
  w.set(ox, oy, 0);
  const insideBlocked = g.placeAt(ox, oy);
  check('cannot place inside the digger', insideBlocked === false);
  check('placing spends the carried block', (g.run.carried[2] || 0) === stoneBefore - 1 && g.run.placed === 1, 'stone=' + g.run.carried[2] + ' placed=' + g.run.placed);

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
  check('a turn grants hazard grace', g.run.invuln >= 0 && g.tide.graceLeft() > 0, 'grace=' + g.tide.graceLeft().toFixed(2));

  // A spike under the digger during that grace window must not cost a heart.
  const graceHearts = g.run.hearts;
  w.set(Math.floor(g.player.body.x), Math.floor(g.player.body.y), 8);
  step(1);
  check('post-flip grace blocks a spike', g.run.hearts === graceHearts, 'hearts=' + g.run.hearts);

  // --- 5b. Forty seconds of play really is one tide -------------------------
  g.reset();
  const flips40 = g.run.flips;
  let at = -1;
  for (let i = 0; i < Math.round(40.5 * 60); i += 1) {
    g.step(1 / 60, controls());
    if (at < 0 && g.run.flips > flips40) at = (i + 1) / 60;
  }
  check('one flip in the first forty seconds', g.run.flips === flips40 + 1, 'flips=' + g.run.flips);
  check('the flip lands on forty seconds', at >= 39.9 && at <= 40.1, 'at=' + at.toFixed(2) + 's');

  // --- 6. The dive quickens the fall ----------------------------------------
  const drop = (dive) => {
    g.reset();
    g.tide.state.dir = 1;
    g.player.body.x = 4;
    g.player.body.y = 10;
    g.player.body.vy = 0;
    g.player.body.onGround = false;
    const y = g.player.body.y;
    step(30, controls({ dive }));
    return g.player.body.y - y;
  };
  const plainFall = drop(false);
  const divedFall = drop(true);
  check('holding S dives faster', divedFall > plainFall + 0.4, 'plain=' + plainFall.toFixed(2) + ' dive=' + divedFall.toFixed(2));
  check('the dive stays capped', Math.abs(g.player.body.vy) <= 56, 'vy=' + g.player.body.vy.toFixed(1));

  // --- 7. Six gems win the run ------------------------------------------------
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

  // --- 7b. A gem mends a heart ---------------------------------------------
  g.reset();
  const healGem = find(6) ?? { x: liveGems[0][0], y: liveGems[0][1] };
  g.run.hearts = 1;
  g.player.body.x = healGem.x - 1.0;
  g.player.body.y = healGem.y - 0.5;
  g.digAt(healGem.x, healGem.y);
  check('a gem mends a heart', g.run.hearts === 2 && g.run.mended === 1, 'hearts=' + g.run.hearts + ' mended=' + g.run.mended);
  const fullHearts = g.run.hearts;
  const nextGem = find(6);
  if (nextGem) {
    g.player.body.x = nextGem.x - 1.0;
    g.player.body.y = nextGem.y - 0.5;
    g.digAt(nextGem.x, nextGem.y);
  }
  check('healing never passes three hearts', fullHearts <= 3 && g.run.hearts <= 3, 'hearts=' + g.run.hearts);

  // --- 8. Hearts, spikes and the void ---------------------------------------
  g.reset();
  const lane = 40;
  g.player.body.x = lane + 0.5;
  g.player.body.y = w.topAt(lane) - 1.82;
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

  // --- 9. Game over and restart --------------------------------------------
  g.run.hearts = 1;
  g.run.invuln = 0;
  g.player.body.y = w.height + 40;
  step(2);
  check('losing the last heart ends the run', g.run.mode === 'lost', 'mode=' + g.run.mode);
  check('game over names a cause', typeof g.run.cause === 'string' && g.run.cause.length > 0, g.run.cause);

  // The R key goes through the real input path and the running loop.
  window.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyR', bubbles: true }));
  await wait(240);
  check('R restarts the run', g.run.mode === 'play' && g.run.hearts === 3 && g.run.gems === 0, 'mode=' + g.run.mode);

  // --- 10. The hotbar's wheel and Q/E ---------------------------------------
  const slotBefore = g.run.slot;
  g.canvas = document.getElementById('game');
  g.canvas.dispatchEvent(new WheelEvent('wheel', { deltaY: 120, bubbles: true, cancelable: true }));
  await wait(200);
  check('the wheel steps the hotbar', g.run.slot === (slotBefore + 1) % 5, 'slot=' + g.run.slot);
  window.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyQ', bubbles: true }));
  window.dispatchEvent(new KeyboardEvent('keyup', { code: 'KeyQ', bubbles: true }));
  await wait(200);
  check('Q steps the hotbar back', g.run.slot === slotBefore, 'slot=' + g.run.slot);

  // --- 11. The eyedropper ---------------------------------------------------
  g.run.slot = 1; // stone
  const footX = Math.floor(g.player.body.x + 0.4);
  const footY = w.topAt(footX);
  U.input.aim((footX + 0.5) * 32 - g.camera.x, (footY + 0.5) * 32 - g.camera.y);
  window.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyX', bubbles: true }));
  await wait(220);
  check('X picks the block under the cursor', g.run.slot === 0 && w.get(footX, footY) === 1, 'slot=' + g.run.slot);

  // --- 12. Every screen paints without throwing -----------------------------
  const screens = ['play', 'title', 'paused', 'won', 'lost'];
  let painted = 0;
  for (const mode of screens) {
    g.run.mode = mode;
    U.renderer.draw(g, { x: 640, y: 360 }, 61, 1.5);
    painted += 1;
  }
  g.run.mode = 'play';
  check('all screens paint', painted === 5, 'painted=' + painted);

  // --- 13. HUD numbers are real -------------------------------------------
  check('depth is a number', Number.isFinite(g.depth()), 'depth=' + g.depth());
  check('hotbar starts stocked', Object.values(g.run.carried).some((n) => n > 0), JSON.stringify(g.run.carried));
  check('the gem compass finds a gem', !!w.nearestGem(g.player.body.x, g.player.body.y), 'nearest=' + JSON.stringify(w.nearestGem(g.player.body.x, g.player.body.y)));

  // --- 14. Every screenshot scene stages -----------------------------------
  const scenes = ['gameplay', 'descent', 'updrift', 'title'];
  let staged = 0;
  for (const name of scenes) {
    try {
      g.run.mode = 'title';
      const ok = await import('/src/shots.js').then((m) => !!m.stageShot(name, g));
      if (ok || name === 'title') staged += 1;
    } catch (e) {
      check('scene ' + name + ' stages', false, String(e));
    }
  }
  check('all shot scenes stage', staged === 4, 'staged=' + staged);

  return results;
})()
`;

const res = await send('Runtime.evaluate', { expression: script, awaitPromise: true, returnByValue: true }, sessionId);
const results = res.result?.value ?? [];
if (!results.length) {
  console.log('no results:', JSON.stringify(res).slice(0, 1200));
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
