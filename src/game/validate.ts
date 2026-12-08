import type { ComponentKind, LevelDef } from './types';
import {
  componentCounts,
  freeTerminalKeys,
  levelToNetGraph,
  sameTopology,
  schematicToNetGraph,
} from './graph';
import type { Schematic } from './graph';

export type ValidationStatus = 'ok' | 'count' | 'dangling' | 'topology';

/**
 * Validation du schéma tracé, par pré-checks puis comparaison topologique :
 * 1. mêmes composants (multiset) ;
 * 2. boucle fermée (aucune borne libre — deux bornes qui se touchent comptent
 *    comme reliées, un fil n'est pas obligatoire) ;
 * 3. isomorphisme de graphe (mise en page et ordre en série ignorés).
 */
export function validateSchematic(s: Schematic, level: LevelDef): ValidationStatus {
  const counts = componentCounts(s);
  const targetCounts: Record<ComponentKind, number> = { battery: 0, switch: 0, lamp: 0 };
  for (const c of level.components) targetCounts[c.kind]++;
  for (const kind of ['battery', 'switch', 'lamp'] as const) {
    if (counts[kind] !== targetCounts[kind]) return 'count';
  }
  if (freeTerminalKeys(s).size > 0) return 'dangling';
  return sameTopology(schematicToNetGraph(s), levelToNetGraph(level)) ? 'ok' : 'topology';
}
