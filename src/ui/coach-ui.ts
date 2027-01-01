/**
 * Didacticiel guidé : orchestration UI de la machine à étapes pure
 * (src/game/coach.ts). La bannière `#coach`, les gardes restrictives
 * (pointer/wheel/contextmenu/keydown), la résolution des cibles surlignées,
 * la ligne d'objectif, la trace dorée et les séquences du script d'ouverture
 * (« scène 3D » #08, « schéma » #10) comme de la fenêtre de résultat #16
 * vivent ici, hors de main.ts.
 *
 * Le module ne possède pas l'état du jeu : les dépendances (progression,
 * plan, niveau courant, callbacks du script d'ouverture et des
 * accomplissements, contrôleurs de pli des panneaux) sont injectées une
 * fois par `initCoachUi`, appelé par main.ts au démarrage, après construction
 * du board et des panneaux repliables.
 */
import type { AchievementContext } from '../game/achievements';
import type { Board, GoldTrace, Tool } from '../game/board';
import {
  Coach,
  coachSteps,
  resultCoachSteps,
  schemaCoachSteps,
  sceneCoachSteps,
} from '../game/coach';
import type { CoachEvent, CoachStep, CoachTarget } from '../game/coach';
import { openingActive, openingShowsGoal, sessionKindForStep } from '../game/opening';
import type { OpeningEvent } from '../game/opening';
import { saveProgress } from '../state/persistence';
import type { Progress } from '../state/persistence';
import type { LevelDef } from '../game/types';

const $ = (id: string): HTMLElement => document.getElementById(id)!;

// Références DOM locales : getElementById retourne l'instance unique, partagé
// avec main.ts.
const scenePane = $('scene');
const schemaPanel = $('schema-panel');
const resultPhoto = $('result-photo') as HTMLImageElement;
const resultViewToggle = $('result-view-toggle') as HTMLButtonElement;
const resultRewards = $('result-rewards');
const nextBtn = $('next-level-btn') as HTMLButtonElement;

// --- Dépendances injectées par initCoachUi -----------------------------------
let progress: Progress;
let board: Board;
// Machine legacy dès le chargement du module : le constructeur de Board
// déclenche onToolChange → coachFeed avant l'init (événement inerte : la
// première étape attend « click-part », un événement tool ne matche pas).
let coach = new Coach(coachSteps());
let currentLevel: () => LevelDef;
let isSolved: () => boolean;
let planIsEmpty: () => boolean;
let sessionActive: () => boolean;
let openingFeed: (ev: OpeningEvent) => void;
let checkAchievements: (extra?: Partial<AchievementContext>, when?: 'now' | 'hold') => string[];
let sceneToolsCollapse: { setCollapsed: (v: boolean) => void };
let schemaCollapse: { setCollapsed: (v: boolean) => void };

const coachEl = $('coach');
/** Séquence logée dans la bannière : historique (hors script), scène #08 ou schéma #10. */
let coachSeqKind: 'legacy' | 'scene' | 'schema' | 'result' = 'legacy';
/** #08 : ligne d'objectif laissée par « Passer », tenue jusqu'au geste attendu. */
let coachObjective: CoachStep | null = null;
/** #08 : la 3D se centre « panneau déployé » alors que le panneau reste effacé. */
let coachReservesPanel = false;
/** #12 : les badges de fin de didacticiel — chaque session (scène 3D, schéma)
 *  menée jusqu'à son dernier geste (jamais après « Passer ») décerne le sien.
 *  Flags de session : les accomplissements, eux, sont persistés dès le premier
 *  accord de `evaluateAchievements`. */
let didacSceneDone = false;
let didacSchemaDone = false;

/** Zone attendue par l'étape → élément à mettre en avant. Les cibles des
 *  cartes de récompenses (#16) sont dynamiques : résolues par
 *  `coachResolveTarget`, jamais figées dans cette table. */
