import { describe, expect, it } from 'vitest';
import {
  ACHIEVEMENTS,
  ACHIEVEMENT_IDS,
  DIABLE_RANK,
  SPAGHETTI_WIRES,
  evaluateAchievements,
  normalizeEarned,
  type AchievementContext,
} from '../src/game/achievements';

/** Instantané « neutre » : rien de neuf en cours, aucun accomplissement dû. */
const base = (over: Partial<AchievementContext> = {}): AchievementContext => ({
  rank: 5,
  solvedCount: 0,
  solvedTotal: 788,
  solvedCurrent: false,
  wireLength: 10,
  shortCurrent: false,
  fireCurrent: false,
  tutorialAll: false,
  collectionAll: false,
  ...over,
});

describe('accomplissements : catalogue', () => {
  it('les clés sont uniques et stables (persistées en clair)', () => {
    expect(new Set(ACHIEVEMENT_IDS).size).toBe(ACHIEVEMENT_IDS.length);
    expect(ACHIEVEMENT_IDS).toEqual([
      'rookie',
      'range-50',
      'range-100',
      'range-250',
      'range-500',
      'range-750',
      'major',
      'archiviste',
      'magasinier',
      'econome',
      'spaghetti',
      'diabolique',
      'infernal',
      'radiateur',
      'pyromane',
    ]);
  });

  it('chaque définition a un nom, un critère et une icône', () => {
    for (const a of ACHIEVEMENTS) {
      expect(a.name.length, a.id).toBeGreaterThan(0);
      expect(a.desc.length, a.id).toBeGreaterThan(0);
      expect(a.icon, a.id).toMatch(/^[a-z-]+$/);
    }
  });
});

describe('accomplissements : déblocage', () => {
  it('Rookie à la première réussite, et une seule fois', () => {
    expect(evaluateAchievements(base({ solvedCount: 1 }), [])).toContain('rookie');
    expect(evaluateAchievements(base({ solvedCount: 1 }), ['rookie'])).not.toContain('rookie');
    expect(evaluateAchievements(base({ solvedCount: 0 }), [])).not.toContain('rookie');
  });

  it('les paliers se déclenchent au rang atteint, pas réussi', () => {
    expect(evaluateAchievements(base({ rank: 49 }), [])).not.toContain('range-50');
    expect(evaluateAchievements(base({ rank: 50 }), [])).toContain('range-50');
    // Un bond par la grille franchit plusieurs paliers d'un coup.
    const fresh = evaluateAchievements(base({ rank: 788 }), []);
    expect(fresh).toEqual(expect.arrayContaining(['range-50', 'range-100', 'range-250', 'range-500', 'range-750']));
  });

  it('Major de promo : la campagne entièrement terminée', () => {
    expect(evaluateAchievements(base({ solvedCount: 787 }), [])).not.toContain('major');
    expect(evaluateAchievements(base({ solvedCount: 788 }), [])).toContain('major');
    expect(evaluateAchievements(base({ solvedCount: 1, solvedTotal: 0 }), [])).not.toContain('major');
  });

  it('Archiviste et Magasinier sanctionnent la complétude', () => {
    expect(evaluateAchievements(base({ tutorialAll: true }), [])).toContain('archiviste');
    expect(evaluateAchievements(base({ collectionAll: true }), [])).toContain('magasinier');
    expect(evaluateAchievements(base({ tutorialAll: false, collectionAll: false }), [])).not.toEqual(
      expect.arrayContaining(['archiviste', 'magasinier']),
    );
  });

  it('Économe (0 fil) à la validation, Spaghetti (≥ 66) aussi', () => {
    expect(evaluateAchievements(base({ solvedCurrent: true, wireLength: 0 }), [])).toContain('econome');
    expect(evaluateAchievements(base({ solvedCurrent: true, wireLength: 1 }), [])).not.toContain('econome');
    expect(evaluateAchievements(base({ solvedCurrent: false, wireLength: 0 }), [])).not.toContain('econome');
    expect(
      evaluateAchievements(base({ solvedCurrent: true, wireLength: SPAGHETTI_WIRES }), []),
    ).toContain('spaghetti');
    expect(
      evaluateAchievements(base({ solvedCurrent: true, wireLength: SPAGHETTI_WIRES - 1 }), []),
    ).not.toContain('spaghetti');
  });

  it('Diabolique : court-circuit pile au rang 666', () => {
    expect(evaluateAchievements(base({ rank: DIABLE_RANK, shortCurrent: true }), [])).toContain('diabolique');
    expect(evaluateAchievements(base({ rank: DIABLE_RANK, shortCurrent: false }), [])).not.toContain('diabolique');
    expect(evaluateAchievements(base({ rank: DIABLE_RANK - 1, shortCurrent: true }), [])).not.toContain('diabolique');
    expect(DIABLE_RANK).toBe(666);
  });

  it('Infernal : le feu au 666 ; Pyromane : le feu partout ailleurs', () => {
    expect(evaluateAchievements(base({ rank: DIABLE_RANK, fireCurrent: true }), [])).toEqual(
      expect.arrayContaining(['infernal', 'pyromane']),
    );
    const elsewhere = evaluateAchievements(base({ rank: 12, fireCurrent: true }), []);
    expect(elsewhere).toContain('pyromane');
    expect(elsewhere).not.toContain('infernal');
    expect(evaluateAchievements(base({ rank: DIABLE_RANK, fireCurrent: false }), [])).not.toContain('infernal');
  });

  it('Radiateur : court-circuit avec un nid de fils (sans validation requise)', () => {
    expect(evaluateAchievements(base({ shortCurrent: true, wireLength: SPAGHETTI_WIRES }), [])).toContain(
      'radiateur',
    );
    expect(evaluateAchievements(base({ shortCurrent: true, wireLength: SPAGHETTI_WIRES - 1 }), [])).not.toContain(
      'radiateur',
    );
    expect(evaluateAchievements(base({ shortCurrent: false, wireLength: SPAGHETTI_WIRES }), [])).not.toContain(
      'radiateur',
    );
  });

  it('rien ne se déclenche deux fois, et l’ordre suit le catalogue', () => {
    const fresh = evaluateAchievements(base({ rank: 788, solvedCount: 788, tutorialAll: true, collectionAll: true }), [
      'range-50',
      'rookie',
    ]);
    expect(fresh).not.toEqual(expect.arrayContaining(['rookie', 'range-50']));
    const ordered = ACHIEVEMENT_IDS.filter((id) => fresh.includes(id));
    expect(fresh).toEqual(ordered);
  });
});

describe('accomplissements : sauvegarde', () => {
  it('normalizeEarned écarte les clés inconnues et classe dans l’ordre du catalogue', () => {
    expect(normalizeEarned(['pyromane', 'nimporte-quoi', 'rookie', 'rookie'])).toEqual(['rookie', 'pyromane']);
    expect(normalizeEarned([])).toEqual([]);
  });
});
