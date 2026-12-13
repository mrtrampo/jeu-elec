// Calcule hors dépôt les objectifs « Économie de fils » (wireTarget) de chaque
// niveau, puis écrit la fixture tests/fixtures/wire-targets.json.
//
// Remplace l'ancienne recherche Monte-Carlo (25 000 tirages aléatoires, ~15
// min, objectifs trop généreux) par la recherche déterministe avec élagage de
// scripts/wire-solver.ts : chaque objectif est la longueur d'UN SCHÉMA RÉEL
// validé par le code du jeu (donc atteignable), cherché au plus près de
// l'optimum — dispositions compactes bornes à borne, routage de Steiner,
// borne inférieure géométrique pour l'élagage. En quelques dizaines de
// secondes, tout au plus.
//
// Exécution :
//   npx vite-node scripts/compute-wire-targets.ts           (tous les niveaux, écrit la fixture)
//   npx vite-node scripts/compute-wire-targets.ts l1 l5     (aperçu sans écrire)
// Puis injecter dans les JSON : npx vite-node scripts/apply-wire-targets.ts
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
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

const only = process.argv.slice(2);
const fixturePath = resolve(import.meta.dirname, '../tests/fixtures/wire-targets.json');
const write = only.length === 0;

// En mode sélectif, on complète la fixture existante sans écraser le reste.
const out: Record<string, FixtureEntry> = write
  ? {}
  : existsSync(fixturePath)
    ? (JSON.parse(readFileSync(fixturePath, 'utf8')) as Record<string, FixtureEntry>)
    : {};

const rows: string[] = [];
let t0 = Date.now();
for (const level of LEVELS) {
  if (only.length > 0 && !only.includes(level.id)) continue;
  const t = Date.now();
  const r = solveWireTarget(level);
  out[level.id] = {
    wireTarget: r.wireTarget,
    clean: r.clean,
    exhaustive: r.exhaustive,
    solution: r.solution,
  };
  const old = level.wireTarget ?? '-';
  rows.push(
    `${level.id.padEnd(4)} ${level.title.slice(0, 28).padEnd(28)} ${String(old).padStart(3)} → ${String(
      r.wireTarget,
    ).padStart(3)}  nœuds=${String(r.nodes).padStart(6)}  ${r.clean ? 'propre' : 'normes?'}  ${
      r.exhaustive ? 'optimal' : 'borné'
    }  ${Date.now() - t} ms`,
  );
  console.log(rows[rows.length - 1]);
}

if (write) {
  mkdirSync(resolve(fixturePath, '..'), { recursive: true });
  writeFileSync(fixturePath, JSON.stringify(out, null, 2) + '\n');
}
console.log(
  `\n${rows.length} niveau(x) — total ${((Date.now() - t0) / 1000).toFixed(1)} s${
    write ? ` — fixture écrite : ${fixturePath}` : ' (aperçu, fixture non écrite)'
  }`,
);
