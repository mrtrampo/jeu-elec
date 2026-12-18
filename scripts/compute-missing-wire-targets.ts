// Calcule les objectifs « Économie de fils » manquants (niveaux sans entrée
// dans tests/fixtures/wire-targets.json) et complète la fixture SANS toucher
// aux entrées existantes. Contrairement à compute-wire-targets.ts (mode
// intégral), la fixture est réécrite par points d'arrêt : une exécution de
// plusieurs heures peut être interrompue et reprise là où elle s'arrête.
//
// Exécution : npx vite-node scripts/compute-missing-wire-targets.ts [sauvegarde tous les N niveaux]
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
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
const checkpointEvery = Number(process.argv[2] ?? 10);

const fixtures: Record<string, FixtureEntry> = existsSync(fixturePath)
  ? (JSON.parse(readFileSync(fixturePath, 'utf8')) as Record<string, FixtureEntry>)
  : {};

/** Réécrit la fixture, clés triées par numéro de niveau (diffs stables). */
function save(): void {
  const sorted: Record<string, FixtureEntry> = {};
  const ids = Object.keys(fixtures).sort((a, b) => Number(a.slice(1)) - Number(b.slice(1)));
  for (const id of ids) sorted[id] = fixtures[id]!;
  writeFileSync(fixturePath, JSON.stringify(sorted, null, 2) + '\n');
}

const missing = LEVELS.filter((l) => !fixtures[l.id]);
console.log(`${missing.length} niveau(s) sans objectif sur ${LEVELS.length} — points d'arrêt tous les ${checkpointEvery}`);
const t0 = Date.now();
missing.forEach((level, i) => {
  const t = Date.now();
  const r = solveWireTarget(level);
  fixtures[level.id] = { wireTarget: r.wireTarget, clean: r.clean, exhaustive: r.exhaustive, solution: r.solution };
  if ((i + 1) % checkpointEvery === 0 || i === missing.length - 1) save();
  const eta = ((t - t0) / (i + 1)) * (missing.length - i - 1);
  console.log(
    `[${i + 1}/${missing.length}] ${level.id.padEnd(4)} ${level.title.slice(0, 30).padEnd(30)} ` +
      `→ ${String(r.wireTarget).padStart(3)} ${r.clean ? 'propre' : 'normes?'} ${r.exhaustive ? 'optimal' : 'borné'} ` +
      `${String(Date.now() - t).padStart(6)} ms ; eta ${Math.round(eta / 1000)} s`,
  );
});
save();
console.log(`terminé en ${((Date.now() - t0) / 60000).toFixed(1)} min — fixture : ${fixturePath}`);
