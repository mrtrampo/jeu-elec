// Contrôles post-intégration de la campagne réordonnée (usage interactif).
import { LEVELS } from '../src/levels';
import { detectStrategies } from '../src/game/progression';
import { ID_MIGRATION } from '../src/levels/migration';

const first = LEVELS.findIndex((l) => detectStrategies(l).shortCircuit);
console.log(
  'premier SC (detectStrategies) :',
  LEVELS[first]!.id,
  'rang',
  first + 1,
  '|',
  LEVELS[first]!.title,
);
const flagged = LEVELS.filter((l) => l.mayShortCircuit).map((l) => l.id);
console.log('mayShortCircuit flaggés :', flagged.length, '| premier flaggé :', flagged[0]);
console.log(
  'SC détecté sans flag :',
  LEVELS.filter((l) => !l.mayShortCircuit && detectStrategies(l).shortCircuit)
    .map((l) => l.id)
    .join(',') || 'aucun',
);
console.log(
  'flag posé mais SC non détecté :',
  LEVELS.filter((l) => l.mayShortCircuit && !detectStrategies(l).shortCircuit)
    .map((l) => l.id)
    .join(',') || 'aucun',
);
console.log('ex-l23 →', ID_MIGRATION['l23'], '| ex-l37 →', ID_MIGRATION['l37']);
console.log('total niveaux :', LEVELS.length);
const bad = LEVELS.filter((l, i) => l.id !== `l${i + 1}`);
console.log('ids non contigus :', bad.length === 0 ? 'aucun' : bad.map((l) => l.id).join(','));
