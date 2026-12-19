import { describe, expect, it } from 'vitest';
import {
  FIRE_COOLDOWN_RATIO,
  FIRE_GAUGE_SECONDS,
  burnRatio,
  initialBurn,
  isHeating,
  isBurning,
  stepBurn,
} from '../src/game/fire';

/**
 * Jauge d'incendie de la pile (logique pure de fire.ts) : le court-circuit
 * fait descendre la jauge, le refroidissement la fait remonter, et l'incendie
 * est un état absorbant — rien ne l'éteint sauf rejouer le niveau.
 */

const after = (short: boolean, seconds: number, from = initialBurn()) => {
  // petite horloge pas à pas : 10 Hz simulés, sans dépendre de rAF.
  const step = 0.1;
  let s = from;
  for (let t = 0; t < seconds - 1e-9; t += step) s = stepBurn(s, short, step).state;
  return s;
};

describe('jauge d’incendie', () => {
  it('démarre pleine et froide', () => {
    const s = initialBurn();
    expect(s.burning).toBe(false);
    expect(s.timeLeft).toBe(FIRE_GAUGE_SECONDS);
    expect(burnRatio(s)).toBeCloseTo(0);
    expect(isHeating(s)).toBe(false);
    expect(isBurning(s)).toBe(false);
  });

  it('descend pendant le court-circuit, à vitesse constante', () => {
    const s = after(true, 4);
    expect(s.timeLeft).toBeCloseTo(FIRE_GAUGE_SECONDS - 4, 5);
    expect(s.burning).toBe(false);
    expect(isHeating(s)).toBe(true);
    expect(burnRatio(s)).toBeCloseTo(4 / FIRE_GAUGE_SECONDS, 5);
  });

  it('remonte quand le court-circuit est coupé (refroidissement symétrique)', () => {
    let s = after(true, 5);
    s = after(false, 3, s);
    expect(s.timeLeft).toBeCloseTo(FIRE_GAUGE_SECONDS - 5 + 3 * FIRE_COOLDOWN_RATIO, 5);
    expect(s.burning).toBe(false);
  });

  it('ne remonte jamais au-dessus de la pleine jauge', () => {
    const s = after(false, 60);
    expect(s.timeLeft).toBe(FIRE_GAUGE_SECONDS);
    expect(isHeating(s)).toBe(false);
  });

  it('prend feu quand la jauge atteint zéro, et signale l’allumage', () => {
    let s = initialBurn();
    let ignitedCount = 0;
    for (let i = 0; i < 3000; i++) {
      const step = stepBurn(s, true, 0.1);
      s = step.state;
      if (step.ignited) ignitedCount++;
    }
    expect(s.burning).toBe(true);
    expect(s.timeLeft).toBe(0);
    expect(ignitedCount, 'l’état absorbant ne doit s’allumer qu’une fois').toBe(1);
    expect(burnRatio(s)).toBe(1);
    expect(isBurning(s)).toBe(true);
  });

  it('l’incendie est éternel : plus rien ne l’éteint', () => {
    let s = initialBurn();
    // 121 pas de 0,1 s : la jauge vide (les erreurs d’arrondi flottant font
    // qu’il faut parfois un tout petit pas de plus pour toucher zéro).
    for (let i = 0; i < FIRE_GAUGE_SECONDS * 10 + 1; i++) s = stepBurn(s, true, 0.1).state;
    expect(s.burning).toBe(true);
    for (let i = 0; i < 500; i++) {
      const step = stepBurn(s, false, 0.1);
      expect(step.ignited).toBe(false);
      s = step.state;
    }
    expect(s.burning).toBe(true);
    expect(s.timeLeft).toBe(0);
  });

  it('un pas de temps négatif ou nul ne change rien', () => {
    const s = initialBurn();
    expect(stepBurn(s, true, 0).state).toEqual(s);
    expect(stepBurn(s, true, -3).state).toEqual(s);
  });
});