const COACH_TARGETS: Partial<Record<Exclude<CoachTarget, null>, Element>> = {
  scene: scenePane,
  palette: $('tools-palette'),
  board: $('board'),
  edit: $('tools-edit'),
  reset: $('reset-view-btn'),
  backdrop: $('backdrop-select'),
  toggle: $('schema-toggle'),
  grip: $('panel-grip'),
  photo: resultPhoto,
  view: resultViewToggle,
  'hud-next': nextBtn,
};

/** L'élément à surligner pour une cible : table statique, ou première carte
 *  de récompense correspondante dans la fenêtre de résultat (#16). Renvoie
 *  `null` si la cible n'existe pas — une consigne ne punit jamais l'absence. */
function coachResolveTarget(t: CoachTarget): Element | null {
  if (!t) return null;
  if (t === 'badge-new') return resultRewards.querySelector('li.gain');
  if (t === 'badge-rest') return resultRewards.querySelector('li:not(.earned):not(.gain)');
  // Bouton précis de la réserve ou de la rangée d'édition : on éclaire le
  // bouton que la consigne désigne, pas la rangée entière.
  const toolNames: Partial<Record<Exclude<CoachTarget, null>, Tool>> = {
    'tool-lamp': 'lamp',
    'tool-wire': 'wire',
    'tool-select': 'select',
    'tool-erase': 'erase',
  };
  const tool = toolNames[t];
  if (tool) return board.toolButton(tool);
  if (t === 'btn-rotate') return board.actionButton('rotate');
  if (t === 'btn-clear') return board.actionButton('clear');
  const el = COACH_TARGETS[t] ?? null;
  // Le panneau « ambiance et caméra » se replie partout (défaut : replié) :
  // une cible de l'étape #08 (Vue initiale, ambiance) planquée derrière le
  // pli serait introuvable — on déplie d'office.
  if (el?.closest?.('#scene-tools.collapsed')) sceneToolsCollapse.setCollapsed(false);
  // Pareil pour le panneau de dessin, repliable sur toutes les tailles
  // d'écran : les cibles du didacticiel (outils, poignée, plan) ne doivent
  // jamais disparaître derrière un repli. Exception : le bouton de repli
  // lui-même — à #10 étape 1, le geste attendu est justement de cliquer ce
  // bouton sur le panneau replié ; le déplier d'office lui volerait son geste.
  if (el?.closest?.('#schema-panel.collapsed') && el.id !== 'schema-toggle')
    schemaCollapse.setCollapsed(false);
  // Reste le cas du panneau **rangé hors écran** (le régime du script avant #10) :
  // une consigne ne demande jamais de cliquer un élément sorti de l'écran. On le
  // ramène sans toucher au pli — à #10 étape 1, le geste attendu est justement
  // le chevron sur le panneau replié.
  if (el?.closest?.('#schema-panel.tucked')) schemaPanel.classList.remove('tucked');
  return el;
}

/**
 * #16 : étape « vitrine » dont la cible est absente de l'écran (aucune carte
 * à pointer, photo impossible) : l'écran fabrique le geste après un court
 * délai, jamais le joueur ne reste devant un élément fantôme. La séquence
 * « passe toute seule » sur ces étapes-là — elles étaient là pour montrer.
 */
let nudgeTimer = 0;
function armNudge(step: CoachStep | null): void {
  window.clearTimeout(nudgeTimer);
  nudgeTimer = 0;
  if (!step?.nudge || coachSeqKind !== 'result') return;
  const el = coachResolveTarget(step.target);
  if (el && !(el instanceof HTMLElement && el.hidden)) return;
  const kind = step.nudge;
  nudgeTimer = window.setTimeout(() => {
    nudgeTimer = 0;
    if (coach.current() === step) coachFeed({ kind });
  }, 1600);
}

