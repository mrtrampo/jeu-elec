/**
 * Fenêtre des niveaux : grille de cartes (état, récompenses) et histogramme
 * de complexité (vue alternative), navigation par clic sur une vignette.
 * La chaîne Échap globale et le reset complet restent dans main.ts.
 * Dépendances injectées une fois par `initLevelsUi`.
 */
import { LEVELS } from '../levels';
import { complexityBreakdown } from '../game/progression';
import type { RewardSpec } from '../game/rewards';
import type { LevelDef } from '../game/types';
import type { Progress } from '../state/persistence';

const $ = (id: string): HTMLElement => document.getElementById(id)!;

const LEVEL_IDS = LEVELS.map((l) => l.id);

// --- Dépendances injectées par initLevelsUi ----------------------------------
let progress: Progress;
let currentIndex: () => number;
let isUnlocked: (i: number) => boolean;
let setLevel: (next: number) => void;
let rewardSpecs: (level: LevelDef) => RewardSpec[];
let REWARD_NAMES: Record<RewardSpec['key'], string>;

const levelModal = $('level-modal');
const levelGrid = $('level-grid');
const levelsBtn = $('levels-btn') as HTMLButtonElement;

/** Une vignette par niveau : numéro, titre, état (réussi / à jouer / verrouillé)
 *  et récompenses (pleines = obtenues, estompées = restant à gagner). */
function renderLevelGrid(): void {
  const done = LEVEL_IDS.filter((id) => progress.solved.includes(id)).length;
  const sub =
    done === 0
      ? 'Aucun niveau réussi pour l’instant : tous se débloquent dans l’ordre, à toi de jouer !'
      : done === LEVELS.length
        ? 'Campagne terminée : bravo ! Rejoue les niveaux que tu veux.'
        : `${done} niveau${done > 1 ? 'x' : ''} réussi${done > 1 ? 's' : ''} sur ${LEVELS.length} — les niveaux se débloquent dans l’ordre.`;
  $('level-modal-progress').textContent = sub;

  levelGrid.replaceChildren();
  LEVELS.forEach((level, i) => {
    const got = progress.rewards[level.id] ?? {};
    const isSolved = progress.solved.includes(level.id);
    const locked = !isUnlocked(i);
    const state = isSolved ? 'réussi' : locked ? 'verrouillé' : i === currentIndex() ? 'en cours' : 'à jouer';

    const card = document.createElement('button');
    card.type = 'button';
    card.className = `level-card${isSolved ? ' solved' : ''}${locked ? ' locked' : ''}${i === currentIndex() ? ' current' : ''}`;
    card.disabled = locked;
    card.dataset['level'] = String(i);

    const top = document.createElement('span');
    top.className = 'lc-top';
    const num = document.createElement('span');
    num.className = 'lc-num';
    num.textContent = String(i + 1);
    const st = document.createElement('span');
    st.className = 'lc-state';
    const icon = isSolved ? 'check' : locked ? 'lock' : 'bolt';
    st.innerHTML = `<svg class="ic" aria-hidden="true"><use href="#ic-${icon}" /></svg>`;
    const stLabel = document.createElement('span');
    stLabel.textContent = state;
    st.appendChild(stLabel);
    top.append(num, st);

    const name = document.createElement('span');
    name.className = 'lc-title';
    name.textContent = level.title;

    const rewards = document.createElement('span');
    rewards.className = 'lc-rewards';
    for (const spec of rewardSpecs(level)) {
      const el = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
      el.setAttribute('class', `ic${got[spec.key] ? ' earned' : ''}`);
      el.setAttribute('viewBox', '0 0 24 24');
      el.setAttribute('aria-hidden', 'true');
      const use = document.createElementNS('http://www.w3.org/2000/svg', 'use');
      use.setAttribute('href', `#ic-${spec.icon}`);
      el.appendChild(use);
      const tip = document.createElementNS('http://www.w3.org/2000/svg', 'title');
      tip.textContent = `${REWARD_NAMES[spec.key]} — ${got[spec.key] ? 'obtenu' : 'à gagner'}`;
      el.appendChild(tip);
      rewards.appendChild(el);
    }

    card.append(top, name, rewards);
    card.title = locked
      ? `Termine le niveau ${i} pour débloquer « ${level.title} ».`
      : `Aller au niveau ${i + 1} — ${state}`;
    card.setAttribute('aria-label', `Niveau ${i + 1} : ${level.title} (${state})`);
    card.addEventListener('click', () => {
      // D'abord fermer : l'auto-ouverture du tutoriel (niveau pourvoyeur)
      // prendrait le focus, que closeLevelModal() lui reprendrait ensuite.
      closeLevelModal();
      setLevel(i);
    });
    levelGrid.appendChild(card);
  });
}

function openLevelModal(): void {
  renderLevelGrid();
  setLevelView(false); // la fenêtre s'ouvre toujours en vue « cartes »
  levelModal.classList.add('open');
  levelModal.setAttribute('aria-hidden', 'false');
  ($('level-modal-close') as HTMLButtonElement).focus();
}

function closeLevelModal(): void {
  if (!levelModal.classList.contains('open')) return;
  levelModal.classList.remove('open');
  levelModal.setAttribute('aria-hidden', 'true');
  levelsBtn.focus();
}

const levelHist = $('level-hist');
const viewCardsBtn = $('level-view-cards') as HTMLButtonElement;
const viewHistBtn = $('level-view-hist') as HTMLButtonElement;
let histVisible = false;

