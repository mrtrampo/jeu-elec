/**
 * Filet en cours de partie (docs/prise-en-main.md § 5, logique pure :
 * src/game/filet.ts). Trois dispositifs, jamais pendant le script d'ouverture :
 *  - **veille d'inactivité** (10 premiers rangs) : à 20 s sans geste, halo
 *    muet sur la prochaine action utile ; à 45 s de plus, toast d'amorce ;
 *  - **fenêtre « bloqué »** à la 3ᵉ occurrence d'erreurs du niveau : elle
 *    montre la sortie (focus du didacticiel sur « Indices » ou « Tout
 *    effacer »), c'est l'élève qui appuie — le jeu ne clique jamais pour lui ;
 *  - **visite guidée** sur impasse (4 échecs de suite ou 2 min de plan vide) :
 *    remise à zéro du plan, boîte ouverte et premier fil en pointillés.
 * Le tick d'horloge (1 s) ne fait que consulter ces états ; toute fenêtre
 * ouverte, l'écran des primes ou l'incendie tiennent le filet coite.
 *
 * Orchestration UI de la veille — horloges, fenêtres, halos sur les boutons
 * (« le filet ne clique jamais à la place du joueur »). Vit ici, hors de
 * main.ts ; les dépendances (progression, plan, scène, callbacks du jeu) sont
 * injectées une fois par `initFiletUi`.
 */
import type { Board } from '../game/board';
import {
  IDLE_TARGET_MS,
  IDLE_TOAST_MS,
  IDLE_TOAST_TEXT,
  idleTarget,
  idleWatchEnabled,
  wantsImpasseVisit,
  wantsStuckModal,
} from '../game/filet';
import type { Point } from '../game/graph';
import type { Scene3D } from '../game/scene3d';
import type { LevelDef } from '../game/types';
import { saveProgress } from '../state/persistence';
import type { Progress } from '../state/persistence';
import { coachResolveTarget, coachTargetElement } from './coach-ui';

const $ = (id: string): HTMLElement => document.getElementById(id)!;

const coachEl = $('coach');
const hintBtn = $('hint-btn') as HTMLButtonElement;

// --- Dépendances injectées par initFiletUi -----------------------------------
let progress: Progress;
let board: Board;
let getScene: () => Scene3D | null;
let currentLevel: () => LevelDef;
let currentLevelIndex: () => number;
let isSolved: () => boolean;
let isBurning: () => boolean;
let openingRunning: () => boolean;
/** true quand une fenêtre ou un calque HORS filet occupe l'écran. */
let screenBusyOthers: () => boolean;
let planIsEmpty: () => boolean;
let setStatus: (text: string, cls: 'ok' | 'warn' | '') => void;
let closeIntervention: () => void;
let wireTargets: () => Promise<
  Record<string, { solution: { wires: Array<{ a: Point; b: Point }> } }>
>;
let markAidUsed: () => void;
let schemaCollapse: { setCollapsed: (v: boolean) => void };

const filetModal = $('filet-modal');
const filetHintAction = $('filet-hint-action') as HTMLButtonElement;
const filetClearAction = $('filet-clear-action') as HTMLButtonElement;
const filetAloneAction = $('filet-alone-action') as HTMLButtonElement;
const filetOptout = $('filet-optout') as HTMLInputElement;
const impasseModal = $('impasse-modal');
const impasseYes = $('impasse-yes') as HTMLButtonElement;
const impasseNo = $('impasse-no') as HTMLButtonElement;

/** Horloge d'activité : n'importe quel geste la remet à zéro. */
let lastGestureTs = Date.now();
/** Toast des 45 s déjà dit dans la période d'inactivité courante. */
let idleToastShown = false;
/** Instant (0 = plan plein) depuis lequel le plan ne bouge pas, vide. */
let planEmptySinceTs = 0;
/** Échecs consécutifs (la validation « bon schéma » remet à zéro). */
let failStreak = 0;
/** Élément surligné par le filet, et à quel titre (le coach garde le sien). */
let filetFocusEl: Element | null = null;
let filetFocusKind: 'idle' | 'choice' | null = null;
/** Occurrence « fenêtre » ou « visite » tombée pendant une autre fenêtre : à resservir. */
let stuckPending = false;
let impassePending = false;
/** Visite guidée en cours : le fil fantôme survit aux validations intermédiaires. */
let filetGuideOn = false;

