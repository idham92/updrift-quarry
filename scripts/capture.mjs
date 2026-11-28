// Development helper: drive headless Chrome over the DevTools protocol to load a page, report its
// console errors, and save screenshots once the page says it is ready.
//
//   node scripts/capture.mjs                      the four entry screenshots, into screenshots/
//   node scripts/capture.mjs <url> <out.jpg>      one shot of any page
//   node scripts/capture.mjs --scene updrift      one staged scene, into shots-tmp/updrift.jpg
//
// A batch opens one browser, visits each ?shot= scene in turn, and writes the files the entry hands
// in. Each shot is re-encoded at a lower JPEG quality if it lands over the gate's 256 KiB cap, and any
// page error fails the run, so a broken frame can never be committed silently.
import { spawn } from 'node:child_process';
import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const CHROME = 'C:/Program Files/Google/Chrome/Application/chrome.exe';
const BASE = 'http://localhost:8080';
const SEED = 8531;

/** The four frames the entry ships: the cover first, then the run's other faces. */
const SCENES = [
  { file: 'screenshots/1-updrift.jpg', shot: 'updrift' },
  { file: 'screenshots/2-gameplay.jpg', shot: 'gameplay' },
  { file: 'screenshots/3-descent.jpg', shot: 'descent' },
  { file: 'screenshots/4-title.jpg', shot: 'title' },
];

const args = process.argv.slice(2);
const sceneArg = args.find((a) => a.startsWith('--scene=')) ?? (args.includes('--scene') ? `--scene=${args[args.indexOf('--scene') + 1]}` : null);
const positional = args.filter((a, i) => !a.startsWith('--') && args[i - 1] !== '--scene');
const single = positional.length >= 2 ? { url: positional[0], out: positional[1], wait: Number(positional[2] ?? 5000), quality: Number(positional[3] ?? 88) } : null;
const sceneOnly = sceneArg ? sceneArg.split('=')[1] : null;

const plan = single
  ? [single]
  : (sceneOnly ? SCENES.filter((s) => s.shot === sceneOnly) : SCENES).map((s) => ({
      url: `${BASE}/?seed=${SEED}&shot=${s.shot}`,
      out: sceneOnly ? `shots-tmp/${s.shot}.jpg` : s.file,
      wait: 5000,
      quality: 90,
    }));

if (!plan.length) {
  console.error(`no such scene; choose one of ${SCENES.map((s) => s.shot).join(', ')}`);
  process.exit(1);
}

const port = 9333 + Math.floor(Math.random() * 200);
const profile = mkdtempSync(join(tmpdir(), 'uq-shot-'));
const chrome = spawn(CHROME, [
  '--headless=new',
  `--remote-debugging-port=${port}`,
  `--user-data-dir=${profile}`,
  '--no-first-run',
  '--no-default-browser-check',
  '--disable-gpu',
  '--hide-scrollbars',
  '--force-device-scale-factor=1',
  '--window-size=1280,720',
  'about:blank',
], { stdio: 'ignore' });

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function debuggerUrl() {
  for (let i = 0; i < 100; i += 1) {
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
/** Console messages and exceptions, cleared before each navigation. */
let logs = [];
ws.onmessage = (event) => {
  const msg = JSON.parse(event.data);
  if (msg.id && pending.has(msg.id)) {
    const { resolve, reject } = pending.get(msg.id);
    pending.delete(msg.id);
    if (msg.error) reject(new Error(JSON.stringify(msg.error)));
    else resolve(msg.result);
    return;
  }
  if (msg.method === 'Runtime.consoleAPICalled') {
    const line = `${msg.params.type}: ${msg.params.args.map((a) => a.value ?? a.description ?? '').join(' ')}`;
    if (msg.params.type === 'error') logs.push(line);
  }
  if (msg.method === 'Runtime.exceptionThrown') {
    const d = msg.params.exceptionDetails;
    logs.push(`EXCEPTION: ${d.exception?.description ?? d.text}`);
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

let failures = 0;
for (const shot of plan) {
  logs = [];
  await send('Page.navigate', { url: shot.url }, sessionId);
  const deadline = Date.now() + shot.wait;
  let ready = false;
  while (Date.now() < deadline) {
    await sleep(150);
    try {
      const r = await send('Runtime.evaluate', { expression: 'window.__shotReady === true', returnByValue: true }, sessionId);
      if (r.result?.value === true) { ready = true; break; }
    } catch {
      /* page still loading */
    }
  }
  // One more frame after ready, so the canvas is definitely composited.
  await sleep(350);

  // Fit under the gate's 256 KiB cap by lowering the quality, never by shrinking the frame.
  let quality = shot.quality;
  let data = null;
  for (let attempt = 0; attempt < 4; attempt += 1) {
    const png = await send('Page.captureScreenshot', { format: 'jpeg', quality }, sessionId);
    data = Buffer.from(png.data, 'base64');
    if (data.length <= 262144) break;
    quality -= 8;
  }
  mkdirSync(join(shot.out, '..'), { recursive: true });
  writeFileSync(shot.out, data);
  const size = (data.length / 1024).toFixed(0);
  console.log(`${ready ? 'saved' : 'NOT READY'}  ${shot.out}  ${size} KiB  q=${quality}  (${shot.url})`);
  if (!ready) failures += 1;
  if (data.length > 262144) {
    console.log(`  over the 256 KiB cap: raise the quality ceiling or change the frame`);
    failures += 1;
  }
  if (logs.length) {
    for (const line of logs) console.log(`  ${line}`);
    failures += 1;
  }
}

await send('Target.closeTarget', { targetId });
ws.close();
chrome.kill();
process.exit(failures ? 1 : 0);
