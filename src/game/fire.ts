// ---------------------------------------------------------------------------
// Jauge d'incendie de la pile — logique pure, testée sans DOM.
//
// Pédagogie : un court-circuit de pile n'est pas qu'un chiffre dans un
// avertisseur, c'est un départ de feu (la pile et l'interrupteur chauffent).
// Tant que le court-circuit dure, la jauge descend ; si elle arrive à zéro,
// le circuit **prend feu** : l'incendie est un état bloquant, seule issue
// « Recommencer le niveau » (ou changer de niveau). Couper le court-circuit
// avant la fin laisse la jauge remonter — la pile refroidit.
//
// L'état vit dans main.ts (le temps y est piloté par requestAnimationFrame) ;
// ce module ne fait qu'avancer l'horloge, sans DOM ni Three.js.
// ---------------------------------------------------------------------------

/** Durée totale de la jauge, court-circuit permanent (s). Assez long pour
 *  réagir, assez court pour que le danger reste concret. */
export const FIRE_GAUGE_SECONDS = 12;

/** Vitesse de remontée quand le court-circuit est coupé (× la vitesse de
 *  descente) : refroidir prend le même temps que surchauffer. */
export const FIRE_COOLDOWN_RATIO = 1;

export interface BurnState {
  /** Secondes restantes avant l'incendie (0 quand le circuit brûle). */
  timeLeft: number;
  /** État absorbant : le feu est pris, rien ne l'éteint sauf rejouer. */
  burning: boolean;
}

export function initialBurn(): BurnState {
  return { timeLeft: FIRE_GAUGE_SECONDS, burning: false };
}

/** Le feu a-t-il pris (le jeu doit se mettre en état bloquant) ? */
export const isBurning = (s: BurnState): boolean => s.burning;

/** Le circuit chauffe-t-il encore (jauge entamée à remonter) ? */
export const isHeating = (s: BurnState): boolean => !s.burning && s.timeLeft < FIRE_GAUGE_SECONDS;

/** Fraction de jauge consumée, 0..1 (plein = 0, incendie = 1). */
export function burnRatio(s: BurnState): number {
  return s.burning ? 1 : 1 - s.timeLeft / FIRE_GAUGE_SECONDS;
}

export interface BurnStep {
  state: BurnState;
  /** Passé à true le pas de temps où le feu prend (pour la fanfare inverse). */
  ignited: boolean;
}

/**
 * Avance l'horloge de `dt` secondes : court-circuit → la jauge descend ;
 * coupé → elle remonte (refroidissement) ; à zéro → `burning` devient vrai
 * et ne redeviendra plus jamais faux (état absorbant).
 */
export function stepBurn(s: BurnState, shortCircuit: boolean, dt: number): BurnStep {
  const d = Math.max(0, dt);
  if (s.burning) return { state: s, ignited: false };
  const raw = shortCircuit
    ? s.timeLeft - d
    : Math.min(FIRE_GAUGE_SECONDS, s.timeLeft + d * FIRE_COOLDOWN_RATIO);
  if (raw <= 0) return { state: { timeLeft: 0, burning: true }, ignited: true };
  return { state: { timeLeft: raw, burning: false }, ignited: false };
}
