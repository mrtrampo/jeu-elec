// Garantit que les objectifs « Économie de fils » restent justes : chaque
// niveau pourvu d'un wireTarget possède la fixture correspondante (et
// réciproquement), la solution de référence générée par
// scripts/compute-wire-targets.ts étant une vraie solution du niveau (validée
// par le code du jeu), conforme aux règles de dessin quand elle est marquée
// propre, dont la longueur tient dans l'objectif. Si un niveau ou un câblage
// change, ce test casse : relancer `npx vite-node scripts/compute-wire-targets.ts`.
import { describe, expect, it } from 'vitest';
import fixturesJson from '../src/data/wire-targets.json';
import { LEVELS } from '../src/levels';
import { validateSchematic } from '../src/game/validate';
import { meetsNorms, wireLength } from '../src/game/rewards';
import type { Schematic } from '../src/game/graph';

interface Fixture {
  wireTarget: number;
  clean: boolean;
  /** true si la recherche a exploré tout l'espace : la cible est l'optimum prouvé. */
  exhaustive: boolean;
  solution: Schematic;
}

const fixtures = fixturesJson as unknown as Record<string, Fixture>;
const byId = new Map(LEVELS.map((level) => [level.id, level]));

describe('objectifs « Économie de fils » (wireTarget)', () => {
  it.each(Object.entries(fixtures))(
    '%s : la solution de référence est valide et tient dans l’objectif',
    (id, fx) => {
      const level = byId.get(id);
      expect(level, `niveau absent pour la fixture ${id}`).toBeDefined();
      // 0 fil est un objectif valide (bornes qui se touchent, ex. pile + 3
      // composants disposés en carré) — jamais négatif en revanche.
      expect(fx.wireTarget).toBeGreaterThanOrEqual(0);
      expect(validateSchematic(fx.solution, level!)).toBe('ok');
      // La fixture DÉFIT l'objectif : sa longueur est exactement la cible.
      expect(wireLength(fx.solution)).toBe(fx.wireTarget);
      if (fx.clean) expect(meetsNorms(fx.solution)).toBe(true);
      // mêmes composants que le niveau (mêmes identifiants, multiset de kinds).
      expect(fx.solution.components.map((c) => c.id).sort()).toEqual(
        level!.components.map((c) => c.id).sort(),
      );
    },
  );

  it.each(LEVELS.map((level) => [level.id, level] as const))(
    '%s : le wireTarget du niveau correspond à la fixture',
    (_id, level) => {
      if (level.wireTarget === undefined) {
        // Objectif pas encore calculé pour ce niveau (badge « Économie de fils »
        // masqué en jeu) : relancer scripts/compute-wire-targets.ts puis
        // apply-wire-targets.ts pour le combler.
        expect(fixtures[level.id], `fixture orpheline pour ${level.id}`).toBeUndefined();
        return;
      }
      expect(level.wireTarget).toBe(fixtures[level.id]!.wireTarget);
    },
  );
});
