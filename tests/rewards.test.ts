import { describe, expect, it } from 'vitest';
import {
  checkNorms,
  evaluateRewards,
  hasCrossing,
  hasOverlappingWires,
  hasRedundantWire,
  meetsNorms,
  mergeRewards,
  rewardCount,
  wireLength,
} from '../src/game/rewards';
import type { ComponentKind } from '../src/game/types';
import type { PlacedComponent, Schematic, Wire } from '../src/game/graph';

const wire = (ax: number, ay: number, bx: number, by: number): Wire => ({
  a: { x: ax, y: ay },
  b: { x: bx, y: by },
});
const comp = (id: string, kind: ComponentKind, x: number, y: number, rot: 0 | 1 = 0): PlacedComponent => ({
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

describe('R4 — surcouche', () => {
  it('deux segments identiques sont une surcouche', () => {
    expect(hasOverlappingWires(onlyWires(wire(1, 1, 4, 1), wire(2, 1, 3, 1)))).toBe(true);
  });
  it('des fils côte à côte ne sont pas une surcouche', () => {
    expect(hasOverlappingWires(onlyWires(wire(1, 1, 4, 1), wire(1, 2, 4, 2)))).toBe(false);
  });
  it('des segments bout à bout ne sont pas une surcouche', () => {
    expect(hasOverlappingWires(onlyWires(wire(1, 1, 2, 1), wire(2, 1, 3, 1)))).toBe(false);
  });
});

describe('R3 — croisement en X', () => {
  const plus = onlyWires(wire(4, 5, 6, 5), wire(5, 4, 5, 6)); // croix en (5,5)
  it('un point à quatre branches est un croisement', () => {
    expect(hasCrossing(plus)).toBe(true);
  });
  it('une jonction en T (3 branches) est autorisée', () => {
    expect(hasCrossing(onlyWires(wire(4, 5, 6, 5), wire(5, 5, 5, 6)))).toBe(false);
  });
  it('un coude (2 branches) est autorisé', () => {
    expect(hasCrossing(onlyWires(wire(4, 5, 5, 5), wire(5, 5, 5, 6)))).toBe(false);
  });
});

describe('R5 — segment superflu', () => {
  it('une boucle de fils pure est redondante', () => {
    const square = onlyWires(wire(1, 1, 2, 1), wire(2, 1, 2, 2), wire(2, 2, 1, 2), wire(1, 2, 1, 1));
    expect(hasRedundantWire(square)).toBe(true);
  });
  it('deux chemins de fils entre les mêmes bornes : le second est superflu', () => {
    const s: Schematic = {
      components: [comp('B1', 'battery', 2, 2)],
      wires: [
        wire(1, 2, 1, 4), wire(1, 4, 3, 4), wire(3, 4, 3, 2), // chemin du bas
        wire(1, 2, 1, 5), wire(1, 5, 3, 5), wire(3, 5, 3, 2), // chemin bis
      ],
    };
    expect(hasRedundantWire(s)).toBe(true);
  });
  it('une chaîne ouverte n’est pas redondante', () => {
    expect(hasRedundantWire(onlyWires(wire(1, 1, 2, 1), wire(2, 1, 3, 1)))).toBe(false);
  });
  it('une dérivation légitime (deux lampes en parallèle) n’est PAS redondante', () => {
    // Les cycles légitimes passent par les composants ; le graphe des fils
    // seuls reste une forêt.
    const s: Schematic = {
      components: [comp('B1', 'battery', 2, 4), comp('LA', 'lamp', 5, 1), comp('LB', 'lamp', 5, 3)],
      wires: [
        wire(3, 4, 4, 4), wire(4, 4, 4, 3), wire(4, 3, 4, 2), wire(4, 2, 4, 1), // + → bornes a
        wire(1, 4, 1, 1), wire(1, 1, 6, 1), wire(6, 1, 6, 3), // − → bornes b
      ],
    };
    expect(hasRedundantWire(s)).toBe(false);
    expect(meetsNorms(s)).toBe(true);
  });
});

describe('normes combinées', () => {
  it('une solution soignée est conforme (pas de faux positif)', () => {
    expect(checkNorms(cleanLoop)).toEqual({ overlap: false, crossing: false, redundant: false });
    expect(meetsNorms(cleanLoop)).toBe(true);
  });
  it('grille vide : conforme par défaut', () => {
    expect(meetsNorms(empty)).toBe(true);
  });
});

describe('évaluation des récompenses', () => {
  it('à la réussite sans aide sur solution courte : 4 sur 4', () => {
    const r = evaluateRewards({ usedHint: false, schematic: cleanLoop, wireTarget: 14 });
    expect(r).toEqual({ bulbSolved: true, bulbNoHint: true, badgeNorms: true, badgeEconomy: true });
    expect(rewardCount(r)).toBe(4);
  });
  it('un indice ouvert retire l’ampoule d’autonomie', () => {
    const r = evaluateRewards({ usedHint: true, schematic: cleanLoop, wireTarget: 99 });
    expect(r.bulbNoHint).toBe(false);
    expect(rewardCount(r)).toBe(3);
  });
  it('un fil au-dessus de l’objectif retire le badge économie', () => {
    expect(evaluateRewards({ usedHint: false, schematic: cleanLoop, wireTarget: 13 }).badgeEconomy).toBe(false);
    expect(evaluateRewards({ usedHint: false, schematic: cleanLoop, wireTarget: 14 }).badgeEconomy).toBe(true);
  });
  it('sans objectif défini, le badge économie n’est pas accordé', () => {
    expect(evaluateRewards({ usedHint: false, schematic: cleanLoop }).badgeEconomy).toBe(false);
  });
  it('un croisement retire le badge normes', () => {
    const crossed: Schematic = {
      components: cleanLoop.components,
      wires: [...cleanLoop.wires, wire(5, 1, 5, 3), wire(4, 2, 6, 2)], // croix en (5,2)
    };
    expect(evaluateRewards({ usedHint: false, schematic: crossed, wireTarget: 99 }).badgeNorms).toBe(false);
  });
});

describe('acquisition définitive', () => {
  const none = { bulbSolved: false, bulbNoHint: false, badgeNorms: false, badgeEconomy: false };
  it('fusionner garde tout ce qui a été obtenu au moins une fois', () => {
    const a = evaluateRewards({ usedHint: true, schematic: cleanLoop, wireTarget: 13 });
    const b = evaluateRewards({ usedHint: false, schematic: cleanLoop, wireTarget: 5 });
    const m = mergeRewards(a, b);
    expect(rewardCount(m)).toBe(3); // bulbSolved, bulbNoHint, badgeNorms
    expect(m.badgeEconomy).toBe(false);
  });
  it('fusionner avec vide ne perd rien', () => {
    const full = evaluateRewards({ usedHint: false, schematic: cleanLoop, wireTarget: 14 });
    expect(mergeRewards(full, none)).toEqual(full);
  });
});
