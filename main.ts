// SkyCourier's hand-in program (Node 22, standard library only).
//
// The game lives in game/ beside this file as plain static files, and the
// screenshots live in screenshots/. This program copies both into the
// output directory and writes dossier.json there, the summary the judge
// reads, using the vendored make.fun library. It runs twice in the grader
// and both runs must write the same bytes, so nothing here depends on the
// clock, the environment or the order files happen to be listed in.
//
// Outside the grader, MAKEFUN_OUTPUT_DIR stands in for /output:
//   mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts

import { cpSync, existsSync, mkdirSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier } from './vendor/makefun-game.ts';

const repoRoot = fileURLToPath(new URL('.', import.meta.url));
const outputDir = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

mkdirSync(outputDir, { recursive: true });
cpSync(join(repoRoot, 'game'), join(outputDir, 'game'), { recursive: true });

const shotsIn = join(repoRoot, 'screenshots');
const shotsOut = join(outputDir, 'screenshots');
mkdirSync(shotsOut, { recursive: true });
if (existsSync(shotsIn)) cpSync(shotsIn, shotsOut, { recursive: true });

// Fail fast with a clear reason instead of handing in a broken output:
// the gate rejects an entry whose game has no index.html or whose
// screenshots are missing, so check both here before the dossier is built.
const indexHtml = join(outputDir, 'game', 'index.html');
if (!existsSync(indexHtml) || !statSync(indexHtml).isFile()) {
  throw new Error('hand-in is incomplete: game/index.html is missing');
}
const shots = readdirSync(shotsOut).filter((name) => !name.startsWith('.'));
if (shots.length < 3 || shots.length > 4) {
  throw new Error(`hand-in is incomplete: expected 3-4 screenshots, found ${shots.length}`);
}

// The gate's own caps, as the kit states them: the dossier text is capped
// at 160 KiB, at most 4 screenshots of at most 256 KiB each, and game/ is
// at most 993 files and directories, 48 MiB in all, no path over 1000
// bytes. game/, screenshots/ and dossier.json share /output's own cap of
// 1000 entries and 64 MiB, so the game is kept well inside its limits.
const dossier = buildDossier(outputDir, {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
});
// The dossier is the judge's whole view of the entry: refuse to write an
// empty or malformed one rather than hand in a blank summary. buildDossier
// returns the dossier as UTF-8 bytes, so decode it before parsing.
if (!dossier || dossier.length === 0) throw new Error('hand-in is incomplete: dossier is empty');
JSON.parse(new TextDecoder().decode(dossier));
writeFileSync(join(outputDir, 'dossier.json'), dossier);