/**
 * Halo façon coach posé (ou retiré) par le filet. Le coach a son propre
 * élément surligné : si c'est le même, on ne lui retire jamais sa cible —
 * deux propriétaires, une seule classe CSS.
 */
function filetHighlight(el: Element | null, kind: 'idle' | 'choice' = 'idle'): void {
  if (el instanceof HTMLElement && el.hidden) el = null;
  // Un panneau replié ne doit jamais planquer une cible du filet : le halo
  // pointe une porte, pas un fantôme (même règle que coachResolveTarget —
  // « Indices » et « Tout effacer » logent dans le panneau de dessin).
  if (el?.closest?.('#schema-panel.collapsed') && el.id !== 'schema-toggle')
    schemaCollapse.setCollapsed(false);
  if (filetFocusEl === el) {
    if (el) filetFocusKind = kind;
    return;
  }
  if (filetFocusEl && filetFocusEl !== coachTargetElement())
    filetFocusEl.classList.remove('coach-target');
  filetFocusEl = el;
  filetFocusKind = el ? kind : null;
  if (el) el.classList.add('coach-target');
}

/** Tout geste du joueur : l'horloge repart, les halos muets se rangent. */
function filetGesture(): void {
  lastGestureTs = Date.now();
  idleToastShown = false;
  filetHighlight(null);
}
/** Fenêtre « Tu sembles bloqué » (3ᵉ occurrence) — jamais deux fois par niveau. */
function offerStuck(): void {
  if (filetModal.classList.contains('open') || impasseModal.classList.contains('open')) return;
  if (screenBusy()) {
    stuckPending = true; // la carte conseil ou une prime a la main : on repassera
    return;
  }
  stuckPending = false;
  const id = currentLevel().id;
  if (!progress.help.modalSeen.includes(id)) progress.help.modalSeen.push(id);
  saveProgress(progress);
  closeIntervention(); // la carte conseil rend la place à la fenêtre
  filetOptout.checked = false;
  // Les indices sont épuisés ? ne rien promettre d'inexistant.
  filetHintAction.hidden = hintBtn.hidden;
  filetModal.classList.add('open');
  filetModal.setAttribute('aria-hidden', 'false');
}

function closeStuck(silent = false): void {
  if (!filetModal.classList.contains('open')) return;
  filetModal.classList.remove('open');
  filetModal.setAttribute('aria-hidden', 'true');
  // Cochée à la fermeture — une seule, peu importe laquelle — la question ne
  // se reposera plus jamais, dans aucun niveau (seul le reset complet la
  // ramène ; « Indices » et « Tout effacer » restent disponibles en clair).
  if (!silent && filetOptout.checked) {
    progress.help.off = true;
    saveProgress(progress);
  }
}

/** Proposition de visite guidée (impasse) — jamais deux fois par niveau. */
function offerImpasse(): void {
  if (filetModal.classList.contains('open') || impasseModal.classList.contains('open')) return;
  if (screenBusy()) {
    impassePending = true;
    return;
  }
  impassePending = false;
  const id = currentLevel().id;
  if (!progress.help.impasseSeen.includes(id)) progress.help.impasseSeen.push(id);
  saveProgress(progress);
  closeIntervention();
  impasseModal.classList.add('open');
  impasseModal.setAttribute('aria-hidden', 'false');
}

function closeImpasse(): void {
  if (!impasseModal.classList.contains('open')) return;
  impasseModal.classList.remove('open');
  impasseModal.setAttribute('aria-hidden', 'true');
}

/**
 * La visite guidée acceptée : le plan se range (la copie faux ne survit pas),
 * la boîte s'ouvre sur son câblage et la première ficelle de la solution
 * s'inscrit en pointillés dorés — l'élève rebâtit, le jeu ne dessine rien à
 * sa place. `filetGuideOn` tient le fantôme vivant malgré les validations
 * intermédiaires (normalement il ne survit qu'à l'état « boucle à fermer »).
 */
