// Calcule les objectifs « Économie de fils » manquants (niveaux sans entrée
// dans tests/fixtures/wire-targets.json) et complète la fixture SANS toucher
// aux entrées existantes. Contrairement à compute-wire-targets.ts (mode
// intégral), le travail est jalonné : une exécution de plusieurs heures peut
// être interrompue et reprise là où elle s'arrête.
//
// Les niveaux coûteux (4 lampes, 2 interrupteurs) prennent jusqu'à ~2 min
// pièce : le mode shard répartit les manquants entre plusieurs processus.
//
// Usage :
//   npx vite-node scripts/compute-missing-wire-targets.ts [N]            — séquentiel, écrit la fixture (jalons tous les N)
//   npx vite-node scripts/compute-missing-wire-targets.ts --shard i/n [N] — 1 tranche sur n → tests/fixtures/wire-shard-i.json
//   npx vite-node scripts/compute-missing-wire-targets.ts --merge         — fusionne les shards dans la fixture et les supprime
import { existsSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { LEVELS } from '../src/levels';
import { solveWireTarget } from './wire-solver';
import type { Schematic } from '../src/game/graph';

interface FixtureEntry {
  wireTarget: number;
  clean: boolean;
  exhaustive: boolean;
  solution: Schematic;
}

const fixturePath = resolve(import.meta.dirname, '../tests/fixtures/wire-targets.json');
const shardPath = (i: number): string => resolve(import.meta.dirname, `../tests/fixtures/wire-shard-${i}.json`);
const argv = process.argv.slice(2);

/** Réécrit un jeu d'entrées, clés triées par numéro de niveau (diffs stables). */
function writeEntries(file: string, entries: Record<string, FixtureEntry>): void {
  const sorted: Record<string, FixtureEntry> = {};
  for (const id of Object.keys(entries).sort((a, b) => Number(a.slice(1)) - Number(b.slice(1)))) {
    sorted[id] = entries[id]!;
  }
  writeFileSync(file, JSON.stringify(sorted, null, 2) + '\n');
}

const load = (file: string): Record<string, FixtureEntry> =>
  existsSync(file) ? (JSON.parse(readFileSync(file, 'utf8')) as Record<string, FixtureEntry>) : {};

if (argv[0] === '--merge') {
  const fixtures = load(fixturePath);
  let merged = 0;
  for (let i = 0; existsSync(shardPath(i)); i++) {
    Object.assign(fixtures, load(shardPath(i)));
    merged += Object.keys(load(shardPath(i))).length;
  }
  writeEntries(fixturePath, fixtures);
  console.log(`fusion : ${merged} entrée(s) de shard → ${Object.keys(fixtures).length} clés dans la fixture`);
  process.exit(0);
}

let shardIdx = -1;
let shardCount = 1;
let checkpointEvery = 10;
if (argv[0] === '--shard') {
  const m = /^(\d+)\/(\d+)$/.exec(argv[1] ?? '');
  if (!m) throw new Error('--shard i/n attendu');
  shardIdx = Number(m[1]);
  shardCount = Number(m[2]);
  checkpointEvery = Number(argv[2] ?? 3);
} else {
  checkpointEvery = Number(argv[0] ?? 10);
}

// Chaque processus travaille sur son propre fichier d'entrées (pas de course
// d'écriture) ; la fixture n'est lue qu'au départ, en lecture seule.
const outFile = shardIdx < 0 ? fixturePath : shardPath(shardIdx);
const done = load(fixturePath);
const entries = shardIdx < 0 ? done : load(outFile);
const missing = LEVELS.filter((l) => !done[l.id] && !entries[l.id]).filter(
  (_, i) => shardIdx < 0 || i % shardCount === shardIdx,
);
console.log(
  `shard ${shardIdx}/${shardCount} : ${missing.length} niveau(s) à calculer → ${outFile} (jalons tous les ${checkpointEvery})`,
);
const t0 = Date.now();
missing.forEach((level, i) => {
  const t = Date.now();
  const r = solveWireTarget(level);
  entries[level.id] = { wireTarget: r.wireTarget, clean: r.clean, exhaustive: r.exhaustive, solution: r.solution };
  if ((i + 1) % checkpointEvery === 0 || i === missing.length - 1) writeEntries(outFile, entries);
  const eta = ((t - t0) / (i + 1)) * (missing.length - i - 1);
  console.log(
    `[${i + 1}/${missing.length}] ${level.id.padEnd(4)} ${level.title.slice(0, 28).padEnd(28)} ` +
      `→ ${String(r.wireTarget).padStart(3)} ${r.clean ? 'propre' : 'normes?'} ${r.exhaustive ? 'optimal' : 'borné'} ` +
      `${String(Date.now() - t).padStart(6)} ms ; eta ${Math.round(eta / 1000)} s`,
  );
});
writeEntries(outFile, entries);
console.log(`terminé en ${((Date.now() - t0) / 60000).toFixed(1)} min — ${outFile}`);
void rmSync;
