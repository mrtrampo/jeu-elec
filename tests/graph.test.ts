import { describe, expect, it } from 'vitest';
import { LEVELS } from '../src/levels';
import {
  componentTerminals,
  freeTerminalKeys,
  levelToNetGraph,
  revealGroups,
  sameTopology,
  schematicToNetGraph,
} from '../src/game/graph';
import type { ComponentDef, ComponentKind, LevelDef } from '../src/game/types';
import type { PlacedComponent, Schematic, Wire } from '../src/game/graph';
import { validateSchematic } from '../src/game/validate';

const wire = (ax: number, ay: number, bx: number, by: number): Wire => ({
  a: { x: ax, y: ay },
  b: { x: bx, y: by },
});

// Les ids sont ceux de la campagne courante : après tout renumérotage
// (integrate-levels), vérifier que chaque id correspond bien au titre cité.
const levelOf = (id: string): LevelDef => {
  const found = LEVELS.find((l) => l.id === id);
  if (!found) throw new Error(`niveau « ${id} » absent`);
  return found;
};

/**
 * Boucle fermée « propre » : composants espacés sur la rangée du haut, reliés
 * bout à bout par des fils, et retour par la rangée du bas.
 * `kinds` = ordre des éléments autour de la boucle.
 */
function loopSchematic(kinds: ComponentKind[]): Schematic {
  const components: PlacedComponent[] = kinds.map((kind, i) => ({
    id: `X${i}`,
    kind,
    x: 1 + 3 * i,
    y: 1,
    rot: 0,
  }));
  const wires: Wire[] = [];
  for (let i = 0; i < components.length - 1; i++) {
    wires.push(wire(components[i]!.x + 1, 1, components[i + 1]!.x - 1, 1));
  }
  const last = components[components.length - 1]!;
  const firstLeft = components[0]!.x - 1;
  wires.push(wire(last.x + 1, 1, last.x + 1, 5));
  wires.push(wire(last.x + 1, 5, firstLeft, 5));
  wires.push(wire(firstLeft, 5, firstLeft, 1));
  return { components, wires };
}

/**
 * Dérivation façon L4 : après l'interrupteur, le courant se sépare en deux
 * branches (lampe A à gauche, lampe B à droite) qui se rejoignent pour
 * retourner à la pile.
 *
 *   (2,1)B(0,1)———(4,1)S(6,1)          rangée 1
 *                   |         \
 *              (3,3)LA(3,5)  (7,3)LB(7,5)   lampes verticales, rangée 4
 *                   |    \      /
 *   (0,6)———————————————(8,6)              rangée 6 (retour)
 */
function derivationSchematic(): Schematic {
  return {
    components: [
      { id: 'B', kind: 'battery', x: 1, y: 1, rot: 0 },
      { id: 'S', kind: 'switch', x: 5, y: 1, rot: 0 },
      { id: 'LA', kind: 'lamp', x: 3, y: 4, rot: 1 },
      { id: 'LB', kind: 'lamp', x: 7, y: 4, rot: 1 },
    ],
    wires: [
      wire(2, 1, 4, 1), // pile → interrupteur
      wire(6, 1, 6, 3), // S.b descend jusqu'au nœud de séparation
      wire(6, 3, 3, 3), // …vers le haut de la lampe A
      wire(6, 3, 7, 3), // …et vers le haut de la lampe B
      wire(0, 1, 0, 6), // autre pôle de la pile : descente à gauche
      wire(0, 6, 8, 6), // fil du bas (nœud de retour commun)
      wire(3, 6, 3, 5), // remontée vers le bas de la lampe A
      wire(7, 6, 7, 5), // remontée vers le bas de la lampe B
    ],
  };
}

describe('bornes d’un composant posé', () => {
  const comp = (x: number, y: number, rot: 0 | 1 | 2 | 3): PlacedComponent => ({
    id: 'L',
    kind: 'lamp',
    x,
    y,
    rot,
  });

  it('horizontales ou verticales selon la rotation', () => {
    expect(componentTerminals(comp(3, 2, 0))).toEqual({ a: { x: 2, y: 2 }, b: { x: 4, y: 2 } });
    expect(componentTerminals(comp(3, 2, 1))).toEqual({ a: { x: 3, y: 1 }, b: { x: 3, y: 3 } });
  });
});

