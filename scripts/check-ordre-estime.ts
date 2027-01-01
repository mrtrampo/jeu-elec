// Estimation du désordre APRES injection des wireTarget (sans rien écrire) :
// on recalcule le total avec le wireTarget de la fixture (0 si absent) et on
// compte les inversions adjacentes + le nouveau rang du premier court-circuit.
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { LEVELS } from '../src/levels';
import { complexityBreakdown } from '../src/game/progression';
import type { LevelDef } from '../src/game/types';

const fx = JSON.parse(
  readFileSync(resolve(import.meta.dirname, '../tests/fixtures/wire-targets.json'), 'utf8'),
) as Record<string, { wireTarget: number }>;

const total = (l: LevelDef): number =>
  complexityBreakdown({ ...l, wireTarget: fx[l.id]?.wireTarget ?? l.wireTarget }).total;

const totals = LEVELS.map(total);
let inv = 0;
const samples: string[] = [];
for (let i = 1; i < LEVELS.length; i++) {
  if (totals[i]! < totals[i - 1]! - 1e-9) {
    inv++;
    if (samples.length < 8)
      samples.push(
        `${LEVELS[i - 1]!.id}(${totals[i - 1]!.toFixed(1)})>${LEVELS[i]!.id}(${totals[i]!.toFixed(1)})`,
      );
  }
}
console.log(`fixture : ${Object.keys(fx).length} clés — inversions adjacentes estimées : ${inv}`);
console.log(samples.join(' ; '));
const firstCc = LEVELS.findIndex((l) => l.mayShortCircuit);
console.log(
  `rang premier mayShortCircuit inchangé (le tri ne touche que les scores fils) : ${firstCc + 1}`,
);
