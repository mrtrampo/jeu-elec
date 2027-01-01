// Contrôle post-injection : la campagne reste-t-elle triée par score croissant
// (composante « Économie de fils » comprise) et la règle didactique « danger
// avant détournement » est-elle respectée ? Signale chaque inversion id par id.
//
// Règle « danger avant détournement » : calibrée dans les POIDS (surbonus
// « détournement subtil » de src/game/progression.ts), elle est produite par
// le tri canonique lui-même — le score est donc strictement croissant PARTOUT,
// sans dérogation ni réparation après tri.
import { LEVELS } from '../src/levels';
import { complexityBreakdown, detectStrategies } from '../src/game/progression';

const scores = LEVELS.map((l) => complexityBreakdown(l).total);
const firstCc = LEVELS.findIndex((l) => detectStrategies(l).shortCircuit);
const firstShunt = LEVELS.findIndex((l) => detectStrategies(l).shunt);

let bad = 0;
for (let i = 1; i < LEVELS.length; i++) {
  if (scores[i]! >= scores[i - 1]! - 1e-9) continue;
  bad++;
  if (bad <= 30)
    console.log(
      `inversion : ${LEVELS[i - 1]!.id} (${scores[i - 1]!.toFixed(1)}) > ${LEVELS[i]!.id} (${scores[i]!.toFixed(1)})`,
    );
}
console.log(
  bad === 0
    ? 'ordre canonique : score croissant partout, sans dérogation'
    : `${bad} inversion(s) — réordonner (integrate-levels) ou assumer`,
);

const shuntsAvantCc = firstShunt >= 0 && firstShunt < firstCc;
console.log(
  `premier mayShortCircuit : ${LEVELS[firstCc]!.id} (rang ${firstCc + 1}) | ` +
    `premier détournement : ${firstShunt >= 0 ? `${LEVELS[firstShunt]!.id} (rang ${firstShunt + 1})` : 'aucun'} — ` +
    (shuntsAvantCc
      ? 'INVERSION didactique (détournement avant danger)'
      : 'danger avant détournement : OK'),
);