function runGuidedVisit(): void {
  const level = currentLevel();
  delete progress.schemas[level.id];
  saveProgress(progress);
  board.load(null);
  board.showSuggestedWire(null);
  markAidUsed(); // une boîte ouverte est l'aide suprême : « Sans aide » s'envole
  filetGuideOn = true;
  // La boîte s'ouvre vraiment : deux tours de vis, le couvercle sort du
  // champ, et seulement alors les fils se tracent sous les yeux.
  void getScene()?.removeCover();
  getScene()?.revealWires(
    level.links.map(([a, b]) => [a, b] as [string, string]),
    1500,
    undefined,
    1600,
    level.components,
  );
  setStatus('La boîte est ouverte : reproduis sur le plan les fils qui brillent, un par un.', '');
  void wireTargets().then((all) => {
    const first = all[level.id]?.solution.wires[0];
    if (!first || isSolved() || currentLevel().id !== level.id) return;
    board.showSuggestedWire([first.a, first.b]);
  });
}

/**
 * Occurrence d'erreur (§ 3 et § 5 comptent la même chose : un état d'erreur
 * qui vient de se manifester). Le compteur vit dans progress : un
 * « Recommencer » ne remet pas les compteurs à zéro.
 */
function filetOccurrence(): void {
  const id = currentLevel().id;
  const count = (progress.help.errs[id] ?? 0) + 1;
  progress.help.errs[id] = count;
  failStreak++;
  saveProgress(progress);
  if (
    wantsImpasseVisit({
      fails: failStreak,
      emptyMs: 0,
      seen: progress.help.impasseSeen.includes(id),
    })
  ) {
    offerImpasse(); // l'impasse est une sortie plus franche que la fenêtre : prioritaire
    return;
  }
  if (
    wantsStuckModal({
      count,
      modalSeen: progress.help.modalSeen.includes(id),
      off: progress.help.off,
    })
  ) {
    offerStuck();
  }
}

/** Tick d'horloge du filet : veille d'inactivité et plan vide de 2 minutes. */
function filetTick(): void {
  if (openingRunning() || isSolved() || isBurning()) return;
  if (screenBusy()) return;
  const id = currentLevel().id;
  // Les propositions tenues en attente ne se resservent pas à l'aveugle :
  // la condition doit toujours être vraie à la reprise de l'écran calme.
  if (
    stuckPending &&
    wantsStuckModal({
      count: progress.help.errs[id] ?? 0,
      modalSeen: progress.help.modalSeen.includes(id),
      off: progress.help.off,
    })
  ) {
    offerStuck();
    return;
  }
  if (
    impassePending &&
    wantsImpasseVisit({
      fails: failStreak,
      emptyMs: 0,
      seen: progress.help.impasseSeen.includes(id),
    })
  ) {
    offerImpasse();
    return;
  }
  const now = Date.now();
  const empty = planIsEmpty();
  if (empty) {
    if (!planEmptySinceTs) planEmptySinceTs = now;
  } else {
    planEmptySinceTs = 0;
  }
  // Veille d'inactivité (10 premiers rangs) — muette, jamais bavarde : le
  // toast des 45 s ne promet que ce qu'il décrit (vider le plan pour
  // recommencer), donc seulement plan vide. Le coach en cours a déjà la
  // parole et la cible : le filet se tait derrière lui.
  if (idleWatchEnabled(currentLevelIndex()) && coachEl.hidden) {
    const idle = now - lastGestureTs;
    if (idle >= IDLE_TARGET_MS) {
      filetHighlight(coachResolveTarget(idleTarget(empty)));
      if (empty && idle >= IDLE_TOAST_MS && !idleToastShown) {
        idleToastShown = true;
        setStatus(IDLE_TOAST_TEXT, '');
        filetHighlight(coachResolveTarget('palette')); // la « flèche vers la réserve » : halo sur la réserve
      }
    } else if (filetFocusKind === 'idle') {
      filetHighlight(null);
    }
  }
  if (
    wantsImpasseVisit({
      fails: 0,
      emptyMs: planEmptySinceTs ? now - planEmptySinceTs : 0,
      seen: progress.help.impasseSeen.includes(currentLevel().id),
    })
  ) {
    offerImpasse();
  }
}

/** Remise au propre du filet à chaque niveau (les mémoires durées vivent dans progress). */
function filetLevelReset(): void {
  lastGestureTs = Date.now();
  idleToastShown = false;
  planEmptySinceTs = 0;
  failStreak = 0;
  stuckPending = false;
  impassePending = false;
  filetGuideOn = false;
  filetHighlight(null);
  closeStuck(true);
  closeImpasse();
}

