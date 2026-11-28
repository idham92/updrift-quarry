// A make-minecraft-01 entry (Node 22, standard library only): the game is this directory's game/
// folder, plain static files a desktop browser loads offline (game/index.html and its ES modules, no
// library and no network request), and this program hands it in. It copies game/ and screenshots/
// from beside this file to /output and writes /output/dossier.json, the summary the judge reads,
// with the vendored make.fun library.
//
// Updrift Quarry: a block sandbox whose one rule of the genre is bent — gravity flips every forty
// seconds, so the digger falls up onto the ceiling of a floating sky island to mine its underside,
// then down to dig the quarry under it. Six sky gems, three hearts, and a tide clock to race.
//
// It also checks the hand-in against the scorer's own limits before writing anything: the game's file
// count and bytes, index.html's size, and each screenshot's format, weight and pixel size. A problem
// is printed as a failure and the program exits non-zero, so it shows up here rather than at the gate.
//
// Serve it locally with `node serve.ts`, then open http://localhost:8080.
// Outside the grader's container, MAKEFUN_OUTPUT_DIR stands in for /output:
//   mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts

import { cpSync, existsSync, mkdirSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier } from './vendor/makefun-game.ts';

/** The scorer's own caps (reference/gate.json), passed so the dossier is the one the gate rebuilds. */
const DOSSIER_LIMITS = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};

const SHOT_LIMITS = { max: 4, min: 3, bytes: 262144, longSide: 1280, shortSide: 480 };

const here = fileURLToPath(new URL('.', import.meta.url));
const out = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';
const gameDir = join(here, 'game');
const shotsDir = join(here, 'screenshots');
const problems: string[] = [];

if (!existsSync(join(gameDir, 'index.html'))) {
  console.error('game/index.html is missing: nothing to hand in.');
  process.exit(1);
}

/** Walk a directory and total its files and bytes. */
function space(dir: string): { files: number; bytes: number } {
  let files = 0;
  let bytes = 0;
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) {
      const inner = space(path);
      files += inner.files;
      bytes += inner.bytes;
    } else {
      files += 1;
      bytes += statSync(path).size;
    }
  }
  return { files, bytes };
}

/**
 * The pixel size of a PNG or JPEG, read from its own header bytes: PNG from the IHDR chunk, JPEG by
 * walking the markers to the first start-of-frame. No decoder and no dependency, just enough to hold
 * the gate's size rule.
 */
function imageSize(bytes: Buffer): { width: number; height: number; kind: string } | null {
  if (bytes.length >= 24 && bytes.readUInt32BE(0) === 0x89504e47 && bytes.readUInt32BE(4) === 0x0d0a1a0a) {
    return { width: bytes.readUInt32BE(16), height: bytes.readUInt32BE(20), kind: 'PNG' };
  }
  if (bytes.length >= 4 && bytes[0] === 0xff && bytes[1] === 0xd8) {
    let offset = 2;
    while (offset + 9 < bytes.length) {
      if (bytes[offset] !== 0xff) {
        offset += 1;
        continue;
      }
      const marker = bytes[offset + 1];
      if (marker === 0xd8 || marker === 0x01 || (marker >= 0xd0 && marker <= 0xd7)) {
        offset += 2;
        continue;
      }
      const length = bytes.readUInt16BE(offset + 2);
      // SOF0..SOF3, SOF5..SOF7, SOF9..SOF11, SOF13..SOF15 all carry the frame's dimensions.
      const isFrame = marker >= 0xc0 && marker <= 0xcf && ![0xc4, 0xc8, 0xcc].includes(marker);
      if (isFrame) {
        return { height: bytes.readUInt16BE(offset + 5), width: bytes.readUInt16BE(offset + 7), kind: 'JPEG' };
      }
      if (length < 2) return null;
      offset += 2 + length;
    }
  }
  return null;
}

