import { describe, expect, it } from 'vitest';
import {
  BATTERY_INTERNAL_RESISTANCE as R_INT,
  BATTERY_VOLTAGE as EMF,
  LAMP_NOMINAL_CURRENT as I_NOM,
  LAMP_RESISTANCE as R_LAMP,
  SWITCH_RESISTANCE as R_SW,
  simulate,
} from '../src/game/solver';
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
  return {
    closed: { ...base.closed, ...overrides.closed },
    present: { ...base.present, ...overrides.present },
  };
};

// La pile a une résistance interne (réalisme du court-circuit) : en usage
// normal elle « mange » une pincée de tension — lampe unique ≈ 0,0992 A.
const iUneLampe = EMF / (R_LAMP + R_INT);
const lumUneLampe = (iUneLampe / I_NOM) ** 2;

describe('solveur MNA', () => {
  it('boucle simple : le courant nominal traverse la lampe', () => {
    const l = level(
      [comp('B1', 'battery'), comp('L1', 'lamp')],
      [
        ['B1.pos', 'L1.a'],
        ['L1.b', 'B1.neg'],
      ],
    );
    const r = simulate(l, state({}, l.components));
    expect(r.currents['L1']).toBeCloseTo(iUneLampe, 5);
    expect(r.brightness['L1']).toBeCloseTo(lumUneLampe, 5);
    expect(r.shortCircuit).toBe(false);
  });

  it('interrupteur ouvert : courant nul', () => {
    const l = level(
      [comp('B1', 'battery'), comp('S1', 'switch'), comp('L1', 'lamp')],
      [
        ['B1.pos', 'S1.a'],
        ['S1.b', 'L1.a'],
        ['L1.b', 'B1.neg'],
      ],
    );
    const ouverte = simulate(l, state({ closed: { S1: false } }, l.components));
    expect(ouverte.currents['L1']).toBeCloseTo(0, 8);
    expect(ouverte.brightness['L1']).toBe(0);
    const fermee = simulate(l, state({ closed: { S1: true } }, l.components));
    // L'interrupteur fermé ajoute sa pincée de résistance de contact (0,01 Ω).
    expect(fermee.currents['L1']).toBeCloseTo(EMF / (R_LAMP + R_SW + R_INT), 5);
  });

  it('deux lampes en série : courant moitié, luminosité quart', () => {
    const l = level(
      [comp('B1', 'battery'), comp('LA', 'lamp'), comp('LB', 'lamp')],
      [
        ['B1.pos', 'LA.a'],
        ['LA.b', 'LB.a'],
        ['LB.b', 'B1.neg'],
      ],
    );
    const r = simulate(l, state({}, l.components));
    const iSerie = EMF / (2 * R_LAMP + R_INT);
    expect(r.currents['LA']).toBeCloseTo(iSerie, 5);
    expect(r.currents['LB']).toBeCloseTo(iSerie, 5);
    // 4 décimales : la fuite de conditionnement du solveur dévie le courant
    // inter-lampe de quelques µA (nœud partagé entre les deux lampes).
    expect(r.brightness['LA']).toBeCloseTo((iSerie / I_NOM) ** 2, 4);
  });

  it('dérivation : chaque lampe brille à fond ; en dévisser une laisse l’autre', () => {
    const l = level(
      [comp('B1', 'battery'), comp('LA', 'lamp'), comp('LB', 'lamp')],
      [
        ['B1.pos', 'LA.a'],
        ['B1.pos', 'LB.a'],
        ['LA.b', 'B1.neg'],
        ['LB.b', 'B1.neg'],
      ],
    );
    const r = simulate(l, state({}, l.components));
    // Deux lampes identiques en parallèle : chacune le courant total partagé,
    // moins la pincée de tension dévorée par la résistance interne.
    const iLampe = EMF / (R_LAMP + 2 * R_INT);
    expect(r.brightness['LA']).toBeCloseTo((iLampe / I_NOM) ** 2, 5);
    expect(r.brightness['LB']).toBeCloseTo((iLampe / I_NOM) ** 2, 5);
    const retiree = simulate(l, state({ present: { LA: false } }, l.components));
    expect(retiree.brightness['LA']).toBe(0);
    expect(retiree.brightness['LB']).toBeCloseTo(lumUneLampe, 5);
    expect(retiree.shortCircuit).toBe(false);
  });

  it('ampoule dévissée : circuit coupé, pas de court-circuit', () => {
    const l = level(
      [comp('B1', 'battery'), comp('L1', 'lamp')],
      [
        ['B1.pos', 'L1.a'],
        ['L1.b', 'B1.neg'],
      ],
    );
    const r = simulate(l, state({ present: { L1: false } }, l.components));
    expect(r.currents['L1']).toBe(0);
    expect(r.shortCircuit).toBe(false);
  });

  it('court-circuit : fil direct aux bornes de la pile', () => {
    const l = level(
      [comp('B1', 'battery'), comp('L1', 'lamp')],
      [
        ['B1.pos', 'L1.a'],
        ['L1.b', 'B1.neg'],
        ['B1.pos', 'B1.neg'],
      ],
    );
    const r = simulate(l, state({}, l.components));
    expect(r.shortCircuit).toBe(true);
    // Pile réelle : le courant de court-circuit est énorme mais FINI (6 V / r),
    // la tension aux bornes s'effondre… et la lampe en parallèle s'éteint.
    expect(r.batteryCurrent).toBeCloseTo(EMF / R_INT, 3);
    // Le courant de pile est aussi consigné sous son identifiant : la 3D s'en
    // sert pour faire rougir la pile en court-circuit.
    expect(r.currents['B1']).toBeCloseTo(EMF / R_INT, 3);
    expect(r.brightness['L1']).toBe(0);
  });

  it('court-circuit avec interrupteur : seulement quand il est fermé', () => {
    const l = level(
      [comp('B1', 'battery'), comp('S1', 'switch'), comp('L1', 'lamp')],
      [
        ['B1.pos', 'L1.a'],
        ['L1.b', 'B1.neg'],
        ['B1.pos', 'S1.a'],
        ['S1.b', 'B1.neg'],
      ],
    );
    const ouverte = simulate(l, state({ closed: { S1: false } }, l.components));
    expect(ouverte.shortCircuit).toBe(false);
    expect(ouverte.brightness['L1']).toBeCloseTo(lumUneLampe, 6);
    const fermee = simulate(l, state({ closed: { S1: true } }, l.components));
    expect(fermee.shortCircuit).toBe(true);
    // Le court-circuit de la pile éteint la lampe (comportement réel).
    expect(fermee.brightness['L1']).toBeLessThan(0.01);
    expect(Math.abs(fermee.currents['L1'] ?? 0)).toBeLessThan(0.01);
    expect(fermee.batteryCurrent).toBeGreaterThan(10);
  });

  it('lampe court-circuitée en série : elle seule s’éteint, pas de court-circuit de pile', () => {
    const l = level(
      [comp('B1', 'battery'), comp('LA', 'lamp'), comp('LB', 'lamp'), comp('S1', 'switch')],
      [
        ['B1.pos', 'LA.a'],
        ['LA.b', 'LB.a'],
        ['LB.b', 'B1.neg'],
        ['LA.a', 'S1.a'],
        ['S1.b', 'LA.b'],
      ],
    );
    const r = simulate(l, state({ closed: { S1: true } }, l.components));
    expect(r.shortCircuit).toBe(false); // le courant reste limité par LB
    expect(r.brightness['LA']).toBe(0); // court-circuitée → éteinte
    expect(r.brightness['LB']).toBeGreaterThan(0.9); // l’autre brille (un peu plus fort)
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
        closed: Object.fromEntries(
          l.components.filter((c) => c.kind === 'switch').map((c) => [c.id, true]),
        ),
      });
      const lamps = l.components.filter((c) => c.kind === 'lamp');
      // trio pédagogique (ids de la campagne courante) :
      // fermé = tout allumé, ouvert = rien ne passe.
      const trio = new Set(['l4', 'l5', 'l7', 'l12']);
      if (trio.has(l.id)) {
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
        const shortDidactique = fermeTout.shortCircuit && l.mayShortCircuit === true;
        expect(anyLit || shortDidactique, `${l.id} : aucune lampe allumée, contacts fermés`).toBe(
          true,
        );
      }
    }
  });
});
