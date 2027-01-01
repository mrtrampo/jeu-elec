/**
 * Accompagnement § 3 : carte-conseil quand l'élève bute en boucle (2ᵉ
 * occurrence du même type d'erreur), avec fiche du tutoriel et « fil jumeau »
 * (premier fil manquant de la solution de référence, si les pièces du joueur
 * sont posées sur les cases de la fixture). Charge aussi la fixture de
 * solutions à la demande (faisceau séparé) et le fil à suggérer pour le
 * bouton « Indices ». Dépendances injectées une fois par `initInterventionUi`.
 */
import { TUTORIAL_LINK_ICONS } from '../game/coach';
import type { Board } from '../game/board';
import { samePoint } from '../game/graph';
import type { Point } from '../game/graph';
import type { LevelDef } from '../game/types';
import { saveProgress } from '../state/persistence';
import type { Progress } from '../state/persistence';
import { TUTORIAL_PAGES } from '../tutorial/pages';
import { openTutorial } from './tutorial-ui';
import { renderCoach } from './coach-ui';

const $ = (id: string): HTMLElement => document.getElementById(id)!;

// Références DOM locales (instances uniques partagées avec main.ts).
const coachEl = $('coach');
const coachCardEl = $('coach-card');

/** États de validation affichés par la pastille et comptés par le conseil. */
export type CheckState = 'count' | 'dangling' | 'topology' | 'ok';

// --- Dépendances injectées par initInterventionUi ----------------------------
let progress: Progress;
let board: Board;
let currentLevel: () => LevelDef;
let checkStateNow: () => CheckState;
let markAidUsed: () => void;
let setStatus: (text: string, cls: 'ok' | 'warn' | '') => void;

const interventionSeen = new Map<string, number>();
let interventionOpen = false;
let interventionRestoreCoach = false;

/**
 * Solution de placement de chaque niveau (même fixture que les tests E2E) :
 * chargée à la demande seulement — un élève qui n'a jamais hésité ne la
 * télécharge pas (faisceau séparé).
 */
export type TwinSolution = {
  components: Array<{ kind: string; x: number; y: number; rot: number }>;
  wires: Array<{ a: Point; b: Point }>;
};
let wireTargetsP: Promise<Record<string, { solution: TwinSolution }>> | null = null;
export function wireTargets(): Promise<Record<string, { solution: TwinSolution }>> {
  if (!wireTargetsP) {
    wireTargetsP = import('../../tests/fixtures/wire-targets.json').then(
      (m) => (m as { default: Record<string, { solution: TwinSolution }> }).default,
    );
  }
  return wireTargetsP;
}

/**
 * Le fil à suggérer : le premier fil manquant de la solution de référence
 * (ou un fil précis par `index`, pour le bouton « Indices »). `null` si les
 * pièces du joueur ne sont pas posées sur les cases de la fixture — le fil de
 * référence ne voudrait alors rien dire — ou si la fixture n'a pas pu être
 * chargée : l'accompagnement retombe alors sur la simple fiche.
 */
export async function twinWire(index?: number): Promise<[Point, Point] | null> {
  try {
    const sol = (await wireTargets())[currentLevel().id]?.solution;
    if (!sol) return null;
    const mine = board.exportSchematic();
    const sig = (arr: TwinSolution['components']) =>
      arr
        .map((c) => `${c.kind}@${c.x},${c.y},${c.rot}`)
        .sort()
        .join('|');
    if (sig(mine.components) !== sig(sol.components)) return null;
    const covered = (w: { a: Point; b: Point }): boolean =>
      mine.wires.some(
        (m) =>
          (samePoint(m.a, w.a) && samePoint(m.b, w.b)) ||
          (samePoint(m.a, w.b) && samePoint(m.b, w.a)),
      );
    const pointed = index === undefined ? undefined : sol.wires[index];
    const missing = pointed && !covered(pointed) ? pointed : sol.wires.find((w) => !covered(w));
    return missing ? [{ ...missing.a }, { ...missing.b }] : null;
  } catch {
    return null;
  }
}

export function intervention(kind: CheckState): void {
  const page = TUTORIAL_LINK_ICONS[kind];
  if (!page) return;
  const key = `${currentLevel().id}:${kind}`;
  const n = (interventionSeen.get(key) ?? 0) + 1;
  interventionSeen.set(key, n);
  if (n < 2) return; // première fois : la puce et le toast suffisent
  // La carte est **réservée** dès ici, avant la moindre attente : le filet § 5,
  // consulté dans la même seconde, voit l'écran occupé et met sa fenêtre en
  // attente au lieu de s'empiler sur le conseil (jamais les deux ensemble).
  interventionOpen = true;
  void openIntervention(kind, page);
}

