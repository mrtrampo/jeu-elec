import { describe, expect, it } from 'vitest';
import { LEVELS } from '../src/levels';
import { levelToNetGraph, sameTopology } from '../src/game/graph';
import { simulate } from '../src/game/solver';
import { initialSimState } from '../src/game/types';
import type { LevelDef } from '../src/game/types';
import { UnionFind } from '../src/game/unionfind';

/**
 * Validation de la COLLECTION de niveaux : cohérence électrique (connexion,
 * simulation sans krach ni court-circuit de pile inattendu), contraintes de
 * placement 3D et unicité des solutions (pas deux niveaux identiques).
 */

/** Un niveau autorise le court-circuit de pile quand il le déclare (mécanique pédagogique « le danger »). */
const mayShort = (level: LevelDef): boolean => level.mayShortCircuit === true;

function inventory(level: LevelDef): string {
  let b = 0;
  let s = 0;
  let l = 0;
  for (const c of level.components) {
    if (c.kind === 'battery') b++;
    else if (c.kind === 'switch') s++;
    else l++;
  }
  return `${b}b${s}s${l}l`;
}

/** Toutes les combinaisons d'interrupteurs (ampoules toutes vissées). */
function allSwitchStates(level: LevelDef): Array<Record<string, boolean>> {
  const ids = level.components.filter((c) => c.kind === 'switch').map((c) => c.id);
  const out: Array<Record<string, boolean>> = [];
  for (let mask = 0; mask < 1 << ids.length; mask++) {
    const closed: Record<string, boolean> = {};
    ids.forEach((id, i) => {
      closed[id] = (mask & (1 << i)) !== 0;
    });
    out.push(closed);
  }
  return out;
}

describe('collection de niveaux', () => {
  it('les ids sont l1..l788 dans l’ordre', () => {
    expect(LEVELS).toHaveLength(788);
    LEVELS.forEach((l, i) => expect(l.id).toBe(`l${i + 1}`));
  });

  it.each(LEVELS.map((l) => [l.id, l] as const))(
    '%s : circuit connexe, bornes toutes reliées',
    (_id, level) => {
      const linked = new Set<string>();
      for (const [a, b] of level.links) {
        linked.add(a);
        linked.add(b);
      }
      // chaque borne est reliée au moins une fois (pas de borne qui pendouille)
      for (const c of level.components) {
        for (const t of c.terms) expect(linked.has(`${c.id}.${t}`), `${c.id}.${t}`).toBe(true);
      }
      // graphe (composants = arêtes) en un seul morceau : toute lampe atteignable
      const g = levelToNetGraph(level);
      const uf = new UnionFind();
      for (let n = 0; n < g.nodeCount; n++) uf.add(`n${n}`);
      for (const e of g.edges) uf.union(`n${e.u}`, `n${e.v}`);
      const roots = new Set<string>();
      for (let n = 0; n < g.nodeCount; n++) roots.add(uf.find(`n${n}`));
      expect(roots.size).toBe(1);
    },
  );

  it.each(LEVELS.map((l) => [l.id, l] as const))(
    '%s : simulation stable dans tous les états',
    (_id, level) => {
      const lamps = level.components.filter((c) => c.kind === 'lamp').map((c) => c.id);
      const switches = level.components.filter((c) => c.kind === 'switch').map((c) => c.id);
      const allowShort = mayShort(level);
      let sawShort = false;
      let sawLit = false;

      // état initial (conforme au fichier) : jamais de court-circuit de pile
      const init = simulate(level, initialSimState(level));
      expect(init.shortCircuit, 'court-circuit de pile à l’état initial').toBe(false);

      for (const closed of allSwitchStates(level)) {
        const state = { closed, present: Object.fromEntries(lamps.map((id) => [id, true])) };
        const res = simulate(level, state);
        expect(Number.isFinite(res.batteryCurrent)).toBe(true);
        for (const id of lamps) {
          expect(Number.isFinite(res.currents[id] ?? 0)).toBe(true);
          if ((res.currents[id] ?? 0) !== 0) sawLit = true;
        }
        if (res.shortCircuit) {
          sawShort = true;
          expect(allowShort, 'court-circuit de pile non pédagogique').toBe(true);
        }
      }
      // au moins un état où une lampe brille (sinon le niveau est injouable)
      expect(sawLit, 'aucun état avec une lampe allumée').toBe(true);
      // niveaux « danger » : le court-circuit doit être déclenchable
      if (allowShort)
        expect(sawShort, 'le court-circuit didactique ne se déclenche jamais').toBe(true);
      // au moins un interrupteur ou une lampe (jamais la pile seule)
      expect(switches.length + lamps.length).toBeGreaterThanOrEqual(1);
    },
  );

  it.each(LEVELS.map((l) => [l.id, l] as const))(
    '%s : respecte les places du plateau 3D',
    (_id, level) => {
      const s = level.components.filter((c) => c.kind === 'switch').length;
      const l = level.components.filter((c) => c.kind === 'lamp').length;
      expect(s, 'rangée des interrupteurs').toBeLessThanOrEqual(3);
      expect(l, 'rangée des lampes').toBeLessThanOrEqual(4);
      expect(level.components.length, 'composants sur le plateau').toBeLessThanOrEqual(8);
      // chaque lampe a un libellé (étiquette 3D)
      for (const c of level.components) if (c.kind === 'lamp') expect(c.label).toBeTruthy();
    },
  );

  it('deux niveaux ne partagent jamais inventaire + topologie identiques', () => {
    const graphs = LEVELS.map((l) => levelToNetGraph(l));
    for (let i = 0; i < LEVELS.length; i++) {
      for (let j = i + 1; j < LEVELS.length; j++) {
        if (inventory(LEVELS[i]!) !== inventory(LEVELS[j]!)) continue;
        expect(
          sameTopology(graphs[i]!, graphs[j]!),
          `${LEVELS[i]!.id} et ${LEVELS[j]!.id} sont le même circuit`,
        ).toBe(false);
      }
    }
  });
});

/**
 * Clin d'œil du diable : le rang 666 de la campagne est calibré (drapeau
 * `diable` + poids de score + clé de départage du tri canonique) pour être un
 * niveau court-circuitable — l'accomplissement « Diabolique » (déclencher un
 * court-circuit au niveau 666) et son jumeau « Infernal » en dépendent.
 */
describe('clin d’œil du diable (rang 666)', () => {
  const diable = LEVELS[665]!;

  it('le niveau 666 est exactement celui marqué « diable »', () => {
    expect(diable.id).toBe('l666');
    expect(diable.diable).toBe(true);
    expect(LEVELS.filter((l) => l.diable).length).toBe(1);
  });

  it('le niveau 666 peut court-circuiter la pile (certains interrupteurs fermés)', () => {
    const switches = diable.components.filter((c) => c.kind === 'switch').map((c) => c.id);
    const lamps = diable.components.filter((c) => c.kind === 'lamp').map((c) => c.id);
    let shortable = false;
    for (let m = 0; m < 1 << (switches.length + lamps.length); m++) {
      const closed: Record<string, boolean> = {};
      const present: Record<string, boolean> = {};
      switches.forEach((id, i) => {
        closed[id] = ((m >> i) & 1) === 1;
      });
      lamps.forEach((id, i) => {
        present[id] = ((m >> (switches.length + i)) & 1) === 1;
      });
      if (simulate(diable, { closed, present }).shortCircuit) {
        shortable = true;
        break;
      }
    }
    expect(shortable, 'aucun état ne court-circuite la pile du niveau 666').toBe(true);
  });
});
