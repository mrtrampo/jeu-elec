import './style.css';
import { LEVELS } from './levels';
import { applyLatestShift, migrateLevelId, MIGRATION_STAMP } from './levels/migration';
import { Board, type GoldTrace, type Tool } from './game/board';
import { createScene3D } from './game/scene3d';
import type { OpeningBeat, Scene3D } from './game/scene3d';
import { BACKDROPS, BACKDROP_LABELS, type BackdropName } from './game/backdrops';
import { simulate } from './game/solver';
import type { SimResult } from './game/solver';
import { initialSimState, parseTerminal } from './game/types';
import type { ComponentKind, SimState } from './game/types';
import { componentCounts, samePoint, type Point, type Schematic } from './game/graph';
import { validateSchematic } from './game/validate';
import { complexityBreakdown, firstUnsolvedIndex, isAccessible } from './game/progression';
import {
  Coach,
  coachSteps,
  resultCoachSteps,
  schemaCoachSteps,
  sceneCoachSteps,
  TUTORIAL_LINK_ICONS,
  type CoachEvent,
  type CoachStep,
  type CoachTarget,
} from './game/coach';
import { TUTORIAL_PAGES, type TutorialPage } from './tutorial/pages';
import { disposeTutorial3D, mountTutorial3D } from './tutorial/view3d';
import { burstConfetti } from './game/confetti';
import {
  evaluateRewards,
  mergeRewards,
  rewardCount,
  wireLength,
  type RewardKey,
  type StoredRewards,
} from './game/rewards';
import { collectibleCatalog, collectibleMeta, milestonesByLevel } from './game/collection';
import { initialBurn, isHeating, stepBurn, burnRatio } from './game/fire';
import type { BurnState } from './game/fire';
import {
  idleTarget,
  idleWatchEnabled,
  IDLE_TARGET_MS,
  IDLE_TOAST_MS,
  IDLE_TOAST_TEXT,
  wantsImpasseVisit,
  wantsStuckModal,
} from './game/filet';
import { ACHIEVEMENTS, evaluateAchievements, normalizeEarned } from './game/achievements';
import type { AchievementContext } from './game/achievements';
import {
  OPENING_FIRST,
  TUTORIAL_REPLAY_PAGES,
  normalizeOpening,
  openingActive,
  openingAtOrAfter,
  openingEntryVitrine,
  openingNext,
  openingShowsGoal,
  openingTutorialPages,
  sessionKindForStep,
  stepForSessionKind,
  type OpeningEvent,
  type OpeningStep,
} from './game/opening';
import type { LevelDef } from './game/types';

interface Progress {
  level: number;
  solved: string[];
  schemas: Record<string, Schematic>;
  /** Progression déjà renumérotée une 1ʳᵉ fois (campagne « exhaustive ») : ne pas rejouer la table composée. */
  migratedIds?: true;
  /**
   * Génération de renumérotation suivie par cette sauvegarde (voir
   * src/levels/migration.ts) : si elle est plus vieille que la campagne,
   * le décalage récent (LATEST_SHIFT) est appliqué une seule fois.
   */
  migrationStamp?: number;
  backdrop?: BackdropName;
  /** Récompenses acquises par niveau (définitives, même après « Recommencer »). */
  rewards: Record<string, StoredRewards>;
  /** Pages du tutoriel déjà débloquées (leur niveau pourvoyeur a été réussi au moins une fois). */
  tutorial: string[];
  /** Didacticiel guidé déjà terminé ou passé (le reset le remet à zéro). */
  coach: boolean;
  /**
   * Étape du script d'ouverture (docs/prise-en-main.md § 4) ; une sauvegarde
   * antérieure au script est « off » (le joueur garde indices et filets).
   */
  opening: OpeningStep;
  /** Pièces de l'album récoltées aux niveaux-jalons (clés stables, indépendantes des ids de niveaux). */
  collection: string[];
  /** Taille de l'album à sa dernière ouverture : la pastille « nouveauté » compare avec la taille courante. */
  collectionSeen: number;
  /** Accomplissements débloqués (clés stables du catalogue, voir src/game/achievements.ts). */
  achievements: string[];
  /** Compteurs cumulés des défis d'usure (Jour/nuit, Twister, Va-et-vient). */
  tally: Tally;
  /**
   * Filet § 5 : occurrences d'erreurs par niveau (la 3ᵉ propose la fenêtre
   * « bloqué »), niveaux déjà servis (modale, visite guidée) et drapeau
   * global « ne plus proposer ». Persistant : un « Recommencer » n'efface
   * pas ce qui a déjà été proposé.
   */
  help: HelpState;
  /** Panneaux repliés (utile sur téléphone, où l'espace est compté). */
  ui: UiState;
  /**
   * Session de didacticiel en cours (rejouée depuis une page du tutoriel) :
   * l'endroit exact où rendre le jeu quand la séquence s'achève. `null` (ou
   * absent) hors session. Persistant : recharger en pleine session la reprend.
   */
  session?: TutorialSession | null;
}

interface UiState {
  topCollapsed: boolean;
  schemaCollapsed: boolean;
  /** Panneau « Ambiance et caméra » (repliable sur téléphone). */
  sceneCollapsed: boolean;
  /**
   * Taille réglée à la poignée sur le bord libre du panneau de dessin :
   * hauteur (empilé) ou largeur (colonnes) en px ; undefined = par défaut.
   */
  panelH?: number;
  panelW?: number;
}

/**
 * Compteurs cumulés (défis d'usure) : persistés, ils ne dépendent d'aucun
 * niveau. `lampFlips` compte chaque ampoule qui s'allume ou s'éteint (une
 * série éteinte d'un geste = autant d'extinctions), `rotations` chaque rotation
 * d'outil ou de symbole, `switchFlips` chaque activation d'interrupteur.
 */
interface Tally {
  lampFlips: number;
  rotations: number;
  switchFlips: number;
}

const EMPTY_TALLY: Tally = { lampFlips: 0, rotations: 0, switchFlips: 0 };

/** Nettoie des compteurs cumulés : entiers ≥ 0 seulement (le reste → 0). */
function sanitizeTally(raw: unknown): Tally {
  const v = raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : {};
  const int = (x: unknown): number =>
    typeof x === 'number' && Number.isFinite(x) && x > 0 ? Math.floor(x) : 0;
  return {
    lampFlips: int(v['lampFlips']),
    rotations: int(v['rotations']),
    switchFlips: int(v['switchFlips']),
  };
}

const STORAGE_KEY = 'jeu-elec.v1';

/**
 * Filet § 5 (logique de déclenchement pure : src/game/filet.ts) : l'état dont
 * le jeu se souvient pour ne harceler personne. `errs` compte les occurrences
 * d'erreurs par niveau (la 3ᵉ propose la fenêtre « bloqué »), `modalSeen` et
 * `impasseSeen` mémorisent ce qui a déjà été proposé dans le niveau — un
 * « Recommencer » compris —, `off` porte la case « Ne plus proposer cette
 * fenêtre » : seul le reset complet la ramène.
 */
interface HelpState {
  errs: Record<string, number>;
  modalSeen: string[];
  impasseSeen: string[];
  off: boolean;
}

/** Nettoie l'état du filet : occurrences entières > 0, listes de clés sans doublon. */
function sanitizeHelp(raw: unknown): HelpState {
  const v = raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : {};
  const errs: Record<string, number> = {};
  if (v['errs'] && typeof v['errs'] === 'object') {
    for (const [id, n] of Object.entries(v['errs'] as Record<string, unknown>)) {
      if (typeof n === 'number' && Number.isFinite(n) && n > 0) errs[id] = Math.floor(n);
    }
  }
  const ids = (x: unknown): string[] => {
    const out: string[] = [];
    if (Array.isArray(x)) for (const k of x) if (typeof k === 'string' && !out.includes(k)) out.push(k);
    return out;
  };
  return {
    errs,
    modalSeen: ids(v['modalSeen']),
    impasseSeen: ids(v['impasseSeen']),
    off: v['off'] === true,
  };
}

const REWARD_KEYS: RewardKey[] = ['success', 'no-help', 'wire', 'norms'];

/**
 * Album de collection : jalons « premières fois » calculés sur la campagne
 * (aucune liste d'ids en dur — ils survivent aux réordonnancements).
 */
const MILESTONES = milestonesByLevel(LEVELS);
const COLLECTIBLE_KEYS = collectibleCatalog(LEVELS);

/** Nettoie la liste de collecte : clés connues seulement, sans doublons, dans l'ordre du catalogue. */
function sanitizeCollection(raw: unknown): string[] {
  const owned = new Set(
    Array.isArray(raw) ? raw.filter((k): k is string => typeof k === 'string') : [],
  );
  return COLLECTIBLE_KEYS.filter((k) => owned.has(k));
}

/** Nettoie des récompenses venant de localStorage : clés connues, valeurs vraies. */
function sanitizeRewards(raw: unknown): Record<string, StoredRewards> {
  const out: Record<string, StoredRewards> = {};
  if (!raw || typeof raw !== 'object') return out;
  for (const [id, v] of Object.entries(raw as Record<string, unknown>)) {
    if (!v || typeof v !== 'object') continue;
    const r: StoredRewards = {};
    for (const k of REWARD_KEYS) if ((v as Record<string, unknown>)[k] === true) r[k] = true;
    out[id] = r;
  }
  return out;
}

/** État de repli venant de localStorage : booléens connus, sinon déplié. */
/**
 * Scission de la page « interface » du tutoriel en trois pages du script
 * d'ouverture (« objectif », « scene3d », « schema ») : un joueur qui
 * l'avait débloquée (réussite du niveau 1) reçoit les trois nouvelles,
 * pourvues par le même niveau. Jamais de doublon.
 */
function migrateTutorialIds(raw: unknown): string[] {
  const ids = Array.isArray(raw) ? raw.filter((id): id is string => typeof id === 'string') : [];
  const out: string[] = [];
  for (const id of ids) {
    for (const t of id === 'interface' ? ['objectif', 'scene3d', 'schema'] : [id]) {
      if (!out.includes(t)) out.push(t);
    }
  }
  return out;
}

function sanitizeUi(raw: unknown): UiState {
  const v = raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : {};
  const px = (x: unknown): number | undefined =>
    typeof x === 'number' && Number.isFinite(x) && x >= 160 && x <= 6000 ? Math.round(x) : undefined;
  return {
    topCollapsed: v['topCollapsed'] === true,
    schemaCollapsed: v['schemaCollapsed'] === true,
    // « Ambiance et caméra » se replie par défaut sur **toutes** les tailles
    // d'écran (la scène 3D respire dès le premier lancement) ; un choix
    // explicite du joueur — y compris « déplié » — est respecté.
    sceneCollapsed: v['sceneCollapsed'] !== false,
    panelH: px(v['panelH']),
    panelW: px(v['panelW']),
  };
}

/** Session de didacticiel stockée : forme valide uniquement (sinon `null`). */
function sanitizeSession(raw: unknown): TutorialSession | null {
  if (!raw || typeof raw !== 'object') return null;
  const v = raw as Record<string, unknown>;
  const kind = v['kind'] === 'scene' || v['kind'] === 'schema' ? (v['kind'] as 'scene' | 'schema') : null;
  const level = typeof v['level'] === 'number' && Number.isFinite(v['level']) ? Math.floor(v['level']) : -1;
  const opening = normalizeOpening(v['opening']);
  if (!kind || level < 0 || !opening) return null;
  return {
    kind,
    level,
    opening,
    savedL1:
      v['savedL1'] && typeof v['savedL1'] === 'object' ? (v['savedL1'] as Schematic) : null,
    schemaCollapsed: v['schemaCollapsed'] === true,
  };
}

function loadProgress(): Progress {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const p = JSON.parse(raw) as Partial<Progress>;
      // Renumérotations de la campagne (voir src/levels/migration.ts), deux
      // tables et deux publics, chacun appliqué une seule fois :
      //  - sauvegarde d'avant la 1ʳᵉ renumérotation (sans migratedIds) :
      //    table composée ID_MIGRATION (elle mène déjà aux ids courants) ;
      //  - sauvegarde de la génération précédente (stamp < MIGRATION_STAMP) :
      //    uniquement le décalage récent LATEST_SHIFT.
      const legacy = p.migratedIds !== true;
      const stamp = typeof p.migrationStamp === 'number' ? p.migrationStamp : legacy ? 0 : 1;
      const remap = legacy ? migrateLevelId : stamp < MIGRATION_STAMP ? applyLatestShift : (id: string): string => id;
      const fix = (ids: string[]): string[] => ids.map(remap);
      const fixMap = <T>(obj: Record<string, T> | undefined): Record<string, T> => {
        const out: Record<string, T> = {};
        for (const [k, v] of Object.entries(obj ?? {})) out[remap(k)] = v;
        return out;
      };
      // Le filet se souvient par niveau : ses clés suivent la migration.
      const help = sanitizeHelp(p.help);
      help.errs = fixMap(help.errs);
      help.modalSeen = help.modalSeen.map(remap);
      help.impasseSeen = help.impasseSeen.map(remap);
      return {
        level: typeof p.level === 'number' ? p.level : 0,
        solved: fix(Array.isArray(p.solved) ? p.solved : []),
        schemas: fixMap(p.schemas && typeof p.schemas === 'object' ? p.schemas : {}) as Record<string, Schematic>,
        migratedIds: true,
        migrationStamp: MIGRATION_STAMP,
        backdrop: BACKDROPS.includes(p.backdrop as BackdropName) ? (p.backdrop as BackdropName) : 'atelier',
        rewards: fixMap(sanitizeRewards(p.rewards)),
        tutorial: migrateTutorialIds(p.tutorial),
        coach: p.coach === true,
        // Sauvegarde née avant le script d'ouverture : étape absente = « off ».
        opening: normalizeOpening(p.opening) ?? 'off',
        collection: sanitizeCollection(p.collection),
        collectionSeen: typeof p.collectionSeen === 'number' && p.collectionSeen > 0 ? Math.floor(p.collectionSeen) : 0,
        achievements: normalizeEarned(Array.isArray(p.achievements) ? p.achievements : []),
        tally: sanitizeTally(p.tally),
        help,
        ui: sanitizeUi(p.ui),
        session: sanitizeSession(p.session),
      };
    }
  } catch {
    // Progression corrompue : on repart de zéro.
  }
  return { level: 0, solved: [], schemas: {}, migratedIds: true, migrationStamp: MIGRATION_STAMP, backdrop: 'atelier', rewards: {}, tutorial: [], coach: false, opening: OPENING_FIRST, collection: [], collectionSeen: 0, achievements: [], tally: { ...EMPTY_TALLY }, help: sanitizeHelp(null), ui: sanitizeUi(null), session: null };
}

function saveProgress(): void {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(progress));
}

const progress = loadProgress();

const $ = (id: string): HTMLElement => document.getElementById(id)!;
const scenePane = $('scene');
const titleEl = $('level-title');
const promptEl = $('prompt');
const statusEl = $('status');
const warningEl = $('warning');
const warningText = $('warning-text');
const burnGauge = $('burn-gauge');
const burnGaugeFill = $('burn-gauge-fill');
const burnGaugeLabel = $('burn-gauge-label');
const fireOverlay = $('fire-overlay');
const hintBtn = $('hint-btn') as HTMLButtonElement;
const hintCountEl = $('hint-count');
const hintList = $('hint-list');
const nextBtn = $('next-level-btn') as HTMLButtonElement;
const restartBtn = $('restart-level-btn') as HTMLButtonElement;
const checkChip = $('check-state');
const checkLabel = $('check-state-label');
const schemaPanel = $('schema-panel');
const rewardCounterN = $('reward-counter-n');
const rewardSlots = $('reward-slots');
const resultModal = $('result-modal');
const resultTitle = $('result-title');
const resultPhoto = $('result-photo') as HTMLImageElement;
const resultPhotoHint = $('result-photo-hint');
const resultSchema = $('result-schema');
const resultViewToggle = $('result-view-toggle') as HTMLButtonElement;
const resultRewards = $('result-rewards');

// --- progression de la campagne (déblocage séquentiel) -----------------------

const LEVEL_IDS = LEVELS.map((l) => l.id);
const isUnlocked = (i: number): boolean => isAccessible(LEVEL_IDS, progress.solved, i);

/** Un niveau jamais atteint (index > premier non réussi) ramène au niveau « à jouer ». */
let idx = Math.min(Math.max(progress.level, 0), LEVELS.length - 1);
if (!isUnlocked(idx)) idx = Math.min(firstUnsolvedIndex(LEVEL_IDS, progress.solved), LEVELS.length - 1);
let scene: Scene3D | null = null;
let simState: SimState = { closed: {}, present: {} };
let hintsShown = 0;
let solved = false;
let messageTimer = 0;
/** Un indice a été ouvert pendant l'essai courant (ampoule « Sans aide »). */
let aidUsed = false;

/**
 * Jauge d'incendie de la pile (logique pure : src/game/fire.ts). L'horloge
 * est portée par requestAnimationFrame tant que ça chauffe ; `shortNow` est
 * l'état du court-circuit lu à chaque refresh de la simulation.
 */
let burn: BurnState = initialBurn();
let shortNow = false;
let burnRaf = 0;
let burnLast = 0;

/** Nombre de composants de chaque sorte présents dans la boîte (= la solution). */
let required: Record<ComponentKind, number> = { battery: 0, switch: 0, lamp: 0 };

/** État affiché en continu par la pastille de vérification automatique. */
type CheckState = 'count' | 'dangling' | 'topology' | 'ok';
let checkState: CheckState = 'count';

// --- didacticiel guidé : l'apprentissage de l'interface par le geste ---------

/**
 * Le didacticiel guide la toute première venue au niveau 1 : une machine à
 * étapes pure (coach.ts), nourrie par les vrais gestes du joueur sur l'interface.
 * Il tourne tant qu'il n'a pas été terminé ou passé (drapeau persisté), et le
 * reset complet le remet à zéro. Les cibles attendues sont surlignées ; le
 * joueur n'est jamais bloqué : tout le reste de l'interface reste utilisable.
 */
const coachEl = $('coach');
let coach = new Coach(coachSteps());
if (progress.coach) coach.skip();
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
/** Rejouées depuis une page du tutoriel, les deux séquences sont des
 *  **sessions autonomes** : l'état du jeu est suspendu (niveau, schéma en
 *  cours, étape du script), la session se joue sur la base du niveau 1, et sa
 *  fin — menée ou passée — rend le jeu exactement où il était.
 *  `scratch` : le schéma tracé sur le niveau 1 pendant la session ; il est
 *  jeté à la fin (jamais le brouillon d'un vrai niveau). `resume` : tout ce
 *  qu'il faut reposer, prise avant de suspendre, y compris le brouillon de l1. */
interface TutorialSession {
  kind: 'scene' | 'schema';
  /** Niveau où reprendre. */
  level: number;
  /** Étape du script où reprendre (le plus souvent `done`). */
  opening: OpeningStep;
  /** Brouillon du niveau 1 avant la session — jamais écrasé par le drill. */
  savedL1: Schematic | null;
  /** Pli du panneau de dessin avant la session. */
  schemaCollapsed: boolean;
}
// Rechargement en pleine session : la reprise passe par la même variable que
// le lancement d'une session (l'étape `didac-*` et le niveau 1 sont déjà ceux
// de la session, le brouillon de l1 est restauré à sa fin).
let tutorialSession: TutorialSession | null = progress.session ?? null;
/** #16 : la réussite qui clôt le script d'ouverture arme le didacticiel de
 *  la fenêtre de résultat ; consommé à l'ouverture de la fenêtre, purgé au
 *  changement de niveau. */
let openingJustDone = false;
/** #12 : les cartes tenues par le script ne sont servies qu'une fois, à
 *  l'entrée de l'invitation dorée. */