async function openIntervention(kind: CheckState, pageId: string): Promise<void> {
  const twin = kind === 'dangling' ? await twinWire() : null;
  if (checkStateNow() !== kind) {
    interventionOpen = false; // l'élève a avancé pendant ce temps : place libre
    return;
  }
  const page = TUTORIAL_PAGES.find((p) => p.id === pageId);
  const texts: Partial<Record<CheckState, string>> = {
    dangling: 'Ton schéma ne forme encore aucune boucle fermée : une borne attend un fil.',
    topology: 'Le courant ne circule pas encore comme dans la boîte : compare les cheminements.',
  };
  coachCardEl.replaceChildren();
  const dismiss = document.createElement('button');
  dismiss.type = 'button';
  dismiss.id = 'coach-card-dismiss';
  dismiss.className = 'coach-card-dismiss';
  dismiss.setAttribute('aria-label', 'Fermer ce conseil');
  dismiss.textContent = '×';
  coachCardEl.appendChild(dismiss);
  const intro = document.createElement('p');
  intro.className = 'coach-card-text';
  intro.textContent = texts[kind] ?? 'Pas encore ça — regarde le détail ci-dessous.';
  coachCardEl.appendChild(intro);
  if (page) {
    const p = document.createElement('p');
    p.className = 'coach-card-page';
    p.innerHTML = 'La fiche <span class="coach-card-page-title"></span> explique ce geste :';
    p.querySelector('span')!.textContent = `« ${page.notion} »`;
    coachCardEl.appendChild(p);
  }
  const acts = document.createElement('div');
  acts.id = 'coach-card-actions'; // id stable malgré le replaceChildren
  acts.className = 'coach-card-actions';
  if (page) {
    const act = document.createElement('button');
    act.type = 'button';
    act.className = 'coach-card-action coach-card-page';
    act.innerHTML = '<svg class="ic" aria-hidden="true"><use href="#ic-book" /></svg>';
    const label = document.createElement('span');
    label.textContent = `Ouvrir la fiche « ${page.notion} »`;
    act.appendChild(label);
    act.addEventListener('click', () => {
      closeIntervention();
      // Un élève qui réclame de l'aide mérite qu'on la lui donne : la fiche
      // s'ouvre même si son niveau pourvoyeur n'est pas encore rencontré.
      if (!progress.tutorial.includes(page.id)) {
        progress.tutorial.push(page.id);
        saveProgress(progress);
      }
      openTutorial(page.id, false);
    });
    acts.appendChild(act);
  }
  if (twin) {
    const wire = document.createElement('button');
    wire.type = 'button';
    wire.className = 'coach-card-action coach-card-wire';
    wire.innerHTML = '<svg class="ic" aria-hidden="true"><use href="#ic-bolt" /></svg>';
    const label = document.createElement('span');
    label.textContent = 'Montre-moi un fil à poser';
    wire.appendChild(label);
    wire.addEventListener('click', () => {
      board.showSuggestedWire(twin);
      markAidUsed(); // un fil offert compte comme un indice
      closeIntervention();
      setStatus('Voici un fil à poser : relie les deux points en pointillés dorés.', 'ok');
    });
    acts.appendChild(wire);
  }
  coachCardEl.appendChild(acts);
  if (!interventionOpen) return; // libérée pendant l'attente : l'élève a avancé
  // La bannière du coach laisse la place au conseil, puis reprendra.
  interventionRestoreCoach = !coachEl.hidden;
  if (interventionRestoreCoach) coachEl.hidden = true;
  coachCardEl.hidden = false;
}

export function closeIntervention(): void {
  if (!interventionOpen) return;
  interventionOpen = false;
  coachCardEl.hidden = true;
  if (interventionRestoreCoach) renderCoach();
}

/** La carte-conseil est-elle ouverte (occupe l'écran pour le filet) ? */
export function interventionIsOpen(): boolean {
  return interventionOpen;
}

/** Changement de niveau : le compteur d'occurrences repart à zéro. */
export function resetInterventionSeen(): void {
  interventionSeen.clear();
}

/** Dépendances de l'accompagnement, injectées une fois par main.ts. */
export interface InterventionUiDeps {
  progress: Progress;
  board: Board;
  currentLevel: () => LevelDef;
  checkStateNow: () => CheckState;
  markAidUsed: () => void;
  setStatus: (text: string, cls: 'ok' | 'warn' | '') => void;
}

/** Injecte les dépendances et arme la carte (une fois, au démarrage). */
export function initInterventionUi(deps: InterventionUiDeps): void {
  progress = deps.progress;
  board = deps.board;
  currentLevel = deps.currentLevel;
  checkStateNow = deps.checkStateNow;
  markAidUsed = deps.markAidUsed;
  setStatus = deps.setStatus;
  // Le bouton × est recréé à chaque ouverture (replaceChildren) : c'est la
  // carte qui écoute, par délégation, sinon le clic viserait un bouton détaché.
  coachCardEl.addEventListener('click', (e) => {
    if ((e.target as HTMLElement).closest('#coach-card-dismiss')) closeIntervention();
  });
  window.addEventListener(
    'keydown',
    (e) => {
      if (e.key === 'Escape' && interventionOpen) {
        e.preventDefault();
        e.stopPropagation();
        closeIntervention();
      }
    },
    true,
  );
}