/** Une fenêtre ou un calque occupe-t-il l'écran ? Le filet attend son tour. */
function screenBusy(): boolean {
  return (
    screenBusyOthers() ||
    filetModal.classList.contains('open') ||
    impasseModal.classList.contains('open')
  );
}

/** Dépendances du filet, injectées une fois par main.ts au démarrage. */
export interface FiletUiDeps {
  progress: Progress;
  board: Board;
  getScene: () => Scene3D | null;
  currentLevel: () => LevelDef;
  currentLevelIndex: () => number;
  isSolved: () => boolean;
  isBurning: () => boolean;
  openingRunning: () => boolean;
  screenBusyOthers: () => boolean;
  planIsEmpty: () => boolean;
  setStatus: (text: string, cls: 'ok' | 'warn' | '') => void;
  closeIntervention: () => void;
  wireTargets: () => Promise<
    Record<string, { solution: { wires: Array<{ a: Point; b: Point }> } }>
  >;
  markAidUsed: () => void;
  schemaCollapse: { setCollapsed: (v: boolean) => void };
}

/** Injecte les dépendances, arme les horloges et les écouteurs (une fois). */
export function initFiletUi(deps: FiletUiDeps): void {
  progress = deps.progress;
  board = deps.board;
  getScene = deps.getScene;
  currentLevel = deps.currentLevel;
  currentLevelIndex = deps.currentLevelIndex;
  isSolved = deps.isSolved;
  isBurning = deps.isBurning;
  openingRunning = deps.openingRunning;
  screenBusyOthers = deps.screenBusyOthers;
  planIsEmpty = deps.planIsEmpty;
  setStatus = deps.setStatus;
  closeIntervention = deps.closeIntervention;
  wireTargets = deps.wireTargets;
  markAidUsed = deps.markAidUsed;
  schemaCollapse = deps.schemaCollapse;
  document.addEventListener('pointerdown', filetGesture, true);
  document.addEventListener('keydown', filetGesture, true);
  document.addEventListener('wheel', filetGesture, { capture: true, passive: true });
  window.setInterval(filetTick, 1000);
  // Les deux fenêtres se ferment par leurs boutons, Échap ou clic sur le fond —
  // le jeu n'exécute jamais l'action promise à la place du joueur, il met le
  // focus du didacticiel (halo) sur le bouton choisi.
  filetHintAction.addEventListener('click', () => {
    closeStuck();
    filetHighlight(hintBtn, 'choice');
  });
  filetClearAction.addEventListener('click', () => {
    closeStuck();
    filetHighlight(document.querySelector('#tools-edit .tool-danger'), 'choice');
  });
  filetAloneAction.addEventListener('click', () => closeStuck());
  filetModal.addEventListener('click', (e) => {
    if (e.target === filetModal) closeStuck();
  });
  impasseYes.addEventListener('click', () => {
    closeImpasse();
    runGuidedVisit();
  });
  impasseNo.addEventListener('click', () => closeImpasse());
  impasseModal.addEventListener('click', (e) => {
    if (e.target === impasseModal) closeImpasse();
  });
}

/** Une validation « ok » clôt la série d'échecs et rend le fil de visite. */
export function filetValidationSucceeded(): void {
  failStreak = 0; // une copie juste clôt toute série d'échecs
  filetGuideOn = false;
}

/** Une visite guidée tient-elle le fil fantôme vivant ? */
export function filetGuideActive(): boolean {
  return filetGuideOn;
}

/** Échap : ferme la fenêtre du filet du dessus, si elle est ouverte. */
export function filetEscapeClose(): boolean {
  if (filetModal.classList.contains('open')) {
    closeStuck();
    return true;
  }
  if (impasseModal.classList.contains('open')) {
    closeImpasse();
    return true;
  }
  return false;
}

/** Statistiques d'horloge pour les hooks de test E2E. */
export function filetDebugStats(): { failStreak: number; idleMs: number; emptyMs: number } {
  const now = Date.now();
  return {
    failStreak,
    idleMs: now - lastGestureTs,
    emptyMs: planEmptySinceTs ? now - planEmptySinceTs : 0,
  };
}

/** Rembobine les horloges de veille et de plan vide (hooks E2E). */
export function filetRewind(ms: number): void {
  const d = Math.max(0, Math.floor(ms));
  lastGestureTs -= d;
  if (planEmptySinceTs) planEmptySinceTs -= d;
  filetTick();
}

export { filetLevelReset, filetOccurrence };