/**
 * Le but tracé **en trace dorée** sur le plan vierge — « pile horizontale,
 * ampoule 2 rangs sous la pile, deux fils verticaux d'une longueur de 2
 * chacun » (dictée de l'auteur du 22/12/2026). Posé dès la fiche « But du
 * jeu » du script d'ouverture (étape `objectif`) et tenu pendant la lecture
 * du tutoriel, le choix, les didacticiels et le jeu du niveau : c'est un
 * conseil visuel posé d'avance, pas une assistance cliquable — le premier
 * trait du joueur le remplace par sa propre reproduction.
 */
const GOLD_GOAL: GoldTrace = {
  components: [
    { id: 'or-B', kind: 'battery', x: 4, y: 2, rot: 0 },
    { id: 'or-L', kind: 'lamp', x: 4, y: 4, rot: 0 },
  ],
  wires: [
    [
      { x: 3, y: 2 },
      { x: 3, y: 4 },
    ],
    [
      { x: 5, y: 2 },
      { x: 5, y: 4 },
    ],
  ],
  rings: [],
};
let coachTargetEl: Element | null = null;
/** Le menu (rangée d'outils, panneau caméra) contenant la cible : il reçoit
 *  une surbrillance douce, pour que le bouton visé se lise dans son contexte. */
let coachTargetMenuEl: Element | null = null;
/** Zones autorisées pendant le verrou de l'étape courante (cible + `allow`) :
 *  le didacticiel est **restrictif**, hors de ces zones (et des fenêtres)
 *  plus rien ne répond — « Passer » et Échap restent toujours possibles. */
let coachLockZones = new Set<Element>();
let coachDenyTimer = 0;
let coachFlashTimer = 0;
/** Infobulles natives retirées le temps du didacticiel (elles promettaient
 *  plus que l'étape en cours n'autorise) : paires [bouton, titre rendu]. */
let suppressedTitles: Array<[Element, string | null]> | null = null;

/** Le verrou de l'étape court-il ? (bannière visible + étape restrictive) */
function coachLockActive(): boolean {
  if (coachEl.hidden) return false;
  return !!coach.current()?.lock;
}

/** Un geste (cible d'événement) a-t-il le droit de passer sous le verrou ? */
function coachEventAllowed(el: Element): boolean {
  // La bannière, les cartes-conseils, l'écran des primes et toute fenêtre
  // ouverte ne sont jamais avalés par le verrou.
  if (el.closest('#coach, #coach-card, #prize-overlay, .modal-backdrop.open')) return true;
  for (const z of coachLockZones) if (z.contains(el)) return true;
  return false;
}

function coachGuardPointer(e: PointerEvent): void {
  if (!coachLockActive()) return;
  const el = e.target as Element | null;
  if (el && coachEventAllowed(el)) return;
  e.preventDefault();
  e.stopPropagation();
  coachDenyPulse();
}

function coachGuardWheel(e: WheelEvent): void {
  if (!coachLockActive()) return;
  const el = e.target as Element | null;
  if (el && coachEventAllowed(el)) return;
  e.preventDefault();
  e.stopPropagation();
  coachDenyPulse();
}

function coachGuardContext(e: MouseEvent): void {
  if (!coachLockActive()) return;
  const el = e.target as Element | null;
  if (el && coachEventAllowed(el)) return;
  e.preventDefault();
  e.stopPropagation();
  coachDenyPulse();
}

/**
 * Clavier : sous verrou, les touches de jeu (flèches de rotation, r, g, w,
 * échap-non…) ne court-circuitent plus l'étape en cours — l'auteur l'a vécu,
 * une flèche faisait « tourner » une lampe que la consigne n'avait pas encore
 * appris à poser. Échap et les combinaisons (Ctrl/Alt/Méta) passent toujours.
 */
function coachGuardKey(e: KeyboardEvent): void {
  if (!coachLockActive()) return;
  // Échap, Tab (circuler jusqu'à « Passer ») et les combinaisons passent.
  if (e.key === 'Escape' || e.key === 'Tab' || e.ctrlKey || e.metaKey || e.altKey) return;
  const el = (e.target as Element | null) ?? document.activeElement;
  if (el && coachEventAllowed(el)) return;
  e.preventDefault();
  e.stopPropagation();
  coachDenyPulse();
}

