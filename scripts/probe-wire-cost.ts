// Sonde de performance : combine quelques candidats sains (petits et gros) et
// chronomètre solveWireTarget pour estimer le coût du calcul des 742 wireTargets.
// Lancement : npx vite-node scripts/probe-wire-cost.ts
import { LEVELS } from '../src/levels';
import {
  enumerateClasses,
  markCoverage,
  groupCandidates,
  coveredBehaviorSet,
  healthy,
} from './enum-lib';
import { solveWireTarget } from './wire-solver';

const classes = enumerateClasses();
markCoverage(classes, LEVELS);
const cands = [...groupCandidates(classes, coveredBehaviorSet(classes), healthy).values()]
  .map(({ rep }) => rep)
  .sort((a, b) => a.score - b.score);

const picks = [cands[0]!, cands[100]!, cands[400]!, cands[600]!, cands[741]!];
for (const c of picks) {
  const t = Date.now();
  const r = solveWireTarget(c.level);
  console.log(
    `${c.nL}L${c.mS}S score=${c.score.toFixed(1).padStart(6)} → wireTarget=${r.wireTarget}` +
      ` clean=${r.clean} exhaustive=${r.exhaustive} ${Date.now() - t} ms`,
  );
}
