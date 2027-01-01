/**
 * Découverte « objet trouvé » (scène : src/game/scene3d.ts) : quand le niveau
 * N+1 débloque un objet matériel de la réserve, une planche clouée sur le
 * flanc du plateau porte la réplique ; le vol caméra ne part qu'au clic sur
 * « Niveau suivant », octroie la clé par avance, tient la pose puis enchaîne.
 * Dépendances injectées une fois par `initDiscoveryUi`.
 */
import { collectibleMeta } from '../game/collection';
import { LEVELS } from '../levels';
import type { Scene3D } from '../game/scene3d';
import { saveProgress } from '../state/persistence';
import type { Progress } from '../state/persistence';
import { updateAlbumBadge } from './album-ui';

const $ = (id: string): HTMLElement => document.getElementById(id)!;

// --- Dépendances injectées par initDiscoveryUi -------------------------------
let progress: Progress;
let currentIndex: () => number;
let getScene: () => Scene3D | null;
let setLevel: (next: number) => void;
let MILESTONES: Map<string, string[]>;
let COLLECTIBLE_KEYS: readonly string[];
let andList: (names: string[]) => string;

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
export function stagedDiscoveryKeys(nextIdx: number): string[] {
  const nextLevel = LEVELS[nextIdx];
  if (!nextLevel) return [];
  return (MILESTONES.get(nextLevel.id) ?? []).filter(
    (k) =>
      !DISCOVERY_EXEMPT.has(k) &&
      (k.startsWith('ampoule-') || k.startsWith('interrupteur-')) &&
      !progress.collection.includes(k),
  );
}

export interface PendingDiscovery {
  keys: string[];
  names: string;
}

/** Réplique posée sur la planche (calculée à chaque scène construite) et
 *  garde anti double-départ du vol. */
let pendingDiscovery: PendingDiscovery | null = null;
let discoveryRunning = false;

/** Pose sur la planche du plateau la réplique de l'objet à débloquer au
 *  niveau suivant ; le vol, lui, ne partira qu'au clic sur « Niveau suivant ». */
export function stagePendingDiscovery(): void {
  pendingDiscovery = null;
  const sc = getScene();
  if (!sc) return;
  const staged = stagedDiscoveryKeys(currentIndex() + 1);
  if (!staged.length) return;
  sc.stageDiscovery(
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
export function gotoNextLevel(): void {
  const from = currentIndex();
  if (discoveryRunning) return;
  const staged = pendingDiscovery;
  const sc = getScene();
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
  saveProgress(progress);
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

/** Découverte en attente (hook E2E). */
export function pendingDiscoveryState(): PendingDiscovery | null {
  return pendingDiscovery;
}

/** Dépendances de la découverte, injectées une fois par main.ts. */
export interface DiscoveryUiDeps {
  progress: Progress;
  currentIndex: () => number;
  getScene: () => Scene3D | null;
  setLevel: (next: number) => void;
  milestones: Map<string, string[]>;
  collectibleKeys: readonly string[];
  andList: (names: string[]) => string;
}

/** Injecte les dépendances (une fois, au démarrage). */
export function initDiscoveryUi(deps: DiscoveryUiDeps): void {
  progress = deps.progress;
  currentIndex = deps.currentIndex;
  getScene = deps.getScene;
  setLevel = deps.setLevel;
  MILESTONES = deps.milestones;
  COLLECTIBLE_KEYS = deps.collectibleKeys;
  andList = deps.andList;
}