/** Le refus ne punit pas : il rappelle la cible d'un petit tressaillement. */
function coachDenyPulse(): void {
  const el = coachTargetEl;
  if (!el) return;
  el.classList.remove('coach-deny');
  el.getBoundingClientRect(); // relance l'animation si le refus se répète
  el.classList.add('coach-deny');
  window.clearTimeout(coachDenyTimer);
  coachDenyTimer = window.setTimeout(() => el.classList.remove('coach-deny'), 700);
}

document.addEventListener('pointerdown', coachGuardPointer, true);
window.addEventListener('wheel', coachGuardWheel, { capture: true, passive: false });
function setToolTitlesSuppressed(on: boolean): void {
  if (on) {
    if (suppressedTitles) return;
    suppressedTitles = [
      ...document.querySelectorAll('#tools-palette .tool-btn, #tools-edit .tool-btn'),
    ].map((el) => {
      const title = el.getAttribute('title');
      el.removeAttribute('title');
      return [el, title];
    });
  } else if (suppressedTitles) {
    for (const [el, title] of suppressedTitles) if (title !== null) el.setAttribute('title', title);
    suppressedTitles = null;
  }
}

/**
 * #08/#10 du script : la séquence en cours (« scène 3D » puis « schéma »)
 * prend la bannière pendant son étape, puis rend la main à la séquence
 * historique. Appelé à chaque mise à jour de l'étape (idempotent).
 */
function syncCoachSequence(): void {
  const l1 = currentLevel().id === 'l1';
  // Une session rejouée occupe la même étape que le script : même séquence,
  // même consigne. `sessionKindForStep` désigne la séquence d'après l'étape.
  const kind: 'legacy' | 'scene' | 'schema' = l1
    ? (sessionKindForStep(progress.opening) ?? 'legacy')
    : 'legacy';
  if (kind === coachSeqKind) return;
  coachObjective = null; // une nouvelle séquence ne reprend pas la ligne de l'autre
  if (kind === 'scene') coach = new Coach(sceneCoachSteps());
  else if (kind === 'schema') coach = new Coach(schemaCoachSteps());
  else {
    coach = new Coach(coachSteps());
    if (progress.coach) coach.skip();
  }
  coachSeqKind = kind;
  coachReservesPanel = kind === 'scene';
}

/** Passe un geste à la machine ; à l'étape près, rien ne se passe. */
function coachFeed(e: CoachEvent): void {
  if (!progress) return; // avant initCoachUi : les callbacks du Board construisant sont inertes
  if (coachObjective && coachObjective.accepts(e)) {
    // Le geste « passé en ligne d'objectif » vient d'être fait : rangé.
    coachObjective = null;
    renderCoach();
  }
  if (coach.done || !coach.feed(e)) return;
  if (coach.done) {
    progress.coach = true;
    saveProgress(progress);
    // Badge de fin de didacticiel : menée **par le geste** (jamais après un
    // « Passer »), la séquence décerne le sien — scène 3D ou schéma. La carte
    // part en file ; le script la tient muette jusqu'à l'invitation dorée, une
    // session la rend à sa fermeture (endTutorialSession).
    if (coachSeqKind === 'scene' && !didacSceneDone) {
      didacSceneDone = true;
      checkAchievements({}, 'hold');
    }
    if (coachSeqKind === 'schema' && !didacSchemaDone) {
      didacSchemaDone = true;
      checkAchievements({}, 'hold');
    }
    // Didacticiel terminé par le geste (ou passé) : la machine d'ouverture
    // enchaîne — ou, en session rejouée, `openingFeed` intercepte l'événement
    // et rend le jeu où il en était.
    if (progress.opening === 'didac-scene' || progress.opening === 'didac-schema') {
      openingFeed('didac-done');
    }
  }
  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
    // Pas d'animation pour qui n'en veut pas : la consigne suivante arrive net.
    renderCoach();
    return;
  }
  // Temps du « c'est validé » : d'un geste réussi, la bannière d'abord rend
  // les armes (coche + flash), puis la consigne suivante **entre** en scène.
  // Un autre rafraîchissement pendant ce temps (changement de niveau…) annule
  // le flash et peint sans animation — jamais d'attente inutile.
  flashCoachValidated();
  window.clearTimeout(coachFlashTimer);
  coachFlashTimer = window.setTimeout(() => {
    coachFlashTimer = 0;
    renderCoach({ animate: true });
  }, 430);
}

