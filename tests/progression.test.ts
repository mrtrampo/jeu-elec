import { describe, expect, it } from 'vitest';
import { firstUnsolvedIndex, isAccessible } from '../src/game/progression';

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