describe('pré-checks : inventaire et boucle fermée', () => {
  it('composants manquants ou en trop → « count »', () => {
    const l = levelOf('l4');
    expect(validateSchematic(loopSchematic(['battery', 'lamp']), l)).toBe('count');
    expect(validateSchematic(loopSchematic(['battery', 'switch', 'lamp', 'lamp']), l)).toBe(
      'count',
    );
  });

  it('boucle ouverte → « dangling »', () => {
    const l = levelOf('l4');
    const s = loopSchematic(['battery', 'switch', 'lamp']);
    s.wires.pop(); // coupe le fil de retour : une borne ne touche plus rien
    expect(freeTerminalKeys(s).size).toBeGreaterThan(0);
    expect(validateSchematic(s, l)).toBe('dangling');
  });

  it('deux bornes qui se touchent sont reliées sans fil', () => {
    const l: LevelDef = {
      id: 'touch',
      title: '',
      prompt: '',
      components: [
        { id: 'B1', kind: 'battery', terms: ['pos', 'neg'] },
        { id: 'L1', kind: 'lamp', terms: ['a', 'b'] },
      ],
      links: [
        ['B1.pos', 'L1.a'],
        ['L1.b', 'B1.neg'],
      ],
      hints: [],
    };
    // pile en (3,2) → bornes (2,2) et (4,2) ; lampe en (5,2) → bornes (4,2) et (6,2) :
    // les bornes communes en (4,2) se touchent, aucun fil n’est nécessaire ici.
    const s: Schematic = {
      components: [
        { id: 'B', kind: 'battery', x: 3, y: 2, rot: 0 },
        { id: 'L', kind: 'lamp', x: 5, y: 2, rot: 0 },
      ],
      wires: [wire(2, 2, 2, 4), wire(2, 4, 6, 4), wire(6, 4, 6, 2)],
    };
    expect(freeTerminalKeys(s).size).toBe(0);
    expect(validateSchematic(s, l)).toBe('ok');
  });
});

describe('validation topologique par niveau', () => {
  it('L4 : la boucle pile-interrupteur-lampe, quel que soit l’ordre des symboles', () => {
    const l = levelOf('l4');
    expect(validateSchematic(loopSchematic(['battery', 'switch', 'lamp']), l)).toBe('ok');
    expect(validateSchematic(loopSchematic(['switch', 'lamp', 'battery']), l)).toBe('ok');
    expect(validateSchematic(loopSchematic(['lamp', 'battery', 'switch']), l)).toBe('ok');
  });

  it('L12 : deux interrupteurs en série, joints ou séparés par la lampe', () => {
    const l = levelOf('l12'); // « Les deux interrupteurs »
    expect(validateSchematic(loopSchematic(['battery', 'switch', 'switch', 'lamp']), l)).toBe('ok');
    expect(validateSchematic(loopSchematic(['battery', 'switch', 'lamp', 'switch']), l)).toBe('ok');
    expect(validateSchematic(loopSchematic(['battery', 'lamp', 'switch', 'switch']), l)).toBe('ok');
  });

  it('L5 : série acceptée (ordre libre), dérivation refusée', () => {
    const l = levelOf('l5'); // « Les jumelles »
    expect(validateSchematic(loopSchematic(['battery', 'switch', 'lamp', 'lamp']), l)).toBe('ok');
    expect(validateSchematic(loopSchematic(['battery', 'lamp', 'switch', 'lamp']), l)).toBe('ok');
    expect(validateSchematic(derivationSchematic(), l)).toBe('topology');
  });

  it('L7 : dérivation acceptée, série refusée', () => {
    const l = levelOf('l7'); // « En dérivation »
    expect(freeTerminalKeys(derivationSchematic()).size).toBe(0);
    expect(validateSchematic(derivationSchematic(), l)).toBe('ok');
    expect(validateSchematic(loopSchematic(['battery', 'switch', 'lamp', 'lamp']), l)).toBe(
      'topology',
    );
  });
});

