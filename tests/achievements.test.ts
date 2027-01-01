import { describe, expect, it } from 'vitest';
import {
  ACHIEVEMENTS,
  ACHIEVEMENT_IDS,
  DIABLE_RANK,
  LAMP_FLIPS_GOAL,
  LUCKY_RANK,
  ROTATIONS_GOAL,
  SPAGHETTI_WIRES,
  SWITCH_FLIPS_GOAL,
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
  aidUsed: false,
  wireLength: 10,
  shortCurrent: false,
  fireCurrent: false,
  tutorialAll: false,
  collectionAll: false,
  lampFlips: 0,
  rotations: 0,
  switchFlips: 0,
  didacSceneFinished: false,
  didacSchemaFinished: false,
  ...over,
});

describe('accomplissements : catalogue', () => {
  it('les clés sont uniques et stables (persistées en clair)', () => {
    expect(new Set(ACHIEVEMENT_IDS).size).toBe(ACHIEVEMENT_IDS.length);
    expect(ACHIEVEMENT_IDS).toEqual([
      'rookie',
      'didac-scene',
      'didac-schema',
      'malin',
      'lucky',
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
      'daynight',
      'twister',
      'actionneur',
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

  it('Malin : demander de l’aide puis réussir — l’aide est un geste de jeu, pas une faute', () => {
    expect(evaluateAchievements(base({ solvedCurrent: true, aidUsed: true }), [])).toContain(
      'malin',
    );
    expect(evaluateAchievements(base({ solvedCurrent: true, aidUsed: false }), [])).not.toContain(
      'malin',
    );
    expect(evaluateAchievements(base({ solvedCurrent: false, aidUsed: true }), [])).not.toContain(
      'malin',
    );
  });

  it('Deux badges de didacticiel mené au bout (scène, schéma) — jamais après « Passer »', () => {
    expect(evaluateAchievements(base({ didacSceneFinished: true }), [])).toContain('didac-scene');
    expect(evaluateAchievements(base({ didacSceneFinished: false }), [])).not.toContain(
      'didac-scene',
    );
    expect(evaluateAchievements(base({ didacSceneFinished: true }), ['didac-scene'])).not.toContain(
      'didac-scene',
    );
    expect(evaluateAchievements(base({ didacSchemaFinished: true }), [])).toContain('didac-schema');
    expect(evaluateAchievements(base({ didacSchemaFinished: false }), [])).not.toContain(
      'didac-schema',
    );
    expect(
      evaluateAchievements(base({ didacSchemaFinished: true }), ['didac-schema']),
    ).not.toContain('didac-schema');
  });

  it('les paliers se déclenchent au rang atteint, pas réussi', () => {
    expect(evaluateAchievements(base({ rank: 49 }), [])).not.toContain('range-50');
    expect(evaluateAchievements(base({ rank: 50 }), [])).toContain('range-50');
    // Un bond par la grille franchit plusieurs paliers d'un coup.
    const fresh = evaluateAchievements(base({ rank: 788 }), []);
    expect(fresh).toEqual(
      expect.arrayContaining(['range-50', 'range-100', 'range-250', 'range-500', 'range-750']),
    );
  });

  it('Major de promo : la campagne entièrement terminée', () => {
    expect(evaluateAchievements(base({ solvedCount: 787 }), [])).not.toContain('major');
    expect(evaluateAchievements(base({ solvedCount: 788 }), [])).toContain('major');
    expect(evaluateAchievements(base({ solvedCount: 1, solvedTotal: 0 }), [])).not.toContain(
      'major',
    );
  });

  it('Archiviste et Magasinier sanctionnent la complétude', () => {
    expect(evaluateAchievements(base({ tutorialAll: true }), [])).toContain('archiviste');
    expect(evaluateAchievements(base({ collectionAll: true }), [])).toContain('magasinier');
    expect(
      evaluateAchievements(base({ tutorialAll: false, collectionAll: false }), []),
    ).not.toEqual(expect.arrayContaining(['archiviste', 'magasinier']));
  });

  it('Économe (0 fil) à la validation, Spaghetti (≥ 66) aussi', () => {
    expect(evaluateAchievements(base({ solvedCurrent: true, wireLength: 0 }), [])).toContain(
      'econome',
    );
    expect(evaluateAchievements(base({ solvedCurrent: true, wireLength: 1 }), [])).not.toContain(
      'econome',
    );
    expect(evaluateAchievements(base({ solvedCurrent: false, wireLength: 0 }), [])).not.toContain(
      'econome',
    );
    expect(
      evaluateAchievements(base({ solvedCurrent: true, wireLength: SPAGHETTI_WIRES }), []),
    ).toContain('spaghetti');
    expect(
      evaluateAchievements(base({ solvedCurrent: true, wireLength: SPAGHETTI_WIRES - 1 }), []),
    ).not.toContain('spaghetti');
  });

  it('Diabolique : court-circuit pile au rang 666', () => {
    expect(evaluateAchievements(base({ rank: DIABLE_RANK, shortCurrent: true }), [])).toContain(
      'diabolique',
    );
    expect(
      evaluateAchievements(base({ rank: DIABLE_RANK, shortCurrent: false }), []),
    ).not.toContain('diabolique');
    expect(
      evaluateAchievements(base({ rank: DIABLE_RANK - 1, shortCurrent: true }), []),
    ).not.toContain('diabolique');
    expect(DIABLE_RANK).toBe(666);
  });

  it('Infernal : le feu au 666 ; Pyromane : le feu partout ailleurs', () => {
    expect(evaluateAchievements(base({ rank: DIABLE_RANK, fireCurrent: true }), [])).toEqual(
      expect.arrayContaining(['infernal', 'pyromane']),
    );
    const elsewhere = evaluateAchievements(base({ rank: 12, fireCurrent: true }), []);
    expect(elsewhere).toContain('pyromane');
    expect(elsewhere).not.toContain('infernal');
    expect(evaluateAchievements(base({ rank: DIABLE_RANK, fireCurrent: false }), [])).not.toContain(
      'infernal',
    );
  });

  it('Radiateur : court-circuit avec un nid de fils (sans validation requise)', () => {
    expect(
      evaluateAchievements(base({ shortCurrent: true, wireLength: SPAGHETTI_WIRES }), []),
    ).toContain('radiateur');
    expect(
      evaluateAchievements(base({ shortCurrent: true, wireLength: SPAGHETTI_WIRES - 1 }), []),
    ).not.toContain('radiateur');
    expect(
      evaluateAchievements(base({ shortCurrent: false, wireLength: SPAGHETTI_WIRES }), []),
    ).not.toContain('radiateur');
  });

  it('Lucky : atteindre le niveau 13 (rang, pas réussite)', () => {
    expect(evaluateAchievements(base({ rank: LUCKY_RANK - 1 }), [])).not.toContain('lucky');
    expect(evaluateAchievements(base({ rank: LUCKY_RANK }), [])).toContain('lucky');
    expect(LUCKY_RANK).toBe(13);
  });

  it('Jour/nuit, Twister, Va-et-vient : compteurs cumulés, franchis au seuil', () => {
    expect(evaluateAchievements(base({ lampFlips: LAMP_FLIPS_GOAL - 1 }), [])).not.toContain(
      'daynight',
    );
    expect(evaluateAchievements(base({ lampFlips: LAMP_FLIPS_GOAL }), [])).toContain('daynight');
    expect(evaluateAchievements(base({ rotations: ROTATIONS_GOAL - 1 }), [])).not.toContain(
      'twister',
    );
    expect(evaluateAchievements(base({ rotations: ROTATIONS_GOAL }), [])).toContain('twister');
    expect(evaluateAchievements(base({ switchFlips: SWITCH_FLIPS_GOAL - 1 }), [])).not.toContain(
      'actionneur',
    );
    expect(evaluateAchievements(base({ switchFlips: SWITCH_FLIPS_GOAL }), [])).toContain(
      'actionneur',
    );
    expect([LAMP_FLIPS_GOAL, ROTATIONS_GOAL, SWITCH_FLIPS_GOAL]).toEqual([1000, 1000, 500]);
  });

  it('rien ne se déclenche deux fois, et l’ordre suit le catalogue', () => {
    const fresh = evaluateAchievements(
      base({ rank: 788, solvedCount: 788, tutorialAll: true, collectionAll: true }),
      ['range-50', 'rookie'],
    );
    expect(fresh).not.toEqual(expect.arrayContaining(['rookie', 'range-50']));
    const ordered = ACHIEVEMENT_IDS.filter((id) => fresh.includes(id));
    expect(fresh).toEqual(ordered);
  });
});

describe('accomplissements : sauvegarde', () => {
  it('normalizeEarned écarte les clés inconnues et classe dans l’ordre du catalogue', () => {
    expect(normalizeEarned(['pyromane', 'nimporte-quoi', 'rookie', 'rookie'])).toEqual([
      'rookie',
      'pyromane',
    ]);
    expect(normalizeEarned([])).toEqual([]);
  });

  it('normalizeEarned migre l’ancien badge unique vers celui du schéma', () => {
    expect(normalizeEarned(['didacticiel'])).toEqual(['didac-schema']);
    // Une sauvegarde qui avait l'ancien badge ne peut pas se retrouver avec les deux.
    expect(normalizeEarned(['didacticiel', 'didac-scene'])).toEqual([
      'didac-scene',
      'didac-schema',
    ]);
  });
});
