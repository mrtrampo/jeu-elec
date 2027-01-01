/**
 * Persistence de la progression : forme persistée (`Progress`), nettoyage de
 * toute donnée relue de localStorage, migrations de renumérotation de la
 * campagne et lecture/écriture de la sauvegarde unique (`jeu-elec.v1`).
 *
 * Module sans effet de bord à l'import : `loadProgress()` est appelé par
 * `main.ts`, qui possède l'instance unique de `progress`.
 */
import { LEVELS } from '../levels';
import { applyLatestShift, migrateLevelId, MIGRATION_STAMP } from '../levels/migration';
import { normalizeEarned } from '../game/achievements';
import { BACKDROPS } from '../game/backdrops';
import type { BackdropName } from '../game/backdrops';
import { collectibleCatalog } from '../game/collection';
import type { Schematic } from '../game/graph';
import { normalizeOpening, OPENING_FIRST } from '../game/opening';
import type { OpeningStep } from '../game/opening';
import type { RewardKey, StoredRewards } from '../game/rewards';

/** Compteurs cumulés (défis d'usure) : persistés, ils ne dépendent d'aucun
 *  niveau. `lampFlips` compte chaque ampoule qui s'allume ou s'éteint (une
 *  série éteinte d'un geste = autant d'extinctions), `rotations` chaque rotation
 *  d'outil ou de symbole, `switchFlips` chaque activation d'interrupteur. */
export interface Tally {
  lampFlips: number;
  rotations: number;
  switchFlips: number;
}

export const EMPTY_TALLY: Tally = { lampFlips: 0, rotations: 0, switchFlips: 0 };

/** Nettoie des compteurs cumulés : entiers ≥ 0 seulement (le reste → 0). */
export function sanitizeTally(raw: unknown): Tally {
  const v = raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : {};
  const int = (x: unknown): number =>
    typeof x === 'number' && Number.isFinite(x) && x > 0 ? Math.floor(x) : 0;
  return {
    lampFlips: int(v['lampFlips']),
    rotations: int(v['rotations']),
    switchFlips: int(v['switchFlips']),
  };
}

export const STORAGE_KEY = 'jeu-elec.v1';

/**
 * Filet § 5 (logique de déclenchement pure : src/game/filet.ts) : l'état dont
 * le jeu se souvient pour ne harceler personne. `errs` compte les occurrences
 * d'erreurs par niveau (la 3ᵉ propose la fenêtre « bloqué »), `modalSeen` et
 * `impasseSeen` mémorisent ce qui a déjà été proposé dans le niveau — un
 * « Recommencer » compris —, `off` porte la case « Ne plus proposer cette
 * fenêtre » : seul le reset complet la ramène.
 */
export interface HelpState {
  errs: Record<string, number>;
  modalSeen: string[];
  impasseSeen: string[];
  off: boolean;
}

