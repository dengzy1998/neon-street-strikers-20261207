// main.ts — the hand-in program for Neon Street Strikers (Node 22, stdlib only).
//
// It copies this repository's game/ and screenshots/ into /output and writes
// /output/dossier.json with buildDossier from the kit's vendored library
// (vendor/makefun-game.ts, unchanged). Outside the grader, MAKEFUN_OUTPUT_DIR
// stands in for /output:
//   mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
//
// If buildDossier refuses the entry, main.ts prints every refusal it can
// find (so the problem is visible on a local run) and exits non-zero.

import { cpSync, existsSync, lstatSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier } from './vendor/makefun-game.ts';
import { DOSSIER_MAX_BYTES, DOSSIER_MAX_IMAGES, DossierError, type DossierCaps } from './vendor/makefun-game.ts';

const here = fileURLToPath(new URL('.', import.meta.url));
const out = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

// Caps the sealed gate enforces (see the competition's RULES.txt): the
// dossier text cap, at most 4 screenshots of 256 KiB each, at most 993
// entries / 48 MiB under game/, and no game/ path over 1000 bytes.
const caps: DossierCaps = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};

function copyTree(src: string, dest: string): void {
  mkdirSync(dest, { recursive: true });
  cpSync(src, dest, { recursive: true });
}

copyTree(join(here, 'game'), join(out, 'game'));
if (existsSync(join(here, 'screenshots'))) {
  copyTree(join(here, 'screenshots'), join(out, 'screenshots'));
}

try {
  writeFileSync(join(out, 'dossier.json'), buildDossier(out, caps));
} catch (err) {
  if (err instanceof DossierError) {
    console.error(listRefusals(out));
    console.error(`main.ts: buildDossier refused: ${err.message}`);
    process.exitCode = 1;
  } else {
    throw err;
  }
}

// ---- local refusal report: every cap the entry breaks, one line each ----

function listRefusals(outDir: string): string {
  const found: string[] = [];
  const n = (v: number): string => v.toLocaleString('en-US');

  const gameDir = join(outDir, 'game');
  let entries = 0;
  let totalBytes = 0;
  const walk = (dir: string, rel: string): void => {
    let listing: ReturnType<typeof readdirSync>;
    try {
      listing = readdirSync(dir, { withFileTypes: true }) as ReturnType<typeof readdirSync>;
    } catch {
      found.push(`dossier: ${rel || 'game/'} cannot be read`);
      return;
    }
    for (const e of listing) {
      const path = rel === '' ? e.name : `${rel}/${e.name}`;
      entries += 1;
      if (Buffer.byteLength(path) > 1000) found.push(`dossier cap: game/${path} is a path over 1000 bytes`);
      const full = join(dir, e.name);
      const st = lstatSync(full);
      if (st.isDirectory()) walk(full, path);
      else if (st.isFile()) totalBytes += st.size;
      else found.push(`dossier: game/${path} is a symbolic link or special file`);
    }
  };
  if (!existsSync(gameDir)) {
    found.push('dossier: game/ is missing');
  } else {
    walk(gameDir, '');
    if (entries > 993) found.push(`dossier cap: game/ has ${n(entries)} entries (max 993)`);
    if (totalBytes > 50331648) found.push(`dossier cap: game/ files total ${n(totalBytes)} bytes (max 48 MiB)`);
    const index = join(gameDir, 'index.html');
    if (!existsSync(index)) found.push('dossier: game/index.html is missing');
    else if (lstatSync(index).size > 1048576) found.push('dossier cap: game/index.html is over 1 MiB');
  }

  const shotsDir = join(outDir, 'screenshots');
  if (!existsSync(shotsDir)) {
    found.push('dossier: screenshots/ is missing');
  } else {
    const shots = readdirSync(shotsDir).filter((name) => !name.startsWith('.')).sort();
    if (shots.length === 0) found.push('dossier: screenshots/ holds no image');
    if (shots.length > 4) found.push(`dossier cap: screenshots/ has ${n(shots.length)} files (max 4)`);
    const pngMagic = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
    for (const name of shots) {
      const full = join(shotsDir, name);
      if (!/^[A-Za-z0-9_][A-Za-z0-9._-]{0,127}$/.test(name)) {
        found.push(`dossier: screenshots/${name} has an invalid name`);
      }
      const size = lstatSync(full).size;
      if (size > 262144) found.push(`dossier cap: screenshots/${name} is ${n(size)} bytes (max 256 KiB)`);
      const head = readFileSync(full).subarray(0, 8);
      if (!head.equals(pngMagic) && !(head[0] === 0xff && head[1] === 0xd8 && head[2] === 0xff)) {
        found.push(`dossier: screenshots/${name} is neither a PNG nor a JPEG`);
      }
    }
  }

  if (found.length === 0) return 'main.ts: no dossier.json written, but no local refusal was found';
  return [
    `main.ts: no dossier.json written: buildDossier refuses this entry (${found.length} ${found.length === 1 ? 'reason' : 'reasons'}):`,
    ...found.map((line) => `  ${line}`),
  ].join('\n');
}