/** Bascule entre la grille de cartes et l'histogramme de complexité. */
function setLevelView(hist: boolean): void {
  histVisible = hist;
  levelGrid.hidden = hist;
  levelHist.hidden = !hist;
  const note = document.querySelector<HTMLElement>('[data-hist-note]');
  if (note) note.hidden = !hist;
  viewCardsBtn.classList.toggle('active', !hist);
  viewHistBtn.classList.toggle('active', hist);
  viewCardsBtn.setAttribute('aria-pressed', String(!hist));
  viewHistBtn.setAttribute('aria-pressed', String(hist));
  if (hist) renderHistogram();
}

/**
 * Barres empilées de complexité de tous les niveaux (formule partagée
 * `complexityBreakdown`) : la hauteur montre la difficulté structurelle,
 * CHAQUE SEGMENT de la barre est une composante du score (lampes,
 * interrupteurs, branches, stratégies, fil, indices) et son survol affiche
 * le détail du calcul. La couleur d'état (réussi, en cours, verrouillé)
 * reste lisible par un liseré au sommet de la barre. Un clic sur une barre
 * débloquée joue le niveau.
 */
/** Les niveaux sont fixes pendant une session : un breakdown (2ⁿ simulations
 * par niveau) n'est calculé qu'une fois, memoïsés par index dans LEVELS. */
const breakdownCache = new Map<number, ReturnType<typeof complexityBreakdown>>();
const breakdownOf = (i: number): ReturnType<typeof complexityBreakdown> => {
  let b = breakdownCache.get(i);
  if (!b) {
    b = complexityBreakdown(LEVELS[i]!);
    breakdownCache.set(i, b);
  }
  return b;
};

function renderHistogram(): void {
  const breakdowns = LEVELS.map((_, i) => breakdownOf(i));
  const max = Math.max(...breakdowns.map((b) => b.total), 1);
  levelHist.replaceChildren();
  LEVELS.forEach((level, i) => {
    const b = breakdowns[i]!;
    const locked = !isUnlocked(i);
    const col = document.createElement('button');
    col.type = 'button';
    col.className = `hist-col${progress.solved.includes(level.id) ? ' solved' : ''}${
      i === currentIndex() ? ' current' : ''
    }${locked ? ' locked' : ''}`;
    col.disabled = locked;
    const value = b.total;
    col.title = locked
      ? `Niveau ${i + 1} — ${level.title} (verrouillé)`
      : `Niveau ${i + 1} — ${level.title} — complexité ${value}. Survolez les couleurs du détail, cliquez pour y jouer.`;
    col.setAttribute('aria-label', `Niveau ${i + 1} : ${level.title}, complexité ${value}`);
    const bar = document.createElement('span');
    bar.className = 'hist-bar';
    // Plancher à 6 % pour que les tout premiers niveaux restent cliquables.
    bar.style.height = `${Math.max(6, (value / max) * 100)}%`;
    for (const p of b.parts) {
      const seg = document.createElement('span');
      seg.className = `hist-seg k-${p.key}`;
      seg.style.flex = `${p.value} 1 0px`;
      seg.title = `${p.label} — ${p.detail}`;
      bar.appendChild(seg);
    }
    const num = document.createElement('span');
    num.className = 'hist-num';
    num.textContent = String(i + 1);
    col.append(bar, num);
    col.addEventListener('click', () => {
      setLevel(i);
      closeLevelModal();
    });
    levelHist.appendChild(col);
  });
}

/** Rafraîchit la vue visible de la fenêtre des niveaux (après reset ou déverrouillage). */
function refreshLevelViews(): void {
  renderLevelGrid();
  if (histVisible) renderHistogram();
}

/** Dépendances de la fenêtre des niveaux, injectées une fois par main.ts. */
export interface LevelsUiDeps {
  progress: Progress;
  currentIndex: () => number;
  isUnlocked: (i: number) => boolean;
  setLevel: (next: number) => void;
  rewardSpecs: (level: LevelDef) => RewardSpec[];
  rewardNames: Record<RewardSpec['key'], string>;
}

/** Injecte les dépendances et arme la fenêtre (une fois, au démarrage). */
export function initLevelsUi(deps: LevelsUiDeps): void {
  progress = deps.progress;
  currentIndex = deps.currentIndex;
  isUnlocked = deps.isUnlocked;
  setLevel = deps.setLevel;
  rewardSpecs = deps.rewardSpecs;
  REWARD_NAMES = deps.rewardNames;
  levelModal.addEventListener('click', (e) => {
    if (e.target === levelModal) closeLevelModal();
  });
  $('level-modal-close').addEventListener('click', closeLevelModal);
  // Le focus reste dans la fenêtre ouverte (tabulation circulaire simple).
  levelModal.addEventListener('keydown', (e) => {
    if (e.key !== 'Tab' || !levelModal.classList.contains('open')) return;
    const focusables = levelModal.querySelectorAll<HTMLElement>('button:not(:disabled)');
    if (focusables.length === 0) return;
    const first = focusables[0]!;
    const last = focusables[focusables.length - 1]!;
    const active = document.activeElement;
    if (!levelModal.contains(active)) {
      e.preventDefault();
      first.focus();
    } else if (e.shiftKey && active === first) {
      e.preventDefault();
      last.focus();
    } else if (!e.shiftKey && active === last) {
      e.preventDefault();
      first.focus();
    }
  });
  viewCardsBtn.addEventListener('click', () => setLevelView(false));
  viewHistBtn.addEventListener('click', () => setLevelView(true));
}

/** La fenêtre des niveaux est-elle ouverte ? */
export function levelModalOpen(): boolean {
  return levelModal.classList.contains('open');
}

export { closeLevelModal, openLevelModal, refreshLevelViews };
