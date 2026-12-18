// Contrôle post-injection : la campagne reste-t-elle triée par score croissant
// (composante « Économie de fils » comprise, maintenant que les wireTarget
// existent) ? Signale chaque invversion id par id.
import { LEVELS } from '../src/levels';
import { complexityBreakdown } from '../src/game/progression';

let bad = 0;
for (let i = 1; i < LEVELS.length; i++) {
  const a = complexityBreakdown(LEVELS[i - 1]!).total;
  const b = complexityBreakdown(LEVELS[i]!).total;
  if (b < a - 1e-9) {
    bad++;
    if (bad <= 30) console.log(`inversion : ${LEVELS[i - 1]!.id} (${a.toFixed(1)}) > ${LEVELS[i]!.id} (${b.toFixed(1)})`);
  }
}
console.log(bad === 0 ? 'ordre canonique : score croissant partout' : `${bad} inversion(s) — réordonner (integrate-levels) ou assumer`);
const firstCc = LEVELS.findIndex((l) => l.mayShortCircuit);
console.log(`premier mayShortCircuit : ${LEVELS[firstCc]!.id} (rang ${firstCc + 1})`);