/**
 * Boîte qu'occuperait le panneau de tracé **déployé** : pendant qu'il est
 * `tucked` il est poussé hors écran (en colonnes : translateX(115 %), en
 * empilé : translateY) ; on annule le décalage horizontal pour retrouver sa
 * vraie place. `#schema-panel` est en position fixe et frère de la scène :
 * offsetLeft/offsetParent ne diraient rien, d'où le rect + transform.
 */
function panelDockRect(): { left: number; top: number; width: number } | null {
  const r = schemaPanel.getBoundingClientRect();
  if (r.width === 0) return null;
  const tucked = schemaPanel.classList.contains('tucked');
  const shiftedX = tucked && document.documentElement.dataset['flow'] !== 'stack';
  return { left: shiftedX ? r.left - 1.15 * r.width : r.left, top: r.top, width: r.width };
}

/**
 * Deux domiciles spéciaux pour la bannière du script, jamais simultanés :
 * - #08 : la zone qu'occuperait le panneau de tracé (effacé mais réservé),
 *   là où l'élève dessinera bientôt ;
 * - #10 : le centre de la **vue 3D** (décision du 22/12/2026) — l'attention
 *   est sur le schéma, le texte reste donc sur la scène, même panneau
 *   déployé : la zone utile s'arrête au bord gauche du panneau.
 * En disposition empilée ou sur téléphone, le bandeau habituel convient.
 */
function applyCoachLayout(): void {
  const root = document.documentElement;
  // #16 : la séquence de la fenêtre de résultat survole la modale (porté en
  // CSS), les autres domiciles demeurent dessous.
  coachEl.classList.toggle('coach--over-modal', coachSeqKind === 'result');
  const wide =
    !coachEl.hidden && root.dataset['ui'] !== 'phone' && root.dataset['flow'] !== 'stack';
  // La zone du panneau ne reçoit la bannière que si le panneau y est **rangé**
  // (effacé mais réservé) : replié simple, la bande est trop étroite et la
  // consigne reprend sa place centrale habituelle.
  const zone =
    coachSeqKind === 'scene' && wide && schemaPanel.classList.contains('tucked')
      ? panelDockRect()
      : null;
  if (zone) {
    coachEl.classList.add('coach--panel-zone');
    coachEl.style.left = `${zone.left + 12}px`;
    coachEl.style.top = `${zone.top + 12}px`;
    coachEl.style.width = `${Math.max(220, zone.width - 24)}px`;
    coachEl.style.maxHeight = `${Math.max(140, window.innerHeight - zone.top - 26)}px`;
    return;
  }
  if (coachSeqKind === 'schema' && wide) {
    // La 3D est un plein écran derrière le panneau : sa zone visible va du
    // bord gauche jusqu'au panneau (ou jusqu'au viewport tant qu'il est replié).
    const dock = panelDockRect();
    const viewRight =
      schemaPanel.classList.contains('tucked') || !dock ? window.innerWidth : dock.left;
    const w = Math.min(440, viewRight - 24);
    coachEl.classList.add('coach--view-center');
    coachEl.style.left = `${Math.max(12, Math.round((viewRight - w) / 2))}px`;
    coachEl.style.top = `${Math.round(window.innerHeight * 0.16)}px`;
    coachEl.style.width = `${w}px`;
    coachEl.style.maxHeight = '';
    return;
  }
  coachEl.classList.remove('coach--panel-zone', 'coach--view-center');
  coachEl.style.left = '';
  coachEl.style.top = '';
  coachEl.style.width = '';
  coachEl.style.maxHeight = '';
}

