import { describe, expect, it } from 'vitest';
import {
  checkNorms,
  evaluateRewards,
  hasExtraSegment,
  looseEndKeys,
  meetsNorms,
  mergeRewards,
  needlessCornerChains,
  overlappingPairs,
  rewardCount,
  wireLength,
} from '../src/game/rewards';
import type { ComponentKind } from '../src/game/types';
import type { PlacedComponent, Schematic, Wire } from '../src/game/graph';

const wire = (ax: number, ay: number, bx: number, by: number): Wire => ({
  a: { x: ax, y: ay },
  b: { x: bx, y: by },
});
const comp = (
  id: string,
  kind: ComponentKind,
  x: number,
  y: number,
  rot: 0 | 1 = 0,
): PlacedComponent => ({
  id,
  kind,
  x,
  y,
  rot,
});
const empty: Schematic = { components: [], wires: [] };
const onlyWires = (...ws: Wire[]): Schematic => ({ components: [], wires: ws });

/** Solution type L1 : pile—lampe en haut, retour des bornes par la rangée du bas. */
const cleanLoop: Schematic = {
  components: [comp('B1', 'battery', 2, 2), comp('L1', 'lamp', 8, 2)],
  wires: [wire(3, 2, 7, 2), wire(1, 2, 1, 3), wire(1, 3, 9, 3), wire(9, 3, 9, 2)],
};

describe('longueur de fil', () => {
  it('compte les arêtes-unités d’un trait droit', () => {
    expect(wireLength(onlyWires(wire(1, 1, 5, 1)))).toBe(4);
  });
  it('additionne les segments d’un tracé en L', () => {
    expect(wireLength(onlyWires(wire(1, 1, 4, 1), wire(4, 1, 4, 3)))).toBe(5);
  });
  it('décompte les doublons (deux fils superposés = une seule longueur)', () => {
    expect(wireLength(onlyWires(wire(1, 1, 4, 1), wire(1, 1, 4, 1)))).toBe(3);
  });
  it('la solution L1 fait 14 cases', () => {
    expect(wireLength(cleanLoop)).toBe(14);
  });
});

describe('règle — pas de superposition', () => {
  it('deux segments qui se recouvrent sont une surcouche', () => {
    expect(overlappingPairs(onlyWires(wire(1, 1, 4, 1), wire(2, 1, 3, 1))).length).toBe(1);
  });
  it('des fils côte à côte ne sont pas une surcouche', () => {
    expect(overlappingPairs(onlyWires(wire(1, 1, 4, 1), wire(1, 2, 4, 2)))).toEqual([]);
  });
  it('des segments bout à bout ne sont pas une surcouche', () => {
    expect(overlappingPairs(onlyWires(wire(1, 1, 2, 1), wire(2, 1, 3, 1)))).toEqual([]);
  });
});

describe('règle — pas de segment superflu', () => {
  it('une boucle de fils pure est redondante', () => {
    const square = onlyWires(
      wire(1, 1, 2, 1),
      wire(2, 1, 2, 2),
      wire(2, 2, 1, 2),
      wire(1, 2, 1, 1),
    );
    expect(hasExtraSegment(square)).toBe(true);
  });
  it('deux chemins de fils entre les mêmes bornes : le second est superflu', () => {
    const s: Schematic = {
      components: [comp('B1', 'battery', 2, 2)],
      wires: [
        wire(1, 2, 1, 4),
        wire(1, 4, 3, 4),
        wire(3, 4, 3, 2), // chemin du bas
        wire(1, 2, 1, 5),
        wire(1, 5, 3, 5),
        wire(3, 5, 3, 2), // chemin bis
      ],
    };
    expect(hasExtraSegment(s)).toBe(true);
  });
  it('une chaîne ouverte n’est pas redondante', () => {
    expect(hasExtraSegment(onlyWires(wire(1, 1, 2, 1), wire(2, 1, 3, 1)))).toBe(false);
  });
  it('une dérivation légitime (deux lampes en parallèle) n’est PAS redondante', () => {
    // Les cycles légitimes passent par les composants ; le graphe des fils
    // seuls reste une forêt.
    const s: Schematic = {
      components: [comp('B1', 'battery', 2, 4), comp('LA', 'lamp', 5, 1), comp('LB', 'lamp', 5, 3)],
      wires: [
        wire(3, 4, 4, 4),
        wire(4, 4, 4, 3),
        wire(4, 3, 4, 2),
        wire(4, 2, 4, 1), // + → bornes a
        wire(1, 4, 1, 1),
        wire(1, 1, 6, 1),
        wire(6, 1, 6, 3), // − → bornes b
      ],
    };
    expect(hasExtraSegment(s)).toBe(false);
    expect(meetsNorms(s)).toBe(true);
  });
});

