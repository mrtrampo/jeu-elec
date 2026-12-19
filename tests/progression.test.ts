import { describe, expect, it } from 'vitest';
import { complexityBreakdown, detectStrategies, firstUnsolvedIndex, isAccessible, levelComplexity } from '../src/game/progression';
import { LEVELS } from '../src/levels';
import type { LevelDef } from '../src/game/types';

/** Petite fabrique de niveau pour les tests de complexité. */
function mkLevel(parts: Partial<LevelDef>): LevelDef {
  return {
    id: 'test',
    title: 'test',
    prompt: '',
    components: [],
    links: [],
    hints: [],
    ...parts,
  };
}

const SERIES = mkLevel({
  components: [
    { id: 'P', kind: 'battery', terms: ['pos', 'neg'] },
    { id: 'I', kind: 'switch', terms: ['a', 'b'] },
    { id: 'L1', kind: 'lamp', terms: ['a', 'b'] },
    { id: 'L2', kind: 'lamp', terms: ['a', 'b'] },
  ],
  links: [
    ['P.pos', 'I.a'],
    ['I.b', 'L1.a'],
    ['L1.b', 'L2.a'],
    ['L2.b', 'P.neg'],
  ],
});

describe('levelComplexity', () => {
  it('applique la formule du scorer (série : pas de branche parallèle)', () => {
    // 2 lampes (3,5 + 5,5) + 1 interrupteur (11,5) + 0 branche + stratégie série (5,5)
    // + 4 fils (6) + 1 indice (1).
    const level = { ...SERIES, wireTarget: 4, hints: [{ text: 'x' }] };
    expect(levelComplexity(level)).toBeCloseTo(33, 10);
  });
  it('compte une branche parallèle excédentaire (+5,5)', () => {
    // Pile + 2 lampes en dérivation : 2 boucles, donc 1 branche de plus.
    const level = mkLevel({
      components: [
        { id: 'P', kind: 'battery', terms: ['pos', 'neg'] },
        { id: 'L1', kind: 'lamp', terms: ['a', 'b'] },
        { id: 'L2', kind: 'lamp', terms: ['a', 'b'] },
      ],
      links: [
        ['P.pos', 'L1.a'],
        ['P.pos', 'L2.a'],
        ['P.neg', 'L1.b'],
        ['P.neg', 'L2.b'],
      ],
    });
    // 2 lampes (3,5 + 5,5) + 0 interrupteur + 1 branche (5,5) — pas de bonus série :
    // aucune paire de composants n'est forcée en série dans cette maille.
    expect(levelComplexity(level)).toBeCloseTo(14.5, 10);
  });
  it('ignore les liens redondants entre les mêmes bornes', () => {
    const dup = { ...SERIES, links: [...SERIES.links, ['P.pos', 'I.a']] };
    expect(levelComplexity(dup)).toBe(levelComplexity(SERIES));
  });
  it('déclare une complexité positive et finie pour toute la campagne', () => {
    for (const level of LEVELS) {
      const c = levelComplexity(level);
      expect(Number.isFinite(c)).toBe(true);
      expect(c).toBeGreaterThan(0);
    }
  });
  it('augmente globalement du premier au dernier niveau', () => {
    expect(levelComplexity(LEVELS[0]!)).toBeLessThan(levelComplexity(LEVELS[LEVELS.length - 1]!));
  });
});