/**
 * Redessine la bannière (consigne + progression + bouton « Passer »).
 * `animate` — à l'issue d'un geste réussi : la consigne nouvelle arrive avec
 * une courte animation d'apparition (le « c'est validé » a été joué avant,
 * cf. flashCoachValidated ; « Passer » et les rafraîchissements ne l'animent pas).
 */
function renderCoach(opts: { animate?: boolean } = {}): void {
  const step = currentLevel().id === 'l1' ? coach.current() : null;
  window.clearTimeout(coachFlashTimer);
  coachEl.classList.remove('coach--validated');
  if (coachTargetEl) {
    coachTargetEl.classList.remove('coach-target', 'coach-deny');
    coachTargetEl = null;
  }
  if (coachTargetMenuEl) {
    coachTargetMenuEl.classList.remove('coach-target-menu');
    coachTargetMenuEl = null;
  }
  coachLockZones = new Set();
  coachEl.replaceChildren();
  coachEl.hidden = !step && !coachObjective;
  setToolTitlesSuppressed(!!step);
  applyCoachLayout();
  armNudge(step);
  if (!step) {
    if (coachObjective) {
      // « Passé » mais pas encore fait : une ligne d'objectif tisse le lien.
      const line = document.createElement('p');
      line.className = 'coach-objective';
      line.textContent = `🎯 ${coachObjective.text}`;
      coachEl.append(line);
    }
    return;
  }
  const text = document.createElement('span');
  text.className = 'coach-text';
  text.textContent = step.text;
  const row = document.createElement('div');
  row.className = 'coach-row';
  const dots = document.createElement('span');
  dots.className = 'coach-steps';
  dots.setAttribute('aria-hidden', 'true');
  for (let i = 0; i < coach.total; i++) {
    const dot = document.createElement('i');
    if (i < coach.index) dot.className = 'done';
    else if (i === coach.index) dot.className = 'now';
    dots.appendChild(dot);
  }
  const skip = document.createElement('button');
  skip.type = 'button';
  skip.textContent = 'Passer le didacticiel';
  skip.addEventListener('click', () => {
    if (sessionActive() && (coachSeqKind === 'scene' || coachSeqKind === 'schema')) {
      // Session rejouée : « Passer » ne laisse aucune ligne d'objectif (on ne
      // reste pas dans la séquence) et ne décerne aucun badge — il rend juste
      // le jeu où il en était. `openingFeed` route vers endTutorialSession.
      coach.skip();
      openingFeed('didac-done');
      return;
    }
    if (coachSeqKind === 'scene' || coachSeqKind === 'schema') {
      // Arbitrage § 4.3-③ : on peut passer #08 et #10, mais la ligne
      // d'objectif reste affichée jusqu'au geste attendu et le script enchaîne.
      const cur = coach.current();
      coach.skip();
      openingFeed('didac-done');
      // Posée APRÈS l'enchaînement : la machine qui prend le relais efface la
      // ligne de l'autre séquence (syncCoachSequence), pas celle qu'on pose.
      coachObjective = cur;
    } else if (coachSeqKind === 'result') {
      // #16 : passée, la séquence rend la main mais laisse sa ligne
      // d'objectif jusqu'au départ vers le niveau suivant (§ 4.3-③).
      coach.skip();
      progress.coach = true;
      saveProgress(progress);
      coachObjective = {
        text: '« Niveau suivant » quand tu veux. Le jeu est à toi !',
        target: 'hud-next',
        accepts: (e) => e.kind === 'next-level',
      };
    } else {
      coach.skip();
      progress.coach = true;
      saveProgress(progress);
    }
    renderCoach();
  });
  row.append(dots, skip);
  coachEl.append(text, row);
  if (step.target) {
    coachTargetEl = coachResolveTarget(step.target);
    coachTargetEl?.classList.add('coach-target');
    if (coachTargetEl) {
      // Menu contenant (rangées d'outils, panneau caméra, tête du panneau de
      // dessin) : surbrillance douce.
      const menu = coachTargetEl.closest('.toolbar, #scene-tools, .schema-head');
      if (menu && menu !== coachTargetEl) {
        menu.classList.add('coach-target-menu');
        coachTargetMenuEl = menu;
      }
    }
  }
  if (step.lock) {
    // Le didacticiel est restrictif : seule la cible (et la zone où se vit le
    // geste, ainsi que les fenêtres ouvertes) répond tant que l'étape court.
    if (coachTargetEl) coachLockZones.add(coachTargetEl);
    for (const a of step.allow ?? []) {
      const el = coachResolveTarget(a);
      if (el) coachLockZones.add(el);
    }
  }
  syncGoldHint();
  if (opts.animate) {
    // Les enfants entrent tour à tour — jamais le conteneur, centré par sa
    // propre transform (animer la sienne effacerait le centrage).
    Array.from(coachEl.children).forEach((ch, i) => {
      ch.classList.add('coach-arrive');
      (ch as HTMLElement).style.animationDelay = `${i * 90}ms`;
    });
  }
}