describe('isomorphisme sur graphes réduits', () => {
  it('ignore les tracés de fils tortueux', () => {
    const l = levelOf('l4');
    const s = loopSchematic(['battery', 'switch', 'lamp']);
    s.wires.push(wire(0, 0, 0, 0)); // segment dégénéré : sans effet
    expect(sameTopology(schematicToNetGraph(s), levelToNetGraph(l))).toBe(true);
  });

  it('distingue série et dérivation avant même l’ancrage', () => {
    const serie = schematicToNetGraph(loopSchematic(['battery', 'switch', 'lamp', 'lamp']));
    const derivation = schematicToNetGraph(derivationSchematic());
    expect(sameTopology(serie, derivation)).toBe(false);
  });
});

describe('groupes de tracé de la révélation (revealGroups)', () => {
  const comp = (id: string, kind: ComponentKind, terms: [string, string]): ComponentDef => ({
    id,
    kind,
    terms,
  });
  const B = comp('B1', 'battery', ['pos', 'neg']);
  const LA = comp('LA', 'lamp', ['a', 'b']);
  const LB = comp('LB', 'lamp', ['a', 'b']);
  const S1 = comp('S1', 'switch', ['a', 'b']);

  it('série : un fil par groupe, dans l’ordre du courant', () => {
    const links: [string, string][] = [
      ['B1.pos', 'LA.a'],
      ['LA.b', 'LB.a'],
      ['LB.b', 'B1.neg'],
    ];
    expect(revealGroups([B, LA, LB], links)).toEqual([[0], [1], [2]]);
  });

  it('dérivation : les aller ensemble, les retours ensemble', () => {
    // l3 : pile ‖ lampe A ‖ lampe B — les deux branches se tracent en même
    // temps et finissent en même temps, par étage.
    const links: [string, string][] = [
      ['B1.pos', 'LA.b'],
      ['LA.a', 'B1.neg'],
      ['B1.pos', 'LB.b'],
      ['LB.a', 'B1.neg'],
    ];
    expect(revealGroups([B, LA, LB], links)).toEqual([
      [0, 2],
      [1, 3],
    ]);
  });

  it('interrupteur de ligne : la dérivation démarre après lui', () => {
    // pile → interrupteur → (lampe A ‖ lampe B)
    const links: [string, string][] = [
      ['B1.pos', 'S1.a'],
      ['S1.b', 'LA.a'],
      ['S1.b', 'LB.a'],
      ['LA.b', 'B1.neg'],
      ['LB.b', 'B1.neg'],
    ];
    expect(revealGroups([B, S1, LA, LB], links)).toEqual([[0], [1, 2], [3, 4]]);
  });

  it('les boucles isolées de la pile partent en dernier', () => {
    const links: [string, string][] = [
      ['B1.pos', 'LA.a'],
      ['LA.b', 'B1.neg'],
      ['LB.a', 'LB.b'], // lampe court-circuitée sur elle-même, hors pile
    ];
    expect(revealGroups([B, LA, LB], links)).toEqual([[0], [1], [2]]);
  });

  it('sans pile ou sans fil : un seul groupe, jamais de trou', () => {
    const one: [string, string][] = [['LA.a', 'LB.a']];
    expect(revealGroups([LA, LB], one)).toEqual([[0]]);
    expect(revealGroups([B], [])).toEqual([]);
  });

  it('campagne entière : chaque fil dans un seul groupe, tous les fils tracés', () => {
    for (const level of LEVELS) {
      const links = level.links.map(([a, b]) => [a, b] as [string, string]);
      const groups = revealGroups(level.components, links);
      const flat = groups.flat();
      expect(flat.length).toBe(links.length);
      expect(new Set(flat).size).toBe(links.length);
      for (const i of flat) expect(i).toBeGreaterThanOrEqual(0);
    }
  });
});