describe('detectStrategies (par simulation du solveur)', () => {
  it('maille série unique : série sans parallèle, ni cc, ni détournement', () => {
    expect(detectStrategies(SERIES)).toMatchObject({
      series: true,
      parallel: false,
      mixed: false,
      shortCircuit: false,
      shunt: false,
    });
  });

  it('dérivation pure (pile + 2 lampes) : parallèle sans paire en série', () => {
    const level = mkLevel({
      components: [
        { id: 'P', kind: 'battery', terms: ['pos', 'neg'] },
        { id: 'L1', kind: 'lamp', terms: ['a', 'b'] },
        { id: 'L2', kind: 'lamp', terms: ['a', 'b'] },
      ],
      links: [
        ['P.pos', 'L1.a'],
        ['P.pos', 'L2.a'],
        ['P.neg', 'L1.b'],
        ['P.neg', 'L2.b'],
      ],
    });
    expect(detectStrategies(level)).toMatchObject({ series: false, parallel: true, mixed: false });
  });

  it('série + parallèle dans le même circuit : mixte', () => {
    // P — I — (L1) — [L2 ∥ L3] — retour.
    const level = mkLevel({
      components: [
        { id: 'P', kind: 'battery', terms: ['pos', 'neg'] },
        { id: 'I', kind: 'switch', terms: ['a', 'b'] },
        { id: 'L1', kind: 'lamp', terms: ['a', 'b'] },
        { id: 'L2', kind: 'lamp', terms: ['a', 'b'] },
        { id: 'L3', kind: 'lamp', terms: ['a', 'b'] },
      ],
      links: [
        ['P.pos', 'I.a'],
        ['I.b', 'L1.a'],
        ['L1.b', 'L2.a'],
        ['L1.b', 'L3.a'],
        ['L2.b', 'P.neg'],
        ['L3.b', 'P.neg'],
      ],
    });
    expect(detectStrategies(level)).toMatchObject({ series: true, parallel: true, mixed: true });
  });

  it('détecte le court-circuit possible (clé en travers de la pile)', () => {
    const level = mkLevel({
      components: [
        { id: 'P', kind: 'battery', terms: ['pos', 'neg'] },
        { id: 'L1', kind: 'lamp', terms: ['a', 'b'] },
        { id: 'S', kind: 'switch', terms: ['a', 'b'] },
      ],
      links: [
        ['P.pos', 'L1.a'],
        ['P.pos', 'S.a'],
        ['L1.b', 'P.neg'],
        ['S.b', 'P.neg'],
      ],
    });
    // Clé ouverte : la lampe brille ; fermée : la pile débite ~12 A → cc.
    expect(detectStrategies(level).shortCircuit).toBe(true);
  });

  it('détecte le détournement (fermer une clé éteint une lampe qui brillait)', () => {
    // P — I — L1 — L2 — retour, et S en travers de L1 seulement.
    const level = mkLevel({
      components: [
        { id: 'P', kind: 'battery', terms: ['pos', 'neg'] },
        { id: 'I', kind: 'switch', terms: ['a', 'b'] },
        { id: 'L1', kind: 'lamp', terms: ['a', 'b'] },
        { id: 'L2', kind: 'lamp', terms: ['a', 'b'] },
        { id: 'S', kind: 'switch', terms: ['a', 'b'] },
      ],
      links: [
        ['P.pos', 'I.a'],
        ['I.b', 'L1.a'],
        ['S.a', 'L1.a'],
        ['L1.b', 'L2.a'],
        ['S.b', 'L1.b'],
        ['L2.b', 'P.neg'],
      ],
    });
    const s = detectStrategies(level);
    expect(s.shunt).toBe(true);
    expect(s.shortCircuit).toBe(false); // L2 limite le courant : pas de cc de pile
  });

  it('bonifie les stratégies dans le détail du score', () => {
    const level = mkLevel({
      ...SERIES,
      components: [
        ...SERIES.components,
        { id: 'S', kind: 'switch', terms: ['a', 'b'] },
      ],
      links: [...SERIES.links, ['S.a', 'L1.a'], ['S.b', 'L1.b']],
    });
    const b = complexityBreakdown(level);
    const strategies = b.parts.find((p) => p.key === 'strategies');
    expect(strategies).toBeDefined();
    expect(strategies!.detail).toContain('détournement');
    // série (5,5) + mixte série+parallèle (2,5) + commande sélective (3)
    // + détournement (13,5) + détournement subtil pile saine (21,5) = 46.
    expect(strategies!.value).toBeCloseTo(46, 10);
    expect(strategies!.detail).toContain('mixte');
    expect(strategies!.detail).toContain('subtil');
  });
});

const IDS = ['l1', 'l2', 'l3', 'l4', 'l5'];

describe('firstUnsolvedIndex', () => {
  it('renvoie 0 quand rien n’est réussi', () => {
    expect(firstUnsolvedIndex(IDS, [])).toBe(0);
  });
  it('désigne le premier non réussi', () => {
    expect(firstUnsolvedIndex(IDS, ['l1', 'l2'])).toBe(2);
  });
  it('ignore l’ordre d’acquisition', () => {
    expect(firstUnsolvedIndex(IDS, ['l4', 'l1', 'l2'])).toBe(2);
  });
  it('dépasse la fin quand tout est réussi', () => {
    expect(firstUnsolvedIndex(IDS, IDS)).toBe(IDS.length);
    expect(firstUnsolvedIndex([], [])).toBe(0);
  });
});

describe('isAccessible', () => {
  it('seul le premier niveau est jouable au départ', () => {
    expect(isAccessible(IDS, [], 0)).toBe(true);
    for (let i = 1; i < IDS.length; i++) expect(isAccessible(IDS, [], i)).toBe(false);
  });
  it('les niveaux réussis restent accessibles, plus le niveau « à jouer »', () => {
    const solved = ['l1', 'l2'];
    expect(isAccessible(IDS, solved, 0)).toBe(true);
    expect(isAccessible(IDS, solved, 1)).toBe(true);
    expect(isAccessible(IDS, solved, 2)).toBe(true); // premier non réussi
    expect(isAccessible(IDS, solved, 3)).toBe(false);
  });
  it('un réussi « plus tardif » reste accessible sans débloquer le trou d’après', () => {
    const solved = ['l1', 'l3'];
    expect(isAccessible(IDS, solved, 1)).toBe(true); // premier non réussi : à jouer
    expect(isAccessible(IDS, solved, 2)).toBe(true); // réussi, toujours rejouable
    expect(isAccessible(IDS, solved, 3)).toBe(false); // le trou (l4) reste verrouillé
    expect(isAccessible(IDS, solved, 4)).toBe(false);
  });
  it('tout est accessible une fois la campagne réussie', () => {
    for (let i = 0; i < IDS.length; i++) expect(isAccessible(IDS, IDS, i)).toBe(true);
  });
  it('les index hors campagne ne sont jamais accessibles', () => {
    expect(isAccessible(IDS, IDS, -1)).toBe(false);
    expect(isAccessible(IDS, IDS, IDS.length)).toBe(false);
  });
});