/** Le « c'est validé » : avant de passer à la consigne suivante, la bannière
 *  en cours prend une coche et un flash brefs (jamais sur « Passer »). */
function flashCoachValidated(): void {
  coachEl.classList.add('coach--validated');
  const mark = document.createElement('span');
  mark.className = 'coach-valid-mark';
  mark.setAttribute('aria-hidden', 'true');
  mark.textContent = '✓';
  coachEl.appendChild(mark);
}

/**
 * L'empreinte dorée du plan, sous deux régimes jamais simultanés :
 * - **drill du schéma** (`coachSeqKind === 'schema'`) : l'empreinte de l'étape
 *   courante (case à poser, arrivée d'un déplacement, bornes à relier) ;
 * - **invitation à finir le niveau 1** : le but complet en fantôme pointillé,
 *   posé pendant l'étape `golden` du script — et, une fois le badge du drill
 *   conquis, à chaque retour sur le niveau 1 non réussi tant que le plan est
 *   vierge : un **indice gratuit**, jamais compté (ni `aidUsed`, ni le compteur
 *   d'indices). Il s'efface au premier trait de crayon et revient si le joueur
 *   vide de nouveau le plan.
 */
function syncGoldHint(): void {
  if (coachSeqKind === 'schema') {
    const hint = currentLevel().id === 'l1' ? coach.current()?.hint : undefined;
    board.showGoldTrace(
      hint
        ? {
            components: hint.ghost
              ? [
                  {
                    id: 'or',
                    kind: hint.ghost.kind,
                    x: hint.ghost.x,
                    y: hint.ghost.y,
                    rot: (hint.ghost.rot ?? 0) as 0 | 1 | 2 | 3,
                  },
                ]
              : [],
            wires: hint.wire ? [[{ ...hint.wire[0] }, { ...hint.wire[1] }]] : [],
            rings: hint.rings ? hint.rings.map((p) => ({ ...p })) : [],
          }
        : null,
    );
    return;
  }
  // Hors drill : l'invitation dorée (le but posé du script — de la fiche
  // « Compris » à l'invitation finale —) reste visible tant que le niveau
  // n'est pas réussi, même après la pose du premier élément. Le badge du drill
  // acquis en jeu libre (`earned`) ne s'affiche que sur plan vierge et niveau
  // non réussi. L'invitation dorée du script (`invited`) prime : à l'étape
  // `golden`, la trace reste affichée même si le niveau a été résolu
  // L'invitation dorée du script (`invited`) prime : à l'étape `golden`, la
  // trace reste affichée même si le niveau a été résolu précédemment
  // (état inconsistent après une manipulation de la sauvegarde).
  const invited = openingShowsGoal(progress.opening) && currentLevel().id === 'l1';
  const earned =
    !openingActive(progress.opening) &&
    currentLevel().id === 'l1' &&
    progress.achievements.includes('didac-schema');
  if (currentLevel().id === 'l1' && (invited || (!isSolved() && earned && planIsEmpty()))) {
    board.showGoldTrace(GOLD_GOAL);
  } else {
    board.showGoldTrace(null);
  }
}