/** Check the hand-in's inputs against the gate's caps before copying anything to /output. */
function checkSources(): void {
  const game = space(gameDir);
  if (game.files > DOSSIER_LIMITS.game_max_files) problems.push(`game/ holds ${game.files} files, over the cap of ${DOSSIER_LIMITS.game_max_files}`);
  if (game.bytes > DOSSIER_LIMITS.game_max_bytes) problems.push(`game/ is ${(game.bytes / 1048576).toFixed(1)} MiB, over the 48 MiB cap`);
  const indexBytes = statSync(join(gameDir, 'index.html')).size;
  if (indexBytes > 1048576) problems.push(`game/index.html is ${(indexBytes / 1024).toFixed(0)} KiB, over the 1 MiB cap`);

  if (!existsSync(shotsDir)) {
    problems.push('screenshots/ is missing');
    return;
  }
  const shots = readdirSync(shotsDir, { withFileTypes: true })
    .filter((entry) => entry.isFile() && !entry.name.startsWith('.') && /\.(png|jpe?g)$/i.test(entry.name))
    .map((entry) => entry.name)
    .sort();
  if (shots.length < SHOT_LIMITS.min || shots.length > SHOT_LIMITS.max) {
    problems.push(`screenshots/ holds ${shots.length} images; the gate wants ${SHOT_LIMITS.min} or ${SHOT_LIMITS.max}`);
  }
  for (const name of shots) {
    const path = join(shotsDir, name);
    const bytes = readFileSync(path);
    if (bytes.length > SHOT_LIMITS.bytes) problems.push(`${name} is ${(bytes.length / 1024).toFixed(0)} KiB, over the 256 KiB cap`);
    const size = imageSize(bytes);
    if (!size) {
      problems.push(`${name} is not a whole PNG or JPEG`);
      continue;
    }
    const long = Math.max(size.width, size.height);
    const short = Math.min(size.width, size.height);
    if (long > SHOT_LIMITS.longSide || short < SHOT_LIMITS.shortSide) {
      problems.push(`${name} is ${size.width}x${size.height}; the gate wants a long side at most ${SHOT_LIMITS.longSide} and a short side at least ${SHOT_LIMITS.shortSide}`);
    }
    console.log(`screenshot  ${name.padEnd(18)} ${size.kind} ${size.width}x${size.height}  ${(bytes.length / 1024).toFixed(0)} KiB`);
  }
}

checkSources();

mkdirSync(out, { recursive: true });

// 0. Clear last run's game/ and screenshots/, so a deleted source file cannot linger in /output and
//    make two runs disagree.
rmSync(join(out, 'game'), { recursive: true, force: true });
rmSync(join(out, 'screenshots'), { recursive: true, force: true });

// 1. The game itself, exactly as it is served: game/ is the whole deliverable and holds no build step.
cpSync(gameDir, join(out, 'game'), { recursive: true });

// 2. The maker's screenshots, the cover first by name (1-updrift.jpg is the cover).
mkdirSync(join(out, 'screenshots'), { recursive: true });
if (existsSync(shotsDir)) cpSync(shotsDir, join(out, 'screenshots'), { recursive: true });

// 3. The dossier: the game's source text and the screenshots' bytes, as the judge reads them.
const dossier = buildDossier(out, DOSSIER_LIMITS);
writeFileSync(join(out, 'dossier.json'), dossier);
// Read it back: the gate compares the file's bytes, so a truncated or rewrapped write is a failure
// even when the in-memory copy was right.
const onDisk = readFileSync(join(out, 'dossier.json'));
if (Buffer.compare(onDisk, Buffer.from(dossier)) !== 0) problems.push('dossier.json on disk differs from the dossier this run built');

// 4. A build is only trustworthy if it repeats: the gate rebuilds the dossier and compares it byte
//    for byte, so build it a second time and say at once if the two disagree.
const again = buildDossier(out, DOSSIER_LIMITS);
// Compare the bytes, not the array objects: two builds are the same dossier only when every byte matches.
if (Buffer.compare(Buffer.from(again), Buffer.from(dossier)) !== 0) problems.push('dossier.json is not reproducible: two builds from the same files differ');

// 5. A short report, so a hand-in problem shows up here rather than at the gate.
const game = space(join(out, 'game'));
const shots = existsSync(join(out, 'screenshots')) ? space(join(out, 'screenshots')) : { files: 0, bytes: 0 };
console.log(`game/       ${game.files} files, ${(game.bytes / 1024).toFixed(1)} KiB`);
console.log(`screenshots ${shots.files} files, ${(shots.bytes / 1024).toFixed(1)} KiB`);
console.log(`dossier     ${(dossier.length / 1024).toFixed(1)} KiB -> ${join(out, 'dossier.json')}`);
if (dossier.length > 1.5 * 1024 * 1024) problems.push('dossier.json is over the 1.5 MiB cap');
if (shots.files < 3 || shots.files > 4) problems.push('the gate wants 3 or 4 screenshots');

if (problems.length) {
  console.error('\nthe hand-in would be refused:');
  for (const problem of problems) console.error(`  - ${problem}`);
  process.exit(1);
}
console.log('\nhand-in looks valid.');