let goldenCardFlushed = false;
// Carte d'accompagnement : le conseil affiché quand l'élève bute en boucle.
const coachCardEl = $('coach-card');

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
    { id: 'or-B', kind: 'battery', x: 1, y: 2, rot: 0 },
    { id: 'or-L', kind: 'lamp', x: 1, y: 4, rot: 0 },
  ],
  wires: [
    [{ x: 0, y: 2 }, { x: 0, y: 4 }],
    [{ x: 2, y: 2 }, { x: 2, y: 4 }],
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
document.addEventListener('contextmenu', coachGuardContext, true);
document.addEventListener('keydown', coachGuardKey, true);

/** Retire (le temps du didacticiel) les infobulles natives des boutons d'outils. */
function setToolTitlesSuppressed(on: boolean): void {
  if (on) {
    if (suppressedTitles) return;
    suppressedTitles = [...document.querySelectorAll('#tools-palette .tool-btn, #tools-edit .tool-btn')].map(
      (el) => {
        const title = el.getAttribute('title');
        el.removeAttribute('title');
        return [el, title];
      },
    );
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
  const kind: 'legacy' | 'scene' | 'schema' = l1 ? sessionKindForStep(progress.opening) ?? 'legacy' : 'legacy';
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
  if (coachObjective && coachObjective.accepts(e)) {
    // Le geste « passé en ligne d'objectif » vient d'être fait : rangé.
    coachObjective = null;
    renderCoach();
  }
  if (coach.done || !coach.feed(e)) return;
  if (coach.done) {
    progress.coach = true;
    saveProgress();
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
    const viewRight = schemaPanel.classList.contains('tucked') || !dock
      ? window.innerWidth
      : dock.left;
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
    if (tutorialSession && (coachSeqKind === 'scene' || coachSeqKind === 'schema')) {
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
      saveProgress();
      coachObjective = {
        text: '« Niveau suivant » quand tu veux. Le jeu est à toi !',
        target: 'hud-next',
        accepts: (e) => e.kind === 'next-level',
      };
    } else {
      coach.skip();
      progress.coach = true;
      saveProgress();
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
              ? [{ id: 'or', kind: hint.ghost.kind, x: hint.ghost.x, y: hint.ghost.y, rot: (hint.ghost.rot ?? 0) as 0 | 1 | 2 | 3 }]
              : [],
            wires: hint.wire ? [[{ ...hint.wire[0] }, { ...hint.wire[1] }]] : [],
            rings: hint.rings ? hint.rings.map((p) => ({ ...p })) : [],
          }
        : null,
    );
    return;
  }
  // Hors drill : l'invitation dorée (le but posé du script — de la fiche
  // « Compris » à l'invitation finale —, ou badge du drill acquis en jeu
  // libre), posée tant que le plan est vierge et le niveau non réussi.
  const invited = openingShowsGoal(progress.opening) && currentLevel().id === 'l1';
  const earned =
    !openingActive(progress.opening) &&
    currentLevel().id === 'l1' &&
    progress.achievements.includes('didac-schema');
  if (currentLevel().id === 'l1' && !solved && (invited || earned) && planIsEmpty()) {
    board.showGoldTrace(GOLD_GOAL);
  } else {
    board.showGoldTrace(null);
  }
}

const board = new Board(
  $('board') as unknown as SVGSVGElement,
  { edit: $('tools-edit'), palette: $('tools-palette') },
  {
    onChange: (schematic) => {
      progress.schemas[currentLevel().id] = schematic;
      saveProgress();
      runCheck(schematic);
      // L'invitation dorée « indice gratuit » s'efface au premier trait et
      // revient quand le plan redevient vierge (badge du drill du schéma).
      syncGoldHint();
    },
    onMessage: (msg) => setStatus(msg, 'warn'),
    onToolChange: (tool) => {
      coachFeed({ kind: 'tool', tool });
      const names: Record<string, string> = {
        battery: 'Outil Pile : clique la grille pour poser la pile.',
        lamp: 'Outil Lampe : clique la grille pour poser une lampe.',
        switch: 'Outil Interrupteur : clique la grille pour le poser.',
        wire: 'Outil Fil : clique une borne, puis une autre.',
        erase: 'Outil Gomme : clique un élément pour l’effacer.',
        select: 'Outil Sélection : fais glisser un élément, ou clique-le puis clique sa destination.',
      };
      if (names[tool]) setStatus(names[tool]!, '');
    },
    onAction: (action, detail) => {
      // Le premier coup de crayon efface le but posé en doré — la reproduction
      // est à faire, plus à regarder. (Sélectionner n'est pas encore dessiner ;
      // pendant le drill du schéma, c'est le fantôme de l'étape qui guide le
      // geste : un tracé isolé ne doit pas l'effacer.)
      if (
        openingShowsGoal(progress.opening) &&
        coachSeqKind !== 'schema' &&
        currentLevel().id === 'l1' &&
        action !== 'select'
      ) {
        board.showGoldTrace(null);
      }
      coachFeed({ kind: action, ...detail });
    },
    // Bouton « Tourner », flèches ← → et r : un tour = un pas du défi Twister.
    onRotate: () => addTally('rotations', 1),
  },
);
if ((import.meta as { env?: { DEV?: boolean } }).env?.DEV) {
  // Hooks de test (dev uniquement, élagués au build) : piloter le plan et
  // naviguer hors des restrictions de déblocage, pour les suites E2E.
  const hooks = window as unknown as Record<string, unknown>;
  hooks['__board'] = board;
  hooks['__debugView'] = (): unknown => scene?.debugView() ?? null;
  hooks['__goto'] = (i: number): void => setLevel(i);
  hooks['__pick'] = (x: number, y: number): { kind: string; id: string } | null =>
    scene?.pickInfo(x, y) ?? null;
  hooks['__sim'] = (): SimState => simState;
  hooks['__check'] = (): void => runCheck(board.exportSchematic());
  hooks['__setBoard'] = (s: unknown): void => {
    board.load(s as never);
    runCheck(board.exportSchematic());
  };
  // Écran des récompenses : fabriquer une carte de test, compter ce qui reste.
  hooks['__prize'] = (): void =>
    queuePrizes([{ kind: 'accomplissement', icon: 'medal', title: 'Carte de test', desc: 'Écran plein écran.' }], 0);
  hooks['__prizes'] = (): number => prizeQueue.length + (prizeOverlay.hidden ? 0 : 1);
  // Découverte « objet trouvé » : ce qui attend sur la planche, ce qu'on
  // enchaînerait d'un clic « Niveau suivant » (sans le clic).
  hooks['__discovery'] = (): PendingDiscovery | null => pendingDiscovery;
  hooks['__stagedAt'] = (i: number): string[] => stagedDiscoveryKeys(i);
  // Vitrine « première découverte » en attente ou posée à l'entrée (#17/#22).
  hooks['__entryVitrine'] = (): string | null => pendingEntryVitrine?.key ?? null;
  hooks['__hasProp'] = (): boolean => scene?.hasDiscoveryProp() ?? false;
  hooks['__nextLevel'] = (): void => gotoNextLevel();
  // Boîtier à la taille du circuit : empreinte du bois, état du couvercle
  // (E2E du script d'ouverture et de la révélation).
  hooks['__plancher'] = () => scene?.plancherInfo() ?? null;
  hooks['__cover'] = () => scene?.coverState() ?? null;
  hooks['__support'] = () => scene?.supportInfo() ?? null;
  // Script d'ouverture : étape courante et horloge à événements (E2E).
  hooks['__opening'] = (): OpeningStep => progress.opening;
  hooks['__openingFeed'] = (ev: OpeningEvent): OpeningStep => {
    openingFeed(ev);
    return progress.opening;
  };
  // Fils de preview de l'ouverture en place ? (E2E : beat « fils », beat
  // « couvercle » qui les emporte sous le bois)
  hooks['__openingWires'] = (): boolean => scene?.hasOpeningWires() ?? false;
  // Session de didacticiel rejouée : ce qu'elle a suspendu, et le geste pour la
  // lancer/fermer sans ouvrir la fenêtre du tutoriel (E2E du « Rejouer »).
  hooks['__tutorialSession'] = (): TutorialSession | null => tutorialSession;
  hooks['__startSession'] = (kind: 'scene' | 'schema'): void => startTutorialSession(kind);
  hooks['__endSession'] = (): void => endTutorialSession();
  hooks['__refresh'] = (): void => refresh();
  hooks['__reveal'] = (durationMs = 0): void => {
    const level = currentLevel();
    scene?.revealWires(level.links.map(([a, b]) => [a, b] as [string, string]), durationMs, undefined, 0, level.components);
  };
  hooks['__lastReveal'] = (): unknown => scene?.lastReveal() ?? null;
  hooks['__unlockAll'] = (): void => {
    progress.solved = [...LEVEL_IDS];
    saveProgress();
    updateNavButtons();
    refreshLevelViews();
  };
  // Incendie et accomplissements : état de la jauge, forçage du feu, palette
  // des clés obtenues (tests E2E dédiés).
  hooks['__burn'] = (): { timeLeft: number; burning: boolean; short: boolean } => ({
    timeLeft: burn.timeLeft,
    burning: burn.burning,
    short: shortNow,
  });
  hooks['__forceFire'] = (): void => {
    if (burn.burning) return;
    burn = { timeLeft: 0, burning: true };
    onFireTaken();
  };
  hooks['__achievements'] = (): string[] => [...progress.achievements];
  // Compteurs d'usure et gestes de la boîte (tests E2E des défis Jour/nuit,
  // Twister, Va-et-vient) : le chemin réel des handlers, sans clics souris.
  hooks['__tally'] = (): Tally => ({ ...progress.tally });
  hooks['__flipSwitch'] = (id: string): void => flipSwitch(id);
  hooks['__flipLamp'] = (id: string): void => flipLamp(id);
  // Filet § 5 : état de la veille et des compteurs du niveau courant ; rembobinage
  // des horloges (les 20 s comme les 2 min se laissent vivre en 1 s de tick) ;
  // mise du compteur d'erreurs à une valeur choisie (la validation suivante sera
  // la 3ᵉ occurrence).
  hooks['__filetState'] = (): Record<string, unknown> => ({
    errs: progress.help.errs[currentLevel().id] ?? 0,
    modalSeen: progress.help.modalSeen.includes(currentLevel().id),
    impasseSeen: progress.help.impasseSeen.includes(currentLevel().id),
    off: progress.help.off,
    failStreak,
    idleMs: Date.now() - lastGestureTs,
    emptyMs: planEmptySinceTs ? Date.now() - planEmptySinceTs : 0,
  });
  hooks['__filetRewind'] = (ms: number): void => {
    const d = Math.max(0, Math.floor(ms));
    lastGestureTs -= d;
    if (planEmptySinceTs) planEmptySinceTs -= d;
    filetTick();
  };
  hooks['__filetErrs'] = (n: number): void => {
    progress.help.errs[currentLevel().id] = Math.max(0, Math.floor(n));
    saveProgress();
  };
}

function currentLevel() {
  return LEVELS[idx];
}

function setStatus(text: string, cls: 'ok' | 'warn' | ''): void {
  statusEl.textContent = text;
  statusEl.className = cls ? `hud-toast ${cls}` : 'hud-toast';
  // Barre de temps du toast : reflow forcé pour relancer l'animation à chaque
  // message (sinon elle continuerait là où elle s'était arrêtée).
  void statusEl.offsetWidth;
  // Toast de jeu : le message d'aide s'efface tout seul, mais les succès
  // (« ok ») restent affichés le temps de regarder la boîte s'ouvrir.
  window.clearTimeout(messageTimer);
  if (text && cls !== 'ok') {
    messageTimer = window.setTimeout(() => {
      if (statusEl.textContent === text) setStatus('', '');
    }, 9000);
  }
}

/** Étalement maximal d'une rangée de pièces : au-delà le pas se resserre.
 *  Calibré pour que la planche reste courte (pièces grosses à l'écran, cadrage
 *  serré comme au niveau 1) sans que deux empreintes voisines se touchent
 *  (lampe 0,29 de large, couteau 0,49, raquette du couvercle 0,30) — les
 *  rangées, elles, sont à des hauteurs z disjoints. */
const MAX_SPREAD = 1.15;

/** Emplacements sur le plateau : interrupteurs à l'avant (les plus manipulés),
 *  lampes au centre, pile au fond (rangée libre en x, elle reste centrée).
 *  La face « avant » est celle tournée vers la caméra. */
function componentPos(kindIndex: number, kindCount: number, kind: string): [number, number, number] {
  // le pas se resserre si les éléments sont trop nombreux pour la largeur du plateau
  const spread = (step: number): number => {
    const s = kindCount > 1 ? Math.min(step, MAX_SPREAD / (kindCount - 1)) : step;
    return (kindIndex - (kindCount - 1) / 2) * s;
  };
  if (kind === 'battery') return [0, 0, -0.34];
  if (kind === 'switch') return [spread(0.68), 0, 0.34];
  return [spread(0.56), 0, 0.02];
}

/** Le panneau du schéma recouvre une partie de l'écran (colonne droite quand
 *  l'écran est plus large que haut, bandeau bas quand il est plus haut que
 *  large) et le bandeau titre le haut : on recentre la boîte 3D dans la zone
 *  réellement visible. `panelAway` ignore le panneau (célébration : il est en
 *  train de s'effacer pour laisser voir le plateau). */
/** Centre ET taille de la zone libre (fractions de fenêtre), pour la 3D. */
type ViewFocus = { x: number; y: number; w: number; h: number };

/**
 * Bord bas du bandeau, mesuré sur la boîte de mise en page : l'animation
 * d'entrée des panneaux (transform) fausse getBoundingClientRect sans faire
 * varier la boîte, et une position posée en cours d'animation resterait
 * vieille de ces 10 px — le partage de la place sous le bandeau s'en
 * trouverait faux d'autant.
 */
function headBottom(): number {
  const el = document.querySelector<HTMLElement>('.hud-top')!;
  return el.offsetTop + el.offsetHeight;
}

/**
 * Détermination de l'interface, en trois marches simples — la même quel que
 * soit l'écran (aucune détection d'appareil, aucun point d'arrêt magic) :
 * 1. les dimensions de la fenêtre seules distinguent l'ordinateur du
 *    téléphone (petit côté ≤ 520 px ; petit côté ≤ 340 px = format « poche »,
 *    par ex. 812 × 264 en paysage avec barre de navigateur) : le téléphone
 *    réduit le chrome des panneaux (labels, titre, bandeau) pour libérer
 *    l'affichage → `data-ui` / `data-mini` ;
 * 2. la zone restante sous le bandeau décide de l'organisation : paysage →
 *    côte à côte (scène à gauche, schéma à droite), portrait → empilé (scène
 *    en haut, schéma en bas) → `data-flow` ;
 * 3. la zone de tracé, à proportions fixes, décide où tombent ses marges —
 *    donc les outils et la réserve — par requête de conteneur (CSS).
 * Les attributs sont posés sur <html> ; tout le reste est du CSS.
 */
function applyUiLayout(): void {
  const w = window.innerWidth;
  const h = window.innerHeight;
  const root = document.documentElement;
  const phone = Math.min(w, h) <= 520;
  root.dataset['ui'] = phone ? 'phone' : 'desktop';
  // Format « poche » : téléphone de petit côté ≤ 340 px (paysage avec barre
  // de navigateur visible, ou portrait très étroit).
  if (phone && Math.min(w, h) <= 340) root.dataset['mini'] = 'pocket';
  else delete root.dataset['mini'];
  root.dataset['flow'] = w >= h - headBottom() - 12 ? 'columns' : 'stack';
}

function computeViewFocus(panelAway: boolean): ViewFocus {
  const r = schemaPanel.getBoundingClientRect();
  const headBottomPx = headBottom();
  const w = window.innerWidth;
  const h = window.innerHeight;
  const rightDock = document.documentElement.dataset['flow'] !== 'stack';
  if (coachReservesPanel && rightDock && document.documentElement.dataset['ui'] !== 'phone') {
    // #08 : la scène se centre « panneau déployé » alors que le panneau reste
    // effacé — le texte du didacticiel occupe exactement cette zone réservée.
    const dock = panelDockRect();
    if (dock) return { x: dock.left / 2 / w - 0.5, y: 0, w: Math.max(0.15, dock.left / w), h: 1 };
  }
  if (panelAway) {
    const bandTop = rightDock ? 0 : headBottomPx; // sous le bandeau, sinon plein écran
    return { x: 0, y: 0.5 - (bandTop + h) / 2 / h, w: 1, h: Math.max(0.15, (h - bandTop) / h) };
  }
  if (rightDock) {
    // Zone libre = bande verticale à gauche du panneau, sous aucun bandeau.
    return { x: r.left / 2 / w - 0.5, y: 0, w: Math.max(0.15, r.left / w), h: 1 };
  }
  // Petit écran : bande horizontale entre le bandeau du haut et le panneau.
  const bandTop = headBottomPx;
  const bandBottom = r.top;
  const cy = (bandTop + bandBottom) / 2;
  return { x: 0, y: 0.5 - cy / h, w: 1, h: Math.max(0.15, (bandBottom - bandTop) / h) };
}

/** Dernier centre de vue appliqué (sert de point de départ aux animations). */
let focusNow: ViewFocus = { x: 0, y: 0, w: 1, h: 1 };

function updateViewFocus(): void {
  // Le panneau ancré à droite commence sous le bandeau, où qu'il s'arrête
  // (une ou plusieurs lignes) : d'où cette variable de position haute.
  document.documentElement.style.setProperty('--panel-top', `${headBottom() + 12}px`);
  const f = computeViewFocus(schemaPanel.classList.contains('tucked'));
  focusNow = f;
  scene?.setViewFocus(f.x, f.y, f.w, f.h);
}

/**
 * Tout changement de disposition redéfinit le centre et la taille de la zone
 * libre, pour que la scène occupe toujours le plus de place visible : resize
 * de l'écran, panneaux qu'on replie, texte du bandeau qui revient à la
 * ligne… Un ResizeObserver sur les deux habillages + les événements d'écran
 * s'en assure, au plus une fois par image.
 */
let relayoutQueued = false;
function relayoutView(): void {
  if (relayoutQueued) return;
  relayoutQueued = true;
  requestAnimationFrame(() => {
    relayoutQueued = false;
    applyUiLayout();
    applyCoachLayout();
    updateViewFocus();
  });
}
window.addEventListener('resize', relayoutView);
window.addEventListener('orientationchange', relayoutView);
for (const el of [schemaPanel, document.querySelector('.hud-top')!]) {
  new ResizeObserver(relayoutView).observe(el);
}

function refresh(): void {
  const level = currentLevel();
  const result = simulate(level, simState);
  const states: Record<string, { closed?: boolean; screwed?: boolean }> = {};
  for (const c of level.components) {
    if (c.kind === 'switch') states[c.id] = { closed: simState.closed[c.id] ?? false };
    if (c.kind === 'lamp') states[c.id] = { screwed: simState.present[c.id] ?? true };
  }
  scene?.updateState(states, result.currents);
  tallyLampFlips(level, result);
  // Seul un vrai court-circuit (I(pile) > 1 A) déclenche cet avertisseur —
  // textuel, pour ne pas prêter à confusion avec un composant de la boîte.
  const shortWas = shortNow;
  shortNow = result.shortCircuit;
  if (!burn.burning) {
    warningEl.hidden = !shortNow;
    if (shortNow) {
      warningText.textContent =
        'Court-circuit ! Le courant part du + au − sans rencontrer de lampe : il devient énorme, la tension de la pile s’effondre et tes lampes s’éteignent. La pile et l’interrupteur traversés par ce courant rougissent : ils chauffent, c’est ce qui déclenche les départs de feu. Rouvre un interrupteur ou dévisse une lampe pour faire disparaître.';
    }
  }
  // Diabolique et Radiateur se jouent maintenant : instantané du court-circuit
  // (longueur des fils compris), à la seule apparition du défaut — pas à
  // chaque frame de la chauffe.
  if (shortNow && !shortWas) {
    checkAchievements({ shortCurrent: true, wireLength: wireLength(board.exportSchematic()) });
  }
  syncFireClock();
}

// --- incendie de la pile ------------------------------------------------------

/** Jauge et avertisseur à l'état courant de la chauffe. */
function renderBurnUi(): void {
  if (burn.burning) {
    burnGauge.hidden = true; // l'incendie lui-même est plus parlant que la jauge
    return;
  }
  const active = shortNow || isHeating(burn);
  burnGauge.hidden = !active;
  if (!active) return;
  burnGaugeFill.style.width = `${Math.round(100 * (1 - burnRatio(burn)))}%`;
  burnGaugeLabel.textContent = shortNow
    ? `Départ de feu dans ${Math.max(1, Math.ceil(burn.timeLeft))} s — coupe le courant !`
    : 'La pile refroidit…';
}

/**
 * Horloge de la jauge : elle tourne tant que le court-circuit dure ou que la
 * pile est encore chaude, et s'arrête quand tout est rentré dans l'ordre.
 * Le pas de temps est plafonné : un onglet laissé en arrière-plan ne doit
 * offrir ni incendie gratuit ni immunité au retour.
 */
function syncFireClock(): void {
  if (burnRaf) {
    cancelAnimationFrame(burnRaf);
    burnRaf = 0;
  }
  if (burn.burning || (!shortNow && !isHeating(burn))) {
    renderBurnUi();
    return;
  }
  burnLast = performance.now();
  const tick = (now: number): void => {
    const dt = Math.min(0.25, Math.max(0, (now - burnLast) / 1000));
    burnLast = now;
    const step = stepBurn(burn, shortNow, dt);
    burn = step.state;
    if (step.ignited) onFireTaken();
    renderBurnUi();
    if (!burn.burning && (shortNow || isHeating(burn))) burnRaf = requestAnimationFrame(tick);
    else burnRaf = 0;
  };
  burnRaf = requestAnimationFrame(tick);
}

/**
 * Le feu a pris : état bloquant, le plus pédagogique du jeu. Le plan est
 * verrouillé, les indices sont morts, les flammes envahissent la zone de
 * schéma — seule issue « Recommencer » (ou changer de niveau par le bandeau).
 */
function onFireTaken(): void {
  document.documentElement.dataset['fire'] = 'on';
  fireOverlay.hidden = false;
  board.setLocked(true);
  warningEl.hidden = false;
  warningText.textContent =
    'Ça prend feu ! À force de laisser le court-circuit débiter la pile sans lampe pour freiner le courant, fils et isolant ont pris feu : plus rien n’est récupérable.';
  hintBtn.disabled = true;
  restartBtn.hidden = false;
  const gained = checkAchievements({ fireCurrent: true }, 'now');
  if (gained.length) warningText.textContent += ` Accomplissement : ${andList(gained)} !`;
  setStatus('Incendie ! Seule issue : recommencer le niveau, ou en changer.', 'warn');
}

/** Niveau neuf = pile froide : jauge pleine, feu éteint, plan déverrouillé. */
function clearFire(): void {
  if (burnRaf) {
    cancelAnimationFrame(burnRaf);
    burnRaf = 0;
  }
  burn = initialBurn();
  shortNow = false;
  delete document.documentElement.dataset['fire'];
  fireOverlay.hidden = true;
  board.setLocked(false);
  hintBtn.disabled = false;
  warningEl.hidden = true;
  renderBurnUi();
}

// --- gestes de la boîte et compteurs d'usure ----------------------------------

/**
 * État allumé/éteint de chaque ampoule à la dernière simulation, pour compter
 * les bascules (défi Jour/nuit). À chaque geste sur la boîte, `refresh()`
 * compare l'état lumineux avant/après : une cascade (dévisser en série,
 * interrupteur qui coupe une branche) compte ampoule par ampoule. Les autres
 * rafraîchissements (entrée de niveau, recommencer…) ne font que reposer la
 * référence, sans rien compter.
 */
let lampOnState: Record<string, boolean> = {};
let lampTallyWindow = false;

/** Un geste vient d'avoir lieu dans la boîte : la prochaine diff est comptée. */
function openLampWindow(): void {
  lampTallyWindow = true;
}

function tallyLampFlips(level: LevelDef, result: SimResult): void {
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

/** Tourner un interrupteur de la boîte (ou le faire tomber en fire-test). */
function flipSwitch(id: string): void {
  if (burn.burning) return; // l'incendie est bloquant : plus de geste utile
  simState.closed[id] = !simState.closed[id];
  addTally('switchFlips', 1);
  openLampWindow();
  refresh();
}

/** Visser / dévisser une ampoule de la boîte. */
function flipLamp(id: string): void {
  if (burn.burning) return;
  coachFeed({ kind: 'toggle-lamp' });
  simState.present[id] = !simState.present[id];
  openLampWindow();
  refresh();
}

/**
 * Incrémenter un compteur cumulé, le persister et tendre le catalogue
 * d'accomplissements à la nouvelle valeur (fanfare seulement au franchissement).
 */
function addTally(kind: keyof Tally, n: number): void {
  progress.tally[kind] += n;
  saveProgress();
  checkAchievements({});
}

// --- découverte « objet trouvé » ------------------------------------------------
/**
 * Jalons matériels qui ne se « trouvent » pas à la caméra : la 2ᵉ douille et
 * le 1ᵉʳ interrupteur arrivent trop tôt et trop modestement pour le voyage ;
 * eux gardent la carte de l'écran des primes.
 */
const DISCOVERY_EXEMPT = new Set(['ampoule-2', 'interrupteur-1']);

/**
 * Clés des objets à mettre en scène pour le niveau `nextIdx` : premières fois
 * matérielles (ampoules, interrupteurs) pas encore acquises, hors exceptions.
 */
function stagedDiscoveryKeys(nextIdx: number): string[] {
  const nextLevel = LEVELS[nextIdx];
  if (!nextLevel) return [];
  return (MILESTONES.get(nextLevel.id) ?? []).filter(
    (k) =>
      !DISCOVERY_EXEMPT.has(k) &&
      (k.startsWith('ampoule-') || k.startsWith('interrupteur-')) &&
      !progress.collection.includes(k),
  );
}

interface PendingDiscovery {
  keys: string[];
  names: string;
}

/** Réplique posée sur la planche (calculée à chaque scène construite) et
 *  garde anti double-départ du vol. */
let pendingDiscovery: PendingDiscovery | null = null;
let discoveryRunning = false;

/** Pose sur la planche du plateau la réplique de l'objet à débloquer au
 *  niveau suivant ; le vol, lui, ne partira qu'au clic sur « Niveau suivant ». */
function stagePendingDiscovery(): void {
  pendingDiscovery = null;
  if (!scene) return;
  const staged = stagedDiscoveryKeys(idx + 1);
  if (!staged.length) return;
  scene.stageDiscovery(
    staged.map((k) => ({
      kind: k.startsWith('ampoule') ? ('lamp' as const) : ('switch' as const),
      variant: collectibleMeta(k).variant,
    })),
  );
  pendingDiscovery = { keys: staged, names: andList(staged.map((k) => collectibleMeta(k).name)) };
}

/**
 * Bouton « Niveau suivant » (modale de résultat ou plateau terminé) : quand
 * une réplique « objet trouvé » est posée sur la planche, la caméra fait
 * d'abord le voyage jusqu'à elle — l'objet est octroyé dès le départ du vol,
 * l'album en porte la pastille — puis le niveau s'enchaîne. La navigation
 * libre (flèches, grille) n'a pas droit à la mise en scène : la moisson de
 * l'album à l'entrée du niveau y pourvoit.
 */
function gotoNextLevel(): void {
  const from = idx;
  if (discoveryRunning) return;
  const staged = pendingDiscovery;
  const sc = scene;
  if (!staged || !sc) {
    setLevel(from + 1);
    return;
  }
  const targetIdx = from + 1;
  discoveryRunning = true;
  pendingDiscovery = null;
  // Octroi silencieux : la pièce est à toi dès que la caméra part la chercher.
  progress.collection = COLLECTIBLE_KEYS.filter(
    (k) => progress.collection.includes(k) || staged.keys.includes(k),
  );
  saveProgress();
  updateAlbumBadge();
  const note = $('discovery-note');
  note.textContent = `Tu as trouvé : ${staged.names} ! Tu t'en serviras dès le niveau ${targetIdx + 1}.`;
  note.hidden = false;
  let done = false;
  const finish = (): void => {
    if (done) return;
    done = true;
    window.removeEventListener('pointerdown', finish);
    window.removeEventListener('keydown', finish);
    note.hidden = true;
    sc.skipDiscovery();
    discoveryRunning = false;
    setLevel(targetIdx);
  };
  // Un clic, un geste ou une touche passe le vol comme sa portion de garde :
  // la mise en scène ne retient jamais le joueur contre son gré.
  window.addEventListener('pointerdown', finish);
  window.addEventListener('keydown', finish);
  void sc.flyToDiscovery(2600).then(() => window.setTimeout(finish, 1900));
}

function buildScene(): void {
  const level = currentLevel();
  scene?.dispose();
  scene = createScene3D(scenePane as HTMLElement, {
    backdrop: progress.backdrop ?? 'atelier',
    onToggleSwitch: (id) => flipSwitch(id),
    onToggleLamp: (id) => flipLamp(id),
    onOrbit: () => coachFeed({ kind: 'orbit' }),
    onZoom: () => coachFeed({ kind: 'zoom' }),
    onComponentClick: () => {
      coachFeed({ kind: 'click-part' });
      if (!solved) setStatus('Continue à observer : ton schéma se vérifie tout seul dès qu’il est complet.', '');
    },
  });
  const counts: Record<string, number> = {};
  for (const c of level.components) counts[c.kind] = (counts[c.kind] ?? 0) + 1;
  const seen: Record<string, number> = {};
  for (const c of level.components) {
    const i = seen[c.kind] ?? 0;
    seen[c.kind] = i + 1;
    const pos = componentPos(i, counts[c.kind] ?? 1, c.kind);
    if (c.kind === 'lamp') scene.registerLamp(c, pos, () => {}, i + 1);
    else if (c.kind === 'switch') scene.registerSwitch(c, pos, () => {}, i + 1);
    else scene.registerBattery(c, pos, [1, 0, 0]);
  }
  // Toutes les pièces sont vissées : le bois se taille au ras du circuit, se
  // perce trou par trou, et le couvercle vient fermer la boîte par-dessus.
  scene.sealLayout();
  if (solved) scene.revealWires(level.links.map(([a, b]) => [a, b] as [string, string]), 1500, undefined, 0, level.components);
  refresh();
  updateViewFocus(); // la nouvelle scène doit connaître la zone libre de l'écran
  stagePendingDiscovery();
}

/**
 * Récompenses du niveau : quatre emplacements toujours visibles dans le
 * panneau (critères annoncés à l'avance, état vide neutre — jamais rouge).
 */
interface RewardSpec {
  key: RewardKey;
  icon: 'bulb' | 'medal';
  label: string;
  /** Critère, affiché tant que la récompense n'est pas obtenue. */
  criterion: string;
}

const REWARD_NAMES: Record<RewardKey, string> = {
  success: 'Ampoule « Réussi »',
  'no-help': 'Ampoule « Sans aide »',
  wire: 'Badge « Économie de fils »',
  norms: 'Badge « Aux normes »',
};

function rewardSpecs(level: LevelDef): RewardSpec[] {
  const specs: RewardSpec[] = [
    { key: 'success', icon: 'bulb', label: 'Réussi', criterion: 'Ampoule : trouve le bon schéma.' },
    { key: 'no-help', icon: 'bulb', label: 'Sans aide', criterion: 'Ampoule : réussis sans ouvrir d’indice.' },
  ];
  if (level.wireTarget !== undefined) {
    const t = level.wireTarget;
    // Objectif « 0 fil » atteignable (bornes qui se touchent) : le critère
    // s'écrit en positif, sinon le badge annoncerait « au plus 0 » bizarrement.
    const zero = t <= 0;
    specs.push({
      key: 'wire',
      icon: 'medal',
      label: zero ? 'Fils = 0' : `Fils ≤ ${t}`,
      criterion: zero
        ? 'Badge : termine sans poser le moindre carreau de fil — toutes les bornes doivent se toucher. Astuce : fais coïncider tes traits avec ceux du copain invisible.'
        : `Badge : termine avec au plus ${t} carreau${t > 1 ? 'x' : ''} de fil. Astuce : fais coïncider tes traits avec ceux du copain invisible.`,
    });
  }
  specs.push({
    key: 'norms',
    icon: 'medal',
    label: 'Aux normes',
    criterion:
      'Badge : un tracé sans faute — pas de superposition, pas de segment en trop, aucun bout de fil qui pend, aucun coude évitable. La longueur ne compte pas.',
  });
  return specs;
}

function renderRewardSlots(): void {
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

function updateRewardCounter(): void {
  rewardCounterN.textContent = String(rewardCount(Object.values(progress.rewards)));
}

/** Flèches du bandeau : on ne peut aller qu'aux niveaux débloqués. */
function updateNavButtons(): void {
  ($('level-prev') as HTMLButtonElement).disabled = idx === 0;
  ($('level-next') as HTMLButtonElement).disabled = !isUnlocked(idx + 1);
}

function setLevel(next: number): void {
  idx = Math.min(Math.max(next, 0), LEVELS.length - 1);
  progress.level = idx;
  saveProgress();
  stopCelebration();

  const level = currentLevel();
  solved = progress.solved.includes(level.id);
  hintsShown = 0;
  interventionSeen.clear(); // le compteur d'accompagnement repart par niveau
  filetLevelReset(); // le filet § 5 aussi : horloges, halos et fenêtres se rangent
  board.showSuggestedWire(null);
  aidUsed = false;
  clearFire(); // chaque niveau démarre pile froide : jauge pleine, plan libre
  renderRewardSlots();
  updateRewardCounter();
  titleEl.textContent = `${idx + 1}/${LEVELS.length} — ${level.title}`;
  promptEl.textContent = level.prompt;
  hintList.replaceChildren();
  hintList.hidden = true; // les indices ne réapparaîtront qu'au premier clic
  hintCountEl.textContent = String(level.hints.length);
  hintBtn.hidden = false;
  updateNavButtons();

  simState = initialSimState(level);
  board.load(progress.schemas[level.id] ?? null);
  // La palette est limitée aux composants réellement présents dans la boîte.
  required = { battery: 0, switch: 0, lamp: 0 };
  for (const c of level.components) required[c.kind]++;
  board.setComponentBudget(required);
  buildScene();

  if (solved) {
    setStatus('Défi réussi : compare le câblage révélé avec ton schéma.', 'ok');
    nextBtn.hidden = !isUnlocked(idx + 1);
    restartBtn.hidden = false;
    setCheckState('ok', true);
  } else {
    setStatus('', '');
    nextBtn.hidden = true;
    restartBtn.hidden = true;
    // Reprendre un schéma en cours : la pastille reflète l'état sans toast.
    checkState = 'count';
    runCheck(board.exportSchematic(), true);
  }
  resetPrizes(); // les file et carte d'un niveau quitté ne suivent pas
  coachObjective = null; // la ligne d'objectif #08 ne suit pas au niveau suivant
  openingJustDone = false; // #16 : le didacticiel de la fenêtre ne survit pas au voyage
  // #17/#22 : la vitrine « première découverte » réserve sa clé — la moisson
  // ne la distribue pas avant la fermeture, pour que la vitrine se rejoue si
  // l'élève recharge sans la voir.
  window.clearTimeout(entryVitrineTimer);
  entryVitrineTimer = 0;
  pendingEntryVitrine = pickEntryVitrine();
  harvestCollectibles(pendingEntryVitrine?.key ?? null);
  checkAchievements({}, 'hold'); // paliers d'étapes : le simple fait d'atteindre le niveau compte
  applyOpeningStage();
  renderCoach();
  if (!openingRunning()) {
    if (pendingEntryVitrine) {
      // La fiche pourvoyeuse (#18/#23) et l'écran des primes attendront la
      // fermeture de la vitrine : une seule pédagogie à la fois.
      armEntryVitrine();
    } else {
      maybeAutoOpenTutorial();
      // Écran des récompenses « à l'accès » : seulement une fois le chargement
      // stabilisé (scène posée, animation d'entrée du panneau terminée).
      schedulePrizeFlush(1100);
    }
  }
}

/**
 * Récolte de l'album : en temps normal les pièces du niveau N sont présentées
 * **à la fin du niveau N-1** (voir `presentNextMilestones`) ; celle-ci est la
 * assurance tous chemins. Elle ajoute rétroactivement et **silencieusement**
 * les jalons déjà derrière nous (sauvegarde ancienne, saut par la grille) ;
 * seules les « premières fois » du niveau courant — qu'on ne découvre donc
 * qu'en y entrant directement — méritent l'écran plein écran. L'affichage
 * est cadencé par `setLevel` (file en attente, flush après stabilisation du
 * chargement). `reserveKey` : clé du niveau courant que la vitrine #17/#22
 * s'est réservée — ni récoltée ni cartée, elle attend la fermeture.
 */
function harvestCollectibles(reserveKey: string | null = null): void {
  const owned = new Set(progress.collection);
  for (let i = 0; i < idx; i++) for (const k of MILESTONES.get(LEVELS[i]!.id)!) owned.add(k);
  const fresh: string[] = [];
  for (const k of MILESTONES.get(LEVELS[idx]!.id)!) {
    if (!owned.has(k) && k !== reserveKey) {
      owned.add(k);
      fresh.push(k);
    }
  }
  const next = COLLECTIBLE_KEYS.filter((k) => owned.has(k));
  const grew = next.length !== progress.collection.length;
  if (grew) {
    progress.collection = next;
    saveProgress();
  }
  if (fresh.length === 0) return;
  updateAlbumBadge();
  queuePrizes(fresh.map((k) => collectiblePrize(k, undefined)), -1);
}

/** Carte de collection pour l'écran des récompenses (`nextTitle` : le niveau
 *  d'emploi, quand on présente la pièce avant d'y entrer). */
function collectiblePrize(key: string, nextTitle: string | undefined): Prize {
  const meta = collectibleMeta(key);
  return {
    kind: 'pièce',
    icon: meta.icon,
    title: meta.name,
    desc: meta.desc,
    collectible: true,
    note: nextTitle ? `Tu t'en serviras dès le niveau suivant : « ${nextTitle} ».` : undefined,
  };
}

/**
 * Récompenses d'après-niveau : les jalons du niveau **suivant** sont récoltés
 * et présentés à la validation du niveau courant — la pièce est montrée
 * juste avant le niveau qui l'utilise, le lien se fait de lui-même. Sauf les
 * objets « mis en scène » (voir `gotoNextLevel`) : ceux-ci ne font pas carte,
 * ils se trouvent à la caméra quand on enchaîne.
 */
function presentNextMilestones(): void {
  const nextLevel = LEVELS[idx + 1];
  if (!nextLevel) return;
  const fresh = (MILESTONES.get(nextLevel.id) ?? []).filter((k) => !progress.collection.includes(k));
  const staged = new Set(stagedDiscoveryKeys(idx + 1));
  // #17/#22 : la clé que la vitrine d'entrée présentera ne fait pas carte.
  const vitrineKey =
    progress.opening === 'off' ? null : openingEntryVitrine(nextLevel.id, new Set(progress.collection));
  const keys = fresh.filter((k) => !staged.has(k) && k !== vitrineKey);
  if (!keys.length) return;
  progress.collection = COLLECTIBLE_KEYS.filter((k) => progress.collection.includes(k) || keys.includes(k));
  saveProgress();
  updateAlbumBadge();
  queuePrizes(keys.map((k) => collectiblePrize(k, nextLevel.title)), -1);
}

/** « A, B et C » pour les fanfares. */
function andList(names: string[]): string {
  return names.length === 1 ? names[0]! : `${names.slice(0, -1).join(', ')} et ${names[names.length - 1]}`;
}

/**
 * Accomplissements : évalue le catalogue (src/game/achievements.ts) sur
 * l'état persisté + l'instantané `extra` de ce qui vient de se passer
 * (validation, court-circuit, feu…). Les nouveautés sont persistées
 * immédiatement et présentées sur l'écran plein écran des récompenses :
 * `when = 'now'` les fait défiler après un court délai (l'activité en cours
 * se termine), `when = 'hold'` les met en file sans déclencher l'affichage
 * (l'appelant cadence : après la modale de résultat, après stabilisation du
 * chargement d'un niveau). Renvoie les noms débloqués.
 */
function checkAchievements(extra: Partial<AchievementContext> = {}, when: 'now' | 'hold' = 'now'): string[] {
  const fresh = evaluateAchievements(
    {
      rank: idx + 1,
      solvedCount: progress.solved.length,
      solvedTotal: LEVELS.length,
      solvedCurrent: false,
      aidUsed: false,
      wireLength: 0,
      shortCurrent: false,
      fireCurrent: false,
      tutorialAll: progress.tutorial.length >= TUTORIAL_PAGES.length,
      collectionAll: progress.collection.length >= COLLECTIBLE_KEYS.length,
      lampFlips: progress.tally.lampFlips,
      rotations: progress.tally.rotations,
      switchFlips: progress.tally.switchFlips,
      didacSceneFinished: didacSceneDone,
      didacSchemaFinished: didacSchemaDone,
      ...extra,
    },
    progress.achievements,
  );
  if (!fresh.length) return [];
  progress.achievements = normalizeEarned([...progress.achievements, ...fresh]);
  saveProgress();
  const names = fresh.map((id) => ACHIEVEMENTS.find((a) => a.id === id)!.name);
  queuePrizes(
    fresh.map((id) => {
      const a = ACHIEVEMENTS.find((x) => x.id === id)!;
      return { kind: 'accomplissement', icon: a.icon, title: a.name, desc: a.desc };
    }),
    when === 'now' ? 400 : -1,
  );
  return names;
}

/** Recommencer le niveau courant : schéma vidé, boîte refermée, succès retiré
 *  jusqu'à une nouvelle validation. Les récompenses déjà obtenues restent
 *  acquises (acquisition définitive, motivation de maîtrise). */
function restartLevel(): void {
  const level = currentLevel();
  delete progress.schemas[level.id];
  progress.solved = progress.solved.filter((id) => id !== level.id);
  saveProgress();
  setLevel(idx);
  setStatus('Niveau relancé : la boîte est refermée, à toi de rejouer !', '');
}

/** Libellé court de la pastille + message explicatif (toast) par état. */
// --- Accompagnement : l'élève qui bute en boucle est pris en charge ---------

/**
 * Filet de sécurité contre le découragement : quand un même état d'erreur
 * revient **deux fois** dans un niveau (le joueur recommence le même schéma
 * faux), une carte conseil s'ouvre au-dessus du plan — plus riche que le
 * toast : elle propose la fiche du tutoriel qui explique la notion, et, si le
 * câblage de référence tient sur les pièces déjà posées, un « fil jumeau » :
 * un fil en pointillés dorés à reproduire sur le plan. La première occurrence
 * d'une erreur reste traitée par la puce et le toast (CHECK_UI) : on ne gronde
 * pas au premier faux pas.
 */
const interventionSeen = new Map<string, number>();
let interventionOpen = false;
let interventionRestoreCoach = false;

/**
 * Solution de placement de chaque niveau (même fixture que les tests E2E) :
 * chargée à la demande seulement — un élève qui n'a jamais hésité ne la
 * télécharge pas (faisceau séparé).
 */
type TwinSolution = {
  components: Array<{ kind: string; x: number; y: number; rot: number }>;
  wires: Array<{ a: Point; b: Point }>;
};
let wireTargetsP: Promise<Record<string, { solution: TwinSolution }>> | null = null;
function wireTargets(): Promise<Record<string, { solution: TwinSolution }>> {
  if (!wireTargetsP) {
    wireTargetsP = import('../tests/fixtures/wire-targets.json').then(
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
async function twinWire(index?: number): Promise<[Point, Point] | null> {
  try {
    const sol = (await wireTargets())[currentLevel().id]?.solution;
    if (!sol) return null;
    const mine = board.exportSchematic();
    const sig = (arr: TwinSolution['components']) =>
      arr.map((c) => `${c.kind}@${c.x},${c.y},${c.rot}`).sort().join('|');
    if (sig(mine.components) !== sig(sol.components)) return null;
    const covered = (w: { a: Point; b: Point }): boolean =>
      mine.wires.some(
        (m) => (samePoint(m.a, w.a) && samePoint(m.b, w.b)) || (samePoint(m.a, w.b) && samePoint(m.b, w.a)),
      );
    const pointed = index === undefined ? undefined : sol.wires[index];
    const missing = pointed && !covered(pointed) ? pointed : sol.wires.find((w) => !covered(w));
    return missing ? [{ ...missing.a }, { ...missing.b }] : null;
  } catch {
    return null;
  }
}

function intervention(kind: CheckState): void {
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
  if (checkState !== kind) {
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
        saveProgress();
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
      aidUsed = true; // un fil offert compte comme un indice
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

function closeIntervention(): void {
  if (!interventionOpen) return;
  interventionOpen = false;
  coachCardEl.hidden = true;
  if (interventionRestoreCoach) renderCoach();
}

// Le bouton × est recréé à chaque ouverture (replaceChildren) : c'est la carte
// qui écoute, par délégation, sinon le clic viserait un bouton détaché.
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

// --- Filet § 5 : veille, fenêtre « bloqué » et visite guidée -----------------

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
 */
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

/** Le plan est-il vide (aucun symbole, aucun fil) ? */
function planIsEmpty(): boolean {
  const s = board.exportSchematic();
  return s.components.length === 0 && s.wires.length === 0;
}

/** Une fenêtre ou un calque occupe-t-il l'écran ? Le filet attend son tour. */
function screenBusy(): boolean {
  return (
    !prizeOverlay.hidden ||
    resultModal.classList.contains('open') ||
    albumModal.classList.contains('open') ||
    tutorialModal.classList.contains('open') ||
    levelModal.classList.contains('open') ||
    filetModal.classList.contains('open') ||
    impasseModal.classList.contains('open') ||
    !vitrineEl.hidden ||
    interventionOpen
  );
}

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
  if (filetFocusEl && filetFocusEl !== coachTargetEl) filetFocusEl.classList.remove('coach-target');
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
document.addEventListener('pointerdown', filetGesture, true);
document.addEventListener('keydown', filetGesture, true);
document.addEventListener('wheel', filetGesture, { capture: true, passive: true });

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
  saveProgress();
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
    saveProgress();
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
  saveProgress();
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
  saveProgress();
  board.load(null);
  board.showSuggestedWire(null);
  aidUsed = true; // une boîte ouverte est l'aide suprême : « Sans aide » s'envole
  filetGuideOn = true;
  // La boîte s'ouvre vraiment : deux tours de vis, le couvercle sort du
  // champ, et seulement alors les fils se tracent sous les yeux.
  void scene?.removeCover();
  scene?.revealWires(level.links.map(([a, b]) => [a, b] as [string, string]), 1500, undefined, 1600, level.components);
  setStatus('La boîte est ouverte : reproduis sur le plan les fils qui brillent, un par un.', '');
  void wireTargets().then((all) => {
    const first = all[level.id]?.solution.wires[0];
    if (!first || solved || currentLevel().id !== level.id) return;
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
  saveProgress();
  if (wantsImpasseVisit({ fails: failStreak, emptyMs: 0, seen: progress.help.impasseSeen.includes(id) })) {
    offerImpasse(); // l'impasse est une sortie plus franche que la fenêtre : prioritaire
    return;
  }
  if (wantsStuckModal({ count, modalSeen: progress.help.modalSeen.includes(id), off: progress.help.off })) {
    offerStuck();
  }
}

/** Tick d'horloge du filet : veille d'inactivité et plan vide de 2 minutes. */
function filetTick(): void {
  if (openingRunning() || solved || burn.burning) return;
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
  if (impassePending && wantsImpasseVisit({ fails: failStreak, emptyMs: 0, seen: progress.help.impasseSeen.includes(id) })) {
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
  if (idleWatchEnabled(idx) && coachEl.hidden) {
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

const CHECK_UI: Record<CheckState, { label: string; toast: string }> = {
  count: {
    label: 'À compléter',
    toast: 'Compte les composants de la boîte et pose-les tous sur la grille : le schéma se vérifie dès qu’il est complet.',
  },
  dangling: {
    label: 'Boucle à fermer',
    toast: 'Ton schéma n’est pas une boucle fermée : une borne n’est reliée à rien. Deux bornes qui se touchent sont déjà reliées.',
  },
  topology: {
    label: 'Branchement à revoir',
    toast: 'Pas encore ça : compare les cheminements du courant (série ou branchements) avec tes observations.',
  },
  ok: { label: 'Bon schéma !', toast: '' },
};

function setCheckState(next: CheckState, silent: boolean): void {
  // Arbitrage § 4.3-① : pendant le script d'ouverture, le filet § 5 se tait —
  // les gestes d'apprentissage du #10 font des « erreurs » voulues que le
  // conseil viendrait contredire. La pastille d'état reste, elle, véridique.
  if (openingRunning()) silent = true;
  const changed = next !== checkState;
  checkState = next;
  checkChip.dataset['state'] = next;
  checkLabel.textContent = CHECK_UI[next].label;
  // Le fil jumeau n'a de sens que pendant l'impasse : il s'efface dès qu'on
  // quitte l'état « boucle à fermer » — sauf pendant une visite guidée, où le
  // fantôme doit survivre le temps que l'élève rebâtisse. Et l'élève qui butte
  // en boucle reçoit le conseil (intervention) — jamais au chargement silencieux
  // d'un niveau.
  if (next === 'ok') {
    failStreak = 0; // une copie juste clôt toute série d'échecs
    filetGuideOn = false;
  }
  if (next !== 'dangling' && !filetGuideOn) board.showSuggestedWire(null);
  if (changed && !silent && next !== 'ok') {
    intervention(next);
    // Filet § 5 : mêmes occurrences que § 3 — « À compléter » (composants
    // encore manquants) est un chantier normal, pas une erreur à compter.
    if (next !== 'count') filetOccurrence();
  }
  if (!changed || silent) return;
  // Toast uniquement quand l'état *change* : le joueur n'est pas répété
  // à chaque coup de fil alors que rien de nouveau n'est appris. Différé d'un
  // tour de boucle : le message propre au geste (palette épuisée…) passe
  // d'abord, l'explication du schéma — plus utile — a le dernier mot.
  const toast = CHECK_UI[next].toast;
  if (toast) {
    window.setTimeout(() => {
      if (checkState === next) setStatus(toast, 'warn');
    }, 0);
  }
}

/**
 * Vérification automatique : appelée à chaque trait du plan.
 * Tant que les composants de la boîte ne sont pas tous posés, rien n'est
 * invalidé (« incomplet » silencieux) ; dès qu'ils y sont, chaque changement
 * est confronté au comportement observé (validation topologique).
 */
function runCheck(schematic: Schematic, silent = false): void {
  if (solved || burn.burning) return; // feu pris : plus de vérification, plus d'espoir
  // Session de didacticiel : le plan est un terrain d'entraînement, jamais une
  // copie à corriger. On ne valide rien (et on ne résout pas le niveau 1 par
  // chance en plein drill) tant que la séquence tient le plan.
  if (tutorialSession) return;
  const level = currentLevel();
  const counts = componentCounts(schematic);
  for (const kind of ['battery', 'switch', 'lamp'] as const) {
    if (counts[kind] !== required[kind]) {
      setCheckState('count', silent);
      return;
    }
  }
  const status = validateSchematic(schematic, level);
  if (status === 'ok') {
    solved = true;
    // Le panneau va s'effacer : on recadre d'abord la vue sur l'écran entier
    // (sans panneau), pour la photo ET pour la célébration derrière la modale.
    const away = computeViewFocus(true);
    focusNow = away;
    scene?.setViewFocus(away.x, away.y, away.w, away.h);
    // La choreographie d'ouverture : le premier geste est celui des vis.
    // Le cliché « boîte fermée » ci-dessous est tiré à la frame 0 — le
    // couvercle est encore posé, les fils encore cachés (portée de tracé 0).
    void scene?.removeCover(1600);
    // Le câblage est d'abord posé, encore caché (portée de tracé 0) : la
    // photo « boîte fermée » ci-dessous encadre ainsi exactement la même
    // boîte englobante que la photo « câblage révélé », cadrage identique à
    // la bascule de la modale. Le tracé ne démarre qu'une fois le couvercle
    // dehors (1,6 s) : le bois d'abord, les fils ensuite — puis les fils
    // **groupe par groupe** (les dérivations ensemble, même départ même
    // arrivée), et la fenêtre de résultat n'a droit de se poser qu'une fois
    // le dernier trait fini : c'est `onDone` qui la commande, plus une
    // horloge au petit bonheur qui la posait sur un tracé inachevé.
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const openModal = (): void => {
      showResultModal(finishedIdx, photo, gained, wireScore);
    };
    scene?.revealWires(
      level.links.map(([a, b]) => [a, b] as [string, string]),
      reduced ? 0 : 2400,
      // Câblage entièrement tracé : deuxième cliché, que la modale montrera
      // quand on cliquera sur la boîte pour « lever » les fils, puis la
      // fenêtre se pose enfin (un battement de silence entre les deux).
      () => {
        resultRevealedPhoto = scene?.capturePhoto() ?? '';
        celebrateTimers.push(window.setTimeout(openModal, reduced ? 250 : 400));
      },
      reduced ? 0 : 1600,
      level.components,
    );
    if (!scene) {
      // Pas de scène (jamais en pratique) : rien ne trace, la modale vient
      // directement après la célébration.
      celebrateTimers.push(window.setTimeout(openModal, reduced ? 400 : CELEBRATE_MS + 300));
    }
    // Photo du plateau TEL QU'IL ÉTAIT (boîte encore fermée) : la modale de
    // résultat la montrera pendant que le câblage se révèle en 3D.
    const photo = scene?.capturePhoto() ?? '';
    resultRevealedPhoto = ''; // la révélation en cours le rechargera en fin d'animation
    const finishedIdx = idx;
    if (!progress.solved.includes(level.id)) progress.solved.push(level.id);
    // Résoudre le niveau prouve que l'interface est maîtrisée : le didacticiel
    // guidé n'a plus lieu d'être, même s'il était encore en cours.
    if (!progress.coach) {
      progress.coach = true;
      coach.skip();
      renderCoach();
    }
    // Le script d'ouverture s'achève avec le niveau 1 réussi (les étapes #14+
    // de la récompense appartiennent au jeu normal).
    if (openingActive(progress.opening)) {
      progress.opening = 'done';
      openingJustDone = true; // #16 : la fenêtre de résultat prend le relais
      // Rend plateau, indices et file à la scène révélée ; le panneau reste
      // effacé, la célébration et la modale de résultat s'en chargent.
      applyOpeningStage({ panelReturn: false });
    }
    // Les notions « pourvues » par ce niveau sont débloquées définitivement
    // (un « Recommencer » ne les retire pas, comme les récompenses).
    for (const p of TUTORIAL_PAGES) {
      if (p.levelId === level.id && !progress.tutorial.includes(p.id)) progress.tutorial.push(p.id);
    }
    // Récompenses : union avec celles déjà acquises (un « Recommencer » ne
    // les retire jamais), puis célébration de ce qui vient d'être débloqué.
    const fresh = evaluateRewards(schematic, {
      validated: true,
      aidUsed,
      wireTarget: level.wireTarget,
    });
    // Score « Économie de fils » de la copie vainqueure, rappelé dans la
    // fenêtre de résultat (obtenu / cible).
    const wireScore = wireLength(schematic);
    const before = progress.rewards[level.id] ?? {};
    progress.rewards[level.id] = mergeRewards(before, fresh);
    saveProgress();
    const gained = [...fresh].filter((k) => !before[k]);
    renderRewardSlots();
    updateRewardCounter();
    nextBtn.hidden = !isUnlocked(idx + 1);
    restartBtn.hidden = false;
    updateNavButtons(); // le niveau suivant vient de se débloquer
    // Accomplissements de la copie (Économe, Spaghetti, Major…) et pièces du
    // niveau suivant : mis en file, l'écran plein écran passera à l'ouverture
    // de la modale de résultat (voir showResultModal), après la célébration.
    checkAchievements({ solvedCurrent: true, wireLength: wireScore, aidUsed }, 'hold');
    presentNextMilestones();
    setStatus(
      'Bravo, c’est le bon schéma ! La boîte s’ouvre : le câblage se pose à la surface du plateau.',
      'ok',
    );
    celebrate(); // panneau qui s'efface, caméra recentrée, confettis : 2 s
    // (La modale de résultat ne se pose qu'à la fin du tracé — voir
    // `revealWires` plus haut, son `onDone` la libère.)
    setCheckState('ok', true); // le toast « Bravo » suffit, pas de doublon
    return;
  }
  setCheckState(status === 'count' ? 'count' : status, silent);
}

function showHint(): void {
  const level = currentLevel();
  if (hintsShown >= level.hints.length) return;
  const hint = level.hints[hintsShown]!;
  hintsShown++;
  aidUsed = true;
  hintCountEl.textContent = String(level.hints.length - hintsShown);
  const li = document.createElement('li');
  li.textContent = hint.text;
  hintList.appendChild(li);
  hintList.hidden = false; // la liste ne devient visible qu'au premier indice
  if (hint.reveal === 'wire') {
    const link = level.links[hintsShown - 1] ?? level.links[0];
    if (link) {
      parseTerminal(link[0]!);
      scene?.flashWire(link[0]!, link[1]!);
    }
    // Le flash 3D ne fonctionne que boîte déjà ouverte : l'indice dessine
    // aussi son fil sur le plan 2D, en ghost pointillé — sinon il promet
    // « voici ce fil » sans jamais rien montrer.
    void twinWire(hintsShown - 1).then((twin) => {
      if (twin) board.showSuggestedWire(twin);
    });
  } else if (hint.reveal === 'all' && !solved) {
    setStatus('Indice : la boîte souvre et montre tout le câblage. Reproduis-le sur le plan.', '');
    void scene?.removeCover();
    scene?.revealWires(level.links.map(([a, b]) => [a, b] as [string, string]), 1500, undefined, 1600, level.components);
  }
  if (hintsShown >= level.hints.length) hintBtn.hidden = true;
}

// --- décor ------------------------------------------------------------------

const backdropSelect = $('backdrop-select') as HTMLSelectElement;
for (const name of BACKDROPS) {
  const opt = document.createElement('option');
  opt.value = name;
  opt.textContent = BACKDROP_LABELS[name];
  backdropSelect.appendChild(opt);
}

/** Le thème CSS (couleurs du HUD et du schéma) suit l'ambiance 3D. */
function applyTheme(name: BackdropName): void {
  document.documentElement.dataset['backdrop'] = name;
}

backdropSelect.value = progress.backdrop ?? 'atelier';
applyTheme(backdropSelect.value as BackdropName);
backdropSelect.addEventListener('change', () => {
  coachFeed({ kind: 'backdrop' });
  const name = backdropSelect.value as BackdropName;
  progress.backdrop = name;
  saveProgress();
  scene?.setBackdrop(name);
  applyTheme(name);
});

// --- choix des niveaux (fenêtre modale) --------------------------------------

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
    const state = isSolved ? 'réussi' : locked ? 'verrouillé' : i === idx ? 'en cours' : 'à jouer';

    const card = document.createElement('button');
    card.type = 'button';
    card.className = `level-card${isSolved ? ' solved' : ''}${locked ? ' locked' : ''}${i === idx ? ' current' : ''}`;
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

levelModal.addEventListener('click', (e) => {
  if (e.target === levelModal) closeLevelModal();
});
$('level-modal-close').addEventListener('click', closeLevelModal);
document.addEventListener('keydown', (e) => {
  if (e.key !== 'Escape') return;
  // L'écran des récompenses est au-dessus de toutes les fenêtres : Échap y
  // feuillette la carte (gestionnaire dédié) et ne doit pas fermer dans son
  // dos la modale de résultat sur laquelle le joueur reviendra.
  if (!prizeOverlay.hidden) return;
  // Échap ferme d'abord la fenêtre du dessus (filet, résultat, album, tutoriel, niveaux).
  if (filetModal.classList.contains('open')) closeStuck();
  else if (impasseModal.classList.contains('open')) closeImpasse();
  else if (resultModal.classList.contains('open')) closeResultModal();
  else if (albumModal.classList.contains('open')) closeAlbum();
  else if (tutorialModal.classList.contains('open')) closeTutorial();
  else closeLevelModal();
});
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

// --- tutoriel (fenêtre par pages de notion, débloquées par les niveaux) -------

const tutorialModal = $('tutorial-modal');
const tutorialBtn = $('tutorial-btn') as HTMLButtonElement;
const tutorialChips = $('tutorial-chips');
const tutorialPageEl = $('tutorial-page');
const tutorialNote = $('tutorial-note');
const tutorialPrevBtn = $('tutorial-prev') as HTMLButtonElement;
const tutorialNextBtn = $('tutorial-next') as HTMLButtonElement;
let tutorialIdx = 0;
/**
 * Bascule de présentation sur les pages qui proposent deux formes du même
 * circuit (dérivation) : false = forme principale, true = variante « alt ».
 * La scène 3D et la figure basculent toujours ensemble — c'est la leçon.
 */
let tutorialAlt = false;
/**
 * Mode « découverte » : la fenêtre s'est ouverte toute seule au début d'un
 * niveau pourvoyeur jamais achevé. On ne présente alors QUE les pages de ce
 * niveau — un niveau peut pourvoir plusieurs notions d'affilée (l1 en porte
 * trois) ; les autres pages, même déjà débloquées, restent verrouillées le
 * temps de la découverte. Une fermeture suivie d'une réouverture depuis le
 * bouton « Tutoriel » rend la bibliothèque complète (mode consultation).
 */
let tutorialIntro = false;
/**
 * Pages accessibles pendant la découverte (fanfare #06, acquisition) : la
 * trouvaille vaut plusieurs notions d'un coup — la fenêtre les parcourt
 * toutes dans **l'ordre pédagogique annoncé** (celui de la liste, cf.
 * `OPENING_TUTO_PAGES`), les autres pages restent au cadenas comme en
 * découverte ordinaire. L'ordre compte : « Le but du jeu » ouvre la
 * bibliothèque mais clôt la découverte.
 */
let tutorialIntroPages: readonly string[] | null = null;
/** Auto-ouverture unique par session : réouvrir à chaque « Recommencer » serait lourd. */
const tutorialAutoShown = new Set<string>();

const TUTORIAL_LOCK_SVG = '<svg class="ic" aria-hidden="true"><use href="#ic-lock" /></svg>';

function levelNumber(id: string): number {
  return LEVELS.findIndex((l) => l.id === id) + 1;
}

/** Page lisible si elle a été présentée (ouverte en découverte ou poussée par
 *  la réussite de son niveau pourvoyeur) : plus aucune dérogation « niveau
 *  courant » — entrer dans un niveau pourvoyeur ouvre déjà sa première page
 *  inédite, qui se retrouve donc lisible. */
function tutorialViewable(i: number): boolean {
  const p = TUTORIAL_PAGES[i]!;
  // En découverte (ouverture automatique), **seules les pages neuves sont
  // accessibles** : la fenêtre d'acquisition se lit comme une carte unique
  // (ou comme le trio annoncé par la fanfare #06, cf. `tutorialIntroPages`).
  // Les pages déjà présentées (et celles qui viendront) se retrouvent en
  // consultation, par le bouton « Tutoriel » de l'espace de jeu.
  if (tutorialIntro) return tutorialIntroPages ? tutorialIntroPages.includes(p.id) : i === tutorialIdx;
  // Consultation : les pages eues, rien de plus. (`i === tutorialIdx` ne fait
  // que déverrouiller la page d'atterrissage quand aucune notion n'est encore
  // eue — le joueur démarre et « But du jeu » s'affiche sans clic préalable.)
  return progress.tutorial.includes(p.id) || i === tutorialIdx;
}

function tutorialNeighbor(from: number, dir: 1 | -1): number {
  if (tutorialIntro && tutorialIntroPages) {
    // Découverte multi-pages : on marche dans l'ordre pédagogique annoncé
    // (celui de la liste de la fanfare), pas dans l'ordre de la bibliothèque —
    // sinon « Le but du jeu » (première page de la bibliothèque, dernière de
    // la découverte) serait inatteignable vers l'avant.
    const order = tutorialIntroPages
      .map((id) => TUTORIAL_PAGES.findIndex((p) => p.id === id))
      .filter((i) => i >= 0);
    const to = order[order.indexOf(from) + dir];
    return to === undefined ? -1 : to;
  }
  for (let i = from + dir; i >= 0 && i < TUTORIAL_PAGES.length; i += dir) {
    if (tutorialViewable(i)) return i;
  }
  return -1;
}

function renderTutorial(): void {
  // La vue 3D de la page précédente rendait dans un canvas qui va être jeté :
  // on libère son contexte WebGL avant de reconstruire.
  disposeTutorial3D();
  // Pastilles d'accès direct ; les notions verrouillées restent visibles, cadenas.
  tutorialChips.replaceChildren();
  TUTORIAL_PAGES.forEach((p, i) => {
    const viewable = tutorialViewable(i);
    const chip = document.createElement('button');
    chip.type = 'button';
    chip.className = `tutorial-chip${i === tutorialIdx ? ' active' : ''}${viewable ? '' : ' locked'}`;
    chip.disabled = !viewable;
    chip.innerHTML = viewable ? '' : TUTORIAL_LOCK_SVG;
    const name = document.createElement('span');
    name.textContent = p.notion;
    chip.appendChild(name);
    chip.title = viewable
      ? p.notion
      : tutorialIntro
        ? tutorialIntroPages
          ? 'Les pages de ta découverte sont dans cette fenêtre ; la suite arrive en jouant. Tu les retrouveras toutes avec le bouton « Tutoriel ».'
          : 'Une notion à la fois : tu retrouveras toutes tes pages avec le bouton « Tutoriel ».'
        : `Tu la découvriras en jouant le niveau ${levelNumber(p.levelId)}.`;
    chip.addEventListener('click', () => {
      tutorialIdx = i;
      tutorialAlt = false;
      renderTutorial();
    });
    tutorialChips.appendChild(chip);
  });
  // Contenu de la page courante. Sur les pages qui connaissent deux formes
  // du même circuit, `showing` est le couple (schéma, maquette 3D) de la
  // présentation affichée ; la bascule les emmène toujours ensemble.
  const page = TUTORIAL_PAGES[tutorialIdx]!;
  const showing = tutorialAlt && page.alt ? page.alt : page;
  tutorialPageEl.replaceChildren();
  const h3 = document.createElement('h3');
  h3.textContent = page.notion;
  tutorialPageEl.appendChild(h3);
  for (const text of page.paragraphs) {
    const el = document.createElement('p');
    el.textContent = text;
    tutorialPageEl.appendChild(el);
  }
  if (page.alt) {
    const bar = document.createElement('div');
    bar.className = 'tutorial-altbar';
    const altBtn = document.createElement('button');
    altBtn.type = 'button';
    altBtn.className = 'tutorial-altbtn';
    altBtn.textContent = '⇄ Autre représentation';
    altBtn.setAttribute('aria-pressed', String(tutorialAlt));
    altBtn.title =
      'Le même circuit dans une autre forme : la scène 3D et le schéma changent ensemble. Les deux présentations sont valables.';
    altBtn.addEventListener('click', () => {
      tutorialAlt = !tutorialAlt;
      renderTutorial();
      // Le rendu a recréé le bouton : le clavier garde la main dessus.
      (tutorialPageEl.querySelector('.tutorial-altbtn') as HTMLButtonElement | null)?.focus();
    });
    bar.appendChild(altBtn);
    tutorialPageEl.appendChild(bar);
  }
  // Les deux visuels de la page (maquette 3D + figure) sont posés dans une
  // rangée flex à wrapping : côte à côte sur écran ample (assez de place pour
  // deux bases de 300 px), l'un sous l'autre sur écran étroit. Le concret
  // (volume) se lit d'abord, la mise en relation schématique en regard.
  const visuals = document.createElement('div');
  visuals.className = 'tutorial-visuals';
  tutorialPageEl.appendChild(visuals);
  let fig3d: HTMLElement | null = null;
  if (showing.view3d) {
    fig3d = document.createElement('figure');
    fig3d.className = 'tutorial-fig3d';
    const holder = document.createElement('div');
    holder.className = 'tutorial-fig3d-holder';
    const cap3d = document.createElement('figcaption');
    cap3d.textContent = showing.view3d.caption;
    fig3d.append(holder, cap3d);
    visuals.appendChild(fig3d);
  }
  const figure = document.createElement('figure');
  const box = document.createElement('div');
  box.className = 'tutorial-fig';
  box.innerHTML = showing.figure.svg;
  const cap = document.createElement('figcaption');
  cap.textContent = showing.figure.caption;
  figure.append(box, cap);
  visuals.appendChild(figure);
  if (fig3d && showing.view3d) {
    const holder = fig3d.querySelector('.tutorial-fig3d-holder') as HTMLElement;
    if (!mountTutorial3D(holder, showing.view3d)) fig3d.remove(); // pas de WebGL : le SVG suffit
  }
  // « Rejouer le didacticiel » : les deux pages pilotes (scène 3D, schéma)
  // ouvrent une session autonome — le jeu est suspendu, la séquence se joue
  // sur la base du niveau 1, sa fin rend le jeu où il en était. Jamais pendant
  // le script d'ouverture ni une session déjà en vol (ces pages s'offrent
  // déjà d'elles-mêmes, et on ne niche pas une session dans l'autre).
  const replayKind = TUTORIAL_REPLAY_PAGES[page.id];
  if (replayKind && !openingActive(progress.opening) && !tutorialSession) {
    const bar = document.createElement('div');
    bar.className = 'tutorial-replaybar';
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'tutorial-replaybtn';
    btn.id = 'tutorial-replay';
    btn.innerHTML =
      '<svg class="ic" aria-hidden="true"><use href="#ic-restart" /></svg>' +
      '<span>Rejouer le didacticiel</span>';
    btn.title =
      replayKind === 'scene'
        ? 'Rejouer la visite guidée de la scène 3D. Ton jeu est mis de côté et reprend où tu l’as laissé.'
        : 'Rejouer la visite guidée du schéma. Ton dessin et ton niveau sont mis de côté et reviennent intacts.';
    btn.addEventListener('click', () => {
      closeTutorial();
      startTutorialSession(replayKind);
    });
    bar.appendChild(btn);
    tutorialPageEl.appendChild(bar);
  }
  // Pied : pagination entre pages lisibles, annonce de la suite verrouillée.
  const prev = tutorialNeighbor(tutorialIdx, -1);
  const next = tutorialNeighbor(tutorialIdx, 1);
  tutorialPrevBtn.disabled = prev < 0;
  // La dernière page n'est pas un cul-de-sac : quand il n'y a plus de vue à
  // défiler, le bouton devient « Fermer » (le laisser grisé piégerait le
  // joueur dans la fenêtre, surtout en ouverture automatique).
  const nextLabel = tutorialNextBtn.querySelector('span');
  const nextIcon = tutorialNextBtn.querySelector('use');
  // onclick (et non addEventListener) : renderTutorial relance sans accumulation.
  tutorialPrevBtn.onclick = () => {
    tutorialIdx = prev;
    tutorialAlt = false;
    renderTutorial();
  };
  if (next < 0) {
    if (nextLabel) nextLabel.textContent = 'Fermer';
    if (nextIcon) nextIcon.setAttribute('href', '#ic-x');
    tutorialNextBtn.disabled = false;
    tutorialNextBtn.onclick = closeTutorial;
  } else {
    if (nextLabel) nextLabel.textContent = 'Suivant';
    if (nextIcon) nextIcon.setAttribute('href', '#ic-right');
    tutorialNextBtn.onclick = () => {
      tutorialIdx = next;
      tutorialAlt = false;
      renderTutorial();
    };
  }
  const lockedAhead = next < 0 && tutorialIdx < TUTORIAL_PAGES.length - 1;
  tutorialNote.textContent = tutorialIntro
    ? `${tutorialIntroPages ? 'Nouvelles notions' : 'Nouvelle notion'} — page ${tutorialIdx + 1}/${TUTORIAL_PAGES.length}. Une fois cette fenêtre fermée, le bouton « Tutoriel » parcourt toutes tes pages débloquées.`
    : lockedAhead
      ? `Page ${tutorialIdx + 1}/${TUTORIAL_PAGES.length} — la suite se découvre en jouant le niveau ${levelNumber(TUTORIAL_PAGES[tutorialIdx + 1]!.levelId)}.`
      : `Page ${tutorialIdx + 1} sur ${TUTORIAL_PAGES.length}.`;
}

/** Écran d'acquisition d'une ou plusieurs notions : la page est rendue sous
 *  une carte de fanfare « Nouvelle page de tutoriel — « La pile » » (ou
 *  « Nouvelles pages de tutoriel » suivie de la **liste en colonne** quand
 *  la fanfare #06 annonce trois pages d'un coup), avec **deux boutons,
 *  « Voir » et « Fermer »** : « Voir » lève le voile et laisse lire la page ;
 *  « Fermer » éteint aussi la fenêtre — la page est déjà tenue pour gagnée
 *  (poussée à l'ouverture, cf. openTutorial), le joueur repart jouer sans
 *  être tenu de lire. Un clic hors des boutons vaut « Voir » ; Entrée/Espace
 *  aussi ; Échap ferme la fenêtre (le raccourci de « Fermer »). La fanfare
 *  attend toujours le joueur, jamais d'elle-même. */
let tutorialSplashTimer = 0;
function clearTutorialSplash(): void {
  window.clearTimeout(tutorialSplashTimer);
  tutorialSplashTimer = 0;
  document.removeEventListener('keydown', splashKeys, true);
  document.removeEventListener('click', splashBackdropClick, true);
  tutorialModal.querySelector('.tutorial-splash')?.remove();
}
/** Entrée/Espace pendant la fanfare : équivalent de « Voir » (capturé avant
 *  les boutons — l'activation native d'un bouton sous le voile ne doit pas
 *  passer devant le voile). Échap, lui, reste la fenêtre qui se ferme
 *  (raccourci de « Fermer », filet de sortie de la découverte). */
function splashKeys(e: KeyboardEvent): void {
  if (!e.isTrusted) return;
  if (e.key !== 'Enter' && e.key !== ' ') return;
  e.preventDefault();
  e.stopPropagation();
  dismissTutorialSplash();
}
/** Clic **sur la carte** de fanfare : le bouton « Fermer » éteint la fenêtre
 *  tout entière (la notion reste acquise), ailleurs le clic vaut « Voir ».
 *  Seule la **main du joueur** (événement de confiance) compte : un
 *  `.click()` JS — ou toute synthèse de script — aurait volé son annonce. */
function splashCardClick(e: MouseEvent): void {
  if (!e.isTrusted) return;
  if ((e.target as Element | null)?.closest?.('.tutorial-splash-fermer')) {
    closeTutorial(); // emporte la fanfare (clearTutorialSplash) et la fenêtre
    return;
  }
  dismissTutorialSplash();
}
/** Clic **hors de la carte** (le fond sombre autour de la fenêtre) : vaut
 *  « Voir ». Capture : les clics touchant la carte sont rendus là-bas, où le
 *  bouton « Fermer » garde sa parole (la capture verrait le bouton avant lui). */
function splashBackdropClick(e: MouseEvent): void {
  if (!e.isTrusted) return;
  if ((e.target as Element | null)?.closest?.('.tutorial-splash')) return;
  dismissTutorialSplash();
}
function dismissTutorialSplash(): void {
  const splash = tutorialModal.querySelector('.tutorial-splash');
  if (!splash || splash.classList.contains('tutorial-splash--out')) return;
  splash.classList.add('tutorial-splash--out');
  tutorialSplashTimer = window.setTimeout(clearTutorialSplash, 240);
}
function playTutorialSplash(pages: TutorialPage[]): void {
  clearTutorialSplash();
  const multi = pages.length > 1;
  const splash = document.createElement('div');
  splash.className = 'tutorial-splash';
  splash.setAttribute('aria-hidden', 'true');
  const badge = document.createElement('span');
  badge.className = 'tutorial-splash-badge';
  badge.textContent = '📖';
  const line = document.createElement('strong');
  line.textContent = multi ? 'Nouvelles pages de tutoriel' : 'Nouvelle page de tutoriel';
  // Le ou les noms des notions gagnées : la fanfare dit ce qu'on vient d'avoir.
  // En multi (#06), la liste s'empile en colonne, dans l'ordre de lecture.
  let nameBlock: HTMLElement;
  if (multi) {
    const list = document.createElement('div');
    list.className = 'tutorial-splash-list';
    for (const p of pages) {
      const item = document.createElement('span');
      item.className = 'tutorial-splash-page';
      item.textContent = `« ${p.notion} »`;
      list.appendChild(item);
    }
    nameBlock = list;
  } else {
    const name = document.createElement('span');
    name.className = 'tutorial-splash-page';
    name.textContent = `« ${pages[0]!.notion} »`;
    nameBlock = name;
  }
  // Deux sorties explicites : lire maintenant, ou repartir sans lire — la
  // page est déjà gagnée, « Fermer » ne punit personne.
  const actions = document.createElement('div');
  actions.className = 'tutorial-splash-actions';
  const voir = document.createElement('button');
  voir.type = 'button';
  voir.className = 'tutorial-splash-btn tutorial-splash-btn--voir';
  voir.textContent = 'Voir';
  voir.tabIndex = -1; // le clavier a ses raccourcis directs : Entrée = voir
  const fermer = document.createElement('button');
  fermer.type = 'button';
  fermer.className = 'tutorial-splash-btn tutorial-splash-fermer';
  fermer.textContent = 'Fermer';
  fermer.tabIndex = -1; // Échap ferme la fenêtre, le doigt n'a pas à chercher
  actions.append(voir, fermer);
  const hint = document.createElement('span');
  hint.className = 'tutorial-splash-hint';
  hint.textContent = multi
    ? 'tu les retrouveras quand tu veux dans le tutoriel'
    : 'tu la retrouveras quand tu veux dans le tutoriel';
  splash.append(badge, line, nameBlock, actions, hint);
  splash.addEventListener('click', splashCardClick);
  // « Voir » vaut aussi sur le fond sombre, hors de la fenêtre : un clic
  // (de confiance) hors de la carte lève le voile sans rien d'autre.
  document.addEventListener('click', splashBackdropClick, true);
  tutorialModal.querySelector('.modal-tutorial')?.appendChild(splash);
  document.addEventListener('keydown', splashKeys, true);
}

/**
 * Ouvre la fenêtre du tutoriel. En mode consultation (défaut, bouton
 * « Tutoriel »), seules les pages **présentées** sont parcourables : celles
 * tenues pour vues à leur ouverture en découverte, plus celles poussées par
 * la réussite d'un niveau pourvoyeur. En mode découverte (`intro`,
 * auto-ouverture au premier passage sur un niveau pourvoyeur), **seule la
 * page neuve est accessible** : elle est annoncée par l'écran d'acquisition
 * (cf. playTutorialSplash), tout le reste derrière son cadenas. Exception :
 * la fanfare #06 passe `introPages` — trois notions gagnées d'un coup, la
 * fenêtre les parcourt toutes les trois et la fanfare en donne la liste.
 */
function openTutorial(pageId?: string, intro = false, introPages?: readonly string[]): void {
  tutorialIntro = intro;
  tutorialIntroPages = intro && introPages ? [...introPages] : null;
  tutorialAlt = false;
  let splashPages: TutorialPage[] | null = null;
  const wanted = pageId ? TUTORIAL_PAGES.findIndex((p) => p.id === pageId) : -1;
  if (wanted >= 0) {
    tutorialIdx = wanted;
    // Les pages se déverrouillent au fil de l'eau (§ 4.2) : ouvrir une page
    // neuve en découverte la tient pour « vue » — la consultation la
    // retrouve sans attendre que le niveau soit gagné.
    const opened = TUTORIAL_PAGES[tutorialIdx]!;
    const freshIds = intro
      ? (introPages ?? [opened.id]).filter((id) => !progress.tutorial.includes(id))
      : [];
    if (freshIds.length) {
      for (const id of freshIds) progress.tutorial.push(id);
      saveProgress();
      splashPages = (introPages ?? [opened.id])
        .map((id) => TUTORIAL_PAGES.find((p) => p.id === id))
        .filter((p): p is TutorialPage => !!p);
    }
  } else {
    // Par défaut : la dernière page débloquée (la plus récente des notions vues).
    let last = 0;
    TUTORIAL_PAGES.forEach((p, i) => {
      if (progress.tutorial.includes(p.id)) last = i;
    });
    tutorialIdx = last;
  }
  renderTutorial();
  tutorialModal.classList.add('open');
  tutorialModal.setAttribute('aria-hidden', 'false');
  // Acquisition d'une ou plusieurs notions : un écran de fanfare l'annonce
  // avant la page. « prefers-reduced-motion » : pas de fanfare, la page
  // arrive directement.
  if (splashPages && !window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
    playTutorialSplash(splashPages);
  } else {
    clearTutorialSplash();
  }
  ($('tutorial-close') as HTMLButtonElement).focus();
}

function closeTutorial(): void {
  if (!tutorialModal.classList.contains('open')) return;
  clearTutorialSplash(); // une fanfare non jouée ne suit pas la fenêtre fermée
  tutorialModal.classList.remove('open');
  tutorialModal.setAttribute('aria-hidden', 'true');
  disposeTutorial3D(); // le canvas est masqué : inutile de continuer à rendre
  tutorialBtn.focus();
  // Le script d'ouverture enchaîne sur l'étape suivante (les événements hors
  // séquence sont ignorés par la machine, cf. src/game/opening.ts).
  openingFeed('tutorial-closed');
}

tutorialBtn.addEventListener('click', () => openTutorial());
$('tutorial-close').addEventListener('click', closeTutorial);
tutorialModal.addEventListener('click', (e) => {
  // En découverte guidée, clic dehors = RIEN : la leçon en cours ne s'efface
  // pas d'un effleurement (boutons « Fermer »/« Suivant » et barre d'échap
  // restent les seules sorties, comme la page l'annonce).
  if (e.target === tutorialModal && !tutorialIntro) closeTutorial();
});
tutorialModal.addEventListener('keydown', (e) => {
  if (e.key !== 'Tab' || !tutorialModal.classList.contains('open')) return;
  const focusables = tutorialModal.querySelectorAll<HTMLElement>('button:not(:disabled)');
  if (focusables.length === 0) return;
  const first = focusables[0]!;
  const last = focusables[focusables.length - 1]!;
  const active = document.activeElement;
  if (!tutorialModal.contains(active)) {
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

/** Au début d'un niveau pourvoyeur jamais achevé : ses pages s'ouvrent d'elles-mêmes. */
function maybeAutoOpenTutorial(): void {
  // La première page **encore jamais vue** du niveau (elles se déverrouillent
  // une à la fois : rejouer le niveau après une ouverture partielle poursuit la
  // découverte là où elle s'est arrêtée).
  const page = TUTORIAL_PAGES.find(
    (p) => p.levelId === currentLevel().id && !progress.tutorial.includes(p.id),
  );
  if (!page) return;
  if (tutorialAutoShown.has(page.id)) return;
  tutorialAutoShown.add(page.id);
  openTutorial(page.id, true);
}

// --- script d'ouverture (docs/prise-en-main.md § 4) ---------------------------
// Machine à étapes pure : src/game/opening.ts. Ici uniquement la mise en
// scène : la boîte se découvre **pièce par pièce** sur la planche — chaque
// beat 3D (pile, ampoule, fils, couvercle) anime sa pièce, puis une carte
// superposée à la vue 3D commente la trouvaille. Vient la fiche « But du jeu »
// (« Compris ») qui déplie le panneau avec le but en ombre dorée, la lecture
// groupée des quatre premières pages du tutoriel, puis le **choix** du joueur :
// « Commencer » ou « Me montrer comment jouer » (didacticiel scène 3D puis
// didacticiel du schéma). Les deux branches convergent vers l'acquisition des
// pages « Scène 3D » et « Tracer le schéma », puis le jeu du niveau. Chaque
// étape démarre à la fermeture (ou au choix) de la précédente : l'élève ne voit
// jamais deux pédagogies en même temps.

const vitrineEl = $('vitrine');
const vitrineKicker = $('vitrine-kicker');
const vitrineTitle = $('vitrine-title');
const vitrineDesc = $('vitrine-desc');
const vitrineNote = $('vitrine-note');
const vitrineHint = $('vitrine-hint');
const vitrineContinueBtn = $('vitrine-continue') as HTMLButtonElement;
const vitrineCommencerBtn = $('vitrine-commencer') as HTMLButtonElement;
const vitrineMontrerBtn = $('vitrine-montrer') as HTMLButtonElement;

/**
 * Textes des cartes de découverte. `note` est la promesse posée sous la
 * description ; `desc` peut manquer quand le titre porte seul le message ;
 * `button` remplace le libellé « Continuer » (« Compris » pour la fiche du
 * but) ; `noHint` retire la phrase « Fais glisser autour de l'objet » (la
 * fiche du but, dont l'attention est sur le plan qui se déplie). Les étapes
 * de pose ne commentent que ce que la scène montre : la pièce se pose, la
 * carte la nomme.
 */
const VITRINE_TEXTS: Record<
  'battery' | 'lamp' | 'lamp2' | 'switch1' | 'fils' | 'couvercle' | 'objectif',
  { kicker?: string; title: string; desc?: string; note?: string; button?: string; noHint?: boolean }
> = {
  battery: {
    title: 'Vous avez trouvé une pile',
    desc: 'Une pile stocke l’énergie qui fait vivre les circuits. Ses deux bornes, « + » et « − », attendent des fils : ce sera la première pièce de tes schémas.',
    note: 'Elle va servir dans un instant',
  },
  lamp: {
    title: 'Vous avez trouvé une ampoule',
    desc: 'Le courant qui traverse une ampoule porte son filament au rouge brillant. Dans la boîte, on la visse et on la dévisse à la main.',
    note: 'Elle va servir avec la pile',
  },
  lamp2: {
    title: 'Vous avez découvert une nouvelle ampoule',
    desc: 'La boîte en réclame une deuxième : une autre forme, mais le même métier — quand le courant la traverse, son filament rougit. Sur ton schéma, il faudra la montrer elle aussi.',
  },
  switch1: {
    title: 'Vous avez découvert un interrupteur',
    desc: 'Un interrupteur ! Il ferme et ouvre le circuit sans dévisser l’ampoule : fermé, le courant passe ; ouvert, il s’arrête. Ton schéma devra dire dans quel état il est.',
  },
  // Les fils relient les deux trouvailles : le circuit est né.
  fils: {
    kicker: 'Premier circuit',
    title: 'Les deux sont reliées par des fils pour former un circuit',
  },
  // Le couvercle descend : le câblage, montré une fois, se cache désormais.
  couvercle: {
    title: 'Dans chaque niveau, le câblage est masqué par un couvercle',
  },
  // Le but du jeu, posé sur le plan en ombre dorée pendant que la carte parle.
  objectif: {
    kicker: 'Objectif',
    title: 'Le but du jeu est d’interagir avec les éléments du circuit pour le comprendre et le dessiner',
    button: 'Compris',
    noHint: true,
  },
};

/**
 * Beat 3D et carte de chaque étape de pose : la pièce se pose (scene3d),
 * puis la carte commente. La table est le seul pont entre les deux noms —
 * les étapes de la machine et les beats de la chorégraphie.
 */
const POSE_CARDS: Partial<
  Record<OpeningStep, { beat: OpeningBeat; card: keyof typeof VITRINE_TEXTS }>
> = {
  'pose-pile': { beat: 'pile', card: 'battery' },
  'pose-ampoule': { beat: 'ampoule', card: 'lamp' },
  'pose-fils': { beat: 'fils', card: 'fils' },
  'pose-couvercle': { beat: 'couvercle', card: 'couvercle' },
};

/**
 * Ouvre une **session de didacticiel** : le jeu est suspendu (niveau courant,
 * son schéma en cours, étape du script, pli du panneau) et la séquence choisie
 * se joue sur la base du niveau 1 — planche, boîte et gestes authentiques.
 * La machine d'ouverture pilote la session comme si elle y était : les deux
 * étapes `didac-*` sont son terrain. À la fin (menée ou passée),
 * `endTutorialSession` repose le jeu à l'endroit exact du détachement.
 * Refusée si une session court déjà ou si le script d'ouverture tient la main.
 */
function startTutorialSession(kind: 'scene' | 'schema'): void {
  if (tutorialSession || openingActive(progress.opening)) return;
  const savedL1 = progress.schemas['l1'] ?? null;
  tutorialSession = {
    kind,
    level: idx,
    opening: progress.opening,
    savedL1: savedL1 ? JSON.parse(JSON.stringify(savedL1)) : null,
    schemaCollapsed: progress.ui.schemaCollapsed,
  };
  progress.session = tutorialSession;
  // Le brouillon de l1 est écarté le temps de la session (rendu à la fin) :
  // un drill ne doit jamais écrire par-dessus le travail d'un vrai niveau.
  delete progress.schemas['l1'];
  progress.opening = stepForSessionKind(kind);
  // Le drill du plan démarre toujours par la porte d'entrée : planche repliée
  // contre le bord (le repli « d'office » se rejoue pour cette session).
  didacSchemaPrimed = kind !== 'schema';
  saveProgress();
  setLevel(0);
}

/**
 * Ferme la session en cours et **rend le jeu où il en était** : étape du
 * script, niveau, brouillon de l1, pli du panneau. Le brouillon tracé pendant
 * la session est jeté. Appelé par la fin du geste comme par « Passer » — la
 * seule différence (le badge) est tranchée par l'appelant avant l'effacement.
 */
function endTutorialSession(): void {
  const s = tutorialSession;
  if (!s) return;
  tutorialSession = null;
  progress.session = null;
  progress.opening = s.opening;
  if (s.savedL1) progress.schemas['l1'] = s.savedL1;
  else delete progress.schemas['l1'];
  progress.ui.schemaCollapsed = s.schemaCollapsed;
  saveProgress();
  // Les cartes des badges gagnés pendant la session (tenues en file muette
  // jusqu'ici) sont sauvées de la purge : `setLevel` vide la file à chaque
  // changement de niveau. On les remet en file APRÈS la restauration, pour
  // qu'elles se présentent une fois le jeu rendu où il en était.
  const earned = prizeQueue.splice(0);
  setLevel(s.level);
  // Le pli d'office est déjà reposé par applyOpeningStage (via schemaCollapsed) :
  // le rendre ici aussi garantit le « où tu l'avais laissé », toute route.
  schemaCollapse.setCollapsed(s.schemaCollapsed);
  if (earned.length) {
    prizeQueue.push(...earned);
    schedulePrizeFlush(400, true);
  }
}

/** Le script tient-il encore la partie — en personne ou par une session de
 *  didacticiel ? Une session pose `progress.opening` sur une étape `didac-*`
 *  et joue au niveau 1, donc ce prédicat est vrai pendant toute session :
 *  veille, indices, filets et cartes de primes restent muets.
 */
function openingRunning(): boolean {
  return openingActive(progress.opening) && currentLevel().id === 'l1';
}

/** Le script tenait-il la scène à la dernière mise à jour ? (détecte le rendu de main) */
let openingWasActive = false;
// Le repli d'office du plan à l'entrée de #10 ne se joue qu'une fois par
// chargement : le reste du didacticiel est justement de le déplier.
let didacSchemaPrimed = false;

/** Dresse une carte de découverte : superposée à la vue 3D, elle laisse
 *  orbiter autour de la scène ; le bouton porte le libellé de la carte
 *  (« Continuer », ou « Compris » pour la fiche du but). */
function showVitrineCard(textId: keyof typeof VITRINE_TEXTS): void {
  const t = VITRINE_TEXTS[textId];
  vitrineKicker.textContent = t.kicker ?? 'Découverte';
  vitrineTitle.textContent = t.title;
  vitrineDesc.textContent = t.desc ?? '';
  vitrineDesc.hidden = !t.desc;
  vitrineNote.textContent = t.note ?? '';
  vitrineNote.hidden = !t.note;
  vitrineHint.hidden = t.noHint ?? false;
  vitrineContinueBtn.hidden = false;
  vitrineContinueBtn.textContent = t.button ?? 'Continuer';
  vitrineCommencerBtn.hidden = true;
  vitrineMontrerBtn.hidden = true;
  vitrineEl.hidden = false;
  vitrineContinueBtn.focus();
}

/**
 * Écran de choix (étape `choix`), posé après la fermeture du tutoriel :
 * deux portes, aucune autre sortie — « Commencer » (on joue) ou « Me montrer
 * comment jouer » (didacticiel scène 3D puis didacticiel du schéma). Ni Échap
 * ni clic dehors ne le ferment : le joueur choisit, ou il n'avance pas.
 */
function showChoiceCard(): void {
  vitrineKicker.textContent = 'À toi de jouer';
  vitrineTitle.textContent = 'Et maintenant ?';
  vitrineDesc.textContent =
    'Tu peux commencer à jouer directement, ou être guidé pas à pas à chaque geste.';
  vitrineDesc.hidden = false;
  vitrineNote.hidden = true;
  vitrineHint.hidden = true;
  vitrineContinueBtn.hidden = true;
  vitrineCommencerBtn.hidden = false;
  vitrineMontrerBtn.hidden = false;
  vitrineEl.hidden = false;
  vitrineCommencerBtn.focus();
}

// --- vitrines « première découverte » de l'entrée d'un niveau (#17/#22) -------
// Arbitre § 4.3-④ : la 2ᵉ douille (l2) et le 1ᵉʳ interrupteur (l4) ne reçoivent
// plus de carte de récompense quand la sauvegarde a vécu le script — ils se
// présentent comme les trouvailles #01/#04 : plateau rangé, objet sur son
// socle, fiche pourvoyeuse ouverte à la fermeture. Les sauvegardes nées avant
// le script (`opening: 'off'`) gardent l'ancien parcours en cartes.

interface EntryVitrine {
  /** Clé de collection présentée (récoltée à la fermeture, jamais avant). */
  key: string;
  kind: 'lamp' | 'switch';
  variant: number;
  text: keyof typeof VITRINE_TEXTS;
}

/** La clé en vitrine vaut son texte ; le visuel 3D est celui de la pièce. */
const ENTRY_VITRINE_TEXTS: Record<string, keyof typeof VITRINE_TEXTS> = {
  'ampoule-2': 'lamp2',
  'interrupteur-1': 'switch1',
};

/** Vitrine en attente (fermeture = récolte + fiche + primes) et son garde de ½ s. */
let pendingEntryVitrine: EntryVitrine | null = null;
let entryVitrineTimer = 0;

/** Vitrine réclame-t-elle l'entrée du niveau courant (sauvegarde du script) ?
 *  Seules les sauvegardes dont le script est **achevé** (`done`) la reçoivent :
 *  `off` (née avant le script) garde l'ancien parcours en cartes, et une
 *  sauvegarde en cours de script n'armerait jamais rien — le script tient la
 *  main et la clé resterait réservée pour rien. */
function pickEntryVitrine(): EntryVitrine | null {
  if (progress.opening !== 'done') return null;
  const key = openingEntryVitrine(currentLevel().id, new Set(progress.collection));
  if (!key) return null;
  const text = ENTRY_VITRINE_TEXTS[key];
  if (!text) return null;
  const meta = collectibleMeta(key);
  return {
    key,
    kind: key.startsWith('ampoule') ? 'lamp' : 'switch',
    variant: meta.variant,
    text,
  };
}

/** Comme les vitrines #01/#04 : l'objet se dresse une ½ seconde après l'entrée. */
function armEntryVitrine(): void {
  window.clearTimeout(entryVitrineTimer);
  entryVitrineTimer = window.setTimeout(() => {
    entryVitrineTimer = 0;
    // L'étape (ou le niveau) a pu changer pendant la demi-seconde.
    const v = pickEntryVitrine();
    pendingEntryVitrine = v;
    if (!v) return;
    showVitrineCard(v.text);
    scene?.setOpeningVoid(true);
    scene?.showOpeningVitrine(v.kind, v.variant);
  }, 500);
}

/** « Continuer » : la trouvaille est à toi en silence (la vitrine était la
 *  présentation), puis la fiche du niveau s'ouvre et les primes reprennent. */
function closeEntryVitrine(): void {
  const v = pendingEntryVitrine;
  if (!v) return;
  pendingEntryVitrine = null;
  window.clearTimeout(entryVitrineTimer);
  entryVitrineTimer = 0;
  vitrineEl.hidden = true;
  scene?.showOpeningVitrine(null);
  scene?.setOpeningVoid(false);
  if (!progress.collection.includes(v.key)) {
    progress.collection = COLLECTIBLE_KEYS.filter((k) => progress.collection.includes(k) || k === v.key);
    // La vitrine vient de la montrer : pas de pastille « neuve » pour autant.
    if (progress.collectionSeen < progress.collection.length) progress.collectionSeen = progress.collection.length;
    saveProgress();
  }
  updateAlbumBadge();
  maybeAutoOpenTutorial();
  schedulePrizeFlush(600);
}

/**
 * Met la scène à l'heure de l'étape courante : la planche est le décor de
 * tout le script — les pièces se dévoilent une à une (beats 3D puis cartes
 * superposées), le plan est verrouillé tant que la boîte se découvre (sauf
 * pendant le didacticiel du schéma, qui vit sur le plan), la fenêtre du
 * tutoriel s'ouvre sur `tuto-pages`/`acquisition`, l'écran de choix sur
 * `choix`, le but se pose en doré dès la fiche « But du jeu ». Idempotent :
 * appelé à l'entrée du niveau comme à chaque avancée du script.
 * `panelReturn: false` dispense de faire revenir le panneau : la réussite
 * célèbre et rend la main elle-même (panneau effacé jusqu'à la modale).
 */
function applyOpeningStage(opts: { panelReturn?: boolean } = {}): void {
  const step = progress.opening;
  const active = openingActive(step) && currentLevel().id === 'l1';
  if (active && !progress.coach) {
    // L'ancien didacticiel guidé est remplacé par le script : il ne démarrera pas.
    progress.coach = true;
    coach.skip();
    saveProgress();
  }
  // La séquence « scène 3D » occupe la bannière le temps de son étape.
  syncCoachSequence();
  renderCoach();
  // La planche est en scène dès la première étape : c'est le décor où chaque
  // pièce vient se poser, et la boîte fermée reste l'objet à tracer jusqu'au
  // bout du script. Le vide de scène (et la vitrine sur socle) est réservé
  // aux vitrines d'entrée des niveaux (#17/#22) — le script ne montre jamais
  // d'objet seul.
  scene?.setOpeningVoid(false);
  scene?.showOpeningVitrine(null);
  vitrineEl.hidden = true;
  // Le plan est verrouillé tant que la boîte se découvre — personne ne dessine
  // encore —, sauf pendant le didacticiel du schéma (il vit sur le plan) et
  // l'invitation finale (c'est déjà le jeu). Une session rejouée est un terrain
  // d'entraînement libre : le script ne la verrouille jamais.
  board.setLocked(!tutorialSession && active && step !== 'didac-schema' && step !== 'golden');
  const links = currentLevel().links.map(([a, b]) => [a, b] as [string, string]);
  const pose = active ? POSE_CARDS[step] : undefined;
  if (pose) {
    // Chaque étape de pose : la pièce vient se poser sur la planche (beat 3D),
    // puis la carte commente ce que la scène vient de montrer. Le beat est
    // idempotent — une reprise de sauvegarde ne rejoue que le manque, et la
    // carte revient une fois l'animation terminée.
    const show = (): void => {
      // L'étape (ou le niveau) a pu changer pendant l'animation.
      if (progress.opening !== step || !openingRunning()) return;
      showVitrineCard(pose.card);
    };
    if (scene) void scene.openingBeat(pose.beat, links).then(show);
    else show();
  } else if (active && step === 'objectif') {
    // La fiche « But du jeu » se pose **sans beat 3D** : le couvercle est déjà
    // scellé, et le plan se déplie derrière la carte avec le but en ombre dorée
    // (syncGoldHint, branche `invited`).
    showVitrineCard('objectif');
  }
  const pages = active ? openingTutorialPages(step) : null;
  if (pages) {
    // Lecture groupée : la fanfare annonce les notions et la fenêtre les fait
    // parcourir — les autres pages restent au cadenas pendant la découverte.
    openTutorial(pages[0], true, pages);
  }
  if (active && step === 'choix') showChoiceCard();
  // #13 : pas d'indices tant que le guide pas à pas tient la main (un joueur
  // qui rejoue l1, script terminé, les retrouve).
  hintBtn.hidden = active;
  // Le panneau de tracé suit les étapes : pendant les poses la planche est le
  // décor (plan rangé, même mécanisme que la célébration), à partir de la fiche
  // « But du jeu » le plan est chez lui (déplié, le but en ombre dorée), et les
  // deux didacticiels ont chacun leur régime. Le réglage persisté de repliage
  // n'est touché que là où le chevron doit rester visible.
  // Session « scène 3D » rejouée : le plan de schéma est **totalement absent**
  // (pas seulement rangé) — la scène 3D est seule à l'écran, cadrée plein écran.
  schemaPanel.classList.toggle('panel-hidden', !!tutorialSession && tutorialSession.kind === 'scene');
  if (active && step === 'didac-schema') {
    // Drill du schéma : le plan est à l'écran (une consigne ne pointe jamais un
    // élément rangé hors écran, quelle que soit la route qui l'y avait mis) et
    // replié contre le bord — bande verticale à droite en paysage, ligne ancrée
    // en bas en portrait — avec sa tête « Mon schéma » et son bouton, l'état que
    // le joueur retrouve en jeu normal ; l'étape 1 du drill est justement de le
    // déplier avec ce bouton. Le pli d'office, lui, ne se décide qu'une fois par
    // chargement (reprise de sauvegarde en plein drill) : le joueur qui l'a déjà
    // déplié ne se le fait pas remettre.
    schemaPanel.classList.remove('tucked');
    if (!didacSchemaPrimed) {
      schemaCollapse.setCollapsed(true);
      didacSchemaPrimed = true;
    }
  } else if (active && step === 'didac-scene') {
    // « Me montrer comment jouer » : le panneau de schéma se replie contre le
    // bord — la scène 3D prend la scène, le chevron reste à l'écran (le panneau
    // se dépliera tout de suite pour le drill du schéma). En session rejouée, le
    // plan est totalement absent (`panel-hidden`) : on le range pour que la scène
    // soit cadrée plein écran (`panelAway`).
    if (tutorialSession) schemaPanel.classList.add('tucked');
    else {
      schemaPanel.classList.remove('tucked');
      schemaCollapse.setCollapsed(true);
    }
    updateViewFocus();
  } else if (active && openingAtOrAfter(step, 'objectif')) {
    // De la fiche « But du jeu » jusqu'au bout du script, le plan est chez lui :
    // déplié avec le but en ombre dorée, il ne se replie plus, sinon un « Passer »
    // fait pendant un drill laisserait le joueur sans atelier.
    schemaPanel.classList.remove('tucked');
    schemaCollapse.setCollapsed(false);
    updateViewFocus();
  } else if (active) {
    // Étapes de pose : personne ne dessine encore — le plan est rangé (il glisse
    // hors écran, desktop y compris), sans toucher au réglage persisté.
    schemaPanel.classList.add('tucked');
    updateViewFocus();
  } else if (openingWasActive && opts.panelReturn !== false && !resultModal.classList.contains('open')) {
    // Le script rend la main : le panneau revient en glissant, sauf si la
    // modale de résultat (ouverte par la réussite) en a déjà pris le contrôle.
    schemaPanel.classList.remove('tucked');
    followPanelReturn();
  }
  // #13 : le but est posé en doré sur le plan vierge dès la fiche « But du jeu »
  // (invitation dorée du script, ou badge du drill en jeu libre) — syncGoldHint
  // le calcule. RenderCoach ne l'appelle que quand la bannière a une consigne,
  // or le script neutralise l'ancien coach : sans cet appel, le but ne serait
  // posé qu'à `golden`, pas pendant la lecture ni le choix.
  syncGoldHint();
  // #13 : le but est posé en doré sur le plan vierge, et la ligne d'objectif
  // reste affichée jusqu'à la réussite — premier geste de tracé, effacement.
  if (active && step === 'golden') {
    board.showGoldTrace(GOLD_GOAL);
    coachObjective = {
      text: 'À toi de finir le niveau : reproduis le schéma en pointillés dorés, puis vérifie.',
      target: null,
      accepts: () => false,
    };
    renderCoach();
    // #12 : le script tient les cartes muettes — celle du « Didacticiel
    // terminé », jouée en file depuis la fin du drill, attendait cette porte.
    if (!goldenCardFlushed && prizeQueue.length) {
      goldenCardFlushed = true;
      schedulePrizeFlush(600, true);
    }
  }
  openingWasActive = active;
  // La zone réservée (focus 3D, texte épinglé) suit l'étape, pas que le panneau.
  relayoutView();
}

/** Un événement du script claque : on avance — ou rien, si l'étape l'ignore. */
function openingFeed(ev: OpeningEvent): void {
  // Une session de didacticiel rejouée occupe les étapes `didac-*` : le geste
  // final (comme « Passer ») clôt la session et rend le jeu où il en était,
  // au lieu de faire avancer le script d'ouverture.
  if (tutorialSession && ev === 'didac-done') {
    endTutorialSession();
    return;
  }
  const next = openingNext(progress.opening, ev);
  if (next === progress.opening) return;
  progress.opening = next;
  saveProgress();
  applyOpeningStage();
}

// La porte d'entrée de l'atelier à #10 est le **bouton de repli du panneau**
// (`#schema-toggle`, le même qu'en jeu normal) : le panneau s'y présente replié
// contre le bord — bande à droite en paysage, ligne en bas en portrait — et
// l'étape 1 du didacticiel est de le déplier en cliquant dessus. Le geste est
// signalé par l'écouteur branché sous `wireCollapse` — plus de languette
// flottante, qui ressemblait à du texte.

// La carte de découverte se ferme par son bouton (« Continuer », ou « Compris »
// pour la fiche du but) : la machine avance d'une étape. La vitrine d'entrée
// (l2/l4) passe devant — sa fermeture est une récolte, pas une étape du script.
vitrineContinueBtn.addEventListener('click', () => {
  if (pendingEntryVitrine) closeEntryVitrine();
  else if (!vitrineEl.hidden) openingFeed('card-closed');
});

// Les deux portes du choix (étape `choix`) : jouer directement, ou être guidé.
vitrineCommencerBtn.addEventListener('click', () => openingFeed('commencer'));
vitrineMontrerBtn.addEventListener('click', () => openingFeed('me-montrer'));

// --- album de collection (pièces des niveaux-jalons + notions du tutoriel) ----

const albumBtn = $('album-btn') as HTMLButtonElement;
const albumDot = $('album-dot');
const albumModal = $('album-modal');
const albumHardware = $('album-hardware');
const albumNotions = $('album-notions');
const albumAchievements = $('album-achievements');

/** Pastille « nouveauté » sur le bouton : tant que la dernière carte récoltée n'a pas été vue. */
function updateAlbumBadge(): void {
  albumDot.hidden = progress.collection.length <= progress.collectionSeen;
}

/** Vignette de l'album : icône (ou cadenas), nom de la carte et où on l'a gagnée. */
function albumCard(o: {
  icon: string;
  name: string;
  desc: string;
  got: boolean;
  click?: () => void;
}): HTMLButtonElement {
  const card = document.createElement('button');
  card.type = 'button';
  card.className = `album-card${o.got ? ' got' : ' locked'}`;
  card.disabled = !o.got;
  card.title = o.desc;
  card.innerHTML =
    `<span class="album-ic" aria-hidden="true"><svg class="ic"><use href="#ic-${o.got ? o.icon : 'lock'}" /></svg></span>` +
    `<span class="album-name"></span><span class="album-desc"></span>`;
  card.querySelector('.album-name')!.textContent = o.name;
  card.querySelector('.album-desc')!.textContent = o.desc;
  if (o.click) card.addEventListener('click', o.click);
  return card;
}

function renderAlbum(): void {
  const owned = new Set(progress.collection);
  // Matériel : une carte par clé du catalogue, dans l'ordre de récolte.
  albumHardware.replaceChildren();
  for (const key of COLLECTIBLE_KEYS) {
    const meta = collectibleMeta(key);
    const source = LEVELS.find((l) => MILESTONES.get(l.id)!.includes(key))!;
    const got = owned.has(key);
    albumHardware.appendChild(
      albumCard({
        icon: meta.icon,
        name: meta.name,
        got,
        desc: got
          ? `${meta.desc} Gagnée au niveau ${levelNumber(source.id)} — ${source.title}.`
          : 'Une pièce à gagner plus loin dans la campagne.',
      }),
    );
  }
  // Notions : les pages du tutoriel déjà débloquées ; une carte menée ouvre la page.
  albumNotions.replaceChildren();
  for (const p of TUTORIAL_PAGES) {
    const got = progress.tutorial.includes(p.id);
    albumNotions.appendChild(
      albumCard({
        icon: 'book',
        name: p.notion,
        got,
        desc: got
          ? 'Page du tutoriel débloquée : clique pour la relire.'
          : `Termine le niveau ${levelNumber(p.levelId)} pour débloquer cette page.`,
        click: got
          ? () => {
              closeAlbum();
              openTutorial(p.id);
            }
          : undefined,
      }),
    );
  }
  // Accomplissements : les défis secrets de la campagne (catalogue pur,
  // achievements.ts) ; même gabarit que les cartes, sans action au clic.
  albumAchievements.replaceChildren();
  const gotAch = new Set(progress.achievements);
  for (const a of ACHIEVEMENTS) {
    albumAchievements.appendChild(
      albumCard({
        icon: a.icon,
        name: a.name,
        got: gotAch.has(a.id),
        desc: gotAch.has(a.id) ? `Obtenu ! ${a.desc}` : a.desc,
      }),
    );
  }
  const total = COLLECTIBLE_KEYS.length + TUTORIAL_PAGES.length + ACHIEVEMENTS.length;
  const count =
    owned.size +
    TUTORIAL_PAGES.filter((p) => progress.tutorial.includes(p.id)).length +
    progress.achievements.length;
  $('album-modal-progress').textContent =
    count === 0
      ? 'Album vide : les premières cartes se gagnent dès les tout prochains niveaux.'
      : `${count} carte${count > 1 ? 's' : ''} sur ${total} — le matériel se gagne aux niveaux « première fois », les notions se lisent dans le tutoriel, les accomplissements se cachent dans la campagne.`;
}

function openAlbum(): void {
  renderAlbum();
  albumModal.classList.add('open');
  albumModal.setAttribute('aria-hidden', 'false');
  ($('album-modal-close') as HTMLButtonElement).focus();
}

function closeAlbum(): void {
  if (!albumModal.classList.contains('open')) return;
  albumModal.classList.remove('open');
  albumModal.setAttribute('aria-hidden', 'true');
  // Les cartes vues deviennent « vues » : la pastille nouveauté s'éteint.
  if (progress.collectionSeen !== progress.collection.length) {
    progress.collectionSeen = progress.collection.length;
    saveProgress();
  }
  updateAlbumBadge();
  albumBtn.focus();
}

albumBtn.addEventListener('click', openAlbum);
$('album-modal-close').addEventListener('click', closeAlbum);
albumModal.addEventListener('click', (e) => {
  if (e.target === albumModal) closeAlbum();
});
albumModal.addEventListener('keydown', (e) => {
  if (e.key !== 'Tab' || !albumModal.classList.contains('open')) return;
  const focusables = albumModal.querySelectorAll<HTMLElement>('button:not(:disabled)');
  if (focusables.length === 0) return;
  const first = focusables[0]!;
  const last = focusables[focusables.length - 1]!;
  const active = document.activeElement;
  if (!albumModal.contains(active)) {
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

// --- histogramme de difficulté (vue alternative de la fenêtre des niveaux) ----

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
      i === idx ? ' current' : ''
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

viewCardsBtn.addEventListener('click', () => setLevelView(false));
viewHistBtn.addEventListener('click', () => setLevelView(true));

/** Rafraîchit la vue visible de la fenêtre des niveaux (après reset ou déverrouillage). */
function refreshLevelViews(): void {
  renderLevelGrid();
  if (histVisible) renderHistogram();
}

/** Remise à zéro complète, sur confirmation : niveaux, schémas, récompenses et tutoriel. */
$('reset-progress-btn').addEventListener('click', () => {
  const sure = window.confirm(
    'Tout réinitialiser ? Les niveaux réussis, les schémas en cours, les récompenses, les pages du tutoriel, les accomplissements et le didacticiel seront effacés. Action irréversible.',
  );
  if (!sure) return;
  progress.solved = [];
  progress.schemas = {};
  progress.rewards = {};
  progress.tutorial = [];
  // L'album se vide lui aussi : pièces et notions se regagnent en rejouant.
  progress.collection = [];
  progress.collectionSeen = 0;
  // Les accomplissements aussi : ils racontent une campagne, pas une sauvegarde.
  progress.achievements = [];
  // Idem des compteurs d'usure qui les nourrissent (Jour/nuit, Twister…).
  progress.tally = { ...EMPTY_TALLY };
  // Le didacticiel guidé reprend lui aussi dès le premier niveau.
  progress.coach = false;
  coach.reset();
  // Le script d'ouverture se rejoue depuis le début (#00).
  progress.opening = OPENING_FIRST;
  // Une session de didacticiel éventuelle ne survit pas au reset complet.
  progress.session = null;
  tutorialSession = null;
  // Mémoire d'auto-ouverture purement mémoire : sans ce vidage, la
  // découverte du niveau 1 ne se rejouerait pas avant le rechargement.
  tutorialAutoShown.clear();
  saveProgress();
  // On retourne à l'accueil de l'apprenant qui reprend : la fenêtre des
  // niveaux se ferme, le niveau 1 s'affiche et sa découverte (ces trois
  // pages) s'ouvre d'elle-même, comme à la toute première visite.
  closeLevelModal();
  setLevel(0);
  refreshLevelViews();
});

// --- célébration de fin de niveau --------------------------------------------

/** Durée commune des animations simultanées (panneau, caméra, confettis). */
const CELEBRATE_MS = 2000;
let celebrateTimers: number[] = [];
let celebrateRaf = 0;

/** Glissement doux du centre de vue 3D vers sa cible. */
function animateViewFocus(to: ViewFocus, ms: number): void {
  cancelAnimationFrame(celebrateRaf);
  const from = { ...focusNow };
  if (ms <= 0) {
    focusNow = to;
    scene?.setViewFocus(to.x, to.y, to.w, to.h);
    return;
  }
  const t0 = performance.now();
  const step = (now: number): void => {
    const k = Math.min(1, (now - t0) / ms);
    const s = k * k * (3 - 2 * k);
    focusNow = {
      x: from.x + (to.x - from.x) * s,
      y: from.y + (to.y - from.y) * s,
      w: from.w + (to.w - from.w) * s,
      h: from.h + (to.h - from.h) * s,
    };
    scene?.setViewFocus(focusNow.x, focusNow.y, focusNow.w, focusNow.h);
    if (k < 1) celebrateRaf = requestAnimationFrame(step);
  };
  celebrateRaf = requestAnimationFrame(step);
}

/**
 * Le niveau est réussi : le panneau de dessin s'efface (et reste effacé tant
 * que la modale de résultat est ouverte), la caméra se recentre sur l'écran
 * entier pour que le plateau occupé par le câblage révélé tienne toute la
 * place, et confettis
 * et serpentins tombent à l'écran.
 */
function celebrate(): void {
  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  cancelAnimationFrame(followRaf); // un retour de panneau en cours laisserait la main
  schemaPanel.classList.add('tucked');
  burstConfetti(CELEBRATE_MS);
  animateViewFocus(computeViewFocus(true), reduced ? 0 : CELEBRATE_MS);
}

/** Durée (ms) de la glissade de retour du panneau : la transition CSS en
 *  cours sur `transform`, une fois la classe `tucked` retirée. */
function panelReturnMs(): number {
  const d = getComputedStyle(schemaPanel).transitionDuration || '0s';
  let ms = 0;
  for (const v of d.split(',')) {
    const t = v.trim();
    const n = parseFloat(t) || 0;
    ms = Math.max(ms, t.endsWith('ms') ? n : n * 1000);
  }
  return ms;
}

/**
 * Le panneau de dessin revient : il glisse (transform) sans jamais changer de
 * taille, donc ni le ResizeObserver ni `resize` ne le voient. On suit la
 * glissade image par image : la caméra épouse la zone libre en temps réel et
 * se pose quand le panneau se pose (et survit au renouvellement de la scène
 * si un changement de niveau a lieu pendant le trajet).
 */
let followRaf = 0;
function followPanelReturn(): void {
  cancelAnimationFrame(followRaf);
  const t0 = performance.now();
  const dur = panelReturnMs() + 80; // +80 ms : finir posé, pas en route
  const step = (now: number): void => {
    updateViewFocus();
    if (now - t0 < dur) followRaf = requestAnimationFrame(step);
  };
  followRaf = requestAnimationFrame(step);
}

/** Coupe toute célébration en cours (changement de niveau, réinitialisation…). */
function stopCelebration(): void {
  celebrateTimers.forEach((t) => window.clearTimeout(t));
  celebrateTimers = [];
  cancelAnimationFrame(celebrateRaf);
  resultRevealedPhoto = ''; // une célébration interrompue n'aura pas de photo « boîte levée »
  closeResultModal(); // restaure panneau et caméra si la modale était ouverte
  if (schemaPanel.classList.contains('tucked')) {
    schemaPanel.classList.remove('tucked');
    followPanelReturn(); // la caméra revient d'office dans la zone libre
  }
  document.getElementById('confetti')?.remove();
}

// --- modale de résultat du niveau --------------------------------------------

/** La modale de résultat affiche-t-elle une photo de la scène 3D ? */
let resultHasPhoto = false;

/**
 * Cliché du plan de dessin dans la modale : clone du SVG du board (états des
 * traits et symboles figés à l'instant de la victoire), recadré sur la portion
 * réellement dessinée — symboles et fils — pour que le circuit remplisse la
 * fenêtre même si le joueur a tracé dans un coin du plan. Les styles du
 * schéma viennent de classes globales et les variables d'encre de `:root` —
 * le clone se peint donc à l'identique hors de son panneau d'origine.
 */
function buildResultSchema(): void {
  resultSchema.replaceChildren();
  const svg = document.getElementById('board');
  if (!svg) return;
  const clone = svg.cloneNode(true) as SVGSVGElement;
  clone.removeAttribute('id'); // éviter les doublons d'id (curseurs outillés)
  clone.removeAttribute('data-tool');
  clone.removeAttribute('class');
  clone.removeAttribute('width'); // la CSS de .result-schema dimensionne
  clone.removeAttribute('height');
  const bounds = board.contentBounds();
  // Ratio du contenu recadré, porté en style : le CSS dimensionne le SVG
  // dessus (« contain ») — aucune marge de letterbox ne peut donc laisser
  // passer des points de grille hors du recadrage.
  let ratio: string;
  if (bounds) {
    clone.setAttribute('viewBox', `${bounds.x} ${bounds.y} ${bounds.w} ${bounds.h}`);
    ratio = `${bounds.w} / ${bounds.h}`;
  } else {
    const vb = (svg.getAttribute('viewBox') ?? '0 0 456 324').trim().split(/\s+/).map(Number);
    ratio = `${vb[2]!} / ${vb[3]!}`;
  }
  clone.style.aspectRatio = ratio;
  clone.setAttribute('role', 'img');
  clone.setAttribute('aria-label', 'Le schéma que j’ai tracé pour ce niveau');
  resultSchema.appendChild(clone);
}

/**
 * Bascule de la modale de résultat entre la scène 3D (photo du plateau avant
 * l’ouverture de la boîte) et le schéma tracé par le joueur.
 */
function setResultView(showSchema: boolean): void {
  const hasSchema = resultSchema.childElementCount > 0;
  const show = showSchema && hasSchema;
  resultSchema.hidden = !show;
  resultPhoto.hidden = show || !resultHasPhoto;
  resultPhotoHint.hidden = resultPhoto.hidden;
  resultViewToggle.hidden = !resultHasPhoto || !hasSchema;
  const label = resultViewToggle.querySelector('span');
  const use = resultViewToggle.querySelector('use');
  if (label) label.textContent = show ? 'Voir la scène 3D' : 'Voir mon schéma';
  if (use) use.setAttribute('href', show ? '#ic-target' : '#ic-grid');
}

// Le bouton n'est cliquable que si les deux vues existent : la photo visible
// ⇔ le schéma est caché, et réciproquement.
resultViewToggle.addEventListener('click', () => {
  setResultView(!resultPhoto.hidden);
  coachFeed({ kind: 'view' }); // #16 : comparer scène et schéma est le deuxième geste
});

// --- bascule « lever / baisser la boîte » au clic sur la photo --------------------

/** Photo de la boîte fermée, prise à la victoire : on la remet en baissant le couvercle. */
let resultPhotoClosedSrc = '';
/** Photo du couvercle entièrement levé (câblage visible), prise à la fin de la révélation. */
let resultRevealedPhoto = '';
/** La photo de la modale montre-t-elle le couvercle levé (câblage révélé) ? */
let resultPhotoOpen = false;

/** Met l'état de bascule dans les textes : mot d'accessibilité de la photo et consigne. */
function syncResultPhotoState(): void {
  resultPhoto.setAttribute('aria-pressed', String(resultPhotoOpen));
  resultPhoto.alt = resultPhotoOpen
    ? 'Le couvercle soulevé laisse voir le câblage caché de la boîte'
    : 'Le circuit avant l’ouverture de la boîte';
  resultPhotoHint.textContent = resultPhotoOpen
    ? 'Clique encore sur la boîte : le couvercle redescend et cache de nouveau les fils.'
    : 'Clique sur la boîte : le couvercle se soulève et laisse voir le câblage caché.';
}

/**
 * Lève ou baisse le couvercle sur la photo de la modale, en basculant entre la
 * photo de la boîte fermée et celle prise une fois le câblage révélé. Si
 * l'animation de révélation n'est pas encore terminée (clic très précoce en
 * animations réduites), la scène est photographiée sur le moment — sans mise
 * en cache — et un clic suivant prendra la photo finie.
 */
function toggleResultPhoto(): void {
  if (!resultHasPhoto) return;
  const open = !resultPhotoOpen;
  const src = open ? resultRevealedPhoto || (scene?.capturePhoto() ?? '') : resultPhotoClosedSrc;
  if (!src) return;
  resultPhotoOpen = open;
  resultPhoto.src = src;
  syncResultPhotoState();
  coachFeed({ kind: 'photo' }); // #16 : lever le couvercle est le premier geste de la fenêtre
  // Petit fondu : le couvercle semble coulisser plutôt que clignoter.
  resultPhoto.animate([{ opacity: 0.15 }, { opacity: 1 }], { duration: 280, easing: 'ease-out' });
}

resultPhoto.addEventListener('click', toggleResultPhoto);
resultPhoto.addEventListener('keydown', (e) => {
  if (e.key === 'Enter' || e.key === ' ') {
    e.preventDefault();
    toggleResultPhoto();
  }
});

/**
 * Fenêtre de résultat ouverte après l'animation de fin de niveau : titre,
 * photo du plateau prise avant la révélation du câblage, ligne des récompenses
 * (les nouveautés s'animent l'une après l'autre), puis « Recommencer » et
 * « Niveau suivant ».
 */
function showResultModal(levelIdx: number, photo: string, gained: RewardKey[], wireScore?: number): void {
  const level = LEVELS[levelIdx]!;
  resultTitle.textContent = `Niveau ${levelIdx + 1} — ${level.title}`;
  if (photo) {
    resultPhoto.src = photo;
    resultPhoto.hidden = false;
  } else {
    // Aucune capture possible (scène absente) : on masque l'image plutôt
    // que d'afficher une photo cassée.
    resultPhoto.removeAttribute('src');
    resultPhoto.hidden = true;
  }
  // La bascule « lever / baisser la boîte » repart couvercle baissé.
  resultPhotoClosedSrc = photo;
  resultPhotoOpen = false;
  syncResultPhotoState();
  // Bascule « scène 3D ↔ schéma » : cliché du plan de dessin (qui porte
  // encore le schéma vainqueur, le panneau n'est que glissé hors écran).
  resultHasPhoto = !resultPhoto.hidden;
  buildResultSchema();
  setResultView(!resultHasPhoto);
  const got = progress.rewards[level.id] ?? {};
  resultRewards.replaceChildren();
  let rank = 0;
  for (const spec of rewardSpecs(level)) {
    const li = document.createElement('li');
    const isNew = gained.includes(spec.key);
    li.className = `rr-item rr-kind-${spec.icon}${got[spec.key] ? ' earned' : ''}${isNew ? ' gain' : ''}`;
    // Le badge « Économie de fils » s'affiche chiffré : carreaux posés vs
    // objectif. Le score tient lieu de vérification — il remplace la coche
    // (et la rainure latérale, qui faisait déborder la fenêtre).
    const wirePill =
      spec.key === 'wire' && level.wireTarget !== undefined && wireScore !== undefined
        ? `${wireScore} / ${level.wireTarget}`
        : null;
    if (wirePill) {
      li.title = `Fils posés : ${wireScore} carreau${wireScore! > 1 ? 'x' : ''} — objectif ${level.wireTarget}.`;
    }
    // Médaillon façon médaille (pièce pour les ampoules, rosette pour les
    // badges). Pastille centrale : coche si obtenu, cadenas sinon — l'état se
    // lit sans la couleur. Trois régimes bien distincts : « À obtenir » (gris
    // verrouillé), « Obtenu » (doré calme, sans halo ni animation) et
    // « Nouveau ! » (halo de rayons pulsants, cf. style.css).
    const medal = document.createElement('span');
    medal.className = 'rr-medal';
    medal.innerHTML =
      '<span class="rr-rays" aria-hidden="true"></span>' +
      `<span class="rr-coin"><svg class="ic" aria-hidden="true"><use href="#ic-${spec.icon}" /></svg></span>` +
      (wirePill
        ? `<span class="rr-pip rr-pip-score">${wirePill}</span>`
        : `<span class="rr-pip" aria-hidden="true">${
            got[spec.key]
              ? '<svg viewBox="0 0 24 24"><path d="M5 12.5 10 17.5 19 7" fill="none" stroke="currentColor" stroke-width="3.4" stroke-linecap="round" stroke-linejoin="round"/></svg>'
              : '<svg viewBox="0 0 24 24"><rect x="5.5" y="10.5" width="13" height="9.5" rx="2.2" fill="currentColor"/><path d="M8.4 10.5V8a3.6 3.6 0 0 1 7.2 0v2.5" fill="none" stroke="currentColor" stroke-width="2.4"/></svg>'
          }</span>`);
    li.appendChild(medal);
    const label = document.createElement('span');
    label.className = 'rr-name';
    // Dans la fenêtre, le nom court suffit : la silhouette du médaillon (ronde
    // ou rosette) dit déjà ampoule ou badge ; le nom complet reste en infobulle.
    label.textContent = spec.label;
    li.appendChild(label);
    const state = document.createElement('span');
    state.className = `rr-state${isNew ? ' new' : ''}`;
    state.textContent = isNew ? 'Nouveau !' : got[spec.key] ? 'Obtenu' : 'À obtenir';
    li.appendChild(state);
    if (!li.title) li.title = got[spec.key] ? `Obtenu : ${REWARD_NAMES[spec.key]}.` : spec.criterion;
    if (isNew) {
      // Animations successives : chaque nouveauté part 0,55 s après la
      // précédente ; la brillante balaie le médaillon une fois le pop fini.
      const delay = `${0.2 + rank * 0.55}s`;
      li.style.animationDelay = delay;
      li.style.setProperty('--rr-delay', delay);
      rank++;
    }
    // #16 : les cartes se découvrent au doigt — pointer (ou toucher) une
    // carte « Nouveau ! » ou une carte encore à obtenir est un geste reconnu
    // par le didacticiel de la fenêtre.
    if (isNew) {
      const ping = () => coachFeed({ kind: 'badge-new' });
      li.addEventListener('pointerenter', ping);
      li.addEventListener('click', ping);
    } else if (!got[spec.key]) {
      const ping = () => coachFeed({ kind: 'badge-rest' });
      li.addEventListener('pointerenter', ping);
      li.addEventListener('click', ping);
    }
    resultRewards.appendChild(li);
  }
  ($('result-next') as HTMLButtonElement).hidden = !isUnlocked(levelIdx + 1);
  resultModal.classList.add('open');
  resultModal.setAttribute('aria-hidden', 'false');
  // La modale est posée : l'écran plein écran des récompenses peut prendre le
  // relais (accomplissements de la copie, pièces du niveau qui arrive).
  schedulePrizeFlush(800);
  // #16 : quand c'est cette réussite qui clôt le script d'ouverture, le
  // didacticiel continue ici — six gestes pour apprivoiser la fenêtre.
  if (openingJustDone) {
    openingJustDone = false;
    coachObjective = null;
    coachSeqKind = 'result';
    coach = new Coach(resultCoachSteps());
    renderCoach();
  }
}

function closeResultModal(): void {
  if (!resultModal.classList.contains('open')) return;
  // #16 : refermer la fenêtre est un geste du didacticiel (clic à côté,
  // Échap, bouton de la fenêtre — tous passent par ici).
  coachFeed({ kind: 'modal-outside' });
  resultModal.classList.remove('open');
  resultModal.setAttribute('aria-hidden', 'true');
  // La modale se referme : le panneau de dessin revient en glissant et la
  // caméra recadre la scène dans la zone libre en suivant cette glissade.
  schemaPanel.classList.remove('tucked');
  followPanelReturn();
  renderCoach(); // la bannière #16 quitte son perchoir au-dessus de la modale
}

$('result-restart').addEventListener('click', () => {
  closeResultModal();
  restartLevel();
});
$('result-next').addEventListener('click', () => {
  coachFeed({ kind: 'next-level' }); // #16 : partir est le dernier geste appris
  closeResultModal();
  gotoNextLevel();
});
resultModal.addEventListener('click', (e) => {
  if (e.target === resultModal) closeResultModal();
});

// --- écran plein écran des récompenses ---------------------------------------

/**
 * Carte présentée par l'écran de récompenses : un accomplissement ou une
 * pièce d'album. L'écran est unique et plein format — aucune fanfare ne doit
 * passer inaperçue —, les cartes défilent une par une dans l'ordre d'achat.
 */
interface Prize {
  /** Bandeau au-dessus du médaillon : 'accomplissement' | 'pièce'. */
  kind: string;
  /** Sprite SVG (#ic-…), variante de collection incluse (bulb2, switch3…). */
  icon: string;
  title: string;
  desc: string;
  /** Gagnée « pour le niveau d'après » : marque la moisson comme vue. */
  collectible?: boolean;
  /** Ligne verte : à quoi sert la pièce, ou mode d'emploi de la carte. */
  note?: string;
}

const KIND_LABEL: Record<string, string> = {
  accomplissement: 'Accomplissement débloqué',
  pièce: 'Nouvelle pièce pour l’album',
};

const prizeOverlay = $('prize-overlay');
const prizeKindEl = $('prize-kind');
const prizeUse = $('prize-use') as unknown as SVGUseElement;
const prizeNameEl = $('prize-name');
const prizeDescEl = $('prize-desc');
const prizeNoteEl = $('prize-note');
const prizeDots = $('prize-dots');
const prizeNext = $('prize-next') as HTMLButtonElement;

/** File des cartes en attente ; `prizeTimer` ne cadence que l'ouverture. */
const prizeQueue: Prize[] = [];
let prizeTimer = 0;
let prizeCollectibleShown = false;

/**
 * Met des cartes en file. `delayMs` : l'écran s'ouvre après ce délai ;
 * -1 = « en file simple » : c'est l'appelant qui déclenchera le moment venu
 * (`schedulePrizeFlush`), par exemple à l'ouverture de la modale de résultat.
 */
function queuePrizes(prizes: Prize[], delayMs: number): void {
  if (!prizes.length) return;
  prizeQueue.push(...prizes);
  if (delayMs >= 0) schedulePrizeFlush(delayMs);
}

/** Programme l'ouverture (ou la poursuite) de l'écran ; la pile à gauche suit.
 *  `force` est l'exception du script (#12) : la carte du « Didacticiel
 *  terminé » se présente à l'invitation dorée malgré la muet de la file. */
function schedulePrizeFlush(delayMs: number, force = false): void {
  if (openingRunning() && !force) return; // aucune carte ne passe pendant le script d'ouverture
  window.clearTimeout(prizeTimer);
  prizeTimer = window.setTimeout(() => {
    if (!prizeOverlay.hidden || prizeQueue.length) nextPrizePage();
  }, Math.max(delayMs, 0));
}

/**
 * Carte suivante — uniquement sur demande du joueur (clic, Échap, Entrée, →) :
 * une prime se mérite des yeux, aucune carte ne tourne ni ne se ferme toute
 * seule. File épuisée, l'écran se referme.
 */
function nextPrizePage(): void {
  window.clearTimeout(prizeTimer);
  const p = prizeQueue.shift();
  if (!p) {
    hidePrizes();
    return;
  }
  showPrize(p);
}

function showPrize(p: Prize): void {
  prizeKindEl.textContent = KIND_LABEL[p.kind] ?? 'Récompense';
  prizeUse.setAttribute('href', `#ic-${p.icon}`);
  prizeNameEl.textContent = p.title;
  prizeDescEl.textContent = p.desc;
  prizeNoteEl.textContent = p.note ?? '';
  prizeNoteEl.hidden = !p.note;
  // Pastilles de pagination : la carte courante + ce qui reste derrière.
  const total = prizeQueue.length + 1;
  prizeDots.hidden = total <= 1;
  prizeDots.replaceChildren(
    ...Array.from({ length: total }, (_, i) => {
      const dot = document.createElement('i');
      if (i === 0) dot.className = 'now';
      return dot;
    }),
  );
  if (p.collectible) prizeCollectibleShown = true;
  prizeOverlay.hidden = false;
  prizeNext.focus({ preventScroll: true });
}

/** Ferme l'écran : les pièces présentées sont considérées « vues » (pastille). */
function hidePrizes(): void {
  window.clearTimeout(prizeTimer);
  prizeTimer = 0;
  if (!prizeOverlay.hidden) {
    prizeOverlay.hidden = true;
    if (prizeCollectibleShown && progress.collection.length > progress.collectionSeen) {
      progress.collectionSeen = progress.collection.length;
      saveProgress();
      updateAlbumBadge();
    }
    prizeCollectibleShown = false;
  }
}

/** Changement de niveau : on repart d'une page nette (les file non jouées meurent). */
function resetPrizes(): void {
  window.clearTimeout(prizeTimer);
  prizeTimer = 0;
  prizeQueue.length = 0;
  hidePrizes();
}

// Un clic N'IMPORTE OÙ sur l'écran tourne la page (et referme la dernière
// carte) : l'écran se ferme « par un clic », sans temporisation. Le bouton
// « Continuer » n'est qu'un appui visuel — son clic remonte jusqu'à l'overlay,
// d'où un seul gestionnaire pour ne pas avancer deux fois.
prizeOverlay.addEventListener('click', nextPrizePage);
window.addEventListener('keydown', (e) => {
  if (prizeOverlay.hidden) return;
  if (e.key === 'Escape' || e.key === 'Enter' || e.key === ' ' || e.key === 'ArrowRight') {
    e.preventDefault();
    nextPrizePage();
  }
});

// --- fils des boutons ---------------------------------------------------------

$('level-prev').addEventListener('click', () => setLevel(idx - 1));
$('level-next').addEventListener('click', () => setLevel(idx + 1));
levelsBtn.addEventListener('click', openLevelModal);
hintBtn.addEventListener('click', showHint);
nextBtn.addEventListener('click', () => {
  coachFeed({ kind: 'next-level' }); // #16 : le dernier geste, même depuis le HUD
  gotoNextLevel();
});
restartBtn.addEventListener('click', restartLevel);
$('reset-view-btn').addEventListener('click', () => {
  coachFeed({ kind: 'reset-view' });
  scene?.resetView();
});

// --- Panneaux repliables --------------------------------------------------------

/**
 * Bouton qui replie/déplie un panneau (bandeau du haut, panneau de dessin,
 * ambiance). L'état est persisté comme le reste de la progression, et la 3D
 * se recentre dans la zone libérée. Le panneau de dessin et le panneau
 * « ambiance et caméra » se replient sur toutes les dimensions d'écran ; le
 * bandeau du haut reste un réglage de téléphone.
 */
/** Panneaux repliables (les tailles réglées, panelH/panelW, ne le sont pas). */
type CollapsibleKey = 'topCollapsed' | 'schemaCollapsed' | 'sceneCollapsed';

function wireCollapse(opts: { toggleId: string; panel: HTMLElement; key: CollapsibleKey; label: string }): {
  setCollapsed: (v: boolean) => void;
} {
  const btn = $(opts.toggleId) as HTMLButtonElement;
  const apply = (): void => {
    const collapsed = progress.ui[opts.key];
    opts.panel.classList.toggle('collapsed', collapsed);
    btn.setAttribute('aria-expanded', String(!collapsed));
    const hint = `${collapsed ? 'Déplier' : 'Replier'} ${opts.label}`;
    btn.setAttribute('aria-label', hint);
    btn.title = hint;
  };
  apply();
  const setCollapsed = (v: boolean): void => {
    if (progress.ui[opts.key] === v) return;
    progress.ui[opts.key] = v;
    saveProgress();
    apply();
    updateViewFocus();
  };
  btn.addEventListener('click', () => setCollapsed(!progress.ui[opts.key]));
  // Rebond immédiat sous le didacticiel : re-rendre la bannière re-résout la
  // cible de l'étape (coachResolveTarget), qui déplie d'office un panneau
  // replié devant elle — un parcours guidé ne laisse jamais sans atelier.
  btn.addEventListener('click', () => renderCoach());
  return { setCollapsed };
}

wireCollapse({ toggleId: 'hud-top-toggle', panel: $('hud-top'), key: 'topCollapsed', label: 'le bandeau du haut' });
const schemaCollapse = wireCollapse({
  toggleId: 'schema-toggle',
  panel: schemaPanel,
  key: 'schemaCollapsed',
  label: 'le panneau de dessin',
});
/** #10, étape 1 : le clic sur le bouton de repli **est** le geste attendu —
 *  déplier le panneau replié contre le bord. Branché après `wireCollapse`, il court
 *  donc une fois le panneau déplié et la bannière re-rendue : le flash de
 *  validation termine la séquence. Sans condition d'étape : le geste compte
 *  aussi pour la ligne d'objectif laissée par un « Passer » (coachFeed est
 *  inerte hors parcours — une consigne ne peut pas être volée deux fois). */
$('schema-toggle').addEventListener('click', () => coachFeed({ kind: 'panel' }));
/** Ambiance + vue initiale : le panneau se replie par défaut sur toutes les
 *  tailles en un pastillon (chevron seul, replié ; caché déplié hors du coin
 *  haut droit) pour ne jamais manger la scène 3D. */
const sceneToolsCollapse = wireCollapse({
  toggleId: 'scene-tools-toggle',
  panel: $('scene-tools'),
  key: 'sceneCollapsed',
  label: 'le panneau ambiance et caméra',
});

// --- ajustement du panneau de dessin (poignée sur le bord libre) --------------

/**
 * Le bord libre du panneau se saisit (souris, doigt, clavier) pour régler sa
 * taille : hauteur quand le panneau est empilé sous la scène, largeur quand
 * il occupe la colonne de droite. La valeur réglée s'écrite en style interne
 * sur &lt;html&gt; (--panel-h / --panel-w) et survit à la session ; le
 * double-clic remet la valeur par défaut.
 */
const panelGrip = $('panel-grip');

function setPanelSize(mode: 'h' | 'w', px: number): void {
  const root = document.documentElement;
  if (mode === 'h') {
    const v = Math.round(Math.min(Math.max(px, 170), window.innerHeight - 80));
    root.style.setProperty('--panel-h', `${v}px`);
  } else {
    const v = Math.round(Math.min(Math.max(px, 240), window.innerWidth - 120));
    root.style.setProperty('--panel-w', `${v}px`);
  }
  updateViewFocus(); // la 3D recadre la zone libre en suivant la poignée
  // #10, étape 2 : le geste d'à côté — donner sa taille à l'atelier.
  if (progress.opening === 'didac-schema' && currentLevel().id === 'l1') coachFeed({ kind: 'resize' });
}

function panelMode(): 'h' | 'w' {
  return document.documentElement.dataset['flow'] === 'stack' ? 'h' : 'w';
}

function persistPanelSize(): void {
  const root = document.documentElement;
  const h = root.style.getPropertyValue('--panel-h');
  const w = root.style.getPropertyValue('--panel-w');
  if (h) progress.ui.panelH = parseInt(h, 10);
  if (w) progress.ui.panelW = parseInt(w, 10);
  saveProgress();
}

let gripDrag: { mode: 'h' | 'w'; start: number; base: number } | null = null;
panelGrip.addEventListener('pointerdown', (e) => {
  if (progress.ui.schemaCollapsed) schemaCollapse.setCollapsed(false); // bord introuvable replié : on déplie d'abord
  const mode = panelMode();
  const rect = schemaPanel.getBoundingClientRect();
  gripDrag = {
    mode,
    start: mode === 'h' ? e.clientY : e.clientX,
    base: mode === 'h' ? rect.height : rect.width,
  };
  panelGrip.setPointerCapture(e.pointerId);
  panelGrip.classList.add('dragging');
  e.preventDefault();
});
panelGrip.addEventListener('pointermove', (e) => {
  if (!gripDrag) return;
  const delta = gripDrag.mode === 'h' ? gripDrag.start - e.clientY : gripDrag.start - e.clientX;
  setPanelSize(gripDrag.mode, gripDrag.base + delta);
});
const endGripDrag = (): void => {
  if (!gripDrag) return;
  gripDrag = null;
  panelGrip.classList.remove('dragging');
  persistPanelSize();
};
panelGrip.addEventListener('pointerup', endGripDrag);
panelGrip.addEventListener('pointercancel', endGripDrag);
panelGrip.addEventListener('dblclick', () => {
  const root = document.documentElement;
  root.style.removeProperty('--panel-h');
  root.style.removeProperty('--panel-w');
  progress.ui.panelH = undefined;
  progress.ui.panelW = undefined;
  saveProgress();
  updateViewFocus();
  // Le double-clic remet la taille par défaut sans passer par setPanelSize :
  // #10 doit le compter comme un redimensionnement.
  if (progress.opening === 'didac-schema' && currentLevel().id === 'l1') coachFeed({ kind: 'resize' });
});
panelGrip.addEventListener('keydown', (e) => {
  const mode = panelMode();
  const back = mode === 'h' ? e.key === 'ArrowUp' : e.key === 'ArrowLeft';
  const forth = mode === 'h' ? e.key === 'ArrowDown' : e.key === 'ArrowRight';
  if (!back && !forth) return;
  e.preventDefault();
  const rect = schemaPanel.getBoundingClientRect();
  setPanelSize(mode, (mode === 'h' ? rect.height : rect.width) + (back ? 24 : -24));
  persistPanelSize();
});

/** Tailles réglées aux sessions précédentes : à poser avant le premier rendu. */
function applyPanelSize(): void {
  if (progress.ui.panelH !== undefined) setPanelSizeSilent('h', progress.ui.panelH);
  if (progress.ui.panelW !== undefined) setPanelSizeSilent('w', progress.ui.panelW);
}

function setPanelSizeSilent(mode: 'h' | 'w', px: number): void {
  const root = document.documentElement;
  if (mode === 'h') root.style.setProperty('--panel-h', `${Math.round(px)}px`);
  else root.style.setProperty('--panel-w', `${Math.round(px)}px`);
}

// La disposition dépend de la fenêtre courante : à poser avant le premier
// rendu pour que le panneau et la 3D naissent dans le bon ordre.
applyUiLayout();
applyPanelSize(); // tailles réglées à la poignée lors des sessions précédentes
setLevel(idx);
// Pastille « nouveauté » de l'album : héritée de la sauvegarde (pièces vues ou non).
updateAlbumBadge();