/** Dépendances du didacticiel, injectées une fois par main.ts. */
export interface CoachUiDeps {
  progress: Progress;
  board: Board;
  currentLevel: () => LevelDef;
  isSolved: () => boolean;
  planIsEmpty: () => boolean;
  /** true pendant une session de didacticiel rejouée depuis le tutoriel. */
  sessionActive: () => boolean;
  openingFeed: (ev: OpeningEvent) => void;
  checkAchievements: (extra?: Partial<AchievementContext>, when?: 'now' | 'hold') => string[];
  sceneToolsCollapse: { setCollapsed: (v: boolean) => void };
  schemaCollapse: { setCollapsed: (v: boolean) => void };
}

/** Injecte les dépendances et arme le didacticiel (une seule fois, au
 *  démarrage de main.ts). Enregistre aussi les gardes restrictives. */
export function initCoachUi(deps: CoachUiDeps): void {
  progress = deps.progress;
  board = deps.board;
  currentLevel = deps.currentLevel;
  isSolved = deps.isSolved;
  planIsEmpty = deps.planIsEmpty;
  sessionActive = deps.sessionActive;
  openingFeed = deps.openingFeed;
  checkAchievements = deps.checkAchievements;
  sceneToolsCollapse = deps.sceneToolsCollapse;
  schemaCollapse = deps.schemaCollapse;
  if (progress.coach) coach.skip();
  document.addEventListener('pointerdown', coachGuardPointer, true);
  window.addEventListener('wheel', coachGuardWheel, { capture: true, passive: false });
  document.addEventListener('contextmenu', coachGuardContext, true);
  document.addEventListener('keydown', coachGuardKey, true);
}

/** « Passer » décidé hors de la bannière (réussite du niveau, script). */
export function skipCoach(): void {
  coach.skip();
}

/** Reset complet : le didacticiel guidé repart de la première étape. */
export function resetCoach(): void {
  coach.reset();
}

/** Efface la ligne d'objectif #08/#16 (changement de niveau, nouvelle séquence). */
export function clearCoachObjective(): void {
  coachObjective = null;
}

/** Pose une ligne d'objectif personnalisée (invitation dorée du script). */
export function setCoachObjective(step: CoachStep | null): void {
  coachObjective = step;
}

/** #16 : la réussite qui clôt le script rejoue le didacticiel dans la modale. */
export function startResultCoachSequence(): void {
  coachObjective = null;
  coachSeqKind = 'result';
  coach = new Coach(resultCoachSteps());
  renderCoach();
}

/** Séquence actuellement logée dans la bannière. */
export function coachSequenceKind(): 'legacy' | 'scene' | 'schema' | 'result' {
  return coachSeqKind;
}

/** #08 : la 3D se centre « panneau déployé » pendant la séquence scène. */
export function coachReservesPanelActive(): boolean {
  return coachReservesPanel;
}

/** Cible surlignée courante (le filet évite de superposer son halo). */
export function coachTargetElement(): Element | null {
  return coachTargetEl;
}

/** Badges de fin de didacticiel, lus par main.ts pour le contexte des
 *  accomplissements. */
export function didacSceneFinished(): boolean {
  return didacSceneDone;
}
export function didacSchemaFinished(): boolean {
  return didacSchemaDone;
}

export {
  GOLD_GOAL,
  applyCoachLayout,
  coachFeed,
  coachResolveTarget,
  panelDockRect,
  renderCoach,
  syncCoachSequence,
  syncGoldHint,
};
