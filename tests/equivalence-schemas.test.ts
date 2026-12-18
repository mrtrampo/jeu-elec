import { describe, expect, it } from 'vitest';
import { LEVELS } from '../src/levels';
import { validateSchematic } from '../src/game/validate';
import type { ComponentKind, LevelDef } from '../src/game/types';
import type { Schematic, Wire } from '../src/game/graph';

const l11 = LEVELS.find((l) => l.id === 'l11') as LevelDef; // « Trois en chaîne »

const wire = (ax: number, ay: number, bx: number, by: number): Wire => ({
  a: { x: ax, y: ay },
  b: { x: bx, y: by },
});

/** Boucle série : 5 composants accolés en rangée (bornes partagées), retour par le bas. */
function seriesLoop(ids: string[], kinds: ComponentKind[]): Schematic {
  const components = kinds.map((kind, i) => ({
    id: ids[i]!,
    kind,
    x: 1 + 2 * i, // symboles de 3 cases, bornes accolées
    y: 1,
    rot: 0 as const,
  }));
  const wires: Wire[] = [
    wire(10, 1, 10, 4),
    wire(10, 4, 0, 4),
    wire(0, 4, 0, 1),
  ];
  return { components, wires };
}

describe('schémas équivalents validés (non-régression l11)', () => {
  const serialKinds: ComponentKind[] = ['battery', 'switch', 'lamp', 'lamp', 'lamp'];

  it('toutes les permutations en série sont acceptées', () => {
    const permutations: ComponentKind[][] = [
      serialKinds,
      ['battery', 'lamp', 'switch', 'lamp', 'lamp'],
      ['lamp', 'battery', 'lamp', 'switch', 'lamp'],
      ['lamp', 'lamp', 'lamp', 'switch', 'battery'],
      ['switch', 'lamp', 'battery', 'lamp', 'lamp'],
    ];
    for (const kinds of permutations) {
      const ids = kinds.map((_, i) => `C${i}`);
      expect(validateSchematic(seriesLoop(ids, kinds), l11), kinds.join(','))
        .toBe('ok');
    }
  });

  it('des ids de composants en double n’empêchent pas la validation', () => {
    // Progression sauvegardée par d'anciennes versions de board.ts, qui
    // numérotaient mal les composants posés (L1, L1, L2, …).
    const kinds: ComponentKind[] = ['battery', 'lamp', 'lamp', 'switch', 'lamp'];
    expect(validateSchematic(seriesLoop(['L1', 'L1', 'L2', 'S1', 'L2'], kinds), l11))
      .toBe('ok');
  });

  it('bornes accolées sans fil entre elles (partage d’un point de grille)', () => {
    const s: Schematic = {
      components: [
        { id: 'B', kind: 'battery', x: 1, y: 1, rot: 0 },
        { id: 'S', kind: 'switch', x: 3, y: 1, rot: 0 },
        { id: 'L1', kind: 'lamp', x: 5, y: 1, rot: 0 },
        { id: 'L2', kind: 'lamp', x: 7, y: 1, rot: 0 },
        { id: 'L3', kind: 'lamp', x: 9, y: 1, rot: 0 }, // borne droite en (10,1), anneau externe
      ],
      wires: [wire(10, 1, 10, 4), wire(10, 4, 0, 4), wire(0, 4, 0, 1)],
    };
    expect(validateSchematic(s, l11)).toBe('ok');
  });

  it('rectangle avec un côté vertical', () => {
    const s: Schematic = {
      components: [
        { id: 'B', kind: 'battery', x: 1, y: 1, rot: 0 },
        { id: 'S', kind: 'switch', x: 4, y: 1, rot: 0 },
        { id: 'L1', kind: 'lamp', x: 7, y: 1, rot: 0 },
        { id: 'L2', kind: 'lamp', x: 7, y: 4, rot: 0 },
        { id: 'L3', kind: 'lamp', x: 1, y: 4, rot: 0 },
      ],
      wires: [
        wire(2, 1, 3, 1),
        wire(5, 1, 6, 1),
        wire(8, 1, 8, 4),
        wire(6, 4, 2, 4),
        wire(0, 4, 0, 1),
      ],
    };
    expect(validateSchematic(s, l11)).toBe('ok');
  });
});
