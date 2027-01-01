// Injecte les wireTarget calculés (tests/fixtures/wire-targets.json, produit
// par scripts/compute-wire-targets.ts) dans les JSON de niveaux.
// Exécution : npx vite-node scripts/apply-wire-targets.ts
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { LEVELS } from '../src/levels';

interface Fixture {
  wireTarget: number;
}

const fixtures = JSON.parse(
  readFileSync(resolve(import.meta.dirname, '../tests/fixtures/wire-targets.json'), 'utf8'),
) as Record<string, Fixture>;

for (const level of LEVELS) {
  const fx = fixtures[level.id];
  if (!fx) {
    console.error(`AUCUNE fixture pour ${level.id} — relancer compute-wire-targets.ts`);
    process.exitCode = 1;
    continue;
  }
  const path = resolve(import.meta.dirname, `../src/levels/${level.id}.json`);
  const def = JSON.parse(readFileSync(path, 'utf8')) as Record<string, unknown>;
  def['wireTarget'] = fx.wireTarget;
  // Ordre des clés canonique des fichiers de niveau (wireTarget avant hints).
  const order = [
    'id',
    'title',
    'prompt',
    'goal',
    'mayShortCircuit',
    'components',
    'links',
    'wireTarget',
    'hints',
  ];
  const ordered: Record<string, unknown> = {};
  for (const k of order) if (k in def) ordered[k] = def[k];
  for (const k of Object.keys(def)) if (!(k in ordered)) ordered[k] = def[k];
  writeFileSync(path, JSON.stringify(ordered, null, 2) + '\n');
  console.log(`${level.id}: wireTarget = ${fx.wireTarget}`);
}
