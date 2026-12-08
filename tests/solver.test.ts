import { describe, expect, it } from 'vitest';
import { simulate } from '../src/game/solver';
import { initialSimState } from '../src/game/types';
import type { ComponentDef, LevelDef, SimState } from '../src/game/types';

const comp = (id: string, kind: ComponentDef['kind']): ComponentDef => ({
  id,
  kind,
  terms: kind === 'battery' ? ['pos', 'neg'] : ['a', 'b'],
});

const level = (components: ComponentDef[], links: string[][]): LevelDef => ({
  id: 'test',
  title: 'test',
  prompt: '',
  components,
  links,
  hints: [],
});

const state = (overrides: Partial<SimState> = {}, components: ComponentDef[] = []): SimState => {
  const base = initialSimState(level(components, []));
  return { closed: { ...base.closed, ...overrides.closed }, present: { ...base.present, ...overrides.present } };
};

describe('solveur MNA', () => {
  it('boucle simple : le courant nominal traverse la lampe', () => {
    const l = level([comp('B1', 'battery'), comp('L1', 'lamp')], [
      ['B1.pos', 'L1.a'],
      ['L1.b', 'B1.neg'],
    ]);
    const r = simulate(l, state({}, l.components));
    expect(r.currents['L1']).toBeCloseTo(0.1, 5);
    expect(r.brightness['L1']).toBeCloseTo(1, 5);
    expect(r.shortCircuit).toBe(false);
  });

  it('interrupteur ouvert : courant nul', () => {
    const l = level([comp('B1', 'battery'), comp('S1', 'switch'), comp('L1', 'lamp')], [
      ['B1.pos', 'S1.a'],
      ['S1.b', 'L1.a'],
      ['L1.b', 'B1.neg'],
    ]);
    const ouverte = simulate(l, state({ closed: { S1: false } }, l.components));
    expect(ouverte.currents['L1']).toBeCloseTo(0, 8);
    expect(ouverte.brightness['L1']).toBe(0);
    const fermee = simulate(l, state({ closed: { S1: true } }, l.components));
    expect(fermee.currents['L1']).toBeCloseTo(0.1, 4);
  });

  it('deux lampes en série : courant moitié, luminosité quart', () => {
    const l = level([comp('B1', 'battery'), comp('LA', 'lamp'), comp('LB', 'lamp')], [
      ['B1.pos', 'LA.a'],
      ['LA.b', 'LB.a'],
      ['LB.b', 'B1.neg'],
    ]);
    const r = simulate(l, state({}, l.components));
    expect(r.currents['LA']).toBeCloseTo(0.05, 5);
    expect(r.currents['LB']).toBeCloseTo(0.05, 5);
    expect(r.brightness['LA']).toBeCloseTo(0.25, 4);
  });

  it('dérivation : chaque lampe brille à fond ; en dévisser une laisse l’autre', () => {
    const l = level([comp('B1', 'battery'), comp('LA', 'lamp'), comp('LB', 'lamp')], [
      ['B1.pos', 'LA.a'],
      ['B1.pos', 'LB.a'],
      ['LA.b', 'B1.neg'],
      ['LB.b', 'B1.neg'],
    ]);
    const r = simulate(l, state({}, l.components));
    expect(r.brightness['LA']).toBeCloseTo(1, 5);
    expect(r.brightness['LB']).toBeCloseTo(1, 5);
    const retiree = simulate(l, state({ present: { LA: false } }, l.components));
    expect(retiree.brightness['LA']).toBe(0);
    expect(retiree.brightness['LB']).toBeCloseTo(1, 5);
    expect(retiree.shortCircuit).toBe(false);
  });

  it('ampoule dévissée : circuit coupé, pas de court-circuit', () => {
    const l = level([comp('B1', 'battery'), comp('L1', 'lamp')], [
      ['B1.pos', 'L1.a'],
      ['L1.b', 'B1.neg'],
    ]);
    const r = simulate(l, state({ present: { L1: false } }, l.components));
    expect(r.currents['L1']).toBe(0);
    expect(r.shortCircuit).toBe(false);
  });

  it('court-circuit : fil direct aux bornes de la pile', () => {
    const l = level([comp('B1', 'battery'), comp('L1', 'lamp')], [
      ['B1.pos', 'L1.a'],
      ['L1.b', 'B1.neg'],
      ['B1.pos', 'B1.neg'],
    ]);
    const r = simulate(l, state({}, l.components));
    expect(r.shortCircuit).toBe(true);
  });

  it('court-circuit avec interrupteur : seulement quand il est fermé', () => {
    const l = level([comp('B1', 'battery'), comp('S1', 'switch'), comp('L1', 'lamp')], [
      ['B1.pos', 'L1.a'],
      ['L1.b', 'B1.neg'],
      ['B1.pos', 'S1.a'],
      ['S1.b', 'B1.neg'],
    ]);
    const ouverte = simulate(l, state({ closed: { S1: false } }, l.components));
    expect(ouverte.shortCircuit).toBe(false);
    expect(ouverte.brightness['L1']).toBeCloseTo(1, 4);
    const fermee = simulate(l, state({ closed: { S1: true } }, l.components));
    expect(fermee.shortCircuit).toBe(true);
  });

  it('niveaux du jeu : le câblage-réponse produit le comportement annoncé', async () => {
    const { LEVELS } = await import('../src/levels');
    for (const l of LEVELS) {
      const s = initialSimState(l);
      const etatInitial = simulate(l, s);
      // l'état initial ne met jamais la pile en court-circuit (certains niveaux
      // démarrent avec un interrupteur fermé — cf. la leçon sur le danger).
      expect(etatInitial.shortCircuit, l.id).toBe(false);
      const fermeTout = simulate(l, {
        ...s,
        closed: Object.fromEntries(l.components.filter((c) => c.kind === 'switch').map((c) => [c.id, true])),
      });
      const lamps = l.components.filter((c) => c.kind === 'lamp');
      if (['l1', 'l2', 'l3', 'l4'].includes(l.id)) {
        // trio pédagogique : fermé = tout allumé, ouvert = rien ne passe
        expect(etatInitial.batteryCurrent ?? 0, l.id).toBeLessThan(0.001);
        for (const lamp of lamps) {
          expect(fermeTout.brightness[lamp.id] ?? 0, `${l.id}/${lamp.id}`).toBeGreaterThan(0.2);
        }
      } else {
        // niveaux avancés : pas d'interrupteur, court-circuits commandés, tandems
        // faibles… on exige seulement une simulation saine et de la lumière quelque part.
        expect(Number.isFinite(fermeTout.batteryCurrent), l.id).toBe(true);
        const anyLit = lamps.some((lamp) => (fermeTout.brightness[lamp.id] ?? 0) > 0.01);
        const shortDidactique = fermeTout.shortCircuit && l.id === 'l34';
        expect(anyLit || shortDidactique, `${l.id} : aucune lampe allumée, contacts fermés`).toBe(true);
      }
    }
  });
});
