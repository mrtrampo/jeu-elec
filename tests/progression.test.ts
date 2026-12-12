import { describe, expect, it } from 'vitest';
import { firstUnsolvedIndex, isAccessible, levelComplexity } from '../src/game/progression';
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
    // 2 lampes (6) + 1 interrupteur (6) + 0 branche + 4 fils (2) + 1 indice (2).
    const level = { ...SERIES, wireTarget: 4, hints: [{ text: 'x' }] };
    expect(levelComplexity(level)).toBeCloseTo(16, 10);
  });
  it('compte une branche parallèle excédentaire (+8)', () => {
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
    // 2 lampes (6) + 0 interrupteur + 1 branche (8).
    expect(levelComplexity(level)).toBeCloseTo(14, 10);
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