describe('règle — pas de bout de fil qui pend', () => {
  it('un fil oublié en l’air sur la planche est une faute', () => {
    const s: Schematic = { ...cleanLoop, wires: [...cleanLoop.wires, wire(1, 3, 1, 6)] };
    expect(checkNorms(s).violations).toContain('loose-end');
    expect(meetsNorms(s)).toBe(false);
    expect(looseEndKeys(s)).toEqual(['1,6']);
  });
  it('un fil posé sur le corps d’une pile et non sur une borne est une faute', () => {
    const s: Schematic = { ...cleanLoop, wires: [...cleanLoop.wires, wire(2, 2, 2, 6)] };
    expect(checkNorms(s).violations).toContain('loose-end');
  });
  it('une solution dont chaque extrémité est une borne est licite', () => {
    expect(looseEndKeys(cleanLoop)).toEqual([]);
  });
});

describe('règle — pas de coude inutile', () => {
  /** Pile en (2,2), lampe en (6,4) : reliées par un escalier à trois coudes. */
  const stair: Schematic = {
    components: [comp('B1', 'battery', 2, 2), comp('L1', 'lamp', 6, 4)],
    wires: [wire(3, 2, 4, 2), wire(4, 2, 4, 3), wire(4, 3, 5, 3), wire(5, 3, 5, 4)],
  };
  it('un escalier remplaçable par un simple L est une faute', () => {
    expect(checkNorms(stair).violations).toEqual(['needless-corner']);
    expect(needlessCornerChains(stair).length).toBe(1);
    expect(meetsNorms(stair)).toBe(false);
  });
  it('le même raccordement avec un seul coude est soigné', () => {
    const s: Schematic = {
      components: stair.components,
      wires: [wire(3, 2, 3, 4), wire(3, 4, 5, 4)],
    };
    expect(checkNorms(s).violations).toEqual([]);
  });
  it('un détour forcé par un obstacle ne coûte pas le badge', () => {
    // (1,2) et (3,2) sont les deux bornes de la pile : le fil tout droit
    // traverserait son corps ; la descente par (1,3)-(3,3) compte deux
    // coudes, ce qui est le minimum ici — rien à reprocher.
    const s: Schematic = {
      components: [comp('B1', 'battery', 2, 2)],
      wires: [wire(1, 2, 1, 3), wire(1, 3, 3, 3), wire(3, 3, 3, 2)],
    };
    expect(checkNorms(s).violations).toEqual([]);
  });
  it('un pas d’escalier de trop sur ce même détour est une faute', () => {
    const s: Schematic = {
      components: [comp('B1', 'battery', 2, 2)],
      wires: [
        wire(1, 2, 1, 3),
        wire(1, 3, 2, 3),
        wire(2, 3, 2, 4),
        wire(2, 4, 3, 4),
        wire(3, 4, 3, 2),
      ],
    };
    expect(checkNorms(s).violations).toEqual(['needless-corner']);
  });
  it('un coude pris sur une jonction n’est pas imputable au chaînon', () => {
    // T en (6,2) : trois chaînons tout droits aboutissent à la jonction.
    // Le « coude » apparent entre deux branches appartient à la jonction,
    // pas au tracé — chaque chaînon, pris seul, est irréprochable.
    const s: Schematic = {
      components: [
        comp('B1', 'battery', 2, 2), // bornes (1,2) et (3,2)
        comp('L2', 'lamp', 8, 2), // borne a en (7,2)
        comp('L3', 'lamp', 6, 4, 1), // borne a en (6,3)
      ],
      wires: [wire(3, 2, 6, 2), wire(6, 2, 7, 2), wire(6, 2, 6, 3)],
    };
    expect(checkNorms(s).violations).toEqual([]);
  });
});

