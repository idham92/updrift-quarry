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
// Serve it locally with `node serve.ts`, then open http://localhost:8080.
// Outside the grader's container, MAKEFUN_OUTPUT_DIR stands in for /output:
//   mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts

import { cpSync, existsSync, mkdirSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs';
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

const here = fileURLToPath(new URL('.', import.meta.url));
const out = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';
const gameDir = join(here, 'game');
const shotsDir = join(here, 'screenshots');

if (!existsSync(join(gameDir, 'index.html'))) {
  console.error('game/index.html is missing: nothing to hand in.');
  process.exit(1);
}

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

// 4. A short report, so a hand-in problem shows up here rather than at the gate.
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

const game = space(join(out, 'game'));
const shots = existsSync(join(out, 'screenshots')) ? space(join(out, 'screenshots')) : { files: 0, bytes: 0 };
console.log(`game/       ${game.files} files, ${(game.bytes / 1024).toFixed(1)} KiB`);
console.log(`screenshots ${shots.files} files, ${(shots.bytes / 1024).toFixed(1)} KiB`);
console.log(`dossier     ${(dossier.length / 1024).toFixed(1)} KiB -> ${join(out, 'dossier.json')}`);
if (shots.files < 3 || shots.files > 4) console.warn('warning: the gate wants 3 or 4 screenshots.');
if (dossier.length > 1.5 * 1024 * 1024) console.warn('warning: dossier.json is over the 1.5 MiB cap.');
