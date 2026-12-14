import { parseTerminal, terminalsOf } from '../game/types';
import type { LevelDef } from '../game/types';

import l1 from './l1.json';
import l2 from './l2.json';
import l3 from './l3.json';
import l4 from './l4.json';
import l5 from './l5.json';
import l6 from './l6.json';
import l7 from './l7.json';
import l8 from './l8.json';
import l9 from './l9.json';
import l10 from './l10.json';
import l11 from './l11.json';
import l12 from './l12.json';
import l13 from './l13.json';
import l14 from './l14.json';
import l15 from './l15.json';
import l16 from './l16.json';
import l17 from './l17.json';
import l18 from './l18.json';
import l19 from './l19.json';
import l20 from './l20.json';
import l21 from './l21.json';
import l22 from './l22.json';
import l23 from './l23.json';
import l24 from './l24.json';
import l25 from './l25.json';
import l26 from './l26.json';
import l27 from './l27.json';
import l28 from './l28.json';
import l29 from './l29.json';
import l30 from './l30.json';
import l31 from './l31.json';
import l32 from './l32.json';
import l33 from './l33.json';
import l34 from './l34.json';
import l35 from './l35.json';
import l36 from './l36.json';
import l37 from './l37.json';
import l38 from './l38.json';
import l39 from './l39.json';
import l40 from './l40.json';
import l41 from './l41.json';
import l42 from './l42.json';
import l43 from './l43.json';
import l44 from './l44.json';
import l45 from './l45.json';
import l46 from './l46.json';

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

const LEVELS: LevelDef[] = [l1, l2, l3, l4, l5, l6, l7, l8, l9, l10, l11, l12, l13, l14, l15, l16, l17, l18, l19, l20, l21, l22, l23, l24, l25, l26, l27, l28, l29, l30, l31, l32, l33, l34, l35, l36, l37, l38, l39, l40, l41, l42, l43, l44, l45, l46] as unknown as LevelDef[];
for (const level of LEVELS) assertLevel(level);

export { LEVELS };