describe('règle écartée — les croisements à 4 branches sont des bus licites', () => {
  // Sur la grille, un point partagé connecte : une croix est la seule façon
  // de dessiner un bus à 4 branches (4 lampes en parallèle sur une borne).
  // La refuser serait une faute du jeu, pas du joueur (voir rewards.ts).
  it('une croix à quatre branches est conforme', () => {
    // Les quatre extrémités sont des bornes : le carrefour (5,5) est un bus,
    // rien ne pend au bout des branches.
    const s: Schematic = {
      components: [
        comp('B1', 'battery', 3, 5), // borne b en (4,5)
        comp('L1', 'lamp', 7, 5), // borne a en (6,5)
        comp('L2', 'lamp', 5, 3, 1), // borne a en (5,4)
        comp('L3', 'lamp', 5, 7, 1), // borne a en (5,6)
      ],
      wires: [wire(4, 5, 6, 5), wire(5, 4, 5, 6)],
    };
    expect(checkNorms(s).violations).toEqual([]);
  });
  it('quatre ampoules raccordées en croix gardent le badge normes', () => {
    const s: Schematic = {
      components: [
        comp('B1', 'battery', 1, 4), // borne b en (2,4)
        comp('LB', 'lamp', 6, 4), // borne a en (5,4)
        comp('LD', 'lamp', 4, 2, 1), // borne b en (4,3)
        comp('LC', 'lamp', 4, 6, 1), // borne a en (4,5)
      ],
      wires: [wire(2, 4, 4, 4), wire(4, 4, 5, 4), wire(4, 4, 4, 3), wire(4, 4, 4, 5)],
    };
    expect(checkNorms(s).violations).toEqual([]);
    expect(evaluateRewards(s, { validated: true, aidUsed: false }).has('norms')).toBe(true);
  });
});

describe('normes combinées', () => {
  it('une solution soignée est conforme (pas de faux positif)', () => {
    expect(checkNorms(cleanLoop)).toEqual({ violations: [], overlaps: [] });
    expect(meetsNorms(cleanLoop)).toBe(true);
  });
  it('grille vide : conforme par défaut', () => {
    expect(meetsNorms(empty)).toBe(true);
  });
});

describe('évaluation des récompenses', () => {
  it('à la réussite sans aide sur solution courte : 4 sur 4', () => {
    const r = evaluateRewards(cleanLoop, { validated: true, aidUsed: false, wireTarget: 14 });
    expect([...r].sort()).toEqual(['no-help', 'norms', 'success', 'wire']);
    expect(r.size).toBe(4);
  });
  it('un indice consulté retire l’ampoule d’autonomie', () => {
    const r = evaluateRewards(cleanLoop, { validated: true, aidUsed: true, wireTarget: 99 });
    expect(r.has('no-help')).toBe(false);
    expect(r.size).toBe(3);
  });
  it('un fil au-dessus de l’objectif retire le badge économie', () => {
    expect(
      evaluateRewards(cleanLoop, { validated: true, aidUsed: false, wireTarget: 13 }).has('wire'),
    ).toBe(false);
    expect(
      evaluateRewards(cleanLoop, { validated: true, aidUsed: false, wireTarget: 14 }).has('wire'),
    ).toBe(true);
  });
  it('sans objectif défini, le badge économie n’est pas accordé', () => {
    expect(evaluateRewards(cleanLoop, { validated: true, aidUsed: false }).has('wire')).toBe(false);
  });
  it('un segment superflu retire le badge normes', () => {
    const redundant: Schematic = {
      components: cleanLoop.components,
      wires: [...cleanLoop.wires, wire(3, 2, 3, 3), wire(3, 3, 7, 3), wire(7, 3, 7, 2)],
    };
    expect(evaluateRewards(redundant, { validated: true, aidUsed: false }).has('norms')).toBe(
      false,
    );
  });
  it('sans validation, rien n’est accordé', () => {
    const r = evaluateRewards(cleanLoop, { validated: false, aidUsed: false, wireTarget: 99 });
    expect(r.size).toBe(0);
  });
});

describe('acquisition définitive', () => {
  it('fusionner garde tout ce qui a été obtenu au moins une fois', () => {
    let stored = mergeRewards(
      {},
      evaluateRewards(cleanLoop, { validated: true, aidUsed: true, wireTarget: 13 }),
    );
    stored = mergeRewards(
      stored,
      evaluateRewards(cleanLoop, { validated: true, aidUsed: false, wireTarget: 5 }),
    );
    expect(rewardCount([stored])).toBe(3); // success, no-help, norms — jamais économie
    expect(stored.wire).toBeUndefined();
  });
  it('fusionner avec vide ne perd rien', () => {
    const full = mergeRewards(
      {},
      evaluateRewards(cleanLoop, { validated: true, aidUsed: false, wireTarget: 14 }),
    );
    expect(rewardCount([mergeRewards(full, [])])).toBe(4);
  });
  it('le compteur total ignore les cases vides', () => {
    expect(rewardCount([{}, { success: true }, { success: true, norms: true }])).toBe(3);
  });
});
