/**
 * Scorabilité des niveaux : métriques objectives + score de difficulté.
 *
 * La FORMULE vit dans `src/game/progression.ts` (`complexityBreakdown`) —
 * importée ici, comme par l'histogramme du jeu : plus rien n'est dupliqué.
 * Ce script ajoute les colonnes de diagnostic (stratégies détectées par
 * simulation) pour vérifier le classement de la campagne, triée strictement
 * par score (voir docs/progression.md).
 *
 * Lancement : npx vite-node scripts/score-levels.ts
 */
import { LEVELS } from '../src/levels';
import { complexityBreakdown, type Strategies } from '../src/game/progression';
import type { LevelDef } from '../src/game/types';

interface Row {
  id: string;
  title: string;
  lamps: number;
  switches: number;
  wire: number;
  hints: number;
  strategies: Strategies;
  score: number;
  parts: string;
}

/** Marque une stratégie présente par sa lettre, sinon « · ». */
function flags(s: Strategies): string {
  const at = (on: boolean, ch: string): string => (on ? ch : '·');
  return (
    at(s.series, 'S') +
    at(s.parallel, 'P') +
    at(s.mixed, 'M') +
    at(s.shortCircuit, 'C') +
    at(s.shunt, 'D') +
    at(s.multiBranch, 'B')
  );
}

function rowOf(level: LevelDef): Row {
  const b = complexityBreakdown(level);
  return {
    id: level.id,
    title: level.title,
    lamps: level.components.filter((c) => c.kind === 'lamp').length,
    switches: level.components.filter((c) => c.kind === 'switch').length,
    wire: level.wireTarget ?? 0,
    hints: level.hints.length,
    strategies: b.strategies,
    score: b.total,
    parts: b.parts.map((p) => `${p.key}=${p.value}`).join(' '),
  };
}

const rows = LEVELS.map(rowOf).sort((a, b) => a.score - b.score || a.id.localeCompare(b.id));
console.log('id   L S  fil indc  score  SPMCDB   titre');
for (const r of rows) {
  console.log(
    `${r.id.padEnd(4)} ${String(r.lamps).padStart(2)} ${String(r.switches).padStart(2)}` +
      ` ${String(r.wire).padStart(4)} ${String(r.hints).padStart(4)}` +
      ` ${String(r.score).padStart(7)}  ${flags(r.strategies)}   ${r.title}`,
  );
}
console.log(
  '\nstratégies : S série · P parallèle · M mixte · C court-circuit · D détournement · B multi-branches',
);
