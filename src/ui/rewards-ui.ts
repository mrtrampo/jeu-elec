/**
 * Récompenses du niveau dans le HUD : quatre emplacements toujours visibles
 * dans le panneau de dessin (critères annoncés à l'avance, état vide neutre —
 * jamais rouge) et compteur global d'ampoules/badges acquis. La logique des
 * critères vit dans src/game/rewards.ts. Dépendances injectées une fois par
 * `initRewardsUi`.
 */
import { REWARD_NAMES, rewardCount, rewardSpecs } from '../game/rewards';
import type { LevelDef } from '../game/types';
import type { Progress } from '../state/persistence';

const $ = (id: string): HTMLElement => document.getElementById(id)!;

const rewardCounterN = $('reward-counter-n');
const rewardSlots = $('reward-slots');

// --- Dépendances injectées par initRewardsUi ---------------------------------
let progress: Progress;
let currentLevel: () => LevelDef;

export function renderRewardSlots(): void {
  const earned = progress.rewards[currentLevel().id] ?? {};
  rewardSlots.replaceChildren();
  for (const spec of rewardSpecs(currentLevel())) {
    const got = earned[spec.key] === true;
    const chip = document.createElement('span');
    chip.className = got ? 'reward-chip earned' : 'reward-chip';
    chip.title = got ? `Obtenu : ${REWARD_NAMES[spec.key]}.` : spec.criterion;
    chip.innerHTML =
      `<svg class="ic" aria-hidden="true"><use href="#ic-${spec.icon}" /></svg>` +
      `<span>${spec.label}</span>` +
      `<span class="reward-chip-state">${got ? 'obtenu' : 'à gagner'}</span>`;
    rewardSlots.appendChild(chip);
  }
}

export function updateRewardCounter(): void {
  rewardCounterN.textContent = String(rewardCount(Object.values(progress.rewards)));
}

/** Dépendances des récompenses du HUD, injectées une fois par main.ts. */
export interface RewardsUiDeps {
  progress: Progress;
  currentLevel: () => LevelDef;
}

/** Injecte les dépendances (une fois, au démarrage). */
export function initRewardsUi(deps: RewardsUiDeps): void {
  progress = deps.progress;
  currentLevel = deps.currentLevel;
}