/** Nettoie l'état du filet : occurrences entières > 0, listes de clés sans doublon. */
export function sanitizeHelp(raw: unknown): HelpState {
  const v = raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : {};
  const errs: Record<string, number> = {};
  if (v['errs'] && typeof v['errs'] === 'object') {
    for (const [id, n] of Object.entries(v['errs'] as Record<string, unknown>)) {
      if (typeof n === 'number' && Number.isFinite(n) && n > 0) errs[id] = Math.floor(n);
    }
  }
  const ids = (x: unknown): string[] => {
    const out: string[] = [];
    if (Array.isArray(x))
      for (const k of x) if (typeof k === 'string' && !out.includes(k)) out.push(k);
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

/** Clés d'album connues, dans l'ordre du catalogue (calculé une fois). */
const COLLECTIBLE_KEYS = collectibleCatalog(LEVELS);

/** Nettoie la liste de collecte : clés connues seulement, sans doublons, dans l'ordre du catalogue. */
export function sanitizeCollection(raw: unknown): string[] {
  const owned = new Set(
    Array.isArray(raw) ? raw.filter((k): k is string => typeof k === 'string') : [],
  );
  return COLLECTIBLE_KEYS.filter((k) => owned.has(k));
}

/** Nettoie des récompenses venant de localStorage : clés connues, valeurs vraies. */
export function sanitizeRewards(raw: unknown): Record<string, StoredRewards> {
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

/**
 * Scission de la page « interface » du tutoriel en trois pages du script
 * d'ouverture (« objectif », « scene3d », « schema ») : un joueur qui
 * l'avait débloquée (réussite du niveau 1) reçoit les trois nouvelles,
 * pourvues par le même niveau. Jamais de doublon.
 */
export function migrateTutorialIds(raw: unknown): string[] {
  const ids = Array.isArray(raw) ? raw.filter((id): id is string => typeof id === 'string') : [];
  const out: string[] = [];
  for (const id of ids) {
    for (const t of id === 'interface' ? ['objectif', 'scene3d', 'schema'] : [id]) {
      if (!out.includes(t)) out.push(t);
    }
  }
  return out;
}

/** État de repli venant de localStorage : booléens connus, sinon déplié. */
export interface UiState {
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

export function sanitizeUi(raw: unknown): UiState {
  const v = raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : {};
  const px = (x: unknown): number | undefined =>
    typeof x === 'number' && Number.isFinite(x) && x >= 160 && x <= 6000
      ? Math.round(x)
      : undefined;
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

/** Rejouées depuis une page du tutoriel, les deux séquences sont des
 *  **sessions autonomes** : l'état du jeu est suspendu (niveau, schéma en
 *  cours, étape du script), la session se joue sur la base du niveau 1, et sa
 *  fin — menée ou passée — rend le jeu exactement où il était.
 *  `scratch` : le schéma tracé sur le niveau 1 pendant la session ; il est
 *  jeté à la fin (jamais le brouillon d'un vrai niveau). `resume` : tout ce
 *  qu'il faut reposer, prise avant de suspendre, y compris le brouillon de l1. */
export interface TutorialSession {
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

/** Session de didacticiel stockée : forme valide uniquement (sinon `null`). */
export function sanitizeSession(raw: unknown): TutorialSession | null {
  if (!raw || typeof raw !== 'object') return null;
  const v = raw as Record<string, unknown>;
  const kind =
    v['kind'] === 'scene' || v['kind'] === 'schema' ? (v['kind'] as 'scene' | 'schema') : null;
  const level =
    typeof v['level'] === 'number' && Number.isFinite(v['level']) ? Math.floor(v['level']) : -1;
  const opening = normalizeOpening(v['opening']);
  if (!kind || level < 0 || !opening) return null;
  return {
    kind,
    level,
    opening,
    savedL1: v['savedL1'] && typeof v['savedL1'] === 'object' ? (v['savedL1'] as Schematic) : null,
    schemaCollapsed: v['schemaCollapsed'] === true,
  };
}

/** Sauvegarde persistée : tout l'état du joueur, relu et nettoyé à l'import. */
export interface Progress {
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

/** Relit la sauvegarde locale, nettoie chaque champ et rejoue les migrations
 *  de renumérotation (chacune appliquée une seule fois). Progression
 *  corrompue ou absente : sauvegarde neuve. */
export function loadProgress(): Progress {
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
      const remap = legacy
        ? migrateLevelId
        : stamp < MIGRATION_STAMP
          ? applyLatestShift
          : (id: string): string => id;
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
        schemas: fixMap(p.schemas && typeof p.schemas === 'object' ? p.schemas : {}) as Record<
          string,
          Schematic
        >,
        migratedIds: true,
        migrationStamp: MIGRATION_STAMP,
        backdrop: BACKDROPS.includes(p.backdrop as BackdropName)
          ? (p.backdrop as BackdropName)
          : 'atelier',
        rewards: fixMap(sanitizeRewards(p.rewards)),
        tutorial: migrateTutorialIds(p.tutorial),
        coach: p.coach === true,
        // Sauvegarde née avant le script d'ouverture : étape absente = « off ».
        opening: normalizeOpening(p.opening) ?? 'off',
        collection: sanitizeCollection(p.collection),
        collectionSeen:
          typeof p.collectionSeen === 'number' && p.collectionSeen > 0
            ? Math.floor(p.collectionSeen)
            : 0,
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
  return {
    level: 0,
    solved: [],
    schemas: {},
    migratedIds: true,
    migrationStamp: MIGRATION_STAMP,
    backdrop: 'atelier',
    rewards: {},
    tutorial: [],
    coach: false,
    opening: OPENING_FIRST,
    collection: [],
    collectionSeen: 0,
    achievements: [],
    tally: { ...EMPTY_TALLY },
    help: sanitizeHelp(null),
    ui: sanitizeUi(null),
    session: null,
  };
}

/** Écrit la progression courante dans localStorage. */
export function saveProgress(progress: Progress): void {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(progress));
}
