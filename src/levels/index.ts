import { parseTerminal, terminalsOf } from '../game/types';
import type { LevelDef } from '../game/types';

import l1 from './l1.json';
import l2 from './l2.json';
import l3 from './l3.json';
import l4 from './l4.json';

/** Vérifie la cohérence d'un niveau (erreurs de fichier vue tout de suite). */
export function assertLevel(level: LevelDef): void {
  const where = `Niveau ${level.id}`;
  const batteries = level.components.filter((c) => c.kind === 'battery');
  if (batteries.length !== 1) {
    throw new Error(`${where} : il faut exactement une pile (trouvé : ${batteries.length}).`);
  }
  const known = new Map<string, Set<string>>();
  for (const c of level.components) {
    if (known.has(c.id)) throw new Error(`${where} : id de composant dupliqué « ${c.id} ».`);
    const expected = terminalsOf(c.kind);
    if (c.terms[0] !== expected[0] || c.terms[1] !== expected[1]) {
      throw new Error(`${where} : bornes de « ${c.id} » incohérentes (attendu : ${expected.join(', ')}).`);
    }
    known.set(c.id, new Set(expected));
  }
  for (const link of level.links) {
    for (const ref of link) {
      const { id, terminal } = parseTerminal(ref);
      const terminals = known.get(id);
      if (!terminals || !terminals.has(terminal)) {
        throw new Error(`${where} : fil vers une borne inconnue « ${ref} ».`);
      }
    }
  }
  if (level.hints.length === 0) throw new Error(`${where} : au moins un indice est requis.`);
}

const LEVELS: LevelDef[] = [l1, l2, l3, l4] as unknown as LevelDef[];
for (const level of LEVELS) assertLevel(level);

export { LEVELS };
