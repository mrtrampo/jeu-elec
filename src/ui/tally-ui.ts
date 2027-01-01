/**
 * Compteurs cumulés d'usure (défis Jour/nuit, Twister, Va-et-vient) :
 * comptage des bascules de lampes par diff d'état lumineux à chaque geste de
 * la boîte (une cascade en série compte ampoule par ampoule), incrément et
 * persistance des compteurs, tender le catalogue d'accomplissements.
 * Dépendances injectées une fois par `initTallyUi`.
 */
import type { AchievementContext } from '../game/achievements';
import type { LevelDef } from '../game/types';
import type { SimResult } from '../game/solver';
import { saveProgress } from '../state/persistence';
import type { Progress, Tally } from '../state/persistence';

// --- Dépendances injectées par initTallyUi -----------------------------------
let progress: Progress;
let checkAchievements: (
  extra?: Partial<AchievementContext>,
  when?: 'now' | 'hold',
) => string[];

/**
 * Compteurs cumulés (défis d'usure) : persistés, ils ne dépendent d'aucun
 * niveau. `lampFlips` compte chaque ampoule qui s'allume ou s'éteint (une
 * série éteinte d'un geste = autant d'extinctions), `rotations` chaque rotation
 * d'outil ou de symbole, `switchFlips` chaque activation d'interrupteur.
 * À chaque geste sur la boîte, `refresh()` compare l'état lumineux
 * avant/après ; les rafraîchissements (entrée de niveau, recommencer…) ne
 * font que reposer la référence, sans rien compter.
 */
let lampOnState: Record<string, boolean> = {};
let lampTallyWindow = false;

/** Un geste vient d'avoir lieu dans la boîte : la prochaine diff est comptée. */
export function openLampWindow(): void {
  lampTallyWindow = true;
}

export function tallyLampFlips(level: LevelDef, result: SimResult): void {
  const next: Record<string, boolean> = {};
  let flips = 0;
  for (const c of level.components) {
    if (c.kind !== 'lamp') continue;
    const on = (result.brightness[c.id] ?? 0) > 1e-4;
    if (lampTallyWindow && (lampOnState[c.id] ?? false) !== on) flips++;
    next[c.id] = on;
  }
  lampOnState = next;
  lampTallyWindow = false;
  if (flips) addTally('lampFlips', flips);
}

/** Incrémenter un compteur cumulé, le persister et tendre le catalogue
 *  d'accomplissements à la nouvelle valeur (fanfare seulement au franchissement). */
export function addTally(kind: keyof Tally, n: number): void {
  progress.tally[kind] += n;
  saveProgress(progress);
  checkAchievements({});
}

/** Dépendances des compteurs d'usure, injectées une fois par main.ts. */
export interface TallyUiDeps {
  progress: Progress;
  checkAchievements: (
    extra?: Partial<AchievementContext>,
    when?: 'now' | 'hold',
  ) => string[];
}

/** Injecte les dépendances (une fois, au démarrage). */
export function initTallyUi(deps: TallyUiDeps): void {
  progress = deps.progress;
  checkAchievements = deps.checkAchievements;
}
