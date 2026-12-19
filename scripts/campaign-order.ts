// Règle de séquence didactique partagée par integrate-levels (qui l'applique)
// et check-ordre (qui la vérifie) : aucun niveau « détournement » (lampe
// court-circuitée — stratégie `shunt`) ne doit être joué avant le premier
// niveau de vrai court-circuit de pile (le « danger », stratégique
// `shortCircuit`). Le joueur découvre d'abord ce que signifie une pile qui
// chauffe, puis la variante plus fine où une seule lampe est court-circuitée
// pendant que les autres brillent.
//
// Réparation MINIMALE et déterministe : après le tri canonique par score, les
// seuls niveaux déplacés sont les fautifs (shunt avant le premier danger) ;
// chacun est redescendu juste après ce premier danger, dans l'ordre de score.
// Un simple bump du poids `shunt` satisferait aussi la contrainte, mais il
// rempilerait ~770 des 788 positions — disproportionné pour quatre niveaux.
import { detectStrategies } from '../src/game/progression';
import type { LevelDef } from '../src/game/types';

/**
 * Réordonne `ordered` (déjà trié par score croissant) en appliquant la règle
 * « danger avant détournement ». Idempotent : appliquer la fonction au résultat
 * ne change rien.
 */
export function dangerBeforeShunt<T>(ordered: readonly T[], levelOf: (t: T) => LevelDef): T[] {
  const flags = ordered.map((t) => detectStrategies(levelOf(t)));
  const firstCc = flags.findIndex((f) => f.shortCircuit);
  if (firstCc < 0) return [...ordered];
  const clusterIdx = flags
    .map((f, i) => ({ f, i }))
    .filter(({ f, i }) => i < firstCc && f.shunt)
    .map(({ i }) => i);
  if (clusterIdx.length === 0) return [...ordered];
  const moved = new Set(clusterIdx);
  const cluster = clusterIdx.map((i) => ordered[i]!);
  const rest = ordered.filter((_, i) => !moved.has(i));
  // Aucun élément du cluster n'est un niveau « danger » (ils sont avant le
  // premier), donc l'ancre se retrouve sans ambiguity dans le reste.
  const anchor = rest.findIndex((t) => detectStrategies(levelOf(t)).shortCircuit);
  rest.splice(anchor + 1, 0, ...cluster);
  return rest;
}
